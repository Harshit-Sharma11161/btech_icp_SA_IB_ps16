import { io } from 'socket.io-client';

let socket;
let desiredRoom;
const eventNames = (() => { try { return JSON.parse(import.meta.env.VITE_SOCKET_EVENTS || '{}'); } catch { return {}; } })();
export const realtimeEvent = key => eventNames[key] || '';
function joinRoom() {
  if (!desiredRoom) return;
  const key = desiredRoom.role === 'candidate' ? 'candidateJoin' : 'proctorJoin';
  const event = realtimeEvent(key);
  if (event) socket.emit(event, { examId: desiredRoom.examId, ...(desiredRoom.sessionId ? { sessionId: desiredRoom.sessionId } : {}) });
}
export function connectRealtime({ token, role = 'proctor', examId, sessionId, onStatus, onFlag, onActivity, onSession, onWarning }) {
  const url = import.meta.env.VITE_SOCKET_URL;
  if (!url) return () => {};
  desiredRoom = { role, examId, sessionId };
  if (!socket) socket = io(url, { autoConnect: false, reconnection: true, auth: { token } });
  socket.auth = { token };
  const handlers = { connect: () => { onStatus?.('connected'); joinRoom(); }, disconnect: () => onStatus?.('reconnecting'), connect_error: () => onStatus?.('reconnecting') };
  const subscriptions = { flagNew: onFlag, activityNew: onActivity, sessionStatus: onSession, monitoringWarning: onWarning };
  Object.entries(subscriptions).forEach(([key, callback]) => { const event = realtimeEvent(key); if (event && callback) handlers[event] = callback; });
  Object.entries(handlers).forEach(([event, callback]) => socket.on(event, callback));
  socket.connect();
  return () => { Object.entries(handlers).forEach(([event, callback]) => callback && socket.off(event, callback)); };
}
export function joinProctorRoom(examId) { desiredRoom = { role: 'proctor', examId }; if (socket?.connected) joinRoom(); }
export function joinCandidateRoom(examId, sessionId) { desiredRoom = { role: 'candidate', examId, sessionId }; if (socket?.connected) joinRoom(); }
