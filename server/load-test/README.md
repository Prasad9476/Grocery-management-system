# Load Testing

Two ways to hit the POS sale path (`POST /api/sales`) under load. Both use
distinct `Idempotency-Key` headers so every request is a fresh create that
exercises the full transaction, inventory re-check, ledger insert, and the
`trg_stock_ledger_sync` recompute.

## 1. Node bencher (zero dependencies)

Start the server, seed a product, then:

```sh
cd server
node load-test/bencher.mjs http://localhost:5000 <token> <productId> [qtyPerSale=1] [concurrency=8] [durationSec=5]
```

Prints request count, p50/p95/max latency, and — most useful — a final
**ledger match** line that verifies stock drained by exactly the number of
successful sales (the event-sourcing invariant is load-tested, not just
asserted in unit tests).

Example output:

```
requests     402
ok (201)     402
failed       0
latency p50  12.3 ms
latency p95  41.2 ms
latency max  98.0 ms
stock start  5000 → end 4598 (Δ 402)
expected Δ   402
ledger match ✓ YES
```

## 2. k6 (real load-testing standard)

Install [k6](https://k6.io/docs/getting-started/installation/), then:

```powershell
# PowerShell
$env:PRODUCT_ID = "<productId>"
$env:TOKEN = "<jwt>"
k6 run -e PRODUCT_ID=$env:PRODUCT_ID -e TOKEN=$env:TOKEN load-test/k6/stock-ledger.js
```

```bash
# bash / macOS / Linux
PRODUCT_ID=<productId> TOKEN=<jwt> \
  k6 run -e PRODUCT_ID=$PRODUCT_ID -e TOKEN=$TOKEN load-test/k6/stock-ledger.js
```

The script ramps 10 → 40 VUs over ~60s and enforces thresholds
(`p(95) < 500 ms`, `create_errors < 1%`). Exit code is non-zero if a threshold
fails, so it slots straight into CI.

## Safety notes

- Point the benchers at a **throwaway store/product** — the sale endpoint
  drains real inventory.
- The `Idempotency-Key` requirement means your load tooling must generate
  unique keys per request (both scripts do). Reusing a key across requests
  would just exercise the replay path, not the create path.
- WAL mode means the DB handles a writer + concurrent readers (e.g. the
  WebSocket stock broadcasts) without blocking; see `bench/RESULTS.md`.