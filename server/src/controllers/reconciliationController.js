import { Reconciliation } from '../models/Reconciliation.js';
import { AppError } from '../middleware/errorHandler.js';
import { validationResult } from 'express-validator';

export const createReconciliation = (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new AppError('Validation failed', 400);
    }

    const {
      shiftDate,
      cashierId,
      expectedCash = 0, expectedCard = 0, expectedUpi = 0,
      countedCash = 0,  countedCard = 0,  countedUpi = 0,
      notes
    } = req.body;

    if (!shiftDate) {
      throw new AppError('shiftDate is required', 400);
    }

    // Round to 2 decimal places before storage to prevent floating-point
    // drift from accumulating in future aggregate queries across many rows.
    const round2 = (v) => Math.round((parseFloat(v) || 0) * 100) / 100;

    const ec = round2(expectedCash);
    const eCard = round2(expectedCard);
    const eu = round2(expectedUpi);
    const cc = round2(countedCash);
    const cCard = round2(countedCard);
    const cu = round2(countedUpi);

    const totalCounted = cc + cCard + cu;
    const totalExpected = ec + eCard + eu;
    const varianceTotal = round2(totalCounted - totalExpected);

    // req.user.userId matches the JWT payload field set by the auth middleware
    // (confirmed by cross-referencing refundController.js pattern).
    const record = Reconciliation.create({
      shiftDate,
      cashierId: cashierId || null,
      expectedCash: ec,
      expectedCard: eCard,
      expectedUpi: eu,
      countedCash: cc,
      countedCard: cCard,
      countedUpi: cu,
      varianceTotal,
      notes: notes || null,
      createdBy: req.user.userId,
      storeId: req.user.store_id
    });

    res.status(201).json({
      success: true,
      message: 'Reconciliation saved successfully',
      data: record
    });
  } catch (error) {
    next(error);
  }
};

export const getAllReconciliations = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const filters = {
      storeId: req.user.store_id,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      cashierId: req.query.cashierId,
      createdBy: req.query.createdBy
    };

    const records = Reconciliation.getAll(filters, limit, offset);
    const total = Reconciliation.count(filters);

    res.json({
      success: true,
      data: records,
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
