import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ScanText,
  UserPlus,
} from 'lucide-react';
import api from '../../services/api';
import {
  DURATION_OPTIONS,
  ID_PROOF_OPTIONS,
  VISITOR_TYPE_OPTIONS,
  validateVisitorField,
} from '../../utils/visitorConstants';
import { parseIdCardText } from '../../utils/ocrParser';

const INITIAL_FORM = {
  name: '',
  phone: '',
  email: '',
  visitorType: 'GUEST',
  idProofType: 'AADHAAR',
  idProofNumber: '',
  hostId: '',
  expectedDurationHours: 2,
  purpose: '',
};

export default function WalkInEntry({ onWalkInSuccess }) {
  const fieldRefs = {
    name: useRef(null),
    phone: useRef(null),
    email: useRef(null),
    idProofNumber: useRef(null),
    hostId: useRef(null),
    purpose: useRef(null),
  };

  const [hosts, setHosts] = useState([]);
  const [hostsLoading, setHostsLoading] = useState(true);
  const [hostsError, setHostsError] = useState('');

  const [form, setForm] = useState(INITIAL_FORM);
  const [dirty, setDirty] = useState({});
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrRawText, setOcrRawText] = useState('');
  const [ocrError, setOcrError] = useState('');

  const [issuedWalkIn, setIssuedWalkIn] = useState(null);

  const fetchHosts = async () => {
    setHostsLoading(true);
    setHostsError('');
    try {
      const { data } = await api.get('/visitors/hosts');
      setHosts(data.hosts || []);
    } catch (_err) {
      setHostsError('Could not load campus host list. Please retry.');
    } finally {
      setHostsLoading(false);
    }
  };

  useEffect(() => {
    fetchHosts();
  }, []);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setDirty((prev) => ({ ...prev, [field]: true }));
    setApiError('');

    if (errors[field]) {
      const nextErr = validateVisitorField(field, value);
      if (!nextErr) {
        setErrors((prev) => ({ ...prev, [field]: '' }));
      }
    }
  };

  const handleBlur = (field) => {
    if (!dirty[field]) return;
    const msg = validateVisitorField(field, form[field]);
    setErrors((prev) => ({ ...prev, [field]: msg }));
  };

  const handleIdCardOcr = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setOcrError('');
    setOcrRawText('');
    setOcrLoading(true);
    setOcrProgress(5);
    setOcrStatus('Initializing OCR engine…');

    try {
      const { recognize } = await import('tesseract.js');
      const result = await recognize(file, 'eng', {
        logger: (msg) => {
          if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
            setOcrProgress(Math.max(10, Math.round(msg.progress * 100)));
            setOcrStatus('Reading ID card text…');
          } else if (msg.status) {
            setOcrStatus(msg.status);
          }
        },
      });

      const rawText = result?.data?.text || '';
      setOcrRawText(rawText.trim());
      const parsed = parseIdCardText(rawText);

      setForm((prev) => ({
        ...prev,
        name: parsed.name || prev.name,
        phone: parsed.phone || prev.phone,
        idProofType: parsed.idProofType || prev.idProofType,
        idProofNumber: parsed.idProofNumber || prev.idProofNumber,
      }));

      const matchedFields = [
        parsed.name && 'name',
        parsed.phone && 'phone',
        parsed.idProofType && 'ID type',
        parsed.idProofNumber && 'ID number',
      ].filter(Boolean);

      setOcrStatus(
        matchedFields.length > 0
          ? `Auto-filled: ${matchedFields.join(', ')}. Review details before check-in.`
          : 'OCR completed, but no structured fields matched cleanly. Enter details manually.'
      );
      setOcrProgress(100);
    } catch (_err) {
      setOcrError('Could not scan ID card image. Please check the file or enter details manually.');
      setOcrStatus('');
    } finally {
      setOcrLoading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');

    const fieldsToCheck = ['name', 'phone', 'email', 'idProofNumber', 'hostId', 'purpose'];
    const nextErrors = {};
    let firstInvalidField = null;

    for (const key of fieldsToCheck) {
      const err = validateVisitorField(key, form[key]);
      if (err) {
        nextErrors[key] = err;
        if (!firstInvalidField) firstInvalidField = key;
      }
    }

    if (firstInvalidField) {
      setDirty({
        name: true,
        phone: true,
        email: true,
        idProofNumber: true,
        hostId: true,
        purpose: true,
      });
      setErrors(nextErrors);
      fieldRefs[firstInvalidField]?.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const { data } = await api.post('/gate/walk-in', {
        ...form,
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        idProofNumber: form.idProofNumber.trim(),
        purpose: form.purpose.trim(),
        expectedDurationHours: Number(form.expectedDurationHours),
      });

      setIssuedWalkIn(data);
      setForm(INITIAL_FORM);
      setDirty({});
      setErrors({});
      setOcrRawText('');
      setOcrStatus('');
      onWalkInSuccess?.(data);
    } catch (err) {
      setApiError(
        err.response?.data?.message || 'Unable to register walk-in visitor. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ScanText className="h-5 w-5 text-blue-700" aria-hidden="true" />
              <span>Optional ID Card OCR Auto-Fill (Tesseract.js)</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-700">
              Upload a clear photo of an Aadhaar, Driving License, Passport, or College ID to extract fields locally in your browser.
            </p>
          </div>

          <label
            htmlFor="walkin-ocr-upload"
            className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-blue-700 bg-white px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-700${
              ocrLoading ? ' pointer-events-none opacity-60' : ''
            }`}
          >
            <ScanText className="h-4 w-4" aria-hidden="true" />
            <span>{ocrLoading ? 'Scanning ID…' : 'Scan ID Card with OCR'}</span>
            <input
              id="walkin-ocr-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={ocrLoading}
              onChange={handleIdCardOcr}
              className="sr-only"
            />
          </label>
        </div>

        {ocrLoading && (
          <div className="mt-3 space-y-1">
            <progress max={100} value={ocrProgress} className="h-2 w-full" aria-label="OCR progress" />
            <p className="text-xs font-medium text-blue-900">{ocrStatus} ({ocrProgress}%)</p>
          </div>
        )}

        {!ocrLoading && ocrStatus && (
          <p role="status" className="mt-2.5 text-xs font-semibold text-emerald-900">
            {ocrStatus}
          </p>
        )}

        {ocrError && (
          <p role="alert" className="mt-2.5 text-xs font-semibold text-red-900">
            {ocrError}
          </p>
        )}

        {ocrRawText && (
          <details className="mt-2.5 text-xs text-slate-700">
            <summary className="cursor-pointer font-semibold text-slate-800">
              View extracted OCR text
            </summary>
            <pre className="mt-2 max-h-32 overflow-auto rounded-lg border border-slate-200 bg-white p-2.5 whitespace-pre-wrap">
              {ocrRawText}
            </pre>
          </details>
        )}
      </div>

      {issuedWalkIn && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <p className="font-bold">{issuedWalkIn.message}</p>
              <p className="mt-0.5 text-xs">
                Pass ID: <code>{issuedWalkIn.passId}</code> &bull; Status: <strong>CHECKED_IN</strong>
              </p>
            </div>
          </div>
          <Link
            to={`/pass/${encodeURIComponent(issuedWalkIn.passId)}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-900 no-underline hover:bg-emerald-100"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Digital Badge</span>
          </Link>
        </div>
      )}

      {apiError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3.5 text-sm font-medium text-red-900"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <span>{apiError}</span>
        </div>
      )}

      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="walkin-name" className="mb-1 block text-sm font-semibold text-slate-900">
              Full name <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <input
              ref={fieldRefs.name}
              id="walkin-name"
              name="name"
              type="text"
              value={form.name}
              autoComplete="name"
              required
              aria-invalid={errors.name ? 'true' : 'false'}
              aria-describedby={errors.name ? 'walkin-name-error' : undefined}
              onChange={(e) => handleChange('name', e.target.value)}
              onBlur={() => handleBlur('name')}
              className={`vms-input${errors.name ? ' user-invalid-fallback' : ''}`}
            />
            {errors.name && (
              <p id="walkin-name-error" className="mt-1 text-xs font-medium text-red-800">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="walkin-phone" className="mb-1 block text-sm font-semibold text-slate-900">
              Phone number <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <input
              ref={fieldRefs.phone}
              id="walkin-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              autoComplete="tel"
              required
              aria-invalid={errors.phone ? 'true' : 'false'}
              aria-describedby={errors.phone ? 'walkin-phone-error' : undefined}
              onChange={(e) => handleChange('phone', e.target.value)}
              onBlur={() => handleBlur('phone')}
              className={`vms-input${errors.phone ? ' user-invalid-fallback' : ''}`}
            />
            {errors.phone && (
              <p id="walkin-phone-error" className="mt-1 text-xs font-medium text-red-800">
                {errors.phone}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="walkin-visitor-type" className="mb-1 block text-sm font-semibold text-slate-900">
              Visitor category
            </label>
            <select
              id="walkin-visitor-type"
              name="visitorType"
              value={form.visitorType}
              onChange={(e) => handleChange('visitorType', e.target.value)}
              className="vms-input"
            >
              {VISITOR_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="walkin-id-type" className="mb-1 block text-sm font-semibold text-slate-900">
              ID proof type <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <select
              id="walkin-id-type"
              name="idProofType"
              value={form.idProofType}
              onChange={(e) => handleChange('idProofType', e.target.value)}
              required
              className="vms-input"
            >
              {ID_PROOF_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="walkin-id-number" className="mb-1 block text-sm font-semibold text-slate-900">
              ID proof number <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <input
              ref={fieldRefs.idProofNumber}
              id="walkin-id-number"
              name="idProofNumber"
              type="text"
              value={form.idProofNumber}
              spellCheck={false}
              autoCapitalize="characters"
              required
              aria-invalid={errors.idProofNumber ? 'true' : 'false'}
              aria-describedby={errors.idProofNumber ? 'walkin-id-error' : undefined}
              onChange={(e) => handleChange('idProofNumber', e.target.value)}
              onBlur={() => handleBlur('idProofNumber')}
              className={`vms-input${errors.idProofNumber ? ' user-invalid-fallback' : ''}`}
            />
            {errors.idProofNumber && (
              <p id="walkin-id-error" className="mt-1 text-xs font-medium text-red-800">
                {errors.idProofNumber}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="walkin-host-id" className="mb-1 block text-sm font-semibold text-slate-900">
              Visiting Host <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            {hostsError ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-2.5 text-xs text-red-900">
                <span>{hostsError}</span>
                <button
                  type="button"
                  onClick={fetchHosts}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded border border-red-400 bg-white px-2.5 py-1 font-semibold"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            ) : (
              <select
                ref={fieldRefs.hostId}
                id="walkin-host-id"
                name="hostId"
                value={form.hostId}
                disabled={hostsLoading}
                required
                aria-invalid={errors.hostId ? 'true' : 'false'}
                aria-describedby={errors.hostId ? 'walkin-host-error' : undefined}
                onChange={(e) => handleChange('hostId', e.target.value)}
                onBlur={() => handleBlur('hostId')}
                className={`vms-input${errors.hostId ? ' user-invalid-fallback' : ''}`}
              >
                <option value="">
                  {hostsLoading ? 'Loading hosts…' : 'Select staff or faculty host'}
                </option>
                {hosts.map((host) => (
                  <option key={host._id} value={host._id}>
                    {host.name}
                    {host.department ? ` — ${host.department}` : ''}
                  </option>
                ))}
              </select>
            )}
            {errors.hostId && (
              <p id="walkin-host-error" className="mt-1 text-xs font-medium text-red-800">
                {errors.hostId}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="walkin-duration" className="mb-1 block text-sm font-semibold text-slate-900">
              Expected duration
            </label>
            <select
              id="walkin-duration"
              name="expectedDurationHours"
              value={form.expectedDurationHours}
              onChange={(e) => handleChange('expectedDurationHours', Number(e.target.value))}
              className="vms-input"
            >
              {DURATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="walkin-purpose" className="mb-1 block text-sm font-semibold text-slate-900">
            Purpose of visit <span aria-hidden="true" className="text-red-700">*</span>
          </label>
          <textarea
            ref={fieldRefs.purpose}
            id="walkin-purpose"
            name="purpose"
            value={form.purpose}
            maxLength={300}
            required
            aria-invalid={errors.purpose ? 'true' : 'false'}
            aria-describedby={errors.purpose ? 'walkin-purpose-error' : undefined}
            onChange={(e) => handleChange('purpose', e.target.value)}
            onBlur={() => handleBlur('purpose')}
            className={`vms-input${errors.purpose ? ' user-invalid-fallback' : ''}`}
          />
          {errors.purpose && (
            <p id="walkin-purpose-error" className="mt-1 text-xs font-medium text-red-800">
              {errors.purpose}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="vms-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-base font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-70"
        >
          <UserPlus className="h-5 w-5" aria-hidden="true" />
          <span>{isSubmitting ? 'Checking In Walk-In…' : 'Check In Walk-In & Issue Pass'}</span>
        </button>
      </form>
    </div>
  );
}
