import { Router } from 'express';
import * as auth from '../controllers/auth.controller.js';
import { protectRoute } from '../middleware/protectRoute.js';
import { authLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, signupSchema } from '../schemas/auth.schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.post('/signup', authLimiter, validate({ body: signupSchema }), asyncHandler(auth.signup));
router.post('/login', authLimiter, validate({ body: loginSchema }), asyncHandler(auth.login));
// Logout only clears the cookie, so it also works with an expired session.
router.post('/logout', auth.logout);
router.get('/me', protectRoute, auth.me);

export default router;
