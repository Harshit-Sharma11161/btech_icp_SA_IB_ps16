import { io } from 'socket.io-client';
import { apiFetch } from './api.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

export function createSocketClient(token) {
  return io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
}

/**
 * Buffers signal batches while socket is disconnected and flushes on reconnect
 * or via POST /sessions/:id/signals HTTP fallback.
 */
export function createSignalTransporter({ socket, sessionId, onStatusChange, onResult }) {
  const pendingQueue = [];
  let flushing = false;

  const emitViaSocket = (batch) => {
    socket.emit('signals:batch', { sessionId, signals: batch }, (ack) => {
      if (ack?.ok) onResult?.(ack);
    });
  };

  const flushOverHttp = async (batch) => {
    const res = await apiFetch(`/sessions/${sessionId}/signals`, {
      method: 'POST',
      body: JSON.stringify({ signals: batch }),
    });
    if (res) onResult?.(res);
  };

  const flushQueue = async () => {
    if (flushing || pendingQueue.length === 0) return;
    flushing = true;
    try {
      while (pendingQueue.length > 0) {
        const nextBatch = pendingQueue[0];
        if (socket && socket.connected) {
          emitViaSocket(nextBatch);
          pendingQueue.shift();
        } else {
          await flushOverHttp(nextBatch);
          pendingQueue.shift();
          onStatusChange?.('http-fallback');
        }
      }
    } catch {
      // Keep remaining batches buffered for next reconnect/flush
    } finally {
      flushing = false;
    }
  };

  const sendBatch = (signals) => {
    if (!signals || signals.length === 0) return;
    if (socket && socket.connected && pendingQueue.length === 0) {
      emitViaSocket(signals);
      return;
    }
    pendingQueue.push(signals);
    if (pendingQueue.length > 50) pendingQueue.shift();
    flushQueue();
  };

  return {
    sendBatch,
    flushQueue,
    getPendingCount: () => pendingQueue.length,
  };
}
