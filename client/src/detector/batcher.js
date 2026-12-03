

export function createBatcher(sendBatch, intervalMs = 2500) {
  let buffer = [];
  let flushing = false;
  let stopped = false;
  let fastFlushTimer = null;

  const flush = async () => {
    if (fastFlushTimer) {
      clearTimeout(fastFlushTimer);
      fastFlushTimer = null;
    }

    if (flushing || buffer.length === 0) return;

    flushing = true;

    try {
      while (buffer.length > 0) {
        const batch = buffer.splice(0, 50);

        try {
          await sendBatch(batch);
        } catch (error) {
          buffer = [...batch, ...buffer].slice(-200);
          break;
        }
      }
    } finally {
      flushing = false;
    }
  };

  const timer = setInterval(() => {
    flush();
  }, intervalMs);

  return {
    push(signal) {
      if (stopped) return;

      buffer.push(signal);

      if (buffer.length > 200) {
        buffer = buffer.slice(-200);
      }

      if (
        signal?.code === 'TAB_SWITCH' ||
        signal?.code === 'INSPECT_ATTEMPT' ||
        (typeof document !== 'undefined' &&
          document.visibilityState === 'hidden')
      ) {
        flush();
        return;
      }

      if (
        (signal?.severity === 'MED' ||
          signal?.severity === 'HIGH') &&
        !fastFlushTimer
      ) {
        fastFlushTimer = setTimeout(flush, 150);
      }
    },

    flush,

    async stop() {
      if (stopped) return;

      stopped = true;
      clearInterval(timer);

      if (fastFlushTimer) {
        clearTimeout(fastFlushTimer);
        fastFlushTimer = null;
      }

      while (flushing) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      await flush();
    },
  };
}
