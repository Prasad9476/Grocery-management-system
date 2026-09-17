import { Category } from '../models/Category.js';
import { AppError } from '../middleware/errorHandler.js';
import { isPlaceholderName } from '../utils/helpers.js';
import { validationResult } from 'express-validator';

export const createCategory = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { name, description } = req.body;

    if (isPlaceholderName(name)) {
      throw new AppError('Category name is invalid', 400);
    }

    // Check if category already exists
    if (Category.findByName(name)) {
      throw new AppError('Category already exists', 400);
    }

    const category = Category.create(name, description);

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: category
    });
  } catch (error) {
    next(error);
  }
};

export const getCategory = (req, res, next) => {
  try {
    const { id } = req.params;
    const category = Category.findById(id);

    if (!category) {
      throw new AppError('Category not found', 404);
    }

    res.json({
      success: true,
      data: category
    });
  } catch (error) {
    next(error);
  }
};

export const getAllCategories = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const withCount = req.query.withCount === 'true';

    const categories = withCount
      ? Category.getWithProductCount(limit, offset)
      : Category.getAll(limit, offset);
    const total = Category.count();

    res.json({
      success: true,
      data: categories,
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

export const updateCategory = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { id } = req.params;
    const { name, description } = req.body;

    const category = Category.findById(id);
    if (!category) {
      throw new AppError('Category not found', 404);
    }

    // Check if new name already exists (if name is being changed)
    if (name && name !== category.name && Category.findByName(name)) {
      throw new AppError('Category name already exists', 400);
    }

    const updatedCategory = Category.update(id, name, description);

    res.json({
      success: true,
      message: 'Category updated successfully',
      data: updatedCategory
    });
  } catch (error) {
    next(error);
  }
};

export const deleteCategory = (req, res, next) => {
  try {
    const { id } = req.params;
    const category = Category.findById(id);

    if (!category) {
      throw new AppError('Category not found', 404);
    }

    const result = Category.delete(id);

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
