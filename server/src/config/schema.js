import db from './database.js';
import { ensureSystemUser } from './systemUser.js';

export const initializeDatabase = () => {
  try {
    // Create Stores Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS stores (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        address TEXT,
        phone TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_stores_name ON stores(name);
    `);

    // Create Users Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        role TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        store_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_users_store_id ON users(store_id);
    `);

    // Create Categories Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_name ON categories(name);
    `);

    // Create Suppliers Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        contact_person TEXT,
        phone TEXT,
        email TEXT,
        address TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers(name);
    `);

    // Create Products Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        barcode TEXT UNIQUE,
        category_id TEXT NOT NULL,
        supplier_id TEXT NOT NULL,
        store_id TEXT,
        price REAL NOT NULL,
        cost_price REAL NOT NULL,
        gst_rate REAL NOT NULL DEFAULT 18,
        quantity_in_stock INTEGER NOT NULL DEFAULT 0,
        unit TEXT NOT NULL,
        expiry_date DATETIME,
        low_stock_threshold INTEGER NOT NULL DEFAULT 10,
        lead_time_days INTEGER NOT NULL DEFAULT 7,
        reorder_quantity INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
      CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);
      CREATE INDEX IF NOT EXISTS idx_products_supplier_id ON products(supplier_id);
      CREATE INDEX IF NOT EXISTS idx_products_store_id ON products(store_id);
      CREATE INDEX IF NOT EXISTS idx_products_expiry_date ON products(expiry_date);
      CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
    `);

    // Create Purchases Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS purchases (
        id TEXT PRIMARY KEY,
        purchase_number TEXT NOT NULL UNIQUE,
        supplier_id TEXT NOT NULL,
        created_by TEXT NOT NULL,
        store_id TEXT,
        total_amount REAL NOT NULL,
        purchase_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('pending', 'completed')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_purchases_number ON purchases(purchase_number);
      CREATE INDEX IF NOT EXISTS idx_purchases_supplier_id ON purchases(supplier_id);
      CREATE INDEX IF NOT EXISTS idx_purchases_store_id ON purchases(store_id);
      CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(purchase_date);
    `);

    // Create Purchase Items Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS purchase_items (
        id TEXT PRIMARY KEY,
        purchase_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price REAL NOT NULL,
        total_price REAL NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
      );
      CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase_id ON purchase_items(purchase_id);
      CREATE INDEX IF NOT EXISTS idx_purchase_items_product_id ON purchase_items(product_id);
    `);

    // Create Sales Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS sales (
        id TEXT PRIMARY KEY,
        invoice_number TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL,
        store_id TEXT,
        subtotal REAL NOT NULL,
        tax_amount REAL NOT NULL,
        discount_amount REAL NOT NULL DEFAULT 0,
        total_amount REAL NOT NULL,
        payment_method TEXT NOT NULL CHECK(payment_method IN ('cash', 'card', 'upi')),
        payment_details TEXT,
        idempotency_key TEXT,
        voided INTEGER NOT NULL DEFAULT 0,
        voided_at DATETIME,
        voided_by TEXT,
        void_reason TEXT,
        sale_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_invoice_number ON sales(invoice_number);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_idempotency_key ON sales(idempotency_key, created_by) WHERE idempotency_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_sales_store_id ON sales(store_id);
      CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sale_date);
      CREATE INDEX IF NOT EXISTS idx_sales_created_by ON sales(created_by);
    `);

    // Create Sale Items Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS sale_items (
        id TEXT PRIMARY KEY,
        sale_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price REAL NOT NULL,
        total_price REAL NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
      );
      CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id);
      CREATE INDEX IF NOT EXISTS idx_sale_items_product_id ON sale_items(product_id);
    `);

    // Create Stock Adjustments Table (audit log)
    db.exec(`
      CREATE TABLE IF NOT EXISTS stock_adjustments (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        quantity_change INTEGER NOT NULL,
        previous_quantity INTEGER NOT NULL,
        new_quantity INTEGER NOT NULL,
        reason TEXT NOT NULL CHECK(reason IN ('purchase', 'sale', 'sale_return', 'manual_adjustment', 'damage', 'count', 'other')),
        reference_id TEXT,
        reference_type TEXT,
        notes TEXT,
        adjusted_by TEXT NOT NULL,
        store_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
        FOREIGN KEY (adjusted_by) REFERENCES users(id) ON DELETE RESTRICT,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS idx_stock_adjustments_product_id ON stock_adjustments(product_id);
      CREATE INDEX IF NOT EXISTS idx_stock_adjustments_store_id ON stock_adjustments(store_id);
      CREATE INDEX IF NOT EXISTS idx_stock_adjustments_created_at ON stock_adjustments(created_at);
      CREATE INDEX IF NOT EXISTS idx_stock_adjustments_reason ON stock_adjustments(reason);
    `);

    // Create Refunds Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS refunds (
        id TEXT PRIMARY KEY,
        refund_number TEXT NOT NULL UNIQUE,
        sale_id TEXT NOT NULL,
        store_id TEXT,
        refund_amount REAL NOT NULL,
        reason TEXT,
        refund_method TEXT NOT NULL DEFAULT 'cash',
        idempotency_key TEXT,
        processed_by TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE RESTRICT,
        FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE RESTRICT,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_refunds_number ON refunds(refund_number);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_refunds_idempotency_key ON refunds(idempotency_key, processed_by) WHERE idempotency_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_refunds_store_id ON refunds(store_id);
      CREATE INDEX IF NOT EXISTS idx_refunds_sale_id ON refunds(sale_id);
      CREATE INDEX IF NOT EXISTS idx_refunds_created_at ON refunds(created_at);
    `);

    // Create Refund Items Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS refund_items (
        id TEXT PRIMARY KEY,
        refund_id TEXT NOT NULL,
        sale_item_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price REAL NOT NULL,
        total_price REAL NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (refund_id) REFERENCES refunds(id) ON DELETE CASCADE,
        FOREIGN KEY (sale_item_id) REFERENCES sale_items(id) ON DELETE RESTRICT,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
      );
      CREATE INDEX IF NOT EXISTS idx_refund_items_refund_id ON refund_items(refund_id);
    `);

    // Create Reconciliations Table
    db.exec(`
      CREATE TABLE IF NOT EXISTS reconciliations (
        id TEXT PRIMARY KEY,
        shift_date DATETIME NOT NULL,
        cashier_id TEXT,
        store_id TEXT,
        expected_cash REAL NOT NULL DEFAULT 0,
        expected_card REAL NOT NULL DEFAULT 0,
        expected_upi REAL NOT NULL DEFAULT 0,
        counted_cash REAL NOT NULL DEFAULT 0,
        counted_card REAL NOT NULL DEFAULT 0,
        counted_upi REAL NOT NULL DEFAULT 0,
        variance_total REAL NOT NULL DEFAULT 0,
        notes TEXT,
        created_by TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (cashier_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS idx_reconciliations_shift_date ON reconciliations(shift_date);
      CREATE INDEX IF NOT EXISTS idx_reconciliations_store_id ON reconciliations(store_id);
      CREATE INDEX IF NOT EXISTS idx_reconciliations_cashier_id ON reconciliations(cashier_id);
    `);

    // Create Expiry Check Logs Table (audit trail for the background job)
    db.exec(`
      CREATE TABLE IF NOT EXISTS expiry_check_logs (
        id TEXT PRIMARY KEY,
        store_id TEXT,
        expired_count INTEGER NOT NULL DEFAULT 0,
        expiring_count INTEGER NOT NULL DEFAULT 0,
        expired_items TEXT,
        expiring_items TEXT,
        fired_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS idx_expiry_check_logs_fired_at ON expiry_check_logs(fired_at);
    `);

    // ── RBAC tables (Feature 10) ───────────────────────────────────────────
    db.exec(`
      CREATE TABLE IF NOT EXISTS roles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        is_system INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_roles_name ON roles(name);

      CREATE TABLE IF NOT EXISTS permissions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        category TEXT NOT NULL DEFAULT 'general',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_permissions_name ON permissions(name);
      CREATE INDEX IF NOT EXISTS idx_permissions_category ON permissions(category);

      CREATE TABLE IF NOT EXISTS role_permissions (
        role_id TEXT NOT NULL,
        permission_id TEXT NOT NULL,
        PRIMARY KEY (role_id, permission_id),
        FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
        FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS user_roles (
        user_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        PRIMARY KEY (user_id, role_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);
    `);

    // ── Stock transfers between stores (Feature 1) ────────────────────────
    db.exec(`
      CREATE TABLE IF NOT EXISTS transfers (
        id TEXT PRIMARY KEY,
        transfer_number TEXT NOT NULL UNIQUE,
        product_id TEXT NOT NULL,
        from_store_id TEXT NOT NULL,
        to_store_id TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK(quantity > 0),
        transferred_by TEXT NOT NULL,
        notes TEXT,
        idempotency_key TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
        FOREIGN KEY (from_store_id) REFERENCES stores(id) ON DELETE RESTRICT,
        FOREIGN KEY (to_store_id) REFERENCES stores(id) ON DELETE RESTRICT,
        FOREIGN KEY (transferred_by) REFERENCES users(id) ON DELETE RESTRICT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_transfers_number ON transfers(transfer_number);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_transfers_idempotency_key ON transfers(idempotency_key, transferred_by) WHERE idempotency_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_transfers_from_store ON transfers(from_store_id);
      CREATE INDEX IF NOT EXISTS idx_transfers_to_store ON transfers(to_store_id);
      CREATE INDEX IF NOT EXISTS idx_transfers_product ON transfers(product_id);
      CREATE INDEX IF NOT EXISTS idx_transfers_created_at ON transfers(created_at);
    `);

    // ── FTS5 Full-Text Search virtual tables & sync triggers ──────────────
    // These IF NOT EXISTS clauses make them safe on both fresh and migrated DBs.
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

    // One-time rebuild to populate FTS index from existing data
    db.exec(`
      INSERT INTO products_fts(products_fts) VALUES('rebuild');
      INSERT INTO categories_fts(categories_fts) VALUES('rebuild');
      INSERT INTO suppliers_fts(suppliers_fts) VALUES('rebuild');
      INSERT INTO users_fts(users_fts) VALUES('rebuild');
    `);

    // ── Event-sourced stock ledger sync ────────────────────────────────────
    // Every stock_adjustments insert recomputes the product's live quantity
    // directly from the immutable ledger. quantity_in_stock thus can never
    // drift from the audit trail, no matter which write path produced the row.
    db.exec(`
      CREATE TRIGGER IF NOT EXISTS trg_stock_ledger_sync
      AFTER INSERT ON stock_adjustments
      BEGIN
        UPDATE products
        SET quantity_in_stock = quantity_in_stock + NEW.quantity_change,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.product_id;
      END;
    `);

    // The stock ledger requires an actor for every row; the system identity is
    // the fallback actor for genesis/backfill entries created before a human
    // user exists in a fresh database. Runs last, once every table exists.
    ensureSystemUser();

    console.log('✓ Database tables initialized successfully');
  } catch (error) {
    console.error('✗ Database initialization error:', error.message);
    throw error;
  }
};

export default db;
