import express from 'express';
import { body } from 'express-validator';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as reconciliationController from '../controllers/reconciliationController.js';

const router = express.Router();

// Read routes (reconciliations:read)
router.get('/', authenticate, requirePermission('reconciliations:read'), reconciliationController.getAllReconciliations);

// Write routes — POST a new reconciliation snapshot (reconciliations:create)
router.post('/',
  authenticate,
  requirePermission('reconciliations:create'),
  [
    body('shiftDate').notEmpty().withMessage('shiftDate is required'),
    body('expectedCash').optional().isFloat({ min: 0 }).withMessage('expectedCash must be a non-negative number'),
    body('expectedCard').optional().isFloat({ min: 0 }).withMessage('expectedCard must be a non-negative number'),
    body('expectedUpi').optional().isFloat({ min: 0 }).withMessage('expectedUpi must be a non-negative number'),
    body('countedCash').optional().isFloat({ min: 0 }).withMessage('countedCash must be a non-negative number'),
    body('countedCard').optional().isFloat({ min: 0 }).withMessage('countedCard must be a non-negative number'),
    body('countedUpi').optional().isFloat({ min: 0 }).withMessage('countedUpi must be a non-negative number'),
  ],
  reconciliationController.createReconciliation
);

export default router;
