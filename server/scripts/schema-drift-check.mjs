import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildSchema, introspect, cleanup } from './lib/makeSchema.js';

// CI gate for schema drift. Builds the current schema (schema.js + all
// migrations) in a throwaway DB and compares it against the committed
// schema.snapshot.json. Exits non-zero on any difference so CI can fail a
// PR that adds/renames/drops a column, index, FK, or trigger without updating
// the snapshot first.

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SNAPSHOT = path.join(__dirname, '..', 'schema.snapshot.json');

if (!fs.existsSync(SNAPSHOT)) {
  console.error('✗ schema.snapshot.json missing — run `npm run snapshot:schema` first.');
  process.exit(1);
}

const expected = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));

try {
  const db = await buildSchema();
  const actual = introspect(db);

  const diffs = [];

  const tableSet = new Set([...Object.keys(expected.tables), ...Object.keys(actual.tables)]);
  for (const table of [...tableSet].sort()) {
    const e = expected.tables[table];
    const a = actual.tables[table];
    if (!e) { diffs.push(`+ table ${table} (new)`); continue; }
    if (!a) { diffs.push(`- table ${table} (removed)`); continue; }

    const eCols = e.columns.map(c => `${c.name}|${c.type}|${c.notnull}|${c.pk}|${c.dfltValue}`);
    const aCols = a.columns.map(c => `${c.name}|${c.type}|${c.notnull}|${c.pk}|${c.dfltValue}`);
    if (JSON.stringify(aCols) !== JSON.stringify(eCols)) {
      diffs.push(`~ table ${table} columns changed`);
      for (const c of aCols.filter(c => !eCols.includes(c))) diffs.push(`  + column ${extractCol(c)}`);
      for (const c of eCols.filter(c => !aCols.includes(c))) diffs.push(`  - column ${extractCol(c)}`);
    }

    const eFks = JSON.stringify(e.foreignKeys);
    const aFks = JSON.stringify(a.foreignKeys);
    if (aFks !== eFks) diffs.push(`~ table ${table} foreign keys changed`);

    const eIdx = JSON.stringify(e.indexes);
    const aIdx = JSON.stringify(a.indexes);
    if (aIdx !== eIdx) {
      diffs.push(`~ table ${table} indexes changed`);
      for (const ix of a.indexes.filter(i => !e.indexes.some(x => x.name === i.name))) diffs.push(`  + index ${ix.name}`);
      for (const ix of e.indexes.filter(i => !a.indexes.some(x => x.name === i.name))) diffs.push(`  - index ${ix.name}`);
      for (const ix of a.indexes.filter(i => e.indexes.some(x => x.name === i.name && x.sql !== i.sql))) diffs.push(`  ~ index ${ix.name} definition changed`);
    }
  }

  const triggerSet = new Set([...Object.keys(expected.triggers), ...Object.keys(actual.triggers)]);
  for (const trig of [...triggerSet].sort()) {
    const e = expected.triggers[trig];
    const a = actual.triggers[trig];
    if (!e) { diffs.push(`+ trigger ${trig}`); continue; }
    if (!a) { diffs.push(`- trigger ${trig}`); continue; }
    if (e !== a) diffs.push(`~ trigger ${trig} changed`);
  }

  if (diffs.length) {
    console.error('✗ SCHEMA DRIFT DETECTED — schema.js / migrations no longer match schema.snapshot.json');
    for (const d of diffs) console.error(`  ${d}`);
    console.error('  → Update the snapshot with `npm run snapshot:schema` and commit it.');
    process.exit(1);
  }

  console.log('✓ No schema drift — schema.js + migrations match schema.snapshot.json');
} finally {
  cleanup();
}

function extractCol(e) {
  const [name, type] = e.split('|');
  return `${name} (${type || 'TEXT'})`;
}