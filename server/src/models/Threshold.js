import mongoose from 'mongoose';

const thresholdSchema = new mongoose.Schema(
  {
    sensitivity: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      required: true,
      unique: true,
    },
    windowMs: { type: Number, default: 30000, min: 5000, max: 120000 },
    flagScore: { type: Number, required: true, min: 1, max: 50 },
  },
  { timestamps: true }
);

export const Threshold = mongoose.model('Threshold', thresholdSchema);
