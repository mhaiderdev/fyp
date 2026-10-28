import mongoose, { Schema, type Model } from 'mongoose';
import { ACCOUNT_STATUSES, ROLES, type AccountStatus, type Role } from '../types/roles.js';

export type UserAttrs = {
  name: string;
  email: string;
  universityId?: string;
  cnic?: string;
  passwordHash: string;
  role: Role;
  status: AccountStatus;
  lastLoginAt?: Date;
  createdBy?: mongoose.Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
};

const userSchema = new Schema<UserAttrs>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 180,
    },
    universityId: {
      type: String,
      required: false,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
      maxlength: 64,
    },
    cnic: {
      type: String,
      required: false,
      unique: true,
      sparse: true,
      trim: true,
      maxlength: 20,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    status: {
      type: String,
      enum: ACCOUNT_STATUSES,
      required: true,
      default: 'ACTIVE',
    },
    lastLoginAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        const value = ret as Record<string, unknown>;
        delete value.passwordHash;
        delete value.__v;
        return value;
      },
    },
  },
);

userSchema.index({ role: 1, status: 1 });

export type UserDocument = mongoose.HydratedDocument<UserAttrs>;

export const User: Model<UserAttrs> =
  mongoose.models.User ?? mongoose.model<UserAttrs>('User', userSchema);
