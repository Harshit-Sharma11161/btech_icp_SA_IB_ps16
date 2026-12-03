import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
    candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['ONLINE', 'OFFLINE', 'ENDED'],
      default: 'ONLINE',
      required: true,
    },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    lastHeartbeat: { type: Date, default: Date.now },
    flagCount: { type: Number, default: 0 },
    maxSeverity: {
      type: String,
      enum: ['LOW', 'MED', 'HIGH', null],
      default: null,
    },
    userAgent: { type: String, default: '' },
    screen: {
      width: { type: Number, default: 0 },
      height: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

sessionSchema.index({ examId: 1, candidateId: 1 });
sessionSchema.index({ examId: 1, status: 1 });

export const Session = mongoose.model('Session', sessionSchema);
