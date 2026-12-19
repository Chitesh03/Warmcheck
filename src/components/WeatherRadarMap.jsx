import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { Building2, CloudRain, Hand, Lock, RefreshCw } from 'lucide-react';
import { formatLocationDateTime } from '../utils/formatTime';
import { loadSheltersForCity } from '../services/liveShelters';
import { t } from '../utils/i18n';

const RADAR_REFRESH_MS = 5 * 60 * 1000;

function MapController({ lat, lng, touchInteractive }) {
  const map = useMap();

  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);

  useEffect(() => {
    const container = map.getContainer();
    if (touchInteractive) {
      map.dragging.enable();
      map.touchZoom.enable();
      container.style.touchAction = 'none';
    } else {
      map.dragging.disable();
      map.touchZoom.disable();
      container.style.touchAction = 'pan-y';
    }
  }, [touchInteractive, map]);

  useEffect(() => {
    const container = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  return null;
}

export default function WeatherRadarMap({ location, theme, lang = 'en' }) {
  const [radarUpdatedAt, setRadarUpdatedAt] = useState(() => Date.now());
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [mapUnlocked, setMapUnlocked] = useState(false);
  const [showWarmingLayer, setShowWarmingLayer] = useState(false);
  const [warmingCentres, setWarmingCentres] = useState([]);
  const isLight = theme === 'light';
  const orangeCardBorder = isLight ? 'border-amber-600' : 'border-amber-400/80';

  const cityLookup = location?.displayName || location?.shortName || '';
  useEffect(() => {
    if (!showWarmingLayer || !cityLookup) return;
    loadSheltersForCity(cityLookup, { lat: location?.lat, lng: location?.lng })
      .then((res) => setWarmingCentres(Array.isArray(res?.shelters) ? res.shelters.slice(0, 20) : []))
      .catch(() => {});
  }, [showWarmingLayer, cityLookup, location?.lat, location?.lng]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(pointer: coarse)');
      setIsTouchDevice(mq.matches);
      const onChange = (event) => setIsTouchDevice(event.matches);
      mq.addEventListener?.('change', onChange);
      return () => mq.removeEventListener?.('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setRadarUpdatedAt(Date.now());
    }, RADAR_REFRESH_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const porchIcon = useMemo(
    () =>
      L.divIcon({
        className: 'warmcheck-porch-pin',
        html: isLight
          ? `
          <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
            <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(251,191,36,0.45);box-shadow:0 0 18px 6px rgba(245,158,11,0.8);"></span>
            <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#fbbf24;border:2px solid #fffbeb;"></span>
          </div>
        `
          : `
          <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
            <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(223,208,184,0.42);box-shadow:0 0 18px 6px rgba(148,137,121,0.75);"></span>
            <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#dfd0b8;border:2px solid #222831;"></span>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
      }),
    [isLight]
  );

  const warmingIcon = useMemo(
    () =>
      L.divIcon({
        className: 'warmcheck-warming-pin',
        html: `<div style="padding:2px 7px;border-radius:9999px;background:#0ea5e9;color:#080d17;border:2px solid #fff;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 2px 8px rgba(14,165,233,0.65);">Warm</div>`,
        iconSize: [44, 20],
        iconAnchor: [22, 10],
      }),
    []
  );

  const cityLabel = location?.displayName || location?.shortName || 'Your location';
  const touchInteractive = !isTouchDevice || mapUnlocked;
  const radarUrl = `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png?t=${radarUpdatedAt}`;
  const updatedTimeText = formatLocationDateTime(
    new Date(radarUpdatedAt).toISOString(),
    location?.timezone
  );

  return (
    <section
      aria-labelledby="radar-heading"
      className={`wc-card-enter wc-delay-2 wc-surface-card flex h-full w-full flex-col rounded-2xl border-2 bg-surface p-4 shadow-porch sm:p-6 xl:p-5 ${orangeCardBorder}`}
    >
      <div className="flex flex-col gap-3 border-b border-edge-subtle pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2.5">
              <CloudRain className="h-7 w-7 shrink-0 text-sky-link" aria-hidden="true" />
              <h2
                id="radar-heading"
                className="font-display text-[2rem] font-extrabold leading-tight text-ink"
              >
                {t(lang, 'rainSnowRadar')}
              </h2>
            </div>
            <p className="text-[1.25rem] leading-snug text-ink-muted">
              {t(lang, 'radarHint')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowWarmingLayer((p) => !p)}
              aria-pressed={showWarmingLayer}
              className={`wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-extrabold ${
                showWarmingLayer
                  ? 'border-sky-400 bg-sky-500 text-slate-950'
                  : 'border-edge bg-surface text-ink hover:bg-surface-hover'
              }`}
            >
              <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{showWarmingLayer ? t(lang, 'centresOn') : t(lang, 'warmingCentres')}</span>
            </button>

            <button
              type="button"
              onClick={() => setRadarUpdatedAt(Date.now())}
              className="wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover"
            >
              <RefreshCw className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
              <span>{t(lang, 'refresh')}</span>
            </button>
          </div>
        </div>

        {isTouchDevice && (
          <button
            type="button"
            onClick={() => setMapUnlocked((prev) => !prev)}
            aria-pressed={mapUnlocked}
            className={`wc-btn inline-flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-xl border-2 px-5 py-3 text-[1.25rem] font-extrabold ${
              mapUnlocked
                ? 'border-amber-500 bg-amber-400 text-slate-950'
                : 'border-edge bg-surface text-ink hover:border-amber-500 hover:bg-surface-hover'
            }`}
          >
            {mapUnlocked ? (
              <>
                <Lock className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Lock map to scroll page</span>
              </>
            ) : (
              <>
                <Hand className="h-6 w-6 shrink-0 text-ink" aria-hidden="true" />
                <span>Move map</span>
              </>
            )}
          </button>
        )}
      </div>

      <div className="relative z-0 isolate mt-3 flex-1 overflow-hidden rounded-2xl border-2 border-edge bg-canvas min-h-[280px] sm:min-h-[340px] xl:min-h-[260px]">
        <MapContainer
          center={[location.lat, location.lng]}
          zoom={9}
          scrollWheelZoom={false}
          dragging={!isTouchDevice}
          touchZoom={!isTouchDevice}
          className="h-[280px] w-full sm:h-[340px] xl:h-full xl:min-h-[260px]"
        >
          <MapController
            lat={location.lat}
            lng={location.lng}
            touchInteractive={touchInteractive}
          />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            className="osm-base-tiles"
          />
          <TileLayer
            key={radarUpdatedAt}
            attribution='Precipitation radar: <a href="https://mesonet.agron.iastate.edu/">Iowa Environmental Mesonet</a>'
            url={radarUrl}
            opacity={0.62}
          />
          <Marker position={[location.lat, location.lng]} icon={porchIcon}>
            <Popup>
              <span className="text-base font-bold text-slate-900">{cityLabel}</span>
            </Popup>
          </Marker>
          {showWarmingLayer &&
            warmingCentres.map((c) => (
              <Marker key={c.id} position={[c.lat, c.lng]} icon={warmingIcon}>
                <Popup>
                  <div className="text-slate-900 space-y-0.5">
                    <p className="text-sm font-extrabold">{c.name}</p>
                    <p className="text-xs">{c.address}</p>
                    <p className="text-xs font-bold">{c.hours}</p>
                  </div>
                </Popup>
              </Marker>
            ))}
        </MapContainer>
      </div>

      <div className="mt-3 flex flex-col gap-1 text-[1.125rem] text-ink-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <span>Updated {updatedTimeText || 'just now'} (5 min auto)</span>
        <span>Iowa Environmental Mesonet · OpenStreetMap</span>
      </div>
    </section>
  );
}
