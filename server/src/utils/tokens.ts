import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Role } from '../types/roles.js';

export const AUTH_COOKIE = 'lgu_auth';
export const CSRF_COOKIE = 'lgu_csrf';

export type AuthTokenPayload = {
  sub: string;
  role: Role;
  sid: string;
};

export function createSessionId(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function signAuthToken(
  payload: AuthTokenPayload,
  secret: string,
  expiresInSeconds: number,
): string {
  return jwt.sign(payload, secret, {
    expiresIn: expiresInSeconds,
    algorithm: 'HS256',
  });
}

export function verifyAuthToken(token: string, secret: string): AuthTokenPayload {
  const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (typeof decoded !== 'object' || decoded === null) {
    throw new Error('Invalid token payload');
  }

  const { sub, role, sid } = decoded as Partial<AuthTokenPayload>;
  if (!sub || !role || !sid) {
    throw new Error('Invalid token payload');
  }

  return { sub, role, sid };
}

export function createCsrfToken(): string {
  return crypto.randomBytes(24).toString('hex');
}
