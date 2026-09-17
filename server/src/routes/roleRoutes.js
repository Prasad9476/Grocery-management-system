import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as roleController from '../controllers/roleController.js';

const router = express.Router();

// Read routes — everyone with roles:read / roles:update can list
router.get('/permissions', authenticate, requirePermission('roles:read'), roleController.getAllPermissions);
router.get('/',
  authenticate,
  requirePermission('roles:read', 'roles:update'),
  roleController.getAllRoles
);
router.get('/:id',
  authenticate,
  requirePermission('roles:read', 'roles:update'),
  roleController.getRole
);

// Write routes — roles:update
router.post('/',
  authenticate,
  requirePermission('roles:update'),
  [
    body('name').trim().notEmpty().withMessage('Role name is required'),
    body('permissions').optional().isArray().withMessage('permissions must be an array')
  ],
  roleController.createRole
);

router.put('/:id',
  authenticate,
  requirePermission('roles:update'),
  [
    body('name').optional().trim().notEmpty().withMessage('Role name is required'),
    body('permissions').optional().isArray().withMessage('permissions must be an array')
  ],
  roleController.updateRole
);

router.delete('/:id',
  authenticate,
  requirePermission('roles:update'),
  roleController.deleteRole
);

export default router;