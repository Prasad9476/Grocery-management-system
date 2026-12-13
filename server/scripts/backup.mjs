import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import db from '../src/config/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = process.env.DB_PATH || path.resolve(__dirname, '../database.db');
const backupDir = process.env.BACKUP_DIR || path.resolve(__dirname, '../backups');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.join(backupDir, `grocery-${stamp}.db`);

fs.mkdirSync(backupDir, { recursive: true });

// VACUUM INTO produces a consistent, compact snapshot that is safe to copy
// while the database is live (better-sqlite3 serializes access).
db.prepare(`VACUUM INTO ?`).run(target);

// Keep only the most recent N backups to avoid unbounded disk growth.
const keep = Number(process.env.BACKUP_KEEP || 14);
const files = fs.readdirSync(backupDir)
  .filter(f => f.startsWith('grocery-') && f.endsWith('.db'))
  .sort()
  .reverse();
for (const f of files.slice(keep)) {
  try { fs.unlinkSync(path.join(backupDir, f)); } catch {}
}

console.log(`Backup written: ${target}`);
console.log(`Retention: keeping ${keep} most recent (total now ${Math.min(files.length, keep)})`);
