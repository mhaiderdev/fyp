import mongoose, { Schema, type Model } from 'mongoose';

export const FEE_STATUSES = ['PENDING', 'PAID', 'OVERDUE', 'WAIVED'] as const;
export type FeeStatus = (typeof FEE_STATUSES)[number];

export type FeeRecordAttrs = {
  userId: mongoose.Types.ObjectId;
  period: string;
  amount: number;
  currency: string;
  status: FeeStatus;
  dueDate?: Date;
  paymentReference?: string;
  notes?: string;
  managedManually: boolean;
  lastChangedBy?: mongoose.Types.ObjectId;
};

const feeRecordSchema = new Schema<FeeRecordAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    period: { type: String, required: true, trim: true, uppercase: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'PKR', uppercase: true },
    status: { type: String, enum: FEE_STATUSES, default: 'PENDING', index: true },
    dueDate: { type: Date },
    paymentReference: { type: String, trim: true, maxlength: 120 },
    notes: { type: String, trim: true, maxlength: 500 },
    managedManually: { type: Boolean, default: true },
    lastChangedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

feeRecordSchema.index({ userId: 1, period: 1 }, { unique: true });

export const FeeRecord: Model<FeeRecordAttrs> =
  mongoose.models.FeeRecord ?? mongoose.model<FeeRecordAttrs>('FeeRecord', feeRecordSchema);
