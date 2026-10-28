import mongoose, { Schema, type Model } from 'mongoose';

export type BusAttrs = {
  code: string;
  registrationNumber: string;
  displayName: string;
  capacity: number;
  status: 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE';
  model?: string;
  notes?: string;
  assignedDriverUserId?: mongoose.Types.ObjectId;
};

const busSchema = new Schema<BusAttrs>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    registrationNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    displayName: { type: String, required: true, trim: true, maxlength: 120 },
    capacity: { type: Number, required: true, min: 1, max: 120 },
    status: {
      type: String,
      enum: ['ACTIVE', 'MAINTENANCE', 'INACTIVE'],
      default: 'ACTIVE',
    },
    model: { type: String, trim: true, maxlength: 80 },
    notes: { type: String, trim: true, maxlength: 500 },
    assignedDriverUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const Bus: Model<BusAttrs> =
  mongoose.models.Bus ?? mongoose.model<BusAttrs>('Bus', busSchema);
