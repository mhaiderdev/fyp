/**
 * Seeds a demo fleet, route (Lahore-area coordinates), users, trip, and fee.
 * Does not overwrite an existing SYSTEM_ADMIN password.
 */
import crypto from 'crypto';
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.js';
import { Bus } from '../models/Bus.js';
import { DriverProfile } from '../models/DriverProfile.js';
import { FeeRecord } from '../models/FeeRecord.js';
import { Notification } from '../models/Notification.js';
import { Route } from '../models/Route.js';
import { Stop } from '../models/Stop.js';
import { StudentStaffProfile } from '../models/StudentStaffProfile.js';
import { Trip } from '../models/Trip.js';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/password.js';
import { SystemConfig, DEFAULT_SYSTEM_SETTINGS } from '../models/SystemConfig.js';
import { notifyUser } from '../services/notificationService.js';
import { seedLguRoutes } from './seedLguRoutes.js';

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

  const lguRouteCount = await seedLguRoutes();
  console.log(`[seed:demo] LGU official routes upserted: ${lguRouteCount}`);

  const admin = await ensureUser({
    name: 'System Administrator',
    email: env.SEED_ADMIN_EMAIL || 'admin@lgu.edu.pk',
    role: 'SYSTEM_ADMIN',
    password: env.SEED_ADMIN_PASSWORD || 'change-me-now-please',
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
      licenseNumber: 'LEH-2026-01',
      phone: '03000000000',
      busRegistrationNumber: 'LEH-2026-01',
    });
  } else {
    driverProfile.busRegistrationNumber = driverProfile.busRegistrationNumber || 'LEH-2026-01';
    driverProfile.phone = (driverProfile.phone || '03000000000').replace(/\D/g, '') || '03000000000';
    await driverProfile.save();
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
      assignedDriverUserId: driverUser._id,
    });
  } else {
    bus.assignedDriverUserId = driverUser._id;
    await bus.save();
  }
  driverProfile.busId = bus._id;
  await driverProfile.save();

  // User-provided campus-area points (placeholder stop names until Transport names them).
  const campusGeometry = [
    { lat: 31.466352, lng: 74.443526 },
    { lat: 31.469434, lng: 74.447457 },
    { lat: 31.475728, lng: 74.445884 },
    { lat: 31.469877, lng: 74.437684 },
  ];
  const campusStops = [
    { name: 'Stop 1', latitude: 31.466352, longitude: 74.443526, sequence: 0 },
    { name: 'Stop 2', latitude: 31.469434, longitude: 74.447457, sequence: 1 },
    { name: 'Stop 3', latitude: 31.475728, longitude: 74.445884, sequence: 2 },
    { name: 'Stop 4', latitude: 31.469877, longitude: 74.437684, sequence: 3 },
  ];

  let route = await Route.findOne({ code: 'R-CAMPUS' });
  if (!route) {
    route = await Route.create({
      code: 'R-CAMPUS',
      name: 'LGU Campus Loop (demo)',
      description:
        'Campus-area demo geometry from user coordinates. Stop labels are placeholders pending official LGU names.',
      active: true,
      fare: 15000,
      geometry: campusGeometry,
    });
  } else {
    route.geometry = campusGeometry;
    route.fare = route.fare ?? 15000;
    route.description =
      'Campus-area demo geometry from user coordinates. Stop labels are placeholders pending official LGU names.';
    await route.save();
  }

  driverProfile.assignedRouteId = route._id;
  await driverProfile.save();

  await StudentStaffProfile.findOneAndUpdate(
    { userId: student._id },
    {
      userId: student._id,
      universityId: student.universityId || 'LGU-STU-1001',
      rollNumber: student.universityId || 'LGU-STU-1001',
      guardianName: 'Demo Guardian',
      guardianAddress: 'Lahore Garrison University area',
      studentAddress: 'LGU student hostel',
      phone: '03007654321',
      guardianPhone: '03001234567',
      assignedRouteId: route._id,
      boardingCardStatus: 'PAID',
    },
    { upsert: true },
  );

  await Stop.deleteMany({ routeId: route._id });
  await Stop.insertMany(
    campusStops.map((s) => ({
      routeId: route!._id,
      name: s.name,
      latitude: s.latitude,
      longitude: s.longitude,
      sequence: s.sequence,
      active: true,
    })),
  );

  // Demo timetable (PKT): campus loop ~45 minutes. Not an official LGU schedule.
  function demoWindow() {
    const departure = new Date();
    departure.setHours(7, 30, 0, 0);
    const arrival = new Date();
    arrival.setHours(8, 15, 0, 0);
    // If today's window already passed, schedule for tomorrow morning.
    if (arrival.getTime() < Date.now()) {
      departure.setDate(departure.getDate() + 1);
      arrival.setDate(arrival.getDate() + 1);
    }
    return { departure, arrival };
  }

  const { departure, arrival } = demoWindow();
  const dropoff = new Date(departure);
  dropoff.setHours(16, 0, 0, 0);
  if (dropoff.getTime() <= departure.getTime()) {
    dropoff.setDate(dropoff.getDate() + 1);
  }
  const boardingQrToken = crypto.randomBytes(18).toString('base64url');
  const existingTrip = await Trip.findOne({ code: 'DEMO-TRIP-1' });
  if (!existingTrip) {
    await Trip.create({
      code: 'DEMO-TRIP-1',
      routeId: route._id,
      busId: bus._id,
      driverId: driverProfile._id,
      driverUserId: driverUser._id,
      scheduledDepartureAt: departure,
      scheduledArrivalAt: arrival,
      dropoffDepartureAt: dropoff,
      boardingQrToken,
      state: 'SCHEDULED',
      passengerCount: 0,
    });
  } else {
    // Always reset demo trip so driver can Start trip again after testing.
    existingTrip.scheduledDepartureAt = departure;
    existingTrip.scheduledArrivalAt = arrival;
    existingTrip.dropoffDepartureAt = dropoff;
    existingTrip.boardingQrToken = existingTrip.boardingQrToken || boardingQrToken;
    existingTrip.routeId = route._id;
    existingTrip.busId = bus._id;
    existingTrip.driverId = driverProfile._id;
    existingTrip.driverUserId = driverUser._id;
    existingTrip.state = 'SCHEDULED';
    existingTrip.passengerCount = 0;
    existingTrip.set('actualDepartureAt', undefined);
    existingTrip.set('actualArrivalAt', undefined);
    existingTrip.set('lastLocation', undefined);
    existingTrip.set('departureChecklist', undefined);
    existingTrip.set('liveEndsAt', undefined);
    existingTrip.markModified('actualDepartureAt');
    existingTrip.markModified('actualArrivalAt');
    existingTrip.markModified('lastLocation');
    existingTrip.markModified('departureChecklist');
    existingTrip.markModified('liveEndsAt');
    await existingTrip.save();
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
      lastChangedBy: admin._id,
      paymentReference: 'DEMO-MANUAL',
    },
    { upsert: true },
  );

  const demoTrip = await Trip.findOne({ code: 'DEMO-TRIP-1' });

  // Fresh demo alerts for each role so Alerts pages are populated after seed.
  await Notification.deleteMany({
    dedupeKey: {
      $in: [
        'demo:admin:welcome',
        'demo:driver:assigned',
        'demo:student:fee',
        'demo:student:boarding',
      ],
    },
  });

  await notifyUser({
    recipientUserId: admin._id,
    eventType: 'demo.welcome',
    title: 'Admin workspace ready',
    message: 'Use Users, Settings, Trips, and Live map to manage the full transport system.',
    dedupeKey: 'demo:admin:welcome',
  });
  await notifyUser({
    recipientUserId: driverUser._id,
    eventType: 'trip.assigned',
    title: 'Demo trip assigned',
    message: 'DEMO-TRIP-1 is scheduled. Open My trips → Start trip, then students can scan the trip QR.',
    tripId: demoTrip?._id,
    routeId: route._id,
    dedupeKey: 'demo:driver:assigned',
  });
  await notifyUser({
    recipientUserId: student._id,
    eventType: 'fee.updated',
    title: 'Transport fee is paid',
    message: 'FALL-2026 fee is PAID. Open Boarding to generate a pass, then scan the bus QR.',
    dedupeKey: 'demo:student:fee',
  });
  await notifyUser({
    recipientUserId: student._id,
    eventType: 'demo.boarding',
    title: 'Boarding QR tip',
    message: 'Open Boarding, generate your pass, then scan the QR shown on the driver portal.',
    tripId: demoTrip?._id,
    dedupeKey: 'demo:student:boarding',
  });

  console.log('[seed:demo] Ready');
  console.log(`  admin:   ${admin.email}`);
  console.log(`  driver:  driver@lgu.edu.pk / DriverPass12!`);
  console.log(`  student: student@lgu.edu.pk / StudentPass12!`);
  console.log('  Route R-CAMPUS uses 4 campus points (Stop 1–4 placeholders).');
  console.log(
    `  DEMO-TRIP-1 timetable: depart ${departure.toLocaleString()} → arrive ${arrival.toLocaleString()}`,
  );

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
