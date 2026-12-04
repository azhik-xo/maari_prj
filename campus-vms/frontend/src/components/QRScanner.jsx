import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertCircle, Camera, CameraOff, QrCode, Search } from 'lucide-react';

export default function QRScanner({ onScanCode, isSubmitting = false, active = true }) {
  const rawId = useId().replace(/:/g, '');
  const readerId = `gate-qr-reader-${rawId}`;

  const scannerRef = useRef(null);
  const lastScanRef = useRef({ code: '', timestamp: 0 });
  const submittingRef = useRef(isSubmitting);
  const onScanCodeRef = useRef(onScanCode);

  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState('');

  useEffect(() => {
    submittingRef.current = isSubmitting;
  }, [isSubmitting]);

  useEffect(() => {
    onScanCodeRef.current = onScanCode;
  }, [onScanCode]);

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) {
      setCameraRunning(false);
      return;
    }

    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch (_err) {
      // Ignore stop errors if stream was already closed by browser.
    }

    try {
      instance.clear();
    } catch (_err) {
      // Ignore DOM clear errors on unmount.
    }

    scannerRef.current = null;
    setCameraRunning(false);
  }, []);

  useEffect(() => {
    if (!active) {
      stopScanner();
    }
  }, [active, stopScanner]);

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, [stopScanner]);

  const handleDecoded = useCallback((decodedText) => {
    const code = String(decodedText || '').trim();
    if (!code || submittingRef.current) return;

    const now = Date.now();
    if (
      lastScanRef.current.code === code &&
      now - lastScanRef.current.timestamp < 3000
    ) {
      return;
    }

    lastScanRef.current = { code, timestamp: now };
    onScanCodeRef.current(code);
  }, []);

  const startScanner = async () => {
    setCameraError('');
    setCameraBusy(true);

    try {
      await stopScanner();
      const scanner = new Html5Qrcode(readerId);
      scannerRef.current = scanner;

      const scanConfig = {
        fps: 10,
        qrbox: { width: 220, height: 220 },
      };

      try {
        await scanner.start(
          { facingMode: 'environment' },
          scanConfig,
          handleDecoded,
          () => {}
        );
      } catch (_envErr) {
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras || cameras.length === 0) {
          throw new Error('No camera device was detected.');
        }
        await scanner.start(cameras[0].id, scanConfig, handleDecoded, () => {});
      }

      setCameraRunning(true);
    } catch (err) {
      await stopScanner();
      setCameraError(
        err?.message ||
          'Unable to access camera. Allow camera permission or use Manual Pass Lookup below.'
      );
    } finally {
      setCameraBusy(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) {
      setManualError('Enter a Pass ID or QR token to verify.');
      return;
    }

    setManualError('');
    await onScanCode(trimmed);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-slate-50 p-5" aria-labelledby="camera-scanner-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <h2 id="camera-scanner-heading" className="text-base font-bold text-slate-900">
              Camera QR Scanner
            </h2>
          </div>

          {cameraRunning ? (
            <button
              type="button"
              onClick={stopScanner}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-900 hover:bg-red-100"
            >
              <CameraOff className="h-4 w-4" aria-hidden="true" />
              <span>Stop Camera</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={cameraBusy}
              onClick={startScanner}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>{cameraBusy ? 'Starting Camera…' : 'Start Camera Scanner'}</span>
            </button>
          )}
        </div>

        <p className="mt-2 text-xs text-slate-600">
          Point the gate webcam at a visitor&apos;s approved digital badge QR code for automatic check-in or check-out.
        </p>

        {cameraError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{cameraError}</span>
          </div>
        )}

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-300 bg-slate-900">
          <div id={readerId} className="min-h-[260px] w-full" />
          {!cameraRunning && (
            <div className="flex min-h-[260px] flex-col items-center justify-center p-6 text-center text-slate-200">
              <Camera className="h-10 w-10 text-slate-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium">Camera preview is paused</p>
              <p className="mt-1 text-xs text-slate-400">
                Click &ldquo;Start Camera Scanner&rdquo; or use Manual Pass Lookup.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="manual-scan-heading">
        <div className="flex items-center gap-2">
          <Search className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <h2 id="manual-scan-heading" className="text-base font-bold text-slate-900">
            Manual Pass ID / QR Token Fallback
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Use when testing without a camera or if a visitor&apos;s phone screen cannot be scanned.
        </p>

        <form className="mt-5 space-y-4" onSubmit={handleManualSubmit} noValidate>
          <div>
            <label htmlFor="manual-pass-code" className="block text-sm font-semibold text-slate-900">
              Pass ID or QR Token <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <span id="manual-pass-hint" className="mt-0.5 mb-1.5 block text-xs text-slate-600">
              Format: VMS-2026-1234 or full QR token
            </span>
            <input
              id="manual-pass-code"
              name="manualCode"
              type="text"
              value={manualCode}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="characters"
              enterKeyHint="search"
              required
              aria-invalid={manualError ? 'true' : 'false'}
              aria-describedby={manualError ? 'manual-pass-hint manual-pass-error' : 'manual-pass-hint'}
              onChange={(e) => {
                setManualCode(e.target.value);
                if (manualError && e.target.value.trim()) setManualError('');
              }}
              className={`vms-input${manualError ? ' user-invalid-fallback' : ''}`}
            />
            {manualError && (
              <p id="manual-pass-error" className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{manualError}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="vms-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-70"
          >
            <QrCode className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Verifying Pass…' : 'Verify & Scan Pass'}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
