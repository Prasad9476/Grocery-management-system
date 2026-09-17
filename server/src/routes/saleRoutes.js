import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { idempotency } from '../middleware/idempotency.js';
import * as saleController from '../controllers/saleController.js';
import { serializeSale } from '../controllers/saleController.js';

const router = express.Router();

const validateSaleInput = [
  body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
  body('paymentMethod').isIn(['cash', 'card', 'upi']).withMessage('Valid payment method is required'),
  body('taxRate').optional().isFloat({ min: 0, max: 1 }),
  body('discountAmount').optional().isFloat({ min: 0 }),
  body('payments').optional().isArray().withMessage('payments must be an array'),
];

const validatePayments = [
  body('payments.*.method').isIn(['cash', 'card', 'upi']).withMessage('Valid split payment method is required'),
  body('payments.*.amount').isFloat({ min: 0.01 }).withMessage('Split payment amount must be positive'),
];

const validateSaleItems = [
  body('items.*.productId').notEmpty().withMessage('Product ID is required'),
  body('items.*.quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
  body('items.*.unitPrice').isFloat({ min: 0 }).withMessage('Unit price must be valid')
];

// Read routes (all authenticated users)
router.get('/total-by-range', authenticate, requirePermission('sales:read'), saleController.getSalesTotalByDateRange);
router.get('/top-selling', authenticate, requirePermission('sales:read'), saleController.getTopSellingProducts);
router.get('/reconciliation', authenticate, requirePermission('sales:read', 'reconciliations:read'), saleController.getReconciliation);
router.get('/', authenticate, requirePermission('sales:read'), saleController.getAllSales);
router.get('/invoice/:invoiceNumber', authenticate, requirePermission('sales:read'), saleController.getSaleByInvoiceNumber);
router.get('/:id', authenticate, requirePermission('sales:read'), saleController.getSale);

// Write routes (staff/admin)
router.post('/',
  authenticate,
  requirePermission('sales:create'),
  validateSaleInput,
  validatePayments,
  validateSaleItems,
  idempotency({ table: 'sales', buildReplay: serializeSale }),
  saleController.createSale
);

// Delete route (admin only)
router.delete('/:id',
  authenticate,
  requirePermission('sales:delete'),
  saleController.deleteSale
);

export default router;
