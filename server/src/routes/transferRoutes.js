import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { idempotency } from '../middleware/idempotency.js';
import * as transferController from '../controllers/transferController.js';
import { serializeTransfer } from '../controllers/transferController.js';

const router = express.Router();

// All authenticated users may view transfers scoped to their store
router.get('/', authenticate, transferController.getAllTransfers);
router.get('/:id', authenticate, transferController.getTransfer);

// Creating a transfer requires the stores:transfer permission
router.post('/',
  authenticate,
  requirePermission('stores:transfer'),
  [
    body('productId').notEmpty().withMessage('productId is required'),
    body('fromStoreId').notEmpty().withMessage('fromStoreId is required'),
    body('toStoreId').notEmpty().withMessage('toStoreId is required'),
    body('quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
    body('notes').optional().trim()
  ],
  idempotency({ table: 'transfers', buildReplay: serializeTransfer }),
  transferController.createTransfer
);

export default router;