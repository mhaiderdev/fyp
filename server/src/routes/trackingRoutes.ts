import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import type { Server } from 'socket.io';
import type { EnvConfig } from '../config/env.js';
import type { AuthMiddleware } from '../middleware/authMiddleware.js';
import { DeviationIncident } from '../models/DeviationIncident.js';
import { LocationUpdate } from '../models/LocationUpdate.js';
import { Stop } from '../models/Stop.js';
import { Trip } from '../models/Trip.js';
import { createEtaService } from '../services/etaService.js';
import { getSystemSettings } from '../services/settingsService.js';
import { isLocationStale, submitLocationUpdate } from '../services/trackingService.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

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

  router.get(
    '/live',
    ...guard,
    auth.requirePermission('tracking:view_authorized', 'trips:manage', 'trips:own_view'),
    asyncHandler(async (req, res) => {
      const settings = await getSystemSettings();
      const filter: Record<string, unknown> = { state: 'IN_PROGRESS' };
      if (req.auth!.role === 'DRIVER') filter.driverUserId = req.auth!.userId;

      const trips = await Trip.find(filter)
        .populate('busId', 'code displayName')
        .populate('routeId', 'code name geometry');

      const tripsWithEta = await Promise.all(
        trips.map(async (trip) => {
          const loc = trip.lastLocation;
          const hasFix =
            typeof loc?.latitude === 'number' &&
            typeof loc?.longitude === 'number' &&
            Boolean(loc?.receivedAt);
          const stale = isLocationStale(loc?.receivedAt, settings.staleLocationSeconds);

          let eta: {
            stopName: string;
            stopId: string;
            predictedRemainingMinutes: number;
            predictedArrivalAt: string | null;
            source: string;
          } | null = null;

          try {
            const destination = await Stop.findOne({ routeId: trip.routeId, active: true }).sort({
              sequence: -1,
            });
            if (destination) {
              const prediction = await etaService.predictForTripStop(
                String(trip._id),
                String(destination._id),
              );
              const seconds = Number(prediction.predicted_remaining_seconds);
              eta = {
                stopName: destination.name,
                stopId: String(destination._id),
                predictedRemainingMinutes: Number.isFinite(seconds)
                  ? Math.max(1, Math.round(seconds / 60))
                  : 1,
                predictedArrivalAt:
                  typeof prediction.predicted_arrival_at === 'string'
                    ? prediction.predicted_arrival_at
                    : null,
                source: String(prediction.source || prediction.status || 'unknown'),
              };
            }
          } catch {
            eta = null;
          }

          return {
            id: String(trip._id),
            code: trip.code,
            bus: trip.busId,
            route: trip.routeId,
            passengerCount: trip.passengerCount,
            scheduledDepartureAt: trip.scheduledDepartureAt,
            scheduledArrivalAt: trip.scheduledArrivalAt,
            lastLocation: hasFix ? loc : null,
            stale: hasFix ? stale : true,
            live: hasFix && !stale,
            eta,
          };
        }),
      );

      res.json({
        staleThresholdSeconds: settings.staleLocationSeconds,
        googleMapsConfigured: Boolean(env.GOOGLE_MAPS_API_KEY),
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
