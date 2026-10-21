import mongoose, { Schema, type Model } from 'mongoose';

export type DeviationIncidentAttrs = {
  tripId: mongoose.Types.ObjectId;
  busId: mongoose.Types.ObjectId;
  routeId: mongoose.Types.ObjectId;
  status: 'OPEN' | 'RESOLVED';
  distanceMeters: number;
  latitude: number;
  longitude: number;
  consecutiveOffRoute: number;
  detectedAt: Date;
  resolvedAt?: Date;
  resolvedBy?: mongoose.Types.ObjectId;
  resolutionReason?: string;
};

const deviationIncidentSchema = new Schema<DeviationIncidentAttrs>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    busId: { type: Schema.Types.ObjectId, ref: 'Bus', required: true },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route', required: true },
    status: { type: String, enum: ['OPEN', 'RESOLVED'], default: 'OPEN', index: true },
    distanceMeters: { type: Number, required: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    consecutiveOffRoute: { type: Number, default: 1 },
    detectedAt: { type: Date, required: true },
    resolvedAt: { type: Date },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolutionReason: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

export const DeviationIncident: Model<DeviationIncidentAttrs> =
  mongoose.models.DeviationIncident ??
  mongoose.model<DeviationIncidentAttrs>('DeviationIncident', deviationIncidentSchema);
