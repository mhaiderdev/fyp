import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const studentStaffProfileSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    universityId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 64,
    },
    department: { type: String, trim: true, maxlength: 120 },
    program: { type: String, trim: true, maxlength: 120 },
    batch: { type: String, trim: true, maxlength: 40 },
    phone: { type: String, trim: true, maxlength: 30 },
    cnic: { type: String, trim: true, maxlength: 20 },
    guardianName: { type: String, trim: true, maxlength: 120 },
    guardianAddress: { type: String, trim: true, maxlength: 300 },
    studentAddress: { type: String, trim: true, maxlength: 300 },
    guardianPhone: { type: String, trim: true, maxlength: 30 },
    rollNumber: { type: String, trim: true, uppercase: true, maxlength: 64 },
    selectedStopName: { type: String, trim: true, maxlength: 120 },
    assignedRouteId: { type: Schema.Types.ObjectId, ref: 'Route' },
    boardingCardStatus: {
      type: String,
      enum: ['NONE', 'APPLIED', 'VOUCHER_ISSUED', 'PAID', 'PASS_ISSUED', 'EXPIRED'],
      default: 'NONE',
    },
    lastPaymentAt: { type: Date },
    passValidFrom: { type: Date },
    /** Boarding pass valid for 1 month from payment date. */
    passValidUntil: { type: Date, index: true },
    /** Same day next month — when next payment should be made. */
    nextPaymentDueOn: { type: Date, index: true },
    /** When the digital boarding pass was last generated. */
    passIssuedAt: { type: Date },
  },
  { timestamps: true },
);

export type StudentStaffProfileDocument = InferSchemaType<typeof studentStaffProfileSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const StudentStaffProfile: Model<StudentStaffProfileDocument> =
  mongoose.models.StudentStaffProfile ??
  mongoose.model<StudentStaffProfileDocument>('StudentStaffProfile', studentStaffProfileSchema);
