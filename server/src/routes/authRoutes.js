import { Router } from 'express';
import { login, loginSchema, me, register, registerSchema } from '../controllers/authController.js';
import { optionalAuth, requireAuth } from '../middlewares/auth.js';
import { authRateLimiter } from '../middlewares/rateLimit.js';
import { validateBody } from '../middlewares/validate.js';

const router = Router();

router.post('/register', authRateLimiter, optionalAuth, validateBody(registerSchema), register);
router.post('/login', authRateLimiter, validateBody(loginSchema), login);
router.get('/me', requireAuth, me);

export default router;
