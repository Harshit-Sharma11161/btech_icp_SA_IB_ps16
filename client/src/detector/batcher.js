export function createBatcher(sendBatch, intervalMs = 2500) {
  let buffer = [];
  let fastFlushTimer = null;

  const flush = () => {
    if (fastFlushTimer) {
      clearTimeout(fastFlushTimer);
      fastFlushTimer = null;
    }
    if (buffer.length === 0) return;
    const batch = buffer.slice(0, 50);
    buffer = buffer.slice(50);
    try {
      sendBatch(batch);
    } catch {
      // Caller handles reconnect buffering
    }
  };

  const timer = setInterval(flush, intervalMs);

  return {
    push(signal) {
      buffer.push(signal);
      if (buffer.length >= 200) {
        buffer = buffer.slice(-100);
      }
      if (
        signal?.code === 'TAB_SWITCH' ||
        signal?.code === 'INSPECT_ATTEMPT' ||
        (typeof document !== 'undefined' && document.visibilityState === 'hidden')
      ) {
        flush();
        return;
      }
      if ((signal?.severity === 'MED' || signal?.severity === 'HIGH') && !fastFlushTimer) {
        fastFlushTimer = setTimeout(flush, 150);
      }
    },
    flush,
    stop() {
      clearInterval(timer);
      if (fastFlushTimer) {
        clearTimeout(fastFlushTimer);
        fastFlushTimer = null;
      }
      flush();
    },
  };
}
