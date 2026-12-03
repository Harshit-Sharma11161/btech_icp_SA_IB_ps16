import { Router } from 'express';
import { z } from 'zod';
import {
  endSession,
  ingestSignalsHttp,
  listSessionFlags,
} from '../controllers/sessionController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { signalItemSchema } from '../scoring/pipeline.js';

const httpSignalBodySchema = z.object({
  signals: z.array(signalItemSchema).min(1).max(50),
});

const router = Router();

router.use(requireAuth);

router.post('/:id/end', requireRole('CANDIDATE'), endSession);
router.get('/:id/flags', requireRole('ADMIN', 'PROCTOR'), listSessionFlags);
router.post(
  '/:id/signals',
  requireRole('CANDIDATE'),
  validateBody(httpSignalBodySchema),
  ingestSignalsHttp
);

export default router;
