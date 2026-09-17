import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Modal, ConfirmModal } from '../components/Modal';
import { Button, FormInput, FormSelect, Badge } from '../components/FormElements';
import { purchaseService, supplierService, productService } from '../services';
import { formatCurrency, formatDate } from '../utils/helpers';
import { exportCSV, exportPDF } from '../utils/export';

const EMPTY_FORM = { supplierId: '', items: [] };
const EMPTY_ITEM = { productId: '', quantity: '', unitPrice: '' };

export const PurchasesPage = () => {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);

  useEffect(() => { loadAll(); }, []);

  const loadAll = async () => {
    try {
      const [pRes, sRes, prRes] = await Promise.all([
        purchaseService.getPurchases({ limit: 200 }),
        supplierService.getSuppliers({ limit: 200 }),
        productService.getProducts({ limit: 500 })
      ]);
      setPurchases(pRes.data.data);
      setSuppliers(sRes.data.data);
      setProducts(prRes.data.data);
    } catch {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setForm({ supplierId: '', items: [{ ...EMPTY_ITEM }] });
    setModalOpen(true);
  };

  const closeModal = () => { setModalOpen(false); setForm(EMPTY_FORM); };

  const addItem = () => setForm(f => ({ ...f, items: [...f.items, { ...EMPTY_ITEM }] }));
  const removeItem = (idx) => setForm(f => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));

  const setItem = (idx, key, value) => setForm(f => {
    const items = [...f.items];
    items[idx] = { ...items[idx], [key]: value };
    // Auto-fill cost price when product is selected
    if (key === 'productId') {
      const prod = products.find(p => p.id === value);
      if (prod?.cost_price) items[idx].unitPrice = String(prod.cost_price);
    }
    return { ...f, items };
  });

  const totalAmount = form.items.reduce((sum, item) => {
    return sum + (parseFloat(item.quantity) || 0) * (parseFloat(item.unitPrice) || 0);
  }, 0);

  const handleSubmit = async () => {
    if (!form.supplierId) { toast.error('Select a supplier'); return; }
    if (form.items.length === 0) { toast.error('Add at least one item'); return; }
    for (const item of form.items) {
      if (!item.productId || !item.quantity || !item.unitPrice) {
        toast.error('Each item needs product, quantity, and unit price'); return;
      }
    }
    setSaving(true);
    try {
      await purchaseService.createPurchase({
        supplierId: form.supplierId,
        items: form.items.map(item => ({
          productId: item.productId,
          quantity: parseInt(item.quantity),
          unitPrice: parseFloat(item.unitPrice)
        }))
      });
      toast.success('Purchase recorded & stock updated');
      closeModal();
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create purchase');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p) => {
    setConfirmTarget(p);
  };

  const exportPurchases = () => {
    if (purchases.length === 0) { toast.info('Nothing to export yet'); return; }
    const cols = ['Purchase #', 'Date', 'Supplier', 'Status', 'Total'];
    const rows = purchases.map(p => [
      p.purchase_number, p.purchase_date, p.supplier_name || '—', p.status || 'pending', p.total_amount.toFixed(2)
    ]);
    const total = purchases.reduce((sum, p) => sum + (p.total_amount || 0), 0);
    exportCSV('purchases', cols, rows);
    exportPDF('purchases', 'Purchase Orders', cols, rows, `${purchases.length} orders · Total ${formatCurrency(total)}`);
  };

  const columns = [
    { key: 'purchase_number', label: 'Purchase #', render: (v) => <span className="font-mono text-sky-300 text-sm">{v}</span> },
    { key: 'supplier_name', label: 'Supplier', render: (v) => <span className="font-semibold text-slate-100">{v || '—'}</span> },
    { key: 'total_amount', label: 'Total', render: (v) => <span className="font-semibold text-emerald-300">{formatCurrency(v)}</span> },
    { key: 'status', label: 'Status', render: (v) => <Badge variant={v === 'completed' ? 'success' : 'warning'}>{v || 'pending'}</Badge> },
    { key: 'purchase_date', label: 'Date', render: (v) => <span className="text-slate-400 text-sm">{formatDate(v)}</span> },
    { key: 'created_by_name', label: 'By', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
    {
      key: 'actions', label: '',
      render: (_, row) => (
        <Button size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); handleDelete(row); }}>Delete</Button>
      )
    }
  ];

  return (
    <Layout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Inventory</p>
            <h1 className="text-3xl font-semibold text-white">Purchases</h1>
            <p className="text-slate-400 text-sm mt-1">{purchases.length} purchase orders</p>
          </div>
          <Button id="create-purchase-btn" onClick={openCreate}>+ New Purchase</Button>
          <Button variant="outline" onClick={exportPurchases} disabled={purchases.length === 0}>⬇ Export</Button>
        </div>

        <DataTable columns={columns} data={purchases} loading={loading} emptyHint="Record a purchase order to restock inventory." />
      </div>

      <Modal
        title="New Purchase Order"
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmit}
        submitLabel={saving ? 'Recording...' : `Record Purchase · ${formatCurrency(totalAmount)}`}
        size="xl"
      >
        <FormSelect label="Supplier *" id="purchase-supplier" value={form.supplierId}
          onChange={e => setForm(f => ({ ...f, supplierId: e.target.value }))}>
          <option value="">Select supplier...</option>
          {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </FormSelect>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-300">Line Items</p>
            <Button size="sm" variant="outline" onClick={addItem}>+ Add Item</Button>
          </div>

          {form.items.map((item, idx) => (
            <div key={idx} className="flex gap-2 items-end p-3 rounded-2xl bg-slate-900/60 border border-white/5">
              <div className="flex-1">
                <FormSelect
                  label="Product"
                  value={item.productId}
                  onChange={e => setItem(idx, 'productId', e.target.value)}
                >
                  <option value="">Select product...</option>
                  {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </FormSelect>
              </div>
              <div className="w-24">
                <FormInput
                  label="Qty"
                  type="number"
                  value={item.quantity}
                  onChange={e => setItem(idx, 'quantity', e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="w-28">
                <FormInput
                  label="Unit Price (₹)"
                  type="number"
                  value={item.unitPrice}
                  onChange={e => setItem(idx, 'unitPrice', e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div className="w-24 pb-4 text-right">
                <p className="text-xs text-slate-500 mb-1">Subtotal</p>
                <p className="text-sm font-semibold text-emerald-300">
                  {formatCurrency((parseFloat(item.quantity) || 0) * (parseFloat(item.unitPrice) || 0))}
                </p>
              </div>
              {form.items.length > 1 && (
                <button onClick={() => removeItem(idx)}
                  className="pb-4 text-rose-400 hover:text-rose-300 text-lg font-bold transition-colors">✕</button>
              )}
            </div>
          ))}

          <div className="flex justify-end px-3 py-2 rounded-2xl bg-slate-900/40 border border-white/5">
            <div className="text-right">
              <p className="text-xs text-slate-500">Total Amount</p>
              <p className="text-xl font-semibold text-emerald-300">{formatCurrency(totalAmount)}</p>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={async () => {
          try {
            await purchaseService.deletePurchase(confirmTarget.id);
            loadAll();
            toast.success('Purchase deleted');
          } catch (err) {
            toast.error(err.response?.data?.error || 'Cannot delete');
          } finally {
            setConfirmTarget(null);
          }
        }}
        message="Are you sure you want to delete this purchase and reverse its stock changes?"
      />
    </Layout>
  );
};
