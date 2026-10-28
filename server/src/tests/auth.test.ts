import cookieParser from 'cookie-parser';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvConfig } from '../config/env.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { User } from '../models/User.js';
import { createAuthRoutes } from '../routes/authRoutes.js';
import { hashPassword } from '../utils/password.js';
import { CSRF_COOKIE } from '../utils/tokens.js';

const env: EnvConfig = {
  NODE_ENV: 'test',
  PORT: 4000,
  FRONTEND_URL: 'http://localhost:5173',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
  JWT_SECRET: 'test-jwt-secret-key-32chars!!',
  ML_SERVICE_URL: 'http://localhost:8000',
  GOOGLE_MAPS_API_KEY: '',
  SOCKET_PATH: '/socket.io',
  SOCKET_CORS_ORIGIN: 'http://localhost:5173',
  AUTH_TOKEN_TTL_SECONDS: 3600,
  LOGIN_RATE_LIMIT_WINDOW_MS: 60_000,
  LOGIN_RATE_LIMIT_MAX: 1000,
  WHATSAPP_WEB_ENABLED: false,
  WHATSAPP_WEBHOOK_URL: '',
};

function createTestApp() {
  const app = express();
  const auth = createAuthMiddleware(env);
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', createAuthRoutes(env, auth));
  app.use(errorHandler);
  return app;
}

function asCookieArray(setCookie: string | string[] | undefined): string[] {
  if (!setCookie) return [];
  return Array.isArray(setCookie) ? setCookie : [setCookie];
}

function extractCookieValue(
  setCookie: string | string[] | undefined,
  name: string,
): string | undefined {
  const match = asCookieArray(setCookie).find((value) => value.startsWith(`${name}=`));
  if (!match) return undefined;
  return decodeURIComponent(match.split(';')[0].slice(name.length + 1));
}

describe('Phase 2 authentication', () => {
  let mongo: MongoMemoryServer;
  let app: express.Express;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    app = createTestApp();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});

    await User.create({
      name: 'System Admin',
      email: 'admin@lgu.edu.pk',
      passwordHash: await hashPassword('AdminPass123!'),
      role: 'SYSTEM_ADMIN',
      status: 'ACTIVE',
    });

    await User.create({
      name: 'Disabled User',
      email: 'disabled@lgu.edu.pk',
      passwordHash: await hashPassword('DisabledPass1!'),
      role: 'STUDENT_STAFF',
      universityId: 'LGU-DISABLED-1',
      status: 'DISABLED',
    });

    await User.create({
      name: 'Campus Driver',
      email: 'driver@lgu.edu.pk',
      passwordHash: await hashPassword('DriverPass12!'),
      role: 'DRIVER',
      status: 'ACTIVE',
    });
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@lgu.edu.pk', password: 'AdminPass123!' })
      .expect(200);

    expect(res.body.user.role).toBe('SYSTEM_ADMIN');
    expect(res.body.user.email).toBe('admin@lgu.edu.pk');
    expect(res.headers['set-cookie']).toBeTruthy();
  });

  it('rejects incorrect credentials without revealing account existence', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@lgu.edu.pk', password: 'wrong-password' })
      .expect(401);

    expect(res.body.error).toBe('Invalid email or password');
  });

  it('rejects disabled accounts', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'disabled@lgu.edu.pk', password: 'DisabledPass1!' })
      .expect(403);

    expect(res.body.code).toBe('ACCOUNT_DISABLED');
  });

  it('blocks drivers from manager user-management endpoints', async () => {
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login')
      .send({ email: 'driver@lgu.edu.pk', password: 'DriverPass12!' })
      .expect(200);

    const csrf = extractCookieValue(login.headers['set-cookie'], CSRF_COOKIE);

    await agent.get('/api/auth/users').expect(403);

    await agent
      .post('/api/auth/users')
      .set('x-csrf-token', csrf || '')
      .send({
        name: 'Hacker',
        email: 'hacker@lgu.edu.pk',
        password: 'HackerPass12!',
        role: 'SYSTEM_ADMIN',
      })
      .expect(403);
  });

  it('prevents ordinary users from elevating themselves to admin', async () => {
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login')
      .send({ email: 'driver@lgu.edu.pk', password: 'DriverPass12!' })
      .expect(200);

    const csrf = extractCookieValue(login.headers['set-cookie'], CSRF_COOKIE);
    const me = await agent.get('/api/auth/me').expect(200);

    await agent
      .patch(`/api/auth/users/${me.body.user.id}/role`)
      .set('x-csrf-token', csrf || '')
      .send({ role: 'SYSTEM_ADMIN' })
      .expect(403);
  });

  it('returns current user and invalidates session on logout', async () => {
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login')
      .send({ email: 'admin@lgu.edu.pk', password: 'AdminPass123!' })
      .expect(200);

    const csrf = extractCookieValue(login.headers['set-cookie'], CSRF_COOKIE);

    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/logout').set('x-csrf-token', csrf || '').expect(200);
    await agent.get('/api/auth/me').expect(401);
  });

  it('rejects unauthenticated access to /me', async () => {
    await request(app).get('/api/auth/me').expect(401);
  });
});
