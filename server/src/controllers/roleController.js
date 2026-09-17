import { Role, Permission } from '../models/Role.js';
import { AppError } from '../middleware/errorHandler.js';
import { validationResult } from 'express-validator';

export const getAllRoles = (req, res, next) => {
  try {
    const roles = Role.getAll();
    res.json({ success: true, data: roles });
  } catch (error) {
    next(error);
  }
};

export const getRole = (req, res, next) => {
  try {
    const { id } = req.params;
    const role = Role.findById(id);
    if (!role) throw new AppError('Role not found', 404);
    res.json({
      success: true,
      data: { ...role, permissions: Role.getPermissions(id) }
    });
  } catch (error) {
    next(error);
  }
};

export const getAllPermissions = (req, res, next) => {
  try {
    res.json({ success: true, data: Permission.getGroups() });
  } catch (error) {
    next(error);
  }
};

export const createRole = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) throw new AppError('Validation failed', 400);

    const { name, description, permissions } = req.body;
    if (Role.findByName(name)) throw new AppError('Role name already exists', 400);

    const role = Role.create(name, description);
    const permissionIds = Array.isArray(permissions) ? permissions.filter(Boolean) : [];
    Role.setPermissions(role.id, permissionIds);

    res.status(201).json({
      success: true,
      message: 'Role created successfully',
      data: { ...role, permissions: Role.getPermissions(role.id) }
    });
  } catch (error) {
    next(error);
  }
};

export const updateRole = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) throw new AppError('Validation failed', 400);

    const { id } = req.params;
    const role = Role.findById(id);
    if (!role) throw new AppError('Role not found', 404);

    const { name, description, permissions } = req.body;

    if (name && name !== role.name && Role.findByName(name)) {
      throw new AppError('Role name already exists', 400);
    }

    const updated = Role.update(id, { name, description });
    if (Array.isArray(permissions)) {
      Role.setPermissions(id, permissions.filter(Boolean));
    }

    res.json({
      success: true,
      message: 'Role updated successfully',
      data: { ...updated, permissions: Role.getPermissions(id) }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteRole = (req, res, next) => {
  try {
    const { id } = req.params;
    const role = Role.findById(id);
    if (!role) throw new AppError('Role not found', 404);

    const result = Role.delete(id);
    if (!result.success) throw new AppError(result.message, 400);

    res.json({ success: true, message: result.message });
  } catch (error) {
    next(error);
  }
};