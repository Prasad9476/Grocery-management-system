import Database from 'better-sqlite3';
import os from 'os';
import path from 'path';
import fs from 'fs';

// WAL vs legacy journal-mode benchmark, mirroring the app's real write path:
// append-only event rows into stock_adjustments (the ledger the 
// trg_stock_ledger_sync trigger recomputes from). Run with:
//
//   node bench/wal-bench.mjs
//
// Lower numbers = faster. Look at "1993 inserts incl. trigger" rows for the
// realistic event-sourcing workload.

const N = 2000;
const BATCH = 250;

const tmp = path.join(os.tmpdir(), `gms-wal-bench-${process.pid}.db`);
for (const s of ['', '-shm', '-wal']) fs.existsSync(tmp + s) && fs.rmSync(tmp + s, { force: true });

const db = new Database(tmp);
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    quantity_in_stock INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE stock_adjustments (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    quantity_change INTEGER NOT NULL,
    previous_quantity INTEGER,
    new_quantity INTEGER,
    reason TEXT,
    reference_type TEXT,
    reference_id TEXT,
    notes TEXT,
    adjusted_by TEXT,
    store_id TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TRIGGER trg_stock_ledger_sync
  AFTER INSERT ON stock_adjustments
  BEGIN
    UPDATE products SET quantity_in_stock =
      (SELECT COALESCE(SUM(quantity_change), 0) FROM stock_adjustments WHERE product_id = NEW.product_id)
    WHERE id = NEW.product_id;
  END;
`);

db.prepare('INSERT INTO products (id, name) VALUES (?, ?)').run('p1', 'bench product');
const insert = db.prepare(`
  INSERT INTO stock_adjustments (id, product_id, quantity_change, previous_quantity, new_quantity, reason, reference_type, notes, adjusted_by)
  VALUES (?, 'p1', ?, ?, ?, 'sale', 'sale', 'bench', 'bench-user')
`);

const now = () => performance.now();

const bench = (label) => {
  const t = now();
  for (let i = 0; i < N; i += BATCH) {
    const tx = db.transaction((start) => {
      for (let j = start; j < start + BATCH; j++) {
        insert.run(`row-${label}-${j}`, -1, 0, -1);
      }
    });
    tx(i);
  }
  return (now() - t).toFixed(1);
};

const modes = ['DELETE', 'TRUNCATE', 'WAL'];

const rows = [['journal_mode', '2000 ledger inserts (ms)', 'throughput (rows/s)']];

for (const mode of modes) {
  db.pragma('journal_mode = DELETE'); // allow switching
  db.pragma(`journal_mode = ${mode}`);
  db.exec('DELETE FROM stock_adjustments');
  db.prepare('UPDATE products SET quantity_in_stock = 0').run();

  const ms = bench(mode);
  const rps = Math.round(N / (parseFloat(ms) / 1000));
  rows.push([mode, ms, String(rps)]);
}

// Replicating integer math so the "throughput" column is human-readable.
const maxW = rows[0].map((_, ci) => Math.max(...rows.map(r => r[ci].length)));
for (const r of rows) {
  console.log(r.map((v, ci) => v.padEnd(maxW[ci])).join('  '));
}

db.close();
for (const s of ['', '-shm', '-wal']) fs.existsSync(tmp + s) && fs.rmSync(tmp + s, { force: true });