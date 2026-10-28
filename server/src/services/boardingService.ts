import crypto from 'crypto';
import mongoose, { type HydratedDocument } from 'mongoose';
import { BoardingRecord } from '../models/BoardingRecord.js';
import { BoardingToken, type BoardingTokenAttrs } from '../models/BoardingToken.js';
import { Bus } from '../models/Bus.js';
import { Trip } from '../models/Trip.js';
import { AppError } from '../utils/errors.js';
import { writeAuditLog } from '../utils/audit.js';
import { getSystemSettings } from './settingsService.js';
import { isPassengerEligible } from './feeService.js';
import { notifyUser } from './notificationService.js';

function hashToken(raw: string) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function issueBoardingToken(passengerUserId: string, tripId: string) {
  const trip = await Trip.findById(tripId);
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
  if (trip.state !== 'SCHEDULED' && trip.state !== 'IN_PROGRESS') {
    throw new AppError('Boarding tokens are only available for scheduled or active trips', 400);
  }

  const eligibility = await isPassengerEligible(passengerUserId);
  if (!eligibility.eligible) {
    throw new AppError(eligibility.reason || 'Not eligible', 403, 'INELIGIBLE');
  }

  const settings = await getSystemSettings();
  const raw = crypto.randomBytes(24).toString('base64url');
  const token = await BoardingToken.create({
    tripId: trip._id,
    passengerUserId,
    tokenHash: hashToken(raw),
    expiresAt: new Date(Date.now() + settings.boardingTokenTtlMinutes * 60_000),
  });

  return {
    token: raw,
    tokenId: String(token._id),
    tripId: String(trip._id),
    tripCode: trip.code,
    expiresAt: token.expiresAt,
  };
}

export async function verifyBoarding(
  actor: { userId: string; role: string },
  input: { tripId: string; token?: string; passengerUserId?: string },
  ip?: string,
) {
  const trip = await Trip.findById(input.tripId);
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
  if (trip.state !== 'SCHEDULED' && trip.state !== 'IN_PROGRESS') {
    throw new AppError('Trip is not accepting boarding', 400, 'TRIP_CLOSED');
  }

  if (actor.role === 'DRIVER' && String(trip.driverUserId) !== actor.userId) {
    throw new AppError('Drivers may only verify boarding for their assigned trip', 403, 'FORBIDDEN');
  }

  let passengerUserId = input.passengerUserId;
  let tokenDoc: HydratedDocument<BoardingTokenAttrs> | null = null;

  if (input.token) {
    tokenDoc = await BoardingToken.findOne({ tokenHash: hashToken(input.token) });
    if (!tokenDoc) throw new AppError('Invalid boarding token', 400, 'INVALID_TOKEN');
    if (String(tokenDoc.tripId) !== String(trip._id)) {
      throw new AppError('Token is not valid for this trip', 400, 'WRONG_TRIP_TOKEN');
    }
    if (tokenDoc.expiresAt.getTime() < Date.now()) {
      throw new AppError('Boarding token expired', 400, 'TOKEN_EXPIRED');
    }
    if (tokenDoc.usedAt) {
      throw new AppError('Boarding token already used', 409, 'TOKEN_USED');
    }
    passengerUserId = String(tokenDoc.passengerUserId);
  }

  if (!passengerUserId) {
    throw new AppError('Passenger identity is required', 400, 'VALIDATION_ERROR');
  }

  const eligibility = await isPassengerEligible(passengerUserId);
  if (!eligibility.eligible) {
    await BoardingRecord.create({
      tripId: trip._id,
      passengerUserId,
      verifiedBy: actor.userId,
      status: 'REJECTED',
      rejectionReason: eligibility.reason,
      tokenId: tokenDoc?._id,
      boardedAt: new Date(),
    });
    await notifyUser({
      recipientUserId: passengerUserId,
      eventType: 'boarding.rejected',
      title: 'Boarding rejected',
      message: eligibility.reason || 'Boarding was rejected',
      tripId: trip._id,
    });
    throw new AppError(eligibility.reason || 'Not eligible', 403, 'INELIGIBLE');
  }

  const bus = await Bus.findById(trip.busId);
  if (!bus) throw new AppError('Bus not found', 400, 'INVALID_BUS');

  const existing = await BoardingRecord.findOne({
    tripId: trip._id,
    passengerUserId,
    status: 'ACCEPTED',
  });
  if (existing) {
    throw new AppError('Passenger already boarded this trip', 409, 'DUPLICATE_BOARDING');
  }

  // Capacity-safe conditional increment (standalone MongoDB compatible).
  const lockedTrip = await Trip.findOneAndUpdate(
    {
      _id: trip._id,
      state: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
      passengerCount: { $lt: bus.capacity },
    },
    { $inc: { passengerCount: 1 } },
    { new: true },
  );

  if (!lockedTrip) {
    const latest = await Trip.findById(trip._id);
    if (!latest) throw new AppError('Trip not found', 404, 'NOT_FOUND');
    if (latest.passengerCount >= bus.capacity) {
      throw new AppError('Bus is at capacity', 409, 'CAPACITY_FULL');
    }
    throw new AppError('Trip is not accepting boarding', 400, 'TRIP_CLOSED');
  }

  try {
    const boardedAt = new Date();
    const record = await BoardingRecord.create({
      tripId: lockedTrip._id,
      passengerUserId,
      verifiedBy: actor.userId,
      status: 'ACCEPTED',
      tokenId: tokenDoc?._id,
      boardedAt,
      lastScanAt: boardedAt,
      scanCount: 1,
    });

    if (tokenDoc) {
      tokenDoc.usedAt = new Date();
      tokenDoc.usedBy = new mongoose.Types.ObjectId(actor.userId);
      await tokenDoc.save();
    }

    await writeAuditLog({
      actorId: actor.userId,
      action: 'boarding.accept',
      targetType: 'BoardingRecord',
      targetId: String(record._id),
      ipAddress: ip,
    });

    await notifyUser({
      recipientUserId: passengerUserId,
      eventType: 'boarding.accepted',
      title: 'Boarding accepted',
      message: `You boarded trip ${lockedTrip.code}.`,
      tripId: lockedTrip._id,
      dedupeKey: `boarding.accepted:${lockedTrip._id}:${passengerUserId}`,
    });

    return { record, passengerCount: lockedTrip.passengerCount, capacity: bus.capacity };
  } catch (error) {
    await Trip.updateOne({ _id: lockedTrip._id }, { $inc: { passengerCount: -1 } });
    if ((error as { code?: number }).code === 11000) {
      throw new AppError('Passenger already boarded this trip', 409, 'DUPLICATE_BOARDING');
    }
    throw error;
  }
}

export async function correctBoarding(
  actor: { userId: string },
  boardingId: string,
  reason: string,
  ip?: string,
) {
  const record = await BoardingRecord.findOneAndUpdate(
    { _id: boardingId, status: 'ACCEPTED' },
    {
      $set: {
        status: 'CORRECTED',
        correctionReason: reason,
        correctedAt: new Date(),
        correctedBy: new mongoose.Types.ObjectId(actor.userId),
      },
    },
    { new: true },
  );

  if (!record) {
    throw new AppError('Accepted boarding record not found', 404, 'NOT_FOUND');
  }

  await Trip.updateOne(
    { _id: record.tripId, passengerCount: { $gt: 0 } },
    { $inc: { passengerCount: -1 } },
  );

  await writeAuditLog({
    actorId: actor.userId,
    action: 'boarding.correct',
    targetType: 'BoardingRecord',
    targetId: String(record._id),
    metadata: { reason },
    ipAddress: ip,
  });

  return record;
}
