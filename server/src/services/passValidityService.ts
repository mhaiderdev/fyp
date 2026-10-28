import crypto from 'crypto';
import { FeeRecord } from '../models/FeeRecord.js';
import { Route } from '../models/Route.js';
import { StudentStaffProfile } from '../models/StudentStaffProfile.js';
import { notifyUser } from './notificationService.js';

/** Add one calendar month, clamping overflow days (e.g. Jan 31 → Feb 28). */
export function addOneMonth(from: Date): Date {
  const d = new Date(from);
  const day = d.getDate();
  d.setMonth(d.getMonth() + 1);
  if (d.getDate() < day) {
    d.setDate(0);
  }
  return d;
}

export function formatPkDate(d: Date) {
  return d.toLocaleDateString('en-PK', { timeZone: 'Asia/Karachi' });
}

function periodKey(routeCode: string, when: Date) {
  const y = when.getFullYear();
  const m = String(when.getMonth() + 1).padStart(2, '0');
  return `BOARDING-${routeCode}-${y}-${m}`;
}

/** Apply 1-month validity when challan is marked Paid / Waived. */
export async function activatePassValidity(userId: string, feeId: string, paidAt = new Date()) {
  const fee = await FeeRecord.findById(feeId);
  if (!fee) return null;

  const validUntil = addOneMonth(paidAt);
  fee.paidAt = paidAt;
  fee.validUntil = validUntil;
  if (fee.status !== 'PAID' && fee.status !== 'WAIVED') {
    fee.status = 'PAID';
  }
  await fee.save();

  // Always reset to PAID so student can (re)generate boarding pass after this month’s payment.
  await StudentStaffProfile.findOneAndUpdate(
    { userId },
    {
      $set: {
        boardingCardStatus: 'PAID',
        lastPaymentAt: paidAt,
        passValidFrom: paidAt,
        passValidUntil: validUntil,
        nextPaymentDueOn: validUntil,
      },
      // Clear previous pass issue stamp so Generate boarding pass unlocks again.
      $unset: { passIssuedAt: '' },
    },
  );

  await notifyUser({
    recipientUserId: userId,
    eventType: 'pass.activated',
    title: 'Payment confirmed — generate boarding pass',
    message: `Payment recorded on ${formatPkDate(paidAt)}. Open Boarding → Generate boarding pass. Valid until ${formatPkDate(validUntil)}. Next payment due on ${formatPkDate(validUntil)}.`,
    feeId: fee._id,
    dedupeKey: `pass.activated:${fee._id}:${paidAt.toISOString().slice(0, 10)}`,
  });

  return { paidAt, validUntil };
}

export async function ensureNextMonthPendingChallan(profile: {
  userId: unknown;
  assignedRouteId?: unknown;
  passValidUntil?: Date | null;
  nextPaymentDueOn?: Date | null;
  lastPaymentAt?: Date | null;
}) {
  if (!profile.assignedRouteId) return null;
  const route = await Route.findById(profile.assignedRouteId);
  if (!route) return null;

  const due = new Date(
    profile.nextPaymentDueOn ||
      profile.passValidUntil ||
      (profile.lastPaymentAt ? addOneMonth(new Date(profile.lastPaymentAt)) : addOneMonth(new Date())),
  );
  const period = periodKey(route.code, due);
  const existing = await FeeRecord.findOne({ userId: profile.userId, period });
  if (existing) return existing;

  const issuedAt = new Date();
  const voucherCode = `LGU-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const challanNo = `CHL-${route.code}-${due.getFullYear()}${String(due.getMonth() + 1).padStart(2, '0')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  return FeeRecord.create({
    userId: profile.userId,
    period,
    amount: route.fare ?? 15000,
    currency: 'PKR',
    status: 'PENDING',
    managedManually: true,
    routeId: route._id,
    voucherCode,
    challanNo,
    issuedAt,
    dueDate: due,
    notes: `Next month transport fee for ${route.code} — due ${formatPkDate(due)} (same day as your last payment cycle). Uses your saved student/guardian/route details — no re-entry needed.`,
  });
}

/** Student clicks Generate challan — reuse saved profile; no form fill again. */
export async function generateNextMonthChallan(userId: string) {
  const profile = await StudentStaffProfile.findOne({ userId });
  if (!profile) {
    const { AppError } = await import('../utils/errors.js');
    throw new AppError('Complete your first boarding application before renewing.', 400, 'NO_PROFILE');
  }
  if (!profile.assignedRouteId) {
    const { AppError } = await import('../utils/errors.js');
    throw new AppError('No route on file. Complete the first boarding application first.', 400, 'NO_ROUTE');
  }
  if (!profile.guardianName || !profile.phone || !profile.rollNumber) {
    const { AppError } = await import('../utils/errors.js');
    throw new AppError('Saved boarding details are incomplete. Contact admin.', 400, 'INCOMPLETE_PROFILE');
  }

  const latestPaid = await FeeRecord.findOne({
    userId,
    period: { $regex: /^BOARDING-/i },
    status: { $in: ['PAID', 'WAIVED', 'OVERDUE'] },
  }).sort({ paidAt: -1, updatedAt: -1 });

  if (!latestPaid && profile.boardingCardStatus === 'VOUCHER_ISSUED') {
    const { AppError } = await import('../utils/errors.js');
    throw new AppError(
      'First month challan is still pending payment. Pay that first, then generate next month’s challan.',
      400,
      'FIRST_MONTH_PENDING',
    );
  }

  // Ensure due date baseline exists from last payment.
  if (!profile.passValidUntil && !profile.nextPaymentDueOn && latestPaid) {
    const paidAt = latestPaid.paidAt || latestPaid.updatedAt || new Date();
    const validUntil = latestPaid.validUntil || addOneMonth(new Date(paidAt));
    profile.lastPaymentAt = profile.lastPaymentAt || paidAt;
    profile.passValidFrom = profile.passValidFrom || paidAt;
    profile.passValidUntil = validUntil;
    profile.nextPaymentDueOn = validUntil;
    await profile.save();
  }

  const fee = await ensureNextMonthPendingChallan(profile);
  if (!fee) {
    const { AppError } = await import('../utils/errors.js');
    throw new AppError('Could not create next month challan', 500, 'CHALLAN_FAILED');
  }

  await notifyUser({
    recipientUserId: userId,
    eventType: 'fee.challan_renewed',
    title: 'Next month challan generated',
    message: `Challan ${fee.challanNo || fee.voucherCode} issued ${formatPkDate(fee.issuedAt || new Date())}. Due date: ${formatPkDate(fee.dueDate || new Date())}. Pay it, then generate your renewed boarding pass (expiry will show on the pass).`,
    feeId: fee._id,
    dedupeKey: `fee.challan_renewed:${fee._id}`,
  });

  return fee;
}

/**
 * Remind students before expiry and expire passes after 1 month.
 * Run periodically from server bootstrap.
 */
export async function processPassValidityNotices() {
  const now = new Date();
  const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const todayKey = now.toISOString().slice(0, 10);

  // Upcoming expiry reminders (within 3 days, still active).
  const soon = await StudentStaffProfile.find({
    boardingCardStatus: { $in: ['PAID', 'PASS_ISSUED'] },
    passValidUntil: { $gte: now, $lte: inThreeDays },
  });

  for (const profile of soon) {
    if (!profile.passValidUntil) continue;
    const expireLabel = formatPkDate(profile.passValidUntil);
    const daysLeft = Math.max(
      0,
      Math.ceil((profile.passValidUntil.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)),
    );
    await notifyUser({
      recipientUserId: profile.userId,
      eventType: 'pass.expiry_notice',
      title: daysLeft <= 1 ? 'Pass expires tomorrow / today' : 'Pass expiring soon',
      message: `Your boarding pass will expire on ${expireLabel}. Kindly pay next month’s transport fee on ${expireLabel} (same day as your first/last payment cycle) to keep your pass valid.`,
      dedupeKey: `pass.expiry_notice:${profile.userId}:${expireLabel}:${todayKey}`,
    });
    await ensureNextMonthPendingChallan(profile);
  }

  // Already expired.
  const expired = await StudentStaffProfile.find({
    boardingCardStatus: { $in: ['PAID', 'PASS_ISSUED'] },
    passValidUntil: { $lt: now },
  });

  for (const profile of expired) {
    const expireLabel = profile.passValidUntil ? formatPkDate(profile.passValidUntil) : 'the due date';
    profile.boardingCardStatus = 'EXPIRED';
    await profile.save();

    const latestFee =
      (await FeeRecord.findOne({ userId: profile.userId, period: { $regex: /^BOARDING-/i } }).sort({
        updatedAt: -1,
      })) || (await FeeRecord.findOne({ userId: profile.userId }).sort({ updatedAt: -1 }));
    if (latestFee && (latestFee.status === 'PAID' || latestFee.status === 'WAIVED')) {
      if (latestFee.validUntil && latestFee.validUntil.getTime() < now.getTime()) {
        latestFee.status = 'OVERDUE';
        await latestFee.save();
      }
    }

    const nextFee = await ensureNextMonthPendingChallan(profile);

    await notifyUser({
      recipientUserId: profile.userId,
      eventType: 'pass.expired',
      title: 'Boarding pass expired',
      message: `Your pass expired on ${expireLabel}. Please pay the next-month challan${nextFee ? ` (${nextFee.challanNo || nextFee.voucherCode})` : ''} — due on the same day you previously paid — then Admin will mark it Paid to renew for another month.`,
      feeId: nextFee?._id,
      dedupeKey: `pass.expired:${profile.userId}:${expireLabel}`,
    });
  }

  return { reminded: soon.length, expired: expired.length };
}
