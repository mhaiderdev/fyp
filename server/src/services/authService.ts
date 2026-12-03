import type { Response } from 'express';
import type { EnvConfig } from '../config/env.js';
import { User } from '../models/User.js';
import type { Role } from '../types/roles.js';
import { AppError } from '../utils/errors.js';
import { cnicDigits, formatCnic } from '../utils/cnic.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { writeAuditLog } from '../utils/audit.js';
import {
  AUTH_COOKIE,
  CSRF_COOKIE,
  createCsrfToken,
  createSessionId,
  signAuthToken,
} from '../utils/tokens.js';

const GENERIC_AUTH_FAILURE = 'Invalid email or password';

function cookieOptions(env: EnvConfig, maxAgeMs: number) {
  const secure = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function createAuthService(env: EnvConfig) {
  const maxAgeMs = env.AUTH_TOKEN_TTL_SECONDS * 1000;

  function setAuthCookies(res: Response, user: { _id: { toString(): string }; role: Role }) {
    const sessionId = createSessionId();
    const token = signAuthToken(
      { sub: String(user._id), role: user.role, sid: sessionId },
      env.JWT_SECRET,
      env.AUTH_TOKEN_TTL_SECONDS,
    );
    const csrfToken = createCsrfToken();

    res.cookie(AUTH_COOKIE, token, cookieOptions(env, maxAgeMs));
    res.cookie(CSRF_COOKIE, csrfToken, {
      ...cookieOptions(env, maxAgeMs),
      httpOnly: false,
    });

    return { csrfToken, sessionId };
  }

  function clearAuthCookies(res: Response) {
    res.clearCookie(AUTH_COOKIE, { path: '/' });
    res.clearCookie(CSRF_COOKIE, { path: '/' });
  }

  async function findUserForLogin(identifier: string) {
    const id = identifier.toLowerCase().trim();
    let user = await User.findOne({ email: id }).select('+passwordHash');
    if (user) return user;

    const digits = identifier.replace(/\D/g, '');
    if (digits.length < 10) return null;

    const last11 = digits.slice(-11);
    const last10 = digits.slice(-10);
    const emailCandidates = [
      `d.${digits}@lgu.edu.pk`,
      `d.${last11}@lgu.edu.pk`,
      `d.${last10}@lgu.edu.pk`,
      `d.0${last10}@lgu.edu.pk`,
    ];
    user = await User.findOne({ email: { $in: emailCandidates } }).select('+passwordHash');
    if (user) return user;

    const { DriverProfile } = await import('../models/DriverProfile.js');
    const phoneCandidates = [digits, last11, last10, `0${last10}`];
    const driver = await DriverProfile.findOne({ phone: { $in: phoneCandidates } });
    if (!driver) return null;
    return User.findById(driver.userId).select('+passwordHash');
  }

  async function login(email: string, password: string, ipAddress?: string) {
    const user = await findUserForLogin(email);

    if (!user) {
      throw new AppError(GENERIC_AUTH_FAILURE, 401, 'AUTH_FAILED');
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new AppError(GENERIC_AUTH_FAILURE, 401, 'AUTH_FAILED');
    }

    if (user.status === 'DISABLED') {
      throw new AppError('Account is disabled', 403, 'ACCOUNT_DISABLED');
    }

    user.lastLoginAt = new Date();
    await user.save();

    await writeAuditLog({
      actorId: user._id,
      action: 'auth.login',
      targetType: 'User',
      targetId: String(user._id),
      ipAddress,
    });

    return user;
  }

  async function logout(userId: string | undefined, ipAddress?: string) {
    if (userId) {
      await writeAuditLog({
        actorId: userId,
        action: 'auth.logout',
        targetType: 'User',
        targetId: userId,
        ipAddress,
      });
    }
  }

  async function getCurrentUser(userId: string) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('Session expired or invalid', 401, 'SESSION_INVALID');
    }
    if (user.status === 'DISABLED') {
      throw new AppError('Account is disabled', 403, 'ACCOUNT_DISABLED');
    }
    return user;
  }

  async function resetPassword(
    input: { email: string; cnic: string; password: string },
    ipAddress?: string,
  ) {
    const email = input.email.trim().toLowerCase();
    const user = await User.findOne({ email }).select('+passwordHash +cnic');
    if (!user) {
      throw new AppError('No student/driver account found for this email and CNIC', 404, 'NOT_FOUND');
    }

    if (user.role === 'SYSTEM_ADMIN' || user.role === 'TRANSPORT_MANAGER') {
      throw new AppError(
        'Admin passwords cannot be reset from the login page. Contact a system administrator.',
        403,
        'ADMIN_RESET_FORBIDDEN',
      );
    }

    if (user.role !== 'STUDENT_STAFF' && user.role !== 'DRIVER') {
      throw new AppError('Password reset is only for students and drivers', 403, 'FORBIDDEN');
    }

    if (user.status === 'DISABLED') {
      throw new AppError('Account is disabled', 403, 'ACCOUNT_DISABLED');
    }

    const wanted = cnicDigits(input.cnic);
    let stored = cnicDigits(user.cnic || '');

    if (!stored || stored.length !== 13) {
      if (user.role === 'DRIVER') {
        const { DriverProfile } = await import('../models/DriverProfile.js');
        const profile = await DriverProfile.findOne({ userId: user._id }).select('cnic');
        stored = cnicDigits(profile?.cnic || '');
      } else {
        const { StudentStaffProfile } = await import('../models/StudentStaffProfile.js');
        const profile = await StudentStaffProfile.findOne({ userId: user._id }).select('cnic');
        stored = cnicDigits((profile as { cnic?: string } | null)?.cnic || '');
      }
    }

    if (!stored || stored !== wanted) {
      throw new AppError('Email and CNIC do not match our records', 400, 'CNIC_MISMATCH');
    }

    user.passwordHash = await hashPassword(input.password);
    if (!user.cnic) user.cnic = formatCnic(input.cnic);
    await user.save();

    await writeAuditLog({
      actorId: user._id,
      action: 'auth.reset_password',
      targetType: 'User',
      targetId: String(user._id),
      ipAddress,
    });

    return { email: user.email, role: user.role };
  }

  return {
    setAuthCookies,
    clearAuthCookies,
    login,
    logout,
    getCurrentUser,
    resetPassword,
    hashPassword,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
