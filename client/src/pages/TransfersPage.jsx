import { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Button, FormSelect, FormInput, Badge } from '../components/FormElements';
import { productService, categoryService, supplierService, storeService, transferService, generateIdempotencyKey } from '../services';
import { formatCurrency } from '../utils/helpers';

export const TransfersPage = () => {
  const [transfers, setTransfers] = useState([]);
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ productId: '', fromStoreId: '', toStoreId: '', quantity: '', notes: '' });
  // One stable key per transfer form session; generated on open, cleared on commit.
  const transferKeyRef = useRef(null);

  useEffect(() => { loadAll(); }, []);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tRes, pRes, sRes] = await Promise.allSettled([
        transferService.getTransfers(),
        productService.getProducts({ limit: 500 }),
        storeService.getActiveStores()
      ]);
      if (tRes.status === 'fulfilled' && tRes.value.data?.success) setTransfers(tRes.value.data.data);
      if (pRes.status === 'fulfilled') setProducts(pRes.value.data?.data);
      if (sRes.status === 'fulfilled') setStores(sRes.value.data?.data || []);
    } catch {
      toast.error('Failed to load transfers');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.productId || !form.fromStoreId || !form.toStoreId || !form.quantity) {
      toast.error('All fields are required'); return;
    }
    if (form.fromStoreId === form.toStoreId) { toast.error('Source and destination must differ'); return; }
    const qty = parseInt(form.quantity);
    if (isNaN(qty) || qty <= 0) { toast.error('Quantity must be positive'); return; }
    setSaving(true);
    try {
      const res = await transferService.createTransfer({
        productId: form.productId,
        fromStoreId: form.fromStoreId,
        toStoreId: form.toStoreId,
        quantity: qty,
        notes: form.notes || undefined
      }, transferKeyRef.current);

      if (res.data?.success) {
        // Key consumed — clear so reopening the form gets a fresh key.
        transferKeyRef.current = null;
        toast.success(res.data.message || 'Transfer complete');
        setFormOpen(false);
        setForm({ productId: '', fromStoreId: '', toStoreId: '', quantity: '', notes: '' });
        loadAll();
      } else {
        toast.error(res.data?.error || 'Transfer failed');
      }
    } catch (err) {
      toast.error(err.response?.data?.error || err.response?.data?.message || 'Transfer failed');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'transfer_number', label: 'Transfer #', render: (v) => (
      <span className="font-mono text-sky-300 text-sm">{v}</span>
    )},
    { key: 'product_name', label: 'Product', render: (v, row) => (
      <div>
        <p className="font-semibold text-slate-100">{v}</p>
        <p className="text-xs text-slate-500">{row.quantity} {row.unit}</p>
      </div>
    )},
    { key: 'from_store_name', label: 'From', render: (v) => <span className="text-amber-300">{v}</span> },
    { key: 'to_store_name', label: 'To', render: (v) => <span className="text-emerald-300">{v}</span> },
    { key: 'transferred_by_name', label: 'By', render: (v) => <span className="text-slate-400 text-sm">{v}</span> },
    { key: 'created_at', label: 'Date', render: (v) => <span className="text-slate-500 text-sm">{new Date(v).toLocaleDateString()}</span> },
  ];

  return (
    <Layout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Multi-location</p>
            <h1 className="text-3xl font-semibold text-white">Stock Transfers</h1>
            <p className="text-slate-400 text-sm mt-1">{transfers.length} transfers recorded</p>
          </div>
          <Button id="new-transfer-btn" onClick={() => { setFormOpen(true); transferKeyRef.current = generateIdempotencyKey('transfer'); }}>+ New Transfer</Button>
        </div>

        {/* Create-transfer form */}
        {formOpen && (
          <div className="rounded-2xl border border-sky-500/30 bg-slate-900/90 p-5 space-y-3">
            <p className="text-sm font-semibold text-sky-300">New Stock Transfer</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="col-span-2">
                <FormSelect label="Product" id="tf-product" value={form.productId}
                  onChange={e => setForm(f => ({ ...f, productId: e.target.value }))}>
                  <option value="">Select product...</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.quantity_in_stock} {p.unit} ({p.store_name || 'unscoped'})
                    </option>
                  ))}
                </FormSelect>
              </div>
              <FormSelect label="From Store" id="tf-from" value={form.fromStoreId}
                onChange={e => setForm(f => ({ ...f, fromStoreId: e.target.value }))}>
                <option value="">Select store...</option>
                {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </FormSelect>
              <FormSelect label="To Store" id="tf-to" value={form.toStoreId}
                onChange={e => setForm(f => ({ ...f, toStoreId: e.target.value }))}>
                <option value="">Select store...</option>
                {stores.filter(s => s.id !== form.fromStoreId).map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </FormSelect>
              <FormInput label="Quantity" id="tf-qty" type="number" min="1"
                value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))} />
              <div className="col-span-2 flex items-end gap-2">
                <FormInput label="Notes" id="tf-notes" value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Optional" />
                <Button onClick={handleSubmit} loading={saving} disabled={saving}>Transfer</Button>
                <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button>
              </div>
            </div>
          </div>
        )}

        <DataTable columns={columns} data={transfers} loading={loading} emptyHint="No stock transfers have been recorded yet." />
      </div>
    </Layout>
  );
};
