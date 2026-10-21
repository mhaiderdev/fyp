import mongoose, { Schema, type Model } from 'mongoose';

export type BoardingTokenAttrs = {
  tripId: mongoose.Types.ObjectId;
  passengerUserId: mongoose.Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date;
  usedBy?: mongoose.Types.ObjectId;
};

const boardingTokenSchema = new Schema<BoardingTokenAttrs>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    passengerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: true },
    usedAt: { type: Date },
    usedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const BoardingToken: Model<BoardingTokenAttrs> =
  mongoose.models.BoardingToken ??
  mongoose.model<BoardingTokenAttrs>('BoardingToken', boardingTokenSchema);
