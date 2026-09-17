// Zero-dependency Node load-test fallback for the sale endpoint — no k6
// required. Start the API (`npm run dev` / `node src/index.js`), seed a
// product, then run:
//
//   node load-test/bencher.mjs http://localhost:5000 <token> <productId> <qtyPerSale> [concurrency] [durationSec]
//
// It fires continuous concurrent sales with DISTINCT idempotency keys,
// measures latencies, and cross-checks the final stock against the number of
// 201 responses — the concurrency/ledger correctness invariant.

const [,, baseUrlArg, token, productId, qtyArg, concArg, durArg] = process.argv;
const baseUrl = (baseUrlArg || 'http://localhost:5000').replace(/\/$/, '');
const tokenOrNull = token || null;
const qty = Number(qtyArg || 1);
const concurrency = Number(concArg || 8);
const durationSec = Number(durArg || 5);

if (!tokenOrNull || !productId) {
  console.error('usage: node load-test/bencher.mjs <baseUrl> <token> <productId> [qtyPerSale] [concurrency] [durationSec]');
  process.exit(1);
}

const startStockQ = await fetch(`${baseUrl}/api/products/${productId}`, {
  headers: tokenOrNull ? { Authorization: `Bearer ${tokenOrNull}` } : {},
});
const startStock = startStockQ.ok ? Number((await startStockQ.json()).data.quantity_in_stock) : NaN;
if (Number.isNaN(startStock)) {
  console.error('could not read starting stock — is baseUrl/token right?');
  process.exit(1);
}

let keySeq = 0;
const nextKey = () => `bencher-${Date.now().toString(36)}-${(keySeq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const latencies = [];
let ok = 0, failed = 0;
let running = true;

const fireOne = async () => {
  const t0 = performance.now();
  try {
    const res = await fetch(`${baseUrl}/api/sales`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenOrNull}`,
        'Idempotency-Key': nextKey(),
      },
      body: JSON.stringify({
        items: [{ productId, quantity: qty, unitPrice: 1 }],
        taxRate: 0, discountAmount: 0, paymentMethod: 'cash',
      }),
    });
    latencies.push(performance.now() - t0);
    if (res.status === 201) ok += 1;
    else if (res.status === 200) { /* replay — count separately below */ }
    else failed += 1;
  } catch {
    latencies.push(performance.now() - t0);
    failed += 1;
  }
};

const stopAt = Date.now() + durationSec * 1000;
while (Date.now() < stopAt) {
  const batch = Array.from({ length: concurrency }, fireOne);
  await Promise.all(batch);
}

running = false;

const sorted = [...latencies].sort((a, b) => a - b);
const pct = (p) => sorted[Math.floor(sorted.length * p)] || 0;

const endStockQ = await fetch(`${baseUrl}/api/products/${productId}`, {
  headers: tokenOrNull ? { Authorization: `Bearer ${tokenOrNull}` } : {},
});
const endStock = endStockQ.ok ? Number((await endStockQ.json()).data.quantity_in_stock) : NaN;

console.log(`requests     ${sorted.length}`);
console.log(`ok (201)     ${ok}`);
console.log(`failed       ${failed}`);
console.log(`latency p50  ${pct(0.5).toFixed(1)} ms`);
console.log(`latency p95  ${pct(0.95).toFixed(1)} ms`);
console.log(`latency max  ${pct(1).toFixed(1)} ms`);
console.log(`stock start  ${startStock} → end ${endStock} (Δ ${startStock - endStock})`);
console.log(`expected Δ   ${ok * qty}`);
console.log(`ledger match ${(startStock - endStock) === ok * qty ? '✓ YES' : '✗ MISMATCH'}`);