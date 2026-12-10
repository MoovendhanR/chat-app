import { Router } from 'express';
import * as ai from '../controllers/ai.controller.js';
import { protectRoute } from '../middleware/protectRoute.js';
import { validate } from '../middleware/validate.js';
import { aiConversationSchema } from '../schemas/ai.schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(protectRoute);
router.get('/status', ai.status);
router.post('/smart-replies', ai.requireAi, validate({ body: aiConversationSchema }), asyncHandler(ai.smartReplies));
router.post('/summary', ai.requireAi, validate({ body: aiConversationSchema }), asyncHandler(ai.summary));

export default router;
