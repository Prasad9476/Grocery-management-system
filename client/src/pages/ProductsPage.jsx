import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Modal, ConfirmModal } from '../components/Modal';
import { Button, FormInput, FormSelect, Badge } from '../components/FormElements';
import { productService, categoryService, supplierService } from '../services';
import { formatCurrency, formatDate } from '../utils/helpers';
import { LabelsModal } from '../components/LabelsModal';
import { useRealtime } from '../context/RealtimeContext';

const EMPTY_FORM = {
  name: '', barcode: '', categoryId: '', supplierId: '',
  price: '', costPrice: '', unit: 'kg', quantity: '',
  expiryDate: '', lowStockThreshold: '10',
  leadTimeDays: '7', reorderQuantity: '0'
};

export const ProductsPage = () => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [labelsFor, setLabelsFor] = useState([]);
  const { stockMap } = useRealtime();

  useEffect(() => { loadAll(); }, []);

  // Fold in live stock updates from the WebSocket
  useEffect(() => {
    if (!stockMap || Object.keys(stockMap).length === 0) return;
    setProducts(prev => prev.map(p => {
      const live = stockMap[p.id];
      if (!live || live.quantityInStock === p.quantity_in_stock) return p;
      return { ...p, quantity_in_stock: live.quantityInStock };
    }));
  }, [stockMap]);

  const loadAll = async () => {
    try {
      const [pRes, cRes, sRes] = await Promise.all([
        productService.getProducts({ limit: 200 }),
        categoryService.getCategories(200),
        supplierService.getSuppliers({ limit: 200 })
      ]);
      setProducts(pRes.data.data);
      setCategories(cRes.data.data);
      setSuppliers(sRes.data.data);
    } catch {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => { setEditTarget(null); setForm(EMPTY_FORM); setModalOpen(true); };
  const openEdit = (p) => {
    setEditTarget(p);
    setForm({
      name: p.name, barcode: p.barcode || '', categoryId: p.category_id || '',
      supplierId: p.supplier_id || '', price: String(p.price), costPrice: String(p.cost_price || ''),
      unit: p.unit || 'kg', quantity: String(p.quantity_in_stock), expiryDate: p.expiry_date || '',
      lowStockThreshold: String(p.low_stock_threshold || 10),
      leadTimeDays: String(p.lead_time_days ?? 7), reorderQuantity: String(p.reorder_quantity ?? 0)
    });
    setModalOpen(true);
  };
  const closeModal = () => { setModalOpen(false); setEditTarget(null); setForm(EMPTY_FORM); };

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.price) { toast.error('Name and price are required'); return; }
    setSaving(true);
    try {
      const payload = {
        name: form.name, barcode: form.barcode, categoryId: form.categoryId || null,
        supplierId: form.supplierId || null, price: parseFloat(form.price),
        costPrice: form.costPrice ? parseFloat(form.costPrice) : null,
        unit: form.unit, quantity: parseInt(form.quantity) || 0,
        expiryDate: form.expiryDate || null,
        lowStockThreshold: parseInt(form.lowStockThreshold) || 10,
        leadTimeDays: parseInt(form.leadTimeDays) || 7,
        reorderQuantity: parseInt(form.reorderQuantity) || 0
      };
      if (editTarget) {
        await productService.updateProduct(editTarget.id, payload);
        toast.success('Product updated');
      } else {
        await productService.createProduct(payload);
        toast.success('Product created');
      }
      closeModal();
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p) => {
    setConfirmTarget(p); return;
  };

  const filtered = products.filter(p => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.barcode || '').includes(search);
    const matchCat = !filterCat || p.category_id === filterCat;
    return matchSearch && matchCat;
  });

  // Reorder suggestions (7e): group low/out-of-stock products by supplier and
  // suggest a restock quantity (top-up to roughly double the threshold).
  const reorders = products
    .filter(p => (p.quantity_in_stock ?? 0) <= (p.low_stock_threshold ?? 0))
    .map(p => ({
      ...p,
      suggestedQty: Math.max((p.low_stock_threshold || 0) * 2 - p.quantity_in_stock, (p.low_stock_threshold || 1))
    }))
    .sort((a, b) => (a.quantity_in_stock - b.quantity_in_stock));

  const reorderBySupplier = suppliers
    .map(s => ({
      supplier: s,
      items: reorders.filter(r => r.supplier_id === s.id)
    }))
    .filter(g => g.items.length > 0);
  const reorderUnassigned = reorders.filter(r => !r.supplier_id);
  if (reorderUnassigned.length > 0) reorderBySupplier.push({ supplier: { name: 'Unassigned' }, items: reorderUnassigned });

  const copyReorderList = async () => {
    const text = reorderBySupplier.map(g =>
      `[${g.supplier.name}]\n${g.items.map(i => `  ${i.name} — order ${i.suggestedQty} ${i.unit} (${i.quantity_in_stock} left)`).join('\n')}`
    ).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Reorder list copied to clipboard');
    } catch {
      toast.error('Could not copy — please copy manually');
    }
  };

  const stockBadge = (p) => {
    if (p.quantity_in_stock === 0) return <Badge variant="danger">Out of Stock</Badge>;
    if (p.quantity_in_stock <= p.low_stock_threshold) return <Badge variant="warning">Low Stock</Badge>;
    return <Badge variant="success">In Stock</Badge>;
  };

  const columns = [
    { key: 'name', label: 'Product', render: (v, row) => (
      <div>
        <p className="font-semibold text-slate-100">{v}</p>
        <p className="text-xs text-slate-500">{row.barcode || 'No barcode'}</p>
      </div>
    )},
    { key: 'category_name', label: 'Category', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
    { key: 'price', label: 'Price', render: (v) => <span className="font-semibold text-emerald-300">{formatCurrency(v)}</span> },
    { key: 'quantity_in_stock', label: 'Stock', render: (v, row) => (
      <div className="flex items-center gap-2">
        <span className="font-semibold text-slate-100">{v} {row.unit}</span>
        {stockBadge(row)}
      </div>
    )},
    { key: 'expiry_date', label: 'Expiry', render: (v) => v ? <span className="text-slate-400 text-sm">{formatDate(v)}</span> : <span className="text-slate-600 text-sm">—</span> },
    {
      key: 'actions', label: '',
      render: (_, row) => (
        <div className="flex gap-2 justify-end">
          <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setLabelsFor([row]); setLabelsOpen(true); }}>Labels</Button>
          <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); openEdit(row); }}>Edit</Button>
          <Button size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); handleDelete(row); }}>Delete</Button>
        </div>
      )
    }
  ];

  return (
    <Layout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Inventory</p>
            <h1 className="text-3xl font-semibold text-white">Products</h1>
            <p className="text-slate-400 text-sm mt-1">{products.length} total products</p>
          </div>
          <Button id="create-product-btn" onClick={openCreate}>+ New Product</Button>
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap">
          <FormInput
            id="product-search"
            placeholder="Search products..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-64"
          />
          <FormSelect
            id="product-category-filter"
            value={filterCat}
            onChange={e => setFilterCat(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </FormSelect>

          {reorders.length > 0 && (
            <div className="w-full rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-amber-300">
                  🔔 {reorders.length} item{reorders.length > 1 ? 's' : ''} need restocking
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={copyReorderList}>📋 Copy list</Button>
                  <Button size="sm" variant="outline"
                    onClick={() => { setLabelsFor(reorders); setLabelsOpen(true); }}>🏷️ Labels</Button>
                </div>
              </div>
              <div className="mt-2 space-y-1.5 text-sm text-amber-200/80">
                {reorderBySupplier.map((g, i) => (
                  <p key={i}>
                    <span className="font-semibold text-amber-300">{g.supplier.name}:</span>{' '}
                    {g.items.map(it => `${it.name} × ${it.suggestedQty}${it.unit}`).join(', ')}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>

        <DataTable columns={columns} data={filtered} loading={loading} emptyHint="Create your first product to start tracking inventory." />
      </div>

      <Modal
        title={editTarget ? 'Edit Product' : 'New Product'}
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmit}
        submitLabel={saving ? 'Saving...' : (editTarget ? 'Update' : 'Create')}
        size="lg"
      >
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <FormInput label="Product Name *" id="product-name" value={form.name} onChange={set('name')} placeholder="e.g. Full Cream Milk" />
          </div>
          <FormInput label="Barcode" id="product-barcode" value={form.barcode} onChange={set('barcode')} placeholder="EAN-13 or custom" />
          <FormSelect label="Unit" id="product-unit" value={form.unit} onChange={set('unit')}>
            {['kg', 'g', 'L', 'mL', 'piece', 'pack', 'box', 'dozen'].map(u => <option key={u} value={u}>{u}</option>)}
          </FormSelect>
          <FormInput label="Selling Price (₹) *" id="product-price" type="number" value={form.price} onChange={set('price')} placeholder="0.00" />
          <FormInput label="Cost Price (₹)" id="product-cost" type="number" value={form.costPrice} onChange={set('costPrice')} placeholder="0.00" />
          <FormInput label="Initial Stock" id="product-qty" type="number" value={form.quantity} onChange={set('quantity')} placeholder="0" />
          <FormInput label="Low Stock Alert" id="product-threshold" type="number" value={form.lowStockThreshold} onChange={set('lowStockThreshold')} placeholder="10" />
          <FormSelect label="Category" id="product-cat" value={form.categoryId} onChange={set('categoryId')}>
            <option value="">No Category</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </FormSelect>
          <FormSelect label="Supplier" id="product-supplier" value={form.supplierId} onChange={set('supplierId')}>
            <option value="">No Supplier</option>
            {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </FormSelect>
          <div className="col-span-2">
            <FormInput label="Expiry Date" id="product-expiry" type="date" value={form.expiryDate} onChange={set('expiryDate')} />
          </div>
          <FormInput label="Lead Time (days)" id="product-lead-time" type="number" min="0" value={form.leadTimeDays} onChange={set('leadTimeDays')} placeholder="7" />
          <FormInput label="Reorder Quantity" id="product-reorder" type="number" min="0" value={form.reorderQuantity} onChange={set('reorderQuantity')} placeholder="0" />
        </div>
      </Modal>

      <ConfirmModal
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={async () => {
          try {
            await productService.deleteProduct(confirmTarget.id);
            toast.success('Product deleted');
            loadAll();
          } catch (err) {
            toast.error(err.response?.data?.error || 'Cannot delete product');
          } finally {
            setConfirmTarget(null);
          }
        }}
        message={confirmTarget ? `Delete "${confirmTarget.name}"?` : ''}
      />

      <LabelsModal open={labelsOpen} products={labelsFor} onClose={() => setLabelsOpen(false)} />
    </Layout>
  );
};
