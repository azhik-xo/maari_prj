import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Ban, CheckCircle2, Trash2 } from 'lucide-react';
import api from '../../services/api';

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const INITIAL_BLACKLIST_FORM = {
  phone: '',
  idProofNumber: '',
  reason: '',
};

export default function ManageBlacklist() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(INITIAL_BLACKLIST_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const fetchBlacklist = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/blacklist');
      setEntries(data.entries || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load blacklist entries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBlacklist();
  }, [fetchBlacklist]);

  const handleAdd = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');

    if (!form.phone.trim() && !form.idProofNumber.trim()) {
      setError('Provide at least a phone number or ID proof number.');
      return;
    }
    if (!form.reason.trim()) {
      setError('Provide a reason for restricting this visitor.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/admin/blacklist', {
        phone: form.phone.trim(),
        idProofNumber: form.idProofNumber.trim(),
        reason: form.reason.trim(),
      });
      setFeedback(data.message);
      setForm(INITIAL_BLACKLIST_FORM);
      await fetchBlacklist();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add blacklist entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (entry) => {
    setError('');
    setFeedback('');
    setRemovingId(entry._id);
    try {
      const { data } = await api.delete(`/admin/blacklist/${entry._id}`);
      setFeedback(data.message);
      await fetchBlacklist();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not remove blacklist entry.');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-slate-50 p-5" aria-labelledby="add-blacklist-heading">
        <h2 id="add-blacklist-heading" className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Ban className="h-5 w-5 text-red-700" aria-hidden="true" />
          <span>Add Visitor to Campus Blacklist</span>
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Blocked phone numbers and ID numbers are automatically denied during self-registration, walk-in entry, and gate scanning.
        </p>

        <form onSubmit={handleAdd} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" noValidate>
          <div>
            <label htmlFor="bl-phone" className="mb-1 block text-xs font-semibold text-slate-900">
              Phone number
            </label>
            <input
              id="bl-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              placeholder="e.g. 9876543210"
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div>
            <label htmlFor="bl-id-number" className="mb-1 block text-xs font-semibold text-slate-900">
              ID proof number
            </label>
            <input
              id="bl-id-number"
              name="idProofNumber"
              type="text"
              value={form.idProofNumber}
              spellCheck={false}
              autoCapitalize="characters"
              placeholder="e.g. DL012020..."
              onChange={(e) => setForm((p) => ({ ...p, idProofNumber: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div>
            <label htmlFor="bl-reason" className="mb-1 block text-xs font-semibold text-slate-900">
              Restriction reason <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <input
              id="bl-reason"
              name="reason"
              type="text"
              value={form.reason}
              required
              placeholder="Reason for restriction"
              onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-red-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              <Ban className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Blocking…' : 'Block Phone / ID'}</span>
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
          <p className="text-sm font-medium text-slate-700">Loading blacklist entries…</p>
          <progress className="mt-3 h-2 w-48" aria-label="Loading blacklist" />
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
          <p className="text-base font-semibold text-slate-900">Blacklist is empty.</p>
          <p className="mt-1 text-sm text-slate-600">No restricted phone numbers or ID numbers are currently registered.</p>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="blacklist-table-caption"
          className="table-wrapper rounded-xl border border-slate-200"
        >
          <table className="requests-table blacklist-table text-left text-sm">
            <caption id="blacklist-table-caption" className="visually-hidden">
              Restricted phone numbers and ID proof numbers
            </caption>
            <thead className="bg-slate-100 text-xs font-bold tracking-wide text-slate-700 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3">Phone</th>
                <th scope="col" className="px-4 py-3">ID Proof Number</th>
                <th scope="col" className="px-4 py-3">Reason</th>
                <th scope="col" className="px-4 py-3">Added By</th>
                <th scope="col" className="px-4 py-3">Added On</th>
                <th scope="col" className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {entries.map((entry) => {
                const isBusy = removingId === entry._id;
                const labelTarget = entry.phone || entry.idProofNumber || 'entry';
                return (
                  <tr key={entry._id} className="align-middle">
                    <th scope="row" className="px-4 py-3.5 font-bold text-slate-900">
                      {entry.phone || '—'}
                    </th>
                    <td className="px-4 py-3.5 text-slate-800">
                      {entry.idProofNumber ? <code>{entry.idProofNumber}</code> : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{entry.reason}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {entry.addedBy?.name || 'Admin'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {entry.createdAt ? dateTimeFormatter.format(new Date(entry.createdAt)) : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Unblock ${labelTarget}`}
                        onClick={() => handleRemove(entry)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isBusy ? 'Removing…' : 'Unblock'}</span>
                      </button>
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
