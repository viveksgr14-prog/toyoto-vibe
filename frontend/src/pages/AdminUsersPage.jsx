import React, { useEffect, useState } from 'react';
import { UserPlus, Shield, CheckCircle2, Ban } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'PROCUREMENT_MANAGER',
    department: 'Procurement',
  });

  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    message: '',
    variant: 'primary',
    onConfirm: null,
  });
  const [actionLoading, setActionLoading] = useState(false);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await api.get('/users');
      setUsers(res.data.users || []);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load users.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleCreateUser(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || form.password.length < 8) {
      showToast('Provide name, valid email, and password (min 8 chars).', 'error');
      return;
    }

    setCreating(true);
    try {
      await api.post('/users', form);
      showToast('User account created successfully.', 'success');
      setForm({
        name: '',
        email: '',
        password: '',
        role: 'PROCUREMENT_MANAGER',
        department: 'Procurement',
      });
      await loadUsers();
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to create user.', 'error');
    } finally {
      setCreating(false);
    }
  }

  function requestRoleChange(targetUser, newRole) {
    setConfirmState({
      open: true,
      title: 'Confirm Role Change',
      message: `Change ${targetUser.name} (${targetUser.email}) from ${targetUser.role} to ${newRole}?`,
      variant: 'warning',
      onConfirm: async () => {
        setActionLoading(true);
        try {
          await api.patch(`/users/${targetUser._id}/role`, { role: newRole });
          showToast(`Updated role for ${targetUser.name} to ${newRole}.`, 'success');
          await loadUsers();
        } catch (err) {
          showToast(err.response?.data?.message || 'Failed to update role.', 'error');
        } finally {
          setActionLoading(false);
          setConfirmState((prev) => ({ ...prev, open: false }));
        }
      },
    });
  }

  function requestStatusToggle(targetUser) {
    const nextActive = !targetUser.isActive;
    setConfirmState({
      open: true,
      title: nextActive ? 'Activate User Account' : 'Deactivate User Account',
      message: `${nextActive ? 'Restore access' : 'Revoke access'} for ${targetUser.name} (${targetUser.email})?`,
      variant: nextActive ? 'primary' : 'danger',
      onConfirm: async () => {
        setActionLoading(true);
        try {
          await api.patch(`/users/${targetUser._id}/status`, { isActive: nextActive });
          showToast(
            `${targetUser.email} ${nextActive ? 'activated' : 'deactivated'}.`,
            'success'
          );
          await loadUsers();
        } catch (err) {
          showToast(err.response?.data?.message || 'Failed to update status.', 'error');
        } finally {
          setActionLoading(false);
          setConfirmState((prev) => ({ ...prev, open: false }));
        }
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">User & Role Control</h2>
        <p className="text-sm text-slate-500">
          Administrator-only governance for user accounts and role-based permissions
        </p>
      </div>

      {/* Create User Card */}
      <form
        onSubmit={handleCreateUser}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <UserPlus className="h-4 w-4 text-blue-600" />
          Provision New Account
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Full Name"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="Email Address"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="Password (min 8 chars)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <select
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="PROCUREMENT_MANAGER">Procurement Manager</option>
            <option value="ADMIN">Administrator</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {creating ? 'Creating...' : 'Create User'}
          </button>
        </div>
      </form>

      {/* Users Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading users...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <th className="py-3 px-4 font-semibold">User</th>
                  <th className="py-3 px-4 font-semibold">Department</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Last Login</th>
                  <th className="py-3 px-4 font-semibold text-right">Governance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u._id === currentUser?._id;
                  const nextRole = u.role === 'ADMIN' ? 'PROCUREMENT_MANAGER' : 'ADMIN';
                  return (
                    <tr key={u._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {u.name} {isSelf && <span className="text-xs text-blue-600">(You)</span>}
                        </div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{u.department}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            u.role === 'ADMIN'
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}
                        >
                          <Shield className="h-3 w-3" />
                          {u.role === 'ADMIN' ? 'Administrator' : 'Procurement Manager'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {u.isActive ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600">
                            <Ban className="h-3.5 w-3.5" /> Inactive
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => requestRoleChange(u, nextRole)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Set {nextRole === 'ADMIN' ? 'Admin' : 'Manager'}
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => requestStatusToggle(u)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                              u.isActive
                                ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        variant={confirmState.variant}
        loading={actionLoading}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
