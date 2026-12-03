import { computeExamSummary } from '../controllers/examController.js';

export function examRoom(examId) {
  return `exam:${examId}`;
}

const lastEmittedAt = new Map();
const pendingTimers = new Map();

/**
 * Throttles exam:summary emissions to at most once per second per exam room.
 */
export function emitExamSummaryThrottled(io, examId, computeFn = computeExamSummary) {
  if (!io || !examId) return;
  const key = examId.toString();
  const now = Date.now();
  const elapsed = now - (lastEmittedAt.get(key) || 0);

  const flush = async () => {
    pendingTimers.delete(key);
    lastEmittedAt.set(key, Date.now());
    try {
      const summary = await computeFn(key);
      io.to(examRoom(key)).emit('exam:summary', summary);
    } catch (err) {
      console.error('[exam:summary] failed:', err.message);
    }
  };

  if (elapsed >= 1000 && !pendingTimers.has(key)) {
    flush();
  } else if (!pendingTimers.has(key)) {
    const timer = setTimeout(flush, Math.max(50, 1000 - elapsed));
    if (timer.unref) timer.unref();
    pendingTimers.set(key, timer);
  }
}
