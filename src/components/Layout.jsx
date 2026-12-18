import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Contrast,
  Flame,
  Globe,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Settings,
  Sun,
  Type,
  WifiOff,
  X,
} from 'lucide-react';
import { t } from '../utils/i18n';
import { resolveDisplayName } from '../services/auth';

function getNavLinks(session) {
  if (session?.signedIn && session.role === 'resident') {
    return [
      { to: '/', label: 'Home', end: true },
      { to: '/resident', label: 'My Dashboard', end: true },
      { to: '/shelters', label: 'Shelters' },
    ];
  }
  if (session?.signedIn && session.role === 'volunteer') {
    return [
      { to: '/', label: 'Home', end: true },
      { to: '/volunteer', label: 'Volunteer Dashboard', end: true },
      { to: '/shelters', label: 'Shelters' },
    ];
  }
  return [
    { to: '/', label: 'Home', end: true },
    { to: '/resident/start', label: "I'm a resident" },
    { to: '/volunteer/start', label: "I'm a volunteer" },
  ];
}

export default function Layout({
  location,
  onChangeLocation,
  session,
  onLogout,
  largerText,
  fontSizeMode = 'default',
  onToggleLargerText,
  highContrast = false,
  onToggleHighContrast,
  lang = 'en',
  onToggleLanguage,
  theme,
  onToggleTheme,
  children,
}) {
  const routerLocation = useLocation();
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const settingsRef = useRef(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setSettingsOpen(false);
  }, [routerLocation.pathname, routerLocation.hash]);

  useEffect(() => {
    if (!settingsOpen) return undefined;
    const handleClickOutside = (event) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target)) {
        setSettingsOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [settingsOpen]);

  const cityLabel = location?.shortName || location?.displayName || 'Set US city';
  const fullCityLabel = location?.displayName || cityLabel;
  const isLight = theme === 'light';
  const navLinks = getNavLinks(session);
  const displayName = session?.signedIn
    ? resolveDisplayName(session.name, session.email)
    : '';
  const userInitial = displayName ? displayName.charAt(0).toUpperCase() : null;

  const isLinkActive = (item) => {
    const [targetPath, targetHash] = item.to.split('#');
    if (targetHash) {
      return routerLocation.pathname === targetPath && routerLocation.hash === `#${targetHash}`;
    }
    if (item.end) {
      return routerLocation.pathname === targetPath && !routerLocation.hash;
    }
    return routerLocation.pathname === targetPath;
  };

  return (
    <div className="min-h-screen overflow-x-clip flex flex-col bg-canvas porch-ambient text-ink">
      {/* Clean Single-Row Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-edge/70 bg-surface/75 backdrop-blur-md backdrop-saturate-150 wc-surface-card">
        <div className="mx-auto max-w-7xl px-3 py-2.5 sm:px-6 xl:px-8">
          <div className="flex items-center justify-between gap-2 flex-nowrap">
            {/* Left: Logo + WarmCheck name ONLY */}
            <NavLink
              to="/"
              className="wc-nav-link flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl pr-1 transition hover:opacity-90"
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-accent-text ring-1 ring-amber-500/50"
                aria-hidden="true"
              >
                <Flame className="h-5 w-5" />
              </span>
              <span className="font-display text-lg font-extrabold tracking-tight text-ink whitespace-nowrap sm:text-xl">
                WarmCheck
              </span>
            </NavLink>

            {/* Center/Right: Simple Text Navigation Links (Desktop & Tablet >= 768px) */}
            <nav
              aria-label="Primary navigation"
              className="wc-nav-wrapper hidden md:flex items-center gap-5 lg:gap-7"
            >
              {navLinks.map((item) => {
                const active = isLinkActive(item);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={`wc-nav-link inline-flex min-h-[44px] shrink-0 items-center rounded-t-lg border-b-2 px-1.5 py-1.5 text-base font-bold whitespace-nowrap transition-colors ${
                      active
                        ? 'border-amber-400 text-accent-text'
                        : 'border-transparent text-ink-muted hover:border-edge hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>

            {/* Right End: Location Chip + User/Settings Menu + Mobile Hamburger */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={onChangeLocation}
                aria-label={`Change city from ${fullCityLabel}`}
                title={fullCityLabel}
                className="inline-flex min-h-[44px] max-w-[130px] sm:max-w-[190px] items-center gap-1.5 rounded-xl border border-edge bg-surface px-2.5 py-1.5 text-sm font-bold text-ink hover:border-amber-500"
              >
                <MapPin className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span className="truncate">{cityLabel}</span>
              </button>

              {/* Settings / User Avatar Menu */}
              <div ref={settingsRef} className="relative">
                <button
                  type="button"
                  onClick={() => setSettingsOpen((prev) => !prev)}
                  aria-expanded={settingsOpen}
                  aria-haspopup="menu"
                  aria-label="User settings and preferences"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-edge bg-surface px-2.5 text-sm font-extrabold text-ink hover:border-amber-500 hover:bg-surface-hover"
                >
                  {userInitial ? (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-sm font-extrabold text-slate-950">
                      {userInitial}
                    </span>
                  ) : (
                    <Settings className="h-5 w-5 text-ink" aria-hidden="true" />
                  )}
                </button>

                {settingsOpen && (
                  <div
                    role="menu"
                    aria-label="Settings and account menu"
                    className="absolute right-0 mt-2 w-64 rounded-2xl border-2 border-edge bg-surface p-2.5 shadow-2xl space-y-1.5 z-50"
                  >
                    {session?.signedIn && (
                      <div className="border-b border-edge-subtle px-2.5 pb-2 mb-1">
                        <p className="truncate text-sm font-extrabold text-ink" title={displayName}>
                          {displayName}
                        </p>
                        <p className="text-xs font-bold capitalize text-ink-muted">
                          {session.role} account
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={onToggleTheme}
                      className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold text-ink hover:bg-surface-hover"
                    >
                      <span className="inline-flex items-center gap-2">
                        {isLight ? (
                          <Moon className="h-4 w-4 text-sky-700" aria-hidden="true" />
                        ) : (
                          <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
                        )}
                        <span>Theme</span>
                      </span>
                      <span className="text-accent-text">{isLight ? 'Light' : 'Dark'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={onToggleLargerText}
                      className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold text-ink hover:bg-surface-hover"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Type className="h-4 w-4" aria-hidden="true" />
                        <span>Text size</span>
                      </span>
                      <span className="text-accent-text">
                        {fontSizeMode === 'xlarge'
                          ? 'Extra Large'
                          : largerText
                            ? 'Large'
                            : 'Default'}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={onToggleHighContrast}
                      className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold text-ink hover:bg-surface-hover"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Contrast className="h-4 w-4" aria-hidden="true" />
                        <span>High contrast</span>
                      </span>
                      <span className="text-accent-text">{highContrast ? 'On' : 'Off'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={onToggleLanguage}
                      className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold text-ink hover:bg-surface-hover"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Globe className="h-4 w-4" aria-hidden="true" />
                        <span>Language</span>
                      </span>
                      <span className="text-accent-text">{lang === 'es' ? 'Español' : 'English'}</span>
                    </button>

                    {session?.signedIn && onLogout && (
                      <div className="border-t border-edge-subtle pt-1.5 mt-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setSettingsOpen(false);
                            onLogout();
                          }}
                          className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-extrabold text-red-600 hover:bg-red-500/10"
                        >
                          <LogOut className="h-4 w-4" aria-hidden="true" />
                          <span>Logout</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Mobile Hamburger Toggle (< 768px) */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-edge bg-surface text-ink hover:border-amber-500 md:hidden"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Hamburger Menu Links (< 768px) */}
          {mobileMenuOpen && (
            <nav
              aria-label="Mobile navigation"
              className="wc-nav-wrapper mt-2.5 flex flex-col gap-1 border-t border-edge-subtle pt-2.5 md:hidden"
            >
              {navLinks.map((item) => {
                const active = isLinkActive(item);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`wc-nav-link flex min-h-[44px] items-center rounded-t-lg border-b-2 px-3 py-2 text-base font-bold transition-colors ${
                      active
                        ? 'border-amber-400 text-accent-text'
                        : 'border-transparent text-ink hover:bg-surface-hover'
                    }`}
                  >
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 pb-10 sm:px-6 md:py-5 xl:px-8 xl:py-4">
        {!isOnline && (
          <div
            role="status"
            className={`mb-4 flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-base font-bold ${
              isLight
                ? 'border-amber-700 bg-amber-50 text-amber-950'
                : 'border-amber-400 bg-amber-950/60 text-amber-100'
            }`}
          >
            <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t(lang, 'offlineBanner')}</span>
          </div>
        )}
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-edge-subtle bg-canvas/90 py-4 text-sm text-ink-muted wc-surface-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 xl:px-8">
          <p>{t(lang, 'footerTagline')}</p>
          <p>{t(lang, 'footerSafetyNote')}</p>
        </div>
      </footer>
    </div>
  );
}
