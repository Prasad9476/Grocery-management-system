import db from '../config/database.js';
import { AppError } from './errorHandler.js';

// Stripe-style idempotency on money-moving endpoints. A client supplies an
// `Idempotency-Key` header; the first request for a key records it with the
// created document (uniquely constrained at the DB layer), and every later
// request with the same key replies with the ORIGINAL stored result instead of
// creating a duplicate. Without this, a flaky network retry or a double-tap on
// the POS screen would book two sales / two refunds / two transfers.

const KEY_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

const ACTOR_COLUMN = {
  sales: 'created_by',
  refunds: 'processed_by',
  transfers: 'transferred_by',
};

const lookup = (table, key, actor) => {
  const actorCol = ACTOR_COLUMN[table];
  if (!actorCol) throw new AppError(`Unknown idempotency table "${table}"`, 500);
  return db.prepare(
    `SELECT * FROM ${table} WHERE idempotency_key = ? AND ${actorCol} = ?`
  ).get(key, actor);
};

export { lookup as findByIdempotencyKey };

// Middleware factory. `buildReplay(row)` maps the stored row to the response
// shape the route would have returned on first creation.
export const idempotency = ({ table, buildReplay }) => {
  return (req, res, next) => {
    try {
      const key = req.headers['idempotency-key'];
      if (key === undefined) return next();

      if (!KEY_PATTERN.test(key)) {
        return next(
          new AppError('Invalid Idempotency-Key header — use 8-128 chars [A-Za-z0-9_-]', 400)
        );
      }

      const existing = lookup(table, key, req.user.userId);
      if (existing) {
        return res.status(200).json({
          success: true,
          message: 'Replayed previously processed request — no duplicate created',
          replay: true,
          data: buildReplay(existing),
        });
      }

      req.idempotencyKey = key;
      return next();
    } catch (error) {
      return next(error);
    }
  };
};