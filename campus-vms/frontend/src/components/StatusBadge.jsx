import { AlertTriangle, CheckCircle2, Clock, LogIn, LogOut, XCircle } from 'lucide-react';

const STATUS_META = {
  PENDING: {
    label: 'Pending Approval',
    classes: 'border-amber-300 bg-amber-50 text-amber-900',
    Icon: Clock,
  },
  APPROVED: {
    label: 'Approved',
    classes: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    Icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'border-red-300 bg-red-50 text-red-900',
    Icon: XCircle,
  },
  CHECKED_IN: {
    label: 'Checked In',
    classes: 'border-blue-300 bg-blue-50 text-blue-900',
    Icon: LogIn,
  },
  CHECKED_OUT: {
    label: 'Checked Out',
    classes: 'border-slate-300 bg-slate-100 text-slate-800',
    Icon: LogOut,
  },
  EXPIRED: {
    label: 'Expired',
    classes: 'border-slate-300 bg-slate-100 text-slate-700',
    Icon: AlertTriangle,
  },
};

export default function StatusBadge({ status }) {
  const meta = STATUS_META[status] || {
    label: status || 'Unknown',
    classes: 'border-slate-300 bg-slate-100 text-slate-800',
    Icon: AlertTriangle,
  };
  const { Icon } = meta;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${meta.classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
