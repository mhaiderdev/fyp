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
  },
  { timestamps: true },
);

export type StudentStaffProfileDocument = InferSchemaType<typeof studentStaffProfileSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const StudentStaffProfile: Model<StudentStaffProfileDocument> =
  mongoose.models.StudentStaffProfile ??
  mongoose.model<StudentStaffProfileDocument>('StudentStaffProfile', studentStaffProfileSchema);
