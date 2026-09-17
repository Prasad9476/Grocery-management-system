import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Modal, ConfirmModal } from '../components/Modal';
import { Button, FormInput, FormTextarea, Badge } from '../components/FormElements';
import { supplierService } from '../services';
import { findSimilarNames } from '../utils/helpers';

const EMPTY_FORM = { name: '', contactPerson: '', phone: '', email: '', address: '' };

export const SuppliersPage = () => {
  const [suppliers, setSuppliers] = useState([]);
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
      const res = await supplierService.getSuppliers({ limit: 200 });
      setSuppliers(res.data.data);
    } catch {
      toast.error('Failed to load suppliers');
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => { setEditTarget(null); setForm(EMPTY_FORM); setModalOpen(true); };
  const openEdit = (s) => {
    setEditTarget(s);
    setForm({ name: s.name, contactPerson: s.contact_person || '', phone: s.phone || '', email: s.email || '', address: s.address || '' });
    setModalOpen(true);
  };
  const closeModal = () => { setModalOpen(false); setEditTarget(null); setForm(EMPTY_FORM); };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Supplier name is required'); return; }
    setSaving(true);
    try {
      if (editTarget) {
        await supplierService.updateSupplier(editTarget.id, form);
        toast.success('Supplier updated');
      } else {
        await supplierService.createSupplier(form);
        toast.success('Supplier created');
      }
      closeModal();
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save supplier');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s) => {
    setConfirmTarget(s);
  };

  const filtered = suppliers.filter(s =>
    [s.name, s.contact_person, s.email, s.phone].join(' ').toLowerCase().includes(search.toLowerCase())
  );

  const similarNames = editTarget ? [] : findSimilarNames(form.name, suppliers.map(s => s.name));

  const columns = [
    { key: 'name', label: 'Supplier', render: (v) => <span className="font-semibold text-slate-100">{v}</span> },
    { key: 'contact_person', label: 'Contact', render: (v) => <span className="text-slate-300">{v || '—'}</span> },
    { key: 'phone', label: 'Phone', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
    { key: 'email', label: 'Email', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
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
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Management</p>
            <h1 className="text-3xl font-semibold text-white">Suppliers</h1>
            <p className="text-slate-400 text-sm mt-1">{suppliers.length} registered suppliers</p>
          </div>
          <Button id="create-supplier-btn" onClick={openCreate}>+ New Supplier</Button>
        </div>

        <FormInput id="supplier-search" placeholder="Search suppliers..." value={search} onChange={e => setSearch(e.target.value)} />

        <DataTable columns={columns} data={filtered} loading={loading} emptyHint="Add a supplier to start tracking inventory sources." />
      </div>

      <Modal
        title={editTarget ? 'Edit Supplier' : 'New Supplier'}
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmit}
        submitLabel={saving ? 'Saving...' : (editTarget ? 'Update' : 'Create')}
      >
        {similarNames.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300" role="status">
            <span className="font-semibold">Similar supplier already exists:</span>{' '}
            {similarNames.join(', ')}
          </div>
        )}
        <FormInput label="Supplier Name *" id="supplier-name" value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Company name" />
        <FormInput label="Contact Person" id="supplier-contact" value={form.contactPerson}
          onChange={e => setForm(f => ({ ...f, contactPerson: e.target.value }))} placeholder="Full name" />
        <div className="grid grid-cols-2 gap-3">
          <FormInput label="Phone" id="supplier-phone" value={form.phone}
            onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="+91 ..." />
          <FormInput label="Email" type="email" id="supplier-email" value={form.email}
            onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="email@example.com" />
        </div>
        <FormTextarea label="Address" id="supplier-address" value={form.address}
          onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Street, City, State" />
      </Modal>

      <ConfirmModal
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={async () => {
          try {
            await supplierService.deleteSupplier(confirmTarget.id);
            load();
            toast.success('Supplier deleted');
          } catch (err) {
            toast.error(err.response?.data?.error || 'Cannot delete supplier');
          } finally {
            setConfirmTarget(null);
          }
        }}
        message={confirmTarget ? `Delete supplier "${confirmTarget.name}"?` : ''}
      />
    </Layout>
  );
};
