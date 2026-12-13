// 0011 — Drop the restrictive CHECK(role IN ('admin','staff')) on users.
//
// Roles are now driven entirely by the user_roles junction table, so the
// legacy users.role column can hold any role name (manager, cashier, viewer,
// admin, staff). Recreates the users table to drop the CHECK while preserving
// all data and indexes.

export default {
  description: 'Drop restrictive role CHECK constraint on users',

  up({ db, dryRun = false }) {
    const row = db.prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
    ).get();
    if (!row || !/CHECK\s*\(\s*role\s*IN/i.test(row.sql)) {
      // No restrictive CHECK present (fresh schema.js already lacks it).
      return;
    }

    const migrate = db.transaction(() => {
      db.exec(`ALTER TABLE users RENAME TO users_old`);

      db.exec(`
        CREATE TABLE users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          email TEXT NOT NULL UNIQUE,
          password TEXT NOT NULL,
          role TEXT NOT NULL,
          store_id TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
        );
      `);

      db.exec(`
        INSERT INTO users (id, username, email, password, role, store_id, created_at, updated_at)
        SELECT id, username, email, password, role, store_id, created_at, updated_at
        FROM users_old
      `);

      db.exec(`DROP TABLE users_old`);

      // Recreate indexes (they were dropped with the old table).
      db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username)`);
      db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_users_store_id ON users(store_id)`);

      // Rebuild FTS5 content=users table so the users_fts virtual table stays
      // in sync after the recreation.
      db.exec(`INSERT INTO users_fts(users_fts) VALUES('rebuild')`);
    });

    if (!dryRun) migrate.immediate();
  },

  down({ db }) {
    // Restoring the CHECK would require another table recreation; intentionally
    // left as a no-op since the CHECK is not re-added by schema.js.
  }
};
