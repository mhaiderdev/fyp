import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import type { Server } from 'socket.io';
import type { EnvConfig } from '../config/env.js';
import type { AuthMiddleware } from '../middleware/authMiddleware.js';
import { DeviationIncident } from '../models/DeviationIncident.js';
import { LocationUpdate } from '../models/LocationUpdate.js';
import { Stop } from '../models/Stop.js';
import { StudentStaffProfile } from '../models/StudentStaffProfile.js';
import { Trip } from '../models/Trip.js';
import { createEtaService } from '../services/etaService.js';
import { getSystemSettings } from '../services/settingsService.js';
import { resolveStopCoordinates } from '../data/stopCoordinates.js';
import {
  isLocationStale,
  submitLocationUpdate,
  submitStudentLiveLocation,
} from '../services/trackingService.js';
import { StudentLiveLocation } from '../models/StudentLiveLocation.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function etaPayload(
  stop: { _id: unknown; name: string },
  prediction: { predicted_remaining_seconds?: unknown; predicted_arrival_at?: unknown; source?: unknown; status?: unknown },
) {
  const seconds = Number(prediction.predicted_remaining_seconds);
  return {
    stopName: stop.name,
    stopId: String(stop._id),
    predictedRemainingMinutes: Number.isFinite(seconds) ? Math.max(1, Math.round(seconds / 60)) : 1,
    predictedArrivalAt:
      typeof prediction.predicted_arrival_at === 'string' ? prediction.predicted_arrival_at : null,
    source: String(prediction.source || prediction.status || 'unknown'),
  };
}

export function createTrackingRoutes(
  env: EnvConfig,
  auth: AuthMiddleware,
  getIo: () => Server | null,
): Router {
  const router = Router();
  const etaService = createEtaService(env);
  const guard = [auth.requireAuth, auth.requireActiveUser] as const;

  router.post(
    '/location',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('location:own_submit'),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          tripId: z.string(),
          latitude: z.number(),
          longitude: z.number(),
          accuracy: z.number().optional(),
          speed: z.number().optional(),
          heading: z.number().optional(),
          capturedAt: z.string().optional(),
        })
        .parse(req.body);

      const result = await submitLocationUpdate(
        { userId: req.auth!.userId, role: req.auth!.role },
        body,
        getIo() ?? undefined,
      );
      res.json(result);
    }),
  );

  router.post(
    '/student-location',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('location:student_submit'),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          latitude: z.number(),
          longitude: z.number(),
          accuracy: z.number().optional(),
          tripId: z.string().optional(),
        })
        .parse(req.body);
      const result = await submitStudentLiveLocation(
        { userId: req.auth!.userId, role: req.auth!.role },
        body,
        getIo() ?? undefined,
      );
      res.json(result);
    }),
  );

  router.get(
    '/live',
    ...guard,
    auth.requirePermission('tracking:view_authorized', 'trips:manage', 'trips:own_view'),
    asyncHandler(async (req, res) => {
      const settings = await getSystemSettings();
      const filter: Record<string, unknown> = { state: 'IN_PROGRESS' };
      if (req.auth!.role === 'DRIVER') filter.driverUserId = req.auth!.userId;

      let studentProfile: {
        assignedRouteId?: unknown;
        selectedStopName?: string | null;
      } | null = null;
      if (req.auth!.role === 'STUDENT_STAFF') {
        studentProfile = await StudentStaffProfile.findOne({ userId: req.auth!.userId })
          .select('assignedRouteId selectedStopName')
          .lean();
        if (studentProfile?.assignedRouteId) {
          filter.routeId = studentProfile.assignedRouteId;
        } else {
          // No route assigned → no live trips for this student.
          res.json({
            staleThresholdSeconds: settings.staleLocationSeconds,
            googleMapsConfigured: Boolean(env.GOOGLE_MAPS_API_KEY),
            trips: [],
            myStop: null,
          });
          return;
        }
      }

      const trips = await Trip.find(filter)
        .populate('busId', 'code displayName registrationNumber')
        .populate('routeId', 'code name geometry');

      let myStopDoc =
        studentProfile?.assignedRouteId && studentProfile.selectedStopName
          ? await Stop.findOne({
              routeId: studentProfile.assignedRouteId,
              active: true,
              name: new RegExp(
                `^${String(studentProfile.selectedStopName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
                'i',
              ),
            })
          : null;

      // If stop row has placeholder/wrong coords, remap from landmark dictionary.
      if (myStopDoc?.name) {
        const fixed = resolveStopCoordinates(myStopDoc.name);
        if (
          Math.abs(myStopDoc.latitude - fixed.latitude) > 0.002 ||
          Math.abs(myStopDoc.longitude - fixed.longitude) > 0.002
        ) {
          myStopDoc.latitude = fixed.latitude;
          myStopDoc.longitude = fixed.longitude;
          await Stop.updateOne(
            { _id: myStopDoc._id },
            { $set: { latitude: fixed.latitude, longitude: fixed.longitude } },
          );
        }
      }

      const tripsWithEta = await Promise.all(
        trips.map(async (trip) => {
          const loc = trip.lastLocation;
          const hasFix =
            typeof loc?.latitude === 'number' &&
            typeof loc?.longitude === 'number' &&
            Boolean(loc?.receivedAt);
          const stale = isLocationStale(loc?.receivedAt, settings.staleLocationSeconds);

          let eta: ReturnType<typeof etaPayload> | null = null;
          let pickupEta: ReturnType<typeof etaPayload> | null = null;
          let dropoffEta: ReturnType<typeof etaPayload> | null = null;

          try {
            const dropStop = await Stop.findOne({ routeId: trip.routeId, active: true }).sort({
              sequence: -1,
            });
            if (dropStop) {
              const prediction = await etaService.predictForTripStop(
                String(trip._id),
                String(dropStop._id),
              );
              dropoffEta = etaPayload(dropStop, prediction);
              eta = dropoffEta;
            }
            if (myStopDoc) {
              const prediction = await etaService.predictForTripStop(
                String(trip._id),
                String(myStopDoc._id),
              );
              pickupEta = etaPayload(myStopDoc, prediction);
              // Student: ETA = bus (wherever it is, e.g. Harbanspura) → registered stop (e.g. Kalma Chowk).
              eta = pickupEta;
            }
          } catch {
            eta = pickupEta || dropoffEta;
          }

          return {
            id: String(trip._id),
            code: trip.code,
            bus: trip.busId,
            route: trip.routeId,
            driverUserId: String(trip.driverUserId),
            passengerCount: trip.passengerCount,
            scheduledDepartureAt: trip.scheduledDepartureAt,
            scheduledArrivalAt: trip.scheduledArrivalAt,
            lastLocation: hasFix ? loc : null,
            stale: hasFix ? stale : true,
            live: hasFix && !stale,
            eta,
            pickupEta,
            dropoffEta,
          };
        }),
      );

      // Live student GPS peers on these trips' routes (driver sees students; student sees self + others optional).
      const routeIds = [
        ...new Set(
          trips
            .map((t) => String((t.routeId as { _id?: unknown })?._id || t.routeId))
            .filter(Boolean),
        ),
      ];
      const staleMs = settings.staleLocationSeconds * 1000;
      const cutoff = new Date(Date.now() - Math.max(staleMs, 120_000));
      const studentLocs =
        routeIds.length === 0
          ? []
          : await StudentLiveLocation.find({
              routeId: { $in: routeIds },
              receivedAt: { $gte: cutoff },
            }).lean();

      const students = studentLocs.map((s) => ({
        id: String(s.userId),
        name: s.studentName || 'Student',
        stopName: s.stopName || null,
        lat: s.latitude,
        lng: s.longitude,
        tripId: s.tripId ? String(s.tripId) : null,
        receivedAt: s.receivedAt,
        stale: isLocationStale(s.receivedAt, settings.staleLocationSeconds),
        isMe: String(s.userId) === req.auth!.userId,
      }));

      res.json({
        staleThresholdSeconds: settings.staleLocationSeconds,
        googleMapsConfigured: Boolean(env.GOOGLE_MAPS_API_KEY),
        myStop: myStopDoc
          ? {
              id: String(myStopDoc._id),
              name: myStopDoc.name,
              lat: myStopDoc.latitude,
              lng: myStopDoc.longitude,
              sequence: myStopDoc.sequence,
            }
          : null,
        students,
        trips: tripsWithEta,
      });
    }),
  );

  router.get(
    '/trips/:id/locations',
    ...guard,
    auth.requirePermission('tracking:view_authorized', 'trips:manage', 'trips:own_view'),
    asyncHandler(async (req, res) => {
      const trip = await Trip.findById(req.params.id);
      if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
      if (req.auth!.role === 'DRIVER' && String(trip.driverUserId) !== req.auth!.userId) {
        throw new AppError('Forbidden', 403, 'FORBIDDEN');
      }
      const locations = await LocationUpdate.find({ tripId: trip._id })
        .sort({ receivedAt: 1 })
        .limit(2000);
      res.json({ locations });
    }),
  );

  router.get(
    '/incidents',
    ...guard,
    auth.requirePermission('analytics:view', 'trips:manage'),
    asyncHandler(async (req, res) => {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const filter = status ? { status } : {};
      const incidents = await DeviationIncident.find(filter).sort({ detectedAt: -1 }).limit(200);
      res.json({ incidents });
    }),
  );

  router.post(
    '/incidents/:id/resolve',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('trips:manage'),
    asyncHandler(async (req, res) => {
      const body = z.object({ reason: z.string().min(3).max(500) }).parse(req.body);
      const incident = await DeviationIncident.findById(req.params.id);
      if (!incident) throw new AppError('Incident not found', 404, 'NOT_FOUND');
      incident.status = 'RESOLVED';
      incident.resolvedAt = new Date();
      incident.resolutionReason = body.reason;
      incident.resolvedBy = new mongoose.Types.ObjectId(req.auth!.userId);
      await incident.save();
      res.json({ incident });
    }),
  );

  router.get(
    '/eta',
    ...guard,
    auth.requirePermission('tracking:view_authorized', 'trips:manage', 'analytics:view'),
    asyncHandler(async (req, res) => {
      const tripId = String(req.query.tripId || '');
      const stopId = String(req.query.stopId || '');
      if (!tripId || !stopId) throw new AppError('tripId and stopId are required', 400);
      const eta = await etaService.predictForTripStop(tripId, stopId);
      res.json({ eta });
    }),
  );

  return router;
}
