import api from './api';

export const authService = {
  register: (username, email, password) =>
    api.post('/users/register', { username, email, password }),
  
  login: (email, password) =>
    api.post('/users/login', { email, password }),
  
  getProfile: () => api.get('/users/profile'),
  
  getAllUsers: (limit = 50, offset = 0) =>
    api.get('/users', { params: { limit, offset } }),
  
  createUser: (username, email, password, role) =>
    api.post('/users', { username, email, password, role }),
  
  deleteUser: (id) => api.delete(`/users/${id}`)
};

export const productService = {
  createProduct: (data) => api.post('/products', data),
  
  getProducts: (filters = {}) => api.get('/products', { params: filters }),
  
  getProduct: (id) => api.get(`/products/${id}`),
  
  getProductByBarcode: (barcode) => api.get(`/products/barcode/${barcode}`),
  
  updateProduct: (id, data) => api.put(`/products/${id}`, data),
  
  deleteProduct: (id) => api.delete(`/products/${id}`),
  
  updateStock: (id, quantity) => api.patch(`/products/${id}/stock`, { quantity }),
  
  getLowStockProducts: (limit = 50) => api.get('/products/low-stock', { params: { limit } }),
  
  getExpiryAlerts: (days = 30, limit = 50) =>
    api.get('/products/expiry-alerts', { params: { days, limit } })
};

export const categoryService = {
  createCategory: (name, description) =>
    api.post('/categories', { name, description }),
  
  getCategories: (limit = 50, offset = 0, withCount = false) =>
    api.get('/categories', { params: { limit, offset, withCount } }),
  
  getCategory: (id) => api.get(`/categories/${id}`),
  
  updateCategory: (id, name, description) =>
    api.put(`/categories/${id}`, { name, description }),
  
  deleteCategory: (id) => api.delete(`/categories/${id}`)
};

export const supplierService = {
  createSupplier: (data) => api.post('/suppliers', data),
  
  getSuppliers: (filters = {}) => api.get('/suppliers', { params: filters }),
  
  getSupplier: (id) => api.get(`/suppliers/${id}`),
  
  updateSupplier: (id, data) => api.put(`/suppliers/${id}`, data),
  
  deleteSupplier: (id) => api.delete(`/suppliers/${id}`)
};

export const purchaseService = {
  createPurchase: (data) => api.post('/purchases', data),
  
  getPurchases: (filters = {}) => api.get('/purchases', { params: filters }),
  
  getPurchase: (id) => api.get(`/purchases/${id}`),
  
  getPurchaseByNumber: (purchaseNumber) =>
    api.get(`/purchases/number/${purchaseNumber}`),
  
  updatePurchase: (id, data) => api.put(`/purchases/${id}`, data),
  
  deletePurchase: (id) => api.delete(`/purchases/${id}`),
  
  getPurchaseTotalByDateRange: (startDate, endDate) =>
    api.get('/purchases/total-by-range', { params: { startDate, endDate } })
};

export const generateIdempotencyKey = (prefix = 'req') => {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).substring(2, 10);
  return `${prefix}_${ts}_${rand}`;
};

export const saleService = {
  createSale: (data, idempotencyKey) => {
    const key = idempotencyKey || generateIdempotencyKey('sale');
    return api.post('/sales', data, {
      headers: { 'Idempotency-Key': key }
    });
  },
  
  getSales: (filters = {}) => api.get('/sales', { params: filters }),
  
  getSale: (id) => api.get(`/sales/${id}`),
  
  getSaleByInvoiceNumber: (invoiceNumber) =>
    api.get(`/sales/invoice/${invoiceNumber}`),
  
  deleteSale: (id) => api.delete(`/sales/${id}`),
  
  getSalesTotalByDateRange: (startDate, endDate) =>
    api.get('/sales/total-by-range', { params: { startDate, endDate } }),
  
  getTopSellingProducts: (limit = 10, days = 30) =>
    api.get('/sales/top-selling', { params: { limit, days } }),

  getReconciliation: (startDate, endDate, createdBy = undefined) =>
    api.get('/sales/reconciliation', { params: { startDate, endDate, ...(createdBy ? { createdBy } : {}) } })
};

export const refundService = {
  createRefund: (data, idempotencyKey) => {
    const key = idempotencyKey || generateIdempotencyKey('refund');
    return api.post('/refunds', data, {
      headers: { 'Idempotency-Key': key }
    });
  },
  
  getRefunds: (filters = {}) => api.get('/refunds', { params: filters }),
  
  getRefund: (id) => api.get(`/refunds/${id}`),
  
  getRefundsBySale: (saleId) => api.get(`/refunds/sale/${saleId}`),
  
  getSaleRefundableItems: (saleId) =>
    api.get(`/refunds/sale/${saleId}/refundable`),
  
  getRefundTotalByDateRange: (startDate, endDate) =>
    api.get('/refunds/total-by-range', { params: { startDate, endDate } })
};

export const stockAdjustmentService = {
  getAll: (filters = {}) => api.get('/stock-adjustments', { params: filters }),
  
  getByProduct: (productId, limit = 50, offset = 0) =>
    api.get(`/stock-adjustments/product/${productId}`, { params: { limit, offset } })
};

export const reconciliationService = {
  createReconciliation: (payload) => api.post('/reconciliations', payload),

  getReconciliations: (filters = {}) =>
    api.get('/reconciliations', { params: filters })
};

export const storeService = {
  getActiveStores: () => api.get('/stores/active'),
  getStores: (filters = {}) => api.get('/stores', { params: filters }),
  getStore: (id) => api.get(`/stores/${id}`),
  createStore: (data) => api.post('/stores', data),
  updateStore: (id, data) => api.put(`/stores/${id}`, data),
  deleteStore: (id) => api.delete(`/stores/${id}`)
};

export const roleService = {
  getRoles: () => api.get('/roles'),
  getRole: (id) => api.get(`/roles/${id}`),
  createRole: (data) => api.post('/roles', data),
  updateRole: (id, data) => api.put(`/roles/${id}`, data),
  deleteRole: (id) => api.delete(`/roles/${id}`),
  getPermissions: () => api.get('/roles/permissions'),
  assignRole: (userId, role) => api.put(`/users/${userId}/role`, { role }),
  assignStore: (userId, storeId) => api.put(`/users/${userId}/store`, { storeId })
};

export const transferService = {
  getTransfers: (filters = {}) => api.get('/transfers', { params: filters }),
  getTransfer: (id) => api.get(`/transfers/${id}`),
  createTransfer: (data, idempotencyKey) => {
    const key = idempotencyKey || generateIdempotencyKey('transfer');
    return api.post('/transfers', data, {
      headers: { 'Idempotency-Key': key }
    });
  },
  deleteTransfer: (id) => api.delete(`/transfers/${id}`)
};

export const searchService = {
  globalSearch: (q) => api.get('/search', { params: { q } })
};

export const whatsappService = {
  getStatus: () => api.get('/whatsapp/status'),
  sendMessage: (to, message) => api.post('/whatsapp/send', { to, message }),
  sendInvoice: (saleId, to) => api.post(`/whatsapp/invoice/${saleId}`, { to }),
  sendLowStockAlert: (to) => api.post('/whatsapp/low-stock-alert', { to })
};

export const reportService = {
  getDashboardSummary: (startDate, endDate) =>
    api.get('/reports/dashboard/summary', { params: { startDate, endDate } }),
  
  getDailySalesReport: (days = 30) =>
    api.get('/reports/sales/daily', { params: { days } }),
  
  getWeeklySalesReport: (weeks = 12) =>
    api.get('/reports/sales/weekly', { params: { weeks } }),
  
  getMonthlySalesReport: (months = 12) =>
    api.get('/reports/sales/monthly', { params: { months } }),
  
  getCategorySalesReport: (startDate, endDate) =>
    api.get('/reports/sales/by-category', { params: { startDate, endDate } }),
  
  getUserSalesReport: (startDate, endDate) =>
    api.get('/reports/sales/by-user', { params: { startDate, endDate } }),
  
  getStockValueReport: () => api.get('/reports/inventory/stock-value'),
  
  getLowStockReport: () => api.get('/reports/inventory/low-stock'),
  
  getExpiryReport: (days = 30) =>
    api.get('/reports/inventory/expiry-alert', { params: { days } }),
  
  getExpiredProductsReport: () => api.get('/reports/inventory/expired'),
  
  getSupplierPerformanceReport: () =>
    api.get('/reports/supplier/performance'),

  getLowStockPOSuggestions: () =>
    api.get('/reports/low-stock-po-suggestions'),

  getSalesForecast: (days = 7, historyDays = 30) =>
    api.get('/reports/forecast', { params: { days, historyDays } }),

  getProductDemandForecast: (days = 7, historyDays = 30) =>
    api.get('/reports/product-demand-forecast', { params: { days, historyDays } }),

  getExpiryCheckLogs: (limit = 10) =>
    api.get('/reports/expiry-check-logs', { params: { limit } }),

  getAnomalyReport: (params = {}) =>
    api.get('/reports/anomalies', { params })
};

