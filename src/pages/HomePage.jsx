import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  Square,
  Sunrise,
  Sunset,
  ThermometerSnowflake,
  UserCheck,
  Wind,
} from 'lucide-react';
import WeatherRadarMap from '../components/WeatherRadarMap';
import { fetchLocationWeather } from '../services/weather';
import { formatLocationClock } from '../utils/formatTime';

const CHECKLIST_STORAGE_KEY = 'warmcheck_safety_checklist_v1';

const WINTER_CHECKLIST = [
  {
    id: 'heat',
    text: 'Keep indoor heat at 68°F (20°C) or higher.',
  },
  {
    id: 'heaters',
    text: 'Keep space heaters 3 feet from curtains and bedding.',
  },
  {
    id: 'medical',
    text: 'Charge backup batteries for oxygen or CPAP devices.',
  },
  {
    id: 'supplies',
    text: 'Keep a flashlight, blankets, water, and medicines nearby.',
  },
  {
    id: 'pipes',
    text: 'Let faucets drip slowly overnight in freezing weather.',
  },
  {
    id: 'checkin',
    text: 'Check in every 12 hours so neighbors know you are safe.',
  },
];

function getWarningStyles(level, isLight) {
  switch (level) {
    case 'extreme':
      return {
        tint: isLight ? 'bg-surface' : 'bg-red-950/45',
        badge: 'bg-red-600 text-white',
        iconColor: isLight ? 'text-red-700' : 'text-red-300',
      };
    case 'severe':
      return {
        tint: isLight ? 'bg-surface' : 'bg-amber-950/45',
        badge: 'bg-amber-400 text-slate-950',
        iconColor: isLight ? 'text-amber-700' : 'text-amber-300',
      };
    case 'watch':
      return {
        tint: 'bg-surface',
        badge: 'bg-amber-400 text-slate-950',
        iconColor: isLight ? 'text-amber-700' : 'text-amber-300',
      };
    case 'mild':
    default:
      return {
        tint: 'bg-surface',
        badge: isLight ? 'bg-sky-700 text-white' : 'bg-sky-300 text-slate-950',
        iconColor: isLight ? 'text-sky-700' : 'text-sky-300',
      };
  }
}

function readSavedChecklist() {
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function HomePage({ location, theme }) {
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState('');
  const [checkedItems, setCheckedItems] = useState(readSavedChecklist);
  const [lastTickedId, setLastTickedId] = useState(null);
  const [checklistVisible, setChecklistVisible] = useState(false);
  const checklistRef = useRef(null);

  const isLight = theme === 'light';
  const orangeCardBorder = isLight ? 'border-amber-600' : 'border-amber-400/80';
  const locationLabel = location?.displayName || location?.shortName || 'Your location';
  const activeTimeZone = location?.timezone || weather?.timezone || '';

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      setChecklistVisible(true);
      return undefined;
    }

    const node = checklistRef.current;
    if (!node) {
      setChecklistVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setChecklistVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, []);

  const loadWeather = useCallback(async () => {
    if (!location) return;
    setWeatherLoading(true);
    setWeatherError('');
    try {
      const data = await fetchLocationWeather(location);
      setWeather(data);
    } catch {
      setWeatherError(`Weather for ${locationLabel} could not load right now.`);
      setWeather(null);
    } finally {
      setWeatherLoading(false);
    }
  }, [location, locationLabel]);

  useEffect(() => {
    loadWeather();
  }, [loadWeather]);

  function toggleChecklistItem(id) {
    setCheckedItems((prev) => {
      const nextValue = !prev[id];
      const next = { ...prev, [id]: nextValue };
      if (nextValue) {
        setLastTickedId(id);
      }
      try {
        window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }

  const clock = formatLocationClock(now, activeTimeZone);
  const completedCount = WINTER_CHECKLIST.filter((item) => checkedItems[item.id]).length;
  const warningStyle = getWarningStyles(weather?.warning?.level || 'severe', isLight);

  return (
    <div className="space-y-5 xl:space-y-6">
      {/* Above-the-fold grid on laptops (1280px+); single scrollable column on phones & tablets */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-stretch xl:gap-5">
        {/* Left column on laptop: Hero + 911 on top, Local Time + Weather side by side below */}
        <div className="flex flex-col gap-4 xl:col-span-7 xl:gap-3">
          {/* 1. Heading, 3 large buttons, and full-row 911 button */}
          <section
            aria-labelledby="home-hero-heading"
            className={`wc-card-enter wc-surface-card rounded-2xl border-2 bg-surface p-4 shadow-porch sm:p-6 xl:p-4 ${orangeCardBorder}`}
          >
            <h1
              id="home-hero-heading"
              className="font-display text-[2rem] font-extrabold leading-tight tracking-tight text-ink xl:text-[2.25rem]"
            >
              Are you warm and safe?
            </h1>

            {/* Three primary action buttons */}
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              <Link
                to="/resident"
                className="wc-btn flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-2xl bg-amber-400 px-4 py-3 text-center text-[1.25rem] font-extrabold text-slate-950 shadow-porch hover:bg-amber-300"
              >
                <UserCheck className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Check in</span>
              </Link>

              <Link
                to="/shelters"
                className={`wc-btn flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 bg-surface px-4 py-3 text-center text-[1.25rem] font-extrabold text-ink hover:bg-surface-hover ${
                  isLight ? 'border-sky-600' : 'border-sky-400/80'
                }`}
              >
                <Building2 className="h-6 w-6 shrink-0 text-ink" aria-hidden="true" />
                <span className="leading-snug">Find a warm shelter</span>
              </Link>

              <Link
                to="/volunteer"
                className={`wc-btn flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 bg-surface px-4 py-3 text-center text-[1.25rem] font-extrabold text-ink hover:bg-surface-hover ${
                  isLight ? 'border-amber-600' : 'border-amber-400/80'
                }`}
              >
                <ShieldAlert className="h-6 w-6 shrink-0 text-ink" aria-hidden="true" />
                <span>Help a neighbor</span>
              </Link>
            </div>

            {/* Full-row Emergency 911 button */}
            <div className="mt-3">
              <a
                href="tel:911"
                className="wc-btn flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl border-2 border-red-300/70 bg-red-600 px-5 py-3 text-center text-[1.25rem] font-extrabold text-white hover:bg-red-500"
              >
                <PhoneCall className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Emergency: Call 911</span>
              </a>
            </div>
          </section>

          {/* 2. Local Time & Weather: single column on phone/tablet, side-by-side on 1280px+ */}
          <div className="grid grid-cols-1 gap-4 xl:flex-1 xl:grid-cols-2 xl:items-stretch">
            {/* Local Time Clock Card */}
            <section
              aria-labelledby="clock-heading"
              className={`wc-card-enter wc-delay-1 wc-surface-card flex flex-col gap-3 rounded-2xl border-2 bg-surface p-4 shadow-porch sm:p-6 xl:p-4 ${orangeCardBorder}`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <Clock className="h-7 w-7 shrink-0 text-accent-text" aria-hidden="true" />
                  <h2
                    id="clock-heading"
                    className="font-display text-[2rem] font-extrabold leading-tight text-ink"
                  >
                    Local time
                  </h2>
                </div>

                <p className="text-[1.25rem] font-bold leading-snug text-ink-muted">
                  {locationLabel}
                </p>
              </div>

              <div className="rounded-2xl border border-edge-subtle bg-surface-alt p-3.5">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span
                    aria-live="off"
                    className="font-display text-[2rem] font-extrabold leading-none tracking-tight text-ink tabular-nums sm:text-[2.25rem]"
                  >
                    {clock.timeText}
                  </span>
                  {clock.timeZoneAbbr && (
                    <span className="rounded-lg bg-amber-400 px-2.5 py-1 text-[1.125rem] font-extrabold text-slate-950">
                      {clock.timeZoneAbbr}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-[1.25rem] font-bold leading-snug text-ink-muted">
                  {clock.dateText}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="flex items-center gap-3 rounded-xl border border-edge-subtle bg-surface-alt px-3.5 py-3">
                  <Sunrise
                    className={`h-7 w-7 shrink-0 ${isLight ? 'text-amber-700' : 'text-amber-300'}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <span className="block text-[1.125rem] font-bold leading-tight text-ink-muted">
                      Sunrise
                    </span>
                    <span className="block text-[1.25rem] font-extrabold leading-tight text-ink">
                      {weather?.sunrise || '—'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-edge-subtle bg-surface-alt px-3.5 py-3">
                  <Sunset className="h-7 w-7 shrink-0 text-accent-text" aria-hidden="true" />
                  <div className="min-w-0">
                    <span className="block text-[1.125rem] font-bold leading-tight text-ink-muted">
                      Sunset
                    </span>
                    <span className="block text-[1.25rem] font-extrabold leading-tight text-ink">
                      {weather?.sunset || '—'}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Live Weather & Cold Warning Card */}
            <section
              aria-labelledby="weather-heading"
              className={`wc-card-enter wc-delay-1 wc-surface-card flex flex-col justify-between rounded-2xl border-2 p-4 shadow-porch sm:p-6 xl:p-4 ${orangeCardBorder} ${warningStyle.tint}`}
            >
              <div className="flex items-start gap-2.5">
                <ThermometerSnowflake
                  className={`mt-1 h-7 w-7 shrink-0 ${warningStyle.iconColor}`}
                  aria-hidden="true"
                />
                <h2
                  id="weather-heading"
                  className={`font-display font-extrabold leading-tight text-ink ${
                    locationLabel.length > 20
                      ? 'text-[1.5rem] sm:text-[1.625rem]'
                      : 'text-[1.75rem] sm:text-[2rem]'
                  }`}
                >
                  {locationLabel}
                </h2>
              </div>

              {weatherLoading && !weather ? (
                <div className="mt-3 rounded-xl bg-surface p-4 text-[1.25rem] text-ink">
                  Loading weather...
                </div>
              ) : weatherError && !weather ? (
                <div className="mt-3 space-y-3 rounded-xl border border-edge bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-3 py-1 text-[1.125rem] font-extrabold text-slate-950">
                      <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                      Cold Weather Reminder
                    </span>
                    <button
                      type="button"
                      onClick={loadWeather}
                      disabled={weatherLoading}
                      aria-label="Refresh weather"
                      className="wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-edge bg-surface px-3 py-2 text-base font-bold text-ink hover:bg-surface-hover disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-4 w-4 shrink-0 text-ink ${
                          weatherLoading ? 'animate-spin' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span>Refresh</span>
                    </button>
                  </div>
                  <p className="text-[1.25rem] text-ink">{weatherError}</p>
                </div>
              ) : (
                weather && (
                  <div className="mt-2.5 space-y-2">
                    <div className="rounded-xl border border-edge-subtle bg-surface p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-baseline gap-2">
                          <span className="font-display text-[2.125rem] font-extrabold leading-none text-ink xl:text-[2.25rem]">
                            {weather.tempF}°F
                          </span>
                          <span className="text-[1.125rem] font-bold text-ink-muted">
                            ({weather.tempC}°C)
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={loadWeather}
                          disabled={weatherLoading}
                          aria-label="Refresh weather"
                          className="wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-edge bg-surface px-3 py-2 text-base font-bold text-ink hover:bg-surface-hover disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`h-4 w-4 shrink-0 text-ink ${
                              weatherLoading ? 'animate-spin' : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span>Refresh</span>
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[1.125rem] font-bold">
                        <span className="text-accent-text">Feels {weather.feelsLikeF}°F</span>
                        <span className="inline-flex items-center gap-1.5 text-ink-muted">
                          <Wind className="h-4 w-4 shrink-0 text-sky-link" aria-hidden="true" />
                          <span>
                            {weather.windMph} mph · {weather.condition}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1 rounded-xl border border-edge-subtle bg-surface p-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[1.125rem] font-extrabold ${warningStyle.badge}`}
                      >
                        <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
                        <span>{weather.warning.badge}</span>
                      </span>
                      <p className="text-[1.25rem] font-bold leading-snug text-ink">
                        {weather.warning.headline}
                      </p>
                    </div>
                  </div>
                )
              )}

              <Link
                to="/forecast"
                className="wc-btn mt-2.5 flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-xl bg-amber-400 px-4 py-3 text-[1.25rem] font-extrabold text-slate-950 shadow-porch hover:bg-amber-300"
              >
                <CalendarDays className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>See forecast</span>
              </Link>
            </section>
          </div>
        </div>

        {/* Right column on laptop (1280px+): Rain and snow radar filling full height */}
        <div className="flex xl:col-span-5">
          <WeatherRadarMap location={location} theme={theme} />
        </div>
      </div>

      {/* 4. Winter Safety Checklist below */}
      <section
        ref={checklistRef}
        id="checklist-section"
        aria-labelledby="checklist-heading"
        className={`wc-scroll-reveal wc-surface-card scroll-mt-24 rounded-2xl border-2 bg-surface p-5 shadow-porch transition-all duration-500 ease-out sm:p-7 ${orangeCardBorder} ${
          checklistVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-7'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge-subtle pb-4">
          <div>
            <h2
              id="checklist-heading"
              className="font-display text-[2rem] font-extrabold leading-tight text-ink"
            >
              Winter safety checklist
            </h2>
            <p className="mt-1 text-[1.25rem] text-ink-muted">
              Tap each box as you check your home.
            </p>
          </div>
          <span className="inline-flex min-h-[48px] items-center rounded-xl border border-amber-500/60 bg-amber-500/15 px-4 py-2 text-[1.25rem] font-extrabold text-accent-text">
            {completedCount} of {WINTER_CHECKLIST.length} ready
          </span>
        </div>

        <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {WINTER_CHECKLIST.map((item, idx) => {
            const isChecked = Boolean(checkedItems[item.id]);
            const shouldAnimateTick = isChecked && lastTickedId === item.id;
            return (
              <li
                key={item.id}
                style={{
                  transitionDelay: checklistVisible ? `${idx * 65}ms` : '0ms',
                }}
                className={`wc-scroll-reveal transition-all duration-500 ease-out ${
                  checklistVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleChecklistItem(item.id)}
                  aria-pressed={isChecked}
                  className={`wc-btn flex min-h-[64px] w-full items-start gap-4 rounded-2xl border p-4 text-left ${orangeCardBorder} ${
                    isChecked
                      ? isLight
                        ? 'bg-emerald-50 text-emerald-950'
                        : 'bg-emerald-950/35 text-white'
                      : 'bg-surface-alt text-ink hover:bg-surface-hover'
                  }`}
                >
                  {isChecked ? (
                    <CheckSquare
                      key={shouldAnimateTick ? `tick-${item.id}-pop` : `tick-${item.id}`}
                      className={`mt-1 h-7 w-7 shrink-0 ${
                        shouldAnimateTick ? 'wc-tick-animate ' : ''
                      }${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Square
                      className="mt-1 h-7 w-7 shrink-0 text-accent-text"
                      aria-hidden="true"
                    />
                  )}
                  <span className="text-[1.25rem] leading-snug">
                    <span className="sr-only">{isChecked ? 'Completed: ' : 'Not checked: '}</span>
                    {item.text}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
