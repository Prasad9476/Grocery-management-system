import { Sale, SaleItem } from '../models/Sale.js';
import { Product } from '../models/Product.js';
import { AppError } from '../middleware/errorHandler.js';
import { validationResult } from 'express-validator';
import { findByIdempotencyKey } from '../middleware/idempotency.js';

export const serializeSale = (row) => {
  const sale = Sale.findById(row.id);
  if (!sale) return row;
  sale.items = SaleItem.getBySaleId(sale.id);
  return sale;
};

export const createSale = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { items, taxRate = 0.18, discountAmount = 0, paymentMethod, payments } = req.body;

    if (!items || items.length === 0) {
      throw new AppError('Sale must have at least one item', 400);
    }

    if (!paymentMethod) {
      throw new AppError('Payment method is required', 400);
    }

    // Aggregate duplicate productIds so stock is validated per product
    const aggregated = new Map();
    for (const item of items) {
      if (!item.productId || !item.quantity || !item.unitPrice) {
        throw new AppError('Each item must have productId, quantity, and unitPrice', 400);
      }
      const existing = aggregated.get(item.productId);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        aggregated.set(item.productId, { ...item });
      }
    }
    const mergedItems = Array.from(aggregated.values());

    // Validate all items before creating sale
    mergedItems.forEach(item => {
      const product = Product.findById(item.productId);
      if (!product) {
        throw new AppError(`Product ${item.productId} not found`, 404);
      }

      if (product.quantity_in_stock < item.quantity) {
        throw new AppError(`Insufficient stock for ${product.name}. Available: ${product.quantity_in_stock}`, 400);
      }
    });

    // Calculate totals for each item
    const processedItems = mergedItems.map(item => ({
      ...item,
      total_price: item.quantity * item.unitPrice
    }));

    // Clamp discount to the subtotal so a total can never go negative.
    const subtotalOfItems = processedItems.reduce((s, i) => s + i.total_price, 0);
    const clampedDiscount = Math.max(0, Math.min(Number(discountAmount) || 0, subtotalOfItems));

    // Validate split payments (if provided) before creating the sale
    let splitPayments = null;
    if (Array.isArray(payments) && payments.length > 0) {
      const allowed = new Set(['cash', 'card', 'upi']);
      for (const p of payments) {
        if (!allowed.has(p.method)) {
          throw new AppError(`Invalid split payment method "${p.method}"`, 400);
        }
        if (typeof p.amount !== 'number' || !(p.amount > 0)) {
          throw new AppError('Each split payment needs a positive amount', 400);
        }
      }
      const expectedTotal = processedItems.reduce((s, i) => s + i.total_price, 0)
        + (processedItems.reduce((s, i) => s + i.total_price, 0) * taxRate)
        - clampedDiscount;
      const paid = payments.reduce((s, p) => s + p.amount, 0);
      if (Math.abs(paid - expectedTotal) > 0.01) {
        throw new AppError(`Split payments (${paid.toFixed(2)}) do not match the sale total (${expectedTotal.toFixed(2)})`, 400);
      }
      splitPayments = payments;
    }

    // Create sale with stock deduction
    let sale;
    try {
      sale = Sale.create(req.user.userId, processedItems, taxRate, clampedDiscount, paymentMethod, splitPayments, req.user.store_id, req.idempotencyKey);
    } catch (error) {
      // A concurrent request racing this one may have already committed the
      // same idempotency key. Replay the winner instead of failing.
      if (req.idempotencyKey && /UNIQUE constraint failed/.test(error.message)) {
        const existing = findByIdempotencyKey('sales', req.idempotencyKey, req.user.userId);
        if (existing) {
          return res.status(200).json({
            success: true,
            message: 'Replayed previously processed request — no duplicate created',
            replay: true,
            data: serializeSale(existing),
          });
        }
      }
      throw error;
    }

    const saleItems = SaleItem.getBySaleId(sale.id);

    res.status(201).json({
      success: true,
      message: 'Sale created successfully',
      data: {
        ...sale,
        paymentMethod,
        items: saleItems,
        discountClamped: Number(discountAmount) > clampedDiscount
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getSale = (req, res, next) => {
  try {
    const { id } = req.params;
    const sale = Sale.findById(id);

    if (!sale) {
      throw new AppError('Sale not found', 404);
    }

    if (req.user.store_id && sale.store_id && sale.store_id !== req.user.store_id) {
      throw new AppError('Sale not found', 404);
    }

    const items = SaleItem.getBySaleId(id);

    res.json({
      success: true,
      data: {
        ...sale,
        items
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getSaleByInvoiceNumber = (req, res, next) => {
  try {
    const { invoiceNumber } = req.params;
    const sale = Sale.findByInvoiceNumber(invoiceNumber, req.user.store_id);

    if (!sale) {
      throw new AppError('Sale not found', 404);
    }

    const items = SaleItem.getBySaleId(sale.id);

    res.json({
      success: true,
      data: {
        ...sale,
        items
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getAllSales = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const filters = {
      storeId: req.user.store_id,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      createdBy: req.query.createdBy
    };

    const sales = Sale.getAll(filters, limit, offset);
    const total = Sale.count(req.user.store_id);

    res.json({
      success: true,
      data: sales,
      pagination: {
        limit,
        offset,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteSale = (req, res, next) => {
  try {
    const { id } = req.params;
    const sale = Sale.findById(id);

    if (!sale) {
      throw new AppError('Sale not found', 404);
    }

    Sale.delete(id, req.user.userId);

    res.json({
      success: true,
      message: 'Sale deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

export const getSalesTotalByDateRange = (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      throw new AppError('startDate and endDate are required', 400);
    }

    const result = Sale.getTotalByDateRange(startDate, endDate, req.user.store_id);

    res.json({
      success: true,
      data: {
        startDate,
        endDate,
        ...result
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getTopSellingProducts = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const days = parseInt(req.query.days) || 30;

    const products = Sale.getTopSellingProducts(limit, days, req.user.store_id);

    res.json({
      success: true,
      data: {
        period: `Last ${days} days`,
        products
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getReconciliation = (req, res, next) => {
  try {
    const { startDate, endDate, createdBy } = req.query;

    if (!startDate || !endDate) {
      throw new AppError('startDate and endDate are required', 400);
    }

    const result = Sale.getReconciliation(startDate, endDate, createdBy || null, req.user.store_id);

    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};
