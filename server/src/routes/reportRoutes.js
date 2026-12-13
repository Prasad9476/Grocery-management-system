import express from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as reportController from '../controllers/reportController.js';
import { getAnomalyReport } from '../controllers/anomalyController.js';

const router = express.Router();

// All routes require authentication + reports:read (or a more specific permission)
router.get('/dashboard/summary', authenticate, requirePermission('reports:read'), reportController.getDashboardSummary);
router.get('/sales/daily', authenticate, requirePermission('reports:read'), reportController.getDailySalesReport);
router.get('/sales/weekly', authenticate, requirePermission('reports:read'), reportController.getWeeklySalesReport);
router.get('/sales/monthly', authenticate, requirePermission('reports:read'), reportController.getMonthlySalesReport);
router.get('/sales/by-category', authenticate, requirePermission('reports:read'), reportController.getCategorySalesReport);
router.get('/sales/by-user', authenticate, requirePermission('reports:read'), reportController.getUserSalesReport);
router.get('/inventory/stock-value', authenticate, requirePermission('reports:read'), reportController.getStockValueReport);
router.get('/inventory/low-stock', authenticate, requirePermission('reports:read'), reportController.getLowStockReport);
router.get('/inventory/expiry-alert', authenticate, requirePermission('reports:read'), reportController.getExpiryReport);
router.get('/inventory/expired', authenticate, requirePermission('reports:read'), reportController.getExpiredProductsReport);
router.get('/supplier/performance', authenticate, requirePermission('reports:read'), reportController.getSupplierPerformanceReport);
router.get('/low-stock-po-suggestions', authenticate, requirePermission('reports:po-suggestions', 'reports:read'), reportController.getLowStockPOSuggestions);
router.get('/forecast', authenticate, requirePermission('reports:forecast', 'reports:read'), reportController.getSalesForecast);
router.get('/product-demand-forecast', authenticate, requirePermission('reports:forecast', 'reports:read'), reportController.getProductDemandForecast);
router.get('/expiry-check-logs', authenticate, requirePermission('reports:read'), reportController.getExpiryCheckLogs);
router.get('/anomalies', authenticate, requirePermission('reports:anomalies'), getAnomalyReport);

export default router;
