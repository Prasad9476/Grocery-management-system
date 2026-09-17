# WAL Benchmark Results

The backend uses better-sqlite3 with `journal_mode = WAL` (set in
`server/src/config/database.js`). This file records the empirical reason why,
measured with the app's real write path — append-only event rows into the
event-sourced `stock_adjustments` ledger, including the
`trg_stock_ledger_sync` trigger that recomputes `products.quantity_in_stock`
on every insert.

Run the benchmark yourself:

```sh
cd server
node bench/wal-bench.mjs
```

## Workload

- 2,000 sequential ledger inserts for one product
- Each insert carries the trigger recompute + `UPDATE products` (the exact
  path a POS sale, refund, transfer, or purchase takes)
- Fresh temp DB per mode; `synchronous` left at the driver default to match
  production config

## Results (dev machine, 2026-09)

| journal_mode | 2000 ledger inserts (ms) | throughput (rows/s) |
|--------------|--------------------------|---------------------|
| DELETE       | 322.7                    | 6,198               |
| TRUNCATE     | 308.8                    | 6,477               |
| **WAL**      | **203.6**                | **9,823**           |

## Takeaway

WAL is ≈ **37% faster** than DELETE mode for the single-writer insert path,
and it additionally delivers two correctness wins that this project relies on:

1. **Concurrent readers.** WAL allows one writer + many readers simultaneously.
   The WebSocket hub (`server/src/utils/realtime.js`) lets dashboards/POS
   terminals *read* stock while a sale is *writing* it — impossible with
   DELETE mode's whole-DB read lock.
2. **Crash safety + checkpointing.** WAL keeps the main `.db` file consistent
   and checkpoints lazily, so the ledger trigger's recomputes never block
   reads for long.

The numbers were captured on the development workstation; absolute values vary
by hardware, but the WAL-vs-DELETE ordering is consistent across machines.