import { Refund } from '../models/Refund.js';
import { Sale, SaleItem } from '../models/Sale.js';
import db from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { validationResult } from 'express-validator';
import { findByIdempotencyKey } from '../middleware/idempotency.js';

export const serializeRefund = (row) => {
  const refund = Refund.findById(row.id);
  if (!refund) return row;
  refund.items = Refund.getRefundItems(refund.id);
  return refund;
};

export const createRefund = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { saleId, items, reason } = req.body;

    if (!saleId) {
      throw new AppError('saleId is required', 400);
    }

    if (!items || items.length === 0) {
      throw new AppError('Refund must have at least one item', 400);
    }

    const sale = Sale.findById(saleId);
    if (!sale) {
      throw new AppError('Sale not found', 404);
    }

    // Validate items shape
    items.forEach(item => {
      if (!item.saleItemId || !item.quantity) {
        throw new AppError('Each refund item must have saleItemId and quantity', 400);
      }
    });

    let refund;
    try {
      refund = Refund.create(saleId, items, reason, req.user.userId, req.user.store_id, req.idempotencyKey);
    } catch (error) {
      if (req.idempotencyKey && /UNIQUE constraint failed/.test(error.message)) {
        const existing = findByIdempotencyKey('refunds', req.idempotencyKey, req.user.userId);
        if (existing) {
          return res.status(200).json({
            success: true,
            message: 'Replayed previously processed request — no duplicate created',
            replay: true,
            data: serializeRefund(existing),
          });
        }
      }
      throw error;
    }
    const refundItems = Refund.getRefundItems(refund.id);

    res.status(201).json({
      success: true,
      message: 'Refund processed successfully',
      data: {
        ...refund,
        items: refundItems
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getRefund = (req, res, next) => {
  try {
    const { id } = req.params;
    const refund = Refund.findById(id);

    if (!refund) {
      throw new AppError('Refund not found', 404);
    }

    const items = Refund.getRefundItems(id);

    res.json({
      success: true,
      data: {
        ...refund,
        items
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getRefundsBySale = (req, res, next) => {
  try {
    const { saleId } = req.params;
    const refunds = Refund.getBySaleId(saleId);

    res.json({
      success: true,
      data: refunds
    });
  } catch (error) {
    next(error);
  }
};

export const getAllRefunds = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const filters = {
      storeId: req.user.store_id,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      processedBy: req.query.processedBy
    };

    const refunds = Refund.getAll(filters, limit, offset);
    const total = Refund.count(req.user.store_id);

    res.json({
      success: true,
      data: refunds,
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

export const getRefundTotalByDateRange = (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      throw new AppError('startDate and endDate are required', 400);
    }

    const result = Refund.getTotalByDateRange(startDate, endDate, req.user.store_id);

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

export const getSaleRefundableItems = (req, res, next) => {
  try {
    const { saleId } = req.params;
    const sale = Sale.findById(saleId);
    if (!sale) {
      throw new AppError('Sale not found', 404);
    }

    const items = SaleItem.getBySaleId(saleId);

    // Total quantity per sale item that has already been refunded
    const refundedByItem = db.prepare(`
      SELECT sale_item_id, SUM(quantity) as total_refunded
      FROM refund_items
      WHERE refund_id IN (SELECT id FROM refunds WHERE sale_id = ?)
      GROUP BY sale_item_id
    `).all(saleId);

    const refundedMap = new Map(refundedByItem.map(r => [r.sale_item_id, r.total_refunded]));

    const refundableItems = items.map(item => {
      const alreadyRefunded = refundedMap.get(item.id) || 0;
      return {
        ...item,
        already_refunded: alreadyRefunded,
        refundable_quantity: item.quantity - alreadyRefunded
      };
    });

    res.json({
      success: true,
      data: {
        sale,
        items: refundableItems
      }
    });
  } catch (error) {
    next(error);
  }
};
