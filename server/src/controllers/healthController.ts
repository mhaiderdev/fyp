import type { Request, Response } from 'express';
import type { EnvConfig } from '../config/env.js';
import { getDatabaseStatus } from '../config/database.js';

export function createHealthController(env: EnvConfig) {
  return {
    async getHealth(_req: Request, res: Response) {
      const database = getDatabaseStatus();

      let mlService: { reachable: boolean; detail: string } = {
        reachable: false,
        detail: 'Not checked',
      };

      try {
        const response = await fetch(`${env.ML_SERVICE_URL}/health`, {
          signal: AbortSignal.timeout(2500),
        });
        mlService = {
          reachable: response.ok,
          detail: response.ok ? 'ML service healthy' : `HTTP ${response.status}`,
        };
      } catch (error) {
        mlService = {
          reachable: false,
          detail: error instanceof Error ? error.message : 'Unreachable',
        };
      }

      const overallOk = database.connected;

      res.status(overallOk ? 200 : 503).json({
        service: 'lgu-smart-ai-bus-api',
        status: overallOk ? 'ok' : 'degraded',
        timestamp: new Date().toISOString(),
        environment: env.NODE_ENV,
        checks: {
          database,
          mlService,
          googleMapsConfigured: Boolean(env.GOOGLE_MAPS_API_KEY),
        },
      });
    },
  };
}
