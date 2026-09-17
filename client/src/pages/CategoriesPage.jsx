import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Modal, ConfirmModal } from '../components/Modal';
import { Button, FormInput, FormTextarea, Badge } from '../components/FormElements';
import { categoryService } from '../services';
import { findSimilarNames } from '../utils/helpers';

const EMPTY_FORM = { name: '', description: '' };

export const CategoriesPage = () => {
  const [categories, setCategories] = useState([]);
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
      const res = await categoryService.getCategories(200, 0, true);
      setCategories(res.data.data);
    } catch {
      toast.error('Failed to load categories');
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => { setEditTarget(null); setForm(EMPTY_FORM); setModalOpen(true); };
  const openEdit = (cat) => { setEditTarget(cat); setForm({ name: cat.name, description: cat.description || '' }); setModalOpen(true); };
  const closeModal = () => { setModalOpen(false); setEditTarget(null); setForm(EMPTY_FORM); };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Category name is required'); return; }
    setSaving(true);
    try {
      if (editTarget) {
        await categoryService.updateCategory(editTarget.id, form.name, form.description);
        toast.success('Category updated');
      } else {
        await categoryService.createCategory(form.name, form.description);
        toast.success('Category created');
      }
      closeModal();
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat) => {
    setConfirmTarget(cat); return;
  };

  const filtered = categories.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  const similarNames = editTarget ? [] : findSimilarNames(form.name, categories.map(c => c.name));

  const columns = [
    { key: 'name', label: 'Name', render: (v) => <span className="font-semibold text-slate-100">{v}</span> },
    { key: 'description', label: 'Description', render: (v) => <span className="text-slate-400">{v || '—'}</span> },
    { key: 'product_count', label: 'Products', render: (v) => <Badge variant="info">{v ?? 0} items</Badge> },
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
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Management</p>
            <h1 className="text-3xl font-semibold text-white">Categories</h1>
            <p className="text-slate-400 text-sm mt-1">{categories.length} total categories</p>
          </div>
          <Button id="create-category-btn" onClick={openCreate} variant="primary">+ New Category</Button>
        </div>

        {/* Search */}
        <FormInput
          id="category-search"
          placeholder="Search categories..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full max-w-sm"
        />

        <DataTable columns={columns} data={filtered} loading={loading} emptyHint="Create your first category to organise products." />
      </div>

      <Modal
        title={editTarget ? 'Edit Category' : 'New Category'}
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmit}
        submitLabel={saving ? 'Saving...' : (editTarget ? 'Update' : 'Create')}
      >
        {similarNames.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300" role="status">
            <span className="font-semibold">Similar category already exists:</span>{' '}
            {similarNames.join(', ')}
          </div>
        )}
        <FormInput
          label="Category Name *"
          id="category-name"
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          placeholder="e.g. Dairy, Beverages"
        />
        <FormTextarea
          label="Description"
          id="category-desc"
          value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          placeholder="Optional description"
        />
      </Modal>

      <ConfirmModal
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={async () => {
          try {
            await categoryService.deleteCategory(confirmTarget.id);
            toast.success('Category deleted');
            load();
          } catch (err) {
            toast.error(err.response?.data?.error || 'Cannot delete category');
          } finally {
            setConfirmTarget(null);
          }
        }}
        message={confirmTarget ? `Delete category "${confirmTarget.name}"?` : ''}
      />
    </Layout>
  );
};
