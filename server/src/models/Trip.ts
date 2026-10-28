import mongoose, { Schema, type Model } from 'mongoose';

export const TRIP_STATES = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type TripState = (typeof TRIP_STATES)[number];

export type TripAttrs = {
  code: string;
  routeId: mongoose.Types.ObjectId;
  busId: mongoose.Types.ObjectId;
  driverId: mongoose.Types.ObjectId;
  driverUserId: mongoose.Types.ObjectId;
  scheduledDepartureAt: Date;
  scheduledArrivalAt: Date;
  dropoffDepartureAt?: Date;
  boardingQrToken?: string;
  liveEndsAt?: Date;
  actualDepartureAt?: Date;
  actualArrivalAt?: Date;
  state: TripState;
  passengerCount: number;
  cancellationReason?: string;
  cancelledAt?: Date;
  cancelledBy?: mongoose.Types.ObjectId;
  lastLocation?: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    speed?: number;
    heading?: number;
    capturedAt: Date;
    receivedAt: Date;
  };
  departureChecklist?: {
    passengerCountReviewed: boolean;
    safetyChecksCompleted: boolean;
    departureAuthorized: boolean;
    confirmedAt?: Date;
    confirmedBy?: mongoose.Types.ObjectId;
  };
};

const tripSchema = new Schema<TripAttrs>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route', required: true, index: true },
    busId: { type: Schema.Types.ObjectId, ref: 'Bus', required: true, index: true },
    driverId: { type: Schema.Types.ObjectId, ref: 'DriverProfile', required: true, index: true },
    driverUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    scheduledDepartureAt: { type: Date, required: true, index: true },
    scheduledArrivalAt: { type: Date, required: true },
    dropoffDepartureAt: { type: Date },
    boardingQrToken: { type: String, trim: true, maxlength: 120 },
    liveEndsAt: { type: Date },
    actualDepartureAt: { type: Date },
    actualArrivalAt: { type: Date },
    state: { type: String, enum: TRIP_STATES, default: 'SCHEDULED', index: true },
    passengerCount: { type: Number, default: 0, min: 0 },
    cancellationReason: { type: String, trim: true, maxlength: 500 },
    cancelledAt: { type: Date },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    lastLocation: {
      latitude: Number,
      longitude: Number,
      accuracy: Number,
      speed: Number,
      heading: Number,
      capturedAt: Date,
      receivedAt: Date,
    },
    departureChecklist: {
      passengerCountReviewed: { type: Boolean, default: false },
      safetyChecksCompleted: { type: Boolean, default: false },
      departureAuthorized: { type: Boolean, default: false },
      confirmedAt: Date,
      confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    },
  },
  { timestamps: true },
);

tripSchema.index({ busId: 1, state: 1, scheduledDepartureAt: 1 });
tripSchema.index({ driverUserId: 1, state: 1, scheduledDepartureAt: 1 });

export const Trip: Model<TripAttrs> =
  mongoose.models.Trip ?? mongoose.model<TripAttrs>('Trip', tripSchema);
