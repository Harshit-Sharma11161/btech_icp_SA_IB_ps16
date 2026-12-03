import { Flag } from '../models/Flag.js';

export function createCountersStore(redisClient) {
  return {
    async recordFlag(examId, severity, isFirstSessionFlag) {
      if (!redisClient || redisClient.status !== 'ready') return;
      try {
        const key = `exam:counters:${examId}`;
        const pipe = redisClient.pipeline();
        if (isFirstSessionFlag) pipe.hincrby(key, 'flaggedCount', 1);
        if (['LOW', 'MED', 'HIGH'].includes(severity)) {
          pipe.hincrby(key, `sev:${severity}`, 1);
        }
        pipe.expire(key, 86400);
        await pipe.exec();
      } catch (err) {
        console.warn('[Counters] Redis error (non-fatal):', err.message);
      }
    },

    async setOnlineDelta(examId, delta) {
      if (!redisClient || redisClient.status !== 'ready') return;
      try {
        const key = `exam:counters:${examId}`;
        await redisClient.hincrby(key, 'online', delta);
      } catch (err) {
        console.warn('[Counters] Redis online delta error:', err.message);
      }
    },
  };
}

/**
 * Buffers raised flags and bulk-inserts to MongoDB every 3s when Redis is configured,
 * or inserts immediately when running without Redis.
 */
export function createFlagWriteBuffer(redisClient) {
  if (!redisClient) {
    return {
      async persist(flagDoc) {
        await Flag.create(flagDoc);
      },
      stop() {},
    };
  }

  let queue = [];
  const flush = async () => {
    if (queue.length === 0) return;
    const batch = queue;
    queue = [];
    try {
      await Flag.insertMany(batch, { ordered: false });
      console.log(`[FlagBuffer] Flushed ${batch.length} flag(s) via insertMany`);
    } catch (err) {
      console.error('[FlagBuffer] insertMany error:', err.message);
    }
  };

  const timer = setInterval(flush, 3000);
  if (timer.unref) timer.unref();

  return {
    async persist(flagDoc) {
      queue.push(flagDoc);
      if (queue.length >= 100) {
        await flush();
      }
    },
    async stop() {
      clearInterval(timer);
      await flush();
    },
  };
}
