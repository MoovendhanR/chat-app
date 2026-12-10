import { Router } from 'express';
import * as users from '../controllers/user.controller.js';
import { protectRoute } from '../middleware/protectRoute.js';
import { validate } from '../middleware/validate.js';
import { searchUsersSchema, updateMeSchema } from '../schemas/user.schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(protectRoute);
router.get('/', validate({ query: searchUsersSchema }), asyncHandler(users.searchUsers));
router.patch('/me', validate({ body: updateMeSchema }), asyncHandler(users.updateMe));

export default router;
