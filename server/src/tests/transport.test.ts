import cookieParser from 'cookie-parser';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvConfig } from '../config/env.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { Route } from '../models/Route.js';
import { Trip } from '../models/Trip.js';
import { User } from '../models/User.js';
import { createAuthRoutes } from '../routes/authRoutes.js';
import { createTransportRoutes } from '../routes/transportRoutes.js';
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
  app.use('/api/transport', createTransportRoutes(env, auth));
  app.use(errorHandler);
  return app;
}

function asCookieArray(setCookie: string | string[] | undefined): string[] {
  if (!setCookie) return [];
  return Array.isArray(setCookie) ? setCookie : [setCookie];
}

function csrfFrom(res: request.Response) {
  const match = asCookieArray(res.headers['set-cookie']).find((c) =>
    c.startsWith(`${CSRF_COOKIE}=`),
  );
  return match ? decodeURIComponent(match.split(';')[0].slice(CSRF_COOKIE.length + 1)) : '';
}

async function loginAgent(app: express.Express, email: string, password: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password }).expect(200);
  return { agent, csrf: csrfFrom(res) };
}

describe('Phase 3 transport lifecycle', () => {
  let mongo: MongoMemoryServer;
  let app: express.Express;
  let driverProfileId = '';
  let driver2ProfileId = '';
  let driver2UserId = '';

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
    await Promise.all([
      User.deleteMany({}),
      Bus.deleteMany({}),
      Route.deleteMany({}),
      DriverProfile.deleteMany({}),
      Trip.deleteMany({}),
    ]);

    await User.create({
      name: 'Manager',
      email: 'manager@test.local',
      passwordHash: await hashPassword('ManagerPass12!'),
      role: 'TRANSPORT_MANAGER',
      status: 'ACTIVE',
    });
    const driver = await User.create({
      name: 'Driver One',
      email: 'driver1@test.local',
      passwordHash: await hashPassword('DriverPass12!'),
      role: 'DRIVER',
      status: 'ACTIVE',
    });
    const driver2 = await User.create({
      name: 'Driver Two',
      email: 'driver2@test.local',
      passwordHash: await hashPassword('DriverPass12!'),
      role: 'DRIVER',
      status: 'ACTIVE',
    });
    await User.create({
      name: 'Student',
      email: 'student@test.local',
      passwordHash: await hashPassword('StudentPass12!'),
      role: 'STUDENT_STAFF',
      universityId: 'LGU-T-1',
      status: 'ACTIVE',
    });

    const profile = await DriverProfile.create({ userId: driver._id, licenseNumber: 'LIC-1' });
    const profile2 = await DriverProfile.create({ userId: driver2._id, licenseNumber: 'LIC-2' });
    driverProfileId = String(profile._id);
    driver2ProfileId = String(profile2._id);
    driver2UserId = String(driver2._id);
  });

  it('manager can create a bus and rejects invalid capacity', async () => {
    const { agent, csrf } = await loginAgent(app, 'manager@test.local', 'ManagerPass12!');

    await agent
      .post('/api/transport/buses')
      .set('x-csrf-token', csrf)
      .send({
        code: 'B1',
        registrationNumber: 'REG-1',
        displayName: 'Bus 1',
        capacity: 40,
      })
      .expect(201);

    const bad = await agent
      .post('/api/transport/buses')
      .set('x-csrf-token', csrf)
      .send({
        code: 'B2',
        registrationNumber: 'REG-2',
        displayName: 'Bus 2',
        capacity: 0,
      });
    expect(bad.status).toBe(400);
  });

  it('rejects invalid route coordinates', async () => {
    const { agent, csrf } = await loginAgent(app, 'manager@test.local', 'ManagerPass12!');
    const bad = await agent
      .post('/api/transport/routes')
      .set('x-csrf-token', csrf)
      .send({
        code: 'R1',
        name: 'Bad',
        geometry: [{ lat: 200, lng: 10 }],
      });
    expect(bad.status).toBe(400);
  });

  it('rejects overlapping assignments and protects trip transitions', async () => {
    const { agent: manager, csrf } = await loginAgent(app, 'manager@test.local', 'ManagerPass12!');
    const { agent: driver, csrf: driverCsrf } = await loginAgent(
      app,
      'driver1@test.local',
      'DriverPass12!',
    );
    const { agent: student, csrf: studentCsrf } = await loginAgent(
      app,
      'student@test.local',
      'StudentPass12!',
    );

    const bus = await Bus.create({
      code: 'BX',
      registrationNumber: 'REGX',
      displayName: 'Bus X',
      capacity: 30,
      status: 'ACTIVE',
    });
    const route = await Route.create({
      code: 'RX',
      name: 'Route X',
      active: true,
      geometry: [
        { lat: 31.45, lng: 74.29 },
        { lat: 31.46, lng: 74.3 },
      ],
    });

    const start = new Date(Date.now() + 3600_000).toISOString();
    const end = new Date(Date.now() + 7200_000).toISOString();

    const created = await manager
      .post('/api/transport/trips')
      .set('x-csrf-token', csrf)
      .send({
        code: 'T1',
        routeId: String(route._id),
        busId: String(bus._id),
        driverProfileId,
        scheduledDepartureAt: start,
        scheduledArrivalAt: end,
      })
      .expect(201);

    const conflict = await manager
      .post('/api/transport/trips')
      .set('x-csrf-token', csrf)
      .send({
        code: 'T2',
        routeId: String(route._id),
        busId: String(bus._id),
        driverProfileId,
        scheduledDepartureAt: start,
        scheduledArrivalAt: end,
      });
    expect(conflict.status).toBe(409);

    const tripId = created.body.trip._id;
    const bus2 = await Bus.create({
      code: 'BY',
      registrationNumber: 'REGY',
      displayName: 'Bus Y',
      capacity: 30,
      status: 'ACTIVE',
    });
    const other = await Trip.create({
      code: 'T-OTHER',
      routeId: route._id,
      busId: bus2._id,
      driverId: driver2ProfileId,
      driverUserId: driver2UserId,
      scheduledDepartureAt: new Date(Date.now() + 10_000_000),
      scheduledArrivalAt: new Date(Date.now() + 11_000_000),
      state: 'SCHEDULED',
      passengerCount: 0,
    });

    await driver
      .post(`/api/transport/trips/${other._id}/start`)
      .set('x-csrf-token', driverCsrf)
      .expect(403);

    await driver
      .post(`/api/transport/trips/${tripId}/start`)
      .set('x-csrf-token', driverCsrf)
      .expect(200);

    // Manual complete is disabled — trips auto-end after 6 hours.
    await driver
      .post(`/api/transport/trips/${tripId}/complete`)
      .set('x-csrf-token', driverCsrf)
      .expect(403);

    const { autoCompleteExpiredTrips } = await import('../services/tripService.js');
    await Trip.findByIdAndUpdate(tripId, { liveEndsAt: new Date(Date.now() - 1000) });
    await autoCompleteExpiredTrips();

    await driver
      .post(`/api/transport/trips/${tripId}/start`)
      .set('x-csrf-token', driverCsrf)
      .expect(400);

    await student
      .post('/api/transport/buses')
      .set('x-csrf-token', studentCsrf)
      .send({
        code: 'HACK',
        registrationNumber: 'HACK',
        displayName: 'Hack',
        capacity: 10,
      })
      .expect(403);
  });

  it('retains cancelled trips in history', async () => {
    const { agent, csrf } = await loginAgent(app, 'manager@test.local', 'ManagerPass12!');

    const bus = await Bus.create({
      code: 'BZ',
      registrationNumber: 'REGZ',
      displayName: 'Bus Z',
      capacity: 20,
      status: 'ACTIVE',
    });
    const route = await Route.create({
      code: 'RZ',
      name: 'Route Z',
      active: true,
      geometry: [{ lat: 31.4, lng: 74.2 }],
    });

    const created = await agent
      .post('/api/transport/trips')
      .set('x-csrf-token', csrf)
      .send({
        code: 'T-CANCEL',
        routeId: String(route._id),
        busId: String(bus._id),
        driverProfileId,
        scheduledDepartureAt: new Date(Date.now() + 5000_000).toISOString(),
        scheduledArrivalAt: new Date(Date.now() + 6000_000).toISOString(),
      })
      .expect(201);

    await agent
      .post(`/api/transport/trips/${created.body.trip._id}/cancel`)
      .set('x-csrf-token', csrf)
      .send({ reason: 'Weather delay' })
      .expect(200);

    const listed = await agent.get('/api/transport/trips?state=CANCELLED').expect(200);
    expect(listed.body.trips.some((t: { code: string }) => t.code === 'T-CANCEL')).toBe(true);
  });
});
