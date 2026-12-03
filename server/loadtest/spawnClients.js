import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { io as createClient } from 'socket.io-client';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { Exam } from '../src/models/Exam.js';
import { Session } from '../src/models/Session.js';
import { Flag } from '../src/models/Flag.js';

const CLIENT_COUNT = Math.max(1, Number(process.argv[2]) || 500);
const DURATION_MS = Math.max(8000, Number(process.argv[3]) || 20000);
const URLS = (process.env.LOADTEST_URLS || process.env.LOADTEST_URL || `http://127.0.0.1:${env.port}`)
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean);
const RAMP_MS = Math.min(10000, Math.floor(DURATION_MS * 0.45));

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function prepareLoadtestFixtures(count) {
  await connectDB();

  let proctor = await User.findOne({ email: 'proctor@demo.com' });
  if (!proctor) {
    proctor = await User.create({
      name: 'Loadtest Proctor',
      email: 'proctor@demo.com',
      passwordHash: await bcrypt.hash('Proctor@123', 10),
      role: 'PROCTOR',
    });
  }

  const candidateHash = await bcrypt.hash('Loadtest@123', 6);
  const existing = await User.find({ email: /^loadtest-cand-\d+@demo\.com$/ })
    .limit(count)
    .lean();

  const missing = count - existing.length;
  if (missing > 0) {
    const startIdx = existing.length + 1;
    const docs = [];
    for (let i = 0; i < missing; i += 1) {
      const idx = startIdx + i;
      docs.push({
        name: `Load Candidate ${idx}`,
        email: `loadtest-cand-${idx}@demo.com`,
        passwordHash: candidateHash,
        role: 'CANDIDATE',
        isActive: true,
      });
    }
    await User.insertMany(docs, { ordered: false }).catch(() => {});
  }

  const candidates = await User.find({ email: /^loadtest-cand-\d+@demo\.com$/ })
    .limit(count)
    .select('_id name')
    .lean();

  const now = new Date();
  const exam = await Exam.findOneAndUpdate(
    { title: 'Loadtest Benchmark Exam' },
    {
      title: 'Loadtest Benchmark Exam',
      startAt: new Date(now.getTime() - 60000),
      endAt: new Date(now.getTime() + 3600000),
      sensitivity: 'MEDIUM',
      candidateIds: candidates.map((c) => c._id),
      proctorIds: [proctor._id],
      createdBy: proctor._id,
    },
    { upsert: true, new: true }
  );

  await Session.deleteMany({ examId: exam._id });
  await Flag.deleteMany({ examId: exam._id });

  const sessionDocs = candidates.map((c) => ({
    examId: exam._id,
    candidateId: c._id,
    status: 'OFFLINE',
    startedAt: now,
    lastHeartbeat: now,
  }));
  const sessions = await Session.insertMany(sessionDocs);

  return {
    examId: exam._id.toString(),
    proctorId: proctor._id.toString(),
    clients: sessions.map((s) => {
      const cid = s.candidateId.toString();
      const sid = s._id.toString();
      return {
        sessionId: sid,
        accessToken: jwt.sign({ sub: cid, role: 'CANDIDATE' }, env.jwtAccessSecret, {
          expiresIn: '2h',
        }),
        wsToken: jwt.sign(
          { sessionId: sid, examId: exam._id.toString(), candidateId: cid, role: 'CANDIDATE' },
          env.jwtWsSecret,
          { expiresIn: '2h' }
        ),
      };
    }),
  };
}

async function main() {
  console.log(`Preparing ${CLIENT_COUNT} load-test sessions across [${URLS.join(', ')}]...`);
  const fixtures = await prepareLoadtestFixtures(CLIENT_COUNT);

  const proctorToken = jwt.sign(
    { sub: fixtures.proctorId, role: 'PROCTOR' },
    env.jwtAccessSecret,
    { expiresIn: '2h' }
  );

  const latencies = [];
  let flagsReceived = 0;
  let connectedCount = 0;
  let eventsSent = 0;
  let errors = 0;

  const proctorSocket = createClient(URLS[0], {
    auth: { token: proctorToken },
    transports: ['websocket'],
  });

  await new Promise((resolve, reject) => {
    proctorSocket.on('connect', () => {
      proctorSocket.emit('proctor:join', { examId: fixtures.examId }, (ack) => {
        if (ack?.ok) resolve();
        else reject(new Error(ack?.error || 'proctor:join failed'));
      });
    });
    proctorSocket.on('connect_error', reject);
  });

  proctorSocket.on('flag:new', (evt) => {
    flagsReceived += 1;
    const sentAt = evt?.evidence?.signals?.[evt.evidence.signals.length - 1]?.t;
    if (sentAt) {
      const diff = Date.now() - sentAt;
      if (diff >= 0 && diff < 30000) latencies.push(diff);
    }
  });

  const activeSockets = [];
  const intervals = [];
  const startTime = Date.now();
  const delayStep = RAMP_MS / fixtures.clients.length;

  console.log(`Ramping up ${fixtures.clients.length} candidate sockets over ${RAMP_MS}ms...`);

  fixtures.clients.forEach((c, idx) => {
    const targetUrl = URLS[idx % URLS.length];
    setTimeout(() => {
      const sock = createClient(targetUrl, {
        auth: { token: c.accessToken },
        transports: ['websocket'],
        reconnection: false,
      });
      activeSockets.push(sock);

      sock.on('connect', () => {
        connectedCount += 1;
        sock.emit('session:join', { sessionId: c.sessionId, token: c.wsToken }, (ack) => {
          if (!ack?.ok) errors += 1;
        });

        const batchTimer = setInterval(() => {
          if (!sock.connected) return;
          const now = Date.now();
          const hasFingerprint = idx % 20 === 0;
          const signals = hasFingerprint
            ? [
                { code: 'FIXED_HIGH_Z_NODE', severity: 'MED', t: now, meta: { zIndex: 2147483647 } },
                { code: 'KNOWN_FINGERPRINT', severity: 'HIGH', t: now, meta: { tool: 'sider' } },
              ]
            : [{ code: 'WINDOW_BLUR', severity: 'LOW', t: now }];

          sock.emit('signals:batch', { sessionId: c.sessionId, signals });
          eventsSent += 1;
        }, 3000);
        intervals.push(batchTimer);
      });

      sock.on('connect_error', () => {
        errors += 1;
      });
    }, Math.floor(idx * delayStep));
  });

  await new Promise((r) => setTimeout(r, DURATION_MS));

  intervals.forEach((t) => clearInterval(t));
  activeSockets.forEach((s) => s.disconnect());
  proctorSocket.disconnect();

  const elapsedSec = (Date.now() - startTime) / 1000;
  latencies.sort((a, b) => a - b);
  const avgLatency =
    latencies.length > 0
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : 0;
  const p95Latency = Math.round(percentile(latencies, 95));

  console.log('\n=== Load Test Summary ===');
  console.log(`Targets:           ${URLS.join(', ')}`);
  console.log(`Target clients:    ${CLIENT_COUNT}`);
  console.log(`Connected clients: ${connectedCount}`);
  console.log(`Duration (sec):    ${elapsedSec.toFixed(1)}`);
  console.log(`Batches sent:      ${eventsSent} (${(eventsSent / elapsedSec).toFixed(1)} events/sec)`);
  console.log(`Flags received:    ${flagsReceived}`);
  console.log(`Avg flag latency:  ${avgLatency} ms`);
  console.log(`p95 flag latency:  ${p95Latency} ms`);
  console.log(`Errors:            ${errors}`);

  await Session.deleteMany({ examId: fixtures.examId });
  await Flag.deleteMany({ examId: fixtures.examId });
  await Exam.deleteOne({ _id: fixtures.examId });
  await mongoose.disconnect();
  process.exit(0);
}

main().catch(async (err) => {
  console.error('Load test failed:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
