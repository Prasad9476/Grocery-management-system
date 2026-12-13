import express from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { ask } from '../controllers/aiController.js';

const router = express.Router();

router.post('/query', authenticate, requirePermission('reports:read'), ask);

export default router;
