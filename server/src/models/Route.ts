import mongoose, { Schema, type Model } from 'mongoose';

export type RoutePoint = { lat: number; lng: number };

export type RouteAttrs = {
  code: string;
  name: string;
  description?: string;
  geometry: RoutePoint[];
  active: boolean;
  fare?: number;
};

const routeSchema = new Schema<RouteAttrs>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500 },
    geometry: {
      type: [
        {
          lat: { type: Number, required: true, min: -90, max: 90 },
          lng: { type: Number, required: true, min: -180, max: 180 },
        },
      ],
      default: [],
    },
    active: { type: Boolean, default: true },
    fare: { type: Number, min: 0, default: 15000 },
  },
  { timestamps: true },
);

export const Route: Model<RouteAttrs> =
  mongoose.models.Route ?? mongoose.model<RouteAttrs>('Route', routeSchema);
