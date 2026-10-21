import { FeeRecord, type FeeStatus } from '../models/FeeRecord.js';
import { AppError } from '../utils/errors.js';
import { writeAuditLog } from '../utils/audit.js';
import { getSystemSettings } from './settingsService.js';
import { notifyUser } from './notificationService.js';

export async function upsertFee(
  actor: { userId: string },
  input: {
    userId: string;
    period: string;
    amount: number;
    currency?: string;
    status?: FeeStatus;
    dueDate?: string;
    paymentReference?: string;
    notes?: string;
  },
  ip?: string,
) {
  const fee = await FeeRecord.findOneAndUpdate(
    { userId: input.userId, period: input.period.toUpperCase() },
    {
      userId: input.userId,
      period: input.period.toUpperCase(),
      amount: input.amount,
      currency: (input.currency || 'PKR').toUpperCase(),
      status: input.status || 'PENDING',
      dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
      paymentReference: input.paymentReference,
      notes: input.notes,
      managedManually: true,
      lastChangedBy: actor.userId,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  await writeAuditLog({
    actorId: actor.userId,
    action: 'fees.upsert',
    targetType: 'FeeRecord',
    targetId: String(fee._id),
    metadata: { status: fee.status, period: fee.period },
    ipAddress: ip,
  });

  await notifyUser({
    recipientUserId: input.userId,
    eventType: 'fee.updated',
    title: 'Fee status updated',
    message: `Your transport fee for ${fee.period} is now ${fee.status}.`,
    feeId: fee._id,
    dedupeKey: `fee:${fee._id}:${fee.status}`,
  });

  return fee;
}

export async function updateFeeStatus(
  actor: { userId: string },
  feeId: string,
  status: FeeStatus,
  paymentReference?: string,
  notes?: string,
  ip?: string,
) {
  const fee = await FeeRecord.findById(feeId);
  if (!fee) throw new AppError('Fee record not found', 404, 'NOT_FOUND');

  fee.status = status;
  fee.paymentReference = paymentReference ?? fee.paymentReference;
  fee.notes = notes ?? fee.notes;
  fee.lastChangedBy = actor.userId as unknown as typeof fee.lastChangedBy;
  fee.managedManually = true;
  await fee.save();

  await writeAuditLog({
    actorId: actor.userId,
    action: 'fees.status_change',
    targetType: 'FeeRecord',
    targetId: String(fee._id),
    metadata: { status, paymentReference },
    ipAddress: ip,
  });

  await notifyUser({
    recipientUserId: fee.userId,
    eventType: 'fee.updated',
    title: 'Fee status updated',
    message: `Your transport fee for ${fee.period} is now ${fee.status}.`,
    feeId: fee._id,
    dedupeKey: `fee:${fee._id}:${fee.status}`,
  });

  return fee;
}

export async function isPassengerEligible(userId: string): Promise<{
  eligible: boolean;
  reason?: string;
  feeStatus?: FeeStatus;
}> {
  const settings = await getSystemSettings();
  const latest = await FeeRecord.findOne({ userId }).sort({ updatedAt: -1 });
  if (!latest) {
    return { eligible: false, reason: 'No fee record on file for this passenger' };
  }
  if (!settings.feeEligibleStatuses.includes(latest.status)) {
    return {
      eligible: false,
      reason: `Fee status ${latest.status} is not eligible for boarding`,
      feeStatus: latest.status,
    };
  }
  return { eligible: true, feeStatus: latest.status };
}
