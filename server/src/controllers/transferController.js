import { Transfer } from '../models/Transfer.js';
import { AppError } from '../middleware/errorHandler.js';
import { validationResult } from 'express-validator';
import { findByIdempotencyKey } from '../middleware/idempotency.js';

export const serializeTransfer = (row) => Transfer.findById(row.id);

export const createTransfer = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) throw new AppError('Validation failed', 400);

    const { productId, fromStoreId, toStoreId, quantity, notes } = req.body;
    const transferredBy = req.user.userId;

    let transfer;
    try {
      transfer = Transfer.create({
        productId, fromStoreId, toStoreId, quantity, transferredBy, notes,
        idempotencyKey: req.idempotencyKey
      });
    } catch (error) {
      if (req.idempotencyKey && /UNIQUE constraint failed/.test(error.message)) {
        const existing = findByIdempotencyKey('transfers', req.idempotencyKey, req.user.userId);
        if (existing) {
          return res.status(200).json({
            success: true,
            message: 'Stock transfer replayed — no duplicate created',
            replay: true,
            data: serializeTransfer(existing),
          });
        }
      }
      throw error;
    }

    res.status(201).json({
      success: true,
      message: 'Stock transferred successfully',
      data: transfer
    });
  } catch (error) {
    const message = error.message || 'Transfer failed';
    if (message.startsWith('Insufficient') || message.startsWith('Product') || message.startsWith('Source')) {
      return next(new AppError(message, 400));
    }
    next(error);
  }
};

export const getTransfer = (req, res, next) => {
  try {
    const { id } = req.params;
    const transfer = Transfer.findById(id);
    if (!transfer) throw new AppError('Transfer not found', 404);

    // Store-scoping: staff may only view transfers involving their own store.
    // Admins can view any (their active store is set via the X-Store-Id header).
    if (req.user.role !== 'admin') {
      const storeId = req.user.store_id;
      if (transfer.from_store_id !== storeId && transfer.to_store_id !== storeId) {
        throw new AppError('Transfer not found', 404);
      }
    }

    res.json({ success: true, data: transfer });
  } catch (error) {
    next(error);
  }
};

export const getAllTransfers = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 100;
    const offset = parseInt(req.query.offset) || 0;
    const transfers = Transfer.getAll({
      storeId: req.user.store_id,
      limit,
      offset
    });
    res.json({
      success: true,
      data: transfers,
      pagination: { limit, offset, total: transfers.length }
    });
  } catch (error) {
    next(error);
  }
};