import express from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { globalSearch } from '../controllers/searchController.js';

const router = express.Router();

// Search reads product/barcode data across this store's catalog, so it is
// gated behind products:read (every operational role holds it).
router.get('/', authenticate, requirePermission('products:read'), globalSearch);

export default router;