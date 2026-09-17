import { Purchase, PurchaseItem } from '../models/Purchase.js';
import { Product } from '../models/Product.js';
import { AppError } from '../middleware/errorHandler.js';
import { validationResult } from 'express-validator';

export const createPurchase = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { supplierId, items } = req.body;

    if (!items || items.length === 0) {
      throw new AppError('Purchase must have at least one item', 400);
    }

    // Validate all items before creating purchase
    items.forEach(item => {
      if (!item.productId || !item.quantity || !item.unitPrice) {
        throw new AppError('Each item must have productId, quantity, and unitPrice', 400);
      }
      
      const product = Product.findById(item.productId);
      if (!product) {
        throw new AppError(`Product ${item.productId} not found`, 404);
      }
    });

    // Calculate totals for each item
    const processedItems = items.map(item => ({
      ...item,
      total_price: item.quantity * item.unitPrice
    }));

    // Model handles items insertion and stock update atomically
    const purchase = Purchase.create(supplierId, req.user.userId, processedItems, req.user.store_id);
    const purchaseItems = PurchaseItem.getByPurchaseId(purchase.id);

    res.status(201).json({
      success: true,
      message: 'Purchase recorded successfully',
      data: {
        ...purchase,
        items: purchaseItems
      }
    });
  } catch (error) {
    next(error);
  }
};


export const getPurchase = (req, res, next) => {
  try {
    const { id } = req.params;
    const purchase = Purchase.findById(id);

    if (!purchase) {
      throw new AppError('Purchase not found', 404);
    }

    if (req.user.store_id && purchase.store_id && purchase.store_id !== req.user.store_id) {
      throw new AppError('Purchase not found', 404);
    }

    const items = PurchaseItem.getByPurchaseId(id);

    res.json({
      success: true,
      data: {
        ...purchase,
        items
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getPurchaseByNumber = (req, res, next) => {
  try {
    const { purchaseNumber } = req.params;
    const purchase = Purchase.findByNumber(purchaseNumber, req.user.store_id);

    if (!purchase) {
      throw new AppError('Purchase not found', 404);
    }

    const items = PurchaseItem.getByPurchaseId(purchase.id);

    res.json({
      success: true,
      data: {
        ...purchase,
        items
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getAllPurchases = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const filters = {
      storeId: req.user.store_id,
      supplierId: req.query.supplierId,
      status: req.query.status,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };

    const purchases = Purchase.getAll(filters, limit, offset);
    const total = Purchase.count(req.user.store_id);

    res.json({
      success: true,
      data: purchases,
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

export const updatePurchase = (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const purchase = Purchase.findById(id);
    if (!purchase) {
      throw new AppError('Purchase not found', 404);
    }

    if (status && !['pending', 'completed'].includes(status)) {
      throw new AppError('Invalid status', 400);
    }

    const updatedPurchase = Purchase.update(id, { status });
    const items = PurchaseItem.getByPurchaseId(id);

    res.json({
      success: true,
      message: 'Purchase updated successfully',
      data: {
        ...updatedPurchase,
        items
      }
    });
  } catch (error) {
    next(error);
  }
};

export const deletePurchase = (req, res, next) => {
  try {
    const { id } = req.params;
    const purchase = Purchase.findById(id);

    if (!purchase) {
      throw new AppError('Purchase not found', 404);
    }

    Purchase.delete(id, req.user.userId);

    res.json({
      success: true,
      message: 'Purchase deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

export const getPurchaseTotalByDateRange = (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      throw new AppError('startDate and endDate are required', 400);
    }

    const total = Purchase.getTotalByDateRange(startDate, endDate, req.user.store_id);

    res.json({
      success: true,
      data: {
        startDate,
        endDate,
        total
      }
    });
  } catch (error) {
    next(error);
  }
};
