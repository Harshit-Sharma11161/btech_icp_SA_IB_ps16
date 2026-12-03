import { Router } from 'express';
import { updateFlag, updateFlagSchema } from '../controllers/flagController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';

const router = Router();

router.patch('/:id', requireAuth, requireRole('ADMIN', 'PROCTOR'), validateBody(updateFlagSchema), updateFlag);

export default router;
