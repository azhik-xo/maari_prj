import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, KeyRound, LockKeyhole } from 'lucide-react';
import { getDashboardPath, useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { role: 'ADMIN', label: 'Admin', email: 'admin@campus.edu', password: 'Admin@123' },
  { role: 'STAFF', label: 'Staff / Faculty', email: 'staff@campus.edu', password: 'Staff@123' },
  { role: 'SECURITY', label: 'Security Gate', email: 'security@campus.edu', password: 'Security@123' },
];

function validateField(name, value, inputEl) {
  if (name === 'email') {
    if (!value.trim()) {
      return 'Enter your campus email address.';
    }
    if (inputEl && !inputEl.validity.valid) {
      return 'Enter an email address in the format name@campus.edu.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
      return 'Enter an email address in the format name@campus.edu.';
    }
  }

  if (name === 'password') {
    if (!value) {
      return 'Enter your password.';
    }
  }

  return '';
}

export default function Login() {
  const { isAuthenticated, user, login, loading } = useAuth();
  const navigate = useNavigate();

  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const announceTimerRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [dirty, setDirty] = useState({ email: false, password: false });
  const [errors, setErrors] = useState({ email: '', password: '' });
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  useEffect(() => {
    return () => {
      if (announceTimerRef.current) {
        clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  if (!loading && isAuthenticated) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  const announceLater = (label, message) => {
    if (announceTimerRef.current) {
      clearTimeout(announceTimerRef.current);
    }
    setLiveAnnouncement('');
    if (!message) return;
    announceTimerRef.current = setTimeout(() => {
      setLiveAnnouncement(`${label}: ${message}`);
    }, 450);
  };

  const handleFieldChange = (field, value, ref) => {
    if (field === 'email') setEmail(value);
    if (field === 'password') setPassword(value);

    setDirty((prev) => ({ ...prev, [field]: true }));
    setApiError('');

    if (errors[field]) {
      const nextErr = validateField(field, value, ref.current);
      if (!nextErr) {
        setErrors((prev) => ({ ...prev, [field]: '' }));
        setLiveAnnouncement('');
      }
    }
  };

  const handleFieldBlur = (field, value, ref, label) => {
    if (!dirty[field]) return;
    const msg = validateField(field, value, ref.current);
    setErrors((prev) => ({ ...prev, [field]: msg }));
    if (msg) {
      announceLater(label, msg);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');

    const currentEmail = emailRef.current?.value ?? email;
    const currentPassword = passwordRef.current?.value ?? password;
    if (currentEmail !== email) setEmail(currentEmail);
    if (currentPassword !== password) setPassword(currentPassword);

    const emailErr = validateField('email', currentEmail, emailRef.current);
    const passwordErr = validateField('password', currentPassword, passwordRef.current);

    if (emailErr || passwordErr) {
      setDirty({ email: true, password: true });
      setErrors({ email: emailErr, password: passwordErr });
      if (emailErr) {
        emailRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const signedInUser = await login(currentEmail.trim(), currentPassword);
      navigate(getDashboardPath(signedInUser.role), { replace: true });
    } catch (err) {
      const message =
        err.response?.data?.message || 'Unable to sign in. Check your credentials and try again.';
      setApiError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillDemoAccount = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setDirty({ email: true, password: true });
    setErrors({ email: '', password: '' });
    setApiError('');
    setLiveAnnouncement(`Filled demo credentials for ${account.label}.`);
  };

  const emailDescribedBy = errors.email ? 'email-hint email-error' : 'email-hint';

  return (
    <main id="main" className="mx-auto max-w-lg px-4 py-8 sm:py-12">
      <div className="visually-hidden" aria-live="polite">
        {liveAnnouncement}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
            <LockKeyhole className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 id="main-content" tabIndex={-1} className="text-2xl font-bold text-slate-900">
              Sign in to Campus VMS
            </h1>
            <p className="text-sm text-slate-700">
              Admin, Staff, and Security Gatekeeper portal access
            </p>
          </div>
        </div>

        {apiError && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3.5 text-sm font-medium text-red-900"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <span>{apiError}</span>
          </div>
        )}

        <form className="mt-6 space-y-5" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="email" className="block text-sm font-semibold text-slate-900">
              Email address <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <span id="email-hint" className="mt-0.5 mb-1.5 block text-xs text-slate-600">
              Format: name@campus.edu
            </span>
            <input
              ref={emailRef}
              id="email"
              name="email"
              type="email"
              value={email}
              autoComplete="username"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              enterKeyHint="next"
              required
              aria-invalid={errors.email ? 'true' : 'false'}
              aria-describedby={emailDescribedBy}
              onChange={(e) => handleFieldChange('email', e.target.value, emailRef)}
              onBlur={() => handleFieldBlur('email', email, emailRef, 'Email address')}
              className={`vms-input${errors.email ? ' user-invalid-fallback' : ''}`}
            />
            {errors.email && (
              <p
                id="email-error"
                className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.email}</span>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-slate-900">
              Password <span aria-hidden="true" className="text-red-700">*</span>
            </label>
            <div className="relative">
              <input
                ref={passwordRef}
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                aria-invalid={errors.password ? 'true' : 'false'}
                aria-describedby={errors.password ? 'password-error' : undefined}
                onChange={(e) => handleFieldChange('password', e.target.value, passwordRef)}
                onBlur={() => handleFieldBlur('password', password, passwordRef, 'Password')}
                className={`vms-input pr-12${errors.password ? ' user-invalid-fallback' : ''}`}
              />
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-describedby="toggle-password-note"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-1 right-1 inline-flex min-w-[44px] items-center justify-center rounded-md px-2 text-slate-700 hover:bg-slate-100"
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Eye className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
              <span id="toggle-password-note" className="visually-hidden">
                Warning: this will display your password on the screen.
              </span>
            </div>
            {errors.password && (
              <p
                id="password-error"
                className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-red-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.password}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="vms-btn inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-blue-700 px-5 py-3 text-base font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSubmitting ? 'Signing In…' : 'Sign In'}
          </button>
        </form>
      </section>

      <section
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        aria-labelledby="demo-accounts-heading"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-slate-700" aria-hidden="true" />
          <h2 id="demo-accounts-heading" className="text-base font-bold text-slate-900">
            Seeded Demo Accounts (Phase 1)
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Select an account below to populate the sign-in form and test role-based redirection.
        </p>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.role}
              type="button"
              onClick={() => fillDemoAccount(account)}
              className="flex min-h-12 flex-col items-start rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100"
            >
              <span className="text-xs font-bold text-blue-800">{account.label}</span>
              <span className="text-xs text-slate-700">{account.email}</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
