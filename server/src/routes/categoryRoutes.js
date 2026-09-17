import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as categoryController from '../controllers/categoryController.js';

const router = express.Router();

const validateCategoryInput = [
  body('name').trim().notEmpty().withMessage('Category name is required')
];

// All routes require authentication
router.get('/', authenticate, requirePermission('categories:read'), categoryController.getAllCategories);
router.get('/:id', authenticate, requirePermission('categories:read'), categoryController.getCategory);
router.post('/', authenticate, requirePermission('categories:create'), validateCategoryInput, categoryController.createCategory);
router.put('/:id', authenticate, requirePermission('categories:update'), validateCategoryInput, categoryController.updateCategory);
router.delete('/:id', authenticate, requirePermission('categories:delete'), categoryController.deleteCategory);

export default router;
