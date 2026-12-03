import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import type { EnvConfig } from './config/env.js';
import { createAuthMiddleware } from './middleware/authMiddleware.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAnalyticsRoutes } from './routes/analyticsRoutes.js';
import { createAuthRoutes } from './routes/authRoutes.js';
import { createEmergencyRoutes } from './routes/emergencyRoutes.js';
import { createFeeRoutes } from './routes/feeRoutes.js';
import { createHealthRoutes } from './routes/healthRoutes.js';
import { createNotificationRoutes } from './routes/notificationRoutes.js';
import { createTrackingRoutes } from './routes/trackingRoutes.js';
import { createTransportRoutes } from './routes/transportRoutes.js';
import { createWhatsAppRoutes } from './routes/whatsappRoutes.js';
import { getSocketServer } from './sockets/index.js';

export function createApp(env: EnvConfig) {
  const app = express();
  const auth = createAuthMiddleware(env);

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || origin === env.FRONTEND_URL) {
          callback(null, true);
          return;
        }
        // Allow phone/LAN access in development (same Wi-Fi as the PC).
        if (
          env.NODE_ENV !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?\/?$/.test(
            origin,
          )
        ) {
          callback(null, true);
          return;
        }
        callback(new Error(`CORS blocked for origin: ${origin}`));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

  app.get('/', (_req, res) => {
    res.json({
      name: 'LGU Smart AI Bus Monitoring and Management System API',
      phase: 9,
      docs: '/api/health',
    });
  });

  app.use('/api', createHealthRoutes(env));
  app.use('/api/auth', createAuthRoutes(env, auth));
  app.use('/api/transport', createTransportRoutes(env, auth));
  app.use('/api/transport', createEmergencyRoutes(env, auth));
  app.use(
    '/api/tracking',
    createTrackingRoutes(env, auth, () => getSocketServer()),
  );
  app.use('/api', createFeeRoutes(env, auth));
  app.use('/api/analytics', createAnalyticsRoutes(env, auth));
  app.use('/api', createNotificationRoutes(env, auth));
  app.use('/api', createWhatsAppRoutes(env, auth));

  app.use((_req, res) => {
    res.status(404).json({
      error: 'Not found',
      message: 'This endpoint is not available.',
    });
  });

  app.use(errorHandler);

  return app;
}
