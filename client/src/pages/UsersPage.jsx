import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Modal, ConfirmModal } from '../components/Modal';
import { Button, FormInput, FormSelect, Badge } from '../components/FormElements';
import { formatCurrency, useAuth } from '../utils/helpers';
import api from '../services/api';
import { storeService } from '../services';

const EMPTY_USER = { username: '', email: '', password: '', role: 'staff', store_id: '' };

export const UsersPage = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [stores, setStores] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_USER);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [assignmentModal, setAssignmentModal] = useState(null);
  const [assignForm, setAssignForm] = useState({ role: '', store_id: '' });

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const [usersRes, storesRes, rolesRes] = await Promise.allSettled([
        api.get('/users'),
        storeService.getActiveStores(),
        api.get('/roles')
      ]);
      if (usersRes.status === 'fulfilled') setUsers(usersRes.value.data.data);
      if (storesRes.status === 'fulfilled') setStores(storesRes.value.data.data || []);
      if (rolesRes.status === 'fulfilled') setRoles(rolesRes.value.data.data || []);
    } catch { toast.error('Failed to load users'); }
    finally { setLoading(false); }
  };

  const openCreate = () => {
    setTarget(null);
    setForm(EMPTY_USER);
    setModalOpen(true);
  };

  const openEdit = (user) => {
    setTarget(user);
    setForm({
      username: user.username,
      email: user.email,
      password: '',
      role: user.role,
      store_id: user.store_id ? String(user.store_id) : ''
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.username.trim() || !form.email.trim()) { toast.error('Name and email are required'); return; }
    if (!target && !form.password) { toast.error('Password is required'); return; }
    setSaving(true);
    try {
      const payload = {
        username: form.username, email: form.email, role: form.role,
        storeId: form.store_id || null
      };
      if (!target) payload.password = form.password;
      if (target) await api.put(`/users/${target.id}`, payload);
      else await api.post('/users', payload);
      toast.success(`User ${target ? 'updated' : 'created'}`);
      setModalOpen(false); setTarget(null); setForm(EMPTY_USER); load();
    } catch (err) { toast.error(err.response?.data?.error || 'Operation failed'); }
    finally { setSaving(false); }
  };

  const openAssignmentModal = (user) => {
    setAssignmentModal(user);
    setAssignForm({ role: user.role, store_id: user.store_id ? String(user.store_id) : '' });
  };

  const handleAssignmentUpdate = async () => {
    setSaving(true);
    try {
      const promises = [];
      if (assignForm.role !== assignmentModal.role)
        promises.push(api.put(`/users/${assignmentModal.id}/role`, { role: assignForm.role }));
      if (assignForm.store_id !== (assignmentModal.store_id ? String(assignmentModal.store_id) : ''))
        promises.push(api.put(`/users/${assignmentModal.id}/store`, { storeId: assignForm.store_id || null }));
      await Promise.all(promises);
      toast.success('User assignment updated');
      setAssignmentModal(null); load();
    } catch (err) { toast.error(err.response?.data?.error || 'Update failed'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/users/${confirmTarget.id}`);
      toast.success('User deleted');
      setConfirmTarget(null); load();
    } catch (err) { toast.error(err.response?.data?.error || 'Failed to delete user'); }
  };

  const roleBadgeColor = (role) => role === 'admin' ? 'info' : 'success';

  const columns = [
    {
      key: 'username', label: 'Name', render: (val, row) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-500 to-cyan-400 flex items-center justify-center text-xs font-semibold text-white flex-shrink-0">
            {val?.charAt(0)?.toUpperCase() || '?'}
          </div>
          <div>
            <p className="text-sm font-medium text-white">{val}</p>
            <p className="text-xs text-slate-400">{row.email}</p>
          </div>
        </div>
      )
    },
    { key: 'store_name', label: 'Assigned Store', render: (v) => v ? <span className="text-sky-300 text-sm">🏪 {v}</span> : <span className="text-slate-500 text-sm italic">Unscoped</span> },
    {
      key: 'role', label: 'Role', render: (val) => (
        <Badge variant={roleBadgeColor(val)}>{val}</Badge>
      )
    },
    { key: 'created_at', label: 'Created', render: (v) => new Date(v).toLocaleDateString() },
    {
      key: 'actions', label: '',
      render: (_, row) => (
        <div className="flex gap-1 justify-end">
          <Button size="sm" variant="ghost" onClick={() => openAssignmentModal(row)} title="Quick role/store assignment">⚙️</Button>
          <Button size="sm" variant="outline" onClick={() => openEdit(row)}>Edit</Button>
          {row.id !== currentUser?.id && (
            <Button size="sm" variant="danger" onClick={() => setConfirmTarget(row)}>Delete</Button>
          )}
        </div>
      )
    }
  ];

  return (
    <Layout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">RBAC</p>
            <h1 className="text-3xl font-semibold text-white">User Management</h1>
            <p className="text-slate-400 text-sm mt-1">{users.length} user{users.length !== 1 ? 's' : ''}</p>
          </div>
          <Button id="create-user-btn" onClick={openCreate}>+ New User</Button>
        </div>

        <DataTable columns={columns} data={users} loading={loading} emptyHint="No users found." />

        {/* Create / Edit user modal */}
        <Modal title={target ? 'Edit User' : 'Create User'} open={modalOpen}
          onClose={() => { setModalOpen(false); setTarget(null); }}
          onSubmit={handleSubmit} submitLabel={saving ? 'Saving...' : (target ? 'Update' : 'Create')}>
          <FormInput label="Name *" id="user-name" value={form.username}
            onChange={e => setForm(f => ({ ...f, username: e.target.value }))} placeholder="Full name" />
          <FormInput label="Email *" id="user-email" type="email" value={form.email}
            onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="user@example.com" />
          {!target && <FormInput label="Password *" id="user-pass" type="password" value={form.password}
            onChange={e => setForm(f => ({ ...f, password: e.target.value }))} placeholder="Minimum 6 characters" />}
          <FormSelect label="Role" id="user-role" value={form.role}
            onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
            <option value="admin">Admin</option>
            <option value="staff">Staff</option>
            {roles.filter(r => !r.is_system).map(r => (
              <option key={r.id} value={r.name}>{r.name}</option>
            ))}
          </FormSelect>
          <FormSelect label="Assigned Store" id="user-store" value={form.store_id}
            onChange={e => setForm(f => ({ ...f, store_id: e.target.value }))}>
            <option value="">No store (unscoped)</option>
            {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </FormSelect>
        </Modal>

        {/* Quick role/store assignment modal */}
        <Modal title={`Assignments: ${assignmentModal?.username || ''}`} open={!!assignmentModal}
          onClose={() => setAssignmentModal(null)}
          onSubmit={handleAssignmentUpdate} submitLabel={saving ? 'Saving...' : 'Update'}>
          <FormSelect label="Role" id="assign-role" value={assignForm.role}
            onChange={e => setAssignForm(f => ({ ...f, role: e.target.value }))}>
            <option value="admin">Admin</option>
            <option value="staff">Staff</option>
            {roles.filter(r => !r.is_system).map(r => (
              <option key={r.id} value={r.name}>{r.name}</option>
            ))}
          </FormSelect>
          <FormSelect label="Assigned Store" id="assign-store" value={assignForm.store_id}
            onChange={e => setAssignForm(f => ({ ...f, store_id: e.target.value }))}>
            <option value="">No store (unscoped)</option>
            {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </FormSelect>
        </Modal>

        <ConfirmModal open={!!confirmTarget} onClose={() => setConfirmTarget(null)} onConfirm={handleDelete}
          message={`Delete user "${confirmTarget?.username}"?`} />
      </div>
    </Layout>
  );
};
