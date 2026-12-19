import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { Link } from 'react-router-dom';
import {
  Accessibility,
  AlertTriangle,
  Building2,
  Car,
  CheckCircle2,
  Clock,
  ExternalLink,
  Hand,
  List,
  Lock,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  Snowflake,
  Sparkles,
  X,
} from 'lucide-react';
import {
  calculateDistanceMiles,
  getCurrentResident,
  requestShelterRide,
} from '../services/data';
import { loadSheltersForCity } from '../services/liveShelters';
import { t } from '../utils/i18n';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const FILTER_OPTIONS = [
  { id: 'all', label: 'All shelters' },
  { id: 'wheelchair', label: 'Wheelchair accessible' },
];

function parseCoords(item) {
  const lat = parseFloat(item?.lat);
  const lng = parseFloat(item?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function ShelterMapController({
  cityCenter,
  shelters,
  boundsRequestKey,
  selectedShelter,
  flyRequestKey,
  markerRefs,
  touchInteractive,
}) {
  const map = useMap();
  const lastBoundsKeyRef = useRef(0);
  const lastFlyKeyRef = useRef(0);

  useEffect(() => {
    if (boundsRequestKey <= 0 || boundsRequestKey === lastBoundsKeyRef.current) return;
    lastBoundsKeyRef.current = boundsRequestKey;
    if (flyRequestKey > 0 && selectedShelter) return;

    map.invalidateSize();
    const coordsList = (shelters || []).map(parseCoords).filter(Boolean);
    if (coordsList.length === 1) {
      map.flyTo([coordsList[0].lat, coordsList[0].lng], 14, { animate: true });
    } else if (coordsList.length > 1) {
      const bounds = L.latLngBounds(coordsList.map((c) => [c.lat, c.lng]));
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14, animate: true });
    } else if (cityCenter) {
      const fallback = parseCoords(cityCenter);
      if (fallback) {
        map.setView([fallback.lat, fallback.lng], 12, { animate: true });
      }
    }
  }, [map, boundsRequestKey, shelters, cityCenter, flyRequestKey, selectedShelter]);

  useEffect(() => {
    if (!selectedShelter || flyRequestKey <= 0 || flyRequestKey === lastFlyKeyRef.current) {
      return undefined;
    }
    lastFlyKeyRef.current = flyRequestKey;
    const coords = parseCoords(selectedShelter);
    if (!coords) return undefined;

    map.invalidateSize();
    map.flyTo([coords.lat, coords.lng], 15, { animate: true });

    const marker = markerRefs.current?.[selectedShelter.id];
    const timer = window.setTimeout(() => {
      markerRefs.current?.[selectedShelter.id]?.openPopup();
    }, 200);

    if (marker) {
      marker.openPopup();
    }

    return () => window.clearTimeout(timer);
  }, [map, selectedShelter, flyRequestKey, markerRefs]);

  useEffect(() => {
    if (touchInteractive) {
      map.dragging.enable();
      map.touchZoom.enable();
    } else {
      map.dragging.disable();
      map.touchZoom.disable();
    }
  }, [map, touchInteractive]);

  return null;
}

function createShelterPinIcon(shelter, isSelected) {
  const bg = isSelected
    ? '#38bdf8'
    : shelter.wheelchairAccessible
      ? '#10b981'
      : '#f59e0b';
  const text = '#080d17';
  const scale = isSelected ? 'transform:scale(1.18);' : '';
  const border = isSelected ? '3px solid #ffffff' : '2px solid #ffffff';
  const ring = isSelected
    ? '0 0 0 4px rgba(56,189,248,0.55), 0 0 24px 8px rgba(251,191,36,0.95)'
    : '0 0 14px 3px rgba(15,23,42,0.5)';

  return L.divIcon({
    className: 'warmcheck-shelter-pin',
    html: `
      <div style="display:inline-flex;align-items:center;gap:4px;background:${bg};color:${text};border:${border};border-radius:9999px;padding:${
        isSelected ? '5px 12px' : '4px 10px'
      };font-weight:800;font-size:${isSelected ? '13px' : '12px'};white-space:nowrap;box-shadow:${ring};${scale}">
        <span>${isSelected ? 'Selected' : shelter.wheelchairAccessible ? 'Accessible' : 'Shelter'}</span>
      </div>
    `,
    iconSize: isSelected ? [92, 34] : [78, 28],
    iconAnchor: isSelected ? [46, 17] : [39, 14],
    popupAnchor: [0, -16],
  });
}

export default function SheltersPage({ location, theme, lang = 'en' }) {
  const savedCityName = location?.displayName || location?.shortName || '';

  const [shelters, setShelters] = useState([]);
  const [currentResident, setCurrentResident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchingLive, setSearchingLive] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [dataSourceLabel, setDataSourceLabel] = useState('OpenStreetMap');
  const [loadError, setLoadError] = useState('');
  const [refreshWarning, setRefreshWarning] = useState('');

  const [activeCityLabel, setActiveCityLabel] = useState(savedCityName);
  const [searchedCity, setSearchedCity] = useState('');
  const [searchInput, setSearchInput] = useState('');

  const [viewMode, setViewMode] = useState('both'); // 'both' | 'list' | 'map'
  const [accessibilityFilter, setAccessibilityFilter] = useState('all');
  const [selectedShelter, setSelectedShelter] = useState(null);
  const [boundsRequestKey, setBoundsRequestKey] = useState(0);
  const [flyRequestKey, setFlyRequestKey] = useState(0);

  const [cityCenter, setCityCenter] = useState({
    lat: parseFloat(location.lat),
    lng: parseFloat(location.lng),
  });

  const markerRefs = useRef({});
  const mapSectionRef = useRef(null);
  const sheltersRef = useRef([]);
  const activeAbortRef = useRef(null);
  const loadedCityKeyRef = useRef('');

  useEffect(() => {
    sheltersRef.current = shelters;
  }, [shelters]);

  useEffect(() => {
    let active = true;
    getCurrentResident()
      .then((res) => {
        if (active && res) setCurrentResident(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [mapUnlocked, setMapUnlocked] = useState(false);
  const [showRadarLayer, setShowRadarLayer] = useState(false);

  // Ride Request Modal (only shown if resident has not registered a profile yet)
  const [rideModalShelter, setRideModalShelter] = useState(null);
  const [rideName, setRideName] = useState('');
  const [rideArea, setRideArea] = useState('Downtown');
  const [rideError, setRideError] = useState('');
  const [notice, setNotice] = useState(null);

  const isLight = theme === 'light';
  const orangeCardBorder = isLight ? 'border-amber-600' : 'border-amber-400/80';

  const showNotice = useCallback((text, tone = 'success') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const fetchCityShelters = useCallback(
    async (cityToLoad, { forceRefresh = false, isInitial = false } = {}) => {
      const targetCity = String(cityToLoad || '').trim();
      if (!targetCity) {
        setLoading(false);
        return;
      }

      const normalizedTarget = targetCity.toLowerCase().replace(/\s+/g, ' ');
      if (
        !forceRefresh &&
        loadedCityKeyRef.current === normalizedTarget &&
        activeAbortRef.current &&
        !activeAbortRef.current.signal.aborted
      ) {
        return;
      }

      // Abort any previous in-flight request before starting a new search
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }
      const controller = new AbortController();
      activeAbortRef.current = controller;
      loadedCityKeyRef.current = normalizedTarget;

      if (isInitial && sheltersRef.current.length === 0) {
        setLoading(true);
      } else {
        setSearchingLive(true);
      }
      setStatusMessage('');
      setLoadError('');
      setRefreshWarning('');

      try {
        const result = await loadSheltersForCity(targetCity, {
          forceRefresh,
          signal: controller.signal,
          lat: targetCity === savedCityName ? parseFloat(location.lat) : null,
          lng: targetCity === savedCityName ? parseFloat(location.lng) : null,
          onStatusChange: (msg) => {
            if (!controller.signal.aborted) {
              setStatusMessage(msg);
            }
          },
        });

        if (controller.signal.aborted) return;

        const list = Array.isArray(result?.shelters) ? result.shelters : [];
        setShelters(list);
        setActiveCityLabel(targetCity);
        setDataSourceLabel(result?.source || 'OpenStreetMap');

        const nextLat = parseFloat(result?.centerLat);
        const nextLng = parseFloat(result?.centerLng);
        if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) {
          setCityCenter({ lat: nextLat, lng: nextLng });
        } else {
          setCityCenter({ lat: parseFloat(location.lat), lng: parseFloat(location.lng) });
        }

        setSelectedShelter(null);
        setBoundsRequestKey((k) => k + 1);
      } catch (err) {
        if (err?.isCancelled || controller.signal.aborted) {
          return;
        }
        // Preserve previous shelters if any exist; never overwrite good results with [] on failure
        if (sheltersRef.current.length > 0) {
          setRefreshWarning("Couldn't refresh, showing last results");
        } else {
          setLoadError(
            err?.message ||
              'Could not load live shelter data from OpenStreetMap. Please try again.'
          );
        }
      } finally {
        if (activeAbortRef.current === controller) {
          setLoading(false);
          setSearchingLive(false);
          setStatusMessage('');
        }
      }
    },
    [location.lat, location.lng]
  );

  // Initial load ONLY when navbar selected city/coordinates change
  useEffect(() => {
    setSearchedCity('');
    setSearchInput('');
    fetchCityShelters(savedCityName, { isInitial: true });
    return () => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }
      loadedCityKeyRef.current = '';
    };
  }, [savedCityName, fetchCityShelters]);

  // Debounced city search (500ms)
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (!trimmed) {
      if (searchedCity) {
        setSearchedCity('');
        fetchCityShelters(savedCityName, { isInitial: false });
      }
      return undefined;
    }

    if (trimmed.length < 2 || trimmed.toLowerCase() === searchedCity.toLowerCase()) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      setSearchedCity(trimmed);
      fetchCityShelters(trimmed, { isInitial: false });
    }, 500);

    return () => window.clearTimeout(timerId);
  }, [searchInput, searchedCity, savedCityName, fetchCityShelters]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mq.matches);
    const onChange = (event) => setIsTouchDevice(event.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const enrichedShelters = useMemo(() => {
    const originLat = parseFloat(cityCenter.lat);
    const originLng = parseFloat(cityCenter.lng);
    return shelters
      .map((s) => {
        const coords = parseCoords(s);
        if (!coords) return null;
        return {
          ...s,
          lat: coords.lat,
          lng: coords.lng,
          distanceMiles: calculateDistanceMiles(originLat, originLng, coords.lat, coords.lng),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.distanceMiles - b.distanceMiles);
  }, [shelters, cityCenter.lat, cityCenter.lng]);

  const filteredShelters = useMemo(() => {
    if (accessibilityFilter === 'wheelchair') {
      return enrichedShelters.filter((s) => Boolean(s.wheelchairAccessible));
    }
    return enrichedShelters;
  }, [enrichedShelters, accessibilityFilter]);

  const closestShelter = useMemo(
    () => (enrichedShelters.length > 0 ? enrichedShelters[0] : null),
    [enrichedShelters]
  );

  const handleFocusOnMap = useCallback(
    (shelter) => {
      const coords = parseCoords(shelter);
      if (!coords) return;

      const normalized = { ...shelter, lat: coords.lat, lng: coords.lng };
      setSelectedShelter(normalized);
      if (viewMode === 'list') {
        setViewMode('both');
      }
      setFlyRequestKey((k) => k + 1);

      window.setTimeout(() => {
        if (typeof window !== 'undefined' && window.innerWidth < 1280) {
          const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          mapSectionRef.current?.scrollIntoView({
            behavior: prefersReduced ? 'auto' : 'smooth',
            block: 'start',
          });
        }
      }, 60);
    },
    [viewMode]
  );

  const handleRequestRideClick = async (shelter) => {
    if (currentResident) {
      try {
        const res = await requestShelterRide(shelter);
        setCurrentResident(res.resident);
        showNotice(
          `Ride request sent to volunteers for ${shelter.name}. Look for updates on your Resident or Volunteer page.`
        );
      } catch (err) {
        showNotice(err.message || 'Could not send ride request.', 'error');
      }
      return;
    }

    setRideArea(shelter.area || 'Downtown');
    setRideError('');
    setRideModalShelter(shelter);
  };

  const handleRideModalSubmit = async (e) => {
    e.preventDefault();
    if (!rideName.trim()) {
      setRideError('Please enter your name so volunteers know who to pick up.');
      return;
    }
    try {
      const res = await requestShelterRide(rideModalShelter, {
        name: rideName.trim(),
        area: rideArea,
      });
      setCurrentResident(res.resident);
      const shelterName = rideModalShelter.name;
      setRideModalShelter(null);
      setRideName('');
      showNotice(`Ride request to ${shelterName} sent to volunteers.`);
    } catch (err) {
      setRideError(err.message || 'Could not submit ride request.');
    }
  };

  const googleMapsSearchUrl = useMemo(() => {
    const cityForQuery = activeCityLabel || savedCityName || 'United States';
    const params = new URLSearchParams({
      api: '1',
      query: `shelter near ${cityForQuery}`,
    });
    return `https://www.google.com/maps/search/?${params.toString()}`;
  }, [activeCityLabel, savedCityName]);

  const touchInteractive = !isTouchDevice || mapUnlocked;

  if (loading) {
    return (
      <div className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-8 text-center space-y-2">
        <p className="text-xl font-bold text-accent-text">
          Loading shelters near {savedCityName || 'your city'} from OpenStreetMap...
        </p>
        {statusMessage && (
          <p className="text-base font-semibold text-ink-muted">{statusMessage}</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 xl:space-y-6">
      {/* Live Feedback Notice */}
      {notice && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 px-5 py-4 text-base font-bold shadow-porch ${
            notice.tone === 'error'
              ? isLight
                ? 'border-red-700 bg-red-50 text-red-900'
                : 'border-red-500 bg-red-950/60 text-red-100'
              : isLight
                ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                : 'border-emerald-500/70 bg-emerald-950/45 text-emerald-100'
          }`}
        >
          <span className="flex items-center gap-2.5">
            {notice.tone === 'error' ? (
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <span>{notice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            className="rounded-lg p-1 hover:bg-black/10"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Top Header + 2 Summary Cards */}
      <section
        aria-labelledby="shelters-heading"
        className={`wc-card-enter wc-surface-card rounded-2xl border-2 bg-surface p-5 shadow-porch sm:p-6 ${orangeCardBorder}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-edge-subtle pb-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-7 w-7 shrink-0 text-amber-400" aria-hidden="true" />
              <h1
                id="shelters-heading"
                className="font-display text-[clamp(1.45rem,4vw,1.875rem)] font-extrabold text-ink"
              >
                {t(lang, 'sheltersNear')} {activeCityLabel || location.shortName || location.displayName}
              </h1>
            </div>
            <p className="text-base text-ink-muted">
              {t(lang, 'sheltersSubtitle')}
            </p>
            <p className="text-sm font-bold text-ink-muted">
              {dataSourceLabel === 'Reference directory'
                ? t(lang, 'shelterFallbackNotice')
                : 'Live data from OpenStreetMap. Call ahead to confirm availability.'}
              {dataSourceLabel === 'OpenStreetMap (search)' && (
                <span className="ml-2 inline-block rounded-md border border-edge bg-canvas px-2 py-0.5 text-xs font-extrabold text-accent-text">
                  Source: OpenStreetMap (search)
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              fetchCityShelters(searchedCity || savedCityName, {
                forceRefresh: true,
                isInitial: false,
              })
            }
            disabled={searchingLive}
            className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2.5 text-base font-bold text-ink hover:border-amber-500 hover:bg-surface-hover disabled:opacity-60"
          >
            <RefreshCw
              className={`h-5 w-5 shrink-0 ${searchingLive ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{t(lang, 'refresh')}</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div
            className={`rounded-xl border-2 p-4 ${
              isLight ? 'border-emerald-700 bg-emerald-50' : 'border-emerald-500/50 bg-emerald-950/25'
            }`}
          >
            <div className="flex items-center justify-between text-sm font-bold text-ink-muted">
              <span>{t(lang, 'sheltersFound')}</span>
              <Building2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-3xl font-extrabold text-ink">
              {shelters.length}
            </p>
            <p className="mt-0.5 text-sm text-ink-muted">
              Within ~10 km of {activeCityLabel || location.displayName}
            </p>
          </div>

          <div
            className={`rounded-xl border-2 p-4 ${
              isLight ? 'border-amber-600 bg-amber-50' : 'border-amber-400/50 bg-amber-950/25'
            }`}
          >
            <div className="flex items-center justify-between text-sm font-bold text-ink-muted">
              <span>{t(lang, 'closestShelter')}</span>
              <Navigation className="h-5 w-5 text-amber-400" aria-hidden="true" />
            </div>
            {closestShelter ? (
              <>
                <p className="mt-1 truncate font-display text-xl font-extrabold text-ink">
                  {closestShelter.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-bold text-accent-text">
                    {closestShelter.distanceMiles} mi away
                  </span>
                  <button
                    type="button"
                    onClick={() => handleFocusOnMap(closestShelter)}
                    className="font-extrabold text-sky-link underline underline-offset-2"
                  >
                    {t(lang, 'showOnMap')}
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-2 text-base font-bold text-ink">
                No shelters found in this area
              </p>
            )}
          </div>
        </div>
      </section>

      {/* City Search, View Mode & Accessibility Filter */}
      <section
        aria-label="Search and filter shelters"
        className="wc-card-enter wc-delay-1 wc-surface-card rounded-2xl border-2 border-edge bg-surface p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = searchInput.trim();
              if (!trimmed) {
                setSearchedCity('');
                fetchCityShelters(savedCityName, { isInitial: false });
              } else {
                setSearchedCity(trimmed);
                fetchCityShelters(trimmed, { isInitial: false });
              }
            }}
            className="flex gap-2 md:col-span-8"
          >
            <div className="relative min-w-0 flex-1">
              <label htmlFor="shelter-search" className="sr-only">
                Search city for shelters
              </label>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="shelter-search"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t(lang, 'searchCityPlaceholder')}
                className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas py-2.5 pl-11 pr-4 text-base text-ink placeholder-ink-muted/70 focus:border-amber-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searchingLive}
              className="wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl bg-amber-400 px-4 text-base font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
            >
              {searchingLive ? t(lang, 'searching') : t(lang, 'search')}
            </button>
          </form>

          {/* View Mode Toggle: Both / List / Map */}
          <div className="flex rounded-xl border-2 border-edge bg-canvas p-1 md:col-span-4">
            {[
              { id: 'both', label: t(lang, 'listAndMap'), icon: Sparkles },
              { id: 'list', label: t(lang, 'listOnly'), icon: List },
              { id: 'map', label: t(lang, 'mapOnly'), icon: MapIcon },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-extrabold transition ${
                  viewMode === id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Supported Filter Chips & Google Maps Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAccessibilityFilter(opt.id)}
                className={`wc-btn min-h-[44px] rounded-xl border-2 px-3.5 py-1.5 text-sm font-bold ${
                  accessibilityFilter === opt.id
                    ? 'border-amber-400 bg-amber-400 text-slate-950'
                    : 'border-edge bg-canvas text-ink hover:bg-surface-alt'
                }`}
              >
                {opt.id === 'wheelchair' ? t(lang, 'wheelchairAccessible') : t(lang, 'allShelters')}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {searchingLive && (
              <span className="text-sm font-bold text-accent-text">
                {statusMessage || 'Searching OpenStreetMap shelters...'}
              </span>
            )}
            <a
              href={googleMapsSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-4 py-1.5 text-sm font-bold text-sky-link hover:border-sky-400 hover:bg-surface-hover"
            >
              <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Search on Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      {/* Partial Refresh Warning (keeps last valid results intact) */}
      {refreshWarning && shelters.length > 0 && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-sm sm:text-base font-bold ${
            isLight
              ? 'border-amber-700 bg-amber-50 text-amber-950'
              : 'border-amber-400/70 bg-amber-950/40 text-amber-100'
          }`}
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{refreshWarning}</span>
          </span>
          <button
            type="button"
            onClick={() =>
              fetchCityShelters(searchedCity || savedCityName, {
                forceRefresh: true,
                isInitial: false,
              })
            }
            disabled={searchingLive}
            className="wc-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-1.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
          >
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Error State with Retry Button (only when no previous results exist) */}
      {loadError && shelters.length === 0 && (
        <div
          role="alert"
          className={`wc-surface-card rounded-2xl border-2 p-6 text-center space-y-4 ${
            isLight ? 'border-red-700 bg-red-50 text-red-950' : 'border-red-400 bg-red-950/50 text-red-50'
          }`}
        >
          <p className="text-xl font-extrabold">Unable to load live shelters</p>
          <p className="text-base">{loadError}</p>
          <button
            type="button"
            onClick={() =>
              fetchCityShelters(searchedCity || savedCityName, {
                forceRefresh: true,
                isInitial: false,
              })
            }
            className="wc-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-2.5 text-base font-extrabold text-slate-950 hover:bg-amber-300"
          >
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Try again</span>
          </button>
        </div>
      )}

      {/* Main Content: Shelter List and/or Interactive Leaflet Map */}
      {(!loadError || shelters.length > 0) && (
        <div
          className={`grid grid-cols-1 gap-6 ${
            viewMode === 'both' ? 'xl:grid-cols-12' : ''
          }`}
        >
          {/* Shelter Cards List */}
          {viewMode !== 'map' && (
            <section
              aria-label="OpenStreetMap shelter directory"
              className={`space-y-4 ${viewMode === 'both' ? 'xl:col-span-7' : ''}`}
            >
              {searchingLive && filteredShelters.length === 0 ? (
                <div className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-8 text-center space-y-2">
                  <p className="text-xl font-bold text-accent-text">
                    Loading shelters near {searchInput.trim() || activeCityLabel}...
                  </p>
                  {statusMessage && (
                    <p className="text-base font-semibold text-ink-muted">{statusMessage}</p>
                  )}
                </div>
              ) : filteredShelters.length === 0 ? (
                <div className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-8 text-center space-y-4">
                  <p className="text-xl font-bold text-ink">
                    No shelters found in this area on OpenStreetMap. Try a nearby larger city.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {accessibilityFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setAccessibilityFilter('all')}
                        className="wc-btn inline-flex min-h-[48px] items-center rounded-xl bg-amber-400 px-5 py-2.5 text-base font-extrabold text-slate-950 hover:bg-amber-300"
                      >
                        Show all shelters
                      </button>
                    )}
                    <a
                      href={googleMapsSearchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-5 py-2.5 text-base font-extrabold text-sky-link hover:border-sky-400 hover:bg-surface-hover"
                    >
                      <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Search on Google Maps</span>
                      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ) : (
                filteredShelters.map((shelter) => {
                  const isSelected = selectedShelter?.id === shelter.id;

                  return (
                    <article
                      key={shelter.id}
                      onClick={() => handleFocusOnMap(shelter)}
                      className={`wc-surface-card cursor-pointer rounded-2xl border-2 bg-surface p-5 shadow-porch transition ${
                        isSelected
                          ? `${orangeCardBorder} ring-2 ring-amber-400/50`
                          : 'border-edge hover:border-amber-500/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-display text-xl font-extrabold text-ink sm:text-2xl">
                              {shelter.name}
                            </h2>
                            {closestShelter?.id === shelter.id && (
                              <span className="rounded-lg bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-slate-950">
                                Closest
                              </span>
                            )}
                            {shelter.source === 'OpenStreetMap (search)' && (
                              <span className="rounded-lg border border-edge bg-canvas px-2.5 py-0.5 text-xs font-extrabold text-accent-text">
                                Source: OpenStreetMap (search)
                              </span>
                            )}
                            {shelter.wheelchairAccessible && (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-extrabold text-ink">
                                <Accessibility className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>Wheelchair accessible</span>
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-base text-ink-muted">
                            {shelter.address} ·{' '}
                            <span className="font-bold text-sky-link">
                              {shelter.distanceMiles} mi away
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* Contact & Hours */}
                      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-edge-subtle pt-3 text-sm text-ink-muted">
                        {shelter.phone && shelter.phone !== 'Not listed' ? (
                          <a
                            href={`tel:${shelter.phone.replace(/[^0-9+]/g, '')}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 font-extrabold text-sky-link underline underline-offset-2"
                          >
                            <Phone className="h-4 w-4" aria-hidden="true" />
                            <span>{shelter.phone}</span>
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-ink-muted">
                            <Phone className="h-4 w-4" aria-hidden="true" />
                            <span>Not listed</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                          <Clock className="h-4 w-4 text-accent-text" aria-hidden="true" />
                          <span>{shelter.hours || 'Hours not listed'}</span>
                        </span>
                      </div>

                      {/* Action Buttons */}
                      <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRequestRideClick(shelter);
                          }}
                          className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-4 py-2 text-sm font-extrabold text-ink hover:border-amber-400 hover:bg-surface-hover"
                        >
                          <Car className="h-5 w-5 text-amber-400" aria-hidden="true" />
                          <span>{t(lang, 'requestRideHere')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFocusOnMap(shelter);
                          }}
                          className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-4 py-2 text-sm font-bold text-ink hover:border-sky-400 hover:bg-surface-hover"
                        >
                          <MapPin className="h-4 w-4 text-sky-link" aria-hidden="true" />
                          <span>{t(lang, 'showOnMap')}</span>
                        </button>

                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${shelter.lat},${shelter.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-4 py-2 text-sm font-bold text-sky-link hover:border-sky-400 hover:bg-surface-hover"
                        >
                          <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{t(lang, 'getDirections')}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          )}

          {/* Interactive Shelter Map */}
          {viewMode !== 'list' && (
            <aside
              ref={mapSectionRef}
              aria-label="Shelter map view"
              className={viewMode === 'both' ? 'xl:col-span-5' : ''}
            >
              <div className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-4 shadow-porch xl:sticky xl:top-24">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-ink">
                      {t(lang, 'shelterMapTitle')}
                    </h2>
                    <p className="text-sm text-ink-muted">
                      Centered on {activeCityLabel || location.displayName}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRadarLayer((prev) => !prev)}
                      aria-pressed={showRadarLayer}
                      className={`wc-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold ${
                        showRadarLayer
                          ? 'border-sky-500 bg-sky-500/20 text-ink'
                          : 'border-edge bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{showRadarLayer ? t(lang, 'radarOn') : t(lang, 'weatherRadar')}</span>
                    </button>

                    {isTouchDevice && (
                      <button
                        type="button"
                        onClick={() => setMapUnlocked((prev) => !prev)}
                        aria-pressed={mapUnlocked}
                        className={`wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-sm font-extrabold ${
                          mapUnlocked
                            ? 'border-amber-500 bg-amber-400 text-slate-950'
                            : 'border-edge bg-canvas text-ink'
                        }`}
                      >
                        {mapUnlocked ? (
                          <>
                            <Lock className="h-4 w-4" aria-hidden="true" />
                            <span>Lock map</span>
                          </>
                        ) : (
                          <>
                            <Hand className="h-4 w-4" aria-hidden="true" />
                            <span>Move map</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative z-0 isolate overflow-hidden rounded-2xl border-2 border-edge bg-canvas h-[300px] sm:h-[400px] lg:h-[460px]">
                  <MapContainer
                    center={[cityCenter.lat, cityCenter.lng]}
                    zoom={12}
                    scrollWheelZoom={false}
                    dragging={!isTouchDevice}
                    touchZoom={!isTouchDevice}
                    className="h-full w-full"
                  >
                    <ShelterMapController
                      cityCenter={cityCenter}
                      shelters={filteredShelters}
                      boundsRequestKey={boundsRequestKey}
                      selectedShelter={selectedShelter}
                      flyRequestKey={flyRequestKey}
                      markerRefs={markerRefs}
                      touchInteractive={touchInteractive}
                    />

                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      className="osm-base-tiles"
                    />

                    {showRadarLayer && (
                      <TileLayer
                        attribution="Radar: Iowa Environmental Mesonet"
                        url="https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png"
                        opacity={0.55}
                      />
                    )}

                    {/* Shelter Markers ONLY */}
                    {filteredShelters.map((shelter) => {
                      const isSelected = selectedShelter?.id === shelter.id;
                      return (
                        <Marker
                          key={shelter.id}
                          position={[parseFloat(shelter.lat), parseFloat(shelter.lng)]}
                          icon={createShelterPinIcon(shelter, isSelected)}
                          zIndexOffset={isSelected ? 1000 : 0}
                          ref={(instance) => {
                            if (instance) {
                              markerRefs.current[shelter.id] = instance;
                            } else {
                              delete markerRefs.current[shelter.id];
                            }
                          }}
                          eventHandlers={{
                            click: () => setSelectedShelter(shelter),
                          }}
                        >
                          <Popup>
                            <div className="space-y-1 text-slate-900">
                              <div className="text-sm font-extrabold">{shelter.name}</div>
                              {shelter.source === 'OpenStreetMap (search)' && (
                                <span className="rounded-lg border border-edge bg-canvas px-2 py-0.5 text-[11px] font-extrabold text-accent-text">
                                  Source: OpenStreetMap (search)
                                </span>
                              )}
                              {shelter.wheelchairAccessible && (
                                <div className="text-xs font-bold text-emerald-700">
                                  Wheelchair accessible
                                </div>
                              )}
                              <div className="text-xs">{shelter.address}</div>
                              <div className="text-xs font-bold text-sky-700">
                                {shelter.distanceMiles} mi away
                              </div>
                              <div className="text-xs">{shelter.hours}</div>
                              <div className="text-xs font-bold">{shelter.phone}</div>
                              <a
                                href={`https://www.google.com/maps/dir/?api=1&destination=${shelter.lat},${shelter.lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-block text-xs font-extrabold text-sky-700 underline"
                              >
                                Get directions
                              </a>
                            </div>
                          </Popup>
                        </Marker>
                      );
                    })}
                  </MapContainer>
                </div>

                {/* Map Legend */}
                <div className="mt-3 flex flex-wrap gap-4 text-xs font-bold text-ink-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-amber-400" /> Shelter
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-emerald-500" /> Wheelchair accessible
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-sky-400 ring-2 ring-white" /> Selected
                  </span>
                </div>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Helpful Link to Resident page */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-edge bg-surface p-4 text-sm text-ink-muted">
        <span>
          Need someone to check on you at home instead? Use the Resident check-in page.
        </span>
        <Link
          to="/resident"
          className="font-extrabold text-accent-text underline underline-offset-4"
        >
          Go to Resident Check-In &rarr;
        </Link>
      </div>

      {/* RIDE REQUEST MODAL (if guest has not registered a resident profile yet) */}
      {rideModalShelter && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ride-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleRideModalSubmit}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border-2 border-edge bg-surface p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-edge-subtle pb-3">
              <h2 id="ride-modal-title" className="font-display text-xl font-extrabold text-ink">
                Request a Ride to Shelter
              </h2>
              <button
                type="button"
                onClick={() => setRideModalShelter(null)}
                aria-label="Close dialog"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-1.5 text-ink-muted hover:bg-surface-alt hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-sm text-ink-muted">
              Volunteers will see your pickup request to{' '}
              <strong className="text-ink">{rideModalShelter.name}</strong>.
            </p>

            {rideError && (
              <p className="rounded-xl border border-red-500 bg-red-950/40 px-3 py-2 text-sm font-bold text-red-200">
                {rideError}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-bold text-ink">
                  Your name <span className="text-amber-400">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={rideName}
                  onChange={(e) => setRideName(e.target.value)}
                  placeholder="e.g., Dorothy Alvarez"
                  className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-bold text-ink">
                  Your neighborhood or area
                </label>
                <input
                  type="text"
                  value={rideArea}
                  onChange={(e) => setRideArea(e.target.value)}
                  placeholder="e.g., Downtown"
                  className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                />
              </div>
            </div>

            <button
              type="submit"
              className="wc-btn min-h-[52px] w-full rounded-xl bg-amber-400 py-3 text-base font-extrabold text-slate-950 hover:bg-amber-300"
            >
              Send Ride Request to Volunteers
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
