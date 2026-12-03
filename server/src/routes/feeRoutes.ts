import { Router } from 'express';
import { z } from 'zod';
import type { EnvConfig } from '../config/env.js';
import type { AuthMiddleware } from '../middleware/authMiddleware.js';
import { FeeRecord, FEE_STATUSES } from '../models/FeeRecord.js';
import { updateFeeStatus, upsertFee } from '../services/feeService.js';
import {
  correctBoarding,
  issueBoardingToken,
  verifyBoarding,
} from '../services/boardingService.js';
import { BoardingRecord } from '../models/BoardingRecord.js';
import {
  applyBoardingCard,
  markPassIssued,
  renewBoardingChallan,
  studentBoardingPass,
  studentScanTripQr,
} from '../services/campusService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createFeeRoutes(env: EnvConfig, auth: AuthMiddleware): Router {
  const router = Router();
  const guard = [auth.requireAuth, auth.requireActiveUser] as const;

  router.get(
    '/fees/me',
    ...guard,
    auth.requirePermission('fees:own_view', 'fees:manage'),
    asyncHandler(async (req, res) => {
      const fees = await FeeRecord.find({ userId: req.auth!.userId }).sort({ period: -1 });
      res.json({ fees, paymentGatewayConfigured: false });
    }),
  );

  router.get(
    '/fees',
    ...guard,
    auth.requirePermission('fees:manage'),
    asyncHandler(async (_req, res) => {
      const fees = await FeeRecord.find().populate('userId', 'name email universityId').sort({ updatedAt: -1 });
      res.json({ fees, paymentGatewayConfigured: false });
    }),
  );

  router.post(
    '/fees',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('fees:manage'),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          userId: z.string(),
          period: z.string().min(2).max(40),
          amount: z.number().min(0),
          currency: z.string().optional(),
          status: z.enum(FEE_STATUSES).optional(),
          dueDate: z.string().optional(),
          paymentReference: z.string().optional(),
          notes: z.string().optional(),
        })
        .parse(req.body);
      const fee = await upsertFee({ userId: req.auth!.userId }, body, req.ip);
      res.status(201).json({ fee });
    }),
  );

  router.patch(
    '/fees/:id/status',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('fees:manage'),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          status: z.enum(FEE_STATUSES),
          paymentReference: z.string().optional(),
          notes: z.string().optional(),
        })
        .parse(req.body);
      const fee = await updateFeeStatus(
        { userId: req.auth!.userId },
        req.params.id,
        body.status,
        body.paymentReference,
        body.notes,
        req.ip,
      );
      res.json({ fee });
    }),
  );

  router.post(
    '/boarding/token',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('fees:own_view', 'boarding:own_history'),
    asyncHandler(async (req, res) => {
      const body = z.object({ tripId: z.string() }).parse(req.body);
      const token = await issueBoardingToken(req.auth!.userId, body.tripId);
      res.status(201).json({ token });
    }),
  );

  router.post(
    '/boarding/verify',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('passengers:verify_own_trip', 'fees:manage', 'trips:manage'),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          tripId: z.string(),
          token: z.string().optional(),
          passengerUserId: z.string().optional(),
        })
        .parse(req.body);
      const result = await verifyBoarding(
        { userId: req.auth!.userId, role: req.auth!.role },
        body,
        req.ip,
      );
      res.json(result);
    }),
  );

  router.get(
    '/boarding/trip/:tripId',
    ...guard,
    auth.requirePermission('passengers:verify_own_trip', 'fees:manage', 'trips:manage', 'boarding:own_history'),
    asyncHandler(async (req, res) => {
      const records = await BoardingRecord.find({ tripId: req.params.tripId })
        .populate('passengerUserId', 'name email universityId')
        .sort({ lastScanAt: -1, boardedAt: -1 });
      res.json({ records });
    }),
  );

  router.post(
    '/boarding/:id/correct',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('fees:manage', 'trips:manage'),
    asyncHandler(async (req, res) => {
      const body = z.object({ reason: z.string().min(3).max(500) }).parse(req.body);
      const record = await correctBoarding({ userId: req.auth!.userId }, req.params.id, body.reason, req.ip);
      res.json({ record });
    }),
  );

  router.get(
    '/boarding/card',
    ...guard,
    auth.requirePermission('boarding:own_history', 'fees:own_view'),
    asyncHandler(async (req, res) => {
      const data = await studentBoardingPass(req.auth!.userId);
      res.json(data);
    }),
  );

  router.post(
    '/boarding/apply',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('boarding:own_history', 'fees:own_view'),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          fullName: z
            .string()
            .trim()
            .min(3)
            .max(120)
            .regex(/^[A-Za-z]+(?: [A-Za-z]+)+$/, 'Full name may only contain letters'),
          guardianName: z
            .string()
            .trim()
            .min(3)
            .max(120)
            .regex(/^[A-Za-z]+(?: [A-Za-z]+)+$/, 'Guardian name may only contain letters'),
          guardianAddress: z.string().min(5).max(300),
          studentAddress: z.string().min(5).max(300),
          studentPhone: z
            .string()
            .trim()
            .transform((v) => v.replace(/\D/g, ''))
            .refine((v) => /^(0\d{10}|92\d{10})$/.test(v), {
              message: 'Phone must be 03084456467 or 923084456467',
            }),
          guardianPhone: z
            .string()
            .trim()
            .transform((v) => v.replace(/\D/g, ''))
            .refine((v) => /^(0\d{10}|92\d{10})$/.test(v), {
              message: 'Phone must be 03084456467 or 923084456467',
            }),
          rollNumber: z
            .string()
            .trim()
            .transform((v) => v.toUpperCase())
            .refine((v) => /^[A-Z]{2,}-\d{2}\/[A-Z]{2,}\/\d{3}$/.test(v), {
              message: 'Roll number must look like SP-23/BSCS/070',
            }),
          routeId: z.string().min(1),
          selectedStopName: z.string().min(1).max(120).optional(),
        })
        .parse(req.body);
      const result = await applyBoardingCard(req.auth!.userId, body);
      res.status(201).json(result);
    }),
  );

  router.post(
    '/boarding/pass',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('boarding:own_history', 'fees:own_view'),
    asyncHandler(async (req, res) => {
      const data = await markPassIssued(req.auth!.userId);
      res.json(data);
    }),
  );

  /** Next-month challan from saved profile — student does not re-enter details. */
  router.post(
    '/boarding/challan/next',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('boarding:own_history', 'fees:own_view'),
    asyncHandler(async (req, res) => {
      const data = await renewBoardingChallan(req.auth!.userId);
      res.status(201).json(data);
    }),
  );

  router.post(
    '/boarding/scan-qr',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('boarding:own_history', 'fees:own_view'),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          token: z.string().min(6),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
        })
        .parse(req.body);
      const coords =
        typeof body.latitude === 'number' && typeof body.longitude === 'number'
          ? { latitude: body.latitude, longitude: body.longitude }
          : undefined;
      const result = await studentScanTripQr(env, req.auth!, body.token, coords);
      res.json(result);
    }),
  );

  router.get(
    '/boarding/me',
    ...guard,
    auth.requirePermission('boarding:own_history'),
    asyncHandler(async (req, res) => {
      const records = await BoardingRecord.find({ passengerUserId: req.auth!.userId }).sort({
        boardedAt: -1,
      });
      res.json({ records });
    }),
  );

  return router;
}
