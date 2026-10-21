import type { Request, Response, NextFunction } from 'express';
import type { AuthService } from '../services/authService.js';
import type { UserService } from '../services/userService.js';
import {
  createUserSchema,
  loginSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} from '../validators/authValidators.js';
import { ROLE_PERMISSIONS } from '../types/roles.js';
import { AppError } from '../utils/errors.js';

function clientIp(req: Request): string | undefined {
  return req.ip || req.socket.remoteAddress || undefined;
}

export function createAuthController(authService: AuthService, userService: UserService) {
  return {
    async login(req: Request, res: Response, next: NextFunction) {
      try {
        const input = loginSchema.parse(req.body);
        const user = await authService.login(input.email, input.password, clientIp(req));
        const { csrfToken } = authService.setAuthCookies(res, user);

        res.json({
          user: {
            id: String(user._id),
            name: user.name,
            email: user.email,
            role: user.role,
            universityId: user.universityId ?? null,
            status: user.status,
          },
          permissions: ROLE_PERMISSIONS[user.role],
          csrfToken,
        });
      } catch (error) {
        next(error);
      }
    },

    async logout(req: Request, res: Response, next: NextFunction) {
      try {
        await authService.logout(req.auth?.userId, clientIp(req));
        authService.clearAuthCookies(res);
        res.json({ ok: true });
      } catch (error) {
        next(error);
      }
    },

    async me(req: Request, res: Response, next: NextFunction) {
      try {
        if (!req.auth) {
          throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
        }

        const user = await authService.getCurrentUser(req.auth.userId);
        res.json({
          user: {
            id: String(user._id),
            name: user.name,
            email: user.email,
            role: user.role,
            universityId: user.universityId ?? null,
            status: user.status,
            lastLoginAt: user.lastLoginAt ?? null,
            createdAt: user.createdAt,
          },
          permissions: ROLE_PERMISSIONS[user.role],
        });
      } catch (error) {
        next(error);
      }
    },

    async createUser(req: Request, res: Response, next: NextFunction) {
      try {
        if (!req.auth) {
          throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
        }

        const input = createUserSchema.parse(req.body);
        const user = await userService.createUser(
          { userId: req.auth.userId, role: req.auth.role },
          input,
          clientIp(req),
        );

        res.status(201).json({
          user: {
            id: String(user._id),
            name: user.name,
            email: user.email,
            role: user.role,
            universityId: user.universityId ?? null,
            status: user.status,
          },
        });
      } catch (error) {
        next(error);
      }
    },

    async listUsers(req: Request, res: Response, next: NextFunction) {
      try {
        if (!req.auth) {
          throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
        }

        const users = await userService.listUsers(req.auth.role);
        res.json({
          users: users.map((user) => ({
            id: String(user._id),
            name: user.name,
            email: user.email,
            role: user.role,
            universityId: user.universityId ?? null,
            status: user.status,
            createdAt: user.createdAt,
          })),
        });
      } catch (error) {
        next(error);
      }
    },

    async updateStatus(req: Request, res: Response, next: NextFunction) {
      try {
        if (!req.auth) {
          throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
        }

        const input = updateUserStatusSchema.parse(req.body);
        const user = await userService.setUserStatus(
          { userId: req.auth.userId, role: req.auth.role },
          req.params.id,
          input.status,
          clientIp(req),
        );

        res.json({
          user: {
            id: String(user._id),
            status: user.status,
            role: user.role,
            email: user.email,
            name: user.name,
          },
        });
      } catch (error) {
        next(error);
      }
    },

    async updateRole(req: Request, res: Response, next: NextFunction) {
      try {
        if (!req.auth) {
          throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
        }

        const input = updateUserRoleSchema.parse(req.body);
        const user = await userService.setUserRole(
          { userId: req.auth.userId, role: req.auth.role },
          req.params.id,
          input.role,
          clientIp(req),
        );

        res.json({
          user: {
            id: String(user._id),
            status: user.status,
            role: user.role,
            email: user.email,
            name: user.name,
          },
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
