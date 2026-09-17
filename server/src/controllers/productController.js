import { Product } from '../models/Product.js';
import { StockAdjustment } from '../models/StockAdjustment.js';
import { AppError } from '../middleware/errorHandler.js';
import { isPlaceholderName } from '../utils/helpers.js';
import { validationResult } from 'express-validator';

export const createProduct = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const {
      name, barcode, categoryId, supplierId,
      price, costPrice, unit, quantity, expiryDate, lowStockThreshold,
      leadTimeDays, reorderQuantity
    } = req.body;

    if (isPlaceholderName(name)) {
      throw new AppError('Product name is invalid', 400);
    }

    // Check if barcode already exists (scoped to the current store)
    const storeId = req.user.store_id;
    if (barcode && Product.findByBarcode(barcode, storeId)) {
      throw new AppError('Barcode already exists in this store', 400);
    }

    const product = Product.create({
      name, barcode, categoryId, supplierId,
      price, costPrice, unit, quantity, expiryDate, lowStockThreshold,
      leadTimeDays, reorderQuantity,
      storeId,
      adjustedBy: req.user.userId
    });

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: product
    });
  } catch (error) {
    next(error);
  }
};

export const getProduct = (req, res, next) => {
  try {
    const { id } = req.params;
    const product = Product.findById(id);

    if (!product) {
      throw new AppError('Product not found', 404);
    }

    // Products are globally unique by UUID; a product tied to another store
    // must not be visible via this store's barcode scan. Explicitly verify.
    if (req.user.store_id && product.store_id && product.store_id !== req.user.store_id) {
      throw new AppError('Product not found', 404);
    }

    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    next(error);
  }
};

export const getProductByBarcode = (req, res, next) => {
  try {
    const { barcode } = req.params;
    const product = Product.findByBarcode(barcode, req.user.store_id);

    if (!product) {
      throw new AppError('Product not found', 404);
    }

    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    next(error);
  }
};

export const getAllProducts = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const filters = {
      storeId: req.user.store_id,
      categoryId: req.query.categoryId,
      supplierId: req.query.supplierId,
      search: req.query.search,
      lowStockOnly: req.query.lowStockOnly === 'true',
      expiredOnly: req.query.expiredOnly === 'true'
    };

    const products = Product.getAll(filters, limit, offset);
    const total = Product.count(req.user.store_id);

    res.json({
      success: true,
      data: products,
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

export const updateProduct = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { id } = req.params;
    const product = Product.findById(id);

    if (!product) {
      throw new AppError('Product not found', 404);
    }

    if (req.user.store_id && product.store_id && product.store_id !== req.user.store_id) {
      throw new AppError('Product not found', 404);
    }

    const updatedProduct = Product.update(id, req.body);

    res.json({
      success: true,
      message: 'Product updated successfully',
      data: updatedProduct
    });
  } catch (error) {
    next(error);
  }
};

export const deleteProduct = (req, res, next) => {
  try {
    const { id } = req.params;
    const product = Product.findById(id);

    if (!product) {
      throw new AppError('Product not found', 404);
    }

    if (req.user.store_id && product.store_id && product.store_id !== req.user.store_id) {
      throw new AppError('Product not found', 404);
    }

    Product.delete(id);

    res.json({
      success: true,
      message: 'Product deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

export const getLowStockProducts = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const products = Product.getLowStockProducts(req.user.store_id, limit);

    res.json({
      success: true,
      data: products
    });
  } catch (error) {
    next(error);
  }
};

export const getExpiryAlerts = (req, res, next) => {
  try {
    const daysThreshold = parseInt(req.query.days) || 30;
    const limit = parseInt(req.query.limit) || 50;
    const products = Product.getExpiryAlerts(req.user.store_id, daysThreshold, limit);

    res.json({
      success: true,
      data: products
    });
  } catch (error) {
    next(error);
  }
};

export const updateStock = (req, res, next) => {
  try {
    const { id } = req.params;
    const { quantity, reason, notes } = req.body;

    if (quantity === undefined) {
      throw new AppError('Quantity is required', 400);
    }

    const validReasons = ['purchase', 'sale', 'sale_return', 'manual_adjustment', 'damage', 'count', 'other'];
    const adjustmentReason = reason || 'manual_adjustment';

    if (!validReasons.includes(adjustmentReason)) {
      throw new AppError(`Invalid reason. Must be one of: ${validReasons.join(', ')}`, 400);
    }

    const product = Product.findById(id);
    if (!product) {
      throw new AppError('Product not found', 404);
    }

    if (req.user.store_id && product.store_id && product.store_id !== req.user.store_id) {
      throw new AppError('Product not found', 404);
    }

    const prevQty = product.quantity_in_stock;
    Product.setStock(id, quantity, adjustmentReason);
    const newQty = quantity;
    const quantityChange = newQty - prevQty;

    if (quantityChange !== 0) {
      StockAdjustment.log({
        productId: id,
        quantityChange,
        previousQuantity: prevQty,
        newQuantity: newQty,
        reason: adjustmentReason,
        notes: notes || null,
        adjustedBy: req.user.userId,
        storeId: req.user.store_id
      });
    }

    const updatedProduct = Product.findById(id);

    res.json({
      success: true,
      message: 'Product stock updated successfully',
      data: updatedProduct
    });
  } catch (error) {
    next(error);
  }
};
