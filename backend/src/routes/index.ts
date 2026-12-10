import { Router } from 'express';
import { apiLimiter } from '../middleware/rateLimiters.js';
import aiRoutes from './ai.routes.js';
import authRoutes from './auth.routes.js';
import conversationRoutes from './conversation.routes.js';
import healthRoutes from './health.routes.js';
import uploadRoutes from './upload.routes.js';
import userRoutes from './user.routes.js';

/** Everything mounted under /api. */
const router = Router();

router.use('/health', healthRoutes); // before the limiter so uptime checks never get 429
router.use(apiLimiter);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/conversations', conversationRoutes);
router.use('/uploads', uploadRoutes);
router.use('/ai', aiRoutes);

export default router;
