import crypto from 'crypto';
import mongoose from 'mongoose';
import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { Route } from '../models/Route.js';
import { Trip, type TripState } from '../models/Trip.js';
import { AppError } from '../utils/errors.js';
import { writeAuditLog } from '../utils/audit.js';
import { notifyRoles, notifyRouteStudents, notifyUser } from './notificationService.js';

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
    code?: string;
    routeId: string;
    busId: string;
    driverProfileId: string;
    scheduledDepartureAt: string;
    scheduledArrivalAt: string;
    dropoffDepartureAt?: string;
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

  const existingRouteTrip = await Trip.findOne({
    routeId: route._id,
    state: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
  });
  if (existingRouteTrip) {
    throw new AppError(
      `Route ${route.code} already has an active trip (${existingRouteTrip.code}). Cancel/complete it before creating another.`,
      409,
      'ROUTE_TRIP_EXISTS',
    );
  }

  const driverUser = await import('../models/User.js').then(({ User }) =>
    User.findById(driver.userId),
  );
  if (!driverUser || driverUser.role !== 'DRIVER' || driverUser.status === 'DISABLED') {
    throw new AppError('Driver account is not available', 400, 'INVALID_DRIVER');
  }

  // Scheduling a trip assigns the route and activates a pending driver.
  if (driverUser.status === 'PENDING') {
    driverUser.status = 'ACTIVE';
    await driverUser.save();
  }
  if (!driver.assignedRouteId || String(driver.assignedRouteId) !== String(route._id)) {
    driver.assignedRouteId = route._id;
    await driver.save();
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

  const dropoffDepartureAt = input.dropoffDepartureAt
    ? new Date(input.dropoffDepartureAt)
    : scheduledArrivalAt;

  const autoCode = `TRIP-${route.code}-${Date.now().toString().slice(-8)}`;
  const tripCode = (input.code?.trim() || autoCode).toUpperCase();

  // Keep one stable QR token per route across recreations after cancel/complete.
  const previousRouteTrip = await Trip.findOne({ routeId: route._id })
    .sort({ updatedAt: -1 })
    .select('boardingQrToken');
  const boardingQrToken =
    previousRouteTrip?.boardingQrToken || crypto.randomBytes(18).toString('base64url');

  const trip = await Trip.create({
    code: tripCode,
    routeId: route._id,
    busId: bus._id,
    driverId: driver._id,
    driverUserId: driverUser._id,
    scheduledDepartureAt,
    scheduledArrivalAt,
    dropoffDepartureAt,
    boardingQrToken,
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
    // Only the assigned driver starts the trip — admin only creates/schedules.
    if (actor.role !== 'DRIVER' || String(trip.driverUserId) !== actor.userId) {
      throw new AppError('Only the assigned driver can start this trip', 403, 'FORBIDDEN');
    }
  }

  if (nextState === 'COMPLETED') {
    // Manual complete disabled — trip auto-ends 6 hours after driver start.
    if (actor.role !== 'SYSTEM') {
      throw new AppError(
        'Trips end automatically 6 hours after start. Manual complete is disabled.',
        403,
        'AUTO_END_ONLY',
      );
    }
  }

  if (nextState === 'CANCELLED') {
    if (actor.role !== 'TRANSPORT_MANAGER' && actor.role !== 'SYSTEM_ADMIN') {
      throw new AppError('Only admins can cancel trips', 403, 'FORBIDDEN');
    }
    if (trip.state !== 'SCHEDULED') {
      throw new AppError(
        'Only scheduled (not started) trips can be cancelled. Live trips end automatically after 6 hours.',
        400,
        'INVALID_TRANSITION',
      );
    }
    if (!options?.cancellationReason?.trim()) {
      throw new AppError('Cancellation reason is required', 400, 'VALIDATION_ERROR');
    }
  }

  const update: Record<string, unknown> = { state: nextState };
  if (nextState === 'IN_PROGRESS') {
    const now = new Date();
    update.actualDepartureAt = now;
    update.liveEndsAt = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  }
  if (nextState === 'COMPLETED') {
    update.actualArrivalAt = new Date();
    update.liveEndsAt = undefined;
  }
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
    await notifyRoles(['TRANSPORT_MANAGER', 'SYSTEM_ADMIN'], {
      eventType: 'trip.started',
      title: 'Trip started',
      message: `Trip ${updated.code} is now in progress.`,
      tripId: updated._id,
      routeId: updated.routeId,
      dedupeKey: `trip.started:${updated._id}`,
    });
    // Only students on THIS route (same bus assignment) — not every student / other drivers.
    await notifyRouteStudents(updated.routeId, {
      eventType: 'trip.started',
      title: 'Your bus trip started',
      message: `Trip ${updated.code} on your route is now live. Open Live map for ETA to your stop.`,
      tripId: updated._id,
      routeId: updated.routeId,
      dedupeKey: `trip.started.route:${updated._id}`,
    });
    await notifyUser({
      recipientUserId: updated.driverUserId,
      eventType: 'trip.started',
      title: 'Trip started',
      message: `Your trip ${updated.code} is in progress. Share GPS from My trips.`,
      tripId: updated._id,
      routeId: updated.routeId,
      dedupeKey: `trip.started.driver:${updated._id}`,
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
    await notifyRoles(['TRANSPORT_MANAGER', 'SYSTEM_ADMIN'], {
      eventType: 'trip.cancelled',
      title: 'Trip cancelled',
      message: `Trip ${updated.code} was cancelled.`,
      tripId: updated._id,
      dedupeKey: `trip.cancelled.admin:${updated._id}`,
    });
    await notifyRouteStudents(updated.routeId, {
      eventType: 'trip.cancelled',
      title: 'Trip cancelled',
      message: `Trip ${updated.code} on your route was cancelled.`,
      tripId: updated._id,
      routeId: updated.routeId,
      dedupeKey: `trip.cancelled.route:${updated._id}`,
    });
  }
  if (nextState === 'COMPLETED') {
    await notifyRoles(['TRANSPORT_MANAGER', 'SYSTEM_ADMIN'], {
      eventType: 'trip.completed',
      title: 'Trip completed',
      message: `Trip ${updated.code} has been completed.`,
      tripId: updated._id,
      dedupeKey: `trip.completed:${updated._id}`,
    });
    await notifyRouteStudents(updated.routeId, {
      eventType: 'trip.completed',
      title: 'Trip completed',
      message: `Trip ${updated.code} on your route has ended.`,
      tripId: updated._id,
      routeId: updated.routeId,
      dedupeKey: `trip.completed.route:${updated._id}`,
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

export async function restartOrStartDriverTrip(actor: { userId: string; role: string }, ip?: string) {
  if (actor.role !== 'DRIVER') {
    throw new AppError('Only drivers can start their live trip session', 403, 'FORBIDDEN');
  }

  const active = await Trip.findOne({ driverUserId: actor.userId, state: 'IN_PROGRESS' });
  if (active) return active;

  const scheduled = await Trip.findOne({ driverUserId: actor.userId, state: 'SCHEDULED' }).sort({
    scheduledDepartureAt: 1,
  });
  if (scheduled) {
    return transitionTrip(actor, String(scheduled._id), 'IN_PROGRESS', undefined, ip);
  }

  throw new AppError(
    'No scheduled trip found. Ask Admin to schedule a trip for your bus/route, then tap Start trip.',
    400,
    'NO_TRIP',
  );
}

export async function autoCompleteExpiredTrips() {
  const due = await Trip.find({
    state: 'IN_PROGRESS',
    liveEndsAt: { $lte: new Date() },
  });
  for (const trip of due) {
    try {
      await transitionTrip(
        { userId: String(trip.driverUserId), role: 'SYSTEM' },
        String(trip._id),
        'COMPLETED',
      );
      const { getSocketServer } = await import('../sockets/index.js');
      const io = getSocketServer();
      io?.to(`trip:${String(trip._id)}`).emit('trip:completed', {
        tripId: String(trip._id),
        reason: 'auto_6h',
      });
      io?.to(`driver:${String(trip.driverUserId)}`).emit('trip:completed', {
        tripId: String(trip._id),
        reason: 'auto_6h',
      });
    } catch (error) {
      console.warn('[trips] auto-complete failed', String(trip._id), error);
    }
  }
  return due.length;
}
