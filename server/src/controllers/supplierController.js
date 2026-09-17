import { Supplier } from '../models/Supplier.js';
import db from '../config/database.js';
import { buildFtsQuery } from '../utils/search.js';
import { AppError } from '../middleware/errorHandler.js';
import { isPlaceholderName } from '../utils/helpers.js';
import { validationResult } from 'express-validator';

export const createSupplier = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { name, contactPerson, phone, email, address } = req.body;

    if (isPlaceholderName(name)) {
      throw new AppError('Supplier name is invalid', 400);
    }

    // Check if supplier already exists
    if (Supplier.findByName(name)) {
      throw new AppError('Supplier already exists', 400);
    }

    const supplier = Supplier.create(name, contactPerson, phone, email, address);

    res.status(201).json({
      success: true,
      message: 'Supplier created successfully',
      data: supplier
    });
  } catch (error) {
    next(error);
  }
};

export const getSupplier = (req, res, next) => {
  try {
    const { id } = req.params;
    const supplier = Supplier.findById(id);

    if (!supplier) {
      throw new AppError('Supplier not found', 404);
    }

    res.json({
      success: true,
      data: supplier
    });
  } catch (error) {
    next(error);
  }
};

export const getAllSuppliers = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const withCount = req.query.withCount === 'true';
    const search = req.query.search;

    let suppliers, total;

    if (search) {
      suppliers = Supplier.search(search, limit, offset);
      const countStmt = db.prepare(`
        SELECT COUNT(*) as count FROM suppliers
        WHERE rowid IN (SELECT rowid FROM suppliers_fts WHERE suppliers_fts MATCH ?)
      `);
      const ftsQuery = buildFtsQuery(search);
      total = countStmt.get(ftsQuery).count;
    } else {
      suppliers = withCount
        ? Supplier.getWithProductCount(limit, offset)
        : Supplier.getAll(limit, offset);
      total = Supplier.count();
    }

    res.json({
      success: true,
      data: suppliers,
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

export const updateSupplier = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { id } = req.params;
    const { name, contactPerson, phone, email, address } = req.body;

    const supplier = Supplier.findById(id);
    if (!supplier) {
      throw new AppError('Supplier not found', 404);
    }

    // Check if new name already exists (if name is being changed)
    if (name && name !== supplier.name && Supplier.findByName(name)) {
      throw new AppError('Supplier name already exists', 400);
    }

    const updatedSupplier = Supplier.update(id, name, contactPerson, phone, email, address);

    res.json({
      success: true,
      message: 'Supplier updated successfully',
      data: updatedSupplier
    });
  } catch (error) {
    next(error);
  }
};

export const deleteSupplier = (req, res, next) => {
  try {
    const { id } = req.params;
    const supplier = Supplier.findById(id);

    if (!supplier) {
      throw new AppError('Supplier not found', 404);
    }

    const result = Supplier.delete(id);

    if (!result.success) {
      throw new AppError(result.message, 400);
    }

    res.json({
      success: true,
      message: result.message
    });
  } catch (error) {
    next(error);
  }
};
