import { Reports } from '../models/Reports.js';
import db from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';

const storeOf = (req) => req.user?.store_id || null;

export const getDashboardSummary = (req, res, next) => {
  try {
    const startDate = req.query.startDate || new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0];
    const endDate = req.query.endDate || new Date().toISOString().split('T')[0];

    const summary = Reports.getDashboardSummary(startDate, endDate, storeOf(req));

    res.json({
      success: true,
      data: summary
    });
  } catch (error) {
    next(error);
  }
};

export const getDailySalesReport = (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const report = Reports.getDailySalesReport(days, storeOf(req));

    res.json({
      success: true,
      data: {
        period: `Last ${days} days`,
        report
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getWeeklySalesReport = (req, res, next) => {
  try {
    const weeks = parseInt(req.query.weeks) || 12;
    const report = Reports.getWeeklySalesReport(weeks, storeOf(req));

    res.json({
      success: true,
      data: {
        period: `Last ${weeks} weeks`,
        report
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getMonthlySalesReport = (req, res, next) => {
  try {
    const months = parseInt(req.query.months) || 12;
    const report = Reports.getMonthlySalesReport(months, storeOf(req));

    res.json({
      success: true,
      data: {
        period: `Last ${months} months`,
        report
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getStockValueReport = (req, res, next) => {
  try {
    const report = Reports.getStockValueReport(storeOf(req));

    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    next(error);
  }
};

export const getLowStockReport = (req, res, next) => {
  try {
    const report = Reports.getLowStockReport(storeOf(req));

    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    next(error);
  }
};

export const getExpiryReport = (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const report = Reports.getExpiryReport(storeOf(req), days);

    res.json({
      success: true,
      data: {
        threshold: `Next ${days} days`,
        report
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getExpiredProductsReport = (req, res, next) => {
  try {
    const report = Reports.getExpiredProductsReport(storeOf(req));

    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    next(error);
  }
};

export const getSupplierPerformanceReport = (req, res, next) => {
  try {
    const report = Reports.getSupplierPerformanceReport(storeOf(req));

    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    next(error);
  }
};

export const getCategorySalesReport = (req, res, next) => {
  try {
    const startDate = req.query.startDate;
    const endDate = req.query.endDate;

    if (!startDate || !endDate) {
      throw new AppError('startDate and endDate are required', 400);
    }

    const report = Reports.getCategorySalesReport(startDate, endDate, storeOf(req));

    res.json({
      success: true,
      data: {
        period: { startDate, endDate },
        report
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getUserSalesReport = (req, res, next) => {
  try {
    const startDate = req.query.startDate;
    const endDate = req.query.endDate;

    if (!startDate || !endDate) {
      throw new AppError('startDate and endDate are required', 400);
    }

    const report = Reports.getUserSalesReport(startDate, endDate, storeOf(req));

    res.json({
      success: true,
      data: {
        period: { startDate, endDate },
        report
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getLowStockPOSuggestions = (req, res, next) => {
  try {
    const suggestions = Reports.getLowStockPOSuggestions(storeOf(req));

    res.json({
      success: true,
      data: suggestions
    });
  } catch (error) {
    next(error);
  }
};

export const getSalesForecast = (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const historyDays = parseInt(req.query.historyDays) || 30;
    const forecast = Reports.getSalesForecast(days, historyDays, storeOf(req));

    res.json({
      success: true,
      data: forecast
    });
  } catch (error) {
    next(error);
  }
};

export const getProductDemandForecast = (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const historyDays = parseInt(req.query.historyDays) || 30;
    const forecast = Reports.getProductDemandForecast(days, historyDays, storeOf(req));

    res.json({
      success: true,
      data: forecast
    });
  } catch (error) {
    next(error);
  }
};

export const getExpiryCheckLogs = (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const storeId = storeOf(req);
    const logs = db.prepare(`
      SELECT * FROM expiry_check_logs
      WHERE (? IS NULL OR store_id = ? OR store_id IS NULL)
      ORDER BY fired_at DESC
      LIMIT ?
    `).all(storeId, storeId, limit);

    res.json({
      success: true,
      data: logs
    });
  } catch (error) {
    next(error);
  }
};