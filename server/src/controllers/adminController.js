import { z } from 'zod';
import { Fingerprint } from '../models/Fingerprint.js';
import { Threshold } from '../models/Threshold.js';
import { clearThresholdCache } from '../scoring/thresholds.js';
import { AppError, asyncHandler, sendSuccess } from '../middlewares/response.js';

const fingerprintPayloadSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2).max(100).optional(),
  tool: z.string().min(1).max(60).optional(),
  matcher: z.string().min(1).max(300).optional(),
  weight: z.number().int().min(1).max(20).optional(),
  severity: z.enum(['LOW', 'MED', 'HIGH']).optional(),
  isActive: z.boolean().optional(),
  allowed: z.boolean().optional(),
});

const thresholdItemSchema = z.object({
  sensitivity: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  windowMs: z.number().int().min(5000).max(120000).default(30000),
  flagScore: z.number().int().min(1).max(50),
});

export const patchFingerprintsSchema = z.object({
  fingerprint: fingerprintPayloadSchema.optional(),
  thresholds: z.array(thresholdItemSchema).optional(),
  // Allow flat fields as shorthand for adding/updating one fingerprint
  id: z.string().optional(),
  name: z.string().min(2).max(100).optional(),
  tool: z.string().min(1).max(60).optional(),
  matcher: z.string().min(1).max(300).optional(),
  weight: z.number().int().min(1).max(20).optional(),
  severity: z.enum(['LOW', 'MED', 'HIGH']).optional(),
  isActive: z.boolean().optional(),
  allowed: z.boolean().optional(),
});

export const getAdminFingerprints = asyncHandler(async (_req, res) => {
  const [items, thresholds] = await Promise.all([
    Fingerprint.find().sort({ createdAt: -1 }).lean(),
    Threshold.find().sort({ flagScore: -1 }).lean(),
  ]);
  return sendSuccess(res, { items, thresholds });
});

export const getActiveFingerprints = asyncHandler(async (_req, res) => {
  const items = await Fingerprint.find({ isActive: true })
    .select('name tool matcher weight severity allowed')
    .lean();
  return sendSuccess(res, { items });
});

export const patchAdminFingerprints = asyncHandler(async (req, res) => {
  const { fingerprint, thresholds, ...flat } = req.body;
  const fpInput = fingerprint || (Object.keys(flat).length > 0 ? flat : null);

  let updatedFingerprint = null;
  if (fpInput) {
    const { id, ...fields } = fpInput;
    if (id) {
      updatedFingerprint = await Fingerprint.findByIdAndUpdate(id, fields, {
        new: true,
        runValidators: true,
      }).lean();
      if (!updatedFingerprint) {
        throw new AppError(404, 'NOT_FOUND', 'Fingerprint not found');
      }
    } else {
      if (!fields.name || !fields.tool || !fields.matcher) {
        throw new AppError(400, 'VALIDATION_ERROR', 'name, tool, and matcher are required');
      }
      updatedFingerprint = await Fingerprint.create(fields);
    }
  }

  if (Array.isArray(thresholds)) {
    for (const t of thresholds) {
      await Threshold.findOneAndUpdate(
        { sensitivity: t.sensitivity },
        { windowMs: t.windowMs, flagScore: t.flagScore },
        { upsert: true, new: true }
      );
    }
    clearThresholdCache();
  }

  const [items, allThresholds] = await Promise.all([
    Fingerprint.find().sort({ createdAt: -1 }).lean(),
    Threshold.find().sort({ flagScore: -1 }).lean(),
  ]);

  return sendSuccess(
    res,
    { updated: updatedFingerprint, items, thresholds: allThresholds },
    200,
    'Detection configuration updated'
  );
});
