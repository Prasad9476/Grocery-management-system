import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { idempotency } from '../middleware/idempotency.js';
import * as refundController from '../controllers/refundController.js';
import { serializeRefund } from '../controllers/refundController.js';

const router = express.Router();

const validateRefundItems = [
  body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
  body('items.*.saleItemId').notEmpty().withMessage('saleItemId is required'),
  body('items.*.quantity').isFloat({ min: 0.001 }).withMessage('Quantity must be greater than 0')
];

// Read routes (all authenticated users)
router.get('/total-by-range', authenticate, requirePermission('refunds:read'), refundController.getRefundTotalByDateRange);
router.get('/sale/:saleId', authenticate, requirePermission('refunds:read'), refundController.getRefundsBySale);
router.get('/sale/:saleId/refundable', authenticate, requirePermission('refunds:read'), refundController.getSaleRefundableItems);
router.get('/', authenticate, requirePermission('refunds:read'), refundController.getAllRefunds);
router.get('/:id', authenticate, requirePermission('refunds:read'), refundController.getRefund);

// Write routes (staff/admin)
router.post('/',
  authenticate,
  requirePermission('refunds:create'),
  [
    body('saleId').notEmpty().withMessage('saleId is required'),
    ...validateRefundItems
  ],
  idempotency({ table: 'refunds', buildReplay: serializeRefund }),
  refundController.createRefund
);

export default router;
