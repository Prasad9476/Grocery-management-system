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
    body('quantity').isFloat({ min: 0.001 }).withMessage('Quantity must be greater than 0'),
    body('notes').optional().trim()
  ],
  idempotency({ table: 'transfers', buildReplay: serializeTransfer }),
  transferController.createTransfer
);

export default router;