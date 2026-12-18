import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Hand,
  Lock,
  LogOut,
  MapPin,
  Navigation,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  claimCaseForVolunteer,
  getResidents,
  markCaseContacted,
  markCaseResolved,
  resetDemoData,
  simulateMissedCheckIn,
} from '../services/data';
import { getMaskedPhoneDisplay, resolveDisplayName } from '../services/auth';
import { formatLocationDateTime, resolveUSCityTimezone } from '../utils/formatTime';

const EMERGENCY_PIN_META = {
  'No heat': {
    shortLabel: 'No heat',
    color: '#f97316',
    glow: 'rgba(249,115,22,0.75)',
    svg: '<path d="M12 3c1 3.5-2 5.5-2 8a3 3 0 0 0 6 0c0-1.5-.8-3-1.8-4.3 2.5 1.1 4.3 3.6 4.3 6.5A6.5 6.5 0 1 1 5.5 13c0-3.3 2.3-6 4.5-7.8 0 1.4.8 2.4 2 2.8V3z" fill="currentColor"/>',
  },
  'Medical problem': {
    shortLabel: 'Medical',
    color: '#ef4444',
    glow: 'rgba(239,68,68,0.8)',
    svg: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z" fill="currentColor"/>',
  },
  'Food or water': {
    shortLabel: 'Food or water',
    color: '#f59e0b',
    glow: 'rgba(245,158,11,0.75)',
    svg: '<path d="M12 2.7c-3 4.1-5.5 7.2-5.5 10.6a5.5 5.5 0 1 0 11 0c0-3.4-2.5-6.5-5.5-10.6z" fill="currentColor"/>',
  },
  Medication: {
    shortLabel: 'Medication',
    color: '#ec4899',
    glow: 'rgba(236,72,153,0.75)',
    svg: '<rect x="5" y="9" width="14" height="6" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><line x1="12" y1="9" x2="12" y2="15" stroke="currentColor" stroke-width="2.2"/>',
  },
  'Power outage': {
    shortLabel: 'Power outage',
    color: '#eab308',
    glow: 'rgba(234,179,8,0.78)',
    svg: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" fill="currentColor"/>',
  },
  'Transport to a shelter': {
    shortLabel: 'Transport',
    color: '#38bdf8',
    glow: 'rgba(56,189,248,0.78)',
    svg: '<path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11v6h-2v-2H7v2H5v-6zm2.5-1.5h9l-1-3h-7l-1 3z" fill="currentColor"/>',
  },
  'Something else': {
    shortLabel: 'Other',
    color: '#fb923c',
    glow: 'rgba(251,146,60,0.75)',
    svg: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><line x1="12" y1="8" x2="12" y2="13" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="16.5" r="1.2" fill="currentColor"/>',
  },
};

function getPrimaryEmergencyMeta(resident) {
  const firstChoice = resident?.helpRequest?.choices?.[0];
  return EMERGENCY_PIN_META[firstChoice] || EMERGENCY_PIN_META['Something else'];
}

function getResidentPinCoords(resident, fallbackLocation) {
  const lat = resident?.helpRequest?.lat ?? resident?.lat ?? fallbackLocation.lat;
  const lng = resident?.helpRequest?.lng ?? resident?.lng ?? fallbackLocation.lng;
  return { lat, lng };
}

function createPinIcon(resident) {
  if (resident.status === 'needs_help') {
    const meta = getPrimaryEmergencyMeta(resident);
    return L.divIcon({
      className: 'warmcheck-emergency-pin',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
          <div style="width:34px;height:34px;border-radius:9999px;background:${meta.color};color:#080d17;display:flex;align-items:center;justify-content:center;border:2px solid #ffffff;box-shadow:0 0 18px 5px ${meta.glow};">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">${meta.svg}</svg>
          </div>
          <span style="margin-top:3px;padding:1px 6px;border-radius:6px;background:rgba(8,13,23,0.92);color:#ffffff;font-size:11px;font-weight:800;white-space:nowrap;border:1px solid ${meta.color};box-shadow:0 2px 6px rgba(0,0,0,0.45);">
            ${meta.shortLabel}
          </span>
        </div>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
      popupAnchor: [0, -22],
    });
  }

  const colorMap = {
    red: { bg: '#ef4444', glow: 'rgba(239,68,68,0.75)' },
    yellow: { bg: '#facc15', glow: 'rgba(250,204,21,0.75)' },
    green: { bg: '#22c55e', glow: 'rgba(34,197,94,0.75)' },
  };
  const group = resident.statusDisplay?.colorGroup || 'green';
  const palette = colorMap[group] || colorMap.green;

  return L.divIcon({
    className: 'warmcheck-porch-dot',
    html: `
      <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;inset:0;border-radius:9999px;background:${palette.glow};box-shadow:0 0 14px 4px ${palette.glow};"></span>
        <span style="position:relative;width:13px;height:13px;border-radius:9999px;background:${palette.bg};border:2px solid #ffffff;"></span>
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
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
    const container = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    if (!selectedResident || !zoomRequestKey) return;
    const { lat, lng } = getResidentPinCoords(selectedResident, {
      lat: centerLat,
      lng: centerLng,
    });
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    map.flyTo([lat, lng], 15, { animate: !prefersReduced, duration: 0.65 });
    const marker = markerRefs.current[selectedResident.id];
    if (marker) {
      marker.openPopup();
    }
  }, [selectedResident, zoomRequestKey, centerLat, centerLng, map, markerRefs]);

  return null;
}

function getStatusBadgeClasses(colorGroup, isLight) {
  if (colorGroup === 'red') {
    return 'bg-red-600 text-white';
  }
  if (colorGroup === 'yellow') {
    return 'bg-amber-400 text-slate-950';
  }
  return isLight ? 'bg-emerald-600 text-white' : 'bg-emerald-500 text-slate-950';
}

export default function VolunteerDashboard({ session, location, theme, onLogout }) {
  const [residents, setResidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [bannerMsg, setBannerMsg] = useState('');

  const [selectedResidentId, setSelectedResidentId] = useState(null);
  const [zoomRequestKey, setZoomRequestKey] = useState(0);

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [mapUnlocked, setMapUnlocked] = useState(false);
  const [demoToolsOpen, setDemoToolsOpen] = useState(false);

  const markerRefs = useRef({});
  const mapSectionRef = useRef(null);

  const isLight = theme === 'light';
  const cityLabel = location?.displayName || location?.shortName || 'Your area';

  const loadResidents = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getResidents();
      setResidents(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResidents();
  }, [loadResidents]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mq.matches);
    const onChange = (event) => setIsTouchDevice(event.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const sortedResidents = useMemo(() => {
    const statusOrder = { needs_help: 0, missed: 1, due: 2, safe: 3 };
    return [...residents].sort((a, b) => {
      const scoreDiff = (b.priority?.score || 0) - (a.priority?.score || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (statusOrder[a.status] ?? 4) - (statusOrder[b.status] ?? 4);
    });
  }, [residents]);

  const selectedResident = useMemo(
    () => residents.find((r) => r.id === selectedResidentId) || null,
    [residents, selectedResidentId]
  );

  async function handleClaimCase(residentId) {
    setBusyId(residentId);
    setBannerMsg('');
    try {
      await claimCaseForVolunteer(
        residentId,
        resolveDisplayName(session?.name, session?.email)
      );
      await loadResidents();
    } finally {
      setBusyId('');
    }
  }

  async function handleContacted(residentId) {
    setBusyId(residentId);
    setBannerMsg('');
    try {
      await markCaseContacted(residentId);
      await loadResidents();
    } finally {
      setBusyId('');
    }
  }

  async function handleResolved(residentId) {
    setBusyId(residentId);
    setBannerMsg('');
    try {
      await markCaseResolved(
        residentId,
        resolveDisplayName(session?.name, session?.email)
      );
      await loadResidents();
    } finally {
      setBusyId('');
    }
  }

  async function handleSimulateMissed() {
    setSimulating(true);
    setBannerMsg('');
    try {
      const res = await simulateMissedCheckIn();
      setResidents(res.residents);
      if (res.affectedResident) {
        setBannerMsg(
          `Simulated missed check-in for ${res.affectedResident.name} (${res.affectedResident.area}).`
        );
      }
    } finally {
      setSimulating(false);
    }
  }

  async function handleResetDemo() {
    setSimulating(true);
    setBannerMsg('');
    try {
      const res = await resetDemoData();
      setResidents(res.residents);
      setSelectedResidentId(null);
      setBannerMsg('Demo residents and help requests restored.');
    } finally {
      setSimulating(false);
    }
  }

  function handleSelectPerson(resident) {
    setSelectedResidentId(resident.id);
    setZoomRequestKey((prev) => prev + 1);

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      mapSectionRef.current?.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }

  const activeResidents = useMemo(
    () => sortedResidents.filter((r) => r.volunteerStatus !== 'resolved'),
    [sortedResidents]
  );
  const resolvedResidents = useMemo(
    () => sortedResidents.filter((r) => r.volunteerStatus === 'resolved'),
    [sortedResidents]
  );

  const helpCount = residents.filter((r) => r.status === 'needs_help').length;
  const missedCount = residents.filter(
    (r) => r.status === 'missed' || r.statusDisplay?.key === 'overdue'
  ).length;
  const dueCount = residents.filter((r) => r.status === 'due').length;
  const safeCount = residents.filter((r) => r.status === 'safe').length;
  const assignedCount = residents.filter(
    (r) =>
      r.status !== 'safe' &&
      (r.volunteerStatus === 'assigned' || r.volunteerStatus === 'contacted')
  ).length;
  const touchInteractive = !isTouchDevice || mapUnlocked;

  return (
    <div className="space-y-5">
      {/* Greeting, Summary & Demo Tools Menu */}
      <section className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/60 bg-emerald-500/15 px-3 py-1 text-sm font-bold text-ink">
                <ShieldCheck
                  className={`h-4 w-4 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}
                  aria-hidden="true"
                />
                <span>Welcome, {resolveDisplayName(session?.name, session?.email)}</span>
              </span>
              <span className="rounded-full border border-amber-500/60 bg-amber-500/15 px-3 py-1 text-sm font-bold text-accent-text">
                Demo data · {cityLabel}
              </span>
              <span className="rounded-full border border-edge bg-canvas px-3 py-1 text-sm font-bold text-ink">
                Active cases: {assignedCount} / 3 capacity
              </span>
              <span className="rounded-full border border-edge bg-canvas px-3 py-1 text-sm font-bold text-ink-muted">
                Relay mask: {getMaskedPhoneDisplay(session?.phone)}
              </span>
            </div>

            <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
              Volunteer Dashboard
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Compact Demo tools dropdown trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setDemoToolsOpen((prev) => !prev)}
                aria-expanded={demoToolsOpen}
                className="wc-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:border-amber-500 hover:bg-surface-hover"
              >
                <span>Demo tools</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${demoToolsOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {demoToolsOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border-2 border-edge bg-surface p-3.5 shadow-2xl z-30 space-y-2.5">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-accent-text">
                    Demo only — for testing alert &amp; overdue flows
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      handleSimulateMissed();
                      setDemoToolsOpen(false);
                    }}
                    disabled={simulating}
                    className="wc-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-500/80 bg-canvas px-3.5 py-2 text-sm font-bold text-ink hover:bg-surface-hover disabled:opacity-60"
                  >
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Simulate missed check-in</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleResetDemo();
                      setDemoToolsOpen(false);
                    }}
                    disabled={simulating}
                    className="wc-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-edge bg-canvas px-3.5 py-2 text-sm font-bold text-ink hover:bg-surface-hover disabled:opacity-60"
                  >
                    <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Reset demo</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="wc-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-extrabold text-ink hover:bg-surface-hover"
            >
              <LogOut className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </div>

        {/* Summary counts */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-edge-subtle bg-canvas px-3.5 py-2.5">
            <span className="block text-sm font-bold text-ink-muted">Needs Help</span>
            <span className="text-xl font-extrabold text-ink">{helpCount}</span>
          </div>
          <div className="rounded-xl border border-edge-subtle bg-canvas px-3.5 py-2.5">
            <span className="block text-sm font-bold text-ink-muted">Missed Check-In</span>
            <span className="text-xl font-extrabold text-ink">{missedCount}</span>
          </div>
          <div className="rounded-xl border border-edge-subtle bg-canvas px-3.5 py-2.5">
            <span className="block text-sm font-bold text-ink-muted">Check-In Due</span>
            <span className="text-xl font-extrabold text-ink">{dueCount}</span>
          </div>
          <div className="rounded-xl border border-edge-subtle bg-canvas px-3.5 py-2.5">
            <span className="block text-sm font-bold text-ink-muted">Safe</span>
            <span className="text-xl font-extrabold text-ink">{safeCount}</span>
          </div>
        </div>

        {bannerMsg && (
          <p
            role="status"
            className="mt-3 rounded-xl border border-amber-500/60 bg-amber-500/15 px-4 py-2.5 text-base font-bold text-ink"
          >
            {bannerMsg}
          </p>
        )}
      </section>

      {/* Phones/tablets: Map on top, priority list below. Laptops (lg+): list left, map right side by side */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Map Column (order-1 on phones/tablets, order-2 on lg+) */}
        <section
          id="volunteer-map"
          ref={mapSectionRef}
          aria-labelledby="volunteer-map-heading"
          className="wc-card-enter wc-delay-1 wc-surface-card scroll-mt-24 order-1 rounded-2xl border-2 border-edge bg-surface p-4 shadow-porch sm:p-6 lg:order-2 lg:col-span-6 lg:sticky lg:top-24"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <h2
                id="volunteer-map-heading"
                className="font-display text-xl font-extrabold text-ink sm:text-2xl"
              >
                Porch-Light &amp; Help Map
              </h2>
              <p className="text-sm font-bold text-ink-muted">
                Tap any pin for details and Google Maps directions. Tap a person to zoom in.
              </p>
            </div>

            {isTouchDevice && (
              <button
                type="button"
                onClick={() => setMapUnlocked((prev) => !prev)}
                aria-pressed={mapUnlocked}
                className={`wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 px-4 py-2 text-base font-extrabold ${
                  mapUnlocked
                    ? 'border-amber-500 bg-amber-400 text-slate-950'
                    : 'border-edge bg-surface text-ink hover:bg-surface-hover'
                }`}
              >
                {mapUnlocked ? (
                  <>
                    <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Lock map</span>
                  </>
                ) : (
                  <>
                    <Hand className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                    <span>Move map</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="relative z-0 isolate overflow-hidden rounded-2xl border-2 border-edge bg-canvas">
            <MapContainer
              center={[location.lat, location.lng]}
              zoom={12}
              scrollWheelZoom={false}
              dragging={!isTouchDevice}
              touchZoom={!isTouchDevice}
              className="h-[340px] w-full sm:h-[400px] lg:h-[540px]"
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
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                className="osm-base-tiles"
              />

              {sortedResidents.map((resident) => {
                const { lat, lng } = getResidentPinCoords(resident, location);
                const isHelp = resident.status === 'needs_help';
                const isEmergency =
                  isHelp ||
                  resident.status === 'missed' ||
                  resident.statusDisplay?.key === 'overdue';
                const resCity = resident.city || cityLabel;
                const resTz = resolveUSCityTimezone(resident.timezone ? resident : location);
                const choices = resident.helpRequest?.choices || [];
                const emergencyText = isHelp
                  ? choices.length > 0
                    ? choices.join(', ')
                    : 'Needs help'
                  : resident.statusDisplay?.label || 'Safe';
                const addressText = resident.helpRequest?.address || resident.area;
                const timeText =
                  formatLocationDateTime(
                    resident.helpRequest?.requestedAt || resident.lastCheckInAt,
                    resTz
                  ) || 'No check-in recorded';
                const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

                return (
                  <Marker
                    key={resident.id}
                    position={[lat, lng]}
                    icon={createPinIcon(resident)}
                    ref={(instance) => {
                      if (instance) {
                        markerRefs.current[resident.id] = instance;
                      } else {
                        delete markerRefs.current[resident.id];
                      }
                    }}
                  >
                    <Popup>
                      <div className="min-w-[215px] space-y-2 text-slate-900">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <strong className="text-base font-extrabold">{resident.name}</strong>
                          {resident.isDemo && (
                            <span className="rounded bg-amber-200 px-1.5 py-0.5 text-xs font-bold text-amber-950">
                              Demo data
                            </span>
                          )}
                        </div>

                        <p className="text-sm">
                          <strong>{isHelp ? 'Emergency:' : 'Status:'}</strong> {emergencyText}
                        </p>

                        {resident.helpRequest?.otherText && (
                          <p className="text-sm">
                            <strong>Note:</strong> {resident.helpRequest.otherText}
                          </p>
                        )}

                        <p className="text-sm">
                          <strong>Address:</strong> {addressText}
                          {resident.helpRequest?.locationPrecision === 'approximate' &&
                            ' (Approximate location)'}
                        </p>

                        <p className="text-sm">
                          <strong>Time ({resCity}):</strong> {timeText}
                        </p>

                        {isEmergency && resident.phone && (
                          <div className="rounded-lg border border-red-300 bg-red-50 p-2 space-y-1.5">
                            <p className="text-xs font-extrabold text-red-900">
                              Emergency Phone: {resident.phone}
                            </p>
                            <a
                              href={`tel:${resident.phone.replace(/[^0-9+]/g, '')}`}
                              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-extrabold text-white hover:bg-red-500"
                            >
                              <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>Call {resident.phone}</span>
                            </a>
                          </div>
                        )}

                        {resident.volunteerStatus === 'resolved' && resident.resolvedBy && (
                          <p className="text-xs font-bold text-emerald-800">
                            Resolved by {resident.resolvedBy} at{' '}
                            {formatLocationDateTime(resident.resolvedAt, resTz)}
                          </p>
                        )}

                        <a
                          href={directionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
                        >
                          <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Get directions</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>
        </section>

        {/* Priority List Column (order-2 on phones/tablets, order-1 on lg+) */}
        <section
          aria-labelledby="priority-list-heading"
          className="wc-card-enter wc-delay-2 wc-surface-card order-2 space-y-4 rounded-2xl border-2 border-edge bg-surface p-4 shadow-porch sm:p-6 lg:order-1 lg:col-span-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle pb-3">
            <div>
              <h2
                id="priority-list-heading"
                className="font-display text-xl font-extrabold text-ink sm:text-2xl"
              >
                Priority Follow-Up List
              </h2>
              <p className="text-sm font-bold text-ink-muted">
                Tap a person to zoom to their map pin
              </p>
            </div>
            <button
              type="button"
              onClick={loadResidents}
              className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-base font-bold text-ink hover:bg-surface-hover"
            >
              <RefreshCw
                className={`h-4 w-4 text-ink ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>

          <ul className="space-y-3">
            {activeResidents.map((resident) => {
              const isSelected = resident.id === selectedResidentId;
              const isHelp = resident.status === 'needs_help';
              const statusMeta = resident.statusDisplay || { label: 'Safe', colorGroup: 'green' };
              const isEmergency =
                isHelp || resident.status === 'missed' || statusMeta.key === 'overdue';
              const resCity = resident.city || cityLabel;
              const resTz = resolveUSCityTimezone(resident.timezone ? resident : location);
              const timeText =
                formatLocationDateTime(
                  resident.helpRequest?.requestedAt || resident.lastCheckInAt,
                  resTz
                ) || 'Not checked in yet';

              return (
                <li
                  key={resident.id}
                  className={`rounded-2xl border-2 bg-canvas p-4 transition ${
                    isSelected
                      ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-400/50 shadow-porch'
                      : 'border-edge-subtle'
                  }`}
                >
                  {/* Clickable card header & summary to zoom to pin */}
                  <button
                    type="button"
                    onClick={() => handleSelectPerson(resident)}
                    aria-pressed={isSelected}
                    aria-label={`Zoom map to ${resident.name} in ${resident.helpRequest?.address || resident.area}`}
                    className="group w-full rounded-xl p-2 -m-2 text-left transition hover:bg-surface-hover focus-visible:outline-amber-400"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <MapPin
                            className={`h-5 w-5 shrink-0 transition-transform group-hover:scale-110 ${
                              isSelected ? 'text-amber-500' : 'text-accent-text'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-lg font-extrabold text-ink group-hover:underline">
                            {resident.name}
                          </span>
                          {resident.isDemo && (
                            <span className="rounded-md border border-amber-500/60 bg-amber-500/15 px-2 py-0.5 text-xs font-extrabold text-accent-text">
                              Demo data
                            </span>
                          )}
                        </div>
                        <p className="pl-7 text-base font-bold text-ink-muted">
                          {resident.helpRequest?.address || resident.area}
                          {resident.helpRequest?.locationPrecision === 'approximate' &&
                            ' · Approximate location'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-lg px-2.5 py-1 text-sm font-extrabold ${getStatusBadgeClasses(
                            statusMeta.colorGroup,
                            isLight
                          )}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="rounded-lg border border-edge bg-surface px-2.5 py-1 text-sm font-extrabold text-ink">
                          Score {resident.priority?.score ?? 0}
                        </span>
                      </div>
                    </div>

                    {/* Help request emergency labels */}
                    {isHelp && resident.helpRequest?.choices?.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {resident.helpRequest.choices.map((choice) => (
                          <span
                            key={choice}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600/15 border border-red-500/50 px-2.5 py-1 text-sm font-extrabold text-ink"
                          >
                            <AlertTriangle className="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
                            <span>{choice}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {resident.helpRequest?.otherText && (
                      <p className="mt-2 text-base text-ink">
                        <strong>Note:</strong> {resident.helpRequest.otherText}
                      </p>
                    )}

                    {/* Priority reasons */}
                    {resident.priority?.reasons?.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {resident.priority.reasons.map((reason) => (
                          <span
                            key={reason.key}
                            className="rounded-lg border border-edge-subtle bg-surface px-2.5 py-1 text-sm font-bold text-ink-muted"
                          >
                            {reason.label} (+{reason.points})
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="mt-2 text-sm font-bold text-ink-muted">
                      Updated: {timeText} · {resCity}
                      {resident.volunteerStatus === 'assigned' &&
                        ` · Assigned${resident.assignedTo ? ` (${resident.assignedTo})` : ''}`}
                      {resident.volunteerStatus === 'contacted' && ' · Contacted'}
                    </p>
                    {isHelp &&
                      resident.volunteerStatus === 'none' &&
                      resident.helpRequest?.requestedAt &&
                      Date.now() - Date.parse(resident.helpRequest.requestedAt) >
                        10 * 60 * 1000 && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Over 10 min unassigned — priority broadcast</span>
                        </p>
                      )}
                  </button>

                  {/* Volunteer action buttons & emergency Call link (never trigger map zoom) */}
                  {resident.status !== 'safe' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-edge-subtle pt-3">
                      {isEmergency && resident.phone && (
                        <a
                          href={`tel:${resident.phone.replace(/[^0-9+]/g, '')}`}
                          onClick={(e) => e.stopPropagation()}
                          className="wc-btn inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-base font-extrabold text-white hover:bg-red-500"
                        >
                          <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Call ({resident.phone})</span>
                        </a>
                      )}

                      {resident.volunteerStatus === 'none' && (
                        <button
                          type="button"
                          disabled={busyId === resident.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleClaimCase(resident.id);
                          }}
                          className="wc-btn inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-sky-500/80 bg-surface px-3.5 py-2 text-base font-bold text-ink hover:bg-surface-hover disabled:opacity-60"
                        >
                          <UserCheck className="h-4 w-4 text-ink" aria-hidden="true" />
                          <span>Claim case</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId === resident.id || resident.volunteerStatus === 'contacted'}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleContacted(resident.id);
                        }}
                        className="wc-btn inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-amber-500/80 bg-surface px-3.5 py-2 text-base font-bold text-ink hover:bg-surface-hover disabled:opacity-60"
                      >
                        <PhoneCall className="h-4 w-4 text-ink" aria-hidden="true" />
                        <span>
                          {resident.volunteerStatus === 'contacted' ? 'Contacted' : 'Mark contacted'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === resident.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleResolved(resident.id);
                        }}
                        className="wc-btn inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-base font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Mark resolved</span>
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Dedicated Resolved Cases Section */}
          {resolvedResidents.length > 0 && (
            <div className="mt-6 border-t-2 border-edge-subtle pt-5 space-y-3">
              <h3 className="font-display text-lg font-extrabold text-ink">
                Resolved ({resolvedResidents.length})
              </h3>
              <ul className="space-y-2.5">
                {resolvedResidents.map((resident) => {
                  const resCity = resident.city || cityLabel;
                  const resTz = resolveUSCityTimezone(resident.timezone ? resident : location);
                  const resolvedTime =
                    formatLocationDateTime(
                      resident.resolvedAt || resident.lastCheckInAt,
                      resTz
                    ) || 'Recently';
                  return (
                    <li
                      key={resident.id}
                      className="rounded-xl border border-edge-subtle bg-canvas p-3.5 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectPerson(resident)}
                          className="text-left text-base font-extrabold text-ink hover:underline"
                        >
                          {resident.name} · {resident.area}
                        </button>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-0.5 text-xs font-extrabold text-slate-950">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Resolved</span>
                        </span>
                      </div>
                      <p className="text-sm font-bold text-ink-muted">
                        Resolved by {resolveDisplayName(resident.resolvedBy)} at {resolvedTime} ({resCity})
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
