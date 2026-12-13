import express from 'express';
import { body } from 'express-validator';
import { authenticate } from '../middleware/auth.js';
import { loginLimiter, registerLimiter } from '../middleware/rateLimiter.js';
import { login, register, getProfile } from '../controllers/userController.js';

// Alias routes so the frontend can call POST /api/auth/* and GET /api/auth/me
// instead of the flatter /api/users/* endpoints. Both expose the same
// controller logic; the /auth namespace is the canonical public surface used
// by the SPA and the load-test suite.
const router = express.Router();

router.post('/login', loginLimiter, [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required')
], login);

// Open registration disabled (S5). Accounts are created by admins via /api/users.
// router.post('/register', registerLimiter, [
//   body('username').trim().notEmpty().withMessage('Username is required'),
//   body('email').isEmail().withMessage('Valid email is required'),
//   body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
// ], register);

router.get('/me', authenticate, getProfile);

export default router;
