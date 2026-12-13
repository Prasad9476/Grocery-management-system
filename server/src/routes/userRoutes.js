import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { loginLimiter, registerLimiter } from '../middleware/rateLimiter.js';
import * as userController from '../controllers/userController.js';

const router = express.Router();

// Public registration disabled (S5).
// router.post('/register', registerLimiter, [
//   body('username').trim().notEmpty().withMessage('Username is required'),
//   body('email').isEmail().withMessage('Valid email is required'),
//   body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
// ], userController.register);

router.post('/login', loginLimiter, [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required')
], userController.login);

// Protected routes
router.get('/profile', authenticate, userController.getProfile);
router.get('/', authenticate, requirePermission('users:read'), userController.getAllUsers);
router.delete('/:id', authenticate, requirePermission('users:delete'), userController.deleteUser);

// Admin-only: create user with explicit role
router.post('/', authenticate, requirePermission('users:create'), [
  body('username').trim().notEmpty().withMessage('Username is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').isIn(['admin', 'staff']).withMessage('Role must be admin or staff'),
  body('storeId').optional().notEmpty().withMessage('Store ID is required')
], userController.createUser);

// RBAC: assign role / move user to another store (admin only)
router.put('/:id/role',
  authenticate,
  requirePermission('users:update'),
  [body('role').trim().notEmpty().withMessage('Role is required')],
  userController.changeUserRole
);

router.put('/:id/store',
  authenticate,
  requirePermission('users:update'),
  [body('storeId').notEmpty().withMessage('storeId is required')],
  userController.changeUserStore
);

export default router;
