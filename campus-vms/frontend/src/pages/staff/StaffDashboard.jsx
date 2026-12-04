import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CalendarPlus,
  Check,
  ExternalLink,
  RefreshCw,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import StatusBadge from '../../components/StatusBadge';

const FILTER_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'CHECKED_IN', label: 'Checked In' },
  { key: 'CHECKED_OUT', label: 'Checked Out' },
];

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatTimestamp(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFormatter.format(d);
}

export default function StaffDashboard() {
  const { user } = useAuth();

  const [requests, setRequests] = useState([]);
  const [counts, setCounts] = useState({
    ALL: 0,
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    CHECKED_IN: 0,
    CHECKED_OUT: 0,
    EXPIRED: 0,
  });
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [announcement, setAnnouncement] = useState('');

  const rejectDialogRef = useRef(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const fetchRequests = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setRefreshing(true);
      try {
        const params = activeFilter !== 'ALL' ? { status: activeFilter } : undefined;
        const { data } = await api.get('/visitors/my-requests', { params });
        setRequests(data.requests || []);
        if (data.counts) {
          setCounts(data.counts);
        }
        setError('');
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to load visitor requests.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeFilter]
  );

  useEffect(() => {
    fetchRequests({ silent: false });
  }, [fetchRequests]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchRequests({ silent: true });
      }
    };

    const intervalId = setInterval(refreshIfVisible, 15000);
    document.addEventListener('visibilitychange', refreshIfVisible);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [fetchRequests]);

  const handleStatusUpdate = async (visitorId, status, reason = '') => {
    setUpdatingId(visitorId);
    setError('');
    try {
      await api.patch(`/visitors/${visitorId}/status`, {
        status,
        rejectionReason: reason,
      });
      setAnnouncement(
        status === 'APPROVED'
          ? 'Visitor request approved.'
          : 'Visitor request rejected.'
      );
      await fetchRequests({ silent: true });
    } catch (err) {
      setError(
        err.response?.data?.message || 'Could not update visitor request status.'
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const openRejectDialog = (request) => {
    setRejectTarget(request);
    setRejectionReason('');
    rejectDialogRef.current?.showModal();
  };

  const closeRejectDialog = () => {
    rejectDialogRef.current?.close();
    setRejectTarget(null);
    setRejectionReason('');
  };

  const confirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const targetId = rejectTarget._id;
    const reason = rejectionReason.trim();
    closeRejectDialog();
    await handleStatusUpdate(targetId, 'REJECTED', reason);
  };

  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <div className="visually-hidden" aria-live="polite">
        {announcement}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-700">Staff Host Portal</p>
            <h1 id="main-content" tabIndex={-1} className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              Incoming Visitor Requests
            </h1>
            <p className="mt-1 text-sm text-slate-700">
              Signed in as <span className="font-semibold text-slate-900">{user?.name}</span>
              {user?.department ? ` (${user.department})` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => fetchRequests({ silent: false })}
            disabled={refreshing || loading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4${refreshing ? ' animate-spin' : ''}`} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>

        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter requests by status">
          {FILTER_TABS.map((tab) => {
            const selected = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveFilter(tab.key)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold ${
                  selected
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    selected ? 'bg-blue-800 text-white' : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {counts[tab.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3.5 text-sm font-medium text-red-900"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6">
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
              <p className="text-sm font-medium text-slate-700">Loading visitor requests…</p>
              <progress className="mt-3 h-2 w-48" aria-label="Loading visitor requests" />
            </div>
          ) : requests.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
              <p className="text-base font-semibold text-slate-900">
                No visitor requests match this filter.
              </p>
              <p className="mt-1 text-sm text-slate-600">
                New registrations directed to you will appear here automatically.
              </p>
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="requests-table-caption"
              className="table-wrapper rounded-xl border border-slate-200"
            >
              <table className="requests-table text-left text-sm">
                <caption id="requests-table-caption" className="visually-hidden">
                  Visitor requests assigned to {user?.name}
                </caption>
                <thead className="bg-slate-100 text-xs font-bold tracking-wide text-slate-700 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">Visitor</th>
                    <th scope="col" className="px-4 py-3">Purpose &amp; Type</th>
                    <th scope="col" className="px-4 py-3">ID Proof</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Submitted</th>
                    <th scope="col" className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {requests.map((req) => {
                    const isBusy = updatingId === req._id;
                    const isPending = req.status === 'PENDING';

                    return (
                      <tr key={req._id} className="align-top">
                        <th scope="row" className="px-4 py-4 font-normal text-slate-900">
                          <div className="flex items-center gap-3">
                            {req.photoUrl ? (
                              <img
                                src={req.photoUrl}
                                alt={`${req.name} portrait`}
                                className="h-11 w-11 shrink-0 rounded-lg border border-slate-300 object-cover"
                              />
                            ) : (
                              <div
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-500"
                                aria-hidden="true"
                              >
                                <User className="h-5 w-5" />
                              </div>
                            )}
                            <div>
                              <p className="font-bold text-slate-900">{req.name}</p>
                              <p className="text-xs text-slate-600">{req.phone}</p>
                              <p className="text-xs font-semibold text-blue-700">
                                <code>{req.passId}</code>
                              </p>
                            </div>
                          </div>
                        </th>

                        <td className="px-4 py-4 text-slate-800">
                          <p className="font-medium text-slate-900">{req.purpose}</p>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {req.visitorType || 'GUEST'} &bull; Est. {req.expectedDurationHours || 2}h
                          </p>
                        </td>

                        <td className="px-4 py-4 text-slate-700">
                          <p className="text-xs font-semibold">{req.idProofType}</p>
                          <p className="text-xs">
                            <code>{req.idProofNumber}</code>
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          <StatusBadge status={req.status} />
                          {req.status === 'REJECTED' && req.rejectionReason && (
                            <p className="mt-1 text-xs text-red-800">{req.rejectionReason}</p>
                          )}
                        </td>

                        <td className="px-4 py-4 text-xs text-slate-600">
                          {formatTimestamp(req.createdAt)}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            {isPending && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  aria-label={`Approve visit for ${req.name}`}
                                  onClick={() => handleStatusUpdate(req._id, 'APPROVED')}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                                >
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  aria-label={`Reject visit for ${req.name}`}
                                  onClick={() => openRejectDialog(req)}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900 hover:bg-red-100 disabled:opacity-60"
                                >
                                  <X className="h-4 w-4" aria-hidden="true" />
                                  <span>Reject</span>
                                </button>
                              </>
                            )}
                            <Link
                              to={`/pass/${encodeURIComponent(req.passId)}`}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 no-underline hover:bg-slate-100"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>View Pass</span>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-8 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <CalendarPlus className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
          <div>
            <p className="font-semibold text-slate-900">Guest Pre-Registration (Phase 3)</p>
            <p className="mt-0.5">
              Staff pre-approved invite pass links for expected visitors will be added here in Phase 3.
            </p>
          </div>
        </div>
      </section>

      <dialog
        ref={rejectDialogRef}
        className="vms-dialog bg-white"
        aria-labelledby="reject-dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          closeRejectDialog();
        }}
      >
        <form onSubmit={confirmReject} className="p-6">
          <h2 id="reject-dialog-title" className="text-lg font-bold text-slate-900">
            Reject Visitor Request
          </h2>
          <p className="mt-1 text-sm text-slate-700">
            {rejectTarget
              ? `Provide an optional note for ${rejectTarget.name} (${rejectTarget.passId}).`
              : ''}
          </p>

          <div className="mt-4">
            <label htmlFor="rejection-reason" className="mb-1 block text-sm font-semibold text-slate-900">
              Reason (optional)
            </label>
            <textarea
              id="rejection-reason"
              name="rejectionReason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              maxLength={200}
              placeholder="e.g. Unavailable during this slot; please reschedule."
              className="vms-input"
            />
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              onClick={closeRejectDialog}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
            >
              Confirm Rejection
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
