/**
 * HTTP re-scan test against running API.
 * Resets Ali's password temporarily, scans twice, prints results.
 */
import mongoose from 'mongoose';
import { loadEnv } from '../server/src/config/env.ts';
import { User } from '../server/src/models/User.ts';
import { Trip } from '../server/src/models/Trip.ts';
import { hashPassword } from '../server/src/utils/password.ts';

const base = 'http://localhost:4000/api';
const TEST_PASS = 'RescanTest12!';
const STUDENT_EMAIL = 'sp-23-bscs-070@lgu.edu.pk';

function cookiesFrom(res) {
  const raw = res.headers.getSetCookie?.() || [];
  return raw.map((c) => c.split(';')[0]).join('; ');
}
function csrfFrom(cookie) {
  const m = cookie.match(/(?:^|;\s*)lgu_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

async function main() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI);
  const user = await User.findOne({ email: STUDENT_EMAIL });
  if (!user) throw new Error('student missing');
  user.passwordHash = await hashPassword(TEST_PASS);
  await user.save();
  console.log('password reset for', STUDENT_EMAIL);

  const trip = await Trip.findOne({ state: { $in: ['IN_PROGRESS', 'SCHEDULED'] } }).sort({
    updatedAt: -1,
  });
  if (!trip?.boardingQrToken) throw new Error('no live trip');
  console.log('trip', trip.code, trip.boardingQrToken.slice(0, 10));
  await mongoose.disconnect();

  const loginRes = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: STUDENT_EMAIL, password: TEST_PASS }),
  });
  const cookie = cookiesFrom(loginRes);
  const loginBody = await loginRes.json();
  if (!loginRes.ok) throw new Error(JSON.stringify(loginBody));
  const csrf = csrfFrom(cookie);
  console.log('logged in', loginBody.user?.email, 'csrf', Boolean(csrf));

  async function scan(label) {
    const res = await fetch(`${base}/boarding/scan-qr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'x-csrf-token': csrf,
      },
      body: JSON.stringify({
        token: trip.boardingQrToken,
        latitude: 31.52,
        longitude: 74.35,
      }),
    });
    const body = await res.json().catch(() => ({}));
    console.log(label, res.status, {
      alreadyBoarded: body.alreadyBoarded,
      scanCount: body.scanCount,
      verified: body.verified,
      message: body.message || body.error,
      code: body.code,
    });
    return { status: res.status, body };
  }

  const s1 = await scan('SCAN1');
  await new Promise((r) => setTimeout(r, 400));
  const s2 = await scan('SCAN2');

  const cardRes = await fetch(`${base}/boarding/card`, { headers: { Cookie: cookie } });
  const card = await cardRes.json();
  console.log('card.latestScan', card.latestScan);
  console.log('pass.latestScan', card.pass?.latestScan);

  if (s2.status !== 200 || !s2.body.alreadyBoarded || !(s2.body.scanCount > (s1.body.scanCount || 1))) {
    console.error('RESCAN FAILED');
    process.exit(2);
  }
  console.log('HTTP RESCAN OK');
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
