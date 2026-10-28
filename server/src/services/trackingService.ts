import { DeviationIncident } from '../models/DeviationIncident.js';
import { LocationUpdate } from '../models/LocationUpdate.js';
import { Route } from '../models/Route.js';
import { StudentLiveLocation } from '../models/StudentLiveLocation.js';
import { StudentStaffProfile } from '../models/StudentStaffProfile.js';
import { Trip } from '../models/Trip.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/errors.js';
import { distanceToPolylineMeters } from '../utils/geo.js';
import { getSystemSettings } from './settingsService.js';
import { notifyRoles } from './notificationService.js';

type IoEmitter = {
  to: (room: string) => { emit: (event: string, payload: unknown) => void };
};

const consecutiveOffRoute = new Map<string, number>();
const consecutiveOnRoute = new Map<string, number>();

export async function submitLocationUpdate(
  actor: { userId: string; role: string },
  input: {
    tripId: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
    speed?: number;
    heading?: number;
    capturedAt?: string;
  },
  io?: IoEmitter,
) {
  if (input.latitude < -90 || input.latitude > 90 || input.longitude < -180 || input.longitude > 180) {
    throw new AppError('Invalid coordinates', 400, 'INVALID_COORDINATES');
  }

  const trip = await Trip.findById(input.tripId);
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
  if (trip.state !== 'IN_PROGRESS') {
    throw new AppError('Location updates are only accepted for active trips', 400, 'TRIP_NOT_ACTIVE');
  }
  if (trip.liveEndsAt && trip.liveEndsAt.getTime() <= Date.now()) {
    const { autoCompleteExpiredTrips } = await import('./tripService.js');
    await autoCompleteExpiredTrips();
    throw new AppError(
      'Trip live session ended after 6 hours. Location sharing has stopped.',
      400,
      'TRIP_EXPIRED',
    );
  }
  if (String(trip.driverUserId) !== actor.userId) {
    throw new AppError('Only the assigned driver may submit location updates', 403, 'FORBIDDEN');
  }

  const settings = await getSystemSettings();
  const receivedAt = new Date();
  const capturedAt = input.capturedAt ? new Date(input.capturedAt) : receivedAt;

  if (trip.lastLocation?.receivedAt && receivedAt < trip.lastLocation.receivedAt) {
    throw new AppError('Stale update rejected', 409, 'STALE_UPDATE');
  }

  if (trip.lastLocation?.receivedAt) {
    const elapsed =
      (receivedAt.getTime() - trip.lastLocation.receivedAt.getTime()) / 1000;
    if (elapsed < settings.locationMinIntervalSeconds) {
      // Throttle silently by returning last accepted without writing duplicate
      return { trip, throttled: true as const };
    }
  }

  await LocationUpdate.create({
    tripId: trip._id,
    busId: trip.busId,
    latitude: input.latitude,
    longitude: input.longitude,
    accuracy: input.accuracy,
    speed: input.speed,
    heading: input.heading,
    capturedAt,
    receivedAt,
  });

  trip.lastLocation = {
    latitude: input.latitude,
    longitude: input.longitude,
    accuracy: input.accuracy,
    speed: input.speed,
    heading: input.heading,
    capturedAt,
    receivedAt,
  };
  await trip.save();

  const route = await Route.findById(trip.routeId);
  let incident = null;
  const deviationEnabled = false;
  if (deviationEnabled && route && route.geometry.length >= 2) {
    const distance = distanceToPolylineMeters(
      { lat: input.latitude, lng: input.longitude },
      route.geometry.map((p) => ({ lat: p.lat, lng: p.lng })),
    );

    const accuracyBuffer = Math.min(input.accuracy ?? 0, 50);
    const threshold = settings.deviationThresholdMeters + accuracyBuffer;
    const tripKey = String(trip._id);

    if (distance > threshold) {
      consecutiveOffRoute.set(tripKey, (consecutiveOffRoute.get(tripKey) || 0) + 1);
      consecutiveOnRoute.set(tripKey, 0);
      const count = consecutiveOffRoute.get(tripKey) || 0;

      if (count >= settings.deviationConsecutiveUpdates) {
        const open = await DeviationIncident.findOne({ tripId: trip._id, status: 'OPEN' });
        if (!open) {
          incident = await DeviationIncident.create({
            tripId: trip._id,
            busId: trip.busId,
            routeId: trip.routeId,
            status: 'OPEN',
            distanceMeters: Math.round(distance),
            latitude: input.latitude,
            longitude: input.longitude,
            consecutiveOffRoute: count,
            detectedAt: receivedAt,
          });
          await notifyRoles(['TRANSPORT_MANAGER', 'SYSTEM_ADMIN'], {
            eventType: 'route.deviation',
            title: 'Route deviation detected',
            message: `Trip ${trip.code} is approximately ${Math.round(distance)}m off route.`,
            tripId: trip._id,
            incidentId: incident._id,
            dedupeKey: `deviation.open:${trip._id}`,
          });
        } else {
          open.distanceMeters = Math.round(distance);
          open.latitude = input.latitude;
          open.longitude = input.longitude;
          open.consecutiveOffRoute = count;
          await open.save();
          incident = open;
        }
      }
    } else {
      consecutiveOnRoute.set(tripKey, (consecutiveOnRoute.get(tripKey) || 0) + 1);
      consecutiveOffRoute.set(tripKey, 0);
      const onCount = consecutiveOnRoute.get(tripKey) || 0;
      if (onCount >= settings.deviationConsecutiveUpdates) {
        const open = await DeviationIncident.findOne({ tripId: trip._id, status: 'OPEN' });
        if (open) {
          open.status = 'RESOLVED';
          open.resolvedAt = receivedAt;
          open.resolutionReason = 'Returned within route threshold';
          await open.save();
          incident = open;
        }
      }
    }
  }

  const payload = {
    tripId: String(trip._id),
    busId: String(trip.busId),
    latitude: input.latitude,
    longitude: input.longitude,
    accuracy: input.accuracy,
    speed: input.speed,
    heading: input.heading,
    capturedAt,
    receivedAt,
    state: trip.state,
  };

  io?.to(`trip:${trip._id}`).emit('location:update', payload);
  io?.to('fleet').emit('location:update', payload);

  return { trip, throttled: false as const, incident };
}

export function isLocationStale(
  lastReceivedAt: Date | undefined,
  staleSeconds: number,
  now = new Date(),
): boolean {
  if (!lastReceivedAt) return true;
  return (now.getTime() - lastReceivedAt.getTime()) / 1000 > staleSeconds;
}

/** Student phone GPS — visible to driver on same route trip + student live map. */
export async function submitStudentLiveLocation(
  actor: { userId: string; role: string },
  input: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    tripId?: string;
  },
  io?: IoEmitter,
) {
  if (actor.role !== 'STUDENT_STAFF') {
    throw new AppError('Only students can submit student live location', 403, 'FORBIDDEN');
  }
  if (input.latitude < -90 || input.latitude > 90 || input.longitude < -180 || input.longitude > 180) {
    throw new AppError('Invalid coordinates', 400, 'INVALID_COORDINATES');
  }

  const profile = await StudentStaffProfile.findOne({ userId: actor.userId });
  if (!profile?.assignedRouteId) {
    throw new AppError('Register a route/stop on My fees first', 400, 'NO_ROUTE');
  }

  const trip =
    (input.tripId
      ? await Trip.findOne({
          _id: input.tripId,
          routeId: profile.assignedRouteId,
          state: 'IN_PROGRESS',
        })
      : null) ||
    (await Trip.findOne({
      routeId: profile.assignedRouteId,
      state: 'IN_PROGRESS',
    }).sort({ updatedAt: -1 }));

  const user = await User.findById(actor.userId).select('name');
  const receivedAt = new Date();

  const doc = await StudentLiveLocation.findOneAndUpdate(
    { userId: actor.userId },
    {
      userId: actor.userId,
      routeId: profile.assignedRouteId,
      tripId: trip?._id,
      latitude: input.latitude,
      longitude: input.longitude,
      accuracy: input.accuracy,
      receivedAt,
      studentName: user?.name || 'Student',
      stopName: profile.selectedStopName || undefined,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  const payload = {
    kind: 'student' as const,
    userId: String(actor.userId),
    tripId: trip ? String(trip._id) : null,
    routeId: String(profile.assignedRouteId),
    latitude: input.latitude,
    longitude: input.longitude,
    accuracy: input.accuracy,
    receivedAt,
    studentName: doc.studentName,
    stopName: doc.stopName,
  };

  if (trip) {
    io?.to(`trip:${String(trip._id)}`).emit('location:update', payload);
    io?.to(`driver:${String(trip.driverUserId)}`).emit('location:update', payload);
  }
  io?.to('fleet').emit('location:update', payload);

  return { ok: true as const, location: payload, tripId: trip ? String(trip._id) : null };
}
