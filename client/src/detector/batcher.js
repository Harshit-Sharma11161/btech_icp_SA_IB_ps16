
export function createBatcher(sendBatch, intervalMs = 2500) {
  let buffer = [];
  let flushing = false;
  let stopped = false;

  const flush = async () => {
    if (flushing || buffer.length === 0) return;

    flushing = true;

    try {
      while (buffer.length > 0) {
        const batch = buffer.splice(0, 50);

        try {
          await sendBatch(batch);
        } catch (error) {
          // Restore failed signals without exceeding buffer capacity.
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
    },

    flush,

    async stop() {
      if (stopped) return;

      stopped = true;
      clearInterval(timer);

      // Wait for any ongoing flush, then drain remaining batches.
      while (flushing) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      await flush();
    },
  };
}

