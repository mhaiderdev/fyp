import mongoose, { Schema, type Model } from 'mongoose';

export type SystemConfigAttrs = {
  key: string;
  value: Record<string, unknown>;
};

const systemConfigSchema = new Schema<SystemConfigAttrs>(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);

export const SystemConfig: Model<SystemConfigAttrs> =
  mongoose.models.SystemConfig ??
  mongoose.model<SystemConfigAttrs>('SystemConfig', systemConfigSchema);

export const DEFAULT_SYSTEM_SETTINGS = {
  staleLocationSeconds: 90,
  deviationThresholdMeters: 150,
  deviationConsecutiveUpdates: 3,
  onTimeToleranceMinutes: 5,
  boardingTokenTtlMinutes: 30,
  feeEligibleStatuses: ['PAID', 'WAIVED'] as string[],
  locationMinIntervalSeconds: 5,
  timezoneDisplay: 'Asia/Karachi',
  /** Default ON — every QR scan auto-messages guardian. Admin may turn OFF manually. */
  guardianWhatsAppAutoSend: true,
};
