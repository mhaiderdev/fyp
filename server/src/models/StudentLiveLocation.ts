import mongoose, { Schema, type Model } from 'mongoose';

export type StudentLiveLocationAttrs = {
  userId: mongoose.Types.ObjectId;
  routeId?: mongoose.Types.ObjectId;
  tripId?: mongoose.Types.ObjectId;
  latitude: number;
  longitude: number;
  accuracy?: number;
  receivedAt: Date;
  studentName?: string;
  stopName?: string;
};

const schema = new Schema<StudentLiveLocationAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route', index: true },
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', index: true },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    accuracy: { type: Number },
    receivedAt: { type: Date, required: true, index: true },
    studentName: { type: String, trim: true, maxlength: 120 },
    stopName: { type: String, trim: true, maxlength: 120 },
  },
  { timestamps: true },
);

export const StudentLiveLocation: Model<StudentLiveLocationAttrs> =
  mongoose.models.StudentLiveLocation ??
  mongoose.model<StudentLiveLocationAttrs>('StudentLiveLocation', schema);
