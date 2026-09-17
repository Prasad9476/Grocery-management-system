import db, { initializeDatabase } from '../src/config/schema.js';
import { User } from '../src/models/User.js';
import { Product } from '../src/models/Product.js';
import { Sale, SaleItem } from '../src/models/Sale.js';
import { Purchase, PurchaseItem } from '../src/models/Purchase.js';
import { Category } from '../src/models/Category.js';
import { Supplier } from '../src/models/Supplier.js';
import { Refund } from '../src/models/Refund.js';
import { StockAdjustment } from '../src/models/StockAdjustment.js';
import { generateId } from '../src/utils/helpers.js';

let userId;
let category;
let supplier;

const uniqueSuffix = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const createUser = (role = 'staff') => {
  const suffix = uniqueSuffix();
  return User.create(`user_${suffix}`, `user_${suffix}@test.com`, 'password123', role);
};

const createCategory = () => {
  return Category.create(`cat_${uniqueSuffix()}`);
};

const createSupplier = () => {
  return Supplier.create(`sup_${uniqueSuffix()}`);
};

const createProduct = (stock = 100) => {
  const suffix = uniqueSuffix();
  return Product.create({
    name: `product_${suffix}`,
    barcode: `BC_${suffix}`,
    categoryId: category.id,
    supplierId: supplier.id,
    price: 100,
    costPrice: 60,
    unit: 'pcs',
    quantity: stock,
    lowStockThreshold: 10
  });
};

beforeAll(() => {
  initializeDatabase();
  userId = createUser('staff').id;
  category = createCategory();
  supplier = createSupplier();
});

afterAll(() => {
  db.close();
});

describe('User Model', () => {
  test('defaults to staff role when not provided', () => {
    const user = createUser();
    expect(user.role).toBe('staff');
  });
  test('allows setting admin role', () => {
    const user = createUser('admin');
    expect(user.role).toBe('admin');
  });
  test('findByEmail finds the correct user', () => {
    const u = createUser();
    const found = User.findByEmail(u.email);
    expect(found.id).toBe(u.id);
  });
  test('findById finds the correct user', () => {
    const u = createUser();
    const found = User.findById(u.id);
    expect(found.username).toBe(u.username);
  });
  test('update changes user details', () => {
    const u = createUser();
    const updated = User.update(u.id, { role: 'admin' });
    expect(updated.role).toBe('admin');
  });
  test('delete removes user', () => {
    const u = createUser();
    expect(User.delete(u.id)).toBe(true);
    expect(User.findById(u.id)).toBeUndefined();
  });
});

describe('Product Model', () => {
  test('creates product with correct stock', () => {
    const p = createProduct(50);
    expect(p.quantity_in_stock).toBe(50);
  });
  test('updateStock increments for positive values', () => {
    const p = createProduct(10);
    Product.updateStock(p.id, 5);
    expect(Product.findById(p.id).quantity_in_stock).toBe(15);
  });
  test('updateStock decrements for negative values', () => {
    const p = createProduct(10);
    Product.updateStock(p.id, -4);
    expect(Product.findById(p.id).quantity_in_stock).toBe(6);
  });
  test('getLowStockProducts returns only products at/below threshold', () => {
    const p = createProduct(3);
    const low = Product.getLowStockProducts();
    expect(low.some(x => x.id === p.id)).toBe(true);
  });
});

describe('Sale Model Atomicity & Reversals', () => {
  test('sale creation deducts stock', () => {
    const p = createProduct(20);
    const sale = Sale.create(userId, [
      { productId: p.id, quantity: 5, unitPrice: 100, total_price: 500 }
    ]);
    expect(Product.findById(p.id).quantity_in_stock).toBe(15);
    expect(sale.invoice_number).toBeDefined();
  });

  test('sale rolls back entirely when stock insufficient', () => {
    const p = createProduct(5);
    expect(() => Sale.create(userId, [
      { productId: p.id, quantity: 10, unitPrice: 100, total_price: 1000 }
    ])).toThrow(/Insufficient stock/);
    // Stock unchanged
    expect(Product.findById(p.id).quantity_in_stock).toBe(5);
  });

  test('aggregates duplicate productIds and validates against combined quantity', () => {
    const p = createProduct(8);
    // Each line is 5 units which individually passes (5 < 8), but the combined
    // 10 exceeds stock — must be rejected rather than driving stock negative.
    expect(() => Sale.create(userId, [
      { productId: p.id, quantity: 5, unitPrice: 100, total_price: 500 },
      { productId: p.id, quantity: 5, unitPrice: 100, total_price: 500 }
    ])).toThrow(/Insufficient stock/);
    expect(Product.findById(p.id).quantity_in_stock).toBe(8);
  });

  test('aggregates duplicate productIds and deducts stock once', () => {
    const p = createProduct(12);
    const sale = Sale.create(userId, [
      { productId: p.id, quantity: 5, unitPrice: 100, total_price: 500 },
      { productId: p.id, quantity: 5, unitPrice: 100, total_price: 500 }
    ]);
    expect(Product.findById(p.id).quantity_in_stock).toBe(2);
    expect(sale.subtotal).toBe(1000);
  });

  test('insufficient aggregated stock throws', () => {
    const p = createProduct(6);
    expect(() => Sale.create(userId, [
      { productId: p.id, quantity: 4, unitPrice: 100, total_price: 400 },
      { productId: p.id, quantity: 4, unitPrice: 100, total_price: 400 }
    ])).toThrow(/Insufficient stock/);
    expect(Product.findById(p.id).quantity_in_stock).toBe(6);
  });

  test('sale deletion restores stock', () => {
    const p = createProduct(20);
    const sale = Sale.create(userId, [
      { productId: p.id, quantity: 5, unitPrice: 100, total_price: 500 }
    ]);
    const after = Product.findById(p.id).quantity_in_stock; // 15
    expect(Sale.delete(sale.id)).toBe(true);
    expect(Product.findById(p.id).quantity_in_stock).toBe(after + 5);
  });

  test('sale deletion fails for non-existent sale', () => {
    expect(Sale.delete('nonexistent')).toBe(false);
  });

  test('sale retrieval includes cashier name', () => {
    const p = createProduct(20);
    const sale = Sale.create(userId, [
      { productId: p.id, quantity: 1, unitPrice: 100, total_price: 100 }
    ]);
    expect(sale.created_by_name).toBeDefined();
    expect(sale.created_by).toBe(userId);
  });

  test('top selling products returns sold items', () => {
    const p = createProduct(50);
    Sale.create(userId, [
      { productId: p.id, quantity: 10, unitPrice: 100, total_price: 1000 }
    ]);
    const top = Sale.getTopSellingProducts(10, 365);
    expect(top.some(x => x.id === p.id)).toBe(true);
  });
});

describe('Purchase Model Reversals', () => {
  test('purchase creation adds stock', () => {
    const p = createProduct(5);
    const purchase = Purchase.create(supplier.id, userId, [
      { productId: p.id, quantity: 10, unitPrice: 50, total_price: 500 }
    ]);
    expect(Product.findById(p.id).quantity_in_stock).toBe(15);
    expect(purchase.total_amount).toBe(500);
  });

  test('purchase deletion deducts stock (reversal)', () => {
    const p = createProduct(5);
    const purchase = Purchase.create(supplier.id, userId, [
      { productId: p.id, quantity: 10, unitPrice: 50, total_price: 500 }
    ]);
    const after = Product.findById(p.id).quantity_in_stock; // 15
    expect(Purchase.delete(purchase.id)).toBe(true);
    expect(Product.findById(p.id).quantity_in_stock).toBe(after - 10);
  });

  test('purchase deletion fails for non-existent purchase', () => {
    expect(Purchase.delete('nonexistent')).toBe(false);
  });

  test('purchase update sets status to completed', () => {
    const p = createProduct(5);
    const purchase = Purchase.create(supplier.id, userId, [
      { productId: p.id, quantity: 5, unitPrice: 50, total_price: 250 }
    ]);
    const updated = Purchase.update(purchase.id, { status: 'completed' });
    expect(updated.status).toBe('completed');
  });
});

describe('Stock Adjustment Audit Log', () => {
  test('logs a purchase stock change', () => {
    const p = createProduct(10);
    Purchase.create(supplier.id, userId, [
      { productId: p.id, quantity: 5, unitPrice: 50, total_price: 250 }
    ]);
    const adjustments = StockAdjustment.getByProduct(p.id);
    const purchaseAdj = adjustments.find(a => a.reason === 'purchase');
    expect(purchaseAdj).toBeDefined();
    expect(purchaseAdj.quantity_change).toBe(5);
    expect(purchaseAdj.new_quantity).toBe(15);
  });

  test('logs a sale stock change', () => {
    const p = createProduct(20);
    Sale.create(userId, [
      { productId: p.id, quantity: 3, unitPrice: 100, total_price: 300 }
    ]);
    const adjustments = StockAdjustment.getByProduct(p.id);
    const saleAdj = adjustments.find(a => a.reason === 'sale');
    expect(saleAdj).toBeDefined();
    expect(saleAdj.quantity_change).toBe(-3);
  });

  test('filters by reason', () => {
    const p = createProduct(20);
    Purchase.create(supplier.id, userId, [
      { productId: p.id, quantity: 2, unitPrice: 50, total_price: 100 }
    ]);
    const purchases = StockAdjustment.getAll({ reason: 'purchase', productId: p.id });
    expect(purchases.every(a => a.reason === 'purchase')).toBe(true);
  });
});

describe('Refund Model', () => {
  test('creates a refund, restores stock, and records it', () => {
    const p = createProduct(50);
    const sale = Sale.create(userId, [
      { productId: p.id, quantity: 10, unitPrice: 100, total_price: 1000 }
    ]);
    const stockAfterSale = Product.findById(p.id).quantity_in_stock; // 40

    const saleItems = SaleItem.getBySaleId(sale.id);
    const saleItem = saleItems[0];

    const refund = Refund.create(sale.id, [
      { saleItemId: saleItem.id, quantity: 4 }
    ], 'Customer return', userId);

    expect(refund.refund_number).toBeDefined();
    // Tax-inclusive refund: 4 × ₹100 subtotal + 18% pro-rata tax = ₹472
    expect(refund.refund_amount).toBe(472);
    expect(Product.findById(p.id).quantity_in_stock).toBe(stockAfterSale + 4);

    // Audit entry for the return
    const adjustments = StockAdjustment.getByProduct(p.id);
    const returnAdj = adjustments.find(a => a.reason === 'sale_return');
    expect(returnAdj).toBeDefined();
    expect(returnAdj.quantity_change).toBe(4);
  });

  test('rejects refunding more than was purchased', () => {
    const p = createProduct(50);
    const sale = Sale.create(userId, [
      { productId: p.id, quantity: 5, unitPrice: 100, total_price: 500 }
    ]);
    const saleItems = SaleItem.getBySaleId(sale.id);
    const saleItem = saleItems[0];

    expect(() => Refund.create(sale.id, [
      { saleItemId: saleItem.id, quantity: 10 }
    ], null, userId)).toThrow(/only 5 were purchased/);
  });

  test('rejects refunding against a non-existent sale', () => {
    expect(() => Refund.create('nonexistent', [
      { saleItemId: 'x', quantity: 1 }
    ], null, userId)).toThrow(/Sale not found/);
  });

  test('tracks refund totals by date range', () => {
    const p = createProduct(50);
    const sale = Sale.create(userId, [
      { productId: p.id, quantity: 5, unitPrice: 100, total_price: 500 }
    ]);
    const saleItems = SaleItem.getBySaleId(sale.id);
    Refund.create(sale.id, [
      { saleItemId: saleItems[0].id, quantity: 2 }
    ], null, userId);

    const today = new Date().toISOString().slice(0, 10);
    const totals = Refund.getTotalByDateRange(today, today);
    expect(totals.count).toBeGreaterThanOrEqual(1);
    expect(totals.total).toBeGreaterThan(0);
  });

  test('rejects a second refund that would exceed the purchased quantity', () => {
    const p = createProduct(50);
    const sale = Sale.create(userId, [
      { productId: p.id, quantity: 5, unitPrice: 100, total_price: 500 }
    ]);
    const saleItems = SaleItem.getBySaleId(sale.id);
    const saleItemId = saleItems[0].id;
    const stockAfterSale = Product.findById(p.id).quantity_in_stock; // 45

    // First refund of 3 is fine
    Refund.create(sale.id, [
      { saleItemId, quantity: 3 }
    ], null, userId);
    const stockAfterFirst = Product.findById(p.id).quantity_in_stock; // 48

    // Second refund of 3 exceeds 5 purchased → must be rejected (no double-pay,
    // no double stock restore)
    expect(() => Refund.create(sale.id, [
      { saleItemId, quantity: 3 }
    ], null, userId)).toThrow(/already refunded 3 of 5 purchased/);

    // Stock must NOT have changed from the rejected attempt
    expect(Product.findById(p.id).quantity_in_stock).toBe(stockAfterFirst);

    // A second refund within the remaining allowance (2) is still allowed
    const second = Refund.create(sale.id, [
      { saleItemId, quantity: 2 }
    ], null, userId);
    // Tax-inclusive: 2 × ₹100 subtotal + 18% pro-rata tax = ₹236
    expect(second.refund_amount).toBe(236);
    // Fully restored: after sale 45 + 5 total refunded = 50 (original stock)
    expect(Product.findById(p.id).quantity_in_stock).toBe(50);
  });
});
