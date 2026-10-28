import { Router } from 'express';
import type { EnvConfig } from '../config/env.js';
import type { AuthMiddleware } from '../middleware/authMiddleware.js';
import { getAnalyticsDashboard } from '../services/analyticsService.js';
import { getSystemSettings, updateSystemSettings } from '../services/settingsService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { z } from 'zod';

export function createAnalyticsRoutes(_env: EnvConfig, auth: AuthMiddleware): Router {
  const router = Router();
  const guard = [auth.requireAuth, auth.requireActiveUser] as const;

  router.get(
    '/dashboard',
    ...guard,
    auth.requirePermission('analytics:view'),
    asyncHandler(async (req, res) => {
      const from = typeof req.query.from === 'string' ? new Date(req.query.from) : undefined;
      const to = typeof req.query.to === 'string' ? new Date(req.query.to) : undefined;
      const data = await getAnalyticsDashboard({
        from,
        to,
        routeId: typeof req.query.routeId === 'string' ? req.query.routeId : undefined,
        busId: typeof req.query.busId === 'string' ? req.query.busId : undefined,
        driverUserId:
          typeof req.query.driverUserId === 'string' ? req.query.driverUserId : undefined,
        state: typeof req.query.state === 'string' ? req.query.state : undefined,
      });

      // Attach ETA MAE from ML if available
      try {
        const evalRes = await fetch(`${_env.ML_SERVICE_URL}/evaluation`, {
          signal: AbortSignal.timeout(2500),
        });
        if (evalRes.ok) {
          const evaluation = (await evalRes.json()) as { selected?: { mae_minutes?: number } };
          data.kpis.etaModelMaeMinutes = evaluation.selected?.mae_minutes ?? null;
        }
      } catch {
        // leave null
      }

      res.json(data);
    }),
  );

  router.get(
    '/export.csv',
    ...guard,
    auth.requirePermission('analytics:view'),
    asyncHandler(async (req, res) => {
      const data = await getAnalyticsDashboard({
        from: typeof req.query.from === 'string' ? new Date(req.query.from) : undefined,
        to: typeof req.query.to === 'string' ? new Date(req.query.to) : undefined,
        routeId: typeof req.query.routeId === 'string' ? req.query.routeId : undefined,
        busId: typeof req.query.busId === 'string' ? req.query.busId : undefined,
        state: typeof req.query.state === 'string' ? req.query.state : undefined,
      });

      const header = 'code,state,routeId,busId,scheduledDepartureAt,scheduledArrivalAt,actualArrivalAt,delayMinutes\n';
      const rows = data.trips
        .map((t) =>
          [
            t.code,
            t.state,
            t.routeId,
            t.busId,
            t.scheduledDepartureAt,
            t.scheduledArrivalAt,
            t.actualArrivalAt ?? '',
            t.delayMinutes ?? '',
          ].join(','),
        )
        .join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="trip-report.csv"');
      res.send(header + rows);
    }),
  );

  router.get(
    '/settings',
    ...guard,
    auth.requirePermission('system:configure', 'trips:manage'),
    asyncHandler(async (_req, res) => {
      res.json({ settings: await getSystemSettings() });
    }),
  );

  router.patch(
    '/settings',
    ...guard,
    auth.requireCsrf,
    auth.requirePermission('system:configure'),
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          staleLocationSeconds: z.number().int().positive().optional(),
          deviationThresholdMeters: z.number().positive().optional(),
          deviationConsecutiveUpdates: z.number().int().positive().optional(),
          onTimeToleranceMinutes: z.number().positive().optional(),
          boardingTokenTtlMinutes: z.number().int().positive().optional(),
          feeEligibleStatuses: z.array(z.string()).optional(),
          locationMinIntervalSeconds: z.number().int().positive().optional(),
          timezoneDisplay: z.string().optional(),
          guardianWhatsAppAutoSend: z.boolean().optional(),
        })
        .parse(req.body);
      const settings = await updateSystemSettings(body);
      // Keep WhatsApp gateway running whenever auto-send is ON (default).
      if (settings.guardianWhatsAppAutoSend !== false) {
        const { startWhatsAppWebGateway } = await import('../services/whatsappWebGateway.js');
        void startWhatsAppWebGateway();
      }
      res.json({ settings });
    }),
  );

  return router;
}
