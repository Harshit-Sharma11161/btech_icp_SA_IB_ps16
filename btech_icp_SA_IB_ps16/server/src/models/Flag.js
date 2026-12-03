import mongoose from 'mongoose';

const flagSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, index: true },
    examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true, index: true },
    code: { type: String, required: true, trim: true },
    severity: {
      type: String,
      enum: ['LOW', 'MED', 'HIGH'],
      required: true,
    },
    score: { type: Number, required: true },
    evidence: { type: mongoose.Schema.Types.Mixed, default: {} },
    raisedAt: { type: Date, default: Date.now, index: true },
    reviewed: { type: Boolean, default: false },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, default: '' },
    verdict: {
      type: String,
      enum: ['SUSPICIOUS', 'CLEARED', null],
      default: null,
    },
  },
  { timestamps: true }
);

export const Flag = mongoose.model('Flag', flagSchema);
