import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';

// Builds a pristine schema (baseline schema.js + every migration applied) in a
// throwaway temp database and returns an introspector for it. Used by both the
// snapshot generator and the drift checker so the two always compare like-for-like.

let _db = null;

export const buildSchema = async () => {
  const tmp = path.join(os.tmpdir(), `gms-schema-drift-${process.pid}.db`);
  for (const suffix of ['', '-shm', '-wal']) {
    if (fs.existsSync(tmp + suffix)) fs.rmSync(tmp + suffix, { force: true });
  }

  process.env.DB_PATH = tmp;
  const { default: db } = await import('../../src/config/database.js');
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');

  const { initializeDatabase } = await import('../../src/config/schema.js');
  initializeDatabase();

  const { run } = await import('../../migrations/index.js');
  await run();

  _db = db;
  return db;
};

export const introspect = (db) => {
  const tables = {};
  for (const row of db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  ).all()) {
    const columns = db.prepare(`PRAGMA table_info(${JSON.stringify(row.name)})`).all().map(c => ({
      name: c.name, type: c.type, notnull: !!c.notnull, pk: c.pk,
      dfltValue: c.dflt_value ?? null,
    }));
    const foreignKeys = db.prepare(`PRAGMA foreign_key_list(${JSON.stringify(row.name)})`).all().map(f => ({
      to: f.table, from: f.from, toCol: f.to, onUpdate: f.on_update, onDelete: f.on_delete,
    }));
    const indexes = db.prepare(
      "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND name NOT LIKE 'sqlite_%' ORDER BY name"
    ).all(row.name);
    tables[row.name] = { columns, foreignKeys, indexes };
  }

  const triggers = {};
  for (const row of db.prepare(
    "SELECT name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name"
  ).all()) {
    triggers[row.name] = row.sql;
  }

  return { tables, triggers };
};

export const cleanup = () => {
  if (_db) {
    try { _db.close(); } catch { /* already closed */ }
    _db = null;
  }
};