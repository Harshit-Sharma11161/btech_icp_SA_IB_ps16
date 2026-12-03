import { z } from 'zod';
import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import { Exam } from '../models/Exam.js';
import { Session } from '../models/Session.js';
import { Flag } from '../models/Flag.js';
import { parsePagination, formatPaginated } from '../config/pagination.js';
import { AppError, asyncHandler, sendSuccess } from '../middlewares/response.js';

export const createExamSchema = z.object({
  title: z.string().min(2).max(150),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  sensitivity: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  candidateIds: z.array(z.string()).optional().default([]),
  proctorIds: z.array(z.string()).optional().default([]),
  fingerprintSetId: z.string().optional(),
});

export const updateExamSchema = createExamSchema.partial();

export function canAccessExam(exam, user) {
  if (user.role === 'ADMIN') return true;
  if (user.role === 'PROCTOR') {
    return exam.proctorIds.some((id) => id.toString() === user.id);
  }
  if (user.role === 'CANDIDATE') {
    return exam.candidateIds.some((id) => id.toString() === user.id);
  }
  return false;
}

export async function computeExamSummary(examId) {
  const examObjId = typeof examId === 'string' ? new mongoose.Types.ObjectId(examId) : examId;
  const [online, flaggedCount, severityAgg] = await Promise.all([
    Session.countDocuments({ examId: examObjId, status: 'ONLINE' }),
    Session.countDocuments({ examId: examObjId, flagCount: { $gt: 0 } }),
    Flag.aggregate([
      { $match: { examId: examObjId } },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]),
  ]);

  const bySeverity = { LOW: 0, MED: 0, HIGH: 0 };
  for (const row of severityAgg) {
    if (row._id && Object.prototype.hasOwnProperty.call(bySeverity, row._id)) {
      bySeverity[row._id] = row.count;
    }
  }
  return { online, flaggedCount, bySeverity };
}

function escapeCsv(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const listExams = asyncHandler(async (req, res) => {
  const { page, limit, sort, search, skip } = parsePagination(req.query);
  const filter = {};
  if (req.user.role === 'PROCTOR') filter.proctorIds = req.user.id;
  if (req.user.role === 'CANDIDATE') filter.candidateIds = req.user.id;
  if (search) filter.title = { $regex: search, $options: 'i' };

  const [items, total] = await Promise.all([
    Exam.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Exam.countDocuments(filter),
  ]);

  return sendSuccess(res, formatPaginated(items, page, limit, total));
});

export const createExam = asyncHandler(async (req, res) => {
  const data = req.body;
  if (data.endAt <= data.startAt) {
    throw new AppError(400, 'VALIDATION_ERROR', 'endAt must be after startAt');
  }
  const exam = await Exam.create({
    ...data,
    createdBy: req.user.id,
  });
  return sendSuccess(res, exam, 201, 'Exam created');
});

export const updateExam = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) throw new AppError(404, 'NOT_FOUND', 'Exam not found');

  Object.assign(exam, req.body);
  if (exam.endAt <= exam.startAt) {
    throw new AppError(400, 'VALIDATION_ERROR', 'endAt must be after startAt');
  }
  await exam.save();
  return sendSuccess(res, exam, 200, 'Exam updated');
});

export const getExam = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id)
    .populate('candidateIds', 'name email role')
    .populate('proctorIds', 'name email role')
    .lean();

  if (!exam) throw new AppError(404, 'NOT_FOUND', 'Exam not found');

  const isAssigned =
    req.user.role === 'ADMIN' ||
    (req.user.role === 'PROCTOR' &&
      exam.proctorIds.some((p) => p._id.toString() === req.user.id)) ||
    (req.user.role === 'CANDIDATE' &&
      exam.candidateIds.some((c) => c._id.toString() === req.user.id));

  if (!isAssigned) {
    throw new AppError(403, 'FORBIDDEN', 'Not assigned to this exam');
  }

  const summary =
    req.user.role === 'CANDIDATE' ? undefined : await computeExamSummary(exam._id);

  return sendSuccess(res, { exam, summary });
});

export const listExamSessions = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id).lean();
  if (!exam) throw new AppError(404, 'NOT_FOUND', 'Exam not found');
  if (!canAccessExam(exam, req.user)) {
    throw new AppError(403, 'FORBIDDEN', 'Not assigned to this exam');
  }

  const { page, limit, sort, search, skip } = parsePagination(req.query, '-flagCount');
  const filter = { examId: exam._id };
  if (req.query.status && ['ONLINE', 'OFFLINE', 'ENDED'].includes(req.query.status)) {
    filter.status = req.query.status;
  }

  let sessions = await Session.find(filter)
    .populate('candidateId', 'name email')
    .sort(sort)
    .lean();

  if (search) {
    const q = search.toLowerCase();
    sessions = sessions.filter((s) => {
      const name = s.candidateId?.name?.toLowerCase() || '';
      const email = s.candidateId?.email?.toLowerCase() || '';
      return name.includes(q) || email.includes(q);
    });
  }

  const total = sessions.length;
  const paged = sessions.slice(skip, skip + limit).map((s) => ({
    ...s,
    id: s._id.toString(),
    candidate: s.candidateId
      ? { id: s.candidateId._id.toString(), name: s.candidateId.name, email: s.candidateId.email }
      : { id: '', name: 'Unknown', email: '' },
  }));

  return sendSuccess(res, formatPaginated(paged, page, limit, total));
});

export const listExamFlags = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id).lean();
  if (!exam) throw new AppError(404, 'NOT_FOUND', 'Exam not found');
  if (!canAccessExam(exam, req.user)) {
    throw new AppError(403, 'FORBIDDEN', 'Not assigned to this exam');
  }

  const { page, limit, skip } = parsePagination(req.query, '-raisedAt');
  const [flags, total] = await Promise.all([
    Flag.find({ examId: exam._id })
      .sort('-raisedAt')
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'sessionId',
        select: 'candidateId',
        populate: { path: 'candidateId', select: 'name email' },
      })
      .lean(),
    Flag.countDocuments({ examId: exam._id }),
  ]);

  const items = flags.map((f) => ({
    flagId: f._id.toString(),
    sessionId: f.sessionId?._id?.toString() || f.sessionId?.toString() || '',
    candidate: f.sessionId?.candidateId
      ? {
          id: f.sessionId.candidateId._id.toString(),
          name: f.sessionId.candidateId.name,
          email: f.sessionId.candidateId.email,
        }
      : { id: '', name: 'Candidate', email: '' },
    severity: f.severity,
    code: f.code,
    score: f.score,
    t: new Date(f.raisedAt).getTime(),
    raisedAt: f.raisedAt,
    evidence: f.evidence,
  }));

  return sendSuccess(res, formatPaginated(items, page, limit, total));
});

export const getExamReport = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id).lean();
  if (!exam) throw new AppError(404, 'NOT_FOUND', 'Exam not found');
  if (!canAccessExam(exam, req.user)) {
    throw new AppError(403, 'FORBIDDEN', 'Not assigned to this exam');
  }

  const [sessions, flags] = await Promise.all([
    Session.find({ examId: exam._id }).populate('candidateId', 'name email').lean(),
    Flag.find({ examId: exam._id }).sort({ raisedAt: 1 }).lean(),
  ]);

  const flagsBySession = new Map();
  const flagsByTypeMap = new Map();
  const bySeverity = { LOW: 0, MED: 0, HIGH: 0 };

  for (const f of flags) {
    const sid = f.sessionId.toString();
    if (!flagsBySession.has(sid)) flagsBySession.set(sid, []);
    flagsBySession.get(sid).push(f);

    flagsByTypeMap.set(f.code, (flagsByTypeMap.get(f.code) || 0) + 1);
    if (bySeverity[f.severity] !== undefined) bySeverity[f.severity] += 1;
  }

  const candidates = sessions.map((s) => {
    const sFlags = flagsBySession.get(s._id.toString()) || [];
    const reviewedCount = sFlags.filter((f) => f.reviewed).length;
    const suspiciousCount = sFlags.filter((f) => f.verdict === 'SUSPICIOUS').length;
    const clearedCount = sFlags.filter((f) => f.verdict === 'CLEARED').length;
    return {
      sessionId: s._id.toString(),
      candidateId: s.candidateId?._id?.toString() || '',
      candidateName: s.candidateId?.name || 'Unknown',
      candidateEmail: s.candidateId?.email || '',
      status: s.status,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      flagCount: s.flagCount,
      maxSeverity: s.maxSeverity || 'NONE',
      reviewedCount,
      suspiciousCount,
      clearedCount,
    };
  });

  const flagsByType = Array.from(flagsByTypeMap.entries()).map(([code, count]) => ({
    code,
    count,
  }));

  if (String(req.query.format || '').toLowerCase() === 'csv') {
    const headers = [
      'Session ID',
      'Candidate Name',
      'Candidate Email',
      'Session Status',
      'Flag Count',
      'Max Severity',
      'Reviewed Flags',
      'Suspicious Verdict',
      'Cleared Verdict',
      'Started At',
      'Ended At',
    ];
    const rows = candidates.map((c) =>
      [
        c.sessionId,
        c.candidateName,
        c.candidateEmail,
        c.status,
        c.flagCount,
        c.maxSeverity,
        c.reviewedCount,
        c.suspiciousCount,
        c.clearedCount,
        c.startedAt ? new Date(c.startedAt).toISOString() : '',
        c.endedAt ? new Date(c.endedAt).toISOString() : '',
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="exam-${exam._id}-report.csv"`);
    return res.status(200).send(csv);
  }

  if (String(req.query.format || '').toLowerCase() === 'pdf') {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="exam-${exam._id}-report.pdf"`);
    doc.pipe(res);

    doc.fontSize(18).text(`Exam Integrity Report: ${exam.title}`);
    doc.moveDown(0.4);
    doc
      .fontSize(10)
      .fillColor('#475569')
      .text(
        `Exam Window: ${new Date(exam.startAt).toISOString()} — ${new Date(exam.endAt).toISOString()} | Sensitivity: ${exam.sensitivity}`
      );
    doc.moveDown(0.8);

    const flaggedSessionsCount = candidates.filter((c) => c.flagCount > 0).length;
    doc.fillColor('#000000').fontSize(12).text('Summary');
    doc
      .fontSize(10)
      .text(
        `Candidates: ${candidates.length} | Flagged for review: ${flaggedSessionsCount} | Flags by severity — HIGH: ${bySeverity.HIGH}, MED: ${bySeverity.MED}, LOW: ${bySeverity.LOW}`
      );
    doc.moveDown(1);

    doc.fontSize(12).text('Per-Candidate Summary');
    doc.moveDown(0.4);

    const colX = [40, 230, 310, 400, 480];
    const startY = doc.y;
    doc.fontSize(9).font('Helvetica-Bold');
    doc.text('Candidate Name', colX[0], startY);
    doc.text('Flags', colX[1], startY);
    doc.text('Max Severity', colX[2], startY);
    doc.text('Reviewed', colX[3], startY);
    doc.text('Status', colX[4], startY);
    doc.moveDown(0.5);
    doc
      .moveTo(40, doc.y)
      .lineTo(555, doc.y)
      .strokeColor('#CBD5E1')
      .stroke();
    doc.moveDown(0.4);

    doc.font('Helvetica').fontSize(9);
    if (candidates.length === 0) {
      doc.text('No candidate sessions recorded for this exam.');
    } else {
      for (const c of candidates) {
        if (doc.y > 760) doc.addPage();
        const rowY = doc.y;
        doc.text(String(c.candidateName).slice(0, 32), colX[0], rowY);
        doc.text(String(c.flagCount), colX[1], rowY);
        doc.text(String(c.maxSeverity), colX[2], rowY);
        doc.text(`${c.reviewedCount}/${c.flagCount}`, colX[3], rowY);
        doc.text(String(c.status), colX[4], rowY);
        doc.moveDown(0.6);
      }
    }

    doc.end();
    return undefined;
  }

  return sendSuccess(res, {
    exam: {
      id: exam._id.toString(),
      title: exam.title,
      sensitivity: exam.sensitivity,
      startAt: exam.startAt,
      endAt: exam.endAt,
    },
    summary: {
      totalSessions: sessions.length,
      onlineSessions: sessions.filter((s) => s.status === 'ONLINE').length,
      flaggedSessions: sessions.filter((s) => s.flagCount > 0).length,
      totalFlags: flags.length,
      bySeverity,
    },
    flagsByType,
    candidates,
  });
});
