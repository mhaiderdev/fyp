import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { EnvConfig } from '../config/env.js';
import type { AuthMiddleware } from '../middleware/authMiddleware.js';
import { createAuthController } from '../controllers/authController.js';
import { createAuthService } from '../services/authService.js';
import { createUserService } from '../services/userService.js';

export function createAuthRoutes(env: EnvConfig, auth: AuthMiddleware): Router {
  const router = Router();
  const authService = createAuthService(env);
  const userService = createUserService();
  const controller = createAuthController(authService, userService);

  const loginLimiter = rateLimit({
    windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
    max: env.LOGIN_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many login attempts. Please try again later.',
      code: 'RATE_LIMITED',
    },
  });

  router.post('/register/student', loginLimiter, (req, res, next) => {
    void controller.registerStudent(req, res, next);
  });

  router.post('/register/driver', loginLimiter, (req, res, next) => {
    void controller.registerDriver(req, res, next);
  });

  router.post('/login', loginLimiter, (req, res, next) => {
    void controller.login(req, res, next);
  });

  router.post('/reset-password', loginLimiter, (req, res, next) => {
    void controller.resetPassword(req, res, next);
  });

  router.post('/logout', auth.optionalAuth, auth.requireCsrf, (req, res, next) => {
    void controller.logout(req, res, next);
  });

  router.get('/me', auth.requireAuth, auth.requireActiveUser, (req, res, next) => {
    void controller.me(req, res, next);
  });

  router.get(
    '/users',
    auth.requireAuth,
    auth.requireActiveUser,
    auth.requirePermission('users:manage', 'users:manage_limited'),
    (req, res, next) => {
      void controller.listUsers(req, res, next);
    },
  );

  router.post(
    '/users',
    auth.requireAuth,
    auth.requireActiveUser,
    auth.requireCsrf,
    auth.requirePermission('users:manage', 'users:manage_limited'),
    (req, res, next) => {
      void controller.createUser(req, res, next);
    },
  );

  router.patch(
    '/users/:id/status',
    auth.requireAuth,
    auth.requireActiveUser,
    auth.requireCsrf,
    auth.requirePermission('users:manage', 'users:manage_limited'),
    (req, res, next) => {
      void controller.updateStatus(req, res, next);
    },
  );

  router.patch(
    '/users/:id/role',
    auth.requireAuth,
    auth.requireActiveUser,
    auth.requireCsrf,
    auth.requirePermission('users:manage'),
    (req, res, next) => {
      void controller.updateRole(req, res, next);
    },
  );

  router.delete(
    '/users/:id',
    auth.requireAuth,
    auth.requireActiveUser,
    auth.requireCsrf,
    auth.requirePermission('users:manage', 'users:manage_limited'),
    (req, res, next) => {
      void controller.deleteUser(req, res, next);
    },
  );

  return router;
}
