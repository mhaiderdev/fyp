import mongoose, { Schema, type Model } from 'mongoose';

export type StopAttrs = {
  routeId: mongoose.Types.ObjectId;
  name: string;
  latitude: number;
  longitude: number;
  sequence: number;
  scheduledOffsetMinutes?: number;
  active: boolean;
};

const stopSchema = new Schema<StopAttrs>(
  {
    routeId: { type: Schema.Types.ObjectId, ref: 'Route', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    sequence: { type: Number, required: true, min: 0 },
    scheduledOffsetMinutes: { type: Number, min: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

stopSchema.index({ routeId: 1, sequence: 1 });

export const Stop: Model<StopAttrs> =
  mongoose.models.Stop ?? mongoose.model<StopAttrs>('Stop', stopSchema);
