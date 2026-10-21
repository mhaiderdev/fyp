import mongoose, { Schema, type Model } from 'mongoose';

export type LocationUpdateAttrs = {
  tripId: mongoose.Types.ObjectId;
  busId: mongoose.Types.ObjectId;
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number;
  heading?: number;
  capturedAt: Date;
  receivedAt: Date;
};

const locationUpdateSchema = new Schema<LocationUpdateAttrs>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    busId: { type: Schema.Types.ObjectId, ref: 'Bus', required: true, index: true },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    accuracy: { type: Number, min: 0 },
    speed: { type: Number, min: 0 },
    heading: { type: Number, min: 0, max: 360 },
    capturedAt: { type: Date, required: true },
    receivedAt: { type: Date, required: true, index: true },
  },
  { timestamps: false },
);

locationUpdateSchema.index({ tripId: 1, receivedAt: -1 });

export const LocationUpdate: Model<LocationUpdateAttrs> =
  mongoose.models.LocationUpdate ??
  mongoose.model<LocationUpdateAttrs>('LocationUpdate', locationUpdateSchema);
