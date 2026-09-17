import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as storeController from '../controllers/storeController.js';

const router = express.Router();

const validateStoreInput = [
  body('name').optional().trim().notEmpty().withMessage('Store name is required')
];

// All authenticated users holding stores:read can view stores (needed for scoping)
router.get('/active', authenticate, requirePermission('stores:read'), storeController.getActiveStores);
router.get('/', authenticate, requirePermission('stores:read'), storeController.getAllStores);
router.get('/:id', authenticate, requirePermission('stores:read'), storeController.getStore);

// Store writes require the matching permission
router.post('/', authenticate, requirePermission('stores:create'), [
  body('name').trim().notEmpty().withMessage('Store name is required')
], storeController.createStore);

router.put('/:id', authenticate, requirePermission('stores:update'), validateStoreInput, storeController.updateStore);
router.delete('/:id', authenticate, requirePermission('stores:delete'), storeController.deleteStore);

export default router;