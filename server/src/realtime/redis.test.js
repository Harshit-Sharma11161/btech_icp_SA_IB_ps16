import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Redis from 'ioredis';
import { io as createClient } from 'socket.io-client';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Exam } from '../models/Exam.js';
import { Session } from '../models/Session.js';
import { Flag } from '../models/Flag.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(__dirname, '../..');

function startServerProcess(port) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', ['src/index.js'], {
      cwd: SERVER_ROOT,
      env: { ...process.env, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let logs = '';
    const onData = (chunk) => {
      const text = chunk.toString();
      logs += text;
      if (text.includes(`http://localhost:${port}`)) {
        resolve({ child, getLogs: () => logs });
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('exit', (code) => {
      if (!logs.includes(`http://localhost:${port}`)) {
        reject(new Error(`Server on ${port} exited (${code}): ${logs}`));
      }
    });
  });
}

test(
  'cross-instance Redis adapter delivers flag:new from 4001 to 4000, buffers Mongo writes 3s, and populates Redis keys',
  { timeout: 30000 },
  async () => {
    assert.ok(env.redisUrl, 'REDIS_URL must be configured for test:redis');
    const redisCheck = new Redis(env.redisUrl, { maxRetriesPerRequest: 1 });
    redisCheck.on('error', () => {});
    try {
      assert.equal(await redisCheck.ping(), 'PONG');
    } catch (err) {
      redisCheck.disconnect();
      throw err;
    }

    await connectDB();

    const proctor = await User.findOne({ email: 'proctor@demo.com' }).lean();
    const candidate = await User.findOne({ email: 'candidate1@demo.com' }).lean();
    const exam = await Exam.findOne({ title: 'DBMS Mid-Term (Demo)' }).lean();
    assert.ok(proctor && candidate && exam, 'Run npm run seed first');

    const now = new Date();
    const session = await Session.create({
      examId: exam._id,
      candidateId: candidate._id,
      status: 'OFFLINE',
      startedAt: now,
      lastHeartbeat: now,
    });
    const sessionId = session._id.toString();
    const examId = exam._id.toString();

    const procA = await startServerProcess(4000);
    const procB = await startServerProcess(4001);

    assert.ok(procA.getLogs().includes('[Socket.IO] Redis adapter connected'));
    assert.ok(procB.getLogs().includes('[Socket.IO] Redis adapter connected'));

    const proctorToken = jwt.sign(
      { sub: proctor._id.toString(), role: 'PROCTOR' },
      env.jwtAccessSecret,
      { expiresIn: '1h' }
    );
    const candToken = jwt.sign(
      { sub: candidate._id.toString(), role: 'CANDIDATE' },
      env.jwtAccessSecret,
      { expiresIn: '1h' }
    );
    const wsToken = jwt.sign(
      { sessionId, examId, candidateId: candidate._id.toString(), role: 'CANDIDATE' },
      env.jwtWsSecret,
      { expiresIn: '1h' }
    );

    const proctorSocket = createClient('http://127.0.0.1:4000', {
      auth: { token: proctorToken },
      transports: ['websocket'],
    });
    const candSocket = createClient('http://127.0.0.1:4001', {
      auth: { token: candToken },
      transports: ['websocket'],
    });

    try {
      await Promise.all([
        new Promise((res, rej) => {
          proctorSocket.on('connect', () => {
            proctorSocket.emit('proctor:join', { examId }, (ack) =>
              ack?.ok ? res() : rej(new Error(ack?.error))
            );
          });
          proctorSocket.on('connect_error', rej);
        }),
        new Promise((res, rej) => {
          candSocket.on('connect', () => {
            candSocket.emit('session:join', { sessionId, token: wsToken }, (ack) =>
              ack?.ok ? res() : rej(new Error(ack?.error))
            );
          });
          candSocket.on('connect_error', rej);
        }),
      ]);

      const receivedFlagPromise = new Promise((resolve) => {
        proctorSocket.on('flag:new', (evt) => {
          if (evt.sessionId === sessionId) resolve(evt);
        });
      });

      const batchResult = await new Promise((resolve) => {
        candSocket.emit(
          'signals:batch',
          {
            sessionId,
            signals: [
              { code: 'KNOWN_FINGERPRINT', severity: 'HIGH', t: Date.now(), meta: { tool: 'sider' } },
            ],
          },
          resolve
        );
      });

      assert.equal(batchResult.ok, true);
      const pushed = await receivedFlagPromise;
      assert.equal(pushed.code, 'KNOWN_FINGERPRINT');
      assert.equal(pushed.severity, 'HIGH');

      // Buffered write check: 0 in Mongo immediately, 1 after 3.4s flush
      const countImmediate = await Flag.countDocuments({ sessionId });
      assert.equal(countImmediate, 0, 'Flag should be buffered before 3s insertMany flush');

      await new Promise((r) => setTimeout(r, 3400));
      const countAfterFlush = await Flag.countDocuments({ sessionId });
      assert.equal(countAfterFlush, 1, 'Flag should be insertMany-flushed after 3s');

      const keys = await redisCheck.keys('*');
      assert.ok(keys.includes(`win:${sessionId}`), 'Redis signal window key missing');
      assert.ok(keys.includes(`exam:counters:${examId}`), 'Redis exam counter key missing');
    } finally {
      proctorSocket.disconnect();
      candSocket.disconnect();
      procA.child.kill();
      procB.child.kill();
      await Flag.deleteMany({ sessionId });
      await Session.deleteOne({ _id: sessionId });
      redisCheck.disconnect();
      await mongoose.disconnect();
    }
  }
);
