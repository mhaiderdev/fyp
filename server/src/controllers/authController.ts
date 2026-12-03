import type { Request, Response, NextFunction } from 'express';
import type { AuthService } from '../services/authService.js';
import type { UserService } from '../services/userService.js';
import {
  createUserSchema,
  loginSchema,
  registerDriverSchema,
  registerStudentSchema,
  resetPasswordSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} from '../validators/authValidators.js';
import { driverAccountDetails, registerDriver, registerStudent } from '../services/campusService.js';
import { ROLE_PERMISSIONS } from '../types/roles.js';
import { AppError } from '../utils/errors.js';

function clientIp(req: Request): string | undefined {
  return req.ip || req.socket.remoteAddress || undefined;
}

export function createAuthController(authService: AuthService, userService: UserService) {
  return {
    async registerStudent(req: Request, res: Response, next: NextFunction) {
      try {
        const input = registerStudentSchema.parse(req.body);
        const result = await registerStudent(input);
        res.status(201).json({
          ok: true,
          message: 'Student account created. You can sign in now.',
          ...result,
        });
      } catch (error) {
        next(error);
      }
    },

    async registerDriver(req: Request, res: Response, next: NextFunction) {
      try {
        const input = registerDriverSchema.parse(req.body);
        const result = await registerDriver(input);
        const { csrfToken } = authService.setAuthCookies(res, {
          _id: result.id,
          role: result.role,
        });

        res.status(201).json({
          ok: true,
          user: {
            id: result.id,
            name: result.name,
            email: result.email,
            role: result.role,
            universityId: result.universityId,
            status: result.status,
            phone: result.phone,
            licenseNumber: result.licenseNumber,
            busPlateNumber: result.busPlateNumber,
            busName: result.busName,
            seatCapacity: result.seatCapacity,
          },
          permissions: ROLE_PERMISSIONS[result.role],
          csrfToken,
        });
      } catch (error) {
        next(error);
      }
    },

    async login(req: Request, res: Response, next: NextFunction) {
      try {
        const input = loginSchema.parse(req.body);
        const user = await authService.login(input.email, input.password, clientIp(req));
        const { csrfToken } = authService.setAuthCookies(res, user);
        const driver =
          user.role === 'DRIVER' ? await driverAccountDetails(String(user._id)) : undefined;

        res.json({
          user: {
            id: String(user._id),
            name: user.name,
            email: user.email,
            role: user.role,
            universityId: user.universityId ?? null,
            status: user.status,
            ...driver,
          },
          permissions: ROLE_PERMISSIONS[user.role],
          csrfToken,
        });
      } catch (error) {
        next(error);
      }
    },

    async resetPassword(req: Request, res: Response, next: NextFunction) {
      try {
        const input = resetPasswordSchema.parse(req.body);
        const result = await authService.resetPassword(
          {
            email: input.email,
            cnic: input.cnic,
            password: input.password,
          },
          clientIp(req),
        );
        res.json({
          ok: true,
          message: 'Password updated. You can sign in with your new password.',
          email: result.email,
          role: result.role,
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
        const driver =
          user.role === 'DRIVER' ? await driverAccountDetails(String(user._id)) : undefined;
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
            ...driver,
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

    async deleteUser(req: Request, res: Response, next: NextFunction) {
      try {
        if (!req.auth) {
          throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
        }

        const result = await userService.deleteUser(
          { userId: req.auth.userId, role: req.auth.role },
          req.params.id,
          clientIp(req),
        );

        res.json(result);
      } catch (error) {
        next(error);
      }
    },
  };
}
