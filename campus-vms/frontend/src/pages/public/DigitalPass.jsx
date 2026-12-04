import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, RefreshCw } from 'lucide-react';
import api from '../../services/api';
import VisitorPassCard from '../../components/VisitorPassCard';

const POLLABLE_STATUSES = new Set(['PENDING', 'APPROVED', 'CHECKED_IN']);

export default function DigitalPass() {
  const { id } = useParams();
  const location = useLocation();

  const [visitor, setVisitor] = useState(() => location.state?.visitor || null);
  const [qrDataUrl, setQrDataUrl] = useState(() => location.state?.qrDataUrl || '');
  const [loading, setLoading] = useState(() => !location.state?.visitor);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [statusAnnouncement, setStatusAnnouncement] = useState('');
  const previousStatusRef = useRef(location.state?.visitor?.status || null);
  const hasVisitorRef = useRef(Boolean(location.state?.visitor));

  const fetchPass = useCallback(
    async ({ silent = false } = {}) => {
      if (!id) return;
      if (!silent) {
        setRefreshing(true);
      }

      try {
        const { data } = await api.get(`/visitors/pass/${encodeURIComponent(id)}`);
        const nextVisitor = data.visitor;
        if (
          previousStatusRef.current &&
          nextVisitor.status !== previousStatusRef.current
        ) {
          setStatusAnnouncement(
            nextVisitor.status === 'APPROVED'
              ? 'Pass approved. Your QR pass is now ready.'
              : `Pass status updated to ${nextVisitor.status}.`
          );
        }
        previousStatusRef.current = nextVisitor.status;
        hasVisitorRef.current = true;
        setVisitor(nextVisitor);
        setQrDataUrl(data.qrDataUrl || nextVisitor.qrDataUrl || '');
        setError('');
      } catch (err) {
        if (!silent || !hasVisitorRef.current) {
          setError(
            err.response?.data?.message || 'Unable to load visitor pass details.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    fetchPass({ silent: Boolean(location.state?.visitor) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const currentStatus = visitor?.status;

  useEffect(() => {
    if (!currentStatus || !POLLABLE_STATUSES.has(currentStatus)) {
      return undefined;
    }

    const pollIfVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchPass({ silent: true });
      }
    };

    const intervalId = setInterval(pollIfVisible, 5000);
    document.addEventListener('visibilitychange', pollIfVisible);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', pollIfVisible);
    };
  }, [currentStatus, fetchPass]);

  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <div className="visually-hidden" aria-live="polite">
        {statusAnnouncement}
      </div>

      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="main-content" tabIndex={-1} className="text-2xl font-bold text-slate-900 sm:text-3xl">
            Digital Visitor Badge
          </h1>
          <p className="mt-1 text-sm text-slate-700">
            {visitor?.status === 'APPROVED' || visitor?.status === 'CHECKED_IN'
              ? 'Present this QR pass at the campus security gate upon arrival.'
              : 'Track your host approval status below. Your QR pass will unlock once approved.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchPass({ silent: false })}
          disabled={refreshing || loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4${refreshing ? ' animate-spin' : ''}`} aria-hidden="true" />
          <span>{refreshing ? 'Refreshing…' : 'Refresh Status'}</span>
        </button>
      </div>

      {location.state?.justRegistered && visitor?.status === 'PENDING' && (
        <div
          role="status"
          className="no-print mb-6 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">Registration submitted! Waiting for host approval.</p>
            <p className="mt-0.5 text-blue-900">
              Your QR pass will appear here automatically once your host approves this request.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-base font-medium text-slate-700">Loading digital pass…</p>
          <progress className="mt-4 h-2 w-48" aria-label="Loading visitor pass" />
        </section>
      ) : error && !visitor ? (
        <section
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-6 text-red-950 shadow-sm"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold">Pass unavailable</h2>
              <p className="mt-1 text-sm">{error}</p>
              <Link
                to="/register"
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white no-underline hover:bg-blue-800"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Go to Visitor Registration</span>
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <>
          <VisitorPassCard visitor={visitor} qrDataUrl={qrDataUrl} />

          <div className="no-print mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
            <span>
              {POLLABLE_STATUSES.has(visitor?.status)
                ? 'Live status sync is active (checks every 5 seconds).'
                : `Pass is in final state (${visitor?.status}).`}
            </span>
            <Link
              to="/register"
              className="font-semibold text-blue-700 hover:underline"
            >
              Register another visit
            </Link>
          </div>
        </>
      )}
    </main>
  );
}
