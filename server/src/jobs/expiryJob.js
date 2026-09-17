import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';
import { broadcastAlert } from '../utils/realtime.js';

// Background job: periodically scans products for expired / soon-to-expire
// stock and records the findings in expiry_check_logs, then broadcasts an
// `expiry-alert` over the realtime hub so connected dashboards can react.

const EXPIRING_THRESHOLD_DAYS = parseInt(process.env.EXPIRING_THRESHOLD_DAYS || 30, 10);

// Collects expired and expiring (within threshold) products for a store.
// Returns { expired: [], expiring: [] } with full product rows.
export const scanExpiringProducts = (storeId = null) => {
  const storeClause = storeId
    ? 'AND (p.store_id = ? OR p.store_id IS NULL)'
    : '';

  const select = `
    SELECT p.id, p.name, p.barcode, p.expiry_date, p.quantity_in_stock,
           p.price, c.name as category_name, st.name as store_name
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN stores st ON p.store_id = st.id
  `;

  const expired = db.prepare(`
    ${select}
    WHERE p.expiry_date IS NOT NULL
      AND p.expiry_date < CURRENT_DATE
      ${storeClause}
    ORDER BY p.expiry_date ASC
  `).all(...(storeId ? [storeId] : []));

  const expiring = db.prepare(`
    ${select}
    WHERE p.expiry_date IS NOT NULL
      AND p.expiry_date >= CURRENT_DATE
      AND p.expiry_date <= DATE('now', '+' || ? || ' days')
      ${storeClause}
    ORDER BY p.expiry_date ASC
  `).all(...(storeId ? [storeId, EXPIRING_THRESHOLD_DAYS] : [EXPIRING_THRESHOLD_DAYS]));

  return { expired, expiring };
};

// Runs one expiry check, records a log row, and broadcasts an alert.
export const runExpiryCheck = async (storeId = null) => {
  const { expired, expiring } = scanExpiringProducts(storeId);

  const logId = generateId();
  db.prepare(`
    INSERT INTO expiry_check_logs
      (id, store_id, expired_count, expiring_count, expired_items, expiring_items)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    logId,
    storeId || null,
    expired.length,
    expiring.length,
    JSON.stringify(expired.map(p => ({ id: p.id, name: p.name, barcode: p.barcode, expiry_date: p.expiry_date, quantity: p.quantity_in_stock }))),
    JSON.stringify(expiring.map(p => ({ id: p.id, name: p.name, barcode: p.barcode, expiry_date: p.expiry_date, quantity: p.quantity_in_stock })))
  );

  const log = db.prepare(`
    SELECT * FROM expiry_check_logs WHERE id = ?
  `).get(logId);

  if (expired.length > 0 || expiring.length > 0) {
    broadcastAlert('expiry-alert', {
      storeId: storeId || null,
      expiredCount: expired.length,
      expiringCount: expiring.length,
      expired,
      expiring,
      logId
    });
  }

  console.log(
    `[expiry-job] check complete — ${expired.length} expired, ${expiring.length} expiring (${EXPIRING_THRESHOLD_DAYS}d)`
  );

  return log;
};

// Starts the periodic job. Runs immediately once, then on an interval.
// Returns a stop function. Interval in ms, defaults to 6 hours.
export const startExpiryJob = (intervalMs = parseInt(process.env.EXPIRY_CHECK_INTERVAL_MS || 6 * 60 * 60 * 1000, 10)) => {
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runExpiryCheck(null);
    } catch (error) {
      console.error('[expiry-job] error:', error.message);
    } finally {
      running = false;
    }
  };

  // Kick off so there's data without waiting for the first interval
  tick();

  const interval = setInterval(tick, intervalMs);
  console.log(`[expiry-job] scheduled every ${Math.round(intervalMs / 60000)} min (threshold ${EXPIRING_THRESHOLD_DAYS}d)`);

  return () => clearInterval(interval);
};