import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  AlertTriangle,
  Award,
  Building2,
  CheckCircle2,
  Database,
  ExternalLink,
  Filter,
  Flame,
  Hand,
  Lock,
  LogOut,
  MapPin,
  Navigation,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  claimCaseForVolunteer,
  getResidents,
  markCaseContacted,
  markCaseResolved,
  recordVolunteerCaseMetric,
  seedSampleNeighborhood,
} from '../services/data';
import { getMaskedPhoneDisplay, isVolunteerVerified, resolveDisplayName } from '../services/auth';
import { loadSheltersForCity } from '../services/liveShelters';
import { buildPostStormReport, getEmergencyMode, setEmergencyMode } from '../services/features';
import { haversineKm, planFiveStopRoute } from '../utils/geo';
import { formatLocationDateTime, resolveUSCityTimezone } from '../utils/formatTime';
import { t } from '../utils/i18n';
import RoutePlannerPanel from './RoutePlannerPanel';
import NeighbourhoodHeatmap from './NeighbourhoodHeatmap';
import ResourceRequestsPanel from './ResourceRequestsPanel';
import VolunteerBadgesPanel from './VolunteerBadgesPanel';

const NEED_FILTERS = [
  { id: 'all', label: 'All needs' },
  { id: 'No heat', label: '🔥 No heat' },
  { id: 'Medication', label: '💊 Medication' },
  { id: 'Food', label: '🍞 Food' },
  { id: 'Stuck', label: '🚗 Stuck' },
  { id: 'Power out', label: '⚡ Power out' },
  { id: 'medical', label: '🏥 Medical flag' },
  { id: 'pets', label: '🐾 Pets' },
  { id: 'fire', label: '🔥 Fire evac' },
];

const RADIUS_OPTIONS = [
  { id: 0, label: 'Any distance' },
  { id: 2, label: 'Within 2 km' },
  { id: 5, label: 'Within 5 km' },
  { id: 10, label: 'Within 10 km' },
];

const EMERGENCY_PIN_META = {
  'No heat': { shortLabel: 'No heat', color: '#f97316', glow: 'rgba(249,115,22,0.75)' },
  'Medical problem': { shortLabel: 'Medical', color: '#ef4444', glow: 'rgba(239,68,68,0.8)' },
  Food: { shortLabel: 'Food', color: '#f59e0b', glow: 'rgba(245,158,11,0.75)' },
  'Food or water': { shortLabel: 'Food', color: '#f59e0b', glow: 'rgba(245,158,11,0.75)' },
  Medication: { shortLabel: 'Meds', color: '#ec4899', glow: 'rgba(236,72,153,0.75)' },
  'Power out': { shortLabel: 'Power', color: '#eab308', glow: 'rgba(234,179,8,0.78)' },
  'Power outage': { shortLabel: 'Power', color: '#eab308', glow: 'rgba(234,179,8,0.78)' },
  Stuck: { shortLabel: 'Stuck', color: '#38bdf8', glow: 'rgba(56,189,248,0.78)' },
  'Transport to a shelter': { shortLabel: 'Ride', color: '#38bdf8', glow: 'rgba(56,189,248,0.78)' },
  'Something else': { shortLabel: 'Help', color: '#fb923c', glow: 'rgba(251,146,60,0.75)' },
};

function getResidentPinCoords(resident, fallbackLocation) {
  const lat = resident?.helpRequest?.lat ?? resident?.lat ?? fallbackLocation.lat;
  const lng = resident?.helpRequest?.lng ?? resident?.lng ?? fallbackLocation.lng;
  return { lat, lng };
}

function createPinIcon(resident, routeNumber = null) {
  if (routeNumber) {
    return L.divIcon({
      className: 'warmcheck-route-pin',
      html: `<div style="width:32px;height:32px;border-radius:9999px;background:#fbbf24;color:#080d17;display:flex;align-items:center;justify-content:center;border:3px solid #ffffff;font-weight:900;font-size:15px;box-shadow:0 0 14px rgba(251,191,36,0.9);">${routeNumber}</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -16],
    });
  }

  if (resident.status === 'needs_help') {
    const firstChoice = resident?.helpRequest?.choices?.[0];
    const meta = EMERGENCY_PIN_META[firstChoice] || EMERGENCY_PIN_META['Something else'];
    return L.divIcon({
      className: 'warmcheck-emergency-pin',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
          <div style="width:30px;height:30px;border-radius:9999px;background:${meta.color};color:#080d17;display:flex;align-items:center;justify-content:center;border:2px solid #ffffff;font-weight:900;font-size:13px;box-shadow:0 0 16px 4px ${meta.glow};">!</div>
          <span style="margin-top:2px;padding:1px 6px;border-radius:6px;background:rgba(8,13,23,0.92);color:#fff;font-size:10px;font-weight:800;white-space:nowrap;border:1px solid ${meta.color};">${meta.shortLabel}</span>
        </div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
      popupAnchor: [0, -20],
    });
  }

  const colorMap = {
    red: { bg: '#ef4444', glow: 'rgba(239,68,68,0.75)' },
    yellow: { bg: '#facc15', glow: 'rgba(250,204,21,0.75)' },
    green: { bg: '#22c55e', glow: 'rgba(34,197,94,0.75)' },
  };
  const palette = colorMap[resident.statusDisplay?.colorGroup || 'green'] || colorMap.green;
  return L.divIcon({
    className: 'warmcheck-porch-dot',
    html: `<div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;"><span style="position:absolute;inset:0;border-radius:9999px;background:${palette.glow};box-shadow:0 0 12px 3px ${palette.glow};"></span><span style="position:relative;width:12px;height:12px;border-radius:9999px;background:${palette.bg};border:2px solid #fff;"></span></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -12],
  });
}

function createShelterIcon() {
  return L.divIcon({
    className: 'warmcheck-shelter-mini',
    html: `<div style="padding:2px 7px;border-radius:9999px;background:#0ea5e9;color:#080d17;border:2px solid #fff;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 2px 8px rgba(14,165,233,0.6);">Shelter</div>`,
    iconSize: [52, 22],
    iconAnchor: [26, 11],
  });
}

function DashboardMapController({
  centerLat,
  centerLng,
  selectedResident,
  zoomRequestKey,
  markerRefs,
  touchInteractive,
}) {
  const map = useMap();

  useEffect(() => {
    map.setView([centerLat, centerLng], 12, { animate: true });
  }, [centerLat, centerLng, map]);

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
    if (!selectedResident || !zoomRequestKey) return;
    const { lat, lng } = getResidentPinCoords(selectedResident, { lat: centerLat, lng: centerLng });
    map.flyTo([lat, lng], 14, { animate: true, duration: 0.6 });
    markerRefs.current[selectedResident.id]?.openPopup();
  }, [selectedResident, zoomRequestKey, centerLat, centerLng, map, markerRefs]);

  return null;
}

function getStatusBadgeClasses(colorGroup, isLight) {
  if (colorGroup === 'red') return 'bg-red-600 text-white';
  if (colorGroup === 'yellow') return 'bg-amber-400 text-slate-950';
  return isLight ? 'bg-emerald-600 text-white' : 'bg-emerald-500 text-slate-950';
}

export default function VolunteerDashboard({ session, location, theme, lang = 'en', onLogout }) {
  const [residents, setResidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');

  const [activeTab, setActiveTab] = useState('queue'); // queue | heatmap | resources | badges
  const [needFilter, setNeedFilter] = useState('all');
  const [radiusKm, setRadiusKm] = useState(0);
  const [routeActive, setRouteActive] = useState(false);
  const [showSheltersLayer, setShowSheltersLayer] = useState(false);
  const [shelters, setShelters] = useState([]);
  const [emergencyMode, setEmergencyModeState] = useState(() => getEmergencyMode());

  const [selectedResidentId, setSelectedResidentId] = useState(null);
  const [zoomRequestKey, setZoomRequestKey] = useState(0);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [mapUnlocked, setMapUnlocked] = useState(false);

  const markerRefs = useRef({});
  const mapSectionRef = useRef(null);

  const isLight = theme === 'light';
  const cityLabel = location?.displayName || location?.shortName || 'Your area';
  const volunteerKey = String(session?.email || session?.userId || 'default').toLowerCase();
  const isVerified =
    session?.role === 'admin' ||
    Boolean(session?.verified) ||
    isVolunteerVerified(session?.email) ||
    isVolunteerVerified(session?.userId);

  const loadResidents = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await getResidents();
      setResidents(list);
    } catch (err) {
      setLoadError(err?.message || 'Could not load resident check-ins right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResidents();
    const onModeChange = (e) => setEmergencyModeState(e.detail || getEmergencyMode());
    window.addEventListener('warmcheck-mode-changed', onModeChange);
    return () => window.removeEventListener('warmcheck-mode-changed', onModeChange);
  }, [loadResidents]);

  useEffect(() => {
    if (!showSheltersLayer || shelters.length > 0) return;
    loadSheltersForCity(cityLabel, { lat: location?.lat, lng: location?.lng })
      .then((res) => setShelters(Array.isArray(res?.shelters) ? res.shelters.slice(0, 25) : []))
      .catch(() => {});
  }, [showSheltersLayer, cityLabel, shelters.length, location?.lat, location?.lng]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mq.matches);
    const onChange = (event) => setIsTouchDevice(event.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const enrichedResidents = useMemo(() => {
    const statusOrder = { needs_help: 0, missed: 1, due: 2, safe: 3 };
    return [...residents]
      .map((r) => {
        const coords = getResidentPinCoords(r, location);
        const distanceKm = haversineKm(location.lat, location.lng, coords.lat, coords.lng);
        return { ...r, distanceKm, lat: coords.lat, lng: coords.lng };
      })
      .sort((a, b) => {
        const scoreDiff = (b.priority?.score || 0) - (a.priority?.score || 0);
        if (scoreDiff !== 0) return scoreDiff;
        return (statusOrder[a.status] ?? 4) - (statusOrder[b.status] ?? 4);
      });
  }, [residents, location]);

  const filteredResidents = useMemo(() => {
    return enrichedResidents.filter((r) => {
      if (radiusKm > 0 && r.distanceKm > radiusKm) return false;
      if (needFilter === 'all') return true;
      const choices = Array.isArray(r.helpRequest?.choices) ? r.helpRequest.choices : [];
      if (needFilter === 'medical') return Boolean(r.usesMedicalEquipment);
      if (needFilter === 'pets') return Boolean(r.hasPets);
      if (needFilter === 'fire') return r.fireStatus && r.fireStatus !== 'none';
      if (needFilter === 'Food') return choices.includes('Food') || choices.includes('Food or water');
      if (needFilter === 'Power out') return choices.includes('Power out') || choices.includes('Power outage');
      if (needFilter === 'Stuck') return choices.includes('Stuck') || choices.includes('Transport to a shelter');
      return choices.includes(needFilter) || (needFilter === 'No heat' && !r.hasHeating);
    });
  }, [enrichedResidents, needFilter, radiusKm]);

  const activeResidents = useMemo(
    () => filteredResidents.filter((r) => r.volunteerStatus !== 'resolved'),
    [filteredResidents]
  );
  const resolvedResidents = useMemo(
    () => filteredResidents.filter((r) => r.volunteerStatus === 'resolved'),
    [filteredResidents]
  );

  const routePlan = useMemo(() => {
    if (!routeActive) return null;
    const candidates = activeResidents
      .filter((r) => r.status !== 'safe' || r.fireStatus === 'need_ride')
      .map((r) => ({
        id: r.id,
        name: r.name,
        lat: r.lat,
        lng: r.lng,
        priorityScore: r.priority?.score || 0,
        addressLabel: isVerified ? r.helpRequest?.address || r.area : `${r.area} (approx)`,
      }));
    return planFiveStopRoute(location, candidates, 5);
  }, [routeActive, activeResidents, location, isVerified]);

  const routeNumberMap = useMemo(() => {
    const m = {};
    for (const s of routePlan?.stops || []) {
      m[s.id] = s.stopNumber;
    }
    return m;
  }, [routePlan]);

  const selectedResident = useMemo(
    () => enrichedResidents.find((r) => r.id === selectedResidentId) || null,
    [enrichedResidents, selectedResidentId]
  );

  async function handleClaimCase(resident) {
    setBusyId(resident.id);
    setLoadError('');
    try {
      await claimCaseForVolunteer(resident.id, resolveDisplayName(session?.name, session?.email));
      await recordVolunteerCaseMetric(volunteerKey, 'claim', resident);
      setBannerMsg(`Claimed ${resident.name}.`);
      await loadResidents();
    } catch (err) {
      setLoadError(err?.message || 'Could not claim case.');
    } finally {
      setBusyId('');
    }
  }

  async function handleContacted(resident) {
    setBusyId(resident.id);
    setLoadError('');
    try {
      await markCaseContacted(resident.id);
      await recordVolunteerCaseMetric(volunteerKey, 'contact', resident);
      setBannerMsg(`Marked ${resident.name} contacted.`);
      await loadResidents();
    } catch (err) {
      setLoadError(err?.message || 'Could not update case status.');
    } finally {
      setBusyId('');
    }
  }

  async function handleResolved(resident) {
    setBusyId(resident.id);
    setLoadError('');
    try {
      await markCaseResolved(resident.id, resolveDisplayName(session?.name, session?.email));
      await recordVolunteerCaseMetric(volunteerKey, 'resolve', resident);
      setBannerMsg(`Resolved ${resident.name} — badge & streak stats updated!`);
      await loadResidents();
    } catch (err) {
      setLoadError(err?.message || 'Could not resolve case.');
    } finally {
      setBusyId('');
    }
  }

  async function handleSeedSample() {
    const total = await seedSampleNeighborhood(location);
    setBannerMsg(`Loaded ${total} neighborhood households so you can test filters, heatmap, resources, and the 5-stop route planner.`);
    await loadResidents();
  }

  function handleSelectPerson(resident) {
    setSelectedResidentId(resident.id);
    setZoomRequestKey((prev) => prev + 1);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  const report = useMemo(() => buildPostStormReport(residents), [residents]);
  const touchInteractive = !isTouchDevice || mapUnlocked;

  const polylineCoords = useMemo(() => {
    if (!routePlan || routePlan.stops.length === 0) return [];
    return [
      [location.lat, location.lng],
      ...routePlan.stops.map((s) => [s.lat, s.lng]),
    ];
  }, [routePlan, location]);

  return (
    <div className="space-y-5">
      {/* Header & Verification Status */}
      <section className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-extrabold ${
                  isVerified
                    ? 'border-emerald-500/70 bg-emerald-500/15 text-ink'
                    : 'border-amber-500/70 bg-amber-500/15 text-accent-text'
                }`}
              >
                {isVerified ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span>{t(lang, 'verifiedBadge')}</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    <span>{t(lang, 'pendingBadge')}</span>
                  </>
                )}
              </span>
              <span className="rounded-full border border-edge bg-canvas px-3 py-1 text-xs font-bold text-ink-muted">
                Relay: {getMaskedPhoneDisplay(session?.phone)}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = emergencyMode === 'fire' ? 'winter' : 'fire';
                  setEmergencyMode(next);
                  setEmergencyModeState(next);
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-extrabold ${
                  emergencyMode === 'fire'
                    ? 'border-orange-400 bg-orange-500 text-slate-950'
                    : 'border-edge bg-canvas text-ink'
                }`}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{emergencyMode === 'fire' ? t(lang, 'fireOn') : t(lang, 'winterMode')}</span>
              </button>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
              {t(lang, 'volunteerDashboard')} · {cityLabel}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {residents.length === 0 && (
              <button
                type="button"
                onClick={handleSeedSample}
                className="wc-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <Database className="h-4 w-4" aria-hidden="true" />
                <span>{t(lang, 'loadSampleHomes')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={loadResidents}
              className="wc-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-sm font-bold text-ink hover:border-amber-500"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{t(lang, 'refresh')}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="wc-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-sm font-extrabold text-ink"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{t(lang, 'logout')}</span>
            </button>
          </div>
        </div>

        {!isVerified && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/70 bg-amber-500/10 px-4 py-2.5 text-sm font-bold text-ink">
            <span>
              🔒 {t(lang, 'privacyNotice')}
            </span>
            <Link to="/admin" className="text-accent-text underline underline-offset-2">
              {t(lang, 'openAdminVerify')}
            </Link>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-xl border border-edge-subtle bg-canvas px-3 py-2">
            <span className="block text-xs font-bold text-ink-muted">{t(lang, 'needsHelp')}</span>
            <span className="text-xl font-extrabold text-red-500">{report.helpCount}</span>
          </div>
          <div className="rounded-xl border border-edge-subtle bg-canvas px-3 py-2">
            <span className="block text-xs font-bold text-ink-muted">{t(lang, 'escalated')}</span>
            <span className="text-xl font-extrabold text-amber-400">{report.escalatedCount}</span>
          </div>
          <div className="rounded-xl border border-edge-subtle bg-canvas px-3 py-2">
            <span className="block text-xs font-bold text-ink-muted">{t(lang, 'safe')}</span>
            <span className="text-xl font-extrabold text-emerald-500">{report.safeCount}</span>
          </div>
          <div className="rounded-xl border border-edge-subtle bg-canvas px-3 py-2">
            <span className="block text-xs font-bold text-ink-muted">{t(lang, 'resolved')}</span>
            <span className="text-xl font-extrabold text-ink">{report.resolvedCount}</span>
          </div>
          <div className="rounded-xl border border-edge-subtle bg-canvas px-3 py-2 col-span-2 sm:col-span-1">
            <span className="block text-xs font-bold text-ink-muted">{t(lang, 'avgResponse')}</span>
            <span className="text-xl font-extrabold text-accent-text">
              {report.avgResponseMinutes ? `${report.avgResponseMinutes} min` : '—'}
            </span>
          </div>
        </div>

        {loadError && (
          <p role="alert" className="rounded-xl border-2 border-red-500 bg-red-950/50 px-4 py-2.5 text-sm font-bold text-red-100">
            {loadError}
          </p>
        )}
        {bannerMsg && (
          <p role="status" className="rounded-xl border border-amber-500/60 bg-amber-500/15 px-4 py-2.5 text-sm font-bold text-ink">
            {bannerMsg}
          </p>
        )}
      </section>

      {/* Dashboard Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'queue', label: `${t(lang, 'tabQueueMap')} (${activeResidents.length})` },
          { id: 'heatmap', label: t(lang, 'tabHeatmap') },
          { id: 'resources', label: t(lang, 'tabResources') },
          { id: 'badges', label: t(lang, 'tabBadgesReport') },
        ].map((tItem) => (
          <button
            key={tItem.id}
            type="button"
            onClick={() => setActiveTab(tItem.id)}
            className={`wc-btn min-h-[44px] rounded-xl border-2 px-4 py-2 text-sm font-extrabold ${
              activeTab === tItem.id
                ? 'border-amber-500 bg-amber-400 text-slate-950'
                : 'border-edge bg-surface text-ink hover:border-amber-500/60'
            }`}
          >
            {tItem.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PRIORITY QUEUE, FILTERS, ROUTE PLANNER & MAP */}
      {activeTab === 'queue' && (
        <div className="space-y-4">
          {/* Filters */}
          <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-ink">
                <Filter className="h-4 w-4 text-accent-text" aria-hidden="true" />
                <span>{t(lang, 'filterByNeedDist')}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {RADIUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRadiusKm(opt.id)}
                    className={`rounded-xl border-2 px-3 py-1 text-xs font-extrabold ${
                      radiusKm === opt.id
                        ? 'border-sky-400 bg-sky-500 text-slate-950'
                        : 'border-edge bg-canvas text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {NEED_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setNeedFilter(f.id)}
                  className={`rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold ${
                    needFilter === f.id
                      ? 'border-amber-500 bg-amber-400 text-slate-950'
                      : 'border-edge bg-canvas text-ink hover:border-amber-500/70'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </section>

          <RoutePlannerPanel
            routePlan={routePlan}
            isActive={routeActive}
            onGenerate={() => setRouteActive(true)}
            onClear={() => setRouteActive(false)}
            onFocusStop={(stop) => {
              const found = enrichedResidents.find((r) => r.id === stop.id);
              if (found) handleSelectPerson(found);
            }}
          />

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            {/* Map */}
            <section
              ref={mapSectionRef}
              className="wc-surface-card order-1 rounded-2xl border-2 border-edge bg-surface p-4 shadow-porch sm:p-5 lg:order-2 lg:col-span-6 lg:sticky lg:top-24"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-ink">
                    Porch-Light &amp; Route Map
                  </h2>
                  <p className="text-xs font-bold text-ink-muted">
                    {isVerified ? 'Showing exact pins.' : 'Approximate ~1 km area pins (unverified).'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSheltersLayer((p) => !p)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1 text-xs font-extrabold ${
                      showSheltersLayer
                        ? 'border-sky-400 bg-sky-500 text-slate-950'
                        : 'border-edge bg-canvas text-ink'
                    }`}
                  >
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{showSheltersLayer ? t(lang, 'centresOn') : t(lang, 'warmingCentres')}</span>
                  </button>
                  {isTouchDevice && (
                    <button
                      type="button"
                      onClick={() => setMapUnlocked((p) => !p)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-edge bg-canvas px-3 py-1 text-xs font-extrabold text-ink"
                    >
                      {mapUnlocked ? <Lock className="h-3.5 w-3.5" /> : <Hand className="h-3.5 w-3.5" />}
                      <span>{mapUnlocked ? 'Lock' : 'Move'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="relative z-0 isolate overflow-hidden rounded-2xl border-2 border-edge bg-canvas">
                <MapContainer
                  center={[location.lat, location.lng]}
                  zoom={12}
                  scrollWheelZoom={false}
                  dragging={!isTouchDevice}
                  touchZoom={!isTouchDevice}
                  className="h-[340px] w-full sm:h-[420px] lg:h-[520px]"
                >
                  <DashboardMapController
                    centerLat={location.lat}
                    centerLng={location.lng}
                    selectedResident={selectedResident}
                    zoomRequestKey={zoomRequestKey}
                    markerRefs={markerRefs}
                    touchInteractive={touchInteractive}
                  />
                  <TileLayer
                    attribution="&copy; OpenStreetMap contributors"
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    className="osm-base-tiles"
                  />

                  {polylineCoords.length > 1 && (
                    <Polyline
                      positions={polylineCoords}
                      pathOptions={{ color: '#fbbf24', weight: 4, dashArray: '8 8' }}
                    />
                  )}

                  {showSheltersLayer &&
                    shelters.map((s) => (
                      <Marker key={s.id} position={[s.lat, s.lng]} icon={createShelterIcon()}>
                        <Popup>
                          <div className="text-slate-900 space-y-1">
                            <p className="text-sm font-extrabold">{s.name}</p>
                            <p className="text-xs">{s.address}</p>
                            <p className="text-xs font-bold">{s.hours}</p>
                          </div>
                        </Popup>
                      </Marker>
                    ))}

                  {filteredResidents.map((resident) => {
                    const addressText = isVerified
                      ? resident.helpRequest?.address || resident.area
                      : `${resident.area} (exact address locked)`;
                    const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${resident.lat},${resident.lng}`;
                    return (
                      <Marker
                        key={resident.id}
                        position={[resident.lat, resident.lng]}
                        icon={createPinIcon(resident, routeNumberMap[resident.id] || null)}
                        ref={(inst) => {
                          if (inst) markerRefs.current[resident.id] = inst;
                          else delete markerRefs.current[resident.id];
                        }}
                      >
                        <Popup>
                          <div className="min-w-[180px] space-y-1.5 text-slate-900">
                            <p className="text-base font-extrabold">{resident.name}</p>
                            <p className="text-xs font-bold">
                              Priority {resident.priority?.score ?? 0} · {resident.distanceKm} km away
                            </p>
                            <p className="text-xs"><strong>Area:</strong> {addressText}</p>
                            {isVerified && resident.phone && (
                              <a
                                href={`tel:${resident.phone.replace(/[^0-9+]/g, '')}`}
                                className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white"
                              >
                                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{resident.phone}</span>
                              </a>
                            )}
                            {isVerified && (
                              <a
                                href={directionsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950"
                              >
                                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Directions</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}
                </MapContainer>
              </div>
            </section>

            {/* Priority Follow-Up Queue */}
            <section className="wc-surface-card order-2 space-y-3 rounded-2xl border-2 border-edge bg-surface p-4 shadow-porch sm:p-5 lg:order-1 lg:col-span-6">
              <div className="flex items-center justify-between border-b border-edge-subtle pb-3">
                <h2 className="font-display text-xl font-extrabold text-ink">
                  Priority Follow-Up ({activeResidents.length})
                </h2>
                <button
                  type="button"
                  onClick={handleSeedSample}
                  className="text-xs font-extrabold text-accent-text underline"
                >
                  Load sample data
                </button>
              </div>

              {activeResidents.length === 0 ? (
                <p className="rounded-xl border border-edge-subtle bg-canvas p-5 text-center text-sm font-bold text-ink-muted">
                  No matching households. Adjust filters or click &ldquo;Load sample data&rdquo; to preview the dashboard.
                </p>
              ) : (
                <ul className="space-y-3">
                  {activeResidents.map((resident) => {
                    const isSelected = resident.id === selectedResidentId;
                    const statusMeta = resident.statusDisplay || { label: 'Safe', colorGroup: 'green' };
                    const resTz = resolveUSCityTimezone(resident.timezone ? resident : location);
                    const timeText =
                      formatLocationDateTime(
                        resident.helpRequest?.requestedAt || resident.lastCheckInAt,
                        resTz
                      ) || 'Not checked in yet';

                    return (
                      <li
                        key={resident.id}
                        className={`rounded-2xl border-2 bg-canvas p-4 space-y-2.5 ${
                          isSelected ? 'border-amber-500 ring-2 ring-amber-400/40' : 'border-edge-subtle'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectPerson(resident)}
                          className="w-full text-left space-y-1.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 text-lg font-extrabold text-ink">
                                <MapPin className="h-4 w-4 text-accent-text shrink-0" aria-hidden="true" />
                                <span>{resident.name}</span>
                                {routeNumberMap[resident.id] && (
                                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-extrabold text-slate-950">
                                    Stop #{routeNumberMap[resident.id]}
                                  </span>
                                )}
                              </p>
                              <p className="text-sm font-bold text-ink-muted">
                                {isVerified
                                  ? resident.helpRequest?.address || resident.area
                                  : `${resident.area} · Address hidden until verified`}
                                {' · '}
                                {resident.distanceKm} km
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`rounded-lg px-2 py-0.5 text-xs font-extrabold ${getStatusBadgeClasses(statusMeta.colorGroup, isLight)}`}>
                                {statusMeta.label}
                              </span>
                              <span className="rounded-lg border border-edge bg-surface px-2 py-0.5 text-xs font-extrabold text-ink">
                                Score {resident.priority?.score ?? 0}
                              </span>
                            </div>
                          </div>

                          {/* Tags: needs + pets + medical + fire */}
                          <div className="flex flex-wrap gap-1.5">
                            {(resident.helpRequest?.choices || []).map((choice) => (
                              <span key={choice} className="rounded-lg border border-red-500/50 bg-red-600/15 px-2 py-0.5 text-xs font-extrabold text-ink">
                                {choice}
                              </span>
                            ))}
                            {resident.usesMedicalEquipment && (
                              <span className="rounded-lg border border-amber-500/60 bg-amber-500/15 px-2 py-0.5 text-xs font-extrabold text-ink">
                                🏥 {resident.medicalDetails || 'Medical device'}
                              </span>
                            )}
                            {resident.hasPets && (
                              <span className="rounded-lg border border-sky-500/60 bg-sky-500/15 px-2 py-0.5 text-xs font-extrabold text-ink">
                                🐾 {resident.petDetails || 'Pets'}
                              </span>
                            )}
                            {resident.fireStatus && resident.fireStatus !== 'none' && (
                              <span className="rounded-lg bg-orange-500 px-2 py-0.5 text-xs font-extrabold text-slate-950">
                                🔥 {resident.fireStatus.replace('_', ' ')}
                              </span>
                            )}
                          </div>

                          {resident.helpRequest?.otherText && (
                            <p className="text-sm text-ink">{resident.helpRequest.otherText}</p>
                          )}

                          <p className="text-xs font-bold text-ink-muted">
                            Updated {timeText}
                            {resident.volunteerStatus === 'assigned' ? ` · Assigned (${resident.assignedTo || 'Volunteer'})` : ''}
                            {resident.volunteerStatus === 'contacted' ? ' · Contacted' : ''}
                          </p>
                        </button>

                        {resident.status !== 'safe' && (
                          <div className="flex flex-wrap gap-2 border-t border-edge-subtle pt-2.5">
                            {isVerified && resident.phone && (
                              <a
                                href={`tel:${resident.phone.replace(/[^0-9+]/g, '')}`}
                                className="wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white"
                              >
                                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Call</span>
                              </a>
                            )}
                            {resident.volunteerStatus === 'none' && (
                              <button
                                type="button"
                                disabled={busyId === resident.id}
                                onClick={() => handleClaimCase(resident)}
                                className="wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-sky-500/80 bg-surface px-3 py-1.5 text-xs font-bold text-ink"
                              >
                                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{t(lang, 'claim')}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === resident.id || resident.volunteerStatus === 'contacted'}
                              onClick={() => handleContacted(resident)}
                              className="wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-amber-500/80 bg-surface px-3 py-1.5 text-xs font-bold text-ink disabled:opacity-50"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{resident.volunteerStatus === 'contacted' ? t(lang, 'contacted') : t(lang, 'markContacted')}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === resident.id}
                              onClick={() => handleResolved(resident)}
                              className="wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{t(lang, 'resolve')}</span>
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {resolvedResidents.length > 0 && (
                <div className="border-t-2 border-edge-subtle pt-4 space-y-2">
                  <h3 className="text-sm font-extrabold uppercase text-ink-muted">
                    Resolved ({resolvedResidents.length})
                  </h3>
                  {resolvedResidents.map((r) => (
                    <div key={r.id} className="flex items-center justify-between rounded-xl border border-edge-subtle bg-canvas px-3 py-2 text-sm">
                      <span className="font-bold text-ink">{r.name} · {r.area}</span>
                      <span className="rounded-lg bg-emerald-500 px-2 py-0.5 text-xs font-extrabold text-slate-950">Resolved</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: NEIGHBOURHOOD HEATMAP */}
      {activeTab === 'heatmap' && (
        <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6">
          <NeighbourhoodHeatmap residents={residents} center={location} emergencyMode={emergencyMode} />
        </section>
      )}

      {/* TAB 3: RESOURCE REQUESTS */}
      {activeTab === 'resources' && (
        <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6">
          <ResourceRequestsPanel residents={residents} />
        </section>
      )}

      {/* TAB 4: VOLUNTEER BADGES, STREAKS & POST-STORM REPORT */}
      {activeTab === 'badges' && (
        <div className="space-y-5">
          <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6 space-y-4">
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-ink">
              <Award className="h-6 w-6 text-amber-400" aria-hidden="true" />
              <span>Your Volunteer Badges &amp; Streaks</span>
            </h2>
            <VolunteerBadgesPanel
              volunteerKey={volunteerKey}
              verified={isVerified}
              residents={residents}
            />
          </section>

          <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6 space-y-3">
            <h2 className="font-display text-xl font-extrabold text-ink">Post-Storm Summary</h2>
            <p className="text-base font-bold text-accent-text">
              {report.checkedIn} check-ins, {report.escalatedCount} escalated, avg response{' '}
              {report.avgResponseMinutes ? `${report.avgResponseMinutes} min` : 'pending first resolution'}.
            </p>
            <Link to="/admin" className="inline-flex text-sm font-extrabold text-sky-link underline">
              Open full City Admin Post-Storm Report &amp; CSV Export →
            </Link>
          </section>
        </div>
      )}
    </div>
  );
}
