import mongoose from 'mongoose';
import { z } from 'zod';
import { Session } from '../models/Session.js';
import { Exam } from '../models/Exam.js';
import { Flag } from '../models/Flag.js';
import { User } from '../models/User.js';
import { evaluateSignalWindow, getSignalWeight } from './score.js';
import { getThresholdConfig, SEVERITY_RANK } from './thresholds.js';
import { createDebounceStore, DEBOUNCE_MS } from './debounce.js';
import { emitExamSummaryThrottled, examRoom } from '../realtime/rooms.js';

export const MAX_FLAGS_BEFORE_LOGOUT = 5;
const ACTION_DEBOUNCE_MS = 2000;
const DISCRETE_ACTION_CODES = new Set(['TAB_SWITCH', 'FOCUS_LOST', 'INSPECT_ATTEMPT']);

function getDebounceMsForCode(code) {
  return DISCRETE_ACTION_CODES.has(code) ? ACTION_DEBOUNCE_MS : DEBOUNCE_MS;
}

export const SIGNAL_CODES = [
  'KNOWN_FINGERPRINT',
  'DEVTOOLS_OPEN',
  'POPUP_OVERLAY',
  'FIXED_HIGH_Z_NODE',
  'SHADOW_ROOT',
  'TAB_SWITCH',
  'INSPECT_ATTEMPT',
  'FOCUS_LOST',
  'WINDOW_BLUR',
  'TAB_HIDDEN',
];

export const signalItemSchema = z.object({
  code: z.enum(SIGNAL_CODES),
  severity: z.enum(['LOW', 'MED', 'HIGH']).optional(),
  t: z.number().finite(),
  meta: z.record(z.unknown()).optional(),
});

export const signalBatchSchema = z.object({
  sessionId: z.string().min(1),
  signals: z.array(signalItemSchema).min(1).max(50),
});

const memoryWindows = new Map();
const defaultDebounce = createDebounceStore();

// Short-TTL in-memory caches to keep 500-client batch throughput off MongoDB reads
const examCache = new Map();
const userCache = new Map();
const sessionCache = new Map();

export function invalidateSessionCache(sessionId) {
  if (sessionId) sessionCache.delete(sessionId.toString());
}

async function getExamCached(examId) {
  const key = examId.toString();
  const hit = examCache.get(key);
  if (hit && Date.now() - hit.at < 10000) return hit.doc;
  const doc = await Exam.findById(key).select('startAt endAt sensitivity').lean();
  if (doc) examCache.set(key, { at: Date.now(), doc });
  return doc;
}

async function getCandidateNameCached(candidateId) {
  const key = candidateId.toString();
  const hit = userCache.get(key);
  if (hit && Date.now() - hit.at < 60000) return hit.name;
  const doc = await User.findById(key).select('name').lean();
  const name = doc?.name || 'Candidate';
  userCache.set(key, { at: Date.now(), name });
  return name;
}

async function getSessionCached(sessionId) {
  const key = sessionId.toString();
  const hit = sessionCache.get(key);
  if (hit && Date.now() - hit.at < 10000) return hit.doc;
  const doc = await Session.findById(key)
    .select('examId candidateId status flagCount maxSeverity lastHeartbeat')
    .lean();
  if (doc) {
    sessionCache.set(key, {
      at: Date.now(),
      doc: { ...doc, lastDbWriteAt: Date.now() },
    });
    return sessionCache.get(key).doc;
  }
  return null;
}

let signalWindowBackend = {
  async appendAndGetWindow(sessionId, signals, windowMs, now) {
    const cutoff = now - windowMs;
    const prev = memoryWindows.get(sessionId) || [];
    const next = [...prev, ...signals].filter((s) => s.t >= cutoff).slice(-100);
    memoryWindows.set(sessionId, next);
    return next;
  },
};

let flagPersister = async (flagDoc) => {
  await Flag.create(flagDoc);
};

let counterRecorder = null;

export function setSignalWindowBackend(backend) {
  signalWindowBackend = backend;
}

export function setFlagPersister(fn) {
  flagPersister = fn;
}

export function setCounterRecorder(fn) {
  counterRecorder = fn;
}

function higherSeverity(current, incoming) {
  if (!current) return incoming;
  return SEVERITY_RANK[incoming] > SEVERITY_RANK[current] ? incoming : current;
}

export async function handleSignalBatch({ sessionId, signals, candidateId, io }) {
  const session = await getSessionCached(sessionId);
  if (!session) {
    return { accepted: 0, ignored: true, reason: 'SESSION_NOT_FOUND', flagsRaised: [] };
  }
  if (candidateId && session.candidateId.toString() !== candidateId) {
    return { accepted: 0, ignored: true, reason: 'FORBIDDEN', flagsRaised: [] };
  }
  if (session.status === 'ENDED') {
    return { accepted: 0, ignored: true, reason: 'SESSION_ENDED', flagsRaised: [] };
  }

  const exam = await getExamCached(session.examId);
  const now = Date.now();
  if (!exam || now < new Date(exam.startAt).getTime() || now > new Date(exam.endAt).getTime()) {
    return { accepted: 0, ignored: true, reason: 'OUTSIDE_EXAM_WINDOW', flagsRaised: [] };
  }

  const thresholdConfig = await getThresholdConfig(exam.sensitivity);
  const windowSignals = await signalWindowBackend.appendAndGetWindow(
    sessionId,
    signals,
    thresholdConfig.windowMs,
    now
  );

  const evaluation = evaluateSignalWindow({
    windowSignals,
    sensitivity: exam.sensitivity,
    thresholdConfig,
  });

  const flagsRaised = [];

  let flagCode = evaluation.code;
  let flagSeverity = evaluation.severity;
  let shouldEmitFlag =
    evaluation.shouldFlag &&
    defaultDebounce.shouldRaise({
      sessionId,
      code: flagCode,
      severity: flagSeverity,
      now,
      debounceMs: getDebounceMsForCode(flagCode),
    });

  if (evaluation.shouldFlag && !shouldEmitFlag) {
    // Allow distinct newly-arrived high-signal violations in this batch to flag
    // even if an earlier higher-weight code in the 30s window is still debounced.
    const sortedIncoming = [...signals].sort((a, b) => getSignalWeight(b) - getSignalWeight(a));
    for (const sig of sortedIncoming) {
      const w = getSignalWeight(sig);
      if (w < thresholdConfig.flagScore || sig.code === evaluation.code) continue;
      const sigSev =
        sig.code === 'KNOWN_FINGERPRINT' && !sig.meta?.allowed
          ? 'HIGH'
          : sig.code === 'KNOWN_FINGERPRINT' && sig.meta?.allowed
            ? 'LOW'
            : w >= 10
              ? 'HIGH'
              : w >= 5
                ? 'MED'
                : 'LOW';
      if (
        defaultDebounce.shouldRaise({
          sessionId,
          code: sig.code,
          severity: sigSev,
          now,
          debounceMs: getDebounceMsForCode(sig.code),
        })
      ) {
        flagCode = sig.code;
        flagSeverity = sigSev;
        shouldEmitFlag = true;
        break;
      }
    }
  }

  let forceLogout = false;
  let latestFlagCount = session.flagCount || 0;

  if (shouldEmitFlag) {
    const flagId = new mongoose.Types.ObjectId();
    const raisedAt = new Date(now);
    const flagDoc = {
      _id: flagId,
      sessionId: session._id,
      examId: session.examId,
      code: flagCode,
      severity: flagSeverity,
      score: evaluation.score,
      evidence: evaluation.evidence,
      raisedAt,
      reviewed: false,
      note: '',
      verdict: null,
    };

    await flagPersister(flagDoc);

    const nextMax = higherSeverity(session.maxSeverity, flagSeverity);
    const prevCount = session.flagCount || 0;
    const reachedLimit = prevCount + 1 >= MAX_FLAGS_BEFORE_LOGOUT;
    const updateSet = reachedLimit
      ? { maxSeverity: nextMax, lastHeartbeat: raisedAt, status: 'ENDED', endedAt: raisedAt }
      : { maxSeverity: nextMax, lastHeartbeat: raisedAt, status: 'ONLINE' };

    const updatedSession = await Session.findByIdAndUpdate(
      session._id,
      {
        $inc: { flagCount: 1 },
        $set: updateSet,
      },
      { new: true }
    ).lean();

    const flagCount = updatedSession?.flagCount ?? prevCount + 1;
    latestFlagCount = flagCount;
    forceLogout = flagCount >= MAX_FLAGS_BEFORE_LOGOUT;

    session.flagCount = flagCount;
    session.maxSeverity = nextMax;
    session.status = forceLogout ? 'ENDED' : 'ONLINE';
    session.lastDbWriteAt = now;

    if (forceLogout) {
      await Session.updateOne({ _id: session._id }, { $set: { status: 'ENDED', endedAt: raisedAt } });
      invalidateSessionCache(session._id);
    }

    if (counterRecorder) {
      await counterRecorder(session.examId.toString(), flagSeverity, flagCount === 1);
    }

    const candidateName = await getCandidateNameCached(session.candidateId);
    const flagEvent = {
      flagId: flagId.toString(),
      sessionId,
      candidate: {
        id: session.candidateId.toString(),
        name: candidateName,
      },
      severity: flagSeverity,
      code: flagCode,
      score: evaluation.score,
      t: now,
      evidence: evaluation.evidence,
    };

    flagsRaised.push(flagEvent);

    if (io) {
      const room = examRoom(session.examId.toString());
      io.to(room).emit('flag:new', flagEvent);
      io.to(room).emit('session:status', {
        sessionId,
        status: forceLogout ? 'ENDED' : 'FLAGGED',
        flagCount,
        maxSeverity: nextMax,
      });
      if (forceLogout) {
        io.to(room).emit('session:force_logout', {
          sessionId,
          reason: 'MAX_FLAGS_REACHED',
          flagCount,
          maxFlags: MAX_FLAGS_BEFORE_LOGOUT,
        });
      }
      emitExamSummaryThrottled(io, session.examId.toString());
    }
  } else if (session.status === 'OFFLINE' || now - (session.lastDbWriteAt || 0) > 10000) {
    session.status = 'ONLINE';
    session.lastDbWriteAt = now;
    await Session.updateOne(
      { _id: session._id, status: { $ne: 'ENDED' } },
      { $set: { status: 'ONLINE', lastHeartbeat: new Date(now) } }
    );
  }

  return {
    accepted: signals.length,
    score: evaluation.score,
    threshold: evaluation.threshold,
    flagsRaised,
    flagCount: latestFlagCount,
    forceLogout,
  };
}
