import { z } from 'zod';
import { Flag } from '../models/Flag.js';
import { Exam } from '../models/Exam.js';
import { canAccessExam } from './examController.js';
import { AppError, asyncHandler, sendSuccess } from '../middlewares/response.js';

export const updateFlagSchema = z.object({
  reviewed: z.boolean().optional(),
  note: z.string().max(1000).optional(),
  verdict: z.enum(['SUSPICIOUS', 'CLEARED']).nullable().optional(),
});

export const updateFlag = asyncHandler(async (req, res) => {
  const flag = await Flag.findById(req.params.id);
  if (!flag) throw new AppError(404, 'NOT_FOUND', 'Flag not found');

  const exam = await Exam.findById(flag.examId).lean();
  if (!exam || !canAccessExam(exam, req.user)) {
    throw new AppError(403, 'FORBIDDEN', 'Not authorized to review this flag');
  }

  if (typeof req.body.reviewed === 'boolean') flag.reviewed = req.body.reviewed;
  if (typeof req.body.note === 'string') flag.note = req.body.note.trim();
  if (req.body.verdict !== undefined) flag.verdict = req.body.verdict;
  if (req.body.reviewed || req.body.verdict) {
    flag.reviewed = true;
    flag.reviewedBy = req.user.id;
  }

  await flag.save();
  const populated = await Flag.findById(flag._id).populate('reviewedBy', 'name email').lean();

  return sendSuccess(res, populated, 200, 'Flag updated');
});
