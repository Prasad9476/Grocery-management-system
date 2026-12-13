import { verifyToken } from '../utils/jwt.js';
import { AppError } from './errorHandler.js';
import { User } from '../models/User.js';
import { getUserPermissions, getUserRoleNames } from '../models/Role.js';

export const authenticate = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      throw new AppError('No token provided', 401);
    }

    const decoded = verifyToken(token);

    if (!decoded) {
      throw new AppError('Invalid or expired token', 401);
    }

    req.user = decoded;

    // Backfill store_id for tokens minted before multi-store support and reject
    // deactivated users so a deleted account can no longer authenticate.
    const user = User.findById(req.user.userId);
    if (!user) {
      throw new AppError('User not found', 401);
    }
    if (!user.is_active) {
      throw new AppError('Account is deactivated', 401);
    }
    if (!req.user.store_id) {
      req.user.store_id = user.store_id || null;
      req.user.role = user.role || req.user.role;
    }

    // Store switching: a client-side "active store" (X-Store-Id header) may
    // override the token's store_id for administrators only. Staff users stay
    // locked to their assigned store (checked server-side from DB truth).
    // Store ids are UUIDs (never numeric), so the header is used verbatim.
    const headerStoreId = req.headers['x-store-id'];
    if (headerStoreId) {
      const role = req.user.role ? String(req.user.role) : null;
      if (role === 'admin') {
        req.user.store_id = headerStoreId;
      } else {
        const user = User.findById(req.user.userId);
        if (user && user.store_id === headerStoreId) {
          req.user.store_id = headerStoreId;
        }
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};

// Legacy role-name gate (admin vs staff). Kept for back-compat — new code
// should prefer requirePermission + a resource-level permission check.
export const authorize = (...roles) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        throw new AppError('User not authenticated', 401);
      }

      if (!roles.includes(req.user.role)) {
        throw new AppError('You do not have permission to access this resource', 403);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// RBAC: allow access when the user holds ANY of the named permissions.
// A user's permission set = union of their user_roles assignments plus the
// permission set mapped from their legacy `role` column. Admin implicitly
// holds every permission. Results are cached per request on req.user.
export const requirePermission = (...permissionNames) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        throw new AppError('User not authenticated', 401);
      }

      const userId = req.user.userId;
      const legacyRole = req.user.role;

      if (legacyRole === 'admin') return next(); // admin is omnipotent

      if (!req.user.permissions) {
        req.user.permissions = new Set(getUserPermissions(userId, legacyRole));
        req.user.roleNames = getUserRoleNames(userId, legacyRole);
      }

      const hasAny = permissionNames.some(p => req.user.permissions.has(p));
      if (!hasAny) {
        throw new AppError('You do not have permission to access this resource', 403);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};
