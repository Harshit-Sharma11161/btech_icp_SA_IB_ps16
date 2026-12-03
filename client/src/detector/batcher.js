export function createBatcher(sendBatch, intervalMs = 2500) {
  let buffer = [];

  const flush = () => {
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
    },
    flush,
    stop() {
      clearInterval(timer);
      flush();
    },
  };
}
