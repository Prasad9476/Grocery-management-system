import { User } from '../models/User.js';
import { getUserPermissions, getUserRoleNames } from '../models/Role.js';
import { hashPassword, comparePassword } from '../utils/password.js';
import { generateToken } from '../utils/jwt.js';
import { AppError } from '../middleware/errorHandler.js';
import { validationResult } from 'express-validator';
import db from '../config/database.js';

export const register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { username, email, password } = req.body;

    // Check if user already exists
    if (User.findByUsername(username)) {
      throw new AppError('Username already exists', 400);
    }
    if (User.findByEmail(email)) {
      throw new AppError('Email already exists', 400);
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Always create as 'staff' — role cannot be escalated via public register
    const user = User.create(username, email, hashedPassword, 'staff');

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        store_id: user.store_id,
        store_name: user.store_name
      }
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { email, password } = req.body;

    // Find user by email
    const user = User.findByEmail(email);
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    // Compare password
    const isValidPassword = await comparePassword(password, user.password);
    if (!isValidPassword) {
      throw new AppError('Invalid email or password', 401);
    }

    // Generate token — include the user's store for multi-store scoping
    const token = generateToken(user.id, user.role, user.store_id);
    const permissions = getUserPermissions(user.id, user.role);
    const roleNames = getUserRoleNames(user.id, user.role);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        roleNames,
        permissions,
        store_id: user.store_id,
        store_name: user.store_name,
        token
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getProfile = (req, res, next) => {
  try {
    const user = User.findById(req.user.userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    const permissions = getUserPermissions(user.id, user.role);
    const roleNames = getUserRoleNames(user.id, user.role);

    res.json({
      success: true,
      data: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        roleNames,
        permissions,
        store_id: user.store_id,
        store_name: user.store_name,
        created_at: user.created_at
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getAllUsers = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    const users = User.getAll(limit, offset);
    const total = User.count();

    res.json({
      success: true,
      data: users,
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

export const deleteUser = (req, res, next) => {
  try {
    const { id } = req.params;

    const user = User.findById(id);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Prevent deleting own account
    if (req.user.userId === id) {
      throw new AppError('Cannot delete your own account', 400);
    }

    // Soft-deactivate instead of hard-delete so tokens are revoked and the
    // audit trail is preserved.
    User.deactivate(id);

    res.json({
      success: true,
      message: 'User deactivated successfully'
    });
  } catch (error) {
    next(error);
  }
};

// Admin-only: create a user with explicit role assignment
export const createUser = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const { username, email, password, role, storeId } = req.body;

    if (!['admin', 'staff'].includes(role)) {
      throw new AppError('Role must be admin or staff', 400);
    }

    if (User.findByUsername(username)) {
      throw new AppError('Username already exists', 400);
    }
    if (User.findByEmail(email)) {
      throw new AppError('Email already exists', 400);
    }

    const hashedPassword = await hashPassword(password);
    let user;
    const createUserTx = db.transaction(() => {
      user = User.create(username, email, hashedPassword, role, storeId);

      // Pin the role in the RBAC junction table too, so permission lookups work
      // even if the legacy `role` column is later dropped.
      const roleRow = db.prepare('SELECT id FROM roles WHERE name = ?').get(role);
      if (roleRow) {
        db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)')
          .run(user.id, roleRow.id);
      }
    });
    createUserTx.immediate();

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        store_id: user.store_id,
        store_name: user.store_name
      }
    });
  } catch (error) {
    next(error);
  }
};

// Admin-only: change a user's role (RBAC role assignment)
export const changeUserRole = (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    const user = User.findById(id);
    if (!user) throw new AppError('User not found', 404);

    if (!role || typeof role !== 'string') {
      throw new AppError('Role is required', 400);
    }

    const existingRole = db.prepare('SELECT id FROM roles WHERE name = ?').get(role);
    if (!existingRole) {
      throw new AppError('Unknown role', 400);
    }

    const changeRoleTx = db.transaction(() => {
      User.update(id, { role });
      db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)')
        .run(id, existingRole.id);
    });
    changeRoleTx.immediate();

    res.json({
      success: true,
      message: `Role changed to "${role}"`,
      data: User.findById(id)
    });
  } catch (error) {
    next(error);
  }
};

// Admin-only: move a user to a different store (multi-location support)
export const changeUserStore = (req, res, next) => {
  try {
    const { id } = req.params;
    const { storeId } = req.body;

    const user = User.findById(id);
    if (!user) throw new AppError('User not found', 404);

    if (!storeId || typeof storeId !== 'string') {
      throw new AppError('storeId is required', 400);
    }

    const store = db.prepare('SELECT id FROM stores WHERE id = ?').get(storeId);
    if (!store) throw new AppError('Store not found', 404);

    const updated = User.update(id, { storeId });
    res.json({
      success: true,
      message: `User reassigned to ${updated.store_name || 'store'}`,
      data: updated
    });
  } catch (error) {
    next(error);
  }
};
