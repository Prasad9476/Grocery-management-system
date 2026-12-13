import { AppError } from '../middleware/errorHandler.js';

// WhatsApp Cloud API (Meta) integration. Used for invoice delivery and
// low-stock alerts to the store owner's phone. All config is env-driven so no
// credentials are ever committed.

const GRAPH_VERSION = 'v22.0';

const requiredEnv = [
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
];

export const WhatsApp = {
  isConfigured: () =>
    requiredEnv.every(k => Boolean(process.env[k])) &&

    process.env.WHATSAPP_ENABLED !== 'false',

  baseUrl: () => `https://graph.facebook.com/${GRAPH_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,

  // Normalize a phone number to WhatsApp's international format (digits only,
  // country code included, no leading +). Assumes Indian numbers when no
  // country code is present.
  normalizeNumber: (number) => {
    let n = String(number).replace(/[^0-9+]/g, '');
    if (n.startsWith('+')) n = n.slice(1);
    if (!n.startsWith('91') && n.length === 10) n = '91' + n;
    return n;
  },

  sendText: async (to, message) => {
    if (!WhatsApp.isConfigured()) {
      throw new AppError('WhatsApp is not configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID.', 503);
    }
    const res = await fetch(WhatsApp.baseUrl(), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: WhatsApp.normalizeNumber(to),
        type: 'text',
        text: { body: message.slice(0, 4096) }
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new AppError(
        `WhatsApp send failed: ${data.error?.message || res.statusText}`,
        502
      );
    }
    return data;
  },

  sendInvoice: async (to, sale) => {
    const items = (sale.items || []).map(i => `• ${i.product_name || i.name} ×${i.quantity} — ${formatCurrency(i.total_price)}`).join('\n');
    const message = [
      `🧾 *Invoice ${sale.invoice_number}*`,
      `Store: ${sale.store_name || '—'}`,
      `Date: ${sale.sale_date ? sale.sale_date.slice(0, 10) : '—'}`,
      `Total: ${formatCurrency(sale.total_amount)}`,
      `Payment: ${sale.payment_method}`,
      '',
      items,
      '',
      'Thank you for shopping with us!'
    ].join('\n');
    return WhatsApp.sendText(to, message);
  },

  sendLowStockAlert: async (to, products) => {
    const list = products.map(p => `• ${p.name} — stock ${p.quantity_in_stock} (threshold ${p.low_stock_threshold})`).join('\n');
    const message = [
      `⚠️ *Low Stock Alert*`,
      `Store: ${products[0]?.store_name || '—'}`,
      '',
      list,
      '',
      'Restock soon to avoid missed sales.'
    ].join('\n');
    return WhatsApp.sendText(to, message);
  }
};

const formatCurrency = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(n) || 0);
