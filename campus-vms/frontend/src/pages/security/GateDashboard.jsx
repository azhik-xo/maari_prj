import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import QRScanner from '../../components/QRScanner';
import WalkInEntry from './WalkInEntry';

const TABS = [
  { id: 'scanner', label: 'QR Gate Scanner', Icon: QrCode },
  { id: 'walkin', label: 'Walk-In Entry', Icon: UserPlus },
  { id: 'live', label: 'Live Campus Monitor', Icon: Users },
];

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFormatter.format(d);
}

function getScanFeedbackTheme(outcome) {
  if (outcome === 'CHECKED_IN') {
    return {
      container: 'border-emerald-400 bg-emerald-50 text-emerald-950',
      badge: 'bg-emerald-700 text-white',
      label: 'CHECKED IN',
      Icon: CheckCircle2,
    };
  }
  if (outcome === 'CHECKED_OUT') {
    return {
      container: 'border-blue-400 bg-blue-50 text-blue-950',
      badge: 'bg-blue-700 text-white',
      label: 'CHECKED OUT',
      Icon: LogOut,
    };
  }
  return {
    container: 'border-red-400 bg-red-50 text-red-950',
    badge: 'bg-red-700 text-white',
    label: 'ACCESS DENIED',
    Icon: XCircle,
  };
}

export default function GateDashboard() {
  const { user } = useAuth();

  const tabRefs = useRef([]);
  const [activeTab, setActiveTab] = useState('scanner');

  const [scanLoading, setScanLoading] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  const [liveData, setLiveData] = useState({
    counts: {
      checkedInNow: 0,
      overstayCount: 0,
      todayEntries: 0,
      todayExits: 0,
    },
    activeVisitors: [],
    overstayAlerts: [],
  });
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveRefreshing, setLiveRefreshing] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [checkingOutId, setCheckingOutId] = useState(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const fetchLiveMonitor = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLiveRefreshing(true);
    try {
      const { data } = await api.get('/gate/live');
      setLiveData({
        counts: data.counts || {
          checkedInNow: 0,
          overstayCount: 0,
          todayEntries: 0,
          todayExits: 0,
        },
        activeVisitors: data.activeVisitors || [],
        overstayAlerts: data.overstayAlerts || [],
      });
      setLiveError('');
    } catch (err) {
      setLiveError(err.response?.data?.message || 'Unable to load live campus monitor.');
    } finally {
      setLiveLoading(false);
      setLiveRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveMonitor({ silent: false });
  }, [fetchLiveMonitor]);

  useEffect(() => {
    const pollIfVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchLiveMonitor({ silent: true });
      }
    };

    const intervalId = setInterval(pollIfVisible, 10000);
    document.addEventListener('visibilitychange', pollIfVisible);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', pollIfVisible);
    };
  }, [fetchLiveMonitor]);

  const handleScanCode = async (code) => {
    setScanLoading(true);
    try {
      const { data } = await api.post('/gate/scan', { code });
      setScanResult(data);
      setLiveAnnouncement(data.message);
      await fetchLiveMonitor({ silent: true });
    } catch (err) {
      const errData = err.response?.data || {};
      const deniedPayload = {
        outcome: 'DENIED',
        reason: errData.reason || 'ERROR',
        message: errData.message || 'Unable to verify pass.',
        visitor: errData.visitor || null,
      };
      setScanResult(deniedPayload);
      setLiveAnnouncement(deniedPayload.message);
    } finally {
      setScanLoading(false);
    }
  };

  const handleQuickCheckOut = async (visitor) => {
    setCheckingOutId(visitor._id);
    try {
      const { data } = await api.post('/gate/scan', { passId: visitor.passId });
      setScanResult(data);
      setLiveAnnouncement(data.message);
      await fetchLiveMonitor({ silent: true });
    } catch (err) {
      setLiveError(err.response?.data?.message || 'Unable to check out visitor.');
    } finally {
      setCheckingOutId(null);
    }
  };

  const handleWalkInSuccess = (walkInData) => {
    setScanResult({
      outcome: 'CHECKED_IN',
      message: walkInData.message,
      visitor: walkInData.visitor,
    });
    setLiveAnnouncement(walkInData.message);
    fetchLiveMonitor({ silent: true });
  };

  const selectTab = (index) => {
    const nextTab = TABS[index];
    if (!nextTab) return;
    setActiveTab(nextTab.id);
    const btn = tabRefs.current[index];
    btn?.focus();
    btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const handleTabKeyDown = (e, currentIndex) => {
    let nextIndex = null;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = TABS.length - 1;

    if (nextIndex !== null) {
      e.preventDefault();
      selectTab(nextIndex);
    }
  };

  const feedbackTheme = scanResult ? getScanFeedbackTheme(scanResult.outcome) : null;
  const FeedbackIcon = feedbackTheme?.Icon;

  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <div className="visually-hidden" aria-live="polite">
        {liveAnnouncement}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Security Gatekeeper Console</span>
            </p>
            <h1 id="main-content" tabIndex={-1} className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              Gate Operations &amp; Live Campus Monitor
            </h1>
            <p className="mt-1 text-sm text-slate-700">
              Operator: <span className="font-semibold text-slate-900">{user?.name}</span>
              {user?.department ? ` (${user.department})` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => fetchLiveMonitor({ silent: false })}
            disabled={liveRefreshing || liveLoading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4${liveRefreshing ? ' animate-spin' : ''}`} aria-hidden="true" />
            <span>{liveRefreshing ? 'Refreshing…' : 'Refresh Live Data'}</span>
          </button>
        </div>

        {/* Live Gate Metrics Strip */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 uppercase">Inside Campus</span>
              <Users className="h-4 w-4 text-blue-700" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">{liveData.counts.checkedInNow}</p>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              liveData.counts.overstayCount > 0
                ? 'border-red-300 bg-red-50'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-semibold uppercase ${
                  liveData.counts.overstayCount > 0 ? 'text-red-800' : 'text-slate-600'
                }`}
              >
                Overstay Alerts
              </span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  liveData.counts.overstayCount > 0 ? 'text-red-700' : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
            </div>
            <p
              className={`mt-1.5 text-2xl font-bold ${
                liveData.counts.overstayCount > 0 ? 'text-red-900' : 'text-slate-900'
              }`}
            >
              {liveData.counts.overstayCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 uppercase">Today&apos;s Entries</span>
              <LogIn className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">{liveData.counts.todayEntries}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 uppercase">Today&apos;s Exits</span>
              <LogOut className="h-4 w-4 text-slate-700" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">{liveData.counts.todayExits}</p>
          </div>
        </div>

        {/* Overstay Alert Banner */}
        {liveData.counts.overstayCount > 0 && (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  {liveData.counts.overstayCount} visitor{liveData.counts.overstayCount === 1 ? ' has' : 's have'} exceeded pass validity time
                </p>
                <p className="mt-0.5 text-xs text-red-900">
                  {liveData.overstayAlerts
                    .slice(0, 3)
                    .map((v) => `${v.name} (${v.passId}, +${v.overstayMinutes}m)`)
                    .join(' • ')}
                </p>
              </div>
            </div>

            {activeTab !== 'live' && (
              <button
                type="button"
                onClick={() => selectTab(2)}
                className="inline-flex min-h-[40px] items-center rounded-lg border border-red-700 bg-white px-3.5 py-1.5 text-xs font-bold text-red-900 hover:bg-red-100"
              >
                Inspect Live Monitor
              </button>
            )}
          </div>
        )}

        {/* Accessible Tabs */}
        <div className="mt-6">
          <div role="tablist" aria-label="Gatekeeper workspace sections" className="gate-tablist">
            {TABS.map((tab, idx) => {
              const selected = activeTab === tab.id;
              const TabIcon = tab.Icon;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  id={`gate-tab-${tab.id}`}
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  <TabIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {tab.id === 'live' && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        liveData.counts.overstayCount > 0
                          ? 'bg-red-100 text-red-900'
                          : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {liveData.counts.checkedInNow}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab Panel 1: QR Gate Scanner */}
          <div
            role="tabpanel"
            aria-labelledby="gate-tab-scanner"
            hidden={activeTab !== 'scanner'}
            className="pt-6"
          >
            {scanResult && feedbackTheme && FeedbackIcon && (
              <div
                role={scanResult.outcome === 'DENIED' ? 'alert' : 'status'}
                className={`mb-6 rounded-xl border-2 p-4 sm:p-5 ${feedbackTheme.container}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <FeedbackIcon className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
                    <div>
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-xs font-bold tracking-wide ${feedbackTheme.badge}`}
                      >
                        {feedbackTheme.label}
                      </span>
                      <p className="mt-1.5 text-base font-bold">{scanResult.message}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScanResult(null)}
                    className="inline-flex min-h-[36px] items-center rounded-md border border-current/30 bg-white/80 px-2.5 py-1 text-xs font-semibold hover:bg-white"
                  >
                    Dismiss
                  </button>
                </div>

                {scanResult.visitor && (
                  <dl className="mt-4 grid gap-3 border-t border-current/15 pt-3 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="font-semibold opacity-75">Visitor</dt>
                      <dd className="font-bold">
                        {scanResult.visitor.name} ({scanResult.visitor.passId})
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold opacity-75">Host</dt>
                      <dd className="font-semibold">
                        {scanResult.visitor.host?.name || 'Campus Host'}
                        {scanResult.visitor.department ? ` — ${scanResult.visitor.department}` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold opacity-75">Check-In</dt>
                      <dd>{formatTime(scanResult.visitor.checkInTime)}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold opacity-75">Check-Out / Valid Until</dt>
                      <dd>
                        {scanResult.visitor.checkOutTime
                          ? formatTime(scanResult.visitor.checkOutTime)
                          : formatTime(scanResult.visitor.validUntil)}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            )}

            <QRScanner
              onScanCode={handleScanCode}
              isSubmitting={scanLoading}
              active={activeTab === 'scanner'}
            />
          </div>

          {/* Tab Panel 2: Walk-In Entry */}
          <div
            role="tabpanel"
            aria-labelledby="gate-tab-walkin"
            hidden={activeTab !== 'walkin'}
            className="pt-6"
          >
            <WalkInEntry onWalkInSuccess={handleWalkInSuccess} />
          </div>

          {/* Tab Panel 3: Live Campus Monitor */}
          <div
            role="tabpanel"
            aria-labelledby="gate-tab-live"
            hidden={activeTab !== 'live'}
            className="pt-6"
          >
            {liveError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3.5 text-sm font-medium text-red-900"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
                <span>{liveError}</span>
              </div>
            )}

            {liveLoading ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
                <p className="text-sm font-medium text-slate-700">Loading active visitors inside campus…</p>
                <progress className="mt-3 h-2 w-48" aria-label="Loading live campus visitors" />
              </div>
            ) : liveData.activeVisitors.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
                <p className="text-base font-semibold text-slate-900">
                  No visitors are currently checked in on campus.
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Visitors checked in via QR Scan or Walk-In Entry will appear here with overstay monitoring.
                </p>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="live-monitor-caption"
                className="table-wrapper rounded-xl border border-slate-200"
              >
                <table className="requests-table gate-table text-left text-sm">
                  <caption id="live-monitor-caption" className="visually-hidden">
                    Active visitors currently inside campus
                  </caption>
                  <thead className="bg-slate-100 text-xs font-bold tracking-wide text-slate-700 uppercase">
                    <tr>
                      <th scope="col" className="px-4 py-3">Visitor</th>
                      <th scope="col" className="px-4 py-3">Host &amp; Purpose</th>
                      <th scope="col" className="px-4 py-3">Check-In</th>
                      <th scope="col" className="px-4 py-3">Valid Until</th>
                      <th scope="col" className="px-4 py-3">Status</th>
                      <th scope="col" className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {liveData.activeVisitors.map((visitor) => {
                      const isOverstay = Boolean(visitor.isOverstay);
                      const isBusy = checkingOutId === visitor._id;

                      return (
                        <tr
                          key={visitor._id}
                          className={
                            isOverstay
                              ? 'bg-red-50/90 align-top outline-1 -outline-offset-1 outline-red-300'
                              : 'align-top'
                          }
                        >
                          <th scope="row" className="px-4 py-4 font-normal text-slate-900">
                            <div className="flex items-center gap-3">
                              {visitor.photoUrl ? (
                                <img
                                  src={visitor.photoUrl}
                                  alt={`${visitor.name} portrait`}
                                  className="h-10 w-10 shrink-0 rounded-lg border border-slate-300 object-cover"
                                />
                              ) : (
                                <div
                                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-500"
                                  aria-hidden="true"
                                >
                                  <User className="h-5 w-5" />
                                </div>
                              )}
                              <div>
                                <p className="font-bold text-slate-900">{visitor.name}</p>
                                <p className="text-xs text-slate-600">{visitor.phone}</p>
                                <p className="text-xs font-semibold text-blue-700">
                                  <code>{visitor.passId}</code>
                                </p>
                              </div>
                            </div>
                          </th>

                          <td className="px-4 py-4 text-slate-800">
                            <p className="font-semibold text-slate-900">
                              {visitor.host?.name || 'Campus Host'}
                              {visitor.department ? ` (${visitor.department})` : ''}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">{visitor.purpose}</p>
                          </td>

                          <td className="px-4 py-4 text-xs text-slate-700">
                            {formatTime(visitor.checkInTime)}
                          </td>

                          <td className="px-4 py-4 text-xs text-slate-700">
                            {formatTime(visitor.validUntil)}
                          </td>

                          <td className="px-4 py-4">
                            {isOverstay ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400 bg-red-100 px-3 py-1 text-xs font-bold text-red-900">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>Overstay (+{visitor.overstayMinutes}m)</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-900">
                                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>On Campus</span>
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-4">
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Check out ${visitor.name}`}
                              onClick={() => handleQuickCheckOut(visitor)}
                              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${
                                isOverstay
                                  ? 'bg-red-700 text-white hover:bg-red-800'
                                  : 'border border-slate-400 bg-white text-slate-900 hover:bg-slate-100'
                              } disabled:opacity-60`}
                            >
                              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isBusy ? 'Checking Out…' : 'Check Out'}</span>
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
        </div>
      </section>
    </main>
  );
}
