import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Exam } from '../models/Exam.js';
import { Session } from '../models/Session.js';
import { Flag } from '../models/Flag.js';
import { canAccessExam } from './examController.js';
import { handleSignalBatch, invalidateSessionCache } from '../scoring/pipeline.js';
import { parsePagination, formatPaginated } from '../config/pagination.js';
import { AppError, asyncHandler, sendSuccess } from '../middlewares/response.js';

export const startSessionSchema = z.object({
  userAgent: z.string().max(500).optional(),
  screen: z
    .object({
      width: z.number().int().min(0).max(20000).optional(),
      height: z.number().int().min(0).max(20000).optional(),
    })
    .optional(),
});

export const startOrResumeSession = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id).lean();
  if (!exam) throw new AppError(404, 'NOT_FOUND', 'Exam not found');

  const isAssigned = exam.candidateIds.some((id) => id.toString() === req.user.id);
  if (!isAssigned) {
    throw new AppError(403, 'FORBIDDEN', 'You are not assigned to this exam');
  }

  const now = new Date();
  if (now < new Date(exam.startAt) || now > new Date(exam.endAt)) {
    throw new AppError(403, 'EXAM_WINDOW_CLOSED', 'Exam window is not currently open');
  }

  let session = await Session.findOne({
    examId: exam._id,
    candidateId: req.user.id,
    status: { $ne: 'ENDED' },
  });

  if (!session) {
    session = await Session.create({
      examId: exam._id,
      candidateId: req.user.id,
      status: 'ONLINE',
      startedAt: now,
      lastHeartbeat: now,
      userAgent: req.body?.userAgent || req.headers['user-agent'] || '',
      screen: req.body?.screen || { width: 0, height: 0 },
    });
  } else {
    session.status = 'ONLINE';
    session.lastHeartbeat = now;
    if (req.body?.userAgent) session.userAgent = req.body.userAgent;
    if (req.body?.screen) session.screen = req.body.screen;
    await session.save();
  }

  const wsToken = jwt.sign(
    {
      sessionId: session._id.toString(),
      examId: exam._id.toString(),
      candidateId: req.user.id,
      role: 'CANDIDATE',
    },
    env.jwtWsSecret,
    { expiresIn: '12h' }
  );

  return sendSuccess(
    res,
    {
      sessionId: session._id.toString(),
      wsToken,
      session,
      exam: {
        id: exam._id.toString(),
        title: exam.title,
        startAt: exam.startAt,
        endAt: exam.endAt,
        sensitivity: exam.sensitivity,
      },
    },
    201,
    'Monitored session active'
  );
});

export const endSession = asyncHandler(async (req, res) => {
  const session = await Session.findById(req.params.id);
  if (!session) throw new AppError(404, 'NOT_FOUND', 'Session not found');
  if (session.candidateId.toString() !== req.user.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only end your own session');
  }

  if (session.status !== 'ENDED') {
    session.status = 'ENDED';
    session.endedAt = new Date();
    await session.save();
    invalidateSessionCache(session._id);
  }

  const io = req.app.get('io');
  if (io) {
    io.to(`exam:${session.examId}`).emit('session:status', {
      sessionId: session._id.toString(),
      status: 'ENDED',
      flagCount: session.flagCount,
      maxSeverity: session.maxSeverity,
    });
  }

  return sendSuccess(res, session, 200, 'Session ended');
});

export const listSessionFlags = asyncHandler(async (req, res) => {
  const session = await Session.findById(req.params.id)
    .populate('candidateId', 'name email')
    .lean();
  if (!session) throw new AppError(404, 'NOT_FOUND', 'Session not found');

  const exam = await Exam.findById(session.examId).lean();
  if (!exam || !canAccessExam(exam, req.user)) {
    throw new AppError(403, 'FORBIDDEN', 'Not authorized to view this session');
  }

  const { page, limit, sort, search, skip } = parsePagination(req.query, '-raisedAt');
  const filter = { sessionId: session._id };
  if (search) {
    filter.$or = [
      { code: { $regex: search, $options: 'i' } },
      { note: { $regex: search, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    Flag.find(filter)
      .populate('reviewedBy', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Flag.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    session: {
      ...session,
      id: session._id.toString(),
      candidate: session.candidateId
        ? {
            id: session.candidateId._id.toString(),
            name: session.candidateId.name,
            email: session.candidateId.email,
          }
        : null,
    },
    exam: { id: exam._id.toString(), title: exam.title, sensitivity: exam.sensitivity },
    ...formatPaginated(items, page, limit, total),
  });
});

export const ingestSignalsHttp = asyncHandler(async (req, res) => {
  const session = await Session.findById(req.params.id).lean();
  if (!session) throw new AppError(404, 'NOT_FOUND', 'Session not found');
  if (session.candidateId.toString() !== req.user.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only send signals for your own session');
  }

  const result = await handleSignalBatch({
    sessionId: session._id.toString(),
    signals: req.body.signals,
    candidateId: req.user.id,
    io: req.app.get('io'),
  });

  return sendSuccess(res, result, 200);
});
