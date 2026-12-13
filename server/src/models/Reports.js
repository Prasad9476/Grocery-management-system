import db from '../config/database.js';
import { Sale } from './Sale.js';
import { Purchase } from './Purchase.js';

export const Reports = {
  // Dashboard Summary
  getDashboardSummary: (startDate, endDate, storeId = null) => {
    const saleData = Sale.getTotalByDateRange(startDate, endDate, storeId);
    const purchaseTotal = Purchase.getTotalByDateRange(startDate, endDate, storeId);
    
    const stmt = db.prepare(`
      SELECT COUNT(*) as total_products,
             SUM(quantity_in_stock) as total_stock_quantity,
             SUM(price * quantity_in_stock) as total_stock_value
      FROM products
      ${storeId ? 'WHERE store_id = ? OR store_id IS NULL' : ''}
    `);
    const inventoryData = storeId ? stmt.get(storeId) : stmt.get();

    const lowStockStmt = db.prepare(`
      SELECT COUNT(*) as count FROM products
      WHERE quantity_in_stock <= low_stock_threshold
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
    `);
    const lowStockCount = (storeId ? lowStockStmt.get(storeId) : lowStockStmt.get()).count;

    const expiryStmt = db.prepare(`
      SELECT COUNT(*) as count FROM products
      WHERE expiry_date IS NOT NULL AND expiry_date <= CURRENT_DATE
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
    `);
    const expiredCount = (storeId ? expiryStmt.get(storeId) : expiryStmt.get()).count;

    // Expiring within 30 days (matches the dashboard "Expiring Soon" card)
    const expiringSoonStmt = db.prepare(`
      SELECT COUNT(*) as count FROM products
      WHERE expiry_date IS NOT NULL
        AND DATE(expiry_date) <= DATE('now', '+30 days')
        AND DATE(expiry_date) >= CURRENT_DATE
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
    `);
    const expiringSoonCount = (storeId ? expiringSoonStmt.get(storeId) : expiringSoonStmt.get()).count;

    return {
      period: { startDate, endDate },
      sales: {
        total: saleData.total || 0,
        subtotal: saleData.subtotal || 0,
        tax: saleData.tax || 0,
        transactions: saleData.count || 0
      },
      purchases: {
        total: purchaseTotal
      },
      inventory: {
        totalProducts: inventoryData.total_products || 0,
        totalQuantity: inventoryData.total_stock_quantity || 0,
        totalValue: inventoryData.total_stock_value || 0
      },
      alerts: {
        lowStock: lowStockCount,
        expired: expiredCount,
        expiringSoon: expiringSoonCount
      }
    };
  },

  // Daily Sales Report
  getDailySalesReport: (days = 30, storeId = null) => {
    const stmt = db.prepare(`
      SELECT DATE(sale_date) as date,
             COUNT(*) as transaction_count,
             SUM(subtotal) as subtotal,
             SUM(tax_amount) as tax,
             SUM(discount_amount) as discount,
             SUM(total_amount) as total
      FROM sales
      WHERE DATE(sale_date) >= DATE('now', '-' || ? || ' days')
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
      GROUP BY DATE(sale_date)
      ORDER BY date DESC
    `);
    return storeId ? stmt.all(days, storeId) : stmt.all(days);
  },

  // Weekly Sales Report
  getWeeklySalesReport: (weeks = 12, storeId = null) => {
    const stmt = db.prepare(`
      SELECT strftime('%Y-W%W', sale_date) as week,
             COUNT(*) as transaction_count,
             SUM(subtotal) as subtotal,
             SUM(tax_amount) as tax,
             SUM(discount_amount) as discount,
             SUM(total_amount) as total
      FROM sales
      WHERE DATE(sale_date) >= DATE('now', '-' || (? * 7) || ' days')
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
      GROUP BY strftime('%Y-W%W', sale_date)
      ORDER BY week DESC
    `);
    return storeId ? stmt.all(weeks, storeId) : stmt.all(weeks);
  },

  // Monthly Sales Report
  getMonthlySalesReport: (months = 12, storeId = null) => {
    const stmt = db.prepare(`
      SELECT strftime('%Y-%m', sale_date) as month,
             COUNT(*) as transaction_count,
             SUM(subtotal) as subtotal,
             SUM(tax_amount) as tax,
             SUM(discount_amount) as discount,
             SUM(total_amount) as total
      FROM sales
      WHERE DATE(sale_date) >= DATE('now', '-' || ? || ' months')
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
      GROUP BY strftime('%Y-%m', sale_date)
      ORDER BY month DESC
    `);
    return storeId ? stmt.all(months, storeId) : stmt.all(months);
  },

  // Stock Value Report
  getStockValueReport: (storeId = null) => {
    const stmt = db.prepare(`
      SELECT c.name as category,
             COUNT(p.id) as product_count,
             SUM(p.quantity_in_stock) as total_quantity,
             SUM(p.cost_price * p.quantity_in_stock) as cost_value,
             SUM(p.price * p.quantity_in_stock) as selling_value,
             SUM((p.price - p.cost_price) * p.quantity_in_stock) as potential_profit
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      ${storeId ? 'WHERE p.store_id = ? OR p.store_id IS NULL' : ''}
      GROUP BY c.id
      ORDER BY selling_value DESC
    `);
    return storeId ? stmt.all(storeId) : stmt.all();
  },

  // Low Stock Report
  getLowStockReport: (storeId = null) => {
    const stmt = db.prepare(`
      SELECT p.id, p.name, p.barcode, c.name as category,
             p.quantity_in_stock, p.low_stock_threshold,
             s.name as supplier_name, p.price
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.quantity_in_stock <= p.low_stock_threshold
        ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
      ORDER BY p.quantity_in_stock ASC
    `);
    return storeId ? stmt.all(storeId) : stmt.all();
  },

  // Expiry Report
  getExpiryReport: (storeId = null, daysThreshold = 30) => {
    const stmt = db.prepare(`
      SELECT p.id, p.name, p.barcode, c.name as category,
             p.quantity_in_stock, p.expiry_date,
             CAST((julianday(p.expiry_date) - julianday('now')) AS INTEGER) as days_until_expiry,
             s.name as supplier_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.expiry_date IS NOT NULL
        AND DATE(p.expiry_date) <= DATE('now', '+' || ? || ' days')
        AND DATE(p.expiry_date) >= CURRENT_DATE
        ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
      ORDER BY p.expiry_date ASC
    `);
    return storeId ? stmt.all(daysThreshold, storeId) : stmt.all(daysThreshold);
  },

  // Expired Products Report
  getExpiredProductsReport: (storeId = null) => {
    const stmt = db.prepare(`
      SELECT p.id, p.name, p.barcode, c.name as category,
             p.quantity_in_stock, p.expiry_date,
             CAST((julianday('now') - julianday(p.expiry_date)) AS INTEGER) as days_expired,
             s.name as supplier_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.expiry_date IS NOT NULL AND p.expiry_date < CURRENT_DATE
        ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
      ORDER BY p.expiry_date DESC
    `);
    return storeId ? stmt.all(storeId) : stmt.all();
  },

  // Supplier Performance Report
  getSupplierPerformanceReport: (storeId = null) => {
    const stmt = db.prepare(`
      SELECT s.id, s.name, s.contact_person, s.phone, s.email,
             COUNT(DISTINCT p.id) as product_count,
             COUNT(pu.id) as purchase_count,
             SUM(pu.total_amount) as total_purchase_value
      FROM suppliers s
      LEFT JOIN products p ON s.id = p.supplier_id
        ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
      LEFT JOIN purchases pu ON s.id = pu.supplier_id
        ${storeId ? 'AND (pu.store_id = ? OR pu.store_id IS NULL)' : ''}
      GROUP BY s.id
      ORDER BY purchase_count DESC
    `);
    return storeId ? stmt.all(storeId, storeId) : stmt.all();
  },

  // Category Sales Report
  getCategorySalesReport: (startDate, endDate, storeId = null) => {
    const stmt = db.prepare(`
      SELECT c.name as category,
             COUNT(DISTINCT si.sale_id) as transaction_count,
             SUM(si.quantity) as total_quantity_sold,
             SUM(si.total_price) as total_sales
      FROM sale_items si
      JOIN products p ON si.product_id = p.id
      JOIN categories c ON p.category_id = c.id
      JOIN sales s ON si.sale_id = s.id
      WHERE DATE(s.sale_date) >= ? AND DATE(s.sale_date) <= ?
        ${storeId ? 'AND (s.store_id = ? OR s.store_id IS NULL)' : ''}
      GROUP BY c.id
      ORDER BY total_sales DESC
    `);
    return storeId ? stmt.all(startDate, endDate, storeId) : stmt.all(startDate, endDate);
  },

  // User Sales Report
  getUserSalesReport: (startDate, endDate, storeId = null) => {
    const stmt = db.prepare(`
      SELECT u.id, u.username, u.email,
             COUNT(s.id) as transaction_count,
             SUM(s.subtotal) as subtotal,
             SUM(s.tax_amount) as tax,
             SUM(s.total_amount) as total
      FROM users u
      LEFT JOIN sales s ON u.id = s.created_by
      WHERE DATE(s.sale_date) >= ? AND DATE(s.sale_date) <= ?
        ${storeId ? 'AND (s.store_id = ? OR s.store_id IS NULL)' : ''}
      GROUP BY u.id
      ORDER BY total DESC
    `);
    return storeId ? stmt.all(startDate, endDate, storeId) : stmt.all(startDate, endDate);
  },

  // Low-stock products grouped by supplier for PO suggestions.
  // Suggestion = max(need during lead time, explicit reorder_quantity),
  // where need = (avg daily sales * lead_time_days) - stock on hand + safety.
  getLowStockPOSuggestions: (storeId = null) => {
    const stmt = db.prepare(`
      SELECT p.id as product_id, p.name, p.barcode, p.price, p.cost_price,
             p.unit, p.quantity_in_stock, p.low_stock_threshold,
             p.lead_time_days, p.reorder_quantity,
             p.supplier_id, s.name as supplier_name, s.contact_person, s.phone,
             COALESCE((
               SELECT SUM(si.quantity)
               FROM sale_items si
               JOIN sales sl ON sl.id = si.sale_id
               WHERE si.product_id = p.id
                 AND DATE(sl.sale_date) >= DATE('now', '-' || (COALESCE(p.lead_time_days, 7)) || ' days')
                 AND (${storeId ? 'sl.store_id = ?' : '1=1'})
             ), 0) as sales_in_lead_time
      FROM products p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.quantity_in_stock <= p.low_stock_threshold
        ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
      ORDER BY s.name ASC, p.quantity_in_stock ASC
    `);

    const rows = storeId ? stmt.all(storeId, storeId) : stmt.all();

    const grouped = new Map();
    for (const row of rows) {
      const leadTime = row.lead_time_days || 7;
      const salesPerDay = leadTime > 0 ? (row.sales_in_lead_time || 0) / leadTime : 0;
      // Cover expected sales during the replenishment window plus one
      // extra day of safety stock, then top-up to a nice batch size.
      const needForLeadTime = Math.ceil(row.quantity_in_stock + salesPerDay * (leadTime + 1));
      const need = Math.max(
        0,
        Math.max(needForLeadTime - row.quantity_in_stock, row.reorder_quantity || 0)
      );

      const product = {
        ...row,
        avg_daily_sales: Math.round(salesPerDay * 100) / 100,
        suggested_quantity: need,
        suggested_cost: Math.round(need * row.cost_price * 100) / 100
      };

      const key = row.supplier_id;
      if (!grouped.has(key)) {
        grouped.set(key, {
          supplier_id: row.supplier_id,
          supplier_name: row.supplier_name,
          contact_person: row.contact_person,
          phone: row.phone,
          total_cost: 0,
          items: []
        });
      }
      grouped.get(key).items.push(product);
      grouped.get(key).total_cost += product.suggested_cost;
    }

    return Array.from(grouped.values());
  },

  // Forecast next N days of revenue using a simple weighted moving average of
  // the last `historyDays` days of actual daily sales. Recent days weigh more.
  getSalesForecast: (days = 7, historyDays = 30, storeId = null) => {
    const rows = db.prepare(`
      SELECT DATE(sale_date) as date,
             SUM(total_amount) as revenue
      FROM sales
      WHERE DATE(sale_date) >= DATE('now', '-' || ? || ' days')
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
      GROUP BY DATE(sale_date)
      ORDER BY date ASC
    `).all(...(storeId ? [historyDays, storeId] : [historyDays]));

    if (rows.length < 3) {
      return {
        method: 'weighted-moving-average',
        confidence: 'low',
        based_on_days: rows.length,
        forecast: [],
        note: 'Not enough historical sales data to forecast (need at least 3 days).'
      };
    }

    // Weighted moving average: recent days contribute linearly more.
    let weightedSum = 0;
    let weightTotal = 0;
    rows.forEach((row, i) => {
      const weight = i + 1; // latest day gets highest weight
      weightedSum += row.revenue * weight;
      weightTotal += weight;
    });
    const avgDaily = weightedSum / weightTotal;

    // Day-of-week dampening: blend with the same weekday's historical average
    // when available, so weekends/holiday spikes partially carry over.
    const byWeekday = {};
    rows.forEach(row => {
      const dow = new Date(row.date + 'T00:00:00').getDay();
      byWeekday[dow] = byWeekday[dow] || [];
      byWeekday[dow].push(row.revenue);
    });

    const forecast = [];
    const today = new Date();
    for (let i = 1; i <= days; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      const dow = d.getDay();
      const bucket = byWeekday[dow] || [];
      const weekdayAvg = bucket.length
        ? bucket.reduce((s, v) => s + v, 0) / bucket.length
        : avgDaily;
      const value = (avgDaily * 0.6) + (weekdayAvg * 0.4);
      forecast.push({
        date: d.toISOString().slice(0, 10),
        predicted_revenue: Math.round(value * 100) / 100
      });
    }

    // Trend: compare the trailing 7-day average to the preceding 7-day average.
    const recent = rows.slice(-7);
    const earlier = rows.slice(-14, -7);
    const recentAvg = recent.length ? recent.reduce((s, r) => s + r.revenue, 0) / recent.length : avgDaily;
    const earlierAvg = earlier.length ? earlier.reduce((s, r) => s + r.revenue, 0) / earlier.length : recentAvg;
    const trend = earlierAvg === 0
      ? (recentAvg > 0 ? 'increasing' : 'stable')
      : (Math.abs(recentAvg - earlierAvg) / earlierAvg < 0.05 ? 'stable' : recentAvg > earlierAvg ? 'increasing' : 'decreasing');

    // Peak forecast day.
    const peak = forecast.reduce((best, f) => (f.predicted_revenue > best.predicted_revenue ? f : best), forecast[0]);

    // Human-readable explanation of the statistical forecast.
    const inr = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(n) || 0);
    const trendPhrase = {
      increasing: 'trending upward',
      decreasing: 'trending downward',
      stable: 'holding steady'
    }[trend];
    const explanation = [
      `Based on the last ${rows.length} days of sales, daily revenue is ${trendPhrase}.`,
      `Expected revenue over the next ${days} days: ${inr(totalForecast)}.`,
      confidence === 'low'
        ? 'Confidence is low — collect more sales history before relying on this forecast for purchasing.'
        : `Confidence is ${confidence}.`,
      `Highest demand is expected around ${peak.date}.`
    ].join(' ');

    // Confidence from data volume + stability.
    const mean = weightedSum / weightTotal;
    const variance = rows.reduce((s, r) => s + Math.pow(r.revenue - mean, 2), 0) / rows.length;
    const cv = mean === 0 ? 0 : Math.sqrt(variance) / mean;
    const confidence = rows.length < 7 || cv > 1.2 ? 'low' : cv > 0.6 ? 'medium' : 'high';
    const totalForecast = Math.round(forecast.reduce((s, f) => s + f.predicted_revenue, 0) * 100) / 100;

    return {
      method: 'weighted-moving-average',
      confidence,
      trend,
      explanation,
      based_on_days: rows.length,
      avg_daily_revenue: Math.round(avgDaily * 100) / 100,
      forecast,
      peak_day: peak.date,
      total_forecast: totalForecast
    };
  },

  // Product-level demand forecast: predicts units demanded per product over the
  // next `days` days from historical sales velocity, and derives a suggested
  // reorder quantity vs current stock. Used to refine smart reorder POs.
  getProductDemandForecast: (days = 7, historyDays = 30, storeId = null) => {
    const rows = db.prepare(`
      SELECT p.id as product_id, p.name, p.barcode, p.unit, p.cost_price,
             p.quantity_in_stock, p.low_stock_threshold, p.lead_time_days,
             s.name as supplier_name,
             COALESCE((
               SELECT SUM(si.quantity)
               FROM sale_items si
               JOIN sales sl ON sl.id = si.sale_id
               WHERE si.product_id = p.id
                 AND DATE(sl.sale_date) >= DATE('now', '-' || ? || ' days')
                 ${storeId ? 'AND (sl.store_id = ? OR sl.store_id IS NULL)' : ''}
             ), 0) as units_sold
      FROM products p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE 1=1
        ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
    `);

    const all = storeId ? rows.all(historyDays, storeId) : rows.all(historyDays);

    const products = all.map(row => {
      const leadTime = row.lead_time_days || 7;
      const avgDaily = leadTime > 0 ? (row.units_sold || 0) / leadTime : 0;
      const predictedDemand = Math.ceil(avgDaily * days);
      const safetyStock = Math.ceil(avgDaily * leadTime); // one lead-time of buffer
      const suggestedReorder = Math.max(0, predictedDemand + safetyStock - (row.quantity_in_stock || 0));
      const suggestedCost = Math.round(suggestedReorder * (row.cost_price || 0) * 100) / 100;

      return {
        product_id: row.product_id,
        name: row.name,
        barcode: row.barcode,
        unit: row.unit,
        supplier_name: row.supplier_name,
        cost_price: row.cost_price,
        quantity_in_stock: row.quantity_in_stock,
        low_stock_threshold: row.low_stock_threshold,
        lead_time_days: leadTime,
        avg_daily_demand: Math.round(avgDaily * 100) / 100,
        units_sold_in_history: row.units_sold || 0,
        predicted_demand: predictedDemand,
        suggested_reorder: suggestedReorder,
        suggested_cost: suggestedCost
      };
    });

    products.sort((a, b) => b.suggested_reorder - a.suggested_reorder || b.suggested_cost - a.suggested_cost);

    const totalCost = Math.round(products.reduce((s, p) => s + p.suggested_cost, 0) * 100) / 100;

    return {
      method: 'historical-velocity',
      days,
      historyDays,
      total_cost: totalCost,
      products: products.filter(p => p.suggested_reorder > 0)
    };
  }
};
