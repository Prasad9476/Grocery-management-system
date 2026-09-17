import { Anomalies } from '../models/Anomalies.js';
import { AppError } from '../middleware/errorHandler.js';

// GET /api/reports/anomalies?startDate=&endDate=
// Flags statistical outliers in refunds, reconciliations and manual stock
// adjustments over the requested window. Requires reports:anomalies.
export const getAnomalyReport = (req, res, next) => {
  try {
    const { startDate, endDate, zThreshold, minSamples } = req.query;

    if (!startDate || !endDate) {
      throw new AppError('startDate and endDate are required', 400);
    }

    const report = Anomalies.detect({
      startDate,
      endDate,
      storeId: req.user.store_id,
      zThreshold: zThreshold ? parseFloat(zThreshold) : 3,
      minSamples: minSamples ? parseInt(minSamples, 10) : 3,
    });

    res.json({ success: true, data: report });
  } catch (error) {
    next(error);
  }
};