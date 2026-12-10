import { Router } from 'express';
import { upload, uploadSingleFile } from '../controllers/upload.controller.js';
import { protectRoute } from '../middleware/protectRoute.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.post('/', protectRoute, uploadSingleFile, asyncHandler(upload));

export default router;
