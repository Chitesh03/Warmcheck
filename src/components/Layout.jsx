import { NavLink } from 'react-router-dom';
import { Home, UserCheck, ShieldAlert, Building2, Flame, MapPin } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/resident', label: 'Resident', icon: UserCheck },
  { to: '/volunteer', label: 'Volunteer', icon: ShieldAlert },
  { to: '/shelters', label: 'Shelters', icon: Building2 },
];

export default function Layout({ location, onChangeLocation, children }) {
  const cityLabel = location?.shortName || location?.displayName || 'Your location';
  const fullCityLabel = location?.displayName || cityLabel;

  return (
    <div className="min-h-screen flex flex-col bg-night-950 porch-ambient text-slate-50">
      {/* Sticky header: compact brand + location/Change on phones, full top nav on 768px+ */}
      <header className="sticky top-0 z-40 border-b border-night-600/80 bg-night-950/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-2.5 sm:px-6 lg:px-8 lg:py-3">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            {/* Brand */}
            <NavLink
              to="/"
              className="flex min-h-[48px] shrink-0 items-center gap-2.5 rounded-xl pr-1 text-left transition hover:opacity-95 sm:gap-3"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-porch-500/20 text-porch-400 ring-1 ring-porch-400/50 shadow-porch sm:h-11 sm:w-11"
                aria-hidden="true"
              >
                <Flame className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>
              <div className="min-w-0">
                <span className="block font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
                  WarmCheck
                </span>
                <span className="hidden text-sm text-slate-300 leading-tight sm:block">
                  Cold-Snap Community Check-In
                </span>
              </div>
            </NavLink>

            {/* Laptop single-row nav links (1024px+) */}
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-2">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `inline-flex min-h-[48px] items-center gap-2 rounded-xl px-4 py-2 text-base font-bold transition ${
                      isActive
                        ? 'bg-porch-400 text-night-950 shadow-porch'
                        : 'text-slate-200 hover:bg-night-800 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>

            {/* Chosen city + Change button */}
            <button
              type="button"
              onClick={onChangeLocation}
              aria-label={`Change location from ${fullCityLabel}`}
              className="inline-flex min-h-[48px] min-w-0 max-w-[180px] sm:max-w-[260px] lg:max-w-[230px] items-center gap-1.5 rounded-xl border border-night-600 bg-night-900 px-2.5 py-2 text-left transition hover:border-porch-400/70 hover:bg-night-800 sm:gap-2 sm:px-3.5"
            >
              <MapPin className="h-4 w-4 shrink-0 text-porch-400" aria-hidden="true" />
              <span className="truncate text-sm font-bold text-slate-100 sm:text-base">
                <span className="md:hidden">{cityLabel}</span>
                <span className="hidden md:inline lg:hidden">{fullCityLabel}</span>
                <span className="hidden lg:inline">{cityLabel}</span>
              </span>
              <span className="shrink-0 text-sm font-extrabold text-porch-300 underline decoration-porch-400/70 underline-offset-2 sm:text-base">
                Change
              </span>
            </button>
          </div>

          {/* Tablet second-row top navigation bar (768px to 1023px) */}
          <nav
            aria-label="Tablet navigation"
            className="mt-2.5 hidden items-center gap-2 border-t border-night-800 pt-2.5 md:flex lg:hidden"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-base font-bold transition ${
                    isActive
                      ? 'bg-porch-400 text-night-950 shadow-porch'
                      : 'text-slate-200 hover:bg-night-800 hover:text-white'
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

      {/* Main content area with bottom padding on phones so bottom tab bar never overlaps */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:px-6 md:py-8 md:pb-12 lg:px-8">
        {children}
      </main>

      {/* Footer on tablet/laptop */}
      <footer className="hidden md:block border-t border-night-800 bg-night-950/80 py-5 text-sm text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <p>
            WarmCheck — Community cold-snap wellness network for {fullCityLabel}.
          </p>
          <p className="text-slate-400">
            Demo mode uses local browser storage. For life-threatening emergencies, call 911.
          </p>
        </div>
      </footer>

      {/* Bottom tab bar on phones (< 768px) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed bottom-0 inset-x-0 z-50 border-t border-night-600 bg-night-900/95 backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-bold transition ${
                  isActive
                    ? 'bg-porch-500/15 text-porch-300 border-t-2 border-porch-400'
                    : 'text-slate-300 hover:bg-night-800 hover:text-white border-t-2 border-transparent'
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
