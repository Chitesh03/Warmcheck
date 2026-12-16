import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckSquare,
  RefreshCw,
  ShieldAlert,
  Square,
  ThermometerSnowflake,
  UserCheck,
  Wind,
  Building2,
  PhoneCall,
} from 'lucide-react';
import { fetchLocationWeather } from '../services/weather';

const CHECKLIST_STORAGE_KEY = 'warmcheck_safety_checklist_v1';

const WINTER_CHECKLIST = [
  {
    id: 'heat',
    text: 'Keep indoor heat at 68°F (20°C) or higher and close doors to unused rooms.',
  },
  {
    id: 'heaters',
    text: 'Keep space heaters at least 3 feet away from curtains, blankets, and furniture.',
  },
  {
    id: 'medical',
    text: 'Charge backup batteries for oxygen concentrators, CPAPs, and powered medical gear.',
  },
  {
    id: 'supplies',
    text: 'Keep a flashlight, warm layers, water, and 3 days of medications within reach.',
  },
  {
    id: 'pipes',
    text: 'Let indoor faucets drip slightly overnight if pipes run along outside walls.',
  },
  {
    id: 'checkin',
    text: 'Check in every 6 hours on WarmCheck so neighbors know you are safe and warm.',
  },
];

const WARNING_STYLES = {
  extreme: {
    container: 'border-red-500/70 bg-red-950/60',
    badge: 'bg-red-500 text-white',
    iconColor: 'text-red-300',
  },
  severe: {
    container: 'border-porch-400/80 bg-amber-950/50',
    badge: 'bg-porch-400 text-night-950',
    iconColor: 'text-porch-300',
  },
  watch: {
    container: 'border-porch-500/60 bg-night-800',
    badge: 'bg-porch-300 text-night-950',
    iconColor: 'text-porch-300',
  },
  mild: {
    container: 'border-sky-400/50 bg-night-800',
    badge: 'bg-sky-300 text-night-950',
    iconColor: 'text-sky-300',
  },
};

function readSavedChecklist() {
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function HomePage({ location }) {
  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState('');
  const [checkedItems, setCheckedItems] = useState(readSavedChecklist);

  const locationLabel = location?.displayName || location?.shortName || 'Your location';

  const loadWeather = useCallback(async () => {
    if (!location) return;
    setWeatherLoading(true);
    setWeatherError('');
    try {
      const data = await fetchLocationWeather(location);
      setWeather(data);
    } catch {
      setWeatherError(
        `Live weather for ${locationLabel} could not load right now. Use caution and dress warmly.`
      );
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
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }

  const completedCount = WINTER_CHECKLIST.filter((item) => checkedItems[item.id]).length;
  const warningStyle = weather
    ? WARNING_STYLES[weather.warning.level] || WARNING_STYLES.severe
    : WARNING_STYLES.severe;

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Hero + Local Weather Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Intro & Role Buttons */}
        <div className="flex flex-col justify-between rounded-2xl border border-night-600 bg-night-900/90 p-5 shadow-porch sm:p-7 lg:col-span-7">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-porch-400/50 bg-porch-500/15 px-3.5 py-1.5 text-sm font-bold text-porch-300">
              <span>Porch-Light Community Network</span>
            </div>

            <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Stay warm, check in, and look out for neighbors.
            </h1>

            <p className="text-base text-slate-200 sm:text-lg">
              WarmCheck helps older adults and vulnerable residents check in during dangerous cold
              snaps. When someone misses a check-in or asks for help, local volunteers follow up
              right away.
            </p>
          </div>

          <div className="mt-6 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Link
                to="/resident"
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-porch-400 px-5 py-3.5 text-lg font-extrabold text-night-950 shadow-porch transition hover:bg-porch-300 active:scale-[0.99]"
              >
                <UserCheck className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>I&apos;m a resident</span>
              </Link>

              <Link
                to="/volunteer"
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-porch-400/70 bg-night-800 px-5 py-3.5 text-lg font-extrabold text-porch-300 transition hover:bg-night-700 hover:text-porch-200 active:scale-[0.99]"
              >
                <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>I&apos;m a volunteer</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm text-slate-300">
              <Link
                to="/shelters"
                className="inline-flex min-h-[48px] items-center gap-2 font-bold text-sky-300 underline decoration-sky-400/60 underline-offset-4 hover:text-sky-200"
              >
                <Building2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Find warming shelters near {location?.shortName || 'you'}</span>
              </Link>
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <PhoneCall className="h-4 w-4 text-porch-300" aria-hidden="true" />
                <span>Emergency: Call 911</span>
              </span>
            </div>
          </div>
        </div>

        {/* Live Weather & Cold Warning Card */}
        <div
          className={`flex flex-col justify-between rounded-2xl border-2 p-5 sm:p-7 lg:col-span-5 ${warningStyle.container}`}
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <ThermometerSnowflake
                  className={`h-6 w-6 shrink-0 ${warningStyle.iconColor}`}
                  aria-hidden="true"
                />
                <h2 className="truncate font-display text-xl font-bold text-white">
                  {locationLabel}
                </h2>
              </div>

              <button
                type="button"
                onClick={loadWeather}
                disabled={weatherLoading}
                className="inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl border border-night-600 bg-night-900/90 px-4 py-2 text-base font-bold text-slate-100 transition hover:bg-night-800 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${weatherLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{weatherLoading ? 'Updating' : 'Refresh'}</span>
              </button>
            </div>

            {weatherLoading && !weather ? (
              <div className="rounded-xl bg-night-900/70 p-4 text-base text-slate-200">
                Checking current temperature for {locationLabel} via Open-Meteo...
              </div>
            ) : weatherError && !weather ? (
              <div className="space-y-3 rounded-xl border border-porch-400/50 bg-night-900/80 p-4">
                <span className="inline-flex items-center gap-2 rounded-lg bg-porch-400 px-3 py-1 text-sm font-extrabold text-night-950">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  Cold Weather Reminder
                </span>
                <p className="text-base text-slate-100">{weatherError}</p>
              </div>
            ) : (
              weather && (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-4 rounded-xl bg-night-950/60 p-4 border border-white/10">
                    <div>
                      <p className="text-sm font-bold uppercase tracking-wide text-slate-300">
                        Current Temp
                      </p>
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-display text-4xl font-extrabold text-white sm:text-5xl">
                          {weather.tempF}°F
                        </span>
                        <span className="text-lg font-bold text-slate-300">
                          ({weather.tempC}°C)
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1 text-left sm:text-right">
                      <p className="text-base font-bold text-porch-300">
                        Feels like {weather.feelsLikeF}°F
                      </p>
                      <p className="inline-flex items-center gap-1.5 text-base text-slate-200">
                        <Wind className="h-4 w-4 text-sky-300" aria-hidden="true" />
                        <span>
                          {weather.windMph} mph · {weather.condition}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Cold Warning Status */}
                  <div className="space-y-2.5 rounded-xl bg-night-950/70 p-4 border border-white/10">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-sm font-extrabold ${warningStyle.badge}`}
                      >
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{weather.warning.badge}</span>
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-white">{weather.warning.headline}</h3>
                    <p className="text-base text-slate-200">{weather.warning.advice}</p>
                  </div>
                </>
              )
            )}
          </div>

          <p className="mt-4 text-sm text-slate-300">
            Live weather from Open-Meteo for {locationLabel} (no API key required).
          </p>
        </div>
      </section>

      {/* Winter Safety Checklist */}
      <section
        aria-labelledby="checklist-heading"
        className="rounded-2xl border border-night-600 bg-night-900/90 p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-night-700 pb-4">
          <div>
            <h2 id="checklist-heading" className="font-display text-2xl font-bold text-white">
              Winter Safety Checklist
            </h2>
            <p className="mt-1 text-base text-slate-300">
              Tap each item as you verify your home is ready for freezing weather.
            </p>
          </div>
          <span className="inline-flex min-h-[40px] items-center rounded-xl border border-porch-400/50 bg-porch-500/15 px-4 py-1.5 text-base font-bold text-porch-300">
            {completedCount} of {WINTER_CHECKLIST.length} checked
          </span>
        </div>

        <ul className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {WINTER_CHECKLIST.map((item) => {
            const isChecked = Boolean(checkedItems[item.id]);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => toggleChecklistItem(item.id)}
                  aria-pressed={isChecked}
                  className={`flex min-h-[56px] w-full items-start gap-3.5 rounded-xl border p-4 text-left transition ${
                    isChecked
                      ? 'border-emerald-500/60 bg-emerald-950/35 text-slate-100'
                      : 'border-night-600 bg-night-800/80 text-slate-100 hover:border-porch-400/60 hover:bg-night-800'
                  }`}
                >
                  {isChecked ? (
                    <CheckSquare
                      className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Square
                      className="mt-0.5 h-6 w-6 shrink-0 text-porch-300"
                      aria-hidden="true"
                    />
                  )}
                  <span className="text-base leading-relaxed">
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
