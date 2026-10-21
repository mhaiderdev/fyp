import type { Response } from 'express';
import type { EnvConfig } from '../config/env.js';
import { User } from '../models/User.js';
import type { Role } from '../types/roles.js';
import { AppError } from '../utils/errors.js';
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

  async function login(email: string, password: string, ipAddress?: string) {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

    if (!user) {
      throw new AppError(GENERIC_AUTH_FAILURE, 401, 'AUTH_FAILED');
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new AppError(GENERIC_AUTH_FAILURE, 401, 'AUTH_FAILED');
    }

    if (user.status !== 'ACTIVE') {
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
    if (user.status !== 'ACTIVE') {
      throw new AppError('Account is disabled', 403, 'ACCOUNT_DISABLED');
    }
    return user;
  }

  return {
    setAuthCookies,
    clearAuthCookies,
    login,
    logout,
    getCurrentUser,
    hashPassword,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
