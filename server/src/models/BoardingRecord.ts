import mongoose, { Schema, type Model } from 'mongoose';

export type BoardingRecordAttrs = {
  tripId: mongoose.Types.ObjectId;
  passengerUserId: mongoose.Types.ObjectId;
  verifiedBy: mongoose.Types.ObjectId;
  status: 'ACCEPTED' | 'REJECTED' | 'CORRECTED';
  rejectionReason?: string;
  tokenId?: mongoose.Types.ObjectId;
  boardedAt: Date;
  /** First boarding time stays in boardedAt; every QR re-scan updates these. */
  lastScanAt?: Date;
  scanCount?: number;
  correctionReason?: string;
  correctedAt?: Date;
  correctedBy?: mongoose.Types.ObjectId;
};

const boardingRecordSchema = new Schema<BoardingRecordAttrs>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    passengerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['ACCEPTED', 'REJECTED', 'CORRECTED'],
      required: true,
    },
    rejectionReason: { type: String, trim: true, maxlength: 240 },
    tokenId: { type: Schema.Types.ObjectId, ref: 'BoardingToken' },
    boardedAt: { type: Date, required: true },
    lastScanAt: { type: Date, index: true },
    scanCount: { type: Number, default: 1, min: 1 },
    correctionReason: { type: String, trim: true, maxlength: 500 },
    correctedAt: { type: Date },
    correctedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

boardingRecordSchema.index(
  { tripId: 1, passengerUserId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'ACCEPTED' } },
);

export const BoardingRecord: Model<BoardingRecordAttrs> =
  mongoose.models.BoardingRecord ??
  mongoose.model<BoardingRecordAttrs>('BoardingRecord', boardingRecordSchema);
