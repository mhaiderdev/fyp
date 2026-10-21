import mongoose, { Schema, type Model } from 'mongoose';

export type NotificationAttrs = {
  recipientUserId: mongoose.Types.ObjectId;
  eventType: string;
  title: string;
  message: string;
  tripId?: mongoose.Types.ObjectId;
  routeId?: mongoose.Types.ObjectId;
  feeId?: mongoose.Types.ObjectId;
  incidentId?: mongoose.Types.ObjectId;
  dedupeKey?: string;
  readAt?: Date;
};

const notificationSchema = new Schema<NotificationAttrs>(
  {
    recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    eventType: { type: String, required: true, index: true },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 1000 },
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip' },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route' },
    feeId: { type: Schema.Types.ObjectId, ref: 'FeeRecord' },
    incidentId: { type: Schema.Types.ObjectId, ref: 'DeviationIncident' },
    dedupeKey: { type: String, index: true },
    readAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

notificationSchema.index({ recipientUserId: 1, createdAt: -1 });
notificationSchema.index(
  { recipientUserId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } },
);

export const Notification: Model<NotificationAttrs> =
  mongoose.models.Notification ??
  mongoose.model<NotificationAttrs>('Notification', notificationSchema);
