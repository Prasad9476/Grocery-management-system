import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as supplierController from '../controllers/supplierController.js';

const router = express.Router();

const validateSupplierInput = [
  body('name').trim().notEmpty().withMessage('Supplier name is required'),
  body('email').optional().isEmail().withMessage('Valid email is required'),
  body('phone').optional().trim()
];

// All routes require authentication
router.get('/', authenticate, requirePermission('suppliers:read'), supplierController.getAllSuppliers);
router.get('/:id', authenticate, requirePermission('suppliers:read'), supplierController.getSupplier);
router.post('/', authenticate, requirePermission('suppliers:create'), validateSupplierInput, supplierController.createSupplier);
router.put('/:id', authenticate, requirePermission('suppliers:update'), validateSupplierInput, supplierController.updateSupplier);
router.delete('/:id', authenticate, requirePermission('suppliers:delete'), supplierController.deleteSupplier);

export default router;
