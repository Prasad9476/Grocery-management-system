import { AiQuery } from '../models/AiQuery.js';
import { AppError } from '../middleware/errorHandler.js';

export const ask = (req, res, next) => {
  try {
    const { q } = req.body;
    if (!q || typeof q !== 'string' || !q.trim()) {
      throw new AppError('q (question) is required', 400);
    }
    const result = AiQuery.ask(q, req);
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};
