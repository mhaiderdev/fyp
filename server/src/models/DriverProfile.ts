import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const driverProfileSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    licenseNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 64,
    },
    phone: { type: String, trim: true, maxlength: 30 },
    emergencyContact: { type: String, trim: true, maxlength: 120 },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

export type DriverProfileDocument = InferSchemaType<typeof driverProfileSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const DriverProfile: Model<DriverProfileDocument> =
  mongoose.models.DriverProfile ??
  mongoose.model<DriverProfileDocument>('DriverProfile', driverProfileSchema);
