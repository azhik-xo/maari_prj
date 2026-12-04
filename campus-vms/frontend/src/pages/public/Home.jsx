import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, QrCode, Search, ShieldAlert, UserCheck, Users } from 'lucide-react';
import { getDashboardPath, useAuth } from '../../context/AuthContext';

const ROLE_MODULES = [
  {
    title: 'Visitor Self-Registration',
    badge: 'Phase 2 Active',
    description:
      'Public registration with staff host selection, optional selfie capture, and live digital QR pass.',
    icon: QrCode,
  },
  {
    title: 'Staff & Faculty Hosts',
    badge: 'Phase 2 Active',
    description:
      'Review incoming visitor requests, approve or reject passes in real time, and track visit status.',
    icon: UserCheck,
  },
  {
    title: 'Security Gatekeeper',
    badge: 'Phase 3 Active',
    description:
      'Walk-in registration with ID OCR, QR pass check-in/check-out scanning, and live campus overstay monitoring.',
    icon: ShieldAlert,
  },
  {
    title: 'Principal & Admin Oversight',
    badge: 'Phase 4 Active',
    description:
      'Analytics dashboard, user account management, visitor blacklist enforcement, and CSV log exports.',
    icon: Users,
  },
];

export default function Home() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [passLookup, setPassLookup] = useState('');

  const handlePassLookup = (e) => {
    e.preventDefault();
    const trimmed = passLookup.trim();
    if (!trimmed) return;
    navigate(`/pass/${encodeURIComponent(trimmed)}`);
  };

  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <p className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800">
          All Phases Live &bull; Visitor Registration, Staff Approvals, Gate Scanner &amp; Admin Analytics
        </p>

        <h1
          id="main-content"
          tabIndex={-1}
          className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl"
        >
          Automated Campus Visitor Management System
        </h1>

        <p className="mt-4 max-w-2xl text-base text-slate-700 sm:text-lg">
          Replace manual paper gate logbooks with online visitor registration, host approvals,
          digital QR passes, and real-time campus check-in/check-out tracking.
        </p>

        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            to="/register"
            className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-base font-semibold text-white no-underline hover:bg-blue-800"
          >
            <QrCode className="h-5 w-5" aria-hidden="true" />
            <span>Register as Visitor</span>
          </Link>

          {isAuthenticated ? (
            <Link
              to={getDashboardPath(user.role)}
              className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-slate-400 bg-white px-6 py-3 text-base font-semibold text-slate-900 no-underline hover:bg-slate-100"
            >
              <span>Go to Your Dashboard</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          ) : (
            <Link
              to="/login"
              className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-slate-400 bg-white px-6 py-3 text-base font-semibold text-slate-900 no-underline hover:bg-slate-100"
            >
              <span>Staff &amp; Admin Sign In</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          )}
        </div>

        <search className="mt-8 border-t border-slate-200 pt-6">
          <form onSubmit={handlePassLookup} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 sm:max-w-sm">
              <label htmlFor="pass-lookup" className="mb-1 block text-sm font-semibold text-slate-900">
                Already registered? Check your pass status
              </label>
              <input
                id="pass-lookup"
                name="passLookup"
                type="search"
                value={passLookup}
                onChange={(e) => setPassLookup(e.target.value)}
                placeholder="Enter Pass ID (e.g. VMS-2026-1234)"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="characters"
                enterKeyHint="search"
                className="vms-input"
              />
            </div>
            <button
              type="submit"
              className="vms-btn inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-slate-400 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>View Digital Pass</span>
            </button>
          </form>
        </search>
      </section>

      <section className="mt-10" aria-labelledby="modules-heading">
        <h2 id="modules-heading" className="text-xl font-bold text-slate-900 sm:text-2xl">
          System Portals &amp; Rollout
        </h2>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {ROLE_MODULES.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="inline-flex rounded-lg bg-blue-50 p-2.5 text-blue-700">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {item.badge}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-700">{item.description}</p>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
