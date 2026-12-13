import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as purchaseController from '../controllers/purchaseController.js';

const router = express.Router();

const validatePurchaseInput = [
  body('supplierId').notEmpty().withMessage('Supplier ID is required'),
  body('items').isArray({ min: 1 }).withMessage('At least one item is required')
];

const validatePurchaseItems = [
  body('items.*.productId').notEmpty().withMessage('Product ID is required'),
  body('items.*.quantity').isFloat({ min: 0.001 }).withMessage('Quantity must be greater than 0'),
  body('items.*.unitPrice').isFloat({ min: 0 }).withMessage('Unit price must be valid')
];

// All routes require authentication
router.get('/total-by-range', authenticate, requirePermission('purchases:read'), purchaseController.getPurchaseTotalByDateRange);
router.get('/', authenticate, requirePermission('purchases:read'), purchaseController.getAllPurchases);
router.get('/number/:purchaseNumber', authenticate, requirePermission('purchases:read'), purchaseController.getPurchaseByNumber);
router.get('/:id', authenticate, requirePermission('purchases:read'), purchaseController.getPurchase);

// Protected routes (create/update with purchases:create / purchases:update)
router.post('/', 
  authenticate, 
  requirePermission('purchases:create'),
  validatePurchaseInput,
  validatePurchaseItems,
  purchaseController.createPurchase
);

router.put('/:id',
  authenticate,
  requirePermission('purchases:update'),
  purchaseController.updatePurchase
);

router.delete('/:id',
  authenticate,
  requirePermission('purchases:delete'),
  purchaseController.deletePurchase
);

export default router;
