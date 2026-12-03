import { Router } from 'express';
import { z } from 'zod';
import type { EnvConfig } from '../config/env.js';
import type { AuthMiddleware } from '../middleware/authMiddleware.js';
import { EMERGENCY_REASONS, EMERGENCY_STATES } from '../models/EmergencyIncident.js';
import {
  acknowledgeEmergency,
  approveEmergency,
  assignBackup,
  cancelEmergency,
  completeEmergency,
  createEmergency,
  getEmergencyDetail,
  listDriverEmergencies,
  listEmergencies,
  listStudentActiveEmergencies,
  startEmergencyBackup,
} from '../services/emergencyService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createEmergencyRoutes(_env: EnvConfig, auth: AuthMiddleware): Router {
  const router = Router();
  const guard = [auth.requireAuth, auth.requireActiveUser] as const;
  const manager = [
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('emergencies:manage'),
  ] as const;

  router.get(
    '/emergencies',
    ...guard,
    auth.requirePermission('emergencies:manage', 'trips:own_view', 'tracking:view_authorized'),
    asyncHandler(async (req, res) => {
      const role = req.auth!.role;
      if (role === 'DRIVER') {
        const emergencies = await listDriverEmergencies(req.auth!.userId);
        res.json({ emergencies });
        return;
      }
      if (role === 'STUDENT_STAFF') {
        const emergencies = await listStudentActiveEmergencies(req.auth!.userId);
        res.json({ emergencies });
        return;
      }
      const state = req.query.state
        ? z.enum(EMERGENCY_STATES).parse(String(req.query.state))
        : undefined;
      const emergencies = await listEmergencies(state ? { state } : undefined);
      res.json({ emergencies });
    }),
  );

  router.get(
    '/emergencies/:id',
    ...guard,
    auth.requirePermission('emergencies:manage', 'trips:own_view', 'tracking:view_authorized'),
    asyncHandler(async (req, res) => {
      const detail = await getEmergencyDetail(req.params.id);
      res.json(detail);
    }),
  );

  router.post(
    '/emergencies',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          reason: z.enum(EMERGENCY_REASONS),
          reasonNotes: z.string().trim().max(500).optional(),
          routeId: z.string().min(1),
          affectedBusId: z.string().min(1),
          affectedTripId: z.string().min(1).optional(),
          latitude: z.number().min(-90).max(90).optional(),
          longitude: z.number().min(-180).max(180).optional(),
        })
        .parse(req.body);
      const emergency = await createEmergency({ userId: req.auth!.userId }, body, req.ip);
      res.status(201).json({ emergency });
    }),
  );

  router.post(
    '/emergencies/:id/assign-backup',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          backupBusId: z.string().min(1),
          backupDriverProfileId: z.string().min(1),
        })
        .parse(req.body);
      const emergency = await assignBackup({ userId: req.auth!.userId }, req.params.id, body, req.ip);
      res.json({ emergency });
    }),
  );

  router.post(
    '/emergencies/:id/approve',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          studentAlertMessage: z.string().trim().min(20).max(1000).optional(),
        })
        .parse(req.body ?? {});
      const emergency = await approveEmergency(
        { userId: req.auth!.userId, role: req.auth!.role },
        req.params.id,
        body,
        req.ip,
      );
      res.json({ emergency });
    }),
  );

  router.post(
    '/emergencies/:id/acknowledge',
    ...guard,
    auth.requireCsrf,
    auth.requireRoles('DRIVER'),
    asyncHandler(async (req, res) => {
      const emergency = await acknowledgeEmergency({ userId: req.auth!.userId }, req.params.id);
      res.json({ emergency });
    }),
  );

  router.post(
    '/emergencies/:id/start',
    ...guard,
    auth.requireCsrf,
    auth.requireRoles('DRIVER'),
    asyncHandler(async (req, res) => {
      const result = await startEmergencyBackup(
        { userId: req.auth!.userId, role: req.auth!.role },
        req.params.id,
      );
      res.json(result);
    }),
  );

  router.post(
    '/emergencies/:id/complete',
    ...manager,
    asyncHandler(async (req, res) => {
      const emergency = await completeEmergency(
        { userId: req.auth!.userId, role: req.auth!.role },
        req.params.id,
        req.ip,
      );
      res.json({ emergency });
    }),
  );

  router.post(
    '/emergencies/:id/cancel',
    ...manager,
    asyncHandler(async (req, res) => {
      const body = z.object({ reason: z.string().trim().min(3).max(500) }).parse(req.body);
      const emergency = await cancelEmergency(
        { userId: req.auth!.userId, role: req.auth!.role },
        req.params.id,
        body.reason,
        req.ip,
      );
      res.json({ emergency });
    }),
  );

  return router;
}
