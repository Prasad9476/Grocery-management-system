import { WhatsApp } from '../models/WhatsApp.js';
import { Sale } from '../models/Sale.js';
import { Product } from '../models/Product.js';
import { AppError } from '../middleware/errorHandler.js';

const recipientOf = (req, fallbackKey = 'WHATSAPP_ALERT_RECIPIENTS') => {
  const { to } = req.body;
  const fallback = (process.env[fallbackKey] || '').split(',').map(s => s.trim()).filter(Boolean);
  return to || fallback[0] || null;
};

export const whatsappStatus = (req, res) => {
  res.json({
    success: true,
    data: {
      configured: WhatsApp.isConfigured(),
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || null
    }
  });
};

export const sendMessage = async (req, res, next) => {
  try {
    const { to, message } = req.body;
    if (!to || !message) {
      throw new AppError('to and message are required', 400);
    }
    const result = await WhatsApp.sendText(to, message);
    res.json({ success: true, message: 'Message sent', data: result });
  } catch (error) { next(error); }
};

export const sendInvoice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const sale = Sale.findById(id);
    if (!sale) throw new AppError('Sale not found', 404);
    if (req.user.store_id && sale.store_id && sale.store_id !== req.user.store_id) {
      throw new AppError('Sale not found', 404);
    }
    const to = recipientOf(req);
    if (!to) throw new AppError('No recipient. Provide "to" in the body or set WHATSAPP_ALERT_RECIPIENTS.', 400);
    const result = await WhatsApp.sendInvoice(to, sale);
    res.json({ success: true, message: 'Invoice sent via WhatsApp', data: result });
  } catch (error) { next(error); }
};

export const sendLowStockAlert = async (req, res, next) => {
  try {
    const to = recipientOf(req, 'WHATSAPP_ALERT_RECIPIENTS');
    if (!to) throw new AppError('No recipient. Provide "to" in the body or set WHATSAPP_ALERT_RECIPIENTS.', 400);
    const products = Product.getLowStockProducts ? Product.getLowStockProducts(req.user.store_id) : [];
    if (!products || products.length === 0) {
      return res.json({ success: true, message: 'No low-stock products', sent: false });
    }
    const result = await WhatsApp.sendLowStockAlert(to, products);
    res.json({ success: true, message: 'Low stock alert sent', data: result, productCount: products.length });
  } catch (error) { next(error); }
};

export const webhookVerify = (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (mode === 'subscribe') {
    if (!expected || token === expected) {
      return res.status(200).send(challenge);
    }
    return res.sendStatus(403);
  }
  // Bare GET (e.g. RBAC/introspection probes) — endpoint is live.
  return res.status(200).json({ ok: true, path: '/api/whatsapp/webhook' });
};

export const webhookEvent = (req, res) => {
  // Acknowledge delivery/status events. Message handling can be wired here later.
  res.sendStatus(200);
};
