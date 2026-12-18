import { useCallback, useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { Link } from 'react-router-dom';
import {
  Accessibility,
  AlertTriangle,
  BatteryCharging,
  BedDouble,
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
  Minus,
  Navigation,
  PawPrint,
  Phone,
  Plus,
  Search,
  Snowflake,
  Sparkles,
  Utensils,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import {
  LOCAL_AREAS,
  addShelter,
  calculateDistanceMiles,
  cancelShelterHold,
  getCurrentResident,
  getShelterHolds,
  getShelters,
  isShelterDataStale,
  requestShelterRide,
  reserveShelterCot,
  updateShelterStatus,
} from '../services/data';
import { formatLocationDateTime } from '../utils/formatTime';

const AMENITY_OPTIONS = [
  'Wheelchair accessible',
  'Medical charging',
  'Hot meals',
  'Hot soup & tea',
  'Blankets & warm coats',
  'Pet-friendly area',
  'Quiet senior room',
  'Volunteer shuttle',
];

const FILTER_OPTIONS = [
  { id: 'all', label: 'All shelters' },
  { id: 'open_cots', label: 'Has open cots' },
  { id: 'wheelchair', label: 'Wheelchair accessible' },
  { id: 'charging', label: 'Medical charging' },
  { id: 'food', label: 'Hot food or drinks' },
  { id: 'pets', label: 'Pet-friendly' },
  { id: 'generator', label: 'Backup generator' },
];

function ShelterMapController({ centerLat, centerLng, zoom, touchInteractive }) {
  const map = useMap();

  useEffect(() => {
    map.setView([centerLat, centerLng], zoom, { animate: true });
  }, [centerLat, centerLng, zoom, map]);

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

function createShelterPinIcon(shelter, isSelected) {
  const isOffline = shelter.powerStatus === 'offline';
  const isFull = shelter.openCots === 0;
  const isLow = shelter.openCots > 0 && shelter.openCots <= 5;

  const bg = isOffline || isFull ? '#dc2626' : isLow ? '#f59e0b' : '#10b981';
  const text = isLow ? '#0f172a' : '#ffffff';
  const ring = isSelected ? '0 0 0 3px #fbbf24, 0 6px 14px rgba(0,0,0,0.45)' : '0 4px 10px rgba(0,0,0,0.4)';
  const label = isOffline ? 'Offline' : isFull ? 'Full' : `${shelter.openCots} open`;

  return L.divIcon({
    className: 'warmcheck-shelter-pin',
    html: `
      <div style="display:inline-flex;align-items:center;gap:4px;background:${bg};color:${text};border:2px solid #ffffff;border-radius:9999px;padding:4px 10px;font-weight:800;font-size:12px;white-space:nowrap;box-shadow:${ring};">
        <span>${label}</span>
      </div>
    `,
    iconSize: [76, 28],
    iconAnchor: [38, 14],
    popupAnchor: [0, -14],
  });
}

function amenityMatchesFilter(shelter, filterId) {
  const joined = shelter.amenities.join(' ').toLowerCase();
  switch (filterId) {
    case 'open_cots':
      return shelter.powerStatus !== 'offline' && shelter.openCots > 0;
    case 'wheelchair':
      return joined.includes('wheelchair');
    case 'charging':
      return joined.includes('charging');
    case 'food':
      return joined.includes('meal') || joined.includes('soup') || joined.includes('breakfast');
    case 'pets':
      return joined.includes('pet');
    case 'generator':
      return shelter.powerStatus === 'generator' || joined.includes('generator');
    case 'all':
    default:
      return true;
  }
}

export default function SheltersPage({ location, theme }) {
  const [shelters, setShelters] = useState([]);
  const [holds, setHolds] = useState([]);
  const [currentResident, setCurrentResident] = useState(null);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState('both'); // 'both' | 'list' | 'map'
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [amenityFilter, setAmenityFilter] = useState('all');

  const [selectedShelterId, setSelectedShelterId] = useState(null);
  const [editingShelterId, setEditingShelterId] = useState(null);
  const [mapCenter, setMapCenter] = useState({
    lat: location.lat,
    lng: location.lng,
    zoom: 12,
  });

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [mapUnlocked, setMapUnlocked] = useState(false);
  const [showRadarLayer, setShowRadarLayer] = useState(false);

  // Add Shelter Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newArea, setNewArea] = useState('Downtown');
  const [newStreet, setNewStreet] = useState('');
  const [newTotalCots, setNewTotalCots] = useState(30);
  const [newPhone, setNewPhone] = useState('(555) 015-2020');
  const [newHours, setNewHours] = useState('Open 24 hours during Cold Alerts');
  const [newPower, setNewPower] = useState('generator');
  const [newSidewalk, setNewSidewalk] = useState('plowed');
  const [newNote, setNewNote] = useState(
    'Heated community room, warm drinks, and phone charging available.'
  );
  const [newAmenities, setNewAmenities] = useState([
    'Wheelchair accessible',
    'Hot soup & tea',
    'Medical charging',
  ]);
  const [addError, setAddError] = useState('');

  // Ride Request Modal (only shown if resident is not registered yet)
  const [rideModalShelter, setRideModalShelter] = useState(null);
  const [rideName, setRideName] = useState('');
  const [rideArea, setRideArea] = useState('Downtown');
  const [rideError, setRideError] = useState('');

  // Notice banner
  const [notice, setNotice] = useState(null);

  const isLight = theme === 'light';
  const orangeCardBorder = isLight ? 'border-amber-600' : 'border-amber-400/80';

  const showNotice = useCallback((text, tone = 'success') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [shelterList, holdList, resident] = await Promise.all([
        getShelters(),
        getShelterHolds(),
        getCurrentResident(),
      ]);
      setShelters(shelterList);
      setHolds(holdList);
      setCurrentResident(resident);
      if (shelterList.length > 0) {
        setSelectedShelterId((prev) => prev || shelterList[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, location.lat, location.lng]);

  useEffect(() => {
    setMapCenter({ lat: location.lat, lng: location.lng, zoom: 12 });
  }, [location.lat, location.lng]);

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

  const userLat = currentResident?.lat ?? location.lat;
  const userLng = currentResident?.lng ?? location.lng;
  const userLabel = currentResident?.name || 'Guest Resident';

  const userPinIcon = useMemo(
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

  const enrichedShelters = useMemo(() => {
    return shelters
      .map((s) => ({
        ...s,
        distanceMiles: calculateDistanceMiles(userLat, userLng, s.lat, s.lng),
      }))
      .sort((a, b) => a.distanceMiles - b.distanceMiles);
  }, [shelters, userLat, userLng]);

  const filteredShelters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedShelters.filter((s) => {
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.address.toLowerCase().includes(q) &&
        !s.area.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (areaFilter !== 'ALL' && s.area !== areaFilter) {
        return false;
      }
      return amenityMatchesFilter(s, amenityFilter);
    });
  }, [enrichedShelters, searchQuery, areaFilter, amenityFilter]);

  const totalOpenCots = useMemo(
    () =>
      shelters.reduce(
        (sum, s) => (s.powerStatus !== 'offline' ? sum + s.openCots : sum),
        0
      ),
    [shelters]
  );

  const operationalCount = useMemo(
    () => shelters.filter((s) => s.powerStatus !== 'offline').length,
    [shelters]
  );

  const closestOpenShelter = useMemo(
    () =>
      enrichedShelters.find(
        (s) => s.powerStatus !== 'offline' && s.openCots > 0
      ) || null,
    [enrichedShelters]
  );

  const handleFocusOnMap = (shelter) => {
    setSelectedShelterId(shelter.id);
    if (viewMode === 'list') {
      setViewMode('both');
    }
    setMapCenter({ lat: shelter.lat, lng: shelter.lng, zoom: 14 });
  };

  const handleReserveCot = async (shelter) => {
    try {
      const { holds: nextHolds } = await reserveShelterCot(shelter.id, userLabel);
      setHolds(nextHolds);
      const refreshed = await getShelters();
      setShelters(refreshed);
      showNotice(`Held 1 cot at ${shelter.name} for ${userLabel}.`);
    } catch (err) {
      showNotice(err.message || 'Could not hold a cot right now.', 'error');
    }
  };

  const handleCancelHold = async (shelter) => {
    try {
      const { holds: nextHolds } = await cancelShelterHold(shelter.id);
      setHolds(nextHolds);
      const refreshed = await getShelters();
      setShelters(refreshed);
      showNotice(`Cancelled your cot hold at ${shelter.name}.`);
    } catch (err) {
      showNotice(err.message || 'Could not cancel hold.', 'error');
    }
  };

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

  const handleStaffUpdate = async (shelterId, updates) => {
    try {
      await updateShelterStatus(shelterId, updates);
      const refreshed = await getShelters();
      setShelters(refreshed);
    } catch (err) {
      showNotice(err.message || 'Could not update shelter.', 'error');
    }
  };

  const handleToggleShelterAmenity = async (shelter, amenity) => {
    const exists = shelter.amenities.includes(amenity);
    const nextAmenities = exists
      ? shelter.amenities.filter((a) => a !== amenity)
      : [...shelter.amenities, amenity];
    await handleStaffUpdate(shelter.id, { amenities: nextAmenities });
  };

  const handleAddShelterSubmit = async (e) => {
    e.preventDefault();
    if (!newName.trim()) {
      setAddError('Please enter the shelter name.');
      return;
    }
    try {
      const created = await addShelter({
        name: newName.trim(),
        area: newArea,
        street: newStreet.trim(),
        totalCots: Number(newTotalCots) || 25,
        openCots: Number(newTotalCots) || 25,
        phone: newPhone.trim(),
        hours: newHours.trim(),
        powerStatus: newPower,
        sidewalkStatus: newSidewalk,
        staffNote: newNote.trim(),
        amenities: newAmenities,
      });
      const refreshed = await getShelters();
      setShelters(refreshed);
      setSelectedShelterId(created.id);
      setMapCenter({ lat: created.lat, lng: created.lng, zoom: 13 });
      setAddModalOpen(false);
      setNewName('');
      setNewStreet('');
      setAddError('');
      showNotice(`Added ${created.name} to the warming shelter directory.`);
    } catch (err) {
      setAddError(err.message || 'Could not add shelter.');
    }
  };

  const touchInteractive = !isTouchDevice || mapUnlocked;

  if (loading) {
    return (
      <div className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-8 text-center">
        <p className="text-xl font-bold text-accent-text">Loading nearby warming shelters...</p>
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

      {/* Top Header + 3 Calm Summary Cards */}
      <section
        aria-labelledby="shelters-heading"
        className={`wc-card-enter wc-surface-card rounded-2xl border-2 bg-surface p-5 shadow-porch sm:p-6 ${orangeCardBorder}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-edge-subtle pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-7 w-7 shrink-0 text-amber-400" aria-hidden="true" />
              <h1
                id="shelters-heading"
                className="font-display text-2xl font-extrabold text-ink sm:text-3xl"
              >
                Warming Shelters Near {location.shortName || location.displayName}
              </h1>
            </div>
            <p className="text-base text-ink-muted">
              Heated indoor places with open cots, hot meals, medical charging, and step-free entry.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAddError('');
                setAddModalOpen(true);
              }}
              className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-base font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Staff: Add Shelter</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div
            className={`rounded-xl border-2 p-4 ${
              isLight ? 'border-emerald-700 bg-emerald-50' : 'border-emerald-500/50 bg-emerald-950/25'
            }`}
          >
            <div className="flex items-center justify-between text-sm font-bold text-ink-muted">
              <span>Open cots right now</span>
              <BedDouble className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-3xl font-extrabold text-ink">
              {totalOpenCots}
            </p>
            <p className="mt-0.5 text-sm text-ink-muted">
              Across {operationalCount} powered locations
            </p>
          </div>

          <div
            className={`rounded-xl border-2 p-4 ${
              isLight ? 'border-amber-600 bg-amber-50' : 'border-amber-400/50 bg-amber-950/25'
            }`}
          >
            <div className="flex items-center justify-between text-sm font-bold text-ink-muted">
              <span>Closest open shelter</span>
              <Navigation className="h-5 w-5 text-amber-400" aria-hidden="true" />
            </div>
            {closestOpenShelter ? (
              <>
                <p className="mt-1 truncate font-display text-xl font-extrabold text-ink">
                  {closestOpenShelter.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-bold text-accent-text">
                    {closestOpenShelter.distanceMiles} mi away · {closestOpenShelter.openCots} open
                  </span>
                  <button
                    type="button"
                    onClick={() => handleFocusOnMap(closestOpenShelter)}
                    className="font-extrabold text-sky-link underline underline-offset-2"
                  >
                    Show on map
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-2 text-base font-bold text-ink">
                No shelters with open cots right now
              </p>
            )}
          </div>

          <div className="rounded-xl border-2 border-edge bg-surface-alt p-4">
            <div className="flex items-center justify-between text-sm font-bold text-ink-muted">
              <span>Your active cot holds</span>
              <CheckCircle2 className="h-5 w-5 text-sky-link" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-3xl font-extrabold text-ink">
              {holds.length}
            </p>
            <p className="mt-0.5 text-sm text-ink-muted">
              {holds.length > 0
                ? `Held at ${holds.map((h) => h.shelterName).join(', ')}`
                : 'Tap "Hold 1 Cot" on any shelter card below'}
            </p>
          </div>
        </div>
      </section>

      {/* Search, Neighborhood & Amenity Filters */}
      <section
        aria-label="Filter warming shelters"
        className="wc-card-enter wc-delay-1 wc-surface-card rounded-2xl border-2 border-edge bg-surface p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <label htmlFor="shelter-search" className="sr-only">
              Search shelters by name, street, or neighborhood
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="shelter-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, city, street, or neighborhood..."
              className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas py-2.5 pl-11 pr-4 text-base text-ink placeholder-ink-muted/70 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="area-filter" className="sr-only">
              Filter by neighborhood
            </label>
            <select
              id="area-filter"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2.5 text-base font-bold text-ink focus:border-amber-400 focus:outline-none"
            >
              <option value="ALL">All neighborhoods</option>
              {LOCAL_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>

          {/* View Mode Toggle: Both / List / Map */}
          <div className="flex rounded-xl border-2 border-edge bg-canvas p-1 md:col-span-4">
            {[
              { id: 'both', label: 'List & Map', icon: Sparkles },
              { id: 'list', label: 'List', icon: List },
              { id: 'map', label: 'Map', icon: MapIcon },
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

        {/* Amenity Filter Chips */}
        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setAmenityFilter(opt.id)}
              className={`wc-btn min-h-[44px] rounded-xl border-2 px-3.5 py-1.5 text-sm font-bold ${
                amenityFilter === opt.id
                  ? 'border-amber-400 bg-amber-400 text-slate-950'
                  : 'border-edge bg-canvas text-ink hover:bg-surface-alt'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Main Content: Shelter List and/or Interactive Leaflet Map */}
      <div
        className={`grid grid-cols-1 gap-6 ${
          viewMode === 'both' ? 'xl:grid-cols-12' : ''
        }`}
      >
        {/* Shelter Cards List */}
        {viewMode !== 'map' && (
          <section
            aria-label="Warming shelter directory"
            className={`space-y-4 ${viewMode === 'both' ? 'xl:col-span-7' : ''}`}
          >
            {filteredShelters.length === 0 ? (
              <div className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-8 text-center space-y-3">
                <p className="text-xl font-bold text-ink">
                  No warming shelters match those filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setAreaFilter('ALL');
                    setAmenityFilter('all');
                  }}
                  className="wc-btn inline-flex min-h-[48px] items-center rounded-xl bg-amber-400 px-5 py-2.5 text-base font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  Show all shelters
                </button>
              </div>
            ) : (
              filteredShelters.map((shelter) => {
                const isSelected = selectedShelterId === shelter.id;
                const isEditing = editingShelterId === shelter.id;
                const activeHold = holds.find((h) => h.shelterId === shelter.id);
                const isOffline = shelter.powerStatus === 'offline';
                const isFull = shelter.openCots === 0;
                const isLow = shelter.openCots > 0 && shelter.openCots <= 5;
                const occupancyPct =
                  shelter.totalCots > 0
                    ? Math.round(
                        ((shelter.totalCots - shelter.openCots) / shelter.totalCots) * 100
                      )
                    : 100;

                const statusBadgeStyle =
                  isOffline || isFull
                    ? 'bg-red-600 text-white'
                    : isLow
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-emerald-500 text-slate-950';

                return (
                  <article
                    key={shelter.id}
                    className={`wc-surface-card rounded-2xl border-2 bg-surface p-5 shadow-porch transition ${
                      isSelected ? orangeCardBorder : 'border-edge'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-xl font-extrabold text-ink sm:text-2xl">
                            {shelter.name}
                          </h2>
                          {closestOpenShelter?.id === shelter.id && (
                            <span className="rounded-lg bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-slate-950">
                              Closest Open
                            </span>
                          )}
                          {isShelterDataStale(shelter.updatedAt) && (
                            <span
                              role="status"
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-xs font-extrabold ${
                                isLight
                                  ? 'border-amber-700 bg-amber-100 text-amber-950'
                                  : 'border-amber-400 bg-amber-950/70 text-amber-200'
                              }`}
                            >
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Data &gt; 7 days old — call ahead</span>
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-base text-ink-muted">
                          {shelter.address} · <strong className="text-ink">{shelter.area}</strong> ·{' '}
                          <span className="font-bold text-sky-link">
                            {shelter.distanceMiles} mi away
                          </span>
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-xl px-3.5 py-2 text-sm font-extrabold ${statusBadgeStyle}`}
                      >
                        {isOffline
                          ? 'Power Offline'
                          : isFull
                            ? 'Full right now'
                            : shelter.capacityText}
                      </span>
                    </div>

                    {/* Capacity Progress + Power Status */}
                    <div className="mt-4 flex flex-wrap items-center gap-4">
                      <div className="min-w-[180px] flex-1">
                        <div className="h-3 w-full overflow-hidden rounded-full bg-canvas border border-edge-subtle">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isOffline || isFull
                                ? 'bg-red-500'
                                : isLow
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                            }`}
                            style={{ width: `${occupancyPct}%` }}
                          />
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
                        {isOffline ? (
                          <ZapOff className="h-4 w-4 text-red-400" aria-hidden="true" />
                        ) : (
                          <Zap className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        )}
                        {shelter.powerStatus === 'generator'
                          ? 'Backup generator active'
                          : shelter.powerStatus === 'grid'
                            ? 'City power on'
                            : 'Power offline'}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-extrabold ${
                          shelter.sidewalkStatus === 'icy'
                            ? isLight
                              ? 'border-red-700 bg-red-50 text-red-900'
                              : 'border-red-400/70 bg-red-950/50 text-red-200'
                            : shelter.sidewalkStatus === 'unplowed'
                              ? isLight
                                ? 'border-amber-700 bg-amber-50 text-amber-950'
                                : 'border-amber-400/70 bg-amber-950/50 text-amber-200'
                              : 'border-emerald-500/60 bg-emerald-500/15 text-ink'
                        }`}
                      >
                        <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Sidewalks:{' '}
                          {shelter.sidewalkStatus === 'icy'
                            ? 'Icy / Hazardous'
                            : shelter.sidewalkStatus === 'unplowed'
                              ? 'Unplowed'
                              : 'Plowed & Clear'}
                        </span>
                      </span>
                    </div>

                    {/* Staff Note */}
                    <p className="mt-3 text-base text-ink">{shelter.staffNote}</p>

                    {/* Amenities */}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {shelter.amenities.map((item) => {
                        const lower = item.toLowerCase();
                        const Icon = lower.includes('wheelchair')
                          ? Accessibility
                          : lower.includes('charging')
                            ? BatteryCharging
                            : lower.includes('pet')
                              ? PawPrint
                              : lower.includes('meal') ||
                                  lower.includes('soup') ||
                                  lower.includes('breakfast')
                                ? Utensils
                                : lower.includes('shuttle')
                                  ? Car
                                  : CheckCircle2;
                        return (
                          <span
                            key={item}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface-alt px-3 py-1.5 text-sm font-bold text-ink"
                          >
                            <Icon className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                            <span>{item}</span>
                          </span>
                        );
                      })}
                    </div>

                    {/* Contact & Hours */}
                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-edge-subtle pt-3 text-sm text-ink-muted">
                      <a
                        href={`tel:${shelter.phone.replace(/[^0-9+]/g, '')}`}
                        className="inline-flex items-center gap-1.5 font-extrabold text-sky-link underline underline-offset-2"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                        <span>{shelter.phone}</span>
                      </a>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                        <Clock className="h-4 w-4 text-accent-text" aria-hidden="true" />
                        <span>{shelter.hours}</span>
                      </span>
                      {shelter.updatedAt && (
                        <span>
                          Updated: {formatLocationDateTime(shelter.updatedAt, location?.timezone)}
                        </span>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                      {activeHold ? (
                        <button
                          type="button"
                          onClick={() => handleCancelHold(shelter)}
                          className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-emerald-500 bg-emerald-500/20 px-4 py-2 text-sm font-extrabold text-ink hover:bg-emerald-500/30"
                        >
                          <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                          <span>Cot Held ({activeHold.residentName}) · Cancel</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isOffline || isFull}
                          onClick={() => handleReserveCot(shelter)}
                          className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-base font-extrabold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <BedDouble className="h-5 w-5" aria-hidden="true" />
                          <span>Hold 1 Cot</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRequestRideClick(shelter)}
                        className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-4 py-2 text-sm font-extrabold text-ink hover:border-amber-400 hover:bg-surface-hover"
                      >
                        <Car className="h-5 w-5 text-amber-400" aria-hidden="true" />
                        <span>Request Ride Here</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleFocusOnMap(shelter)}
                        className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-4 py-2 text-sm font-bold text-ink hover:border-sky-400 hover:bg-surface-hover"
                      >
                        <MapPin className="h-4 w-4 text-sky-link" aria-hidden="true" />
                        <span>Show on map</span>
                      </button>

                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${shelter.lat},${shelter.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-4 py-2 text-sm font-bold text-sky-link hover:border-sky-400 hover:bg-surface-hover"
                      >
                        <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Get directions</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </a>

                      <button
                        type="button"
                        onClick={() => setEditingShelterId(isEditing ? null : shelter.id)}
                        className="ml-auto inline-flex min-h-[48px] items-center rounded-xl border border-edge px-3.5 py-2 text-sm font-bold text-ink-muted hover:border-amber-400 hover:text-ink"
                      >
                        {isEditing ? 'Done Updating' : 'Shelter Staff: Update'}
                      </button>
                    </div>

                    {/* Shelter Staff Quick-Update Drawer */}
                    {isEditing && (
                      <div className="mt-4 space-y-4 rounded-xl border-2 border-amber-400/70 bg-canvas p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-sm font-extrabold uppercase tracking-wide text-accent-text">
                            Shelter Staff Status Controls
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-ink">Open cots:</span>
                            <button
                              type="button"
                              aria-label="Decrease open cots"
                              onClick={() =>
                                handleStaffUpdate(shelter.id, {
                                  openCots: Math.max(0, shelter.openCots - 1),
                                })
                              }
                              className="wc-btn flex h-11 w-11 items-center justify-center rounded-xl border-2 border-edge bg-surface text-ink hover:border-amber-400"
                            >
                              <Minus className="h-5 w-5" aria-hidden="true" />
                            </button>
                            <span className="w-10 text-center text-lg font-extrabold text-ink">
                              {shelter.openCots}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase open cots"
                              onClick={() =>
                                handleStaffUpdate(shelter.id, {
                                  openCots: Math.min(shelter.totalCots, shelter.openCots + 1),
                                })
                              }
                              className="wc-btn flex h-11 w-11 items-center justify-center rounded-xl border-2 border-edge bg-surface text-ink hover:border-amber-400"
                            >
                              <Plus className="h-5 w-5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <label className="mb-1 block text-xs font-bold text-ink-muted">
                              Power status
                            </label>
                            <select
                              value={shelter.powerStatus}
                              onChange={(e) =>
                                handleStaffUpdate(shelter.id, {
                                  powerStatus: e.target.value,
                                })
                              }
                              className="min-h-[44px] w-full rounded-xl border-2 border-edge bg-surface px-3 py-2 text-sm font-bold text-ink"
                            >
                              <option value="generator">Backup generator active</option>
                              <option value="grid">City power on</option>
                              <option value="offline">Power offline</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-ink-muted">
                              Sidewalk route status
                            </label>
                            <select
                              value={shelter.sidewalkStatus || 'plowed'}
                              onChange={(e) =>
                                handleStaffUpdate(shelter.id, {
                                  sidewalkStatus: e.target.value,
                                })
                              }
                              className="min-h-[44px] w-full rounded-xl border-2 border-edge bg-surface px-3 py-2 text-sm font-bold text-ink"
                            >
                              <option value="plowed">Plowed &amp; Clear</option>
                              <option value="unplowed">Unplowed / Snowy</option>
                              <option value="icy">Icy / Hazardous</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-ink-muted">
                              Staff note for residents
                            </label>
                            <input
                              type="text"
                              value={shelter.staffNote}
                              onChange={(e) =>
                                handleStaffUpdate(shelter.id, {
                                  staffNote: e.target.value,
                                })
                              }
                              className="min-h-[44px] w-full rounded-xl border-2 border-edge bg-surface px-3 py-2 text-sm text-ink"
                            />
                          </div>
                        </div>

                        <div>
                          <span className="mb-1.5 block text-xs font-bold text-ink-muted">
                            Toggle available services
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {AMENITY_OPTIONS.map((amenity) => {
                              const active = shelter.amenities.includes(amenity);
                              return (
                                <button
                                  key={amenity}
                                  type="button"
                                  onClick={() => handleToggleShelterAmenity(shelter, amenity)}
                                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                                    active
                                      ? 'border-emerald-500 bg-emerald-500/20 text-ink'
                                      : 'border-edge bg-surface text-ink-muted'
                                  }`}
                                >
                                  {active ? '✓ ' : '+ '}
                                  {amenity}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>
        )}

        {/* Interactive Leaflet Map */}
        {viewMode !== 'list' && (
          <aside
            aria-label="Warming shelter map"
            className={`${viewMode === 'both' ? 'xl:col-span-5' : ''}`}
          >
            <div
              className={`wc-surface-card sticky top-24 rounded-2xl border-2 bg-surface p-4 shadow-porch sm:p-5 ${orangeCardBorder}`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle pb-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-ink">
                    Shelter Map
                  </h2>
                  <p className="text-sm text-ink-muted">
                    Tap any pin to see open cots, sidewalk status, and directions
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
                    <span>{showRadarLayer ? 'Radar: On' : 'Weather radar'}</span>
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

              <div className="relative z-0 isolate overflow-hidden rounded-2xl border-2 border-edge bg-canvas h-[380px] sm:h-[460px]">
                <MapContainer
                  center={[mapCenter.lat, mapCenter.lng]}
                  zoom={mapCenter.zoom}
                  scrollWheelZoom={false}
                  dragging={!isTouchDevice}
                  touchZoom={!isTouchDevice}
                  className="h-full w-full"
                >
                  <ShelterMapController
                    centerLat={mapCenter.lat}
                    centerLng={mapCenter.lng}
                    zoom={mapCenter.zoom}
                    touchInteractive={touchInteractive}
                  />

                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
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

                  {/* Current User / City Marker */}
                  <Marker position={[userLat, userLng]} icon={userPinIcon}>
                    <Popup>
                      <div className="text-sm font-bold text-slate-900">
                        {currentResident
                          ? `${currentResident.name} (${currentResident.area})`
                          : location.displayName}
                      </div>
                    </Popup>
                  </Marker>

                  {/* Shelter Markers */}
                  {filteredShelters.map((shelter) => (
                    <Marker
                      key={shelter.id}
                      position={[shelter.lat, shelter.lng]}
                      icon={createShelterPinIcon(
                        shelter,
                        selectedShelterId === shelter.id
                      )}
                      eventHandlers={{
                        click: () => setSelectedShelterId(shelter.id),
                      }}
                    >
                      <Popup>
                        <div className="space-y-1 text-slate-900">
                          <div className="text-sm font-extrabold">{shelter.name}</div>
                          <div className="text-xs font-semibold">
                            {shelter.powerStatus === 'offline'
                              ? 'Power offline'
                              : shelter.capacityText}
                          </div>
                          <div className="text-xs font-semibold">
                            Sidewalks:{' '}
                            {shelter.sidewalkStatus === 'icy'
                              ? 'Icy / Hazardous'
                              : shelter.sidewalkStatus === 'unplowed'
                                ? 'Unplowed'
                                : 'Plowed & Clear'}
                          </div>
                          <div className="text-xs">{shelter.address}</div>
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
                  ))}
                </MapContainer>
              </div>

              {/* Map Legend */}
              <div className="mt-3 flex flex-wrap gap-4 text-xs font-bold text-ink-muted">
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-emerald-500" /> Plenty of cots
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-amber-400" /> 1–5 cots left
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-red-600" /> Full or offline
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-amber-300 ring-2 ring-amber-500" />{' '}
                  {currentResident ? 'Your home' : 'City center'}
                </span>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Helpful Link to Volunteer / Resident */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-edge bg-surface p-4 text-sm text-ink-muted">
        <span>
          Need someone to check on you at home instead? Use the Resident check-in page.
        </span>
        <Link
          to="/resident"
          className="font-extrabold text-sky-link underline underline-offset-2"
        >
          Go to Resident Check-In →
        </Link>
      </div>

      {/* STAFF: ADD SHELTER MODAL */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-shelter-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleAddShelterSubmit}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-edge bg-surface p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-edge-subtle pb-3">
              <h2 id="add-shelter-title" className="font-display text-xl font-extrabold text-ink">
                Add Warming Shelter
              </h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-alt hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {addError && (
              <p className="rounded-xl border border-red-500 bg-red-950/40 px-3 py-2 text-sm font-bold text-red-200">
                {addError}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-bold text-ink">
                  Shelter name
                </label>
                <input
                  required
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Midtown Community Library"
                  className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-bold text-ink">
                    Neighborhood
                  </label>
                  <select
                    value={newArea}
                    onChange={(e) => setNewArea(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base font-bold text-ink"
                  >
                    {LOCAL_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-ink">
                    Open cots
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={newTotalCots}
                    onChange={(e) => setNewTotalCots(Number(e.target.value))}
                    className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-bold text-ink">
                    Street address
                  </label>
                  <input
                    type="text"
                    value={newStreet}
                    onChange={(e) => setNewStreet(e.target.value)}
                    placeholder="e.g., 320 Pine St"
                    className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-ink">
                    Phone number
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-bold text-ink">
                    Power source
                  </label>
                  <select
                    value={newPower}
                    onChange={(e) => setNewPower(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base font-bold text-ink"
                  >
                    <option value="generator">Backup generator</option>
                    <option value="grid">City power</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-ink">
                    Sidewalk route status
                  </label>
                  <select
                    value={newSidewalk}
                    onChange={(e) => setNewSidewalk(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base font-bold text-ink"
                  >
                    <option value="plowed">Plowed &amp; Clear</option>
                    <option value="unplowed">Unplowed / Snowy</option>
                    <option value="icy">Icy / Hazardous</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-ink">
                    Hours
                  </label>
                  <input
                    type="text"
                    value={newHours}
                    onChange={(e) => setNewHours(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-bold text-ink">
                  Staff note
                </label>
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-sm font-bold text-ink">
                  Services available
                </span>
                <div className="flex flex-wrap gap-2">
                  {AMENITY_OPTIONS.map((amenity) => {
                    const selected = newAmenities.includes(amenity);
                    return (
                      <button
                        key={amenity}
                        type="button"
                        onClick={() =>
                          setNewAmenities((prev) =>
                            selected
                              ? prev.filter((a) => a !== amenity)
                              : [...prev, amenity]
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                          selected
                            ? 'border-emerald-500 bg-emerald-500/20 text-ink'
                            : 'border-edge bg-canvas text-ink-muted'
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}
                        {amenity}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="wc-btn min-h-[52px] w-full rounded-xl bg-amber-400 py-3 text-base font-extrabold text-slate-950 hover:bg-amber-300"
            >
              Publish Warming Shelter
            </button>
          </form>
        </div>
      )}

      {/* RIDE REQUEST MODAL (if guest has not registered as a resident yet) */}
      {rideModalShelter && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ride-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleRideModalSubmit}
            className="w-full max-w-md rounded-2xl border-2 border-edge bg-surface p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-edge-subtle pb-3">
              <h2 id="ride-modal-title" className="font-display text-xl font-extrabold text-ink">
                Request a Ride to Shelter
              </h2>
              <button
                type="button"
                onClick={() => setRideModalShelter(null)}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-alt hover:text-ink"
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
                  Your name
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
                  Your neighborhood
                </label>
                <select
                  value={rideArea}
                  onChange={(e) => setRideArea(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base font-bold text-ink"
                >
                  {LOCAL_AREAS.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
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
