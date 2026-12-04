import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, ShieldCheck } from 'lucide-react';
import { getDashboardPath, useAuth } from '../context/AuthContext';

const ROLE_LABELS = {
  ADMIN: 'Admin Console',
  STAFF: 'Staff Portal',
  SECURITY: 'Gate Scanner',
};

const supportsNativePopover =
  typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const headerRef = useRef(null);
  const innerRef = useRef(null);
  const menuRef = useRef(null);

  const [isWide, setIsWide] = useState(true);
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const fallbackOpenRef = useRef(false);
  const lastWideWidthRef = useRef(0);
  const isWideRef = useRef(true);

  const setFallbackMenuOpen = useCallback((open) => {
    fallbackOpenRef.current = open;
    setFallbackOpen(open);
  }, []);

  const closeMenu = useCallback(() => {
    const menu = menuRef.current;
    if (!menu) return;
    if (supportsNativePopover && menu.matches(':popover-open')) {
      menu.hidePopover();
    }
    setFallbackMenuOpen(false);
  }, [setFallbackMenuOpen]);

  const syncLayout = useCallback(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return;

    const headerWidth = header.clientWidth;
    if (!isWideRef.current && headerWidth <= lastWideWidthRef.current) {
      return;
    }

    const wasOpen = supportsNativePopover
      ? menu.matches(':popover-open')
      : fallbackOpenRef.current;

    header.classList.add('is-measuring', 'is-wide');
    menu.removeAttribute('popover');

    const fits = inner.scrollWidth <= inner.clientWidth;
    lastWideWidthRef.current = fits ? 0 : headerWidth;
    isWideRef.current = fits;

    if (fits) {
      menu.removeAttribute('popover');
      setFallbackMenuOpen(false);
    } else {
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      if (wasOpen) {
        if (supportsNativePopover) {
          menu.showPopover();
        } else {
          setFallbackMenuOpen(true);
        }
      }
    }

    setIsWide(fits);
    requestAnimationFrame(() => {
      header.classList.remove('is-measuring');
    });
  }, [setFallbackMenuOpen]);

  useEffect(() => {
    syncLayout();
    const header = headerRef.current;
    const menu = menuRef.current;
    if (!header || !menu || typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(() => {
      syncLayout();
    });
    observer.observe(header);
    observer.observe(menu);

    return () => observer.disconnect();
  }, [syncLayout, isAuthenticated, user?.role]);

  useEffect(() => {
    closeMenu();
  }, [location.pathname, closeMenu]);

  const handleFallbackToggle = () => {
    if (!supportsNativePopover) {
      setFallbackMenuOpen(!fallbackOpenRef.current);
    }
  };

  const handleLogout = () => {
    closeMenu();
    logout();
    navigate('/login');
  };

  const dashboardPath = user ? getDashboardPath(user.role) : '/';

  return (
    <header
      ref={headerRef}
      className={`site-header${isWide ? ' is-wide' : ''}`}
    >
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <div ref={innerRef} className="header-inner">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 no-underline"
        >
          <ShieldCheck className="h-6 w-6 text-blue-700" aria-hidden="true" />
          <span>Campus VMS</span>
        </Link>

        <nav className="site-nav" aria-label="Primary">
          <button
            type="button"
            className="menu-button inline-flex items-center gap-2 rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
            {...{ popovertarget: 'site-menu', popovertargetaction: 'toggle' }}
            aria-controls="site-menu"
            aria-expanded={!supportsNativePopover && !isWide ? String(fallbackOpen) : undefined}
            onClick={handleFallbackToggle}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>Menu</span>
          </button>

          <ul
            ref={menuRef}
            id="site-menu"
            className={`site-menu${!isWide && fallbackOpen ? ' popover-fallback-open' : ''}`}
          >
            <li>
              <NavLink to="/" end className="nav-link" onClick={closeMenu}>
                Home
              </NavLink>
            </li>
            <li>
              <NavLink to="/register" className="nav-link" onClick={closeMenu}>
                Register Visit
              </NavLink>
            </li>

            {!isAuthenticated ? (
              <li>
                <NavLink to="/login" className="nav-link" onClick={closeMenu}>
                  Staff &amp; Admin Login
                </NavLink>
              </li>
            ) : (
              <>
                <li>
                  <NavLink to={dashboardPath} className="nav-link" onClick={closeMenu}>
                    {ROLE_LABELS[user.role] || 'Dashboard'}
                  </NavLink>
                </li>
                <li className="px-2 py-1 text-sm text-slate-700">
                  <span className="font-semibold text-slate-900">{user.name}</span>{' '}
                  <span className="rounded-md bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-800">
                    {user.role}
                  </span>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </li>
              </>
            )}
          </ul>
        </nav>
      </div>
    </header>
  );
}
