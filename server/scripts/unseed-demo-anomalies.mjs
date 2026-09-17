#!/usr/bin/env node
// unseed-demo-anomalies.mjs
//
// Deletes the demo database file (+ WAL/SHM) created by seed-demo-anomalies.mjs.
//
// Usage:
//   node scripts/unseed-demo-anomalies.mjs
//   DEMO_DB=../demo-database.db node scripts/unseed-demo-anomalies.mjs

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const demoDbPath = path.resolve(process.env.DEMO_DB || path.join(__dirname, '..', 'demo-database.db'));

const removed = [];
for (const suffix of ['', '-shm', '-wal']) {
  const fp = demoDbPath + suffix;
  if (fs.existsSync(fp)) {
    fs.rmSync(fp, { force: true });
    removed.push(fp);
  }
}

if (removed.length) {
  console.log('removed demo database:');
  for (const f of removed) console.log(`  ${f}`);
} else {
  console.log('no demo database found — already clean.');
}
