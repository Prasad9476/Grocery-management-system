import { StockAdjustment } from '../models/StockAdjustment.js';

export const getAllStockAdjustments = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const filters = {
      storeId: req.user.store_id,
      productId: req.query.productId,
      reason: req.query.reason,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };

    const adjustments = StockAdjustment.getAll(filters, limit, offset);
    const total = StockAdjustment.count(filters);

    res.json({
      success: true,
      data: adjustments,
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

export const getProductStockAdjustments = (req, res, next) => {
  try {
    const { productId } = req.params;
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    const adjustments = StockAdjustment.getByProduct(productId, limit, offset);

    res.json({
      success: true,
      data: adjustments
    });
  } catch (error) {
    next(error);
  }
};
