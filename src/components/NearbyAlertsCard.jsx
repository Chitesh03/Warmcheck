import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudLightning,
  ExternalLink,
  Flame,
  Newspaper,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { fetchActiveAlerts, fetchLocalNews, fetchNearbyWildfires } from '../services/weather';
import { formatLocationDateTime } from '../utils/formatTime';
import { t } from '../utils/i18n';

const ALERTS_REFRESH_MS = 10 * 60 * 1000;
const NEWS_REFRESH_MS = 15 * 60 * 1000;
const INITIAL_VISIBLE_COUNT = 3;
const LOAD_MORE_STEP = 5;

const SEVERITY_RANK = {
  extreme: 0,
  severe: 1,
  moderate: 2,
  minor: 3,
  unknown: 4,
};

export function sortWeatherAlerts(items) {
  return [...items].sort((a, b) => {
    const rankA = SEVERITY_RANK[String(a.severity || '').toLowerCase()] ?? 4;
    const rankB = SEVERITY_RANK[String(b.severity || '').toLowerCase()] ?? 4;
    if (rankA !== rankB) return rankA - rankB;
    const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    return timeB - timeA;
  });
}

export function sortFireAlerts(items) {
  return [...items].sort((a, b) => {
    const distA = typeof a.distanceMiles === 'number' ? a.distanceMiles : Number.MAX_SAFE_INTEGER;
    const distB = typeof b.distanceMiles === 'number' ? b.distanceMiles : Number.MAX_SAFE_INTEGER;
    return distA - distB;
  });
}

const FILTERS = [
  { id: 'all', labelKey: 'filterAll', icon: ShieldAlert },
  { id: 'weather', labelKey: 'filterWeather', icon: CloudLightning },
  { id: 'fire', labelKey: 'filterFire', icon: Flame },
];

function getSeverityBadgeStyle(severity, isLight) {
  switch (String(severity || '').toLowerCase()) {
    case 'extreme':
    case 'severe':
      return 'bg-red-600 text-white';
    case 'moderate':
      return 'bg-amber-400 text-slate-950';
    case 'minor':
      return isLight ? 'bg-sky-700 text-white' : 'bg-sky-300 text-slate-950';
    default:
      return 'bg-surface border border-edge text-ink';
  }
}

function formatDistance(miles) {
  if (typeof miles !== 'number' || Number.isNaN(miles)) return 'Distance unknown';
  if (miles < 1) return '< 1 mi away';
  if (miles < 10) return `${miles.toFixed(1)} mi away`;
  return `${Math.round(miles)} mi away`;
}

function formatSize(acres) {
  if (typeof acres !== 'number' || Number.isNaN(acres)) return 'Size not reported';
  const formatted = acres >= 10 ? Math.round(acres).toLocaleString() : acres.toFixed(1);
  return `${formatted} acres`;
}

function formatContainment(containment) {
  if (typeof containment !== 'number' || Number.isNaN(containment)) {
    return 'Containment not reported';
  }
  return `${containment}% contained`;
}

export default function NearbyAlertsCard({ location, theme, orangeCardBorder, lang = 'en' }) {
  const [weatherAlerts, setWeatherAlerts] = useState([]);
  const [fireAlerts, setFireAlerts] = useState([]);
  const [weatherError, setWeatherError] = useState(false);
  const [fireError, setFireError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [filter, setFilter] = useState('all');
  const [expandedIds, setExpandedIds] = useState({});
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const [animateFromIndex, setAnimateFromIndex] = useState(INITIAL_VISIBLE_COUNT);
  const sectionRef = useRef(null);

  // Local news state (refreshed independently every 15 minutes)
  const [newsStories, setNewsStories] = useState([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState(false);
  const [newsUpdatedAt, setNewsUpdatedAt] = useState(null);

  const isLight = theme === 'light';
  const cityLabel = location?.displayName || location?.shortName || 'your area';

  const loadAlerts = useCallback(async () => {
    if (!location) return;
    setLoading(true);

    const [weatherResult, fireResult] = await Promise.allSettled([
      fetchActiveAlerts(location),
      fetchNearbyWildfires(location),
    ]);

    if (weatherResult.status === 'fulfilled') {
      setWeatherAlerts(weatherResult.value);
      setWeatherError(false);
    } else {
      setWeatherAlerts([]);
      setWeatherError(true);
    }

    if (fireResult.status === 'fulfilled') {
      setFireAlerts(fireResult.value);
      setFireError(false);
    } else {
      setFireAlerts([]);
      setFireError(true);
    }

    setLastUpdatedAt(new Date().toISOString());
    setLoading(false);
  }, [location]);

  const loadNews = useCallback(async () => {
    if (!location) return;
    setNewsLoading(true);
    setNewsError(false);

    try {
      const data = await fetchLocalNews(location);
      setNewsStories(data.stories);
      setNewsUpdatedAt(data.fetchedAt);
    } catch {
      setNewsStories([]);
      setNewsError(true);
    } finally {
      setNewsLoading(false);
    }
  }, [location]);

  useEffect(() => {
    setExpandedIds({});
    setVisibleCount(INITIAL_VISIBLE_COUNT);
    setAnimateFromIndex(INITIAL_VISIBLE_COUNT);
    loadAlerts();

    const intervalId = window.setInterval(() => {
      loadAlerts();
    }, ALERTS_REFRESH_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [loadAlerts]);

  useEffect(() => {
    loadNews();

    const intervalId = window.setInterval(() => {
      loadNews();
    }, NEWS_REFRESH_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [loadNews]);

  function toggleExpanded(id) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleFilterChange(nextFilter) {
    setFilter(nextFilter);
    setVisibleCount(INITIAL_VISIBLE_COUNT);
    setAnimateFromIndex(INITIAL_VISIBLE_COUNT);
  }

  function handleViewMore() {
    setAnimateFromIndex(visibleCount);
    setVisibleCount((prev) => prev + LOAD_MORE_STEP);
  }

  function handleShowLess() {
    setVisibleCount(INITIAL_VISIBLE_COUNT);
    setAnimateFromIndex(INITIAL_VISIBLE_COUNT);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    sectionRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  function handleRefreshAll() {
    loadAlerts();
    loadNews();
  }

  const sortedWeather = sortWeatherAlerts(weatherAlerts);
  const sortedFire = sortFireAlerts(fireAlerts);
  const allItems = [...sortedWeather, ...sortedFire];
  const visibleItems =
    filter === 'weather' ? sortedWeather : filter === 'fire' ? sortedFire : allItems;
  const displayedItems = visibleItems.slice(0, visibleCount);
  const remainingCount = Math.max(0, visibleItems.length - displayedItems.length);
  const showPaginationButton = visibleItems.length > INITIAL_VISIBLE_COUNT;

  const counts = {
    all: allItems.length,
    weather: sortedWeather.length,
    fire: sortedFire.length,
  };

  const bothFailed = weatherError && fireError;
  const lastUpdatedText =
    formatLocationDateTime(lastUpdatedAt, location?.timezone) || 'Checking...';
  const newsUpdatedText =
    formatLocationDateTime(newsUpdatedAt, location?.timezone) || 'Checking...';

  return (
    <section
      ref={sectionRef}
      id="alerts-section"
      aria-labelledby="nearby-alerts-heading"
      className={`wc-card-enter wc-delay-2 wc-surface-card scroll-mt-24 rounded-2xl border-2 bg-surface p-5 shadow-porch sm:p-7 ${orangeCardBorder}`}
    >
      {/* Header & Refresh */}
      <div className="flex flex-col gap-4 border-b border-edge-subtle pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-7 w-7 shrink-0 text-accent-text" aria-hidden="true" />
            <h2
              id="nearby-alerts-heading"
              className="font-display text-[2rem] font-extrabold leading-tight text-ink"
            >
              {t(lang, 'nearbyAlerts')}
            </h2>
          </div>
          <p className="text-[1.25rem] text-ink-muted">
            {t(lang, 'nearbyAlertsSubtitle')} {cityLabel}
          </p>
          <p className="text-base font-bold text-ink-muted">Last updated: {lastUpdatedText}</p>
        </div>

        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={loading && newsLoading}
          className="wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover disabled:opacity-60"
        >
          <RefreshCw
            className={`h-5 w-5 shrink-0 text-ink ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{t(lang, 'refresh')}</span>
        </button>
      </div>

      {/* Filters: All, Weather, Fire */}
      <div
        role="group"
        aria-label="Filter official alerts"
        className="mt-4 flex flex-wrap gap-2.5"
      >
        {FILTERS.map(({ id, labelKey, icon: Icon }) => {
          const active = filter === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => handleFilterChange(id)}
              className={`wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 px-4 py-2 text-base font-extrabold ${
                active
                  ? 'border-amber-500 bg-amber-400 text-slate-950 shadow-porch'
                  : 'border-edge bg-surface text-ink hover:bg-surface-hover'
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 ${active ? 'text-slate-950' : 'text-ink'}`}
                aria-hidden="true"
              />
              <span>
                {t(lang, labelKey)} ({counts[id]})
              </span>
            </button>
          );
        })}
      </div>

      {/* Partial source error banners */}
      {!loading && !bothFailed && (weatherError || fireError) && (
        <div
          role="alert"
          className={`mt-4 flex items-start gap-3 rounded-xl border-2 p-3.5 text-base font-bold ${
            isLight
              ? 'border-amber-600 bg-surface text-ink'
              : 'border-amber-400/70 bg-amber-950/35 text-ink'
          }`}
        >
          <AlertTriangle
            className={`mt-0.5 h-5 w-5 shrink-0 ${isLight ? 'text-amber-700' : 'text-amber-300'}`}
            aria-hidden="true"
          />
          <span>
            {weatherError && 'Weather alerts (National Weather Service) are currently unavailable. '}
            {fireError && 'Wildfire data (NIFC / WFIGS) is currently unavailable.'}
          </span>
        </div>
      )}

      {/* Official Weather Alerts & Wildfires at the Top */}
      <div className="mt-5">
        {loading && allItems.length === 0 && (
          <p className="rounded-xl border border-edge-subtle bg-canvas p-4 text-[1.25rem] text-ink">
            Checking weather alerts and nearby wildfires...
          </p>
        )}

        {!loading && bothFailed && (
          <div
            role="alert"
            className={`space-y-3 rounded-xl border-2 p-4 ${
              isLight
                ? 'border-amber-600 bg-surface text-ink'
                : 'border-amber-400/70 bg-amber-950/35 text-ink'
            }`}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`mt-1 h-6 w-6 shrink-0 ${isLight ? 'text-amber-700' : 'text-amber-300'}`}
                aria-hidden="true"
              />
              <p className="text-[1.25rem] font-bold">
                Weather and wildfire alert sources are currently unavailable.
              </p>
            </div>
            <button
              type="button"
              onClick={loadAlerts}
              className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-extrabold text-ink hover:bg-surface-hover"
            >
              <RefreshCw className="h-4 w-4 text-ink" aria-hidden="true" />
              <span>Try again</span>
            </button>
          </div>
        )}

        {!loading && !bothFailed && visibleItems.length === 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-edge-subtle bg-canvas p-4">
            <CheckCircle2
              className={`h-7 w-7 shrink-0 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}
              aria-hidden="true"
            />
            <p className="text-[1.25rem] font-bold text-ink">
              {filter === 'weather' && weatherError
                ? 'Weather alerts are currently unavailable.'
                : filter === 'fire' && fireError
                  ? 'Wildfire alerts are currently unavailable.'
                  : t(lang, 'noActiveAlerts')}
            </p>
          </div>
        )}

        {displayedItems.length > 0 && (
          <>
            <ul className="space-y-4">
              {displayedItems.map((item, idx) => {
                const isExpanded = Boolean(expandedIds[item.id]);
                const isFire = item.kind === 'fire';
                const CardIcon = isFire ? Flame : CloudLightning;
                const timeText =
                  formatLocationDateTime(item.timestamp, location?.timezone) || 'Time not listed';
                const isNewlyRevealed = idx >= animateFromIndex;

                return (
                  <li
                    key={item.id}
                    style={
                      isNewlyRevealed
                        ? { animationDelay: `${Math.min((idx - animateFromIndex) * 60, 240)}ms` }
                        : undefined
                    }
                    className={`rounded-2xl border bg-canvas transition ${orangeCardBorder} ${
                      isNewlyRevealed ? 'wc-card-enter' : ''
                    }`}
                  >
                  <button
                    type="button"
                    onClick={() => toggleExpanded(item.id)}
                    aria-expanded={isExpanded}
                    className="wc-btn flex min-h-[64px] w-full items-start justify-between gap-3 rounded-2xl p-4 text-left sm:p-5"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-edge-subtle bg-surface ${
                          isFire
                            ? isLight
                              ? 'text-orange-700'
                              : 'text-orange-300'
                            : isLight
                              ? 'text-sky-700'
                              : 'text-sky-300'
                        }`}
                        aria-hidden="true"
                      >
                        <CardIcon className="h-6 w-6" />
                      </span>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-sm font-extrabold ${getSeverityBadgeStyle(
                              item.severity,
                              isLight
                            )}`}
                          >
                            {item.severity}
                          </span>
                          <span className="text-sm font-bold text-ink-muted">{item.source}</span>
                          <span className="text-sm font-bold text-ink-muted">· {timeText}</span>
                        </div>

                        <h3 className="text-[1.25rem] font-extrabold leading-snug text-ink break-words">
                          {isFire ? item.name : item.headline}
                        </h3>

                        {isFire && (
                          <div className="flex flex-wrap gap-2 text-base font-bold text-ink-muted">
                            <span className="rounded-lg border border-edge-subtle bg-surface px-2.5 py-1 text-ink">
                              {formatDistance(item.distanceMiles)}
                            </span>
                            <span className="rounded-lg border border-edge-subtle bg-surface px-2.5 py-1 text-ink">
                              {formatSize(item.acres)}
                            </span>
                            <span className="rounded-lg border border-edge-subtle bg-surface px-2.5 py-1 text-ink">
                              {formatContainment(item.containment)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <span className="mt-1 inline-flex shrink-0 items-center gap-1 text-base font-bold text-ink">
                      <span className="hidden sm:inline">
                        {isExpanded ? 'Less' : 'Details'}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-6 w-6 text-ink" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-6 w-6 text-ink" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="space-y-3 border-t border-edge-subtle px-4 pb-5 pt-4 text-[1.125rem] text-ink sm:px-5">
                      {!isFire ? (
                        <>
                          {item.instruction && (
                            <div className="rounded-xl border border-amber-500/60 bg-surface p-4">
                              <p className="font-extrabold text-accent-text">What to do</p>
                              <p className="mt-1 whitespace-pre-line break-words leading-relaxed text-ink">
                                {item.instruction}
                              </p>
                            </div>
                          )}
                          {item.description && (
                            <div>
                              <p className="font-extrabold text-ink">Details</p>
                              <p className="mt-1 whitespace-pre-line break-words leading-relaxed text-ink-muted">
                                {item.description}
                              </p>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="space-y-2 rounded-xl border border-edge-subtle bg-surface p-4">
                          {item.areaLabel && (
                            <p>
                              <strong>Location:</strong> {item.areaLabel}
                            </p>
                          )}
                          <p>
                            <strong>Distance:</strong> {formatDistance(item.distanceMiles)}
                          </p>
                          <p>
                            <strong>Size:</strong> {formatSize(item.acres)}
                          </p>
                          <p>
                            <strong>Containment:</strong> {formatContainment(item.containment)}
                          </p>
                          {item.cause && (
                            <p>
                              <strong>Cause:</strong> {item.cause}
                            </p>
                          )}
                          {item.discoveryTimestamp && (
                            <p>
                              <strong>Discovered:</strong>{' '}
                              {formatLocationDateTime(item.discoveryTimestamp, location?.timezone)}
                            </p>
                          )}
                          {item.description && (
                            <p className="break-words text-ink-muted">{item.description}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
            </ul>

            {showPaginationButton && (
              <div className="mt-4 flex justify-center sm:justify-start">
                {remainingCount > 0 ? (
                  <button
                    type="button"
                    onClick={handleViewMore}
                    className="wc-btn inline-flex min-h-[64px] w-full items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-6 py-3 text-[1.125rem] font-extrabold text-ink hover:bg-surface-hover sm:w-auto"
                  >
                    <ChevronDown className="h-6 w-6 shrink-0 text-ink" aria-hidden="true" />
                    <span>View more ({remainingCount} left)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleShowLess}
                    className="wc-btn inline-flex min-h-[64px] w-full items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-6 py-3 text-[1.125rem] font-extrabold text-ink hover:bg-surface-hover sm:w-auto"
                  >
                    <ChevronUp className="h-6 w-6 shrink-0 text-ink" aria-hidden="true" />
                    <span>Show less</span>
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Local News Reports Below Official Alerts */}
      <div className="mt-7 border-t-2 border-edge-subtle pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <Newspaper className="h-6 w-6 shrink-0 text-accent-text" aria-hidden="true" />
              <h3 className="font-display text-[1.5rem] font-extrabold leading-tight text-ink sm:text-[1.75rem]">
                {t(lang, 'localNewsTitle')}
              </h3>
              <span className="rounded-lg border border-amber-500/60 bg-amber-500/15 px-3 py-1 text-sm font-extrabold text-accent-text">
                {t(lang, 'newsNotOfficial')}
              </span>
            </div>
            <p className="text-base font-bold text-ink-muted">
              Source: Google News · Updated every 15 minutes · Last checked: {newsUpdatedText}
            </p>
          </div>

          <button
            type="button"
            onClick={loadNews}
            disabled={newsLoading}
            className="wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 text-ink ${newsLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh news</span>
          </button>
        </div>

        <div className="mt-4">
          {newsLoading && newsStories.length === 0 && (
            <p className="rounded-xl border border-edge-subtle bg-canvas p-4 text-[1.125rem] text-ink">
              Loading recent local news reports...
            </p>
          )}

          {!newsLoading && newsError && (
            <div
              role="alert"
              className={`space-y-3 rounded-xl border-2 p-4 ${
                isLight
                  ? 'border-amber-600 bg-surface text-ink'
                  : 'border-amber-400/70 bg-amber-950/35 text-ink'
              }`}
            >
              <p className="text-[1.125rem] font-bold">
                Local news reports are currently unavailable.
              </p>
              <button
                type="button"
                onClick={loadNews}
                className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-extrabold text-ink hover:bg-surface-hover"
              >
                <RefreshCw className="h-4 w-4 text-ink" aria-hidden="true" />
                <span>Try again</span>
              </button>
            </div>
          )}

          {!newsLoading && !newsError && newsStories.length === 0 && (
            <p className="rounded-xl border border-edge-subtle bg-canvas p-4 text-[1.125rem] font-bold text-ink">
              No recent winter emergency news found
            </p>
          )}

          {newsStories.length > 0 && (
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {newsStories.map((story) => {
                const seenText =
                  formatLocationDateTime(story.seenAt, location?.timezone) || 'Time not listed';
                return (
                  <li key={story.id}>
                    <a
                      href={story.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`wc-btn flex min-h-[64px] h-full flex-col justify-between gap-2 rounded-2xl border bg-canvas p-4 hover:bg-surface-hover ${orangeCardBorder}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[1.125rem] font-extrabold leading-snug text-ink break-words">
                          {story.title}
                        </span>
                        <ExternalLink
                          className="mt-1 h-5 w-5 shrink-0 text-ink"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="text-sm font-bold text-ink-muted">
                        {story.source} · {seenText}
                      </p>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
