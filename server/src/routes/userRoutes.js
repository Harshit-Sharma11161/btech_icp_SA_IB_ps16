import { Router } from 'express';
import { listUsers } from '../controllers/authController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';

const router = Router();

router.get('/', requireAuth, requireRole('ADMIN'), listUsers);

export default router;
