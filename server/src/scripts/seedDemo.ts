/**
 * Seeds a demo fleet, route (Lahore-area coordinates), users, trip, and fee.
 * Does not overwrite an existing SYSTEM_ADMIN password.
 */
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.js';
import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { FeeRecord } from '../models/FeeRecord.js';
import { Route } from '../models/Route.js';
import { Stop } from '../models/Stop.js';
import { Trip } from '../models/Trip.js';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/password.js';
import { SystemConfig, DEFAULT_SYSTEM_SETTINGS } from '../models/SystemConfig.js';

async function ensureUser(input: {
  name: string;
  email: string;
  role: 'SYSTEM_ADMIN' | 'TRANSPORT_MANAGER' | 'DRIVER' | 'STUDENT_STAFF';
  password: string;
  universityId?: string;
}) {
  let user = await User.findOne({ email: input.email.toLowerCase() });
  if (user) return user;
  user = await User.create({
    name: input.name,
    email: input.email.toLowerCase(),
    role: input.role,
    universityId: input.universityId,
    passwordHash: await hashPassword(input.password),
    status: 'ACTIVE',
  });
  return user;
}

async function main() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI);

  await SystemConfig.findOneAndUpdate(
    { key: 'transport' },
    { key: 'transport', value: DEFAULT_SYSTEM_SETTINGS },
    { upsert: true },
  );

  const admin = await ensureUser({
    name: 'System Administrator',
    email: env.SEED_ADMIN_EMAIL || 'admin@lgu.edu.pk',
    role: 'SYSTEM_ADMIN',
    password: env.SEED_ADMIN_PASSWORD || 'change-me-now-please',
  });

  const manager = await ensureUser({
    name: 'Transport Manager',
    email: 'manager@lgu.edu.pk',
    role: 'TRANSPORT_MANAGER',
    password: 'ManagerPass12!',
  });

  const driverUser = await ensureUser({
    name: 'Demo Driver',
    email: 'driver@lgu.edu.pk',
    role: 'DRIVER',
    password: 'DriverPass12!',
  });

  const student = await ensureUser({
    name: 'Demo Student',
    email: 'student@lgu.edu.pk',
    role: 'STUDENT_STAFF',
    password: 'StudentPass12!',
    universityId: 'LGU-STU-1001',
  });

  let driverProfile = await DriverProfile.findOne({ userId: driverUser._id });
  if (!driverProfile) {
    driverProfile = await DriverProfile.create({
      userId: driverUser._id,
      licenseNumber: 'LGU-LIC-1001',
      phone: '0300-0000000',
    });
  }

  let bus = await Bus.findOne({ code: 'LGU-01' });
  if (!bus) {
    bus = await Bus.create({
      code: 'LGU-01',
      registrationNumber: 'LEH-2026-01',
      displayName: 'Campus Shuttle 1',
      capacity: 40,
      status: 'ACTIVE',
      model: 'Coaster',
    });
  }

  let route = await Route.findOne({ code: 'R-CAMPUS' });
  if (!route) {
    route = await Route.create({
      code: 'R-CAMPUS',
      name: 'LGU Campus Loop (demo)',
      description: 'Synthetic Lahore-area demo geometry — not an official university timetable.',
      active: true,
      geometry: [
        { lat: 31.4504, lng: 74.2945 },
        { lat: 31.4600, lng: 74.3000 },
        { lat: 31.4700, lng: 74.3100 },
        { lat: 31.4800, lng: 74.3200 },
      ],
    });
    await Stop.insertMany([
      { routeId: route._id, name: 'LGU Main Gate', latitude: 31.4504, longitude: 74.2945, sequence: 0, active: true },
      { routeId: route._id, name: 'Phase Stop', latitude: 31.4600, longitude: 74.3000, sequence: 1, active: true },
      { routeId: route._id, name: 'City Link', latitude: 31.4800, longitude: 74.3200, sequence: 2, active: true },
    ]);
  }

  const existingTrip = await Trip.findOne({ code: 'DEMO-TRIP-1' });
  if (!existingTrip) {
    const departure = new Date(Date.now() + 30 * 60_000);
    const arrival = new Date(Date.now() + 90 * 60_000);
    await Trip.create({
      code: 'DEMO-TRIP-1',
      routeId: route._id,
      busId: bus._id,
      driverId: driverProfile._id,
      driverUserId: driverUser._id,
      scheduledDepartureAt: departure,
      scheduledArrivalAt: arrival,
      state: 'SCHEDULED',
      passengerCount: 0,
    });
  }

  await FeeRecord.findOneAndUpdate(
    { userId: student._id, period: 'FALL-2026' },
    {
      userId: student._id,
      period: 'FALL-2026',
      amount: 15000,
      currency: 'PKR',
      status: 'PAID',
      managedManually: true,
      lastChangedBy: manager._id,
      paymentReference: 'DEMO-MANUAL',
    },
    { upsert: true },
  );

  console.log('[seed:demo] Ready');
  console.log(`  admin:   ${admin.email}`);
  console.log(`  manager: manager@lgu.edu.pk / ManagerPass12!`);
  console.log(`  driver:  driver@lgu.edu.pk / DriverPass12!`);
  console.log(`  student: student@lgu.edu.pk / StudentPass12!`);
  console.log('  Demo geometry is synthetic for development — not official LGU route data.');

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
