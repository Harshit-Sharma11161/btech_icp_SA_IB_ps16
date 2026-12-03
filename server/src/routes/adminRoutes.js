import { Router } from 'express';
import {
  getActiveFingerprints,
  getAdminFingerprints,
  patchAdminFingerprints,
  patchFingerprintsSchema,
} from '../controllers/adminController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';

const router = Router();

router.get('/fingerprints/active', requireAuth, getActiveFingerprints);
router.get('/admin/fingerprints', requireAuth, requireRole('ADMIN'), getAdminFingerprints);
router.patch(
  '/admin/fingerprints',
  requireAuth,
  requireRole('ADMIN'),
  validateBody(patchFingerprintsSchema),
  patchAdminFingerprints
);

export default router;
