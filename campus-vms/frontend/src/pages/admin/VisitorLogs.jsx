import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ChevronLeft, ChevronRight, Download, ExternalLink, RotateCcw, Search } from 'lucide-react';
import api from '../../services/api';
import StatusBadge from '../../components/StatusBadge';

const STATUS_OPTIONS = [
  'ALL',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'EXPIRED',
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

const INITIAL_FILTERS = {
  search: '',
  status: 'ALL',
  department: 'ALL',
  dateFrom: '',
  dateTo: '',
};

export default function VisitorLogs() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        limit: 15,
        ...(appliedFilters.search.trim() ? { search: appliedFilters.search.trim() } : {}),
        ...(appliedFilters.status !== 'ALL' ? { status: appliedFilters.status } : {}),
        ...(appliedFilters.department !== 'ALL' ? { department: appliedFilters.department } : {}),
        ...(appliedFilters.dateFrom ? { dateFrom: appliedFilters.dateFrom } : {}),
        ...(appliedFilters.dateTo ? { dateTo: appliedFilters.dateTo } : {}),
      };

      const { data } = await api.get('/admin/logs', { params });
      setLogs(data.logs || []);
      setDepartments(data.departments || []);
      setPagination(data.pagination || { page: 1, limit: 15, total: 0, totalPages: 1 });
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load visitor logs.');
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, page]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleApplyFilters = (e) => {
    e.preventDefault();
    setPage(1);
    setAppliedFilters({ ...filters });
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
    setPage(1);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setError('');
    try {
      const params = {
        format: 'csv',
        ...(appliedFilters.search.trim() ? { search: appliedFilters.search.trim() } : {}),
        ...(appliedFilters.status !== 'ALL' ? { status: appliedFilters.status } : {}),
        ...(appliedFilters.department !== 'ALL' ? { department: appliedFilters.department } : {}),
        ...(appliedFilters.dateFrom ? { dateFrom: appliedFilters.dateFrom } : {}),
        ...(appliedFilters.dateTo ? { dateTo: appliedFilters.dateTo } : {}),
      };

      const response = await api.get('/admin/logs', { params, responseType: 'blob' });
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `campus-visitor-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not export CSV report.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <search className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <form onSubmit={handleApplyFilters} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label htmlFor="logs-search" className="mb-1 block text-xs font-semibold text-slate-900">
              Search visitor, phone, or Pass ID
            </label>
            <input
              id="logs-search"
              name="search"
              type="search"
              value={filters.search}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
              placeholder="Name, phone, VMS-2026-..."
              spellCheck={false}
              enterKeyHint="search"
              className="vms-input"
            />
          </div>

          <div>
            <label htmlFor="logs-status" className="mb-1 block text-xs font-semibold text-slate-900">
              Status
            </label>
            <select
              id="logs-status"
              name="status"
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
              className="vms-input"
            >
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status === 'ALL' ? 'All statuses' : status}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="logs-department" className="mb-1 block text-xs font-semibold text-slate-900">
              Department
            </label>
            <select
              id="logs-department"
              name="department"
              value={filters.department}
              onChange={(e) => setFilters((prev) => ({ ...prev, department: e.target.value }))}
              className="vms-input"
            >
              <option value="ALL">All departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="logs-date-from" className="mb-1 block text-xs font-semibold text-slate-900">
              From date
            </label>
            <input
              id="logs-date-from"
              name="dateFrom"
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateFrom: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div>
            <label htmlFor="logs-date-to" className="mb-1 block text-xs font-semibold text-slate-900">
              To date
            </label>
            <input
              id="logs-date-to"
              name="dateTo"
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateTo: e.target.value }))}
              className="vms-input"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 sm:col-span-2 lg:col-span-6">
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Apply Filters</span>
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            <button
              type="button"
              disabled={exporting}
              onClick={handleExportCsv}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{exporting ? 'Exporting CSV…' : 'Export to CSV'}</span>
            </button>
          </div>
        </form>
      </search>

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
          <p className="text-sm font-medium text-slate-700">Loading visitor logs…</p>
          <progress className="mt-3 h-2 w-48" aria-label="Loading visitor logs" />
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
          <p className="text-base font-semibold text-slate-900">No visitor records found.</p>
          <p className="mt-1 text-sm text-slate-600">Try clearing filters or expanding the date range.</p>
        </div>
      ) : (
        <>
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="master-logs-caption"
            className="table-wrapper rounded-xl border border-slate-200"
          >
            <table className="requests-table logs-table text-left text-sm">
              <caption id="master-logs-caption" className="visually-hidden">
                Master campus visitor logs
              </caption>
              <thead className="bg-slate-100 text-xs font-bold tracking-wide text-slate-700 uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">Visitor</th>
                  <th scope="col" className="px-4 py-3">Host &amp; Department</th>
                  <th scope="col" className="px-4 py-3">Check-In / Out</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Registered</th>
                  <th scope="col" className="px-4 py-3">Pass</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {logs.map((row) => (
                  <tr key={row._id} className="align-top">
                    <th scope="row" className="px-4 py-3.5 font-normal text-slate-900">
                      <p className="font-bold text-slate-900">{row.name}</p>
                      <p className="text-xs text-slate-600">{row.phone}</p>
                      <p className="text-xs font-semibold text-blue-700">
                        <code>{row.passId}</code>
                      </p>
                    </th>
                    <td className="px-4 py-3.5 text-slate-800">
                      <p className="font-semibold text-slate-900">{row.hostId?.name || 'Host'}</p>
                      <p className="text-xs text-slate-600">
                        {row.department || row.hostId?.department || 'General'} &bull;{' '}
                        {row.visitorType || 'GUEST'}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">{row.purpose}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      <p>In: {formatTime(row.checkInTime)}</p>
                      <p>Out: {formatTime(row.checkOutTime)}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {formatTime(row.createdAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/pass/${encodeURIComponent(row.passId)}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 no-underline hover:bg-slate-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <nav
            aria-label="Visitor logs pagination"
            className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-700"
          >
            <p>
              Showing page <strong>{pagination.page}</strong> of{' '}
              <strong>{pagination.totalPages}</strong> ({pagination.total} total records)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-400 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-400 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
