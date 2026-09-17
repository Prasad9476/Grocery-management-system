import db from '../config/database.js';
import { generateId, generatePurchaseNumber } from '../utils/helpers.js';
import { Product } from './Product.js';
import { StockAdjustment } from './StockAdjustment.js';

export const Purchase = {
  create: (supplierId, createdBy, items, storeId = null) => {
    const runPurchase = db.transaction(() => {
      const id = generateId();
      const purchaseNumber = generatePurchaseNumber();
      let totalAmount = 0;

      items.forEach(item => {
        totalAmount += item.total_price;
      });

      const stmt = db.prepare(`
        INSERT INTO purchases (id, purchase_number, supplier_id, created_by, store_id, total_amount)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      stmt.run(id, purchaseNumber, supplierId, createdBy, storeId || null, totalAmount);

      // Insert items and update stock inside the same transaction
      items.forEach(item => {
        PurchaseItem.create(id, item.productId, item.quantity, item.unitPrice);
        const prevQty = Product.findById(item.productId).quantity_in_stock;
        Product.updateStock(item.productId, item.quantity, 'purchase');
        StockAdjustment.log({
          productId: item.productId,
          quantityChange: item.quantity,
          previousQuantity: prevQty,
          newQuantity: prevQty + item.quantity,
          reason: 'purchase',
          referenceId: id,
          referenceType: 'purchase',
          notes: `Purchase ${purchaseNumber}`,
          adjustedBy: createdBy,
          storeId: storeId || null
        });
      });

      return Purchase.findById(id);
    });

    return runPurchase();
  },


  findById: (id) => {
    const stmt = db.prepare(`
      SELECT p.*, s.name as supplier_name, u.username as created_by_name, st.name as store_name
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN users u ON p.created_by = u.id
      LEFT JOIN stores st ON p.store_id = st.id
      WHERE p.id = ?
    `);
    return stmt.get(id);
  },

  findByNumber: (purchaseNumber, storeId = null) => {
    const stmt = db.prepare(`
      SELECT p.*, s.name as supplier_name, u.username as created_by_name, st.name as store_name
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN users u ON p.created_by = u.id
      LEFT JOIN stores st ON p.store_id = st.id
      WHERE p.purchase_number = ? ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
    `);
    return storeId ? stmt.get(purchaseNumber, storeId) : stmt.get(purchaseNumber);
  },

  getAll: (filters = {}, limit = 50, offset = 0) => {
    let query = `
      SELECT p.*, s.name as supplier_name, u.username as created_by_name, st.name as store_name
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN users u ON p.created_by = u.id
      LEFT JOIN stores st ON p.store_id = st.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.storeId) {
      query += ' AND (p.store_id = ? OR p.store_id IS NULL)';
      params.push(filters.storeId);
    }

    if (filters.supplierId) {
      query += ' AND p.supplier_id = ?';
      params.push(filters.supplierId);
    }

    if (filters.status) {
      query += ' AND p.status = ?';
      params.push(filters.status);
    }

    if (filters.startDate) {
      query += ' AND DATE(p.purchase_date) >= ?';
      params.push(filters.startDate);
    }

    if (filters.endDate) {
      query += ' AND DATE(p.purchase_date) <= ?';
      params.push(filters.endDate);
    }

    query += ' ORDER BY p.purchase_date DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const stmt = db.prepare(query);
    return stmt.all(...params);
  },

  update: (id, data) => {
    const { supplierId, status } = data;
    const stmt = db.prepare(`
      UPDATE purchases
      SET supplier_id = COALESCE(?, supplier_id),
          status = COALESCE(?, status),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(supplierId || null, status || null, id);
    return Purchase.findById(id);
  },

  delete: (id, deletedBy) => {
    const runDelete = db.transaction(() => {
      const purchase = db.prepare('SELECT * FROM purchases WHERE id = ?').get(id);
      const purchaseItems = PurchaseItem.getByPurchaseId(id);

      purchaseItems.forEach(item => {
        const prevQty = Product.findById(item.product_id).quantity_in_stock;
        Product.updateStock(item.product_id, -item.quantity, 'purchase_delete');
        StockAdjustment.log({
          productId: item.product_id,
          quantityChange: -item.quantity,
          previousQuantity: prevQty,
          newQuantity: prevQty - item.quantity,
          reason: 'purchase',
          referenceId: id,
          referenceType: 'purchase',
          notes: purchase ? `Purchase ${purchase.purchase_number} deleted` : 'Purchase deleted',
          adjustedBy: deletedBy || purchase?.created_by || 'system',
          storeId: purchase?.store_id || null
        });
      });

      const deleteItemsStmt = db.prepare('DELETE FROM purchase_items WHERE purchase_id = ?');
      const deletePurchaseStmt = db.prepare('DELETE FROM purchases WHERE id = ?');

      deleteItemsStmt.run(id);
      const result = deletePurchaseStmt.run(id);

      return result.changes > 0;
    });

    return runDelete();
  },

  count: (storeId = null) => {
    const stmt = storeId
      ? db.prepare('SELECT COUNT(*) as count FROM purchases WHERE store_id = ? OR store_id IS NULL')
      : db.prepare('SELECT COUNT(*) as count FROM purchases');
    return stmt.get(...(storeId ? [storeId] : [])).count;
  },

  getTotalByDateRange: (startDate, endDate, storeId = null) => {
    const stmt = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total
      FROM purchases
      WHERE DATE(purchase_date) >= ? AND DATE(purchase_date) <= ?
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
    `);
    return storeId ? stmt.get(startDate, endDate, storeId).total : stmt.get(startDate, endDate).total;
  }
};

export const PurchaseItem = {
  create: (purchaseId, productId, quantity, unitPrice) => {
    const id = generateId();
    const totalPrice = quantity * unitPrice;

    const stmt = db.prepare(`
      INSERT INTO purchase_items (id, purchase_id, product_id, quantity, unit_price, total_price)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, purchaseId, productId, quantity, unitPrice, totalPrice);

    return PurchaseItem.findById(id);
  },

  findById: (id) => {
    const stmt = db.prepare(`
      SELECT pi.*, p.name as product_name
      FROM purchase_items pi
      LEFT JOIN products p ON pi.product_id = p.id
      WHERE pi.id = ?
    `);
    return stmt.get(id);
  },

  getByPurchaseId: (purchaseId) => {
    const stmt = db.prepare(`
      SELECT pi.*, p.name as product_name
      FROM purchase_items pi
      LEFT JOIN products p ON pi.product_id = p.id
      WHERE pi.purchase_id = ?
    `);
    return stmt.all(purchaseId);
  },

  update: (id, quantity, unitPrice) => {
    const totalPrice = quantity * unitPrice;
    const stmt = db.prepare(`
      UPDATE purchase_items
      SET quantity = ?, unit_price = ?, total_price = ?
      WHERE id = ?
    `);
    stmt.run(quantity, unitPrice, totalPrice, id);
    return PurchaseItem.findById(id);
  },

  delete: (id) => {
    const stmt = db.prepare('DELETE FROM purchase_items WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }
};
