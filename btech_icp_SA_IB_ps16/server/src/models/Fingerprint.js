import mongoose from 'mongoose';

const fingerprintSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    tool: { type: String, required: true, trim: true },
    matcher: { type: String, required: true, trim: true },
    weight: { type: Number, default: 10, min: 1, max: 20 },
    severity: {
      type: String,
      enum: ['LOW', 'MED', 'HIGH'],
      default: 'HIGH',
    },
    isActive: { type: Boolean, default: true },
    allowed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Fingerprint = mongoose.model('Fingerprint', fingerprintSchema);
