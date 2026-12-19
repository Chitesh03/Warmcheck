import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  Clock,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  Sunrise,
  Sunset,
  ThermometerSnowflake,
  UserCheck,
  Wind,
  X,
} from 'lucide-react';
import WeatherRadarMap from '../components/WeatherRadarMap';
import NearbyAlertsCard from '../components/NearbyAlertsCard';
import { dismissColdBanner, isColdBannerDismissed } from '../services/data';
import { saveCachedWeatherAlert } from '../services/features';
import { fetchLocationWeather, formatUSCityDisplay } from '../services/weather';
import { formatLocationClock, resolveUSCityTimezone } from '../utils/formatTime';
import { resolveDisplayName } from '../services/auth';
import { t } from '../utils/i18n';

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

const DEFAULT_PUBLIC_LOCATION = {
  lat: 41.8781,
  lng: -87.6298,
  shortName: 'Chicago',
  state: 'Illinois',
  displayName: 'Chicago, Illinois',
  timezone: 'America/Chicago',
  countryCode: 'US',
};

export default function HomePage({ location, onChangeLocation, session, theme, lang = 'en' }) {
  const effectiveLocation = location || DEFAULT_PUBLIC_LOCATION;
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState('');
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const isLight = theme === 'light';
  const orangeCardBorder = isLight ? 'border-amber-600' : 'border-amber-400/80';
  const locationLabel = formatUSCityDisplay(
    effectiveLocation?.shortName || effectiveLocation?.displayName || 'Your location',
    effectiveLocation?.state
  ).displayName;
  const activeTimeZone = resolveUSCityTimezone({
    ...effectiveLocation,
    timezone: effectiveLocation?.timezone || weather?.timezone || '',
  });

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, []);

  const loadWeather = useCallback(async () => {
    if (!effectiveLocation) return;
    setWeatherLoading(true);
    setWeatherError('');
    try {
      const data = await fetchLocationWeather(effectiveLocation);
      setWeather(data);
      if (data?.warning) {
        saveCachedWeatherAlert({
          level: data.warning.level,
          badge: data.warning.badge,
          headline: data.warning.headline,
          tempF: data.tempF,
          location: locationLabel,
        });
      }
    } catch {
      setWeatherError(`Weather for ${locationLabel} could not load right now.`);
      setWeather(null);
    } finally {
      setWeatherLoading(false);
    }
  }, [effectiveLocation, locationLabel]);

  useEffect(() => {
    loadWeather();
  }, [loadWeather]);

  const bannerKey = `${locationLabel}:${weather?.warning?.level || 'watch'}`;
  const isExtremeCold = weather?.warning?.level === 'extreme';

  useEffect(() => {
    if (!weather?.warning || isExtremeCold) {
      setBannerDismissed(false);
      return;
    }
    isColdBannerDismissed(bannerKey).then((dismissed) => {
      setBannerDismissed(dismissed);
    });
  }, [bannerKey, isExtremeCold, weather?.warning]);

  async function handleDismissBanner() {
    if (isExtremeCold) return;
    setBannerDismissed(true);
    await dismissColdBanner(bannerKey);
  }

  const clock = formatLocationClock(now, activeTimeZone);
  const warningStyle = getWarningStyles(weather?.warning?.level || 'severe', isLight);

  return (
    <div className="space-y-5 xl:space-y-6">
      {/* Top Cold Weather Alert Banner (auto-dismisses for 4h unless Extreme Cold) */}
      {weather?.warning && weather.warning.level !== 'mild' && !bannerDismissed && (
        <div
          role="region"
          aria-label="Cold weather alert banner"
          className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 shadow-porch ${
            isExtremeCold
              ? isLight
                ? 'border-red-700 bg-red-50 text-red-950'
                : 'border-red-400 bg-red-950/65 text-red-50'
              : isLight
                ? 'border-amber-600 bg-surface text-ink'
                : 'border-amber-400 bg-amber-950/45 text-amber-50'
          }`}
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-lg px-2.5 py-0.5 text-xs font-extrabold ${warningStyle.badge}`}>
                {weather.warning.badge}
              </span>
              <span className="text-base font-extrabold">{weather.warning.headline}</span>
            </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge-subtle bg-canvas px-3.5 py-2.5 text-sm font-bold text-ink">
                <span>{t(lang, 'recommendedAction')}:</span>
                <Link
                  to={session?.role === 'resident' ? '/resident' : '/resident/start'}
                  className="rounded-lg bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  {t(lang, 'checkInCta')} →
                </Link>
              </div>
              <p className="text-sm font-semibold">
                {weather.warning.advice}
              </p>
          </div>
          {!isExtremeCold && (
            <button
              type="button"
              onClick={handleDismissBanner}
              className="wc-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-1.5 text-xs font-extrabold text-ink hover:bg-surface-hover"
            >
              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'dismissAlert')}</span>
            </button>
          )}
        </div>
      )}
      {/* Above-the-fold grid on laptops (1280px+); single scrollable column on phones & tablets */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-stretch xl:gap-5">
        {/* Left column on laptop: Hero + 911 on top, Local Time + Weather side by side below */}
        <div className="flex flex-col gap-4 xl:col-span-7 xl:gap-3">
          {/* 1. Hero: Personalized Greeting after Login, or Public Landing when Logged Out */}
          <section
            aria-labelledby="home-hero-heading"
            className={`wc-card-enter wc-surface-card rounded-2xl border-2 bg-surface p-4 shadow-porch sm:p-6 xl:p-4 ${orangeCardBorder}`}
          >
            {session?.signedIn ? (
              <>
                <h1
                  id="home-hero-heading"
                  className="font-display text-[1.85rem] font-extrabold leading-tight tracking-tight text-ink xl:text-[2.1rem]"
                >
                  {t(lang, 'helloUser')} {resolveDisplayName(session.name, session.email)}! {t(lang, 'howAreYouToday')}
                </h1>
                <p className="mt-1.5 text-base font-medium text-ink-muted">
                  {t(lang, 'weatherOutlookNote')} {locationLabel}.
                </p>

                <div className="mt-3 space-y-2.5">
                  <Link
                    to={session.role === 'volunteer' ? '/volunteer' : '/resident'}
                    className="wc-btn flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-2xl bg-amber-400 px-5 py-3 text-center text-[1.25rem] font-extrabold text-slate-950 shadow-porch hover:bg-amber-300"
                  >
                    {session.role === 'volunteer' ? (
                      <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
                    ) : (
                      <UserCheck className="h-6 w-6 shrink-0" aria-hidden="true" />
                    )}
                    <span>{t(lang, 'goDashboard')}</span>
                  </Link>
                </div>
              </>
            ) : (
              <>
                  <h1
                    id="home-hero-heading"
                    className="font-display text-[1.85rem] font-extrabold leading-tight tracking-tight text-ink xl:text-[2.1rem]"
                  >
                    {t(lang, 'homePublicTitle')}
                  </h1>
                  <p className="mt-1.5 text-base font-medium text-ink-muted">
                    {t(lang, 'homePublicSubtitle')}
                  </p>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Link
                    to="/resident/start"
                    className="wc-btn flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-2xl bg-amber-400 px-4 py-3 text-center text-[1.2rem] font-extrabold text-slate-950 shadow-porch hover:bg-amber-300"
                  >
                    <UserCheck className="h-6 w-6 shrink-0" aria-hidden="true" />
                    <span>{t(lang, 'navResidentStart')}</span>
                  </Link>

                  <Link
                    to="/volunteer/start"
                    className={`wc-btn flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 bg-surface px-4 py-3 text-center text-[1.2rem] font-extrabold text-ink hover:bg-surface-hover ${
                      isLight ? 'border-amber-600' : 'border-amber-400/80'
                    }`}
                  >
                    <ShieldAlert className="h-6 w-6 shrink-0 text-ink" aria-hidden="true" />
                    <span>{t(lang, 'navVolunteerStart')}</span>
                  </Link>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge-subtle bg-canvas px-3.5 py-2.5 text-sm font-bold text-ink">
                  <span>{t(lang, 'needDailyCheckIns')}</span>
                  <Link
                    to="/resident/start?mode=signup"
                    className="text-accent-text underline underline-offset-2"
                  >
                    {t(lang, 'signUpResident')}
                  </Link>
                </div>
              </>
            )}

            {/* Shelters link & Emergency 911 button */}
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Link
                to="/shelters"
                className={`wc-btn flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 bg-surface px-4 py-2.5 text-center text-base font-extrabold text-ink hover:bg-surface-hover ${
                  isLight ? 'border-sky-600' : 'border-sky-400/80'
                }`}
              >
                <Building2 className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                <span>{t(lang, 'findShelterCta')}</span>
              </Link>

              <a
                href="tel:911"
                className="wc-btn flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-red-300/70 bg-red-600 px-4 py-2.5 text-center text-base font-extrabold text-white hover:bg-red-500"
              >
                <PhoneCall className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'emergency911')}</span>
              </a>
            </div>

            {!location && onChangeLocation && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-ink-muted">
                <span>{t(lang, 'sampleWeatherNote')} {locationLabel}.</span>
                <button
                  type="button"
                  onClick={onChangeLocation}
                  className="text-accent-text underline underline-offset-2"
                >
                  {t(lang, 'chooseYourCity')}
                </button>
              </div>
            )}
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
                    {t(lang, 'localTime')}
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
                      {t(lang, 'sunrise')}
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
                      {t(lang, 'sunset')}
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
                          <span>{t(lang, 'refresh')}</span>
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[1.125rem] font-bold">
                        <span className="text-accent-text">{t(lang, 'feelsLike')} {weather.feelsLikeF}°F</span>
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
                <span>{t(lang, 'seeForecast')}</span>
              </Link>
            </section>
          </div>
        </div>

        {/* Right column on laptop (1280px+): Rain and snow radar filling full height */}
        <div className="flex xl:col-span-5">
          <WeatherRadarMap location={effectiveLocation} theme={theme} lang={lang} />
        </div>
      </div>

      {/* Unified Nearby Alerts (Weather, Wildfires within 100 miles, and News) */}
      <NearbyAlertsCard
        location={effectiveLocation}
        theme={theme}
        orangeCardBorder={orangeCardBorder}
        lang={lang}
      />
    </div>
  );
}
