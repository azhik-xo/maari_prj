import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  BarChart3,
  Clock,
  FileSpreadsheet,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import VisitorLogs from './VisitorLogs';
import ManageUsers from './ManageUsers';
import ManageBlacklist from './ManageBlacklist';

const ADMIN_TABS = [
  { id: 'analytics', label: 'Overview & Analytics', Icon: BarChart3 },
  { id: 'logs', label: 'Master Visitor Logs', Icon: FileSpreadsheet },
  { id: 'users', label: 'User Management', Icon: Users },
  { id: 'blacklist', label: 'Blacklist', Icon: Ban },
];

export default function AdminDashboard() {
  const { user } = useAuth();
  const tabRefs = useRef([]);
  const [activeTab, setActiveTab] = useState('analytics');

  const [analytics, setAnalytics] = useState({
    summary: {
      todayTotal: 0,
      currentlyCheckedIn: 0,
      overstayCount: 0,
      pendingCount: 0,
      totalVisitors: 0,
      blacklistCount: 0,
      peakHourLabel: '—',
    },
    dailyTrends: [],
    departmentBreakdown: [],
    visitorTypeBreakdown: [],
    peakHours: [],
  });
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');

  const fetchAnalytics = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const { data } = await api.get('/admin/analytics');
      setAnalytics(data);
      setAnalyticsError('');
    } catch (err) {
      setAnalyticsError(err.response?.data?.message || 'Unable to load analytics.');
    } finally {
      setLoadingAnalytics(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics({ silent: false });
  }, [fetchAnalytics]);

  const selectTab = (index) => {
    const nextTab = ADMIN_TABS[index];
    if (!nextTab) return;
    setActiveTab(nextTab.id);
    const btn = tabRefs.current[index];
    btn?.focus();
    btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const handleTabKeyDown = (e, currentIndex) => {
    let nextIndex = null;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % ADMIN_TABS.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + ADMIN_TABS.length) % ADMIN_TABS.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = ADMIN_TABS.length - 1;

    if (nextIndex !== null) {
      e.preventDefault();
      selectTab(nextIndex);
    }
  };

  const maxDailyCount = Math.max(1, ...analytics.dailyTrends.map((d) => d.count));
  const maxDeptCount = Math.max(1, ...analytics.departmentBreakdown.map((d) => d.count));
  const maxHourCount = Math.max(1, ...analytics.peakHours.map((h) => h.count));

  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Principal &amp; Admin Oversight</span>
            </p>
            <h1 id="main-content" tabIndex={-1} className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              Admin Analytics &amp; Management
            </h1>
            <p className="mt-1 text-sm text-slate-700">
              Signed in as <span className="font-semibold text-slate-900">{user?.name}</span> ({user?.email})
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/security"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 no-underline hover:bg-slate-100"
            >
              <ShieldCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>Gate Console</span>
            </Link>
            <button
              type="button"
              onClick={() => fetchAnalytics({ silent: false })}
              disabled={refreshing || loadingAnalytics}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4${refreshing ? ' animate-spin' : ''}`} aria-hidden="true" />
              <span>{refreshing ? 'Refreshing…' : 'Refresh Stats'}</span>
            </button>
          </div>
        </div>

        {/* Accessible Tabs */}
        <div className="mt-6">
          <div role="tablist" aria-label="Admin dashboard sections" className="vms-tablist">
            {ADMIN_TABS.map((tab, idx) => {
              const selected = activeTab === tab.id;
              const TabIcon = tab.Icon;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  id={`admin-tab-${tab.id}`}
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  <TabIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Panel 1: Overview & Analytics */}
          <div
            role="tabpanel"
            aria-labelledby="admin-tab-analytics"
            hidden={activeTab !== 'analytics'}
            className="pt-6"
          >
            {analyticsError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3.5 text-sm font-medium text-red-900"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
                <span>{analyticsError}</span>
              </div>
            )}

            {loadingAnalytics ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
                <p className="text-sm font-medium text-slate-700">Loading campus analytics…</p>
                <progress className="mt-3 h-2 w-48" aria-label="Loading campus analytics" />
              </div>
            ) : (
              <div className="space-y-6">
                {/* KPI Summary Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <article className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase">
                      <span>Today&apos;s Visitors</span>
                      <Users className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900">
                      {analytics.summary.todayTotal}
                    </p>
                  </article>

                  <article className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase">
                      <span>Inside Campus</span>
                      <UserCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900">
                      {analytics.summary.currentlyCheckedIn}
                    </p>
                  </article>

                  <article
                    className={`rounded-xl border p-4 ${
                      analytics.summary.overstayCount > 0
                        ? 'border-red-300 bg-red-50'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between text-xs font-semibold uppercase ${
                        analytics.summary.overstayCount > 0 ? 'text-red-800' : 'text-slate-600'
                      }`}
                    >
                      <span>Overstay Alerts</span>
                      <AlertTriangle
                        className={`h-4 w-4 ${
                          analytics.summary.overstayCount > 0 ? 'text-red-700' : 'text-slate-500'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                    <p
                      className={`mt-1.5 text-2xl font-bold ${
                        analytics.summary.overstayCount > 0 ? 'text-red-900' : 'text-slate-900'
                      }`}
                    >
                      {analytics.summary.overstayCount}
                    </p>
                  </article>

                  <article className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase">
                      <span>Peak Hour</span>
                      <Clock className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900">
                      {analytics.summary.peakHourLabel}
                    </p>
                  </article>

                  <article className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase">
                      <span>Blacklisted</span>
                      <Ban className="h-4 w-4 text-red-700" aria-hidden="true" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900">
                      {analytics.summary.blacklistCount}
                    </p>
                  </article>
                </div>

                {/* Charts Grid */}
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* 7-Day Visitor Trend SVG Bar Chart */}
                  <figure className="rounded-xl border border-slate-200 bg-white p-5">
                    <figcaption className="text-base font-bold text-slate-900">
                      Last 7 Days Visitor Trend
                    </figcaption>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Daily visitor registration volume across the past week ({analytics.summary.totalVisitors} total all-time).
                    </p>

                    <div className="mt-5">
                      <svg
                        role="img"
                        aria-label="Bar chart showing visitor counts over the last 7 days"
                        viewBox="0 0 420 180"
                        className="h-44 w-full"
                      >
                        {analytics.dailyTrends.map((day, idx) => {
                          const barWidth = 36;
                          const gap = 22;
                          const x = 16 + idx * (barWidth + gap);
                          const maxBarHeight = 115;
                          const height = day.count > 0
                            ? Math.max(8, Math.round((day.count / maxDailyCount) * maxBarHeight))
                            : 3;
                          const y = 140 - height;

                          return (
                            <g key={day.date}>
                              <rect
                                x={x}
                                y={y}
                                width={barWidth}
                                height={height}
                                rx="6"
                                fill={day.count > 0 ? '#1d4ed8' : '#cbd5e1'}
                              />
                              <text
                                x={x + barWidth / 2}
                                y={y - 6}
                                textAnchor="middle"
                                fontSize="11"
                                fontWeight="700"
                                fill="#0f172a"
                              >
                                {day.count}
                              </text>
                              <text
                                x={x + barWidth / 2}
                                y={162}
                                textAnchor="middle"
                                fontSize="11"
                                fill="#475569"
                              >
                                {day.label}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    <details className="mt-3 text-xs text-slate-700">
                      <summary className="cursor-pointer font-semibold text-slate-800">
                        View accessible data table
                      </summary>
                      <table className="mt-2 w-full border-collapse text-left">
                        <caption className="visually-hidden">Visitor counts for the last 7 days</caption>
                        <thead>
                          <tr className="border-b border-slate-200">
                            <th scope="col" className="py-1 font-semibold">Date</th>
                            <th scope="col" className="py-1 font-semibold">Visitors</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analytics.dailyTrends.map((day) => (
                            <tr key={day.date} className="border-b border-slate-100">
                              <td className="py-1">{day.label}</td>
                              <td className="py-1 font-semibold">{day.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </details>
                  </figure>

                  {/* Department Distribution Breakdown */}
                  <figure className="rounded-xl border border-slate-200 bg-white p-5">
                    <figcaption className="text-base font-bold text-slate-900">
                      Department &amp; Category Distribution
                    </figcaption>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Visitor traffic grouped by visited department and visitor category.
                    </p>

                    {analytics.departmentBreakdown.length === 0 ? (
                      <p className="mt-6 text-sm text-slate-600">No visitor traffic recorded yet.</p>
                    ) : (
                      <ul className="mt-4 space-y-3">
                        {analytics.departmentBreakdown.slice(0, 6).map((item) => {
                          const widthPct = Math.max(6, Math.round((item.count / maxDeptCount) * 100));
                          return (
                            <li key={item.department} className="space-y-1">
                              <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                                <span>{item.department}</span>
                                <span>{item.count}</span>
                              </div>
                              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-blue-700"
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {analytics.visitorTypeBreakdown.length > 0 && (
                      <div className="mt-5 border-t border-slate-200 pt-4">
                        <p className="text-xs font-bold text-slate-700 uppercase">By Visitor Type</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {analytics.visitorTypeBreakdown.map((t) => (
                            <span
                              key={t.visitorType}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800"
                            >
                              {t.visitorType}: {t.count}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </figure>
                </div>

                {/* Peak Visiting Hours Bar Chart */}
                <figure className="rounded-xl border border-slate-200 bg-white p-5">
                  <figcaption className="text-base font-bold text-slate-900">
                    Peak Visiting Hours (07:00 – 20:00)
                  </figcaption>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Hourly campus arrival concentration based on check-in and registration timestamps.
                  </p>

                  <div className="mt-4 overflow-x-auto">
                    <svg
                      role="img"
                      aria-label="Bar chart showing visitor counts by hour from 7 AM to 8 PM"
                      viewBox="0 0 700 170"
                      className="h-40 min-w-[540px] w-full"
                    >
                      {analytics.peakHours.map((slot, idx) => {
                        const barWidth = 34;
                        const gap = 14;
                        const x = 14 + idx * (barWidth + gap);
                        const maxH = 105;
                        const height = slot.count > 0
                          ? Math.max(8, Math.round((slot.count / maxHourCount) * maxH))
                          : 3;
                        const y = 132 - height;
                        const isPeak =
                          slot.count > 0 && slot.label === analytics.summary.peakHourLabel;

                        return (
                          <g key={slot.hour}>
                            <rect
                              x={x}
                              y={y}
                              width={barWidth}
                              height={height}
                              rx="5"
                              fill={isPeak ? '#b91c1c' : slot.count > 0 ? '#2563eb' : '#cbd5e1'}
                            />
                            <text
                              x={x + barWidth / 2}
                              y={y - 5}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="700"
                              fill="#0f172a"
                            >
                              {slot.count}
                            </text>
                            <text
                              x={x + barWidth / 2}
                              y={152}
                              textAnchor="middle"
                              fontSize="10"
                              fill="#475569"
                            >
                              {String(slot.hour).padStart(2, '0')}h
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  <details className="mt-3 text-xs text-slate-700">
                    <summary className="cursor-pointer font-semibold text-slate-800">
                      View accessible hourly table
                    </summary>
                    <table className="mt-2 w-full border-collapse text-left">
                      <caption className="visually-hidden">Visitor counts by hour from 07:00 to 20:00</caption>
                      <thead>
                        <tr className="border-b border-slate-200">
                          <th scope="col" className="py-1 font-semibold">Hour</th>
                          <th scope="col" className="py-1 font-semibold">Visitors</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analytics.peakHours.map((slot) => (
                          <tr key={slot.hour} className="border-b border-slate-100">
                            <td className="py-1">{slot.label}</td>
                            <td className="py-1 font-semibold">{slot.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                </figure>
              </div>
            )}
          </div>

          {/* Tab Panel 2: Master Visitor Logs */}
          <div
            role="tabpanel"
            aria-labelledby="admin-tab-logs"
            hidden={activeTab !== 'logs'}
            className="pt-6"
          >
            <VisitorLogs />
          </div>

          {/* Tab Panel 3: User Management */}
          <div
            role="tabpanel"
            aria-labelledby="admin-tab-users"
            hidden={activeTab !== 'users'}
            className="pt-6"
          >
            <ManageUsers />
          </div>

          {/* Tab Panel 4: Blacklist Management */}
          <div
            role="tabpanel"
            aria-labelledby="admin-tab-blacklist"
            hidden={activeTab !== 'blacklist'}
            className="pt-6"
          >
            <ManageBlacklist />
          </div>
        </div>
      </section>
    </main>
  );
}
