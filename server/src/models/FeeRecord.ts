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
  /** When the student generated / issued this fee voucher. */
  issuedAt?: Date;
  /** When Admin marked this challan Paid. */
  paidAt?: Date;
  /** Pass / fee coverage ends (paidAt + 1 month). */
  validUntil?: Date;
  paymentReference?: string;
  notes?: string;
  managedManually: boolean;
  lastChangedBy?: mongoose.Types.ObjectId;
  routeId?: mongoose.Types.ObjectId;
  voucherCode?: string;
  challanNo?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

const feeRecordSchema = new Schema<FeeRecordAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    period: { type: String, required: true, trim: true, uppercase: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'PKR', uppercase: true },
    status: { type: String, enum: FEE_STATUSES, default: 'PENDING', index: true },
    dueDate: { type: Date },
    issuedAt: { type: Date },
    paidAt: { type: Date },
    validUntil: { type: Date, index: true },
    paymentReference: { type: String, trim: true, maxlength: 120 },
    notes: { type: String, trim: true, maxlength: 500 },
    managedManually: { type: Boolean, default: true },
    lastChangedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route' },
    voucherCode: { type: String, trim: true, maxlength: 40 },
    challanNo: { type: String, trim: true, maxlength: 40 },
  },
  { timestamps: true },
);

feeRecordSchema.index({ userId: 1, period: 1 }, { unique: true });

export const FeeRecord: Model<FeeRecordAttrs> =
  mongoose.models.FeeRecord ?? mongoose.model<FeeRecordAttrs>('FeeRecord', feeRecordSchema);
