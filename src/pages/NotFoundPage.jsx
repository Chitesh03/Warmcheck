import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  Home,
  Lamp,
  PhoneCall,
  Presentation,
  Search,
  ShieldAlert,
  Snowflake,
  UserCheck,
} from 'lucide-react';
import { t } from '../utils/i18n';

const PUBLIC_DESTINATIONS = [
  { to: '/', key: 'navHome', fallback: 'Home', desc: 'Weather, radar, and nearby alerts', icon: Home },
  { to: '/shelters', key: 'navShelters', fallback: 'Shelters', desc: 'Find warm indoor shelters nearby', icon: Building2 },
  { to: '/forecast', key: 'forecastTitle', fallback: 'Forecast', desc: '8-day hourly cold & snow outlook', icon: CalendarDays },
  { to: '/resident/start', key: 'navResidentStart', fallback: "I'm a resident", desc: 'Check in OK or request help', icon: UserCheck },
  { to: '/volunteer/start', key: 'navVolunteerStart', fallback: "I'm a volunteer", desc: 'Help neighbors in your area', icon: ShieldAlert },
  { to: '/impact', key: 'navImpact', fallback: 'Impact', desc: 'Community network pitch slides', icon: Presentation },
];

export default function NotFoundPage({ theme, lang = 'en' }) {
  const routerLocation = useLocation();
  const navigate = useNavigate();
  const [lightOn, setLightOn] = useState(true);
  const [query, setQuery] = useState('');
  const [taps, setTaps] = useState(0);

  const isLight = theme === 'light';
  const badPath = routerLocation.pathname || '/unknown';

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PUBLIC_DESTINATIONS;
    return PUBLIC_DESTINATIONS.filter((item) => {
      const label = String(t(lang, item.key) || item.fallback).toLowerCase();
      return (
        label.includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.to.toLowerCase().includes(q)
      );
    });
  }, [query, lang]);

  function handleTogglePorchLight() {
    setLightOn((prev) => !prev);
    setTaps((n) => n + 1);
  }

  function handleQuickSearch(e) {
    e.preventDefault();
    if (matches.length > 0) {
      navigate(matches[0].to);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4 sm:py-8">
      <section
        className={`wc-card-enter wc-surface-card relative overflow-hidden rounded-3xl border-2 p-6 text-center shadow-porch sm:p-10 transition-all duration-300 ${
          lightOn
            ? isLight
              ? 'border-amber-500 bg-gradient-to-b from-amber-50 via-surface to-surface'
              : 'border-amber-400/80 bg-gradient-to-b from-amber-500/15 via-surface to-surface'
            : 'border-edge bg-canvas'
        }`}
      >
        {/* Interactive Porch Light Glow */}
        <button
          type="button"
          onClick={handleTogglePorchLight}
          aria-pressed={lightOn}
          title="Click to toggle the porch light"
          className={`group mx-auto flex h-24 w-24 items-center justify-center rounded-full border-4 transition-all duration-300 ${
            lightOn
              ? 'border-amber-200 bg-amber-400 text-slate-950 shadow-[0_0_55px_16px_rgba(251,191,36,0.45)] scale-105'
              : 'border-edge bg-surface text-ink-muted hover:border-amber-400'
          }`}
        >
          {lightOn ? (
            <Lamp className="h-12 w-12 transition-transform group-hover:scale-110" aria-hidden="true" />
          ) : (
            <Snowflake className="h-12 w-12 transition-transform group-hover:rotate-45" aria-hidden="true" />
          )}
        </button>

        <p className="mt-3 text-xs font-extrabold uppercase tracking-wider text-accent-text">
          {lightOn
            ? taps > 0
              ? `Porch light is back ON (toggled ${taps}×)`
              : 'Tap the porch light above to toggle'
            : 'Porch light is OFF — tap to warm this page up'}
        </p>

        <h1 className="mt-4 font-display text-6xl font-extrabold tracking-tight text-ink sm:text-7xl">
          404
        </h1>
        <p className="mt-2 font-display text-2xl font-extrabold text-ink">
          Looks like you wandered off the plowed path.
        </p>
        <p className="mx-auto mt-2 max-w-xl text-base text-ink-muted">
          We couldn&apos;t find a page at{' '}
          <code className="rounded-lg border border-edge-subtle bg-canvas px-2 py-0.5 text-sm font-extrabold text-accent-text break-all">
            {badPath}
          </code>
          . Use the quick search below or head back inside.
        </p>

        {/* Primary Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="wc-btn inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-amber-400 px-6 py-3 text-base font-extrabold text-slate-950 shadow-porch hover:bg-amber-300"
          >
            <Home className="h-5 w-5" aria-hidden="true" />
            <span>{t(lang, 'backToHome')}</span>
          </Link>

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="wc-btn inline-flex min-h-[52px] items-center gap-2 rounded-2xl border-2 border-edge bg-surface px-5 py-3 text-base font-extrabold text-ink hover:border-amber-500"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>Go back</span>
          </button>

          <a
            href="tel:911"
            className="wc-btn inline-flex min-h-[52px] items-center gap-2 rounded-2xl border-2 border-red-300/70 bg-red-600 px-5 py-3 text-base font-extrabold text-white hover:bg-red-500"
          >
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
            <span>{t(lang, 'emergency911')}</span>
          </a>
        </div>
      </section>

      {/* Interactive Quick-Find Directory */}
      <section className="wc-card-enter wc-delay-1 wc-surface-card space-y-4 rounded-3xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6">
        <form onSubmit={handleQuickSearch} className="relative">
          <label htmlFor="not-found-search" className="sr-only">
            Search WarmCheck pages
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            id="not-found-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Where were you trying to go? (e.g. shelters, forecast, check in)..."
            className="min-h-[50px] w-full rounded-2xl border-2 border-edge bg-canvas py-2.5 pl-11 pr-4 text-base text-ink placeholder:text-ink-muted focus:border-amber-500 focus:outline-none"
          />
        </form>

        {matches.length === 0 ? (
          <p className="rounded-xl border border-edge-subtle bg-canvas p-4 text-center text-sm font-bold text-ink-muted">
            No pages matched &ldquo;{query}&rdquo;. Try &ldquo;shelters&rdquo; or &ldquo;forecast&rdquo;.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {matches.map((dest) => {
              const Icon = dest.icon;
              return (
                <Link
                  key={dest.to}
                  to={dest.to}
                  className="wc-btn flex items-start gap-3 rounded-2xl border-2 border-edge-subtle bg-canvas p-4 text-left hover:border-amber-500"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-accent-text">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-base font-extrabold text-ink">
                      {t(lang, dest.key) || dest.fallback}
                    </p>
                    <p className="text-sm text-ink-muted">{dest.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
