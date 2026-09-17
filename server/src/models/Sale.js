import db from '../config/database.js';
import { generateId, generateInvoiceNumber } from '../utils/helpers.js';
import { Product } from './Product.js';
import { StockAdjustment } from './StockAdjustment.js';

// Decodes the JSON payment_details column into an array of { method, amount }.
const withPayments = (row) => {
  if (!row) return row;
  if (row.payment_details) {
    try { row.payments = JSON.parse(row.payment_details); } catch { row.payments = null; }
  } else {
    row.payments = null;
  }
  delete row.payment_details;
  return row;
};

export const Sale = {
  // payments: optional [{ method, amount }] split breakdown. When provided it
  // must sum to the final total (validated by the controller); it is stored as
  // JSON in payment_details. paymentMethod remains the primary/display method.
  create: (createdBy, items, taxRate = 0.18, discountAmount = 0, paymentMethod = 'cash', payments = null, storeId = null, idempotencyKey = null) => {
    const runSale = db.transaction(() => {
      const id = generateId();
      const invoiceNumber = generateInvoiceNumber();
      let subtotal = 0;

      // Aggregate duplicate productIds so stock is validated/deducted per product
      const aggregated = new Map();
      for (const item of items) {
        const existing = aggregated.get(item.productId);
        if (existing) {
          existing.quantity += item.quantity;
          existing.total_price += item.total_price;
        } else {
          aggregated.set(item.productId, { ...item });
        }
      }
      const mergedItems = Array.from(aggregated.values());

      // Re-validate stock inside the transaction (prevents race conditions)
      mergedItems.forEach(item => {
        const product = Product.findById(item.productId);
        if (!product) {
          throw new Error(`Product ${item.productId} not found`);
        }
        if (storeId && product.store_id && product.store_id !== storeId) {
          throw new Error(`Product ${product.name} does not belong to this store`);
        }
        if (product.quantity_in_stock < item.quantity) {
          throw new Error(`Insufficient stock for ${product.name}. Available: ${product.quantity_in_stock}`);
        }
        subtotal += item.total_price;
      });

      const taxAmount = subtotal * taxRate;
      const discountAmt = Math.max(0, Math.min(discountAmount, subtotal));
      const totalAmount = subtotal + taxAmount - discountAmt;

      const stmt = db.prepare(`
        INSERT INTO sales (id, invoice_number, created_by, store_id, subtotal, tax_amount, discount_amount, total_amount, payment_method, payment_details, idempotency_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run(id, invoiceNumber, createdBy, storeId || null, subtotal, taxAmount, discountAmount, totalAmount, paymentMethod,
        payments ? JSON.stringify(payments) : null, idempotencyKey || null);

      // Add sale items (use unitPrice camelCase — matches what controller sends)
      mergedItems.forEach(item => {
        SaleItem.create(id, item.productId, item.quantity, item.unitPrice);
        const prevQty = Product.findById(item.productId).quantity_in_stock;
        Product.updateStock(item.productId, -item.quantity, 'sale');
        StockAdjustment.log({
          productId: item.productId,
          quantityChange: -item.quantity,
          previousQuantity: prevQty,
          newQuantity: prevQty - item.quantity,
          reason: 'sale',
          referenceId: id,
          referenceType: 'sale',
          notes: `Sale ${invoiceNumber}`,
          adjustedBy: createdBy,
          storeId: storeId || null
        });
      });

      return Sale.findById(id);
    });

    return runSale();
  },

  findById: (id) => {
    const stmt = db.prepare(`
      SELECT s.*, u.username as created_by_name, st.name as store_name
      FROM sales s
      LEFT JOIN users u ON s.created_by = u.id
      LEFT JOIN stores st ON s.store_id = st.id
      WHERE s.id = ?
    `);
    return withPayments(stmt.get(id));
  },

  findByInvoiceNumber: (invoiceNumber, storeId = null) => {
    const stmt = db.prepare(`
      SELECT s.*, u.username as created_by_name, st.name as store_name
      FROM sales s
      LEFT JOIN users u ON s.created_by = u.id
      LEFT JOIN stores st ON s.store_id = st.id
      WHERE s.invoice_number = ? ${storeId ? 'AND (s.store_id = ? OR s.store_id IS NULL)' : ''}
    `);
    return storeId ? stmt.get(invoiceNumber, storeId) : stmt.get(invoiceNumber);
  },

  getAll: (filters = {}, limit = 50, offset = 0) => {
    let query = `
      SELECT s.*, u.username as created_by_name, st.name as store_name
      FROM sales s
      LEFT JOIN users u ON s.created_by = u.id
      LEFT JOIN stores st ON s.store_id = st.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.storeId) {
      query += ' AND (s.store_id = ? OR s.store_id IS NULL)';
      params.push(filters.storeId);
    }

    if (filters.startDate) {
      query += ' AND DATE(s.sale_date) >= ?';
      params.push(filters.startDate);
    }

    if (filters.endDate) {
      query += ' AND DATE(s.sale_date) <= ?';
      params.push(filters.endDate);
    }

    if (filters.createdBy) {
      query += ' AND s.created_by = ?';
      params.push(filters.createdBy);
    }

    query += ' ORDER BY s.sale_date DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const stmt = db.prepare(query);
    return stmt.all(...params).map(withPayments);
  },

  delete: (id, deletedBy) => {
    const runDelete = db.transaction(() => {
      const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(id);
      const saleItems = SaleItem.getBySaleId(id);

      saleItems.forEach(item => {
        const prevQty = Product.findById(item.product_id).quantity_in_stock;
        Product.updateStock(item.product_id, item.quantity, 'sale_delete');
        StockAdjustment.log({
          productId: item.product_id,
          quantityChange: item.quantity,
          previousQuantity: prevQty,
          newQuantity: prevQty + item.quantity,
          reason: 'sale',
          referenceId: id,
          referenceType: 'sale',
          notes: sale ? `Sale ${sale.invoice_number} deleted` : 'Sale deleted',
          adjustedBy: deletedBy || sale?.created_by || 'system',
          storeId: sale?.store_id || null
        });
      });

      const deleteItemsStmt = db.prepare('DELETE FROM sale_items WHERE sale_id = ?');
      const deleteSaleStmt = db.prepare('DELETE FROM sales WHERE id = ?');

      deleteItemsStmt.run(id);
      const result = deleteSaleStmt.run(id);

      return result.changes > 0;
    });

    return runDelete();
  },

  count: (storeId = null) => {
    const stmt = storeId
      ? db.prepare('SELECT COUNT(*) as count FROM sales WHERE store_id = ? OR store_id IS NULL')
      : db.prepare('SELECT COUNT(*) as count FROM sales');
    return stmt.get(...(storeId ? [storeId] : [])).count;
  },

  getTotalByDateRange: (startDate, endDate, storeId = null) => {
    const stmt = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total,
             COALESCE(SUM(subtotal), 0) as subtotal,
             COALESCE(SUM(tax_amount), 0) as tax,
             COUNT(*) as count
      FROM sales
      WHERE DATE(sale_date) >= ? AND DATE(sale_date) <= ?
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
    `);
    return storeId ? stmt.get(startDate, endDate, storeId) : stmt.get(startDate, endDate);
  },

  getTopSellingProducts: (limit = 10, days = 30, storeId = null) => {
    const stmt = db.prepare(`
      SELECT p.id, p.name, p.barcode, SUM(si.quantity) as total_quantity_sold,
             SUM(si.total_price) as total_sales
      FROM sale_items si
      JOIN products p ON si.product_id = p.id
      JOIN sales s ON si.sale_id = s.id
      WHERE DATE(s.sale_date) >= DATE('now', '-' || ? || ' days')
        ${storeId ? 'AND (s.store_id = ? OR s.store_id IS NULL)' : ''}
      GROUP BY p.id
      ORDER BY total_quantity_sold DESC
      LIMIT ?
    `);
    return storeId ? stmt.all(days, storeId, limit) : stmt.all(days, limit);
  },

  // Expected register contents for a shift: sales taken per payment method
  // (including split payments) minus refunds issued per method, within a date
  // window and optionally scoped to one cashier.
  getReconciliation: (startDate, endDate, createdBy = null, storeId = null) => {
    const totals = { cash: 0, card: 0, upi: 0 };
    const methodMap = { cash: 'cash', card: 'card', upi: 'upi' };
    const params = [startDate, endDate];
    if (createdBy) params.push(createdBy);
    if (storeId) params.push(storeId);

    const sales = db.prepare(`
      SELECT id, total_amount, payment_method, payment_details
      FROM sales
      WHERE DATE(sale_date) >= ? AND DATE(sale_date) <= ?
        ${createdBy ? 'AND created_by = ?' : ''}
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
    `).all(...params);

    for (const sale of sales) {
      let split = null;
      if (sale.payment_details) {
        try { split = JSON.parse(sale.payment_details); } catch { split = null; }
      }
      if (Array.isArray(split) && split.length > 0) {
        for (const p of split) {
          if (methodMap[p.method] && typeof p.amount === 'number') {
            totals[methodMap[p.method]] += p.amount;
          }
        }
      } else if (methodMap[sale.payment_method]) {
        totals[methodMap[sale.payment_method]] += sale.total_amount;
      }
    }

    const refundRows = db.prepare(`
      SELECT COALESCE(SUM(r.refund_amount), 0) as total, r.refund_method as method
      FROM refunds r JOIN sales s ON r.sale_id = s.id
      WHERE DATE(r.created_at) >= ? AND DATE(r.created_at) <= ?
        ${createdBy ? 'AND s.created_by = ?' : ''}
        ${storeId ? 'AND (s.store_id = ? OR s.store_id IS NULL)' : ''}
      GROUP BY r.refund_method
    `).all(...params);

    for (const row of refundRows) {
      if (methodMap[row.method]) totals[methodMap[row.method]] -= row.total;
    }

    return {
      startDate,
      endDate,
      createdBy,
      expected: {
        cash: Math.round(totals.cash * 100) / 100,
        card: Math.round(totals.card * 100) / 100,
        upi: Math.round(totals.upi * 100) / 100,
      },
      totalExpected: Math.round((totals.cash + totals.card + totals.upi) * 100) / 100
    };
  }
};

export const SaleItem = {
  create: (saleId, productId, quantity, unitPrice) => {
    const id = generateId();
    const totalPrice = quantity * unitPrice;

    const stmt = db.prepare(`
      INSERT INTO sale_items (id, sale_id, product_id, quantity, unit_price, total_price)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, saleId, productId, quantity, unitPrice, totalPrice);

    return SaleItem.findById(id);
  },

  findById: (id) => {
    const stmt = db.prepare(`
      SELECT si.*, p.name as product_name
      FROM sale_items si
      LEFT JOIN products p ON si.product_id = p.id
      WHERE si.id = ?
    `);
    return stmt.get(id);
  },

  getBySaleId: (saleId) => {
    const stmt = db.prepare(`
      SELECT si.*, p.name as product_name
      FROM sale_items si
      LEFT JOIN products p ON si.product_id = p.id
      WHERE si.sale_id = ?
    `);
    return stmt.all(saleId);
  },

  delete: (id) => {
    const stmt = db.prepare('DELETE FROM sale_items WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }
};
