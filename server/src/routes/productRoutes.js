import express from 'express';
import { body, param } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as productController from '../controllers/productController.js';

const router = express.Router();

// Validation middleware
const validateProductInput = [
  body('name').trim().notEmpty().withMessage('Product name is required'),
  body('categoryId').notEmpty().withMessage('Category ID is required'),
  body('supplierId').notEmpty().withMessage('Supplier ID is required'),
  body('price').isFloat({ min: 0 }).withMessage('Valid price is required'),
  body('costPrice').isFloat({ min: 0 }).withMessage('Valid cost price is required'),
  body('unit').trim().notEmpty().withMessage('Unit is required')
];

// Read routes (authenticated with products:read)
router.get('/', authenticate, requirePermission('products:read'), productController.getAllProducts);
router.get('/low-stock', authenticate, requirePermission('products:read'), productController.getLowStockProducts);
router.get('/expiry-alerts', authenticate, requirePermission('products:read'), productController.getExpiryAlerts);
router.get('/barcode/:barcode', authenticate, requirePermission('products:read'), productController.getProductByBarcode);
router.get('/:id', authenticate, requirePermission('products:read'), productController.getProduct);

// Write routes (create/update/adjust-stock / delete)
router.post('/', authenticate, requirePermission('products:create'), validateProductInput, productController.createProduct);
router.put('/:id', authenticate, requirePermission('products:update'), validateProductInput, productController.updateProduct);
router.delete('/:id', authenticate, requirePermission('products:delete'), productController.deleteProduct);
router.patch('/:id/stock', authenticate, requirePermission('products:adjust-stock'), productController.updateStock);

export default router;
