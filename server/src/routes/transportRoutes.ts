import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import type { EnvConfig } from '../config/env.js';
import type { AuthMiddleware } from '../middleware/authMiddleware.js';
import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { Route } from '../models/Route.js';
import { Stop } from '../models/Stop.js';
import { Trip } from '../models/Trip.js';
import { User } from '../models/User.js';
import { createTrip, restartOrStartDriverTrip, transitionTrip } from '../services/tripService.js';
import { assignDriverRoute, routeAvailability, searchRoutesByStop } from '../services/campusService.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { pageMeta, paginate, paginationSchema } from '../utils/pagination.js';
import { writeAuditLog } from '../utils/audit.js';

const latLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export function createTransportRoutes(_env: EnvConfig, auth: AuthMiddleware): Router {
  const router = Router();
  const guard = [auth.requireAuth, auth.requireActiveUser] as const;
  const manager = [
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('buses:manage', 'routes:manage', 'trips:manage'),
  ] as const;

  // ---- Buses ----
  router.get(
    '/buses',
    ...guard,
    auth.requirePermission('buses:manage', 'tracking:view_authorized', 'trips:own_view'),
    asyncHandler(async (req, res) => {
      const { page, pageSize, q } = paginationSchema.parse(req.query);
      const filter = q
        ? {
            $or: [
              { code: new RegExp(q, 'i') },
              { displayName: new RegExp(q, 'i') },
              { registrationNumber: new RegExp(q, 'i') },
            ],
          }
        : {};
      const { skip, limit } = paginate(page, pageSize);
      const [total, rows] = await Promise.all([
        Bus.countDocuments(filter),
        Bus.find(filter)
          .populate('assignedDriverUserId', 'name email status')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
      ]);
      res.json({ buses: rows, meta: pageMeta(total, page, pageSize) });
    }),
  );

  router.post(
    '/buses',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          code: z.string().min(2).max(32),
          registrationNumber: z.string().min(2).max(32),
          displayName: z.string().min(2).max(120),
          capacity: z.number().int().positive(),
          status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']).optional(),
          model: z.string().max(80).optional(),
          notes: z.string().max(500).optional(),
        })
        .parse(req.body);
      const bus = await Bus.create(body);
      await writeAuditLog({
        actorId: req.auth!.userId,
        action: 'buses.create',
        targetType: 'Bus',
        targetId: String(bus._id),
      });
      res.status(201).json({ bus });
    }),
  );

  router.patch(
    '/buses/:id',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          displayName: z.string().min(2).max(120).optional(),
          capacity: z.number().int().positive().optional(),
          status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']).optional(),
          model: z.string().max(80).optional(),
          notes: z.string().max(500).optional(),
        })
        .parse(req.body);
      const bus = await Bus.findByIdAndUpdate(req.params.id, body, { new: true });
      if (!bus) throw new AppError('Bus not found', 404, 'NOT_FOUND');
      res.json({ bus });
    }),
  );

  // ---- Routes & stops ----
  router.get(
    '/routes',
    ...guard,
    auth.requirePermission('routes:manage', 'tracking:view_authorized', 'trips:own_view'),
    asyncHandler(async (_req, res) => {
      const routes = await Route.find().sort({ createdAt: -1 });
      res.json({ routes });
    }),
  );

  router.post(
    '/routes',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          code: z.string().min(2).max(32),
          name: z.string().min(2).max(120),
          description: z.string().max(500).optional(),
          geometry: z.array(latLngSchema).default([]),
          active: z.boolean().optional(),
          fare: z.number().min(0).optional(),
          stops: z
            .array(
              z.object({
                name: z.string().min(1).max(120),
                latitude: z.number().min(-90).max(90),
                longitude: z.number().min(-180).max(180),
                sequence: z.number().int().min(0),
                scheduledOffsetMinutes: z.number().int().min(0).optional(),
              }),
            )
            .optional(),
        })
        .parse(req.body);

      const route = await Route.create({
        code: body.code,
        name: body.name,
        description: body.description,
        geometry: body.geometry,
        active: body.active ?? true,
        fare: body.fare ?? 15000,
      });

      if (body.stops?.length) {
        await Stop.insertMany(
          body.stops.map((s) => ({
            ...s,
            routeId: route._id,
            active: true,
          })),
        );
      }

      const stops = await Stop.find({ routeId: route._id }).sort({ sequence: 1 });
      res.status(201).json({ route, stops });
    }),
  );

  router.patch(
    '/routes/:id',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          name: z.string().min(2).max(120).optional(),
          description: z.string().max(500).optional(),
          geometry: z.array(latLngSchema).optional(),
          active: z.boolean().optional(),
        })
        .parse(req.body);
      const route = await Route.findByIdAndUpdate(req.params.id, body, { new: true });
      if (!route) throw new AppError('Route not found', 404, 'NOT_FOUND');
      res.json({ route });
    }),
  );

  router.get(
    '/routes/:id/stops',
    ...guard,
    asyncHandler(async (req, res) => {
      const stops = await Stop.find({ routeId: req.params.id }).sort({ sequence: 1 });
      res.json({ stops });
    }),
  );

  router.put(
    '/routes/:id/stops',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          stops: z.array(
            z.object({
              name: z.string().min(1).max(120),
              latitude: z.number().min(-90).max(90),
              longitude: z.number().min(-180).max(180),
              sequence: z.number().int().min(0),
              scheduledOffsetMinutes: z.number().int().min(0).optional(),
              active: z.boolean().optional(),
            }),
          ),
        })
        .parse(req.body);
      const route = await Route.findById(req.params.id);
      if (!route) throw new AppError('Route not found', 404, 'NOT_FOUND');
      await Stop.deleteMany({ routeId: route._id });
      await Stop.insertMany(body.stops.map((s) => ({ ...s, routeId: route._id, active: s.active ?? true })));
      const stops = await Stop.find({ routeId: route._id }).sort({ sequence: 1 });
      res.json({ stops });
    }),
  );

  // ---- Drivers ----
  router.get(
    '/drivers',
    ...guard,
    auth.requirePermission('buses:manage', 'trips:manage', 'trips:own_view'),
    asyncHandler(async (_req, res) => {
      const drivers = await DriverProfile.find()
        .populate('userId', 'name email status role cnic')
        .populate('assignedRouteId', 'code name')
        .populate('busId', 'code registrationNumber');
      res.json({ drivers });
    }),
  );

  router.post(
    '/drivers',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          userId: z.string().min(1),
          licenseNumber: z.string().min(3).max(64),
          phone: z
            .string()
            .trim()
            .transform((v) => v.replace(/\D/g, ''))
            .refine((v) => !v || /^(0\d{10}|92\d{10})$/.test(v), {
              message: 'Phone must be 03084456467 or 923084456467',
            })
            .optional(),
          emergencyContact: z.string().max(120).optional(),
          notes: z.string().max(500).optional(),
        })
        .parse(req.body);
      const user = await User.findById(body.userId);
      if (!user || user.role !== 'DRIVER') {
        throw new AppError('userId must reference an active DRIVER account', 400, 'INVALID_DRIVER');
      }
      const existing = await DriverProfile.findOne({ userId: body.userId });
      if (existing) throw new AppError('Driver profile already exists for this user', 409);
      const driver = await DriverProfile.create(body);
      res.status(201).json({ driver });
    }),
  );

  router.patch(
    '/drivers/:id/assign-route',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z.object({ routeId: z.string().min(1) }).parse(req.body);
      const driver = await assignDriverRoute(req.params.id, body.routeId);
      res.json({ driver });
    }),
  );

  router.get(
    '/route-availability',
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({ routes: await routeAvailability() });
    }),
  );

  router.get(
    '/stops/search',
    ...guard,
    asyncHandler(async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      res.json({ results: await searchRoutesByStop(q) });
    }),
  );

  // ---- Trips ----
  router.get(
    '/trips',
    ...guard,
    asyncHandler(async (req, res) => {
      const { page, pageSize } = paginationSchema.parse(req.query);
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const filter: Record<string, unknown> = {};
      if (state) filter.state = state;

      const serialize = (rows: Array<{ toObject: () => Record<string, unknown> }>) =>
        rows.map((trip) => {
          const obj = trip.toObject();
          if (req.auth!.role === 'STUDENT_STAFF') delete obj.boardingQrToken;
          return obj;
        });

      if (req.auth!.role === 'DRIVER') {
        filter.driverUserId = req.auth!.userId;
        const trips = await Trip.find(filter)
          .populate('routeId', 'code name')
          .populate('busId', 'code displayName capacity registrationNumber')
          .sort({ scheduledDepartureAt: -1 })
          .limit(50);
        res.json({ trips: serialize(trips), meta: pageMeta(trips.length, 1, 50) });
        return;
      }

      const { skip, limit } = paginate(page, pageSize);
      const [total, trips] = await Promise.all([
        Trip.countDocuments(filter),
        Trip.find(filter)
          .populate('routeId', 'code name')
          .populate('busId', 'code displayName capacity registrationNumber')
          .sort({ scheduledDepartureAt: -1 })
          .skip(skip)
          .limit(limit),
      ]);
      res.json({ trips: serialize(trips), meta: pageMeta(total, page, pageSize) });
    }),
  );

  router.get(
    '/trips/:id',
    ...guard,
    asyncHandler(async (req, res) => {
      const trip = await Trip.findById(req.params.id)
        .populate('routeId')
        .populate('busId')
        .populate('driverId');
      if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
      if (req.auth!.role === 'DRIVER' && String(trip.driverUserId) !== req.auth!.userId) {
        throw new AppError('Forbidden', 403, 'FORBIDDEN');
      }
      const stops = await Stop.find({ routeId: trip.routeId }).sort({ sequence: 1 });
      res.json({ trip, stops });
    }),
  );

  router.post(
    '/trips',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          code: z.string().min(2).max(40).optional(),
          routeId: z.string(),
          busId: z.string(),
          driverProfileId: z.string(),
          scheduledDepartureAt: z.string(),
          scheduledArrivalAt: z.string(),
          dropoffDepartureAt: z.string().optional(),
        })
        .parse(req.body);
      const trip = await createTrip({ userId: req.auth!.userId }, body, req.ip);
      res.status(201).json({ trip });
    }),
  );

  router.post(
    '/trips/:id/start',
    ...guard,
    auth.requireCsrf,
    asyncHandler(async (req, res) => {
      const trip = await transitionTrip(
        { userId: req.auth!.userId, role: req.auth!.role },
        req.params.id,
        'IN_PROGRESS',
        undefined,
        req.ip,
      );
      res.json({ trip });
    }),
  );

  router.post(
    '/trips/start-session',
    ...guard,
    auth.requireCsrf,
    asyncHandler(async (req, res) => {
      const trip = await restartOrStartDriverTrip(
        { userId: req.auth!.userId, role: req.auth!.role },
        req.ip,
      );
      res.json({ trip });
    }),
  );

  router.post(
    '/trips/:id/complete',
    ...guard,
    auth.requireCsrf,
    asyncHandler(async (req, res) => {
      const trip = await transitionTrip(
        { userId: req.auth!.userId, role: req.auth!.role },
        req.params.id,
        'COMPLETED',
        undefined,
        req.ip,
      );
      res.json({ trip });
    }),
  );

  router.post(
    '/trips/:id/cancel',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z.object({ reason: z.string().min(3).max(500) }).parse(req.body);
      const trip = await transitionTrip(
        { userId: req.auth!.userId, role: req.auth!.role },
        req.params.id,
        'CANCELLED',
        { cancellationReason: body.reason },
        req.ip,
      );
      res.json({ trip });
    }),
  );

  router.post(
    '/trips/:id/checklist',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('trips:own_control', 'trips:manage'),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          passengerCountReviewed: z.boolean(),
          safetyChecksCompleted: z.boolean(),
          departureAuthorized: z.boolean(),
        })
        .parse(req.body);
      const trip = await Trip.findById(req.params.id);
      if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
      if (req.auth!.role === 'DRIVER' && String(trip.driverUserId) !== req.auth!.userId) {
        throw new AppError('Forbidden', 403, 'FORBIDDEN');
      }
      trip.departureChecklist = {
        ...body,
        confirmedAt: new Date(),
        confirmedBy: new mongoose.Types.ObjectId(req.auth!.userId),
      };
      await trip.save();
      res.json({ trip });
    }),
  );

  return router;
}
