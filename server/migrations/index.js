import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import db from '../src/config/database.js';
import { initializeDatabase } from '../src/config/schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDryRun = process.argv.includes('--dry-run');

// Ensure base schema exists so migrations can safely reference tables/indexes.
initializeDatabase();

const getApplied = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const rows = db.prepare('SELECT name FROM schema_migrations').all();
  return new Set(rows.map(r => r.name));
};

const loadMigrations = () => {
  return fs.readdirSync(__dirname)
    .filter(f => /^\d+_.*\.js$/.test(f) && f !== 'index.js')
    .sort();
};

const run = async () => {
  const applied = getApplied();
  const files = loadMigrations();

  for (const file of files) {
    const name = file.replace(/\.js$/, '');
    if (applied.has(name)) {
      console.log(`   already applied — ${name}`);
      continue;
    }

    const mod = await import(pathToFileURL(path.join(__dirname, file)).href);
    const migration = mod.default || mod;
    if (!migration || typeof migration.up !== 'function') {
      throw new Error(`Migration ${file} must export an up({ db, dryRun }) function`);
    }

    if (isDryRun) {
      // Wrap every dry-run migration in a transaction that we always roll back,
      // regardless of whether the individual migration checks dryRun itself.
      // This guarantees no write ever persists during a dry run.
      console.log(`[dry-run] would apply — ${name}`);
      const dryRunTx = db.transaction(() => {
        migration.up({ db, dryRun: true });
        // Intentionally throw to trigger the transaction rollback.
        throw new Error('__dry_run_rollback__');
      });
      try {
        dryRunTx();
      } catch (err) {
        if (err.message !== '__dry_run_rollback__') throw err;
        // Expected — rollback succeeded.
      }
      continue;
    }

    console.log(`   applying — ${name}`);
    const applyOne = db.transaction(() => {
      migration.up({ db, dryRun: false });
      db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(name);
    });
    applyOne.immediate();
    console.log(`   ✓ applied — ${name}`);
  }

  if (isDryRun) {
    console.log('[dry-run] No changes were written to the database.');
  } else {
    console.log('Migrations up to date.');
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await run();
  } catch (error) {
    console.error('✗ Migration error:', error.message);
    process.exit(1);
  } finally {
    db.close();
  }
}

export { run };