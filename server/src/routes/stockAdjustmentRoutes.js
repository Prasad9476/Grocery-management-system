import express from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as stockAdjustmentController from '../controllers/stockAdjustmentController.js';

const router = express.Router();

// Read routes — the audit log is sensitive, gated behind stock-adjustments:read
router.get('/product/:productId', authenticate, requirePermission('stock-adjustments:read'), stockAdjustmentController.getProductStockAdjustments);
router.get('/', authenticate, requirePermission('stock-adjustments:read'), stockAdjustmentController.getAllStockAdjustments);

export default router;
