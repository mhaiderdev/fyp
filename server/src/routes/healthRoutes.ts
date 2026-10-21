import { Router } from 'express';
import type { EnvConfig } from '../config/env.js';
import { createHealthController } from '../controllers/healthController.js';

export function createHealthRoutes(env: EnvConfig): Router {
  const router = Router();
  const controller = createHealthController(env);

  router.get('/health', (req, res) => {
    void controller.getHealth(req, res);
  });

  return router;
}
