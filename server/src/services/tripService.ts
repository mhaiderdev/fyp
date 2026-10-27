import mongoose from 'mongoose';
import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { Route } from '../models/Route.js';
import { Trip, type TripState } from '../models/Trip.js';
import { AppError } from '../utils/errors.js';
import { writeAuditLog } from '../utils/audit.js';
import { notifyRoles, notifyUser } from './notificationService.js';

const ALLOWED: Record<TripState, TripState[]> = {
  SCHEDULED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && bStart < aEnd;
}

export async function assertNoAssignmentConflict(input: {
  busId: string;
  driverUserId: string;
  scheduledDepartureAt: Date;
  scheduledArrivalAt: Date;
  excludeTripId?: string;
}) {
  const query: Record<string, unknown> = {
    state: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
    $or: [{ busId: input.busId }, { driverUserId: input.driverUserId }],
  };
  if (input.excludeTripId) query._id = { $ne: input.excludeTripId };

  const candidates = await Trip.find(query);
  for (const trip of candidates) {
    if (
      overlaps(
        input.scheduledDepartureAt,
        input.scheduledArrivalAt,
        trip.scheduledDepartureAt,
        trip.scheduledArrivalAt,
      )
    ) {
      throw new AppError(
        'Bus or driver already has an overlapping scheduled/active trip',
        409,
        'ASSIGNMENT_CONFLICT',
      );
    }
  }
}

export async function createTrip(
  actor: { userId: string },
  input: {
    code: string;
    routeId: string;
    busId: string;
    driverProfileId: string;
    scheduledDepartureAt: string;
    scheduledArrivalAt: string;
  },
  ip?: string,
) {
  const [route, bus, driver] = await Promise.all([
    Route.findById(input.routeId),
    Bus.findById(input.busId),
    DriverProfile.findById(input.driverProfileId),
  ]);

  if (!route || !route.active) throw new AppError('Route not found or inactive', 400, 'INVALID_ROUTE');
  if (!bus || bus.status !== 'ACTIVE')
    throw new AppError('Bus not found or inactive', 400, 'INVALID_BUS');
  if (!driver) throw new AppError('Driver profile not found', 400, 'INVALID_DRIVER');

  const driverUser = await import('../models/User.js').then(({ User }) =>
    User.findById(driver.userId),
  );
  if (!driverUser || driverUser.status !== 'ACTIVE' || driverUser.role !== 'DRIVER') {
    throw new AppError('Driver account is not active', 400, 'INVALID_DRIVER');
  }

  const scheduledDepartureAt = new Date(input.scheduledDepartureAt);
  const scheduledArrivalAt = new Date(input.scheduledArrivalAt);
  if (!(scheduledDepartureAt < scheduledArrivalAt)) {
    throw new AppError('Scheduled arrival must be after departure', 400, 'INVALID_SCHEDULE');
  }

  await assertNoAssignmentConflict({
    busId: String(bus._id),
    driverUserId: String(driverUser._id),
    scheduledDepartureAt,
    scheduledArrivalAt,
  });

  const trip = await Trip.create({
    code: input.code.toUpperCase(),
    routeId: route._id,
    busId: bus._id,
    driverId: driver._id,
    driverUserId: driverUser._id,
    scheduledDepartureAt,
    scheduledArrivalAt,
    state: 'SCHEDULED',
    passengerCount: 0,
  });

  await writeAuditLog({
    actorId: actor.userId,
    action: 'trips.create',
    targetType: 'Trip',
    targetId: String(trip._id),
    ipAddress: ip,
  });

  await notifyUser({
    recipientUserId: driverUser._id,
    eventType: 'trip.assigned',
    title: 'New trip assigned',
    message: `Trip ${trip.code} was assigned to you. Open My trips to start when ready.`,
    tripId: trip._id,
    routeId: trip.routeId,
    dedupeKey: `trip.assigned:${trip._id}`,
  });

  return trip;
}

export async function transitionTrip(
  actor: { userId: string; role: string },
  tripId: string,
  nextState: TripState,
  options?: { cancellationReason?: string },
  ip?: string,
) {
  const trip = await Trip.findById(tripId);
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');

  if (!ALLOWED[trip.state].includes(nextState)) {
    throw new AppError(
      `Cannot transition from ${trip.state} to ${nextState}`,
      400,
      'INVALID_TRANSITION',
    );
  }

  if (nextState === 'IN_PROGRESS') {
    if (actor.role === 'DRIVER' && String(trip.driverUserId) !== actor.userId) {
      throw new AppError('Drivers may only start their own assigned trips', 403, 'FORBIDDEN');
    }
    if (
      actor.role !== 'DRIVER' &&
      actor.role !== 'TRANSPORT_MANAGER' &&
      actor.role !== 'SYSTEM_ADMIN'
    ) {
      throw new AppError('Not authorized to start trips', 403, 'FORBIDDEN');
    }
  }

  if (nextState === 'COMPLETED') {
    if (actor.role === 'DRIVER' && String(trip.driverUserId) !== actor.userId) {
      throw new AppError('Drivers may only complete their own assigned trips', 403, 'FORBIDDEN');
    }
  }

  if (nextState === 'CANCELLED') {
    if (actor.role !== 'TRANSPORT_MANAGER' && actor.role !== 'SYSTEM_ADMIN') {
      throw new AppError('Only managers can cancel trips', 403, 'FORBIDDEN');
    }
    if (!options?.cancellationReason?.trim()) {
      throw new AppError('Cancellation reason is required', 400, 'VALIDATION_ERROR');
    }
  }

  const update: Record<string, unknown> = { state: nextState };
  if (nextState === 'IN_PROGRESS') update.actualDepartureAt = new Date();
  if (nextState === 'COMPLETED') update.actualArrivalAt = new Date();
  if (nextState === 'CANCELLED') {
    update.cancellationReason = options!.cancellationReason!.trim();
    update.cancelledAt = new Date();
    update.cancelledBy = new mongoose.Types.ObjectId(actor.userId);
  }

  // Atomic conditional update avoids replica-set transactions on standalone MongoDB.
  const updated = await Trip.findOneAndUpdate(
    { _id: trip._id, state: trip.state },
    { $set: update },
    { new: true },
  );

  if (!updated) {
    throw new AppError('Trip state changed concurrently; retry the action', 409, 'CONFLICT');
  }

  await writeAuditLog({
    actorId: actor.userId,
    action: `trips.${nextState.toLowerCase()}`,
    targetType: 'Trip',
    targetId: String(updated._id),
    metadata: { reason: options?.cancellationReason },
    ipAddress: ip,
  });

  if (nextState === 'IN_PROGRESS') {
    await notifyRoles(['TRANSPORT_MANAGER', 'SYSTEM_ADMIN', 'STUDENT_STAFF'], {
      eventType: 'trip.started',
      title: 'Trip started',
      message: `Trip ${updated.code} is now in progress.`,
      tripId: updated._id,
      routeId: updated.routeId,
      dedupeKey: `trip.started:${updated._id}`,
    });
  }
  if (nextState === 'CANCELLED') {
    await notifyUser({
      recipientUserId: updated.driverUserId,
      eventType: 'trip.cancelled',
      title: 'Trip cancelled',
      message: `Trip ${updated.code} was cancelled: ${updated.cancellationReason}`,
      tripId: updated._id,
      dedupeKey: `trip.cancelled:${updated._id}`,
    });
    await notifyRoles(['STUDENT_STAFF', 'TRANSPORT_MANAGER', 'SYSTEM_ADMIN'], {
      eventType: 'trip.cancelled',
      title: 'Trip cancelled',
      message: `Trip ${updated.code} was cancelled.`,
      tripId: updated._id,
      dedupeKey: `trip.cancelled.broadcast:${updated._id}`,
    });
  }
  if (nextState === 'COMPLETED') {
    await notifyRoles(['TRANSPORT_MANAGER', 'SYSTEM_ADMIN', 'STUDENT_STAFF'], {
      eventType: 'trip.completed',
      title: 'Trip completed',
      message: `Trip ${updated.code} has been completed.`,
      tripId: updated._id,
      dedupeKey: `trip.completed:${updated._id}`,
    });
    await notifyUser({
      recipientUserId: updated.driverUserId,
      eventType: 'trip.completed',
      title: 'Trip completed',
      message: `Trip ${updated.code} was marked completed.`,
      tripId: updated._id,
      dedupeKey: `trip.completed.driver:${updated._id}`,
    });
  }

  return updated;
}
