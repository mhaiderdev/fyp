import type { NextFunction, Request, Response } from 'express';
import type { EnvConfig } from '../config/env.js';
import { User } from '../models/User.js';
import type { Permission, Role } from '../types/roles.js';
import { roleHasPermission } from '../types/roles.js';
import { AppError } from '../utils/errors.js';
import { AUTH_COOKIE, CSRF_COOKIE, verifyAuthToken } from '../utils/tokens.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function createAuthMiddleware(env: EnvConfig) {
  function requireAuth(req: Request, _res: Response, next: NextFunction) {
    try {
      const token = req.cookies?.[AUTH_COOKIE];
      if (!token) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }

      const payload = verifyAuthToken(token, env.JWT_SECRET);
      req.auth = {
        userId: payload.sub,
        role: payload.role,
        sessionId: payload.sid,
      };
      next();
    } catch {
      next(new AppError('Session expired or invalid', 401, 'SESSION_INVALID'));
    }
  }

  function optionalAuth(req: Request, _res: Response, next: NextFunction) {
    try {
      const token = req.cookies?.[AUTH_COOKIE];
      if (token) {
        const payload = verifyAuthToken(token, env.JWT_SECRET);
        req.auth = {
          userId: payload.sub,
          role: payload.role,
          sessionId: payload.sid,
        };
      }
    } catch {
      // ignore invalid optional auth
    }
    next();
  }

  async function requireActiveUser(req: Request, _res: Response, next: NextFunction) {
    try {
      if (!req.auth) {
        throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
      }

      const user = await User.findById(req.auth.userId).select('_id role status');
      if (!user) {
        throw new AppError('Session expired or invalid', 401, 'SESSION_INVALID');
      }
      if (user.status === 'DISABLED') {
        throw new AppError('Account is disabled', 403, 'ACCOUNT_DISABLED');
      }
      if (user.role !== req.auth.role) {
        throw new AppError('Session expired or invalid', 401, 'SESSION_INVALID');
      }

      next();
    } catch (error) {
      next(error);
    }
  }

  function requirePermission(...permissions: Permission[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
      if (!req.auth) {
        next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
        return;
      }

      const allowed = permissions.some((permission) =>
        roleHasPermission(req.auth!.role, permission),
      );

      if (!allowed) {
        next(new AppError('You do not have permission for this action', 403, 'FORBIDDEN'));
        return;
      }

      next();
    };
  }

  function requireRoles(...roles: Role[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
      if (!req.auth) {
        next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
        return;
      }

      if (!roles.includes(req.auth.role)) {
        next(new AppError('You do not have permission for this action', 403, 'FORBIDDEN'));
        return;
      }

      next();
    };
  }

  function requireCsrf(req: Request, _res: Response, next: NextFunction) {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE];
    const headerToken = req.get('x-csrf-token');

    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
      next(new AppError('CSRF validation failed', 403, 'CSRF_INVALID'));
      return;
    }

    next();
  }

  return {
    requireAuth,
    optionalAuth,
    requireActiveUser,
    requirePermission,
    requireRoles,
    requireCsrf,
  };
}

export type AuthMiddleware = ReturnType<typeof createAuthMiddleware>;
