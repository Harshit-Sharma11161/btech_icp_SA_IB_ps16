export function createSignalWindowStore(redisClient) {
  const memoryMap = new Map();

  const appendInMemory = (sessionId, signals, windowMs, now) => {
    const cutoff = now - windowMs;
    const prev = memoryMap.get(sessionId) || [];
    const next = [...prev, ...signals].filter((s) => s.t >= cutoff).slice(-100);
    memoryMap.set(sessionId, next);
    return next;
  };

  return {
    async appendAndGetWindow(sessionId, signals, windowMs, now) {
      if (!redisClient || redisClient.status !== 'ready') {
        return appendInMemory(sessionId, signals, windowMs, now);
      }

      try {
        const key = `win:${sessionId}`;
        const cutoff = now - windowMs;
        const pipe = redisClient.pipeline();

        for (const sig of signals) {
          const member = JSON.stringify({
            code: sig.code,
            severity: sig.severity || 'LOW',
            t: sig.t,
            meta: sig.meta || {},
            nonce: Math.random().toString(36).slice(2, 7),
          });
          pipe.zadd(key, sig.t, member);
        }
        pipe.zremrangebyscore(key, '-inf', cutoff - 1);
        pipe.zrangebyscore(key, cutoff, '+inf');
        pipe.expire(key, Math.ceil((windowMs * 2) / 1000));

        const results = await pipe.exec();
        const rawMembers = results[results.length - 2]?.[1] || [];
        return rawMembers.slice(-100).map((item) => JSON.parse(item));
      } catch (err) {
        console.warn('[SignalWindow] Redis error, falling back to in-memory:', err.message);
        return appendInMemory(sessionId, signals, windowMs, now);
      }
    },
  };
}
