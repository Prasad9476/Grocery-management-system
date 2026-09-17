import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildSchema, introspect, cleanup } from './lib/makeSchema.js';

// Writes schema.snapshot.json — the canonical schema (schema.js + all
// migrations fully applied) serialized as PRAGMA-level introspection so the
// drift check can compare future builds against it deterministically.

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT = path.join(__dirname, '..', 'schema.snapshot.json');

try {
  const db = await buildSchema();
  const snapshot = introspect(db);
  fs.writeFileSync(OUT, JSON.stringify(snapshot, null, 2));
  console.log(`✓ Wrote ${path.relative(process.cwd(), OUT)}`);
  console.log(`  tables: ${Object.keys(snapshot.tables).length}, triggers: ${Object.keys(snapshot.triggers).length}`);
} finally {
  cleanup();
}