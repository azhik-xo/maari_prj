import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Camera, RefreshCw, Trash2, Upload, UserCheck } from 'lucide-react';
import api from '../../services/api';
import {
  DURATION_OPTIONS,
  ID_PROOF_OPTIONS,
  VISITOR_TYPE_OPTIONS,
  validateVisitorField as validateField,
} from '../../utils/visitorConstants';

export default function SelfRegister() {
  const navigate = useNavigate();

  const fieldRefs = {
    name: useRef(null),
    phone: useRef(null),
    email: useRef(null),
    idProofNumber: useRef(null),
    hostId: useRef(null),
    purpose: useRef(null),
  };

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const announceTimerRef = useRef(null);

  const [hosts, setHosts] = useState([]);
  const [hostsLoading, setHostsLoading] = useState(true);
  const [hostsError, setHostsError] = useState('');

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    visitorType: 'GUEST',
    idProofType: 'AADHAAR',
    idProofNumber: '',
    hostId: '',
    expectedDurationHours: 2,
    purpose: '',
    photoUrl: '',
  });

  const [dirty, setDirty] = useState({});
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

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
    return () => {
      stopCamera();
      if (announceTimerRef.current) {
        clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraActive]);

  const announceLater = (label, msg) => {
    if (announceTimerRef.current) {
      clearTimeout(announceTimerRef.current);
    }
    setLiveAnnouncement('');
    if (!msg) return;
    announceTimerRef.current = setTimeout(() => {
      setLiveAnnouncement(`${label}: ${msg}`);
    }, 450);
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setDirty((prev) => ({ ...prev, [field]: true }));
    setApiError('');

    if (errors[field]) {
      const nextErr = validateField(field, value);
      if (!nextErr) {
        setErrors((prev) => ({ ...prev, [field]: '' }));
        setLiveAnnouncement('');
      }
    }
  };

  const handleBlur = (field, label) => {
    if (!dirty[field]) return;
    const msg = validateField(field, form[field]);
    setErrors((prev) => ({ ...prev, [field]: msg }));
    if (msg) {
      announceLater(label, msg);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera capture is not supported in this browser. You can upload a photo instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch (_err) {
      setCameraError('Camera access was denied or unavailable. You can upload an image or skip.');
    }
  };

  const captureSelfie = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const targetWidth = Math.min(480, video.videoWidth);
    const scale = targetWidth / video.videoWidth;
    const targetHeight = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    setForm((prev) => ({ ...prev, photoUrl: dataUrl }));
    stopCamera();
    setLiveAnnouncement('Visitor photo captured.');
  };

  const handleFileUpload = (e) => {
    setCameraError('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setCameraError('Please upload a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 1_000_000) {
      setCameraError('Uploaded image must be smaller than 1 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, photoUrl: reader.result }));
        stopCamera();
        setLiveAnnouncement('Visitor photo selected.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');

    const fieldsToCheck = ['name', 'phone', 'email', 'idProofNumber', 'hostId', 'purpose'];
    const nextErrors = {};
    let firstInvalidField = null;

    for (const key of fieldsToCheck) {
      const err = validateField(key, form[key]);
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
      const payload = {
        ...form,
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        idProofNumber: form.idProofNumber.trim(),
        purpose: form.purpose.trim(),
        expectedDurationHours: Number(form.expectedDurationHours),
      };

      const { data } = await api.post('/visitors/register', payload);
      stopCamera();
      navigate(`/pass/${encodeURIComponent(data.passId)}`, {
        state: {
          visitor: data.visitor,
          qrDataUrl: data.qrDataUrl,
          justRegistered: true,
        },
      });
    } catch (err) {
      setApiError(
        err.response?.data?.message || 'Unable to submit visitor registration. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      <div className="visually-hidden" aria-live="polite">
        {liveAnnouncement}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
            <UserCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 id="main-content" tabIndex={-1} className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Visitor Self-Registration
            </h1>
            <p className="mt-1 text-sm text-slate-700">
              Submit your visit details for host approval. Your digital QR pass will be generated once approved.
            </p>
          </div>
        </div>

        {apiError && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3.5 text-sm font-medium text-red-900"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <span>{apiError}</span>
          </div>
        )}

        <form className="mt-6 space-y-5" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="visitor-name" className="mb-1 block text-sm font-semibold text-slate-900">
              Full name <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <input
              ref={fieldRefs.name}
              id="visitor-name"
              name="name"
              type="text"
              value={form.name}
              autoComplete="name"
              enterKeyHint="next"
              required
              aria-invalid={errors.name ? 'true' : 'false'}
              aria-describedby={errors.name ? 'visitor-name-error' : undefined}
              onChange={(e) => handleChange('name', e.target.value)}
              onBlur={() => handleBlur('name', 'Full name')}
              className={`vms-input${errors.name ? ' user-invalid-fallback' : ''}`}
            />
            {errors.name && (
              <p id="visitor-name-error" className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.name}</span>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="visitor-phone" className="block text-sm font-semibold text-slate-900">
              Phone number <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <span id="visitor-phone-hint" className="mt-0.5 mb-1 block text-xs text-slate-600">
              10–15 digits for gate verification
            </span>
            <input
              ref={fieldRefs.phone}
              id="visitor-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              autoComplete="tel"
              enterKeyHint="next"
              required
              aria-invalid={errors.phone ? 'true' : 'false'}
              aria-describedby={errors.phone ? 'visitor-phone-hint visitor-phone-error' : 'visitor-phone-hint'}
              onChange={(e) => handleChange('phone', e.target.value)}
              onBlur={() => handleBlur('phone', 'Phone number')}
              className={`vms-input${errors.phone ? ' user-invalid-fallback' : ''}`}
            />
            {errors.phone && (
              <p id="visitor-phone-error" className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.phone}</span>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="visitor-email" className="block text-sm font-semibold text-slate-900">
              Email address (optional)
            </label>
            <span id="visitor-email-hint" className="mt-0.5 mb-1 block text-xs text-slate-600">
              Format: name@example.com
            </span>
            <input
              ref={fieldRefs.email}
              id="visitor-email"
              name="email"
              type="email"
              value={form.email}
              autoComplete="email"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              enterKeyHint="next"
              aria-invalid={errors.email ? 'true' : 'false'}
              aria-describedby={errors.email ? 'visitor-email-hint visitor-email-error' : 'visitor-email-hint'}
              onChange={(e) => handleChange('email', e.target.value)}
              onBlur={() => handleBlur('email', 'Email address')}
              className={`vms-input${errors.email ? ' user-invalid-fallback' : ''}`}
            />
            {errors.email && (
              <p id="visitor-email-error" className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.email}</span>
              </p>
            )}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="visitor-type" className="mb-1 block text-sm font-semibold text-slate-900">
                Visitor category
              </label>
              <select
                id="visitor-type"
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
              <label htmlFor="id-proof-type" className="mb-1 block text-sm font-semibold text-slate-900">
                ID proof type <span aria-hidden="true" className="text-red-700">*</span>
              </label>
              <select
                id="id-proof-type"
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
          </div>

          <div>
            <label htmlFor="id-proof-number" className="mb-1 block text-sm font-semibold text-slate-900">
              ID proof number <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <input
              ref={fieldRefs.idProofNumber}
              id="id-proof-number"
              name="idProofNumber"
              type="text"
              value={form.idProofNumber}
              spellCheck={false}
              autoCapitalize="characters"
              enterKeyHint="next"
              required
              aria-invalid={errors.idProofNumber ? 'true' : 'false'}
              aria-describedby={errors.idProofNumber ? 'id-proof-error' : undefined}
              onChange={(e) => handleChange('idProofNumber', e.target.value)}
              onBlur={() => handleBlur('idProofNumber', 'ID proof number')}
              className={`vms-input${errors.idProofNumber ? ' user-invalid-fallback' : ''}`}
            />
            {errors.idProofNumber && (
              <p id="id-proof-error" className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.idProofNumber}</span>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="host-id" className="mb-1 block text-sm font-semibold text-slate-900">
              Person to visit (Staff / Faculty Host) <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            {hostsError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
                <span>{hostsError}</span>
                <button
                  type="button"
                  onClick={fetchHosts}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-red-400 bg-white px-3 py-1.5 text-xs font-semibold text-red-900 hover:bg-red-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            ) : (
              <select
                ref={fieldRefs.hostId}
                id="host-id"
                name="hostId"
                value={form.hostId}
                disabled={hostsLoading}
                required
                aria-invalid={errors.hostId ? 'true' : 'false'}
                aria-describedby={errors.hostId ? 'host-id-error' : undefined}
                onChange={(e) => handleChange('hostId', e.target.value)}
                onBlur={() => handleBlur('hostId', 'Host faculty or staff member')}
                className={`vms-input${errors.hostId ? ' user-invalid-fallback' : ''}`}
              >
                <option value="">
                  {hostsLoading ? 'Loading campus hosts…' : 'Select staff or faculty host'}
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
              <p id="host-id-error" className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.hostId}</span>
              </p>
            )}
          </div>

          <fieldset className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-900">
              Expected visit duration
            </legend>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {DURATION_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  htmlFor={`duration-${option.value}`}
                  className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 has-[:checked]:border-blue-700 has-[:checked]:bg-blue-50"
                >
                  <input
                    id={`duration-${option.value}`}
                    name="expectedDurationHours"
                    type="radio"
                    value={option.value}
                    checked={Number(form.expectedDurationHours) === option.value}
                    onChange={(e) => handleChange('expectedDurationHours', Number(e.target.value))}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="visit-purpose" className="mb-1 block text-sm font-semibold text-slate-900">
              Purpose of visit <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <textarea
              ref={fieldRefs.purpose}
              id="visit-purpose"
              name="purpose"
              value={form.purpose}
              maxLength={300}
              required
              aria-invalid={errors.purpose ? 'true' : 'false'}
              aria-describedby={errors.purpose ? 'visit-purpose-error' : undefined}
              onChange={(e) => handleChange('purpose', e.target.value)}
              onBlur={() => handleBlur('purpose', 'Purpose of visit')}
              className={`vms-input${errors.purpose ? ' user-invalid-fallback' : ''}`}
            />
            {errors.purpose && (
              <p id="visit-purpose-error" className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.purpose}</span>
              </p>
            )}
          </div>

          <fieldset className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-900">
              Visitor photo (optional selfie or upload)
            </legend>

            {cameraError && (
              <p role="alert" className="mt-2 text-sm font-medium text-red-800">
                {cameraError}
              </p>
            )}

            {form.photoUrl ? (
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <img
                  src={form.photoUrl}
                  alt="Captured visitor portrait"
                  className="h-28 w-28 rounded-xl border border-slate-300 object-cover"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({ ...prev, photoUrl: '' }));
                      startCamera();
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>Retake Selfie</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, photoUrl: '' }))}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-900 hover:bg-red-100"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Remove Photo</span>
                  </button>
                </div>
              </div>
            ) : cameraActive ? (
              <div className="mt-3 space-y-3">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Live camera preview for visitor selfie"
                  className="aspect-[4/3] w-full max-w-sm rounded-xl border border-slate-300 bg-slate-900 object-cover"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={captureSelfie}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>Capture Selfie</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    <span>Cancel Camera</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>Take Selfie with Camera</span>
                </button>

                <label
                  htmlFor="visitor-photo-upload"
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-400 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-700"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload Image</span>
                  <input
                    id="visitor-photo-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            )}
          </fieldset>

          <button
            type="submit"
            disabled={isSubmitting}
            className="vms-btn inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-blue-700 px-5 py-3 text-base font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSubmitting ? 'Submitting Registration…' : 'Submit Visit Request'}
          </button>
        </form>
      </section>
    </main>
  );
}
