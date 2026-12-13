// Machine-readable route → permission intent map, used by rbac.matrix.test.js.
//
// The test introspects the actual Express routers and REQUIRES every registered
// route to appear here exactly once (keys not present here fail the matrix, and
// dead entries here fail too). `perms` use requirePermission's ANY-of
// semantics: an empty array marks an authenticate-only route that must never
// return 403. Routes in PUBLIC_ROUTES are excluded (no authentication at all).

export const PUBLIC_ROUTES = new Set([
  'POST /api/auth/register',
  'POST /api/auth/login',
  'POST /api/users/register',
  'POST /api/users/login',
]);

export const ROUTE_PERMISSIONS = {
  // ── /api/auth ────────────────────────────────────────────────────────────
  'GET /api/auth/me': [],
  // ── /api/users ───────────────────────────────────────────────────────────
  'GET /api/users/profile': [],
  'GET /api/users': ['users:read'],
  'DELETE /api/users/:id': ['users:delete'],
  'POST /api/users': ['users:create'],
  'PUT /api/users/:id/role': ['users:update'],
  'PUT /api/users/:id/store': ['users:update'],
  // ── /api/roles ───────────────────────────────────────────────────────────
  'GET /api/roles/permissions': ['roles:read'],
  'GET /api/roles': ['roles:read', 'roles:update'],
  'GET /api/roles/:id': ['roles:read', 'roles:update'],
  'POST /api/roles': ['roles:update'],
  'PUT /api/roles/:id': ['roles:update'],
  'DELETE /api/roles/:id': ['roles:update'],
  // ── /api/stores ──────────────────────────────────────────────────────────
  'GET /api/stores/active': ['stores:read'],
  'GET /api/stores': ['stores:read'],
  'GET /api/stores/:id': ['stores:read'],
  'POST /api/stores': ['stores:create'],
  'PUT /api/stores/:id': ['stores:update'],
  'DELETE /api/stores/:id': ['stores:delete'],
  // ── /api/transfers ───────────────────────────────────────────────────────
  // GETs stay authenticate-only: cross-store visibility is already prevented
  // at the data layer (404 for unrelated stores), so no 403 is expected.
  'GET /api/transfers': [],
  'GET /api/transfers/:id': [],
  'POST /api/transfers': ['stores:transfer'],
  // ── /api/search ──────────────────────────────────────────────────────────
  'GET /api/search': ['products:read'],
  // ── /api/products ────────────────────────────────────────────────────────
  'GET /api/products': ['products:read'],
  'GET /api/products/low-stock': ['products:read'],
  'GET /api/products/expiry-alerts': ['products:read'],
  'GET /api/products/barcode/:barcode': ['products:read'],
  'GET /api/products/:id': ['products:read'],
  'POST /api/products': ['products:create'],
  'PUT /api/products/:id': ['products:update'],
  'DELETE /api/products/:id': ['products:delete'],
  'PATCH /api/products/:id/stock': ['products:adjust-stock'],
  // ── /api/categories ──────────────────────────────────────────────────────
  'GET /api/categories': ['categories:read'],
  'GET /api/categories/:id': ['categories:read'],
  'POST /api/categories': ['categories:create'],
  'PUT /api/categories/:id': ['categories:update'],
  'DELETE /api/categories/:id': ['categories:delete'],
  // ── /api/suppliers ───────────────────────────────────────────────────────
  'GET /api/suppliers': ['suppliers:read'],
  'GET /api/suppliers/:id': ['suppliers:read'],
  'POST /api/suppliers': ['suppliers:create'],
  'PUT /api/suppliers/:id': ['suppliers:update'],
  'DELETE /api/suppliers/:id': ['suppliers:delete'],
  // ── /api/purchases ───────────────────────────────────────────────────────
  'GET /api/purchases/total-by-range': ['purchases:read'],
  'GET /api/purchases': ['purchases:read'],
  'GET /api/purchases/number/:purchaseNumber': ['purchases:read'],
  'GET /api/purchases/:id': ['purchases:read'],
  'POST /api/purchases': ['purchases:create'],
  'PUT /api/purchases/:id': ['purchases:update'],
  'DELETE /api/purchases/:id': ['purchases:delete'],
  // ── /api/sales ───────────────────────────────────────────────────────────
  'GET /api/sales/total-by-range': ['sales:read'],
  'GET /api/sales/top-selling': ['sales:read'],
  'GET /api/sales/reconciliation': ['sales:read', 'reconciliations:read'],
  'GET /api/sales': ['sales:read'],
  'GET /api/sales/invoice/:invoiceNumber': ['sales:read'],
  'GET /api/sales/:id': ['sales:read'],
  'POST /api/sales': ['sales:create'],
  'DELETE /api/sales/:id': ['sales:delete'],
  // ── /api/refunds ─────────────────────────────────────────────────────────
  'GET /api/refunds/total-by-range': ['refunds:read'],
  'GET /api/refunds/sale/:saleId': ['refunds:read'],
  'GET /api/refunds/sale/:saleId/refundable': ['refunds:read'],
  'GET /api/refunds': ['refunds:read'],
  'GET /api/refunds/:id': ['refunds:read'],
  'POST /api/refunds': ['refunds:create'],
  // ── /api/stock-adjustments ───────────────────────────────────────────────
  'GET /api/stock-adjustments/product/:productId': ['stock-adjustments:read'],
  'GET /api/stock-adjustments': ['stock-adjustments:read'],
  // ── /api/reports ─────────────────────────────────────────────────────────
  'GET /api/reports/dashboard/summary': ['reports:read'],
  'GET /api/reports/sales/daily': ['reports:read'],
  'GET /api/reports/sales/weekly': ['reports:read'],
  'GET /api/reports/sales/monthly': ['reports:read'],
  'GET /api/reports/sales/by-category': ['reports:read'],
  'GET /api/reports/sales/by-user': ['reports:read'],
  'GET /api/reports/inventory/stock-value': ['reports:read'],
  'GET /api/reports/inventory/low-stock': ['reports:read'],
  'GET /api/reports/inventory/expiry-alert': ['reports:read'],
  'GET /api/reports/inventory/expired': ['reports:read'],
  'GET /api/reports/supplier/performance': ['reports:read'],
  'GET /api/reports/low-stock-po-suggestions': ['reports:po-suggestions', 'reports:read'],
  'GET /api/reports/forecast': ['reports:forecast', 'reports:read'],
  'GET /api/reports/product-demand-forecast': ['reports:forecast', 'reports:read'],
  'GET /api/reports/expiry-check-logs': ['reports:read'],
  'GET /api/reports/anomalies': ['reports:anomalies'],
  // ── /api/whatsapp ──────────────────────────────────────────────────────────
  'GET /api/whatsapp/status': [],
  'POST /api/whatsapp/send': ['whatsapp:send'],
  'POST /api/whatsapp/invoice/:saleId': ['whatsapp:send'],
  'POST /api/whatsapp/low-stock-alert': ['whatsapp:send'],
  'GET /api/whatsapp/webhook': [],
  'POST /api/whatsapp/webhook': [],
  // ── /api/ai ────────────────────────────────────────────────────────────────
  'POST /api/ai/query': ['reports:read'],
  // ── /api/reconciliations ─────────────────────────────────────────────────
  'GET /api/reconciliations': ['reconciliations:read'],
  'POST /api/reconciliations': ['reconciliations:create'],
};