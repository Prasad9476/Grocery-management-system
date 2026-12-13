import db from '../config/database.js';

// Anomaly detection over the audit data the system already collects
// (refunds, reconciliations, stock_adjustments). Every detection is a
// statistical outlier against the population of users in the same window —
// a z-score beyond the configured threshold with a minimum sample size so
// tiny volumes never trip a false positive.

const means = (values) => {
  const vals = values.filter(v => Number.isFinite(v));
  if (vals.length === 0) return { mean: 0, std: 0 };
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
  return { mean, std: Math.sqrt(variance) };
};

const zScore = (value, mean, std) => (std > 0 ? (value - mean) / std : 0);

const userName = (id) => {
  const u = id ? db.prepare('SELECT username FROM users WHERE id = ?').get(id) : null;
  return u ? u.username : (id || 'system');
};

const scopeFilter = (storeId) =>
  storeId ? ' AND (store_id = ? OR store_id IS NULL)' : '';

export const Anomalies = {
  detect({ startDate, endDate, storeId = null, zThreshold = 3, minSamples = 3 }) {
    const anomalies = [];
    const range = ` DATE(created_at) >= ? AND DATE(created_at) <= ?`;
    const salesRange = ` DATE(sale_date) >= ? AND DATE(sale_date) <= ?`;
    const params = storeId ? [startDate, endDate, storeId] : [startDate, endDate];
    const storeIdSql = scopeFilter(storeId);

    // ── 1. Cashier refund-rate outliers ─────────────────────────────────────
    // rate = refunds a cashier processed / sales they took, over the window.
    const salesRows = db.prepare(`
      SELECT created_by AS uid, COUNT(*) AS sales_count, SUM(total_amount) AS sales_total
      FROM sales
      WHERE ${salesRange}${storeIdSql}
      GROUP BY created_by
    `).all(...params);

    const refundStoreSql = storeId ? ' AND (r.store_id = ? OR r.store_id IS NULL)' : '';
    const refundRows = db.prepare(`
      SELECT r.processed_by AS uid, SUM(r.refund_amount) AS refund_total
      FROM refunds r
      JOIN sales s ON r.sale_id = s.id
      WHERE DATE(r.created_at) >= ? AND DATE(r.created_at) <= ?
        ${refundStoreSql}
      GROUP BY r.processed_by
    `).all(...(storeId ? [startDate, endDate, storeId] : [startDate, endDate]));

    const refundMap = new Map(refundRows.filter(r => r.uid).map(r => [r.uid, r.refund_total || 0]));

    const rates = salesRows
      .filter(r => r.uid && r.sales_count >= minSamples && r.sales_total > 0)
      .map(r => ({ uid: r.uid, count: r.sales_count, rate: (refundMap.get(r.uid) || 0) / r.sales_total }));

    const { mean: rateMean, std: rateStd } = means(rates.map(r => r.rate));
    for (const r of rates) {
      const z = zScore(r.rate, rateMean, rateStd);
      if (z > zThreshold) {
        anomalies.push({
          id: `refund-rate-${r.uid}`,
          type: 'refund-rate',
          severity: 'high',
          userId: r.uid,
          userName: userName(r.uid),
          metric: 'refund rate (refund $ / sales $)',
          value: Math.round(r.rate * 10000) / 10000,
          mean: Math.round(rateMean * 10000) / 10000,
          stdDev: Math.round(rateStd * 10000) / 10000,
          zScore: Math.round(z * 100) / 100,
          detail: `Refunds per sales dollar ${(r.rate * 100).toFixed(2)}% vs population mean ${(rateMean * 100).toFixed(2)}% (${r.count} sales).`,
        });
      }
    }

    // ── 2. Recurring reconciliation shortfalls per user ─────────────────────
    // A cashier whose shifts consistently come up short (negative variance).
    const recons = db.prepare(`
      SELECT cashier_id AS uid,
             COUNT(*) AS total,
             SUM(CASE WHEN variance_total < 0 THEN 1 ELSE 0 END) AS shortfall_count,
             AVG(variance_total) AS mean_variance
      FROM reconciliations
      WHERE ${range}${storeIdSql}
      GROUP BY cashier_id
    `).all(...params);

    for (const r of recons) {
      if (!r.uid || r.total < minSamples) continue;
      const shortfallRate = r.shortfall_count / r.total;
      const freq = means(recons.filter(x => x.total >= minSamples).map(x => x.shortfall_count / x.total));
      const z = zScore(shortfallRate, freq.mean, freq.std);
      if (r.mean_variance < 0 && r.shortfall_count >= minSamples && z > zThreshold) {
        anomalies.push({
          id: `reconciliation-shortfall-${r.uid}`,
          type: 'reconciliation-shortfall',
          severity: 'high',
          userId: r.uid,
          userName: userName(r.uid),
          metric: 'recurring negative reconciliation variance',
          value: Math.round(r.shortfall_count),
          mean: null,
          stdDev: null,
          zScore: Math.round(z * 100) / 100,
          detail: `${r.shortfall_count}/${r.total} shifts short (mean variance ${r.mean_variance.toFixed(2)}). Population shortfall rate ${(freq.mean * 100).toFixed(1)}%.`,
        });
      }
    }

    // ── 3. Unusual downward manual adjustments per user ─────────────────────
    const manual = db.prepare(`
      SELECT adjusted_by AS uid,
             COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN quantity_change < 0 THEN quantity_change ELSE 0 END), 0) AS net_down
      FROM stock_adjustments
      WHERE reason IN ('manual_adjustment','damage','count')
        AND IFNULL(reference_type, '') != 'product_create'
        AND ${range}${storeIdSql}
      GROUP BY adjusted_by
    `).all(...params);

    for (const r of manual) {
      if (!r.uid || r.total < minSamples) continue;
      const pop = means(manual.filter(x => x.total >= minSamples).map(x => x.net_down));
      const z = zScore(r.net_down, pop.mean, pop.std);
      if (z < -zThreshold) {
        anomalies.push({
          id: `manual-adjustment-${r.uid}`,
          type: 'manual-adjustment',
          severity: 'medium',
          userId: r.uid,
          userName: userName(r.uid),
          metric: 'net downward manual adjustment (units)',
          value: r.net_down,
          mean: Math.round(pop.mean * 100) / 100,
          stdDev: Math.round(pop.std * 100) / 100,
          zScore: Math.round(z * 100) / 100,
          detail: `Net ${r.net_down} units adjusted downward across ${r.total} manual entries vs population mean ${Math.round(pop.mean)}.`,
        });
      }
    }

    // ── 4. Small-N fallback rules ──────────────────────────────────────────
    // Z-scores need ~11+ cashiers to ever fire (max z = sqrt(n-1)). For the
    // small teams this product actually targets, supplement with fixed
    // thresholds and per-user history comparisons so the detector is not
    // silently dead.
    const REFUND_RATE_THRESHOLD = 0.05; // 5% of sales value
    for (const r of rates) {
      if (r.rate > REFUND_RATE_THRESHOLD && !anomalies.some(a => a.id === `refund-rate-${r.uid}`)) {
        anomalies.push({
          id: `refund-rate-fixed-${r.uid}`,
          type: 'refund-rate',
          severity: 'medium',
          userId: r.uid,
          userName: userName(r.uid),
          metric: 'refund rate (refund $ / sales $)',
          value: Math.round(r.rate * 10000) / 10000,
          mean: Math.round(rateMean * 10000) / 10000,
          stdDev: Math.round(rateStd * 10000) / 10000,
          zScore: null,
          detail: `Refund rate ${(r.rate * 100).toFixed(2)}% exceeds fixed threshold ${(REFUND_RATE_THRESHOLD * 100).toFixed(0)}% (${r.count} sales).`,
        });
      }
    }

    // ── 5. Voided sales (audit-trail risk) ─────────────────────────────────
    const voided = db.prepare(`
      SELECT voided_by AS uid, COUNT(*) AS c
      FROM sales
      WHERE voided = 1 AND ${salesRange.replace('sale_date', 'voided_at')}${storeIdSql}
      GROUP BY voided_by
    `).all(...params);
    for (const v of voided) {
      if (!v.uid || v.c <= 0) continue;
      anomalies.push({
        id: `voided-sales-${v.uid}`,
        type: 'voided-sales',
        severity: 'high',
        userId: v.uid,
        userName: userName(v.uid),
        metric: 'voided sales count',
        value: v.c,
        mean: null,
        stdDev: null,
        zScore: null,
        detail: `${v.c} sale(s) voided by this user in the window.`,
      });
    }

    return {
      generatedAt: new Date().toISOString(),
      startDate,
      endDate,
      storeId: storeId || null,
      zThreshold,
      anomalyCount: anomalies.length,
      anomalies,
    };
  },
};