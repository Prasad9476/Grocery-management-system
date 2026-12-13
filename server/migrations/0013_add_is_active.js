// 0013 — Add is_active flag to users.
//
// Allows soft-deactivation so revoked accounts can no longer authenticate.
// Existing users default to active.

export default {
  description: 'Add is_active flag to users',

  up({ db, dryRun = false }) {
    const hasCol = db.prepare(`PRAGMA table_info(users)`)
      .all().some(c => c.name === 'is_active');
    if (!hasCol) {
      db.exec(`ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1`);
    }
  },

  down({ db }) {
    // SQLite cannot drop columns cleanly; intentionally a no-op.
  }
};
