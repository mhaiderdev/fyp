import type { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';

export async function writeAuditLog(input: {
  actorId?: Types.ObjectId | string;
  action: string;
  targetType: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  await AuditLog.create({
    actorId: input.actorId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    metadata: input.metadata,
    ipAddress: input.ipAddress,
  });
}
