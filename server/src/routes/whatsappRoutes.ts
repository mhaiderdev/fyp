import { Router } from 'express';
import type { EnvConfig } from '../config/env.js';
import type { AuthMiddleware } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getWhatsAppWebStatus, startWhatsAppWebGateway } from '../services/whatsappWebGateway.js';

export function createWhatsAppRoutes(env: EnvConfig, auth: AuthMiddleware): Router {
  const router = Router();
  const admin = [auth.requireAuth, auth.requireRoles('SYSTEM_ADMIN', 'TRANSPORT_MANAGER')];

  router.get(
    '/whatsapp/status',
    ...admin,
    asyncHandler(async (_req, res) => {
      const { getSystemSettings } = await import('../services/settingsService.js');
      const settings = await getSystemSettings();
      const web = getWhatsAppWebStatus();
      const autoSend = settings.guardianWhatsAppAutoSend !== false;
      // Auto-ON by default: keep trying to stay connected whenever auto-send is enabled.
      if (autoSend && env.WHATSAPP_WEB_ENABLED && web.status !== 'ready' && web.status !== 'qr') {
        void startWhatsAppWebGateway();
      }
      res.json({
        autoSend,
        webEnabled: env.WHATSAPP_WEB_ENABLED,
        cloudConfigured: Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID),
        webhookConfigured: Boolean(env.WHATSAPP_WEBHOOK_URL),
        ...getWhatsAppWebStatus(),
      });
    }),
  );

  router.post(
    '/whatsapp/reconnect',
    ...admin,
    auth.requireCsrf,
    asyncHandler(async (_req, res) => {
      if (!env.WHATSAPP_WEB_ENABLED) {
        res.status(400).json({ error: 'WHATSAPP_WEB_ENABLED is off in server/.env' });
        return;
      }
      void startWhatsAppWebGateway();
      res.json({ ok: true, ...getWhatsAppWebStatus() });
    }),
  );

  return router;
}
