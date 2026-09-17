import { Search } from '../models/Search.js';
import { getUserPermissions } from '../models/Role.js';

export const globalSearch = (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (q.length < 1) {
      return res.json({ success: true, data: { products: [], categories: [], suppliers: [], users: [] } });
    }

    // Users are only searchable by callers holding users:read, and results are
    // scoped to the caller's store. Non-admins never receive other users'
    // email addresses even when they can read usernames.
    const legacyRole = req.user.role;
    let canReadUsers = legacyRole === 'admin';
    let includeEmails = legacyRole === 'admin';
    if (!canReadUsers) {
      if (!req.user.permissions) {
        req.user.permissions = new Set(getUserPermissions(req.user.userId, legacyRole));
      }
      canReadUsers = req.user.permissions.has('users:read');
    }

    const results = Search.global(q, {
      storeId: req.user.store_id || null,
      canReadUsers,
      includeEmails
    });
    res.json({ success: true, data: results });
  } catch (error) {
    next(error);
  }
};