import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import userRoutes from './routes/userRoutes.js';
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import supplierRoutes from './routes/supplierRoutes.js';
import purchaseRoutes from './routes/purchaseRoutes.js';
import saleRoutes from './routes/saleRoutes.js';
import refundRoutes from './routes/refundRoutes.js';
import stockAdjustmentRoutes from './routes/stockAdjustmentRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import reconciliationRoutes from './routes/reconciliationRoutes.js';
import storeRoutes from './routes/storeRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import roleRoutes from './routes/roleRoutes.js';
import transferRoutes from './routes/transferRoutes.js';
import whatsappRoutes from './routes/whatsappRoutes.js';
import aiRoutes from './routes/aiRoutes.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Trust the first proxy (Render/LB) so rate limiting and logging see the
// real client IP instead of the shared proxy IP.
app.set('trust proxy', 1);

// Middleware
// Request body size caps prevent oversized-payload abuse (DoS).
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// General rate limit on all mutating API routes (auth endpoints have their own
// stricter limiters defined in the user routes).
app.use('/api', (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  return apiLimiter(req, res, next);
});

// CORS — restrict to configured frontend origins.
// - When CLIENT_URL is set, only those origins are allowed.
// - In production with no CLIENT_URL, fail closed: no cross-origin access
//   (origin: false) unless explicitly configured.
// - In development without CLIENT_URL, allow local dev origins.
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

let corsOrigin;
if (allowedOrigins.length > 0) {
  corsOrigin = allowedOrigins;
} else if (process.env.NODE_ENV === 'production') {
  corsOrigin = false;
} else {
  corsOrigin = true;
}

// credentials: false (default) is correct here — this API uses Bearer tokens,
// not cookies, so Access-Control-Allow-Credentials is not needed and should
// not be advertised as supported.
app.use(cors({ origin: corsOrigin }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Server is running' });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/transfers', transferRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/refunds', refundRoutes);
app.use('/api/stock-adjustments', stockAdjustmentRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/reconciliations', reconciliationRoutes);

const SUPPORTS_CLIENT_STATIC =
  process.env.NODE_ENV === 'production' || process.env.SERVE_CLIENT_STATIC === 'true';

const clientDistDir =
  process.env.CLIENT_DIST_DIR || path.resolve(__dirname, '../../client/dist');

// Serve the built React app from Express so the frontend and API share one
// origin in production (per client/src/services/api.js). Skipped automatically
// when the build output is absent (e.g. dev-only checkouts).
if (SUPPORTS_CLIENT_STATIC && fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir, { index: false }));
  app.get(/^\/(?!api\/|ws|.*\.).*/, (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
