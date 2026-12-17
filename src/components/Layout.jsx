import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Home,
  UserCheck,
  ShieldAlert,
  Building2,
  Flame,
  MapPin,
  Type,
  Sun,
  Moon,
  Contrast,
  Globe,
  WifiOff,
} from 'lucide-react';
import { t } from '../utils/i18n';

const NAV_ITEMS = [
  { to: '/', labelKey: 'navHome', icon: Home, end: true },
  { to: '/resident', labelKey: 'navResident', icon: UserCheck },
  { to: '/volunteer', labelKey: 'navVolunteer', icon: ShieldAlert },
  { to: '/shelters', labelKey: 'navShelters', icon: Building2 },
];

export default function Layout({
  location,
  onChangeLocation,
  onSwitchRole,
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
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );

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

  const cityLabel = location?.shortName || location?.displayName || 'Your location';
  const fullCityLabel = location?.displayName || cityLabel;
  const isLight = theme === 'light';
  const textSizeBadge =
    fontSizeMode === 'xlarge' ? 'XL' : fontSizeMode === 'large' ? 'L' : 'A';

  return (
    <div className="min-h-screen overflow-x-clip flex flex-col bg-canvas porch-ambient text-ink">
      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-40 border-b border-edge/70 bg-surface/65 backdrop-blur-md backdrop-saturate-150 wc-surface-card">
        <div className="mx-auto max-w-7xl px-3 py-2 sm:px-6 xl:px-8">
          <div className="flex items-center justify-between gap-2 xl:gap-3">
            {/* Brand */}
            <NavLink
              to="/"
              className="flex min-h-[48px] shrink-0 items-center gap-2.5 rounded-xl pr-1 text-left transition hover:opacity-90"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-accent-text ring-1 ring-amber-500/50 shadow-porch"
                aria-hidden="true"
              >
                <Flame className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <span className="block font-display text-lg font-extrabold tracking-tight text-ink sm:text-xl">
                  WarmCheck
                </span>
                <span className="hidden text-xs font-bold text-ink-muted leading-tight sm:block">
                  {t(lang, 'brandSubtitle')}
                </span>
              </div>
            </NavLink>

            {/* Laptop single-row nav links (1280px+) */}
            <nav aria-label="Primary navigation" className="hidden xl:flex items-center gap-1.5">
              {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl px-3.5 py-2 text-base font-bold ${
                      isActive
                        ? 'bg-amber-400 text-slate-950 shadow-porch'
                        : 'text-ink-muted hover:bg-surface-alt hover:text-ink'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{t(lang, labelKey)}</span>
                </NavLink>
              ))}
            </nav>

            {/* Top-right controls: Location + Text Size + Contrast + Language + Dark/Light */}
            <div className="flex items-center gap-1 sm:gap-1.5">
              {/* Location button on sm+ (640px+); on <640px shown cleanly in compact strip below */}
              <button
                type="button"
                onClick={onChangeLocation}
                aria-label={`Change location from ${fullCityLabel}`}
                className="wc-btn hidden sm:inline-flex min-h-[48px] min-w-0 max-w-[185px] xl:max-w-[165px] items-center gap-1.5 rounded-xl border border-edge bg-surface px-2.5 py-2 text-left hover:border-amber-500"
              >
                <MapPin className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span className="truncate text-sm font-bold text-ink">
                  <span className="xl:hidden">{fullCityLabel}</span>
                  <span className="hidden xl:inline">{cityLabel}</span>
                </span>
                <span className="shrink-0 text-sm font-extrabold text-accent-text underline underline-offset-2">
                  {t(lang, 'changeLocation')}
                </span>
              </button>

              {/* 3-step Text size toggle (Default -> Large -> Extra Large) */}
              <button
                type="button"
                onClick={onToggleLargerText}
                aria-pressed={largerText}
                aria-label={`Text size: ${fontSizeMode}`}
                title={`Text size: ${fontSizeMode} (tap to cycle 16px / 19px / 22px)`}
                className={`wc-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-extrabold sm:text-sm ${
                  largerText
                    ? 'border-amber-500 bg-amber-400 text-slate-950'
                    : 'border-edge bg-surface text-ink hover:bg-surface-alt'
                }`}
              >
                <Type className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden="true" />
                <span>{textSizeBadge}</span>
              </button>

              {/* High Contrast toggle */}
              {onToggleHighContrast && (
                <button
                  type="button"
                  onClick={onToggleHighContrast}
                  aria-pressed={highContrast}
                  aria-label={`High contrast: ${highContrast ? 'On' : 'Off'}`}
                  title={`High contrast: ${highContrast ? 'On' : 'Off'}`}
                  className={`wc-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl border px-2 py-2 text-sm font-extrabold ${
                    highContrast
                      ? 'border-amber-500 bg-amber-400 text-slate-950'
                      : 'border-edge bg-surface text-ink hover:bg-surface-alt'
                  }`}
                >
                  <Contrast className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden="true" />
                  <span className="hidden 2xl:inline">{t(lang, 'highContrast')}</span>
                </button>
              )}

              {/* Language EN/ES toggle */}
              {onToggleLanguage && (
                <button
                  type="button"
                  onClick={onToggleLanguage}
                  aria-pressed={lang === 'es'}
                  aria-label={lang === 'es' ? 'Switch to English' : 'Cambiar a Español'}
                  title={lang === 'es' ? 'English' : 'Español'}
                  className={`wc-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-extrabold sm:text-sm ${
                    lang === 'es'
                      ? 'border-amber-500 bg-amber-400 text-slate-950'
                      : 'border-edge bg-surface text-ink hover:bg-surface-alt'
                  }`}
                >
                  <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{lang.toUpperCase()}</span>
                </button>
              )}

              {/* Dark / Light theme toggle */}
              <button
                type="button"
                onClick={onToggleTheme}
                aria-pressed={isLight}
                aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
                title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
                className="wc-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl border border-edge bg-surface px-2.5 py-2 text-sm font-extrabold text-ink hover:bg-surface-alt xl:px-3"
              >
                {isLight ? (
                  <>
                    <Moon className="h-5 w-5 shrink-0 text-sky-700" aria-hidden="true" />
                    <span className="hidden xl:inline">{t(lang, 'darkMode')}</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="hidden xl:inline">{t(lang, 'lightMode')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Phone (<640px) dedicated Location + Change strip so full city + Change fits at 360px */}
          <div className="mt-2 sm:hidden">
            <button
              type="button"
              onClick={onChangeLocation}
              aria-label={`Change location from ${fullCityLabel}`}
              className="wc-btn flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-edge bg-surface px-3.5 py-2 text-left"
            >
              <span className="flex min-w-0 items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span className="truncate text-base font-bold text-ink">{fullCityLabel}</span>
              </span>
              <span className="shrink-0 text-base font-extrabold text-accent-text underline underline-offset-2">
                {t(lang, 'changeLocation')}
              </span>
            </button>
          </div>

          {/* Tablet top navigation bar (768px to 1279px) */}
          <nav
            aria-label="Tablet navigation"
            className="mt-2 hidden items-center gap-2 border-t border-edge-subtle pt-2 md:flex xl:hidden"
          >
            {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `wc-btn inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-base font-bold ${
                    isActive
                      ? 'bg-amber-400 text-slate-950 shadow-porch'
                      : 'text-ink-muted hover:bg-surface-alt hover:text-ink'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t(lang, labelKey)}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      {/* Main content area */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 pb-28 sm:px-6 md:py-5 md:pb-10 xl:px-8 xl:py-4">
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

      {/* Footer on tablet/laptop */}
      <footer className="hidden md:block border-t border-edge-subtle bg-canvas/90 py-4 text-sm text-ink-muted wc-surface-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 xl:px-8">
          <p>{t(lang, 'footerTagline')}</p>
          <div className="flex flex-wrap items-center gap-4">
            {onSwitchRole && (
              <button
                type="button"
                onClick={onSwitchRole}
                className="font-bold text-accent-text underline underline-offset-2 hover:opacity-85"
              >
                Switch role
              </button>
            )}
            <p>{t(lang, 'footerDemoNote')}</p>
          </div>
        </div>
      </footer>

      {/* Bottom tab bar on phones (< 768px) — always shows icon and text */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed bottom-0 inset-x-0 z-50 border-t border-edge/70 bg-surface/75 backdrop-blur-md backdrop-saturate-150 md:hidden wc-surface-card"
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-bold transition ${
                  isActive
                    ? 'bg-amber-500/15 text-accent-text border-t-2 border-amber-500'
                    : 'text-ink-muted hover:bg-surface-alt hover:text-ink border-t-2 border-transparent'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">{t(lang, labelKey)}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
