import { useState, useEffect, useRef, useCallback } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { Button, FormSelect, Badge } from '../components/FormElements';
import { productService, saleService, generateIdempotencyKey } from '../services';
import { formatCurrency, categoryVisuals } from '../utils/helpers';
import { useRealtime } from '../context/RealtimeContext';
import { useOffline } from '../context/OfflineContext';

const TAX_RATE = 0.18;
const SEARCH_DEBOUNCE_MS = 250;
const STOCK_REFRESH_MS = 20000;

export const POSPage = () => {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [paymentLines, setPaymentLines] = useState([{ method: 'cash', amount: '' }]);
  const [discount, setDiscount] = useState('');
  const [processing, setProcessing] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);
  const [loading, setLoading] = useState(false);
  const searchRef = useRef();
  const debounceRef = useRef();
  // Stable key per checkout intent — reused across transient retries, cleared on success.
  const saleKeyRef = useRef(null);
  const { stockMap } = useRealtime();
  const { isOnline, enqueueSale } = useOffline();

  // Load products (server-side search aware; reloads on demand for freshness)
  const loadProducts = useCallback(() => {
    setLoading(true);
    productService.getProducts({ limit: 200 })
      .then(res => setProducts(res.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadProducts();
    searchRef.current?.focus();

    // Periodic refresh so concurrent cashier stock changes become visible
    const interval = setInterval(loadProducts, STOCK_REFRESH_MS);
    return () => clearInterval(interval);
  }, [loadProducts]);

  // Live stock sync: fold in stock updates pushed over the WebSocket, and
  // clamp any cart quantities that have dropped below the live stock level.
  useEffect(() => {
    if (!stockMap || Object.keys(stockMap).length === 0) return;
    setProducts(prev => prev.map(p => {
      const live = stockMap[p.id];
      if (!live || live.quantityInStock === p.quantity_in_stock) return p;
      return { ...p, quantity_in_stock: live.quantityInStock };
    }));
    setCart(prev => prev.map(item => {
      const live = stockMap[item.product.id];
      if (!live || item.qty <= live.quantityInStock) return item;
      return { ...item, qty: live.quantityInStock };
    }));
  }, [stockMap]);

  // Debounced server-side search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const params = { limit: 200 };
      if (search.trim()) params.search = search.trim();
      setLoading(true);
      productService.getProducts(params)
        .then(res => setProducts(res.data.data))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, SEARCH_DEBOUNCE_MS);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [search]);

  const addToCart = (product) => {
    if (product.quantity_in_stock <= 0) {
      toast.warning(`${product.name} is out of stock`);
      return;
    }
    setCart(prev => {
      const idx = prev.findIndex(i => i.product.id === product.id);
      if (idx >= 0) {
        const updated = [...prev];
        if (updated[idx].qty >= product.quantity_in_stock) {
          toast.warning('Cannot exceed available stock');
          return prev;
        }
        updated[idx] = { ...updated[idx], qty: updated[idx].qty + 1 };
        return updated;
      }
      return [...prev, { product, qty: 1 }];
    });
    setSearch('');
    loadProducts();
    searchRef.current?.focus();
  };

  const updateQty = (productId, delta) => {
    setCart(prev => {
      const updated = prev.map(item => {
        if (item.product.id !== productId) return item;
        const newQty = item.qty + delta;
        if (newQty <= 0) return null;
        if (newQty > item.product.quantity_in_stock) {
          toast.warning('Cannot exceed available stock');
          return item;
        }
        return { ...item, qty: newQty };
      }).filter(Boolean);
      return updated;
    });
  };

  const removeFromCart = (productId) => setCart(prev => prev.filter(i => i.product.id !== productId));

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.qty, 0);
  const discountAmt = Math.min(parseFloat(discount) || 0, subtotal);
  const taxableAmount = subtotal - discountAmt;
  const taxAmount = taxableAmount * TAX_RATE;
  const total = taxableAmount + taxAmount;

  const setLine = (i, patch) => setPaymentLines(prev => prev.map((l, j) => j === i ? { ...l, ...patch } : l));
  const addLine = () => setPaymentLines(prev => prev.length < 3 ? [...prev, { method: 'cash', amount: '' }] : prev);
  const removeLine = (i) => setPaymentLines(prev => prev.filter((_, j) => j !== i));
  const autoFillRemainder = () => {
    setPaymentLines(prev => {
      const filled = prev.map(l => ({ ...l, amount: (parseFloat(l.amount) || 0).toFixed(2) }));
      const allocated = filled.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0);
      let remainder = Math.round((total - allocated) * 100) / 100;
      return filled.map(l => {
        if (remainder <= 0) return l;
        if ((parseFloat(l.amount) || 0) === 0) {
          const take = Math.round(remainder * 100) / 100;
          remainder = 0;
          return { ...l, amount: take.toFixed(2) };
        }
        return l;
      });
    });
  };
  const paymentsAllocated = paymentLines.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0);
  const remainingToAssign = total - paymentsAllocated;

  const getPrimaryMethod = () => {
    const positive = paymentLines.filter(l => (parseFloat(l.amount) || 0) > 0);
    if (positive.length === 0) return 'cash';
    return positive.reduce((a, b) => (parseFloat(a.amount) > parseFloat(b.amount) ? a : b)).method;
  };

  const handleCheckout = async () => {
    if (cart.length === 0) { toast.error('Cart is empty'); return; }
    // Generate a key for this checkout intent if one isn't already in flight.
    // This ensures retries (network blip, double-click) hit the server's dedup
    // layer instead of creating duplicate sales.
    if (!saleKeyRef.current) {
      saleKeyRef.current = generateIdempotencyKey('sale');
    }
    setProcessing(true);

    const positivePayments = paymentLines.filter(l => (parseFloat(l.amount) || 0) > 0);
    let splitPayments = undefined;
    if (positivePayments.length > 1) {
      if (Math.abs(paymentsAllocated - total) > 0.01) {
        toast.error(`Assigned payments (${paymentsAllocated.toFixed(2)}) must equal the total (${total.toFixed(2)})`);
        setProcessing(false);
        return;
      }
      splitPayments = positivePayments.map(p => ({
        method: p.method,
        amount: Math.round(parseFloat(p.amount) * 100) / 100
      }));
    }

    const buildPayload = () => ({
      items: cart.map(item => ({
        productId: item.product.id,
        quantity: item.qty,
        unitPrice: item.product.price
      })),
      taxRate: TAX_RATE,
      discountAmount: discountAmt,
      paymentMethod: getPrimaryMethod(),
      payments: splitPayments
    });

    const clearCartAfterSale = (extra) => {
      setCart([]);
      setDiscount('');
      setPaymentLines([{ method: 'cash', amount: '' }]);
      if (extra) extra();
    };

    // Offline: keep selling at the counter, queue the sale for later sync.
    if (!isOnline) {
      const id = enqueueSale(buildPayload(), saleKeyRef.current);
      // Key consumed — clear so the next checkout gets a fresh one.
      saleKeyRef.current = null;
      setLastReceipt({ invoice_number: 'OFFLINE-QUEUED', total_amount: total, payments: positivePayments });
      clearCartAfterSale(() => {
        // optimistic local stock decrement so the UI stays truthful offline
        cart.forEach(item => {
          const base = parseInt(localStorage.getItem(`stock_${item.product.id}`) || '0') || item.product.quantity_in_stock;
          localStorage.setItem(`stock_${item.product.id}`, String(Math.max(0, base - item.qty)));
        });
      });
      toast.success(`Sale queued (offline) · sync id ${id}`);
      setProcessing(false);
      return;
    }

    try {
      const sale = await saleService.createSale(buildPayload(), saleKeyRef.current);
      // Key consumed — clear so the next checkout gets a fresh one.
      saleKeyRef.current = null;
      setLastReceipt(sale.data.data);
      clearCartAfterSale();
      toast.success(`Sale complete · ${sale.data.data.invoice_number}`);
      loadProducts();
    } catch (err) {
      // Network dropped mid-checkout — fall back to the offline queue too.
      if (!err.response) {
        const id = enqueueSale(buildPayload(), saleKeyRef.current);
        // Key consumed — clear so the next checkout gets a fresh one.
        saleKeyRef.current = null;
        setLastReceipt({ invoice_number: 'OFFLINE-QUEUED', total_amount: total, payments: positivePayments });
        clearCartAfterSale();
        toast.success(`Connection lost — sale queued for sync · ${id}`);
      } else {
        toast.error(err.response?.data?.error || 'Checkout failed');
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Sales</p>
          <h1 className="text-3xl font-semibold text-white">Point of Sale</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6">
          {/* Left: Product search + grid */}
          <div className="space-y-4">
            {/* Search bar */}
            <div className="relative">
              <span aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
              <input
                ref={searchRef}
                id="pos-search"
                aria-label="Search products or scan barcode"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search product name or scan barcode..."
                className="w-full rounded-2xl border border-slate-700 bg-slate-900/80 pl-10 pr-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm"
                onKeyDown={e => {
                  if (e.key === 'Enter' && products.length === 1) addToCart(products[0]);
                }}
              />
            </div>

            {/* Product grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {products.map(p => {
                const visual = categoryVisuals(p.category_name || p.category);
                return (
                <button
                  key={p.id}
                  id={`product-${p.id}`}
                  aria-label={`Add ${p.name} to cart`}
                  onClick={() => addToCart(p)}
                  disabled={p.quantity_in_stock <= 0}
                  className={`text-left rounded-2xl border p-3 transition-all duration-150 group ${
                    p.quantity_in_stock <= 0
                      ? 'border-slate-800 bg-slate-900/30 opacity-50 cursor-not-allowed'
                      : `border-white/10 bg-slate-900/60 hover:border-sky-500/50 hover:bg-sky-500/5 hover:shadow-lg cursor-pointer`
                  }`}
                >
                  <div className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br text-2xl mb-2 border ${visual.accent}`}>
                    {visual.emoji}
                  </div>
                  <p className="text-sm font-semibold text-slate-100 leading-tight line-clamp-2">{p.name}</p>
                  <p className="text-[11px] font-medium mt-1 truncate">{p.category_name || '—'}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{p.unit} · Stock: {p.quantity_in_stock}</p>
                  <p className="text-base font-semibold text-emerald-300 mt-2">{formatCurrency(p.price)}</p>
                  {p.quantity_in_stock <= p.low_stock_threshold && p.quantity_in_stock > 0 && (
                    <Badge variant="warning" className="mt-1 text-[10px]">Low stock</Badge>
                  )}
                </button>
                );
              })}
              {!loading && products.length === 0 && (
                <div className="col-span-full text-center py-12 text-slate-500">No products found</div>
              )}
              {loading && products.length === 0 && (
                <div className="col-span-full text-center py-6 text-slate-600 text-sm">Loading products...</div>
              )}
            </div>
          </div>

          {/* Right: Cart + checkout */}
          <div className="rounded-[28px] border border-white/10 bg-slate-950/90 p-5 flex flex-col gap-4 sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto">
            <h2 className="text-lg font-semibold text-slate-100">Cart</h2>

            {/* Cart items */}
            {cart.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-slate-600 text-sm py-8">
                Add products to get started
              </div>
            ) : (
              <div className="space-y-2 flex-1">
                {cart.map(({ product, qty }) => (
                  <div key={product.id} className="flex items-center gap-2 py-2 border-b border-white/5">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">{product.name}</p>
                      <p className="text-xs text-slate-500">{formatCurrency(product.price)} × {qty}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => updateQty(product.id, -1)}
                        aria-label={`Decrease quantity of ${product.name}`}
                        className="w-6 h-6 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-bold transition-colors">−</button>
                      <span className="text-slate-100 text-sm w-5 text-center">{qty}</span>
                      <button onClick={() => updateQty(product.id, +1)}
                        aria-label={`Increase quantity of ${product.name}`}
                        className="w-6 h-6 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-bold transition-colors">+</button>
                    </div>
                    <p className="text-emerald-300 text-sm font-semibold w-20 text-right">{formatCurrency(product.price * qty)}</p>
                    <button onClick={() => removeFromCart(product.id)}
                      aria-label={`Remove ${product.name} from cart`}
                      className="text-rose-400 hover:text-rose-300 text-sm ml-1 transition-colors">✕</button>
                  </div>
                ))}
              </div>
            )}

            {/* Discount */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">Discount (₹)</label>
              <input
                type="number"
                min="0"
                max={subtotal}
                step="0.01"
                value={discount}
                onChange={e => setDiscount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-2xl border border-slate-700 bg-slate-900/80 px-4 py-2 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              {subtotal > 0 && (parseFloat(discount) || 0) > subtotal && (
                <p className="text-xs text-amber-400 mt-1">
                  Discount limited to {formatCurrency(subtotal)} (cannot exceed subtotal)
                </p>
              )}
            </div>

            {/* Payment method — supports split payments */}
            <div className="space-y-2">
              <label htmlFor="payment-method" className="block text-xs text-slate-400">Payment Method</label>
              {paymentLines.map((line, i) => (
                <div key={i} className="flex items-center gap-2">
                  <FormSelect
                    id={i === 0 ? 'payment-method' : `payment-method-${i}`}
                    value={line.method}
                    onChange={e => setLine(i, { method: e.target.value })}
                    aria-label={`Payment method ${i + 1}`}
                  >
                    <option value="cash">💵 Cash</option>
                    <option value="card">💳 Card</option>
                    <option value="upi">📱 UPI</option>
                  </FormSelect>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.amount}
                    onChange={e => setLine(i, { amount: e.target.value })}
                    placeholder="0.00"
                    aria-label={`Amount for line ${i + 1}`}
                    className="w-28 flex-1 rounded-2xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  {paymentLines.length > 1 && (
                    <button
                      onClick={() => removeLine(i)}
                      aria-label={`Remove payment line ${i + 1}`}
                      className="text-rose-400 hover:text-rose-300 text-sm transition-colors">✕</button>
                  )}
                </div>
              ))}
              <div className="flex items-center gap-2">
                {paymentLines.length < 3 && (
                  <button onClick={addLine}
                    className="text-xs text-sky-400 hover:text-sky-300 transition-colors">+ Add payment method</button>
                )}
                {remainingToAssign > 0.005 && (
                  <button onClick={autoFillRemainder}
                    className="text-xs text-amber-400 hover:text-amber-300 transition-colors">Auto-fill remainder</button>
                )}
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Assigned</span>
                <span className={Math.abs(remainingToAssign) < 0.005 ? 'text-emerald-400' : 'text-amber-400'}>
                  {formatCurrency(paymentsAllocated)} / {formatCurrency(total)}
                  {Math.abs(remainingToAssign) >= 0.005 && ` · remain ${formatCurrency(remainingToAssign)}`}
                </span>
              </div>
            </div>

            {/* Summary */}
            <div className="rounded-2xl bg-slate-900/60 border border-white/5 p-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal</span><span>{formatCurrency(subtotal)}</span>
              </div>
              {discountAmt > 0 && (
                <div className="flex justify-between text-amber-400">
                  <span>Discount</span><span>-{formatCurrency(discountAmt)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-400">
                <span>GST (18%)</span><span>{formatCurrency(taxAmount)}</span>
              </div>
              <div className="flex justify-between text-lg font-bold pt-2 border-t border-white/10">
                <span className="text-slate-100">Total</span>
                <span className="text-emerald-300">{formatCurrency(total)}</span>
              </div>
            </div>

            <Button
              id="checkout-btn"
              variant="success"
              size="lg"
              loading={processing}
              onClick={handleCheckout}
              disabled={cart.length === 0 || processing}
              className="w-full"
            >
              ✓ Complete Sale
            </Button>

            {cart.length > 0 && (
              <button onClick={() => setCart([])}
                className="text-xs text-slate-500 hover:text-rose-400 transition-colors text-center">
                Clear cart
              </button>
            )}
          </div>
        </div>

        {/* Last receipt banner */}
        {lastReceipt && (
          <div className="mt-6 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-emerald-300 font-semibold">Sale Complete ✓</p>
              <p className="text-slate-400 text-sm">Invoice: <span className="font-mono text-sky-300">{lastReceipt.invoice_number}</span> · Total: <span className="text-emerald-300">{formatCurrency(lastReceipt.total_amount)}</span></p>
              {(lastReceipt.payments?.length || 0) > 0 && (
                <p className="text-slate-400 text-sm mt-0.5">
                  Paid: {lastReceipt.payments.map(p => `${p.method} ${formatCurrency(p.amount)}`).join(' + ')}
                </p>
              )}
            </div>
            <button onClick={() => setLastReceipt(null)} aria-label="Dismiss receipt banner" className="text-slate-500 hover:text-slate-300 text-sm transition-colors">✕</button>
          </div>
        )}
      </div>
    </Layout>
  );
};
