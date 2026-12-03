import mongoose from 'mongoose';

const examSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    sensitivity: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'MEDIUM',
      required: true,
    },
    candidateIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    proctorIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    fingerprintSetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: () => new mongoose.Types.ObjectId(),
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const Exam = mongoose.model('Exam', examSchema);
