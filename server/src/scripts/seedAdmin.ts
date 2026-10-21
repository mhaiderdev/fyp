/**
 * Initial SYSTEM_ADMIN bootstrap.
 *
 * Usage (from repo root or server workspace):
 *   SEED_ADMIN_EMAIL=admin@lgu.edu.pk SEED_ADMIN_PASSWORD=your-temp-password npm run seed:admin -w server
 *
 * Password must come from the environment — never hardcode a production password here.
 */
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.js';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/password.js';
import { writeAuditLog } from '../utils/audit.js';

async function main() {
  const env = loadEnv();

  if (!env.SEED_ADMIN_EMAIL || !env.SEED_ADMIN_PASSWORD) {
    throw new Error(
      'Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (min 10 chars) before running seed:admin.',
    );
  }

  await mongoose.connect(env.MONGODB_URI);

  const existing = await User.findOne({
    $or: [{ email: env.SEED_ADMIN_EMAIL.toLowerCase() }, { role: 'SYSTEM_ADMIN' }],
  });

  if (existing) {
    console.log(
      `[seed] Admin already present (${existing.email}). No password was changed.`,
    );
    await mongoose.disconnect();
    return;
  }

  const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);
  const admin = await User.create({
    name: env.SEED_ADMIN_NAME || 'System Administrator',
    email: env.SEED_ADMIN_EMAIL.toLowerCase(),
    passwordHash,
    role: 'SYSTEM_ADMIN',
    status: 'ACTIVE',
  });

  await writeAuditLog({
    actorId: admin._id,
    action: 'users.seed_admin',
    targetType: 'User',
    targetId: String(admin._id),
    metadata: { email: admin.email },
  });

  console.log(`[seed] Created SYSTEM_ADMIN: ${admin.email}`);
  console.log('[seed] Change this password after first login.');
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error('[seed] failed');
  console.error(error instanceof Error ? error.message : error);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
