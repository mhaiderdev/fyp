import mongoose, { Schema, type Model } from 'mongoose';

export const EMERGENCY_REASONS = [
  'ACCIDENT',
  'TYRE_PUNCTURE',
  'BREAKDOWN',
  'MEDICAL',
  'OTHER',
] as const;
export type EmergencyReason = (typeof EMERGENCY_REASONS)[number];

export const EMERGENCY_STATES = [
  'OPEN',
  'READY',
  'APPROVED',
  'ACKNOWLEDGED',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
] as const;
export type EmergencyState = (typeof EMERGENCY_STATES)[number];

export type EmergencyIncidentAttrs = {
  code: string;
  reason: EmergencyReason;
  reasonNotes?: string;
  state: EmergencyState;
  routeId: mongoose.Types.ObjectId;
  affectedBusId: mongoose.Types.ObjectId;
  affectedDriverProfileId?: mongoose.Types.ObjectId;
  affectedTripId?: mongoose.Types.ObjectId;
  affectedLocation?: {
    latitude: number;
    longitude: number;
    capturedAt?: Date;
  };
  backupBusId?: mongoose.Types.ObjectId;
  backupDriverProfileId?: mongoose.Types.ObjectId;
  backupTripId?: mongoose.Types.ObjectId;
  createdByUserId: mongoose.Types.ObjectId;
  approvedByUserId?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  acknowledgedAt?: Date;
  activatedAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  cancellationReason?: string;
  studentAlertMessage?: string;
};

const emergencyIncidentSchema = new Schema<EmergencyIncidentAttrs>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    reason: { type: String, enum: EMERGENCY_REASONS, required: true },
    reasonNotes: { type: String, trim: true, maxlength: 500 },
    state: { type: String, enum: EMERGENCY_STATES, default: 'OPEN', index: true },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route', required: true, index: true },
    affectedBusId: { type: Schema.Types.ObjectId, ref: 'Bus', required: true },
    affectedDriverProfileId: { type: Schema.Types.ObjectId, ref: 'DriverProfile' },
    affectedTripId: { type: Schema.Types.ObjectId, ref: 'Trip' },
    affectedLocation: {
      latitude: Number,
      longitude: Number,
      capturedAt: Date,
    },
    backupBusId: { type: Schema.Types.ObjectId, ref: 'Bus' },
    backupDriverProfileId: { type: Schema.Types.ObjectId, ref: 'DriverProfile' },
    backupTripId: { type: Schema.Types.ObjectId, ref: 'Trip' },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    approvedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    acknowledgedAt: { type: Date },
    activatedAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    cancellationReason: { type: String, trim: true, maxlength: 500 },
    studentAlertMessage: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true },
);

emergencyIncidentSchema.index({ state: 1, createdAt: -1 });
emergencyIncidentSchema.index({ backupDriverProfileId: 1, state: 1 });

export type EmergencyIncidentDocument = mongoose.HydratedDocument<EmergencyIncidentAttrs>;

export const EmergencyIncident: Model<EmergencyIncidentAttrs> =
  mongoose.models.EmergencyIncident ??
  mongoose.model<EmergencyIncidentAttrs>('EmergencyIncident', emergencyIncidentSchema);
