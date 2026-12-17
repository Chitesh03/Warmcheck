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
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/resident', label: 'Resident', icon: UserCheck },
  { to: '/volunteer', label: 'Volunteer', icon: ShieldAlert },
  { to: '/shelters', label: 'Shelters', icon: Building2 },
];

export default function Layout({
  location,
  onChangeLocation,
  largerText,
  onToggleLargerText,
  theme,
  onToggleTheme,
  children,
}) {
  const cityLabel = location?.shortName || location?.displayName || 'Your location';
  const fullCityLabel = location?.displayName || cityLabel;
  const isLight = theme === 'light';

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
                  Cold-Snap Check-In Across the USA
                </span>
              </div>
            </NavLink>

            {/* Laptop single-row nav links (1280px+) */}
            <nav aria-label="Primary navigation" className="hidden xl:flex items-center gap-1.5">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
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
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>

            {/* Top-right controls: Location + Larger text + Dark/Light toggle */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Location button on sm+ (640px+); on <640px shown cleanly in compact strip below */}
              <button
                type="button"
                onClick={onChangeLocation}
                aria-label={`Change location from ${fullCityLabel}`}
                className="wc-btn hidden sm:inline-flex min-h-[48px] min-w-0 max-w-[200px] xl:max-w-[175px] items-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-2 text-left hover:border-amber-500"
              >
                <MapPin className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span className="truncate text-sm font-bold text-ink xl:text-sm">
                  <span className="xl:hidden">{fullCityLabel}</span>
                  <span className="hidden xl:inline">{cityLabel}</span>
                </span>
                <span className="shrink-0 text-sm font-extrabold text-accent-text underline underline-offset-2">
                  Change
                </span>
              </button>

              {/* Larger text toggle */}
              <button
                type="button"
                onClick={onToggleLargerText}
                aria-pressed={largerText}
                aria-label={`Larger text: ${largerText ? 'On' : 'Off'}`}
                title={`Larger text: ${largerText ? 'On' : 'Off'}`}
                className={`wc-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-sm font-extrabold xl:px-3 ${
                  largerText
                    ? 'border-amber-500 bg-amber-400 text-slate-950'
                    : 'border-edge bg-surface text-ink hover:bg-surface-alt'
                }`}
              >
                <Type className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">Larger text</span>
              </button>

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
                    <span className="hidden xl:inline">Dark</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="hidden xl:inline">Light</span>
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
                Change
              </span>
            </button>
          </div>

          {/* Tablet top navigation bar (768px to 1279px) */}
          <nav
            aria-label="Tablet navigation"
            className="mt-2 hidden items-center gap-2 border-t border-edge-subtle pt-2 md:flex xl:hidden"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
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
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      {/* Main content area */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 pb-28 sm:px-6 md:py-5 md:pb-10 xl:px-8 xl:py-4">
        {children}
      </main>

      {/* Footer on tablet/laptop */}
      <footer className="hidden md:block border-t border-edge-subtle bg-canvas/90 py-4 text-sm text-ink-muted wc-surface-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 xl:px-8">
          <p>WarmCheck — Community cold-snap wellness network for neighbors across the USA.</p>
          <p>Demo mode uses local browser storage. For life-threatening emergencies, call 911.</p>
        </div>
      </footer>

      {/* Bottom tab bar on phones (< 768px) — always shows icon and text */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed bottom-0 inset-x-0 z-50 border-t border-edge/70 bg-surface/75 backdrop-blur-md backdrop-saturate-150 md:hidden wc-surface-card"
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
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
              <span className="truncate max-w-full">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
