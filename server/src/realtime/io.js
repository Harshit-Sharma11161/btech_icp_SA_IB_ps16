import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Session } from '../models/Session.js';
import { Exam } from '../models/Exam.js';
import { canAccessExam, computeExamSummary } from '../controllers/examController.js';
import {
  handleSignalBatch,
  setCounterRecorder,
  setFlagPersister,
  setSignalWindowBackend,
  signalBatchSchema,
} from '../scoring/pipeline.js';
import { getRedisClient } from '../redis/client.js';
import { createSignalWindowStore } from '../redis/signalWindow.js';
import { createCountersStore, createFlagWriteBuffer } from '../redis/counters.js';
import { attachRedisAdapter } from './redisAdapter.js';
import { emitExamSummaryThrottled, examRoom } from './rooms.js';

export async function initSocketServer(httpServer, app) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientOrigin,
      credentials: true,
    },
  });

  const adapterClients = await attachRedisAdapter(io);
  const redisClient = await getRedisClient();
  const windowStore = createSignalWindowStore(redisClient);
  const countersStore = createCountersStore(redisClient);
  const flagBuffer = createFlagWriteBuffer(redisClient);

  setSignalWindowBackend(windowStore);
  setFlagPersister((doc) => flagBuffer.persist(doc));
  setCounterRecorder((examId, sev, isFirst) => countersStore.recordFlag(examId, sev, isFirst));

  if (app) app.set('io', io);

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('UNAUTHENTICATED: missing auth token'));
    }
    try {
      const decoded = jwt.verify(token, env.jwtAccessSecret);
      socket.user = { id: decoded.sub, role: decoded.role };
      return next();
    } catch {
      return next(new Error('UNAUTHENTICATED: invalid auth token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('session:join', async (payload = {}, ack) => {
      try {
        if (socket.user.role !== 'CANDIDATE') {
          if (ack) ack({ ok: false, error: 'FORBIDDEN' });
          return;
        }
        const { sessionId, token } = payload;
        if (!sessionId || !token) {
          if (ack) ack({ ok: false, error: 'INVALID_PAYLOAD' });
          return;
        }

        const wsDecoded = jwt.verify(token, env.jwtWsSecret);
        if (wsDecoded.sessionId !== sessionId || wsDecoded.candidateId !== socket.user.id) {
          if (ack) ack({ ok: false, error: 'FORBIDDEN' });
          return;
        }

        const session = await Session.findById(sessionId);
        if (!session || session.candidateId.toString() !== socket.user.id) {
          if (ack) ack({ ok: false, error: 'NOT_FOUND' });
          return;
        }
        if (session.status === 'ENDED') {
          if (ack) ack({ ok: false, error: 'SESSION_ENDED' });
          return;
        }

        session.status = 'ONLINE';
        session.lastHeartbeat = new Date();
        await session.save();

        const examId = session.examId.toString();
        socket.data.sessionId = sessionId;
        socket.data.examId = examId;
        await socket.join(examRoom(examId));
        await countersStore.setOnlineDelta(examId, 1);

        io.to(examRoom(examId)).emit('session:status', {
          sessionId,
          status: 'ONLINE',
          flagCount: session.flagCount,
          maxSeverity: session.maxSeverity,
        });
        emitExamSummaryThrottled(io, examId);

        if (ack) ack({ ok: true, sessionId, examId });
      } catch (err) {
        if (ack) ack({ ok: false, error: err.message });
      }
    });

    socket.on('proctor:join', async (payload = {}, ack) => {
      try {
        if (!['PROCTOR', 'ADMIN'].includes(socket.user.role)) {
          if (ack) ack({ ok: false, error: 'FORBIDDEN' });
          return;
        }
        const { examId } = payload;
        const exam = await Exam.findById(examId).lean();
        if (!exam || !canAccessExam(exam, socket.user)) {
          if (ack) ack({ ok: false, error: 'FORBIDDEN' });
          return;
        }

        await socket.join(examRoom(examId));
        const summary = await computeExamSummary(exam._id);
        socket.emit('exam:summary', summary);
        if (ack) ack({ ok: true, examId, summary });
      } catch (err) {
        if (ack) ack({ ok: false, error: err.message });
      }
    });

    socket.on('heartbeat', async (payload = {}) => {
      try {
        const sessionId = payload.sessionId || socket.data.sessionId;
        if (!sessionId || socket.user.role !== 'CANDIDATE') return;

        const now = new Date();
        const session = await Session.findOneAndUpdate(
          { _id: sessionId, candidateId: socket.user.id, status: { $ne: 'ENDED' } },
          { $set: { lastHeartbeat: now, status: 'ONLINE' } },
          { new: false }
        ).lean();

        if (session && session.status === 'OFFLINE') {
          const examId = session.examId.toString();
          io.to(examRoom(examId)).emit('session:status', {
            sessionId,
            status: 'ONLINE',
            flagCount: session.flagCount,
            maxSeverity: session.maxSeverity,
          });
          emitExamSummaryThrottled(io, examId);
        }
      } catch {
        // Ignore transient heartbeat errors
      }
    });

    socket.on('signals:batch', async (payload = {}, ack) => {
      try {
        if (socket.user.role !== 'CANDIDATE') {
          if (ack) ack({ ok: false, error: 'FORBIDDEN' });
          return;
        }
        const parsed = signalBatchSchema.safeParse(payload);
        if (!parsed.success) {
          if (ack) ack({ ok: false, error: 'VALIDATION_ERROR' });
          return;
        }

        const result = await handleSignalBatch({
          sessionId: parsed.data.sessionId,
          signals: parsed.data.signals,
          candidateId: socket.user.id,
          io,
        });
        if (ack) ack({ ok: true, ...result });
      } catch (err) {
        if (ack) ack({ ok: false, error: err.message });
      }
    });

    socket.on('disconnect', async () => {
      const { sessionId, examId } = socket.data;
      if (!sessionId || !examId) return;
      try {
        const updated = await Session.findOneAndUpdate(
          { _id: sessionId, status: 'ONLINE' },
          { $set: { status: 'OFFLINE' } },
          { new: true }
        ).lean();

        if (updated) {
          await countersStore.setOnlineDelta(examId, -1);
          io.to(examRoom(examId)).emit('session:status', {
            sessionId,
            status: 'OFFLINE',
            flagCount: updated.flagCount,
            maxSeverity: updated.maxSeverity,
          });
          emitExamSummaryThrottled(io, examId);
        }
      } catch {
        // Ignore disconnect update failure
      }
    });
  });

  // Sweeper: every 15s mark sessions OFFLINE if lastHeartbeat is older than 30s
  const sweeperInterval = setInterval(async () => {
    try {
      const cutoff = new Date(Date.now() - 30 * 1000);
      const stale = await Session.find({
        status: 'ONLINE',
        lastHeartbeat: { $lt: cutoff },
      }).lean();

      if (stale.length === 0) return;

      const staleIds = stale.map((s) => s._id);
      await Session.updateMany({ _id: { $in: staleIds } }, { $set: { status: 'OFFLINE' } });

      const touchedExams = new Set();
      for (const s of stale) {
        const examId = s.examId.toString();
        touchedExams.add(examId);
        io.to(examRoom(examId)).emit('session:status', {
          sessionId: s._id.toString(),
          status: 'OFFLINE',
          flagCount: s.flagCount,
          maxSeverity: s.maxSeverity,
        });
      }
      for (const examId of touchedExams) {
        emitExamSummaryThrottled(io, examId);
      }
    } catch (err) {
      console.error('[Sweeper] error:', err.message);
    }
  }, 15 * 1000);

  if (sweeperInterval.unref) sweeperInterval.unref();
  io.stopSweeper = async () => {
    clearInterval(sweeperInterval);
    await flagBuffer.stop();
    if (adapterClients) {
      adapterClients.pubClient.disconnect();
      adapterClients.subClient.disconnect();
    }
  };

  return io;
}
