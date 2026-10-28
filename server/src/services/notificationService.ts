import type { Types } from 'mongoose';
import { Notification } from '../models/Notification.js';

export async function notifyUser(input: {
  recipientUserId: Types.ObjectId | string;
  eventType: string;
  title: string;
  message: string;
  tripId?: Types.ObjectId | string;
  routeId?: Types.ObjectId | string;
  feeId?: Types.ObjectId | string;
  incidentId?: Types.ObjectId | string;
  dedupeKey?: string;
}) {
  try {
    if (input.dedupeKey) {
      const existing = await Notification.findOne({
        recipientUserId: input.recipientUserId,
        dedupeKey: input.dedupeKey,
      });
      if (existing) return existing;
    }

    return await Notification.create({
      recipientUserId: input.recipientUserId,
      eventType: input.eventType,
      title: input.title,
      message: input.message,
      tripId: input.tripId,
      routeId: input.routeId,
      feeId: input.feeId,
      incidentId: input.incidentId,
      dedupeKey: input.dedupeKey,
    });
  } catch (error) {
    // Ignore duplicate dedupe key races
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}

export async function notifyRoles(
  roleFilter: string[],
  payload: Omit<Parameters<typeof notifyUser>[0], 'recipientUserId'>,
) {
  const { User } = await import('../models/User.js');
  const users = await User.find({ role: { $in: roleFilter }, status: 'ACTIVE' }).select('_id');
  await Promise.all(users.map((user) => notifyUser({ ...payload, recipientUserId: user._id })));
}

/** Only students registered on this route — not every student, not other-route drivers. */
export async function notifyRouteStudents(
  routeId: Types.ObjectId | string,
  payload: Omit<Parameters<typeof notifyUser>[0], 'recipientUserId'>,
) {
  const { StudentStaffProfile } = await import('../models/StudentStaffProfile.js');
  const profiles = await StudentStaffProfile.find({ assignedRouteId: routeId }).select('userId');
  await Promise.all(
    profiles.map((p) => notifyUser({ ...payload, recipientUserId: p.userId, routeId })),
  );
}
