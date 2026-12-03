import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { User } from './models/User.js';
import { Exam } from './models/Exam.js';
import { Fingerprint } from './models/Fingerprint.js';
import { Threshold } from './models/Threshold.js';

async function seed() {
  await connectDB();

  const adminHash = await bcrypt.hash('Admin@123', 10);
  const proctorHash = await bcrypt.hash('Proctor@123', 10);
  const candidateHash = await bcrypt.hash('Candidate@123', 10);

  const admin = await User.findOneAndUpdate(
    { email: 'admin@demo.com' },
    { name: 'Admin User', email: 'admin@demo.com', passwordHash: adminHash, role: 'ADMIN', isActive: true },
    { upsert: true, new: true }
  );

  const proctor = await User.findOneAndUpdate(
    { email: 'proctor@demo.com' },
    { name: 'Lead Proctor', email: 'proctor@demo.com', passwordHash: proctorHash, role: 'PROCTOR', isActive: true },
    { upsert: true, new: true }
  );

  const candidateUsers = [];
  for (let i = 1; i <= 5; i += 1) {
    const email = `candidate${i}@demo.com`;
    const user = await User.findOneAndUpdate(
      { email },
      { name: `Candidate ${i}`, email, passwordHash: candidateHash, role: 'CANDIDATE', isActive: true },
      { upsert: true, new: true }
    );
    candidateUsers.push(user);
  }

  const thresholds = [
    { sensitivity: 'LOW', windowMs: 30000, flagScore: 10 },
    { sensitivity: 'MEDIUM', windowMs: 30000, flagScore: 5 },
    { sensitivity: 'HIGH', windowMs: 30000, flagScore: 3 },
  ];
  for (const t of thresholds) {
    await Threshold.findOneAndUpdate({ sensitivity: t.sensitivity }, t, { upsert: true, new: true });
  }

  const fingerprints = [
    {
      name: 'Chrome Extension Iframe',
      tool: 'extension-iframe',
      matcher: 'iframe[src^="chrome-extension://"]',
      weight: 10,
      severity: 'HIGH',
      isActive: true,
      allowed: false,
    },
    {
      name: 'Sider AI Overlay',
      tool: 'sider',
      matcher: '[id*="sider"], [class*="sider-"]',
      weight: 10,
      severity: 'HIGH',
      isActive: true,
      allowed: false,
    },
    {
      name: 'Cluely Overlay',
      tool: 'cluely',
      matcher: '[id*="cluely" i], [class*="cluely" i]',
      weight: 10,
      severity: 'HIGH',
      isActive: true,
      allowed: false,
    },
    {
      name: 'Grammarly Desktop Integration',
      tool: 'grammarly',
      matcher: 'grammarly-desktop-integration, grammarly-extension, [data-grammarly-shadow-root]',
      weight: 2,
      severity: 'LOW',
      isActive: true,
      allowed: true,
    },
  ];
  for (const fp of fingerprints) {
    await Fingerprint.findOneAndUpdate({ name: fp.name }, fp, { upsert: true, new: true });
  }

  const now = new Date();
  const startAt = new Date(now.getTime() - 30 * 60 * 1000);
  const endAt = new Date(now.getTime() + 6 * 60 * 60 * 1000);

  const exam = await Exam.findOneAndUpdate(
    { title: 'DBMS Mid-Term (Demo)' },
    {
      title: 'DBMS Mid-Term (Demo)',
      startAt,
      endAt,
      sensitivity: 'MEDIUM',
      candidateIds: candidateUsers.map((u) => u._id),
      proctorIds: [proctor._id],
      createdBy: admin._id,
    },
    { upsert: true, new: true }
  );

  console.log('Seed completed:');
  console.log('  Admin:     admin@demo.com / Admin@123');
  console.log('  Proctor:   proctor@demo.com / Proctor@123');
  console.log('  Candidate: candidate1@demo.com .. candidate5@demo.com / Candidate@123');
  console.log(`  Exam:      ${exam.title} (${exam._id})`);

  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
