import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Modal, ConfirmModal } from '../components/Modal';
import { Button, FormInput, FormTextarea, Badge } from '../components/FormElements';
import { storeService } from '../services';

const EMPTY_FORM = { name: '', address: '', phone: '', email: '' };

export const StoresPage = () => {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null);

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      const res = await storeService.getStores({ limit: 200 });
      setStores(res.data.data);
    } catch {
      toast.error('Failed to load stores');
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => { setEditTarget(null); setForm(EMPTY_FORM); setModalOpen(true); };
  const openEdit = (s) => {
    setEditTarget(s);
    setForm({ name: s.name, address: s.address || '', phone: s.phone || '', email: s.email || '' });
    setModalOpen(true);
  };
  const closeModal = () => { setModalOpen(false); setEditTarget(null); setForm(EMPTY_FORM); };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Store name is required'); return; }
    setSaving(true);
    try {
      if (editTarget) {
        await storeService.updateStore(editTarget.id, form);
        toast.success('Store updated');
      } else {
        await storeService.createStore(form);
        toast.success('Store created');
      }
      closeModal();
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save store');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (s) => { setConfirmTarget(s); };

  const filtered = stores.filter(s =>
    [s.name, s.address, s.email, s.phone].join(' ').toLowerCase().includes(search.toLowerCase())
  );

  const columns = [
    { key: 'name', label: 'Store', render: (v, row) => (
      <div className="flex items-center gap-2">
        <span className="font-semibold text-slate-100">{v}</span>
        {row.is_default ? <Badge variant="success">Default</Badge> : null}
      </div>
    ) },
    { key: 'address', label: 'Address', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
    { key: 'phone', label: 'Phone', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
    { key: 'email', label: 'Email', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
    {
      key: 'is_active', label: 'Status', render: (v) => (
        <Badge variant={v ? 'success' : 'default'}>{v ? 'Active' : 'Inactive'}</Badge>
      )
    },
    {
      key: 'actions', label: '',
      render: (_, row) => (
        <div className="flex gap-2 justify-end">
          <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); openEdit(row); }}>Edit</Button>
          <Button size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); handleDelete(row); }}>Delete</Button>
        </div>
      )
    }
  ];

  return (
    <Layout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Multi-location</p>
            <h1 className="text-3xl font-semibold text-white">Stores</h1>
            <p className="text-slate-400 text-sm mt-1">{stores.length} locations</p>
          </div>
          <Button id="create-store-btn" onClick={openCreate}>+ New Store</Button>
        </div>

        <FormInput id="store-search" placeholder="Search stores..." value={search} onChange={e => setSearch(e.target.value)} />

        <DataTable columns={columns} data={filtered} loading={loading} emptyHint="Add a store to manage multiple locations." />

        <div className="rounded-2xl border border-white/10 bg-slate-900/40 p-4 text-sm text-slate-400">
          Each user, product, sale, purchase, stock adjustment, refund, and reconciliation is scoped to a store. Users see only their store's data.
        </div>
      </div>

      <Modal
        title={editTarget ? 'Edit Store' : 'New Store'}
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmit}
        submitLabel={saving ? 'Saving...' : (editTarget ? 'Update' : 'Create')}
      >
        <FormInput label="Store Name *" id="store-name" value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Downtown Market" />
        <FormTextarea label="Address" id="store-address" value={form.address}
          onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Street, City, State" />
        <div className="grid grid-cols-2 gap-3">
          <FormInput label="Phone" id="store-phone" value={form.phone}
            onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="+91 ..." />
          <FormInput label="Email" type="email" id="store-email" value={form.email}
            onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="store@example.com" />
        </div>
      </Modal>

      <ConfirmModal
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={async () => {
          try {
            await storeService.deleteStore(confirmTarget.id);
            load();
            toast.success('Store deleted');
          } catch (err) {
            toast.error(err.response?.data?.error || 'Cannot delete store');
          } finally {
            setConfirmTarget(null);
          }
        }}
        message={confirmTarget ? `Delete store "${confirmTarget.name}"? This will reassign its data to the default store.` : ''}
      />
    </Layout>
  );
};