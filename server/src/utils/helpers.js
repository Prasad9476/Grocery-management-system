import { randomUUID } from 'crypto';

export const generateId = () => {
  return randomUUID();
};

const generateDocumentNumber = (prefix) => {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const ms = now.getMilliseconds().toString().padStart(3, '0');
  const rnd = randomUUID().slice(0, 4).toUpperCase();
  return `${prefix}-${dateStr}-${timeStr}-${ms}-${rnd}`;
};

export const generateInvoiceNumber = () => {
  return generateDocumentNumber('INV');
};

export const generatePurchaseNumber = () => {
  return generateDocumentNumber('PUR');
};

export const isValidUUID = (id) => {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
};

// Detects auto-generated placeholder names such as "prod20260904160345",
// "cat20260904160345", "sup20260904160345" where a missing display name fell
// back to a timestamp-suffixed ID. Used to block these from polluting list views.
export const isPlaceholderName = (name) => {
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  return /^(prod|cat|sup|purchase|sale|refund)\d{8,}/i.test(trimmed);
};
