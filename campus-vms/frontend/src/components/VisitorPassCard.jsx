import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Printer,
  User,
  XCircle,
} from 'lucide-react';
import StatusBadge from './StatusBadge';

const LOCKED_QR_COPY = {
  PENDING: {
    title: 'QR Pass Locked',
    description: 'Awaiting host approval. Your QR code will appear automatically once approved.',
    Icon: Lock,
  },
  REJECTED: {
    title: 'No QR Pass Issued',
    description: 'This visit request was declined by the host.',
    Icon: XCircle,
  },
  CHECKED_OUT: {
    title: 'Visit Completed',
    description: 'This single-use QR pass has already checked out.',
    Icon: CheckCircle2,
  },
  EXPIRED: {
    title: 'Pass Expired',
    description: 'This pass is past its validity window.',
    Icon: AlertTriangle,
  },
};

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatDateTime(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return dateTimeFormatter.format(parsed);
}

export default function VisitorPassCard({ visitor, qrDataUrl }) {
  if (!visitor) return null;

  const hasActiveQr =
    (visitor.status === 'APPROVED' || visitor.status === 'CHECKED_IN') &&
    Boolean(visitor.qrToken);
  const resolvedQrImage = qrDataUrl || visitor.qrDataUrl || '';
  const hostName = visitor.host?.name || visitor.hostId?.name || 'Campus Host';
  const hostDepartment = visitor.host?.department || visitor.department || '';
  const lockedMeta = LOCKED_QR_COPY[visitor.status] || LOCKED_QR_COPY.PENDING;
  const LockedIcon = lockedMeta.Icon;

  const handleDownloadQr = () => {
    if (!resolvedQrImage) return;
    const link = document.createElement('a');
    link.href = resolvedQrImage;
    link.download = `${visitor.passId || 'campus-visitor-pass'}.png`;
    document.body.append(link);
    link.click();
    link.remove();
  };

  return (
    <article className="pass-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-4">
          {visitor.photoUrl ? (
            <img
              src={visitor.photoUrl}
              alt={`${visitor.name} portrait`}
              className="h-16 w-16 rounded-xl border border-slate-300 object-cover"
            />
          ) : (
            <div
              className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-300 bg-slate-100 text-slate-600"
              aria-hidden="true"
            >
              <User className="h-8 w-8" />
            </div>
          )}

          <div>
            <p className="text-xs font-bold tracking-wider text-blue-700 uppercase">
              Campus Visitor Pass &bull; {visitor.passId}
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-slate-900 sm:text-2xl">
              {visitor.name}
            </h2>
            <p className="text-sm text-slate-600">
              {visitor.visitorType || 'GUEST'} &bull; ID ({visitor.idProofType}):{' '}
              <code>{visitor.idProofNumber}</code>
            </p>
          </div>
        </div>

        <StatusBadge status={visitor.status} />
      </header>

      <div className="pass-card-body mt-6">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-slate-600">Visiting Host</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {hostName}
              {hostDepartment ? ` (${hostDepartment})` : ''}
            </dd>
          </div>

          <div>
            <dt className="font-semibold text-slate-600">Valid Until</dt>
            <dd className="mt-0.5 text-slate-900">{formatDateTime(visitor.validUntil)}</dd>
          </div>

          <div className="sm:col-span-2">
            <dt className="font-semibold text-slate-600">Purpose of Visit</dt>
            <dd className="mt-0.5 text-slate-900">{visitor.purpose}</dd>
          </div>

          {visitor.checkInTime && (
            <div>
              <dt className="font-semibold text-slate-600">Check-In Time</dt>
              <dd className="mt-0.5 text-slate-900">{formatDateTime(visitor.checkInTime)}</dd>
            </div>
          )}

          {visitor.checkOutTime && (
            <div>
              <dt className="font-semibold text-slate-600">Check-Out Time</dt>
              <dd className="mt-0.5 text-slate-900">{formatDateTime(visitor.checkOutTime)}</dd>
            </div>
          )}

          {visitor.status === 'REJECTED' && visitor.rejectionReason && (
            <div className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 p-3 text-red-900">
              <dt className="font-semibold">Host Note</dt>
              <dd className="mt-0.5">{visitor.rejectionReason}</dd>
            </div>
          )}
        </dl>

        {hasActiveQr ? (
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="rounded-lg bg-white p-3 shadow-xs">
              <QRCodeSVG
                value={visitor.qrToken}
                size={168}
                level="M"
                title={`QR code for visitor pass ${visitor.passId}`}
              />
            </div>
            <p className="mt-2.5 text-xs font-semibold text-slate-700">
              Token: <code>{visitor.qrToken}</code>
            </p>
          </div>
        ) : (
          <div className="flex max-w-[15rem] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
            <div className="rounded-full bg-white p-3 text-slate-600 shadow-xs">
              <LockedIcon className="h-7 w-7" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-bold text-slate-900">{lockedMeta.title}</p>
            <p className="mt-1 text-xs text-slate-600">{lockedMeta.description}</p>
          </div>
        )}
      </div>

      {hasActiveQr && (
        <footer className="no-print mt-6 flex flex-wrap gap-3 border-t border-slate-200 pt-5">
          {resolvedQrImage && (
            <button
              type="button"
              onClick={handleDownloadQr}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download QR Code</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print Pass</span>
          </button>
        </footer>
      )}
    </article>
  );
}
