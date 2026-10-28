/**
 * Direct DB/service test of studentScanTripQr first + re-scan.
 * Run: node scripts/test-rescan-direct.mjs
 */
import mongoose from 'mongoose';
import { loadEnv } from '../server/src/config/env.ts';
import { Trip } from '../server/src/models/Trip.ts';
import { User } from '../server/src/models/User.ts';
import { BoardingRecord } from '../server/src/models/BoardingRecord.ts';
import { studentScanTripQr } from '../server/src/services/campusService.ts';

async function main() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI);

  const trip = await Trip.findOne({ state: { $in: ['IN_PROGRESS', 'SCHEDULED'] } }).sort({
    updatedAt: -1,
  });
  if (!trip?.boardingQrToken) {
    console.error('No live trip');
    process.exit(1);
  }
  console.log('trip', trip.code, trip.state, trip._id.toString());

  const existing = await BoardingRecord.findOne({
    tripId: trip._id,
    status: 'ACCEPTED',
  });
  let studentId = existing?.passengerUserId?.toString();
  if (!studentId) {
    const stu = await User.findOne({ role: 'STUDENT_STAFF', status: 'ACTIVE' });
    studentId = stu?._id?.toString();
  }
  const student = await User.findById(studentId);
  console.log('student', student?.email, studentId);

  const before = await BoardingRecord.findOne({
    tripId: trip._id,
    passengerUserId: studentId,
    status: 'ACCEPTED',
  });
  console.log('before', {
    scanCount: before?.scanCount,
    lastScanAt: before?.lastScanAt,
    boardedAt: before?.boardedAt,
  });

  const actor = { userId: studentId, role: 'STUDENT_STAFF' };
  const coords = { latitude: 31.52, longitude: 74.35 };

  try {
    const r1 = await studentScanTripQr(env, actor, trip.boardingQrToken, coords);
    console.log('SCAN1', {
      alreadyBoarded: r1.alreadyBoarded,
      scanCount: r1.scanCount,
      verified: r1.verified,
      message: r1.message,
    });
  } catch (err) {
    console.error('SCAN1 ERR', err?.message || err, err?.code, err?.status);
  }

  await new Promise((r) => setTimeout(r, 300));

  try {
    const r2 = await studentScanTripQr(env, actor, trip.boardingQrToken, coords);
    console.log('SCAN2', {
      alreadyBoarded: r2.alreadyBoarded,
      scanCount: r2.scanCount,
      verified: r2.verified,
      message: r2.message,
    });
  } catch (err) {
    console.error('SCAN2 ERR', err?.message || err, err?.code, err?.status);
    console.error(err);
  }

  const after = await BoardingRecord.findOne({
    tripId: trip._id,
    passengerUserId: studentId,
    status: 'ACCEPTED',
  });
  console.log('after', {
    scanCount: after?.scanCount,
    lastScanAt: after?.lastScanAt,
  });

  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e);
  try {
    await mongoose.disconnect();
  } catch {
    //
  }
  process.exit(1);
});
