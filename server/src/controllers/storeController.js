import { Store } from '../models/Store.js';
import { AppError } from '../middleware/errorHandler.js';
import { isPlaceholderName } from '../utils/helpers.js';
import { validationResult } from 'express-validator';

export const createStore = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { name, address, phone } = req.body;

    if (isPlaceholderName(name)) {
      throw new AppError('Store name is invalid', 400);
    }

    if (Store.findByName(name)) {
      throw new AppError('Store with this name already exists', 400);
    }

    const store = Store.create(name, address, phone);

    res.status(201).json({
      success: true,
      message: 'Store created successfully',
      data: store
    });
  } catch (error) {
    next(error);
  }
};

export const getStore = (req, res, next) => {
  try {
    const { id } = req.params;
    const store = Store.findById(id);
    if (!store) throw new AppError('Store not found', 404);
    res.json({ success: true, data: store });
  } catch (error) {
    next(error);
  }
};

export const getAllStores = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const stores = Store.getAll(limit, offset);
    const total = Store.count();
    res.json({
      success: true,
      data: stores,
      pagination: { limit, offset, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    next(error);
  }
};

export const getActiveStores = (req, res, next) => {
  try {
    const stores = Store.getActive();
    res.json({ success: true, data: stores });
  } catch (error) {
    next(error);
  }
};

export const updateStore = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { id } = req.params;
    const store = Store.findById(id);
    if (!store) throw new AppError('Store not found', 404);

    const { name, address, phone, isActive } = req.body;

    if (name && name !== store.name && Store.findByName(name)) {
      throw new AppError('Store name already exists', 400);
    }

    const updated = Store.update(id, { name, address, phone, isActive });
    res.json({ success: true, message: 'Store updated successfully', data: updated });
  } catch (error) {
    next(error);
  }
};

export const deleteStore = (req, res, next) => {
  try {
    const { id } = req.params;
    const store = Store.findById(id);
    if (!store) throw new AppError('Store not found', 404);

    const result = Store.delete(id);
    if (!result.success) throw new AppError(result.message, 400);

    res.json({ success: true, message: result.message });
  } catch (error) {
    next(error);
  }
};
