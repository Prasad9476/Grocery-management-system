// 0004 — Creates FTS5 full-text search virtual tables and triggers for
// products, categories, suppliers, and users. Content-linked to the base
// tables so the index stays in sync automatically.
//
// Idempotent: uses CREATE VIRTUAL TABLE IF NOT EXISTS and IF NOT EXISTS
// triggers, so re-running is safe.

export default {
  description: 'Add FTS5 full-text search virtual tables + sync triggers',

  up({ db }) {
    const ftsTables = db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('products_fts','categories_fts','suppliers_fts','users_fts')"
    ).all();

    if (ftsTables.length >= 4) {
      console.log('   FTS5 search tables already present — nothing to do');
      return;
    }

    db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS products_fts USING fts5(
        name, barcode, content=products, content_rowid=rowid
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS categories_fts USING fts5(
        name, description, content=categories, content_rowid=rowid
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS suppliers_fts USING fts5(
        name, contact_person, phone, email, address, content=suppliers, content_rowid=rowid
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS users_fts USING fts5(
        username, email, content=users, content_rowid=rowid
      );

      -- Products sync triggers
      CREATE TRIGGER IF NOT EXISTS products_ai AFTER INSERT ON products BEGIN
        INSERT INTO products_fts(rowid, name, barcode) VALUES (new.rowid, new.name, new.barcode);
      END;
      CREATE TRIGGER IF NOT EXISTS products_ad AFTER DELETE ON products BEGIN
        INSERT INTO products_fts(products_fts, rowid, name, barcode) VALUES('delete', old.rowid, old.name, old.barcode);
      END;
      CREATE TRIGGER IF NOT EXISTS products_au AFTER UPDATE ON products BEGIN
        INSERT INTO products_fts(products_fts, rowid, name, barcode) VALUES('delete', old.rowid, old.name, old.barcode);
        INSERT INTO products_fts(rowid, name, barcode) VALUES (new.rowid, new.name, new.barcode);
      END;

      -- Categories sync triggers
      CREATE TRIGGER IF NOT EXISTS categories_ai AFTER INSERT ON categories BEGIN
        INSERT INTO categories_fts(rowid, name, description) VALUES (new.rowid, new.name, new.description);
      END;
      CREATE TRIGGER IF NOT EXISTS categories_ad AFTER DELETE ON categories BEGIN
        INSERT INTO categories_fts(categories_fts, rowid, name, description) VALUES('delete', old.rowid, old.name, old.description);
      END;
      CREATE TRIGGER IF NOT EXISTS categories_au AFTER UPDATE ON categories BEGIN
        INSERT INTO categories_fts(categories_fts, rowid, name, description) VALUES('delete', old.rowid, old.name, old.description);
        INSERT INTO categories_fts(rowid, name, description) VALUES (new.rowid, new.name, new.description);
      END;

      -- Suppliers sync triggers
      CREATE TRIGGER IF NOT EXISTS suppliers_ai AFTER INSERT ON suppliers BEGIN
        INSERT INTO suppliers_fts(rowid, name, contact_person, phone, email, address) VALUES (new.rowid, new.name, new.contact_person, new.phone, new.email, new.address);
      END;
      CREATE TRIGGER IF NOT EXISTS suppliers_ad AFTER DELETE ON suppliers BEGIN
        INSERT INTO suppliers_fts(suppliers_fts, rowid, name, contact_person, phone, email, address) VALUES('delete', old.rowid, old.name, old.contact_person, old.phone, old.email, old.address);
      END;
      CREATE TRIGGER IF NOT EXISTS suppliers_au AFTER UPDATE ON suppliers BEGIN
        INSERT INTO suppliers_fts(suppliers_fts, rowid, name, contact_person, phone, email, address) VALUES('delete', old.rowid, old.name, old.contact_person, old.phone, old.email, old.address);
        INSERT INTO suppliers_fts(rowid, name, contact_person, phone, email, address) VALUES (new.rowid, new.name, new.contact_person, new.phone, new.email, new.address);
      END;

      -- Users sync triggers
      CREATE TRIGGER IF NOT EXISTS users_ai AFTER INSERT ON users BEGIN
        INSERT INTO users_fts(rowid, username, email) VALUES (new.rowid, new.username, new.email);
      END;
      CREATE TRIGGER IF NOT EXISTS users_ad AFTER DELETE ON users BEGIN
        INSERT INTO users_fts(users_fts, rowid, username, email) VALUES('delete', old.rowid, old.username, old.email);
      END;
      CREATE TRIGGER IF NOT EXISTS users_au AFTER UPDATE ON users BEGIN
        INSERT INTO users_fts(users_fts, rowid, username, email) VALUES('delete', old.rowid, old.username, old.email);
        INSERT INTO users_fts(rowid, username, email) VALUES (new.rowid, new.username, new.email);
      END;
    `);

    // Populate FTS index from existing rows
    db.exec(`
      INSERT INTO products_fts(products_fts) VALUES('rebuild');
      INSERT INTO categories_fts(categories_fts) VALUES('rebuild');
      INSERT INTO suppliers_fts(suppliers_fts) VALUES('rebuild');
      INSERT INTO users_fts(users_fts) VALUES('rebuild');
    `);

    console.log('   Created FTS5 search tables + triggers');
  }
};