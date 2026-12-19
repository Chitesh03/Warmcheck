import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  RefreshCw,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import { fetchLocationForecast } from '../services/weather';
import { t } from '../utils/i18n';

const TABS = [
  { id: 'temperature', labelKey: 'tabTemperature', icon: Thermometer, unit: '°F' },
  { id: 'precipitation', labelKey: 'tabPrecipitation', icon: Droplets, unit: '%' },
  { id: 'wind', labelKey: 'tabWind', icon: Wind, unit: 'mph' },
];

function WeatherIcon({ type, className }) {
  switch (type) {
    case 'sun':
      return <Sun className={className} aria-hidden="true" />;
    case 'partly':
      return <CloudSun className={className} aria-hidden="true" />;
    case 'fog':
      return <CloudFog className={className} aria-hidden="true" />;
    case 'snow':
      return <CloudSnow className={className} aria-hidden="true" />;
    case 'storm':
      return <CloudLightning className={className} aria-hidden="true" />;
    case 'rain':
      return <CloudRain className={className} aria-hidden="true" />;
    case 'cloud':
    default:
      return <Cloud className={className} aria-hidden="true" />;
  }
}

function HourlyChart({ hours, activeTab, isLight, isNarrowPhone, selectedHourIdx, onSelectHour }) {
  if (!hours || hours.length === 0) {
    return (
      <div className="rounded-xl border border-edge-subtle bg-surface-alt p-6 text-lg text-ink-muted">
        Hourly breakdown unavailable for this day.
      </div>
    );
  }

  const width = 760;
  const height = 250;
  const padLeft = 48;
  const padRight = 32;
  const padTop = 24;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = hours.map((h) => {
    if (activeTab === 'precipitation') return h.precipChance;
    if (activeTab === 'wind') return h.windMph;
    return h.tempF;
  });

  let minVal = Math.min(...values);
  let maxVal = Math.max(...values);

  if (activeTab === 'precipitation') {
    minVal = 0;
    maxVal = 100;
  } else {
    if (minVal === maxVal) {
      minVal -= 5;
      maxVal += 5;
    } else {
      const padding = Math.max(2, Math.round((maxVal - minVal) * 0.15));
      minVal -= padding;
      maxVal += padding;
    }
    if (activeTab === 'wind' && minVal < 0) minVal = 0;
  }

  const range = maxVal - minVal || 1;

  const coords = hours.map((h, i) => {
    const x = padLeft + (hours.length > 1 ? (i / (hours.length - 1)) * plotW : plotW / 2);
    const val = values[i];
    const y = padTop + plotH - ((val - minVal) / range) * plotH;
    return { x, y, val, hour: h, idx: i };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    padTop + plotH
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const gridStroke = isLight ? '#cbd5e1' : '#2a3c5e';
  const labelFill = isLight ? '#334155' : '#cbd5e1';
  const strokeColor =
    activeTab === 'temperature'
      ? isLight
        ? '#d97706'
        : '#fbbf24'
      : isLight
        ? '#0369a1'
        : '#38bdf8';
  const fillColor =
    activeTab === 'temperature'
      ? isLight
        ? 'rgba(217, 119, 6, 0.18)'
        : 'rgba(251, 191, 36, 0.2)'
      : isLight
        ? 'rgba(3, 105, 161, 0.22)'
        : 'rgba(56, 189, 248, 0.24)';

  const unitSuffix = activeTab === 'temperature' ? '°' : activeTab === 'precipitation' ? '%' : '';
  const yTicks = [minVal, Math.round((minVal + maxVal) / 2), maxVal];

  const activePoint = coords[selectedHourIdx] || coords[12] || coords[0];
  const barWidth = Math.max(10, Math.floor(plotW / hours.length) - 6);

  return (
    <div className="space-y-3">
      {/* Selected Hour Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge-subtle bg-surface-alt px-4 py-3">
        <span className="text-lg font-extrabold text-ink">
          {activePoint.hour.fullHour} ·{' '}
          {activeTab === 'temperature' && `${activePoint.hour.tempF}°F`}
          {activeTab === 'precipitation' &&
            `${activePoint.hour.precipChance}% chance (${activePoint.hour.precipIn} in)`}
          {activeTab === 'wind' && `${activePoint.hour.windMph} mph`}
        </span>
        <span className="text-base font-bold text-ink-muted">{activePoint.hour.condition}</span>
      </div>

      {/* SVG Graph */}
      <div className="w-full overflow-hidden rounded-xl border border-edge-subtle bg-canvas p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Hourly ${activeTab} chart`}
          className="h-auto w-full select-none overflow-visible"
        >
          {/* Horizontal gridlines & Y labels */}
          {yTicks.map((tick) => {
            const y = padTop + plotH - ((tick - minVal) / range) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={gridStroke}
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 5}
                  textAnchor="end"
                  fill={labelFill}
                  fontSize="13"
                  fontWeight="700"
                >
                  {tick}
                  {unitSuffix}
                </text>
              </g>
            );
          })}

          {/* Precipitation bars OR Temperature/Wind area + line */}
          {activeTab === 'precipitation' ? (
            coords.map((pt) => {
              const barH = Math.max(2, padTop + plotH - pt.y);
              const isSelected = pt.idx === activePoint.idx;
              return (
                <rect
                  key={pt.idx}
                  x={pt.x - barWidth / 2}
                  y={pt.y}
                  width={barWidth}
                  height={barH}
                  rx="4"
                  fill={strokeColor}
                  opacity={isSelected ? 1 : 0.65}
                />
              );
            })
          ) : (
            <>
              <path d={areaPath} fill={fillColor} />
              <path
                d={linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Every 3 hours (or every 6 hours on narrow phones) X-axis labels */}
          {coords.map((pt) => {
            const step = isNarrowPhone ? 6 : 3;
            if (pt.hour.hour % step !== 0) return null;
            return (
              <g key={`lbl-${pt.idx}`}>
                <line
                  x1={pt.x}
                  y1={padTop + plotH}
                  x2={pt.x}
                  y2={padTop + plotH + 5}
                  stroke={gridStroke}
                  strokeWidth="1.5"
                />
                <text
                  x={pt.x}
                  y={height - 12}
                  textAnchor="middle"
                  fill={labelFill}
                  fontSize={isNarrowPhone ? '18' : '13'}
                  fontWeight="700"
                >
                  {pt.hour.shortHour}
                </text>
              </g>
            );
          })}

          {/* Active marker & interactive hit targets */}
          <line
            x1={activePoint.x}
            y1={padTop}
            x2={activePoint.x}
            y2={padTop + plotH}
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeDasharray="3 3"
            opacity="0.7"
          />
          <circle
            cx={activePoint.x}
            cy={activePoint.y}
            r="7"
            fill={strokeColor}
            stroke={isLight ? '#ffffff' : '#080d17'}
            strokeWidth="2.5"
          />

          {coords.map((pt) => (
            <rect
              key={`hit-${pt.idx}`}
              x={pt.x - plotW / (hours.length * 2)}
              y={padTop}
              width={plotW / hours.length}
              height={plotH}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => onSelectHour(pt.idx)}
              onClick={() => onSelectHour(pt.idx)}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}

export default function ForecastPage({ location, theme, lang = 'en' }) {
  const [forecast, setForecast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('temperature');
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [selectedHourIdx, setSelectedHourIdx] = useState(12);
  const [isNarrowPhone, setIsNarrowPhone] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 639px)');
    setIsNarrowPhone(mq.matches);
    const onChange = (event) => setIsNarrowPhone(event.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const isLight = theme === 'light';
  const cityLabel = location?.displayName || location?.shortName || 'Your location';

  const loadForecast = useCallback(async () => {
    if (!location) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchLocationForecast(location);
      setForecast(data);
      setSelectedDayIdx(0);
      setSelectedHourIdx(12);
    } catch {
      setError(`Could not load the 8-day forecast for ${cityLabel}.`);
      setForecast(null);
    } finally {
      setLoading(false);
    }
  }, [location, cityLabel]);

  useEffect(() => {
    loadForecast();
  }, [loadForecast]);

  const selectedDay = forecast?.days?.[selectedDayIdx] || null;

  return (
    <div className="space-y-6">
      {/* Top Bar: Back to Home + Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/"
          className="wc-btn inline-flex min-h-[56px] items-center gap-2.5 rounded-2xl border-2 border-edge bg-surface px-5 py-3 text-[1.125rem] font-extrabold text-ink hover:border-amber-500 hover:bg-surface-hover"
        >
          <ArrowLeft className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
          <span>{t(lang, 'backToHome')}</span>
        </Link>

        {forecast?.timezone && (
          <span className="rounded-xl border border-edge-subtle bg-surface px-4 py-2 text-base font-bold text-ink-muted">
            {t(lang, 'timeZone')}: {forecast.timezone}
          </span>
        )}
      </div>

      {/* Loading State */}
      {loading && (
        <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-6 sm:p-8">
          <h1 className="font-display text-[2rem] font-extrabold text-ink">
            8-Day Forecast · {cityLabel}
          </h1>
          <p className="mt-3 text-[1.25rem] text-ink-muted">
            {t(lang, 'loadingForecast')}
          </p>
        </section>
      )}

      {/* Error State with Try Again */}
      {!loading && error && (
        <section
          role="alert"
          className={`wc-surface-card rounded-2xl border-2 p-6 sm:p-8 ${
            isLight ? 'border-red-700 bg-red-50' : 'border-red-500/70 bg-red-950/40'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={`mt-1 h-7 w-7 shrink-0 ${isLight ? 'text-red-700' : 'text-red-300'}`}
              aria-hidden="true"
            />
            <div className="space-y-4">
              <h1 className="font-display text-[2rem] font-extrabold text-ink">
                Forecast unavailable
              </h1>
              <p className="text-[1.25rem] text-ink">{error}</p>
              <button
                type="button"
                onClick={loadForecast}
                className="wc-btn inline-flex min-h-[56px] items-center gap-2.5 rounded-xl bg-amber-400 px-6 py-3 text-[1.125rem] font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <RefreshCw className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t(lang, 'tryAgain')}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Forecast Content */}
      {!loading && !error && forecast && selectedDay && (
        <>
          {/* Hourly Graph Section */}
          <section className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-7">
            <div className="flex flex-col gap-4 border-b border-edge-subtle pb-5 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h1 className="font-display text-[2rem] font-extrabold leading-tight text-ink">
                  {cityLabel} {t(lang, 'forecastTitle')}
                </h1>
                <p className="mt-1 text-[1.25rem] font-bold text-accent-text">
                  {selectedDay.fullDayName}, {selectedDay.shortDate} · High {selectedDay.highF}°F /
                  Low {selectedDay.lowF}°F
                </p>
              </div>

              {/* Tabs: Temperature, Precipitation, Wind */}
              <div
                role="tablist"
                aria-label="Forecast metric"
                className="grid grid-cols-1 gap-2 sm:grid-cols-3"
              >
                {TABS.map(({ id, labelKey, icon: Icon }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(id)}
                      className={`wc-btn inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl border-2 px-4 py-2.5 text-[1.125rem] font-extrabold ${
                        isActive
                          ? 'border-amber-500 bg-amber-400 text-slate-950 shadow-porch'
                          : 'border-edge bg-surface-alt text-ink hover:bg-surface-hover'
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>{t(lang, labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5">
              <HourlyChart
                hours={selectedDay.hours}
                activeTab={activeTab}
                isLight={isLight}
                isNarrowPhone={isNarrowPhone}
                selectedHourIdx={selectedHourIdx}
                onSelectHour={setSelectedHourIdx}
              />
            </div>
          </section>

          {/* 8 Day Cards: sideways scroll row on phones, clean grid on tablet/laptop */}
          <section
            aria-labelledby="daily-strip-heading"
            className="wc-card-enter wc-delay-1 wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
              <h2
                id="daily-strip-heading"
                className="font-display text-[1.75rem] font-extrabold text-ink sm:text-[2rem]"
              >
                {t(lang, 'forecastOutlook')}
              </h2>
              <span className="text-base font-bold text-ink-muted">
                {t(lang, 'forecastHint')}
              </span>
            </div>

            <div className="flex flex-nowrap gap-3 overflow-x-auto pb-2 snap-x md:grid md:grid-cols-4 md:overflow-visible md:pb-0 xl:grid-cols-8">
              {forecast.days.map((day, idx) => {
                const isSelected = idx === selectedDayIdx;
                return (
                  <button
                    key={day.dateStr}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedDayIdx(idx);
                      setSelectedHourIdx(12);
                    }}
                    className={`wc-btn flex min-h-[140px] w-[132px] shrink-0 snap-start flex-col items-center justify-between rounded-2xl border-2 p-3.5 text-center md:w-full ${
                      isSelected
                        ? 'border-amber-500 bg-amber-400 text-slate-950 shadow-porch'
                        : 'border-edge bg-surface-alt text-ink hover:border-amber-500 hover:bg-surface-hover'
                    }`}
                  >
                    <div>
                      <span className="block text-lg font-extrabold">{day.dayName}</span>
                      <span
                        className={`block text-sm font-bold ${
                          isSelected ? 'text-slate-900' : 'text-ink-muted'
                        }`}
                      >
                        {day.shortDate}
                      </span>
                    </div>

                    <WeatherIcon
                      type={day.iconType}
                      className={`my-2 h-8 w-8 shrink-0 ${
                        isSelected ? 'text-slate-950' : 'text-accent-text'
                      }`}
                    />

                    <div className="flex items-baseline gap-2 text-lg font-extrabold">
                      <span>{day.highF}°</span>
                      <span
                        className={`text-base font-bold ${
                          isSelected ? 'text-slate-800' : 'text-ink-muted'
                        }`}
                      >
                        {day.lowF}°
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
