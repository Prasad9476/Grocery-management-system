import { Reports } from './Reports.js';
import { Anomalies } from './Anomalies.js';
import { Sale } from './Sale.js';

// Deterministic natural-language query layer.
// existing report/anomaly/data APIs so a user can ask e.g. "show sales last 7
// days", "what is trending down", "low stock alert". No LLM key required;
// if AI_QUERY_LLM_ENABLED=true a future LLM hook can be wired here.

const DATE_RE = /(last|past)\s+(\d+)\s+(day|days|week|weeks|month|months)/i;
const TODAY_RE = /\b(today|yesterday)\b/i;
const THIS_RE = /\b(this\s+(day|week|month))\b/i;

const rangeFrom = (q) => {
  const m = q.match(DATE_RE);
  if (m) {
    const n = Number(m[2]);
    const unit = m[3];
    const days = unit.startsWith('week') ? n * 7 : unit.startsWith('month') ? n * 30 : n;
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days + 1);
    return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
  }
  const lower = q.toLowerCase();
  const today = new Date();
  if (lower.includes('yesterday')) {
    const d = new Date(today); d.setDate(d.getDate() - 1);
    const s = d.toISOString().slice(0, 10);
    return { startDate: s, endDate: s };
  }
  if (lower.includes('today')) {
    const s = today.toISOString().slice(0, 10);
    return { startDate: s, endDate: s };
  }
  return null;
};

const storeOf = (req) => req.user?.store_id || null;

export const AiQuery = {
  // Returns { intent, answer, data, chartSuggestion }.
  ask: (q, req) => {
    const query = String(q || '').trim();
    const lower = query.toLowerCase();
    const range = rangeFrom(query);

    // ── Sales / revenue ────────────────────────────────────────────────
    if (/(sales|revenue|income|taka|rupees|\b₹\b)/i.test(lower)) {
      if (/(top|best|popular)\s+(selling|products)/i.test(lower)) {
        const limit = 10;
        const days = range ? 30 : 30;
        const products = Sale.getTopSellingProducts(limit, days, storeOf(req));
        return {
          intent: 'top-selling-products',
          answer: `Top ${products.length} selling products over the last ${days} days:`,
          data: products,
          chart: 'bar'
        };
      }
      if (range) {
        const result = Sale.getTotalByDateRange(range.startDate, range.endDate, storeOf(req));
        return {
          intent: 'sales-by-range',
          answer: `Sales from ${range.startDate} to ${range.endDate}: ${fmt(result.total)} across ${result.count} transactions.`,
          data: result,
          chart: 'stat'
        };
      }
      // default last 30 days
      const end = new Date().toISOString().slice(0, 10);
      const start = new Date(); start.setDate(start.getDate() - 29);
      const result = Sale.getTotalByDateRange(start.toISOString().slice(0, 10), end, storeOf(req));
      return {
        intent: 'sales-by-range',
        answer: `Last 30 days sales: ${fmt(result.total)} across ${result.count} transactions.`,
        data: { ...result, startDate: start.toISOString().slice(0, 10), endDate: end },
        chart: 'stat'
      };
    }

    // ── Low stock / reorder ────────────────────────────────────────────
    if (/(low.?stock|reorder|purchase order|restock|running out)/i.test(lower)) {
      const suggestions = Reports.getLowStockPOSuggestions(storeOf(req));
      const count = suggestions.reduce((s, g) => s + g.items.length, 0);
      const cost = suggestions.reduce((s, g) => s + (g.total_cost || 0), 0);
      return {
        intent: 'low-stock',
        answer: count === 0
          ? 'No low-stock items — you are well stocked.'
          : `${count} low-stock items across ${suggestions.length} supplier(s), est. reorder cost ${fmt(cost)}.`,
          data: suggestions,
          chart: 'table'
        };
    }

    // ── Expiry ─────────────────────────────────────────────────────────
    if (/(expir|expire|shelf.?life)/i.test(lower)) {
      const days = 30;
      const report = Reports.getExpiryReport(storeOf(req), days);
      return {
        intent: 'expiry',
        answer: `${report.length} product(s) expiring within the next ${days} days.`,
        data: report,
        chart: 'table'
      };
    }

    // ── Anomaly / loss prevention ──────────────────────────────────────
    if (/(anomal|refund|short|shrink|loss|unusual|spike)/i.test(lower)) {
      const end = new Date().toISOString().slice(0, 10);
      const start = new Date(); start.setDate(start.getDate() - 30);
      const report = Anomalies.detect({
        startDate: start.toISOString().slice(0, 10),
        endDate: end,
        storeId: storeOf(req)
      });
      const total = (report.refunds || []).length + (report.reconciliations || []).length + (report.adjustments || []).length;
      return {
        intent: 'anomaly',
        answer: `Anomaly scan (last 30 days): ${total} flagged item(s).`,
        data: report,
        chart: 'table'
      };
    }

    // ── Dashboard / summary ────────────────────────────────────────────
    if (/(dashboard|summary|overview|how.?am.?i.?doing)/i.test(lower)) {
      const end = new Date().toISOString().slice(0, 10);
      const start = new Date(); start.setDate(start.getDate() - 29);
      const summary = Reports.getDashboardSummary(start.toISOString().slice(0, 10), end, storeOf(req));
      return {
        intent: 'dashboard',
        answer: `Last 30 days: sales ${fmt(summary.sales.total)}, ${summary.sales.transactions} transactions; ${summary.inventory.totalProducts} products; ${summary.alerts.lowStock} low-stock, ${summary.alerts.expiringSoon} expiring soon.`,
        data: summary,
        chart: 'stat'
      };
    }

    // ── Stock value ────────────────────────────────────────────────────
    if (/(stock value|inventory value|worth|capital tied)/i.test(lower)) {
      const report = Reports.getStockValueReport(storeOf(req));
      const total = report.reduce((s, c) => s + (c.selling_value || 0), 0);
      return {
        intent: 'stock-value',
        answer: `Total inventory selling value: ${fmt(total)} across ${report.length} category(ies).`,
        data: report,
        chart: 'bar'
      };
    }

    return {
      intent: 'unknown',
      answer: "I'm not sure I understand. Try: 'sales last 7 days', 'top selling products', 'low stock', 'expiring soon', 'anomaly scan', or 'dashboard summary'.",
      data: null,
      chart: null
    };
  }
};

const fmt = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(n) || 0);
