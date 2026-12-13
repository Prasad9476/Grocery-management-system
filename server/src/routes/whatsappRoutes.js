import express from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import {
  whatsappStatus,
  sendMessage,
  sendInvoice,
  sendLowStockAlert,
  webhookVerify,
  webhookEvent
} from '../controllers/whatsappController.js';

const router = express.Router();

// Status — any authenticated user can check whether WhatsApp is configured.
router.get('/status', authenticate, whatsappStatus);

// Send — admin only.
router.post('/send', authenticate, requirePermission('whatsapp:send'), sendMessage);

// Send an invoice for a sale — admin only.
router.post('/invoice/:saleId', authenticate, requirePermission('whatsapp:send'), sendInvoice);

// Low-stock alert — admin only.
router.post('/low-stock-alert', authenticate, requirePermission('whatsapp:send'), sendLowStockAlert);

// WhatsApp Cloud API webhook (verification + inbound events).
router.get('/webhook', webhookVerify);
router.post('/webhook', webhookEvent);

export default router;
