import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Trash2, UserPlus } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const INITIAL_USER_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'STAFF',
  department: '',
  phone: '',
};

export default function ManageUsers() {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(INITIAL_USER_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/users');
      setUsers(data.users || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load user directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');

    if (!form.name.trim() || !form.email.trim() || form.password.length < 6) {
      setError('Enter a name, valid email, and password of at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/admin/users', {
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        department: form.department.trim(),
        phone: form.phone.trim(),
      });
      setFeedback(data.message);
      setForm(INITIAL_USER_FORM);
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create user account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async (targetUser) => {
    setError('');
    setFeedback('');
    setDeletingId(targetUser._id);
    try {
      const { data } = await api.delete(`/admin/users/${targetUser._id}`);
      setFeedback(data.message);
      await fetchUsers();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not remove user account.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-slate-50 p-5" aria-labelledby="add-user-heading">
        <h2 id="add-user-heading" className="flex items-center gap-2 text-base font-bold text-slate-900">
          <UserPlus className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <span>Add Staff, Security, or Admin Account</span>
        </h2>

        <form onSubmit={handleCreateUser} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" noValidate>
          <div>
            <label htmlFor="user-name" className="mb-1 block text-xs font-semibold text-slate-900">
              Full name <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <input
              id="user-name"
              name="name"
              type="text"
              value={form.name}
              autoComplete="name"
              required
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div>
            <label htmlFor="user-email" className="mb-1 block text-xs font-semibold text-slate-900">
              Campus email <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <input
              id="user-email"
              name="email"
              type="email"
              value={form.email}
              autoComplete="email"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              required
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div>
            <label htmlFor="user-password" className="mb-1 block text-xs font-semibold text-slate-900">
              Initial password (min 6 chars) <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <input
              id="user-password"
              name="password"
              type="password"
              value={form.password}
              autoComplete="new-password"
              minLength={6}
              required
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div>
            <label htmlFor="user-role" className="mb-1 block text-xs font-semibold text-slate-900">
              Role <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <select
              id="user-role"
              name="role"
              value={form.role}
              onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
              className="vms-input"
            >
              <option value="STAFF">STAFF (Faculty / Host)</option>
              <option value="SECURITY">SECURITY (Gatekeeper)</option>
              <option value="ADMIN">ADMIN (Principal / Admin)</option>
            </select>
          </div>

          <div>
            <label htmlFor="user-dept" className="mb-1 block text-xs font-semibold text-slate-900">
              Department / Gate post
            </label>
            <input
              id="user-dept"
              name="department"
              type="text"
              value={form.department}
              placeholder="e.g. Computer Science or Gate 2"
              onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div>
            <label htmlFor="user-phone" className="mb-1 block text-xs font-semibold text-slate-900">
              Phone number
            </label>
            <input
              id="user-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              autoComplete="tel"
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Creating Account…' : 'Create User Account'}</span>
            </button>
          </div>
        </form>
      </section>

      {feedback && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-300 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-950"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3.5 text-sm font-medium text-red-900"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
          <p className="text-sm font-medium text-slate-700">Loading campus accounts…</p>
          <progress className="mt-3 h-2 w-48" aria-label="Loading users" />
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="users-table-caption"
          className="table-wrapper rounded-xl border border-slate-200"
        >
          <table className="requests-table users-table text-left text-sm">
            <caption id="users-table-caption" className="visually-hidden">
              Campus staff, security, and administrator accounts
            </caption>
            <thead className="bg-slate-100 text-xs font-bold tracking-wide text-slate-700 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3">Name</th>
                <th scope="col" className="px-4 py-3">Email</th>
                <th scope="col" className="px-4 py-3">Role</th>
                <th scope="col" className="px-4 py-3">Department</th>
                <th scope="col" className="px-4 py-3">Phone</th>
                <th scope="col" className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {users.map((u) => {
                const isSelf = currentUser?.id === u._id;
                const isBusy = deletingId === u._id;

                return (
                  <tr key={u._id} className="align-middle">
                    <th scope="row" className="px-4 py-3.5 font-bold text-slate-900">
                      {u.name}
                    </th>
                    <td className="px-4 py-3.5 text-slate-700">{u.email}</td>
                    <td className="px-4 py-3.5">
                      <span className="inline-block rounded-md bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{u.department || '—'}</td>
                    <td className="px-4 py-3.5 text-slate-700">{u.phone || '—'}</td>
                    <td className="px-4 py-3.5">
                      {isSelf ? (
                        <span className="text-xs font-semibold text-slate-500">Current session</span>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Remove user ${u.name}`}
                          onClick={() => handleDeleteUser(u)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-900 hover:bg-red-100 disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isBusy ? 'Removing…' : 'Remove'}</span>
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
  );
}
