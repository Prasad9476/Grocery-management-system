#!/usr/bin/env node
// check-demo-anomalies.mjs
//
// Boots the real Express app against the demo database, logs in as the
// cross-store admin, and hits GET /api/reports/anomalies to confirm the
// planted patterns are flagged by the detector.
//
// Verifies:
//   1. Cross-store (15 cashiers) fires all 3 planted anomalies at z=3.0
//   2. The 30-day view the UI lands on by default also fires them
//   3. The mathematical ceiling (sqrt(N-1)) that makes single-store views
//      unfireable at z>=2.0 — a detector property, not a data issue
//
// Usage:
//   node scripts/check-demo-anomalies.mjs

import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const demoDbPath = path.resolve(process.env.DEMO_DB || path.join(__dirname, '..', 'demo-database.db'));

if (!fs.existsSync(demoDbPath)) {
  console.error(`Demo database not found at ${demoDbPath}. Run seed-demo-anomalies.mjs first.`);
  process.exit(1);
}

process.env.DB_PATH = demoDbPath;
process.env.ENABLE_EXPIRY_JOB = 'false';
dotenv.config({ path: path.join(__dirname, '..', '.env'), override: false });

const { default: app } = await import('../src/app.js');
const db = (await import('../src/config/database.js')).default;

const http = await import('http');
const server = http.createServer(app);
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

// Login as cross-store admin
const loginRes = await fetch(`${base}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'demo_admin@demo.local', password: 'demo#2026' }),
});
const loginBody = await loginRes.json();
if (!loginBody.data?.token) {
  console.error('Login failed:', loginBody);
  process.exit(1);
}
const token = loginBody.data.token;
console.log('logged in as demo_admin (cross-store, store_id=NULL)\n');

// Build date range from the seeded data
const dates = db.prepare(`SELECT MIN(DATE(sale_date)) AS minD, MAX(DATE(sale_date)) AS maxD FROM sales`).get();
const startDate = dates.minD;
const endDate = dates.maxD;

const callAnomalies = async (label, { storeId, ...params } = {}) => {
  const qs = new URLSearchParams({ startDate, endDate, ...params });
  const headers = { Authorization: `Bearer ${token}` };
  if (storeId) headers['X-Store-Id'] = storeId;
  const res = await fetch(`${base}/api/reports/anomalies?${qs}`, { headers });
  const body = await res.json();
  if (body.error || !body.data) {
    console.log(`--- ${label} ---`);
    console.log(`  ✗ ERROR: ${body.error || body.message || JSON.stringify(body)}`);
    return null;
  }
  const report = body.data;
  console.log(`--- ${label} ---`);
  console.log(`  window      : ${report.startDate} → ${report.endDate}`);
  console.log(`  zThreshold  : ${report.zThreshold}`);
  console.log(`  minSamples  : ${params.minSamples || 3}`);
  console.log(`  anomalyCount: ${report.anomalyCount}`);
  if (report.anomalyCount === 0) {
    console.log('  (none flagged — detector ceiling is sqrt(N-1) where N = population size)');
  }
  for (const a of report.anomalies) {
    console.log(`  [${a.severity.toUpperCase()}] ${a.type}  user=${a.userName}  z=${a.zScore > 0 ? '+' : ''}${a.zScore}σ`);
    console.log(`    ${a.detail}`);
  }
  console.log('');
  return report;
};

// 1. Cross-store call — all 15 cashiers in one population.
//    Ceiling sqrt(14)=3.74 > 3.0, so the planted outliers should all fire.
console.log('===== CHECK: Cross-store, 15 cashiers, z=3.0 =====');
const reportCross = await callAnomalies('90-day cross-store (z=3.0)', {});

// 2. Store-scoped calls — with 3 cashiers per store, z=3.0 can NEVER fire
//    (ceiling sqrt(2)=1.41) regardless of how extreme the outlier is.
console.log('===== DEMO: Population ceiling (sqrt(N-1) < 3) =====');
const stores = db.prepare('SELECT id FROM stores WHERE name LIKE ? ORDER BY id').all('DEMO — %');
const offenders = [
  { type: 'refund-rate', storeIdx: 1 },
  { type: 'reconciliation-shortfall', storeIdx: 3 },
  { type: 'manual-adjustment', storeIdx: 2 },
];
for (const o of offenders) {
  const sid = stores[o.storeIdx].id;
  await callAnomalies(`30-day store-scoped ${sid} (3 cashiers, z=3.0)`, { storeId: sid });
}

// 3. 30-day window cross-store at z=3.0 — mirrors the AnomaliesPage UI default
//    (days=30, zThreshold=3.0). A user who just logs in should see anomalies
//    with NO extra clicking.
console.log('===== CHECK: 30-day UI default view =====');
const reportCross30 = await callAnomalies('30-day cross-store (z=3.0, UI default)', { endDate: '2026-09-14', startDate: '2026-08-16' });

// 4. 7-day window — the "7 Days" UI preset. Should also fire.
console.log('===== CHECK: 7-day preset =====');
const reportCross7 = await callAnomalies('7-day cross-store (z=3.0)', { endDate: '2026-09-14', startDate: '2026-09-08' });

await server.close();
db.close();

// ── Summary ───────────────────────────────────────────────────────────────
console.log('\n===== CHECK RESULTS =====\n');

console.log('FINDING — Population ceiling prevents z=3 from firing in store scope:');
console.log('  With one outlier among N peers, max achievable z = sqrt(N-1).');
console.log(`  Store-scoped: N=3 cashiers → max z = ${Math.sqrt(2).toFixed(2)} < 3 — unfireable.`);
console.log(`  Cross-store: N=15 cashiers → max z = ${Math.sqrt(14).toFixed(2)} ≈ 3.74 — clears 3.0.`);

if (reportCross && reportCross.anomalyCount > 0) {
  console.log('\nVERIFICATION — All 3 planted anomalies fire cross-store at z=3.0:');
  const types = reportCross.anomalies.map(a => a.type);
  for (const t of ['refund-rate', 'reconciliation-shortfall', 'manual-adjustment']) {
    console.log(types.includes(t) ? `  ✓ ${t} flagged` : `  ✗ ${t} NOT flagged`);
  }
} else {
  console.log('\nVERIFICATION — FAILED: no anomalies fired cross-store (see output above).');
}

const typeCount = (r) => (r ? new Set(r.anomalies.map(a => a.type)) : new Set());

console.log(`\nVERIFICATION — 30-day window (UI default): ${reportCross30 && typeCount(reportCross30).size === 3 ? '✓ all 3 fire on the default landing view' : `✗ only ${typeCount(reportCross30).size}/3 fire (revisit seed intensity)`}`);
console.log(`VERIFICATION — 7-day preset: ${reportCross7 && typeCount(reportCross7).size === 3 ? '✓ all 3 fire' : `  (only ${typeCount(reportCross7).size}/3 fire — refunds surface weekly, reconciliations/manual adjustments need a longer window to accumulate signal)`}`);

console.log('\nDEMO RECOMMENDATION:');
console.log('  1. Log in as demo_admin (cross-store, store_id=NULL).');
console.log('  2. Open the Anomalies tab — the UI DEFAULTS to 30 days / z=3.0,');
console.log('     which already shows all 3 offenders. No clicks needed.');
console.log('  3. Do NOT demo store-scoped view at z>=2.0 — with only 3 cashiers');
console.log('     per store the ceiling sqrt(2)=1.41 can never fire, and the UI');
console.log('     threshold dropdown bottoms out at 2.0σ.');
process.exit(0);