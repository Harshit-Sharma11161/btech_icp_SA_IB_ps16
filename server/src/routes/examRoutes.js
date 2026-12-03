import { Router } from 'express';
import {
  createExam,
  createExamSchema,
  getExam,
  getExamReport,
  listExamFlags,
  listExams,
  listExamSessions,
  updateExam,
  updateExamSchema,
} from '../controllers/examController.js';
import { startOrResumeSession, startSessionSchema } from '../controllers/sessionController.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';

const router = Router();

router.use(requireAuth);

router.get('/', listExams);
router.post('/', requireRole('ADMIN'), validateBody(createExamSchema), createExam);
router.patch('/:id', requireRole('ADMIN'), validateBody(updateExamSchema), updateExam);
router.get('/:id', requireRole('ADMIN', 'PROCTOR', 'CANDIDATE'), getExam);
router.get('/:id/sessions', requireRole('ADMIN', 'PROCTOR'), listExamSessions);
router.get('/:id/flags', requireRole('ADMIN', 'PROCTOR'), listExamFlags);
router.get('/:id/report', requireRole('ADMIN', 'PROCTOR'), getExamReport);
router.post(
  '/:id/sessions',
  requireRole('CANDIDATE'),
  validateBody(startSessionSchema),
  startOrResumeSession
);

export default router;
