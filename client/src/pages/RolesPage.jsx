import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Modal, ConfirmModal } from '../components/Modal';
import { Button, FormInput, FormTextarea, Badge } from '../components/FormElements';
import { useAuth } from '../utils/helpers';
import api from '../services/api';

const EMPTY_ROLE_FORM = { name: '', description: '', permissions: [] };

export const RolesPage = () => {
  const { user: currentUser } = useAuth();
  const [roles, setRoles] = useState([]);
  const [allPermissions, setAllPermissions] = useState({});
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_ROLE_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        api.get('/roles'),
        api.get('/roles/permissions')
      ]);
      setRoles(rolesRes.data.data);
      setAllPermissions(permsRes.data.data || {});
    } catch {
      toast.error('Failed to load roles');
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditTarget(null);
    setForm(EMPTY_ROLE_FORM);
    setModalOpen(true);
  };

  const openEdit = async (role) => {
    try {
      const res = await api.get(`/roles/${role.id}`);
      const full = res.data.data;
      setEditTarget(role);
      setForm({
        name: role.name,
        description: role.description || '',
        permissions: (full.permissions || []).map(p => p.name || p.id)
      });
      setModalOpen(true);
    } catch {
      toast.error('Failed to load role details');
    }
  };

  const closeModal = () => { setModalOpen(false); setEditTarget(null); setForm(EMPTY_ROLE_FORM); };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Role name is required'); return; }
    setSaving(true);
    try {
      const payload = { name: form.name, description: form.description, permissions: form.permissions };
      if (editTarget) {
        await api.put(`/roles/${editTarget.id}`, payload);
        toast.success('Role updated');
      } else {
        await api.post('/roles', payload);
        toast.success('Role created');
      }
      closeModal();
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save role');
    } finally {
      setSaving(false);
    }
  };

  const togglePerm = (permName) => {
    setForm(f => ({
      ...f,
      permissions: f.permissions.includes(permName)
        ? f.permissions.filter(p => p !== permName)
        : [...f.permissions, permName]
    }));
  };

  const allPermNames = Object.values(allPermissions).flat().map(p => p.name);
  const selectAllPerms = () => setForm(f => ({ ...f, permissions: [...allPermNames] }));
  const clearAllPerms  = () => setForm(f => ({ ...f, permissions: [] }));

  const columns = [
    { key: 'name', label: 'Role', render: (v, row) => (
      <div className="flex items-center gap-2">
        <span className="font-semibold text-slate-100">{v}</span>
        {row.is_system ? <Badge variant="info">System</Badge> : null}
      </div>
    ) },
    { key: 'description', label: 'Description', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
    { key: 'user_count', label: 'Users', render: (v) => <span className="text-slate-300">{v}</span> },
    {
      key: 'actions', label: '',
      render: (_, row) => (
        <div className="flex gap-2 justify-end">
          <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); openEdit(row); }}>Edit</Button>
          {!row.is_system && (
            <Button size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); setConfirmTarget(row); }}>Delete</Button>
          )}
        </div>
      )
    }
  ];

  return (
    <Layout>
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">RBAC</p>
            <h1 className="text-3xl font-semibold text-white">Roles &amp; Permissions</h1>
            <p className="text-slate-400 text-sm mt-1">{roles.length} roles defined</p>
          </div>
          <Button id="create-role-btn" onClick={openCreate}>+ New Role</Button>
        </div>

        <DataTable columns={columns} data={roles} loading={loading} emptyHint="No roles defined yet." />
      </div>

      {/* Role create / edit modal */}
      <Modal
        title={editTarget ? `Edit Role: ${editTarget.name}` : 'New Role'}
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmit}
        submitLabel={saving ? 'Saving...' : (editTarget ? 'Update' : 'Create')}
        size="lg"
      >
        <FormInput label="Role Name *" id="role-name" value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          placeholder="e.g. floor_manager"
          disabled={editTarget?.is_system}
        />
        <FormTextarea label="Description" id="role-desc" value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          placeholder="What this role can do..."
        />

        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-slate-200">Permissions</p>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={selectAllPerms}>Select all</Button>
              <Button size="sm" variant="ghost" onClick={clearAllPerms}>Clear</Button>
            </div>
          </div>
          <div className="max-h-[320px] overflow-y-auto space-y-4 pr-1 scrollbar-thin">
            {Object.entries(allPermissions).map(([category, perms]) => (
              <div key={category}>
                <p className="text-xs uppercase tracking-wider text-sky-400/70 font-semibold mb-2">{category}</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {perms.map(perm => (
                    <label key={perm.name}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-sm cursor-pointer transition-colors ${
                        form.permissions.includes(perm.name)
                          ? 'bg-sky-500/15 text-sky-200 border border-sky-500/20'
                          : 'text-slate-400 hover:bg-slate-900 border border-transparent'
                      }`}>
                      <input type="checkbox" className="sr-only"
                        checked={form.permissions.includes(perm.name)}
                        onChange={() => togglePerm(perm.name)} />
                      <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center text-[10px] ${
                        form.permissions.includes(perm.name) ? 'bg-sky-500 border-sky-500' : 'border-slate-600'
                      }`}>
                        {form.permissions.includes(perm.name) ? '✓' : ''}
                      </span>
                      <span className="truncate" title={perm.description}>{perm.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={async () => {
          try {
            await api.delete(`/roles/${confirmTarget.id}`);
            toast.success('Role deleted');
            setConfirmTarget(null);
            load();
          } catch (err) {
            toast.error(err.response?.data?.error || 'Cannot delete role');
          }
        }}
        message={confirmTarget ? `Delete role "${confirmTarget.name}"? Users with this role will lose its permissions.` : ''}
      />
    </Layout>
  );
};
