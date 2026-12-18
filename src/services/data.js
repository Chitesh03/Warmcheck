import { resolveUSCityTimezone } from '../utils/formatTime.js';

const STORAGE_KEYS = {
  LOCATION: 'warmcheck_location_v1',
  RESIDENTS: 'warmcheck_residents_v1',
  SHELTERS: 'warmcheck_shelters_v1',
  DEMO_ANCHOR: 'warmcheck_demo_anchor_v1',
  CURRENT_RESIDENT_ID: 'warmcheck_current_resident_id_v1',
  LARGER_TEXT: 'warmcheck_larger_text_v1',
  FONT_SIZE_MODE: 'warmcheck_font_size_mode_v1',
  HIGH_CONTRAST: 'warmcheck_high_contrast_v1',
  LANGUAGE: 'warmcheck_language_v1',
  ALERT_DISMISSED: 'warmcheck_alert_dismissed_v1',
  THEME: 'warmcheck_theme_v1',
  SHELTER_HOLDS: 'warmcheck_shelter_holds_v1',
};

const ALERT_DISMISS_DURATION_MS = 4 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const CHECKIN_INTERVAL_HOURS = 24;
const HOUR_MS = 60 * 60 * 1000;

function readSessionRole() {
  try {
    const role = window.localStorage.getItem('warmcheck_selected_role_v1');
    return role === 'resident' || role === 'volunteer' ? role : null;
  } catch {
    return null;
  }
}

function assertRoleDataAccess(allowedRole, actionLabel) {
  const activeRole = readSessionRole();
  if (activeRole && activeRole !== allowedRole) {
    throw new Error(`Access denied: ${actionLabel} is restricted to ${allowedRole}s.`);
  }
}

function hoursFromNow(hours) {
  return new Date(Date.now() + hours * HOUR_MS).toISOString();
}

const NEIGHBORHOOD_OFFSETS = {
  Downtown: { dLat: 0.004, dLng: -0.003 },
  Northside: { dLat: 0.032, dLng: 0.008 },
  Southside: { dLat: -0.034, dLng: -0.006 },
  'West End': { dLat: 0.009, dLng: -0.038 },
  Eastgate: { dLat: -0.007, dLng: 0.034 },
  Riverfront: { dLat: 0.017, dLng: -0.019 },
  Oakwood: { dLat: -0.022, dLng: -0.027 },
  Midtown: { dLat: 0.012, dLng: 0.016 },
  Hillcrest: { dLat: 0.026, dLng: -0.029 },
  Parkview: { dLat: -0.015, dLng: 0.022 },
  'Maple District': { dLat: -0.028, dLng: 0.014 },
  'Harbor View': { dLat: 0.021, dLng: 0.031 },
};

export const LOCAL_AREAS = Object.keys(NEIGHBORHOOD_OFFSETS);

function anchorKey(lat, lng) {
  return `${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
}

function coordsForArea(centerLat, centerLng, areaName) {
  const offset = NEIGHBORHOOD_OFFSETS[areaName] || { dLat: 0, dLng: 0 };
  return {
    lat: Number((centerLat + offset.dLat).toFixed(5)),
    lng: Number((centerLng + offset.dLng).toFixed(5)),
  };
}

function randomResidentCoords(centerLat, centerLng) {
  const angle = Math.random() * 2 * Math.PI;
  const radius = 0.004 + Math.random() * 0.016;
  return {
    lat: Number((centerLat + radius * Math.sin(angle)).toFixed(5)),
    lng: Number((centerLng + radius * Math.cos(angle)).toFixed(5)),
  };
}

function createDemoResidents(centerLat, centerLng, cityLabel = 'Local Area', timezone = 'America/Chicago') {
  const templates = [
    {
      id: 'res-demo-1',
      name: 'Martha Kowalski',
      area: 'West End',
      livesAlone: true,
      hasHeating: false,
      usesMedicalEquipment: true,
      status: 'needs_help',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-7.5),
      nextCheckInAt: null,
      helpRequest: {
        choices: ['No heat', 'Medical problem'],
        otherText: '',
        address: '1842 W Maple St, Apt 2B',
        locationPrecision: 'exact',
        requestedAt: hoursFromNow(-1.2),
      },
      notes: 'Space heater tripped breaker; uses oxygen concentrator.',
    },
    {
      id: 'res-demo-2',
      name: 'Arthur Washington',
      area: 'Southside',
      livesAlone: true,
      hasHeating: false,
      usesMedicalEquipment: false,
      status: 'missed',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-9),
      nextCheckInAt: hoursFromNow(-3),
      notes: 'Furnace shut off overnight; did not respond to morning check-in.',
    },
    {
      id: 'res-demo-3',
      name: 'Elena Morales',
      area: 'Oakwood',
      livesAlone: false,
      hasHeating: true,
      usesMedicalEquipment: true,
      status: 'needs_help',
      volunteerStatus: 'contacted',
      contactedAt: hoursFromNow(-0.4),
      lastCheckInAt: hoursFromNow(-2),
      nextCheckInAt: null,
      helpRequest: {
        choices: ['Medical problem', 'Power outage'],
        otherText: 'Needs backup battery check for CPAP machine.',
        address: '2615 S Oakwood Ave',
        locationPrecision: 'exact',
        requestedAt: hoursFromNow(-2),
      },
      notes: 'Requested backup battery check for CPAP machine.',
    },
    {
      id: 'res-demo-4',
      name: 'Samuel Okafor',
      area: 'Northside',
      livesAlone: true,
      hasHeating: true,
      usesMedicalEquipment: true,
      status: 'needs_help',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-0.9),
      nextCheckInAt: null,
      helpRequest: {
        choices: ['Food or water'],
        otherText: '',
        address: '914 N Cedar Blvd, Unit 4',
        locationPrecision: 'exact',
        requestedAt: hoursFromNow(-0.9),
      },
      notes: 'Icy steps prevent walking to grocery store.',
    },
    {
      id: 'res-demo-5',
      name: 'Dorothy Chen',
      area: 'Downtown',
      livesAlone: true,
      hasHeating: false,
      usesMedicalEquipment: false,
      status: 'needs_help',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-1.6),
      nextCheckInAt: null,
      helpRequest: {
        choices: ['Transport to a shelter', 'No heat'],
        otherText: '',
        address: '405 E Main St, Apt 302',
        locationPrecision: 'exact',
        requestedAt: hoursFromNow(-1.6),
      },
      notes: 'Radiator cold on third floor; ready for shelter ride.',
    },
    {
      id: 'res-demo-6',
      name: 'Harold Jenkins',
      area: 'Maple District',
      livesAlone: true,
      hasHeating: true,
      usesMedicalEquipment: true,
      status: 'needs_help',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-2.3),
      nextCheckInAt: null,
      helpRequest: {
        choices: ['Medication'],
        otherText: 'Needs blood pressure refill pickup.',
        address: '730 Maple Ave',
        locationPrecision: 'exact',
        requestedAt: hoursFromNow(-2.3),
      },
      notes: 'Uses powered nebulizer; pharmacy pickup requested.',
    },
    {
      id: 'res-demo-7',
      name: 'Beatrice Nowak',
      area: 'Riverfront',
      livesAlone: true,
      hasHeating: true,
      usesMedicalEquipment: false,
      status: 'needs_help',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-0.6),
      nextCheckInAt: null,
      helpRequest: {
        choices: ['Something else'],
        otherText: 'Basement pipe leak near water heater.',
        address: '310 Riverfront Dr, Rear Unit',
        locationPrecision: 'approximate',
        requestedAt: hoursFromNow(-0.6),
      },
      notes: 'Reported frozen pipe thaw leak.',
    },
    {
      id: 'res-demo-8',
      name: 'Raymond Alvarez',
      area: 'Hillcrest',
      livesAlone: false,
      hasHeating: false,
      usesMedicalEquipment: false,
      status: 'due',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-11.5),
      nextCheckInAt: hoursFromNow(0.5),
      notes: 'Staying with niece while boiler awaits repair.',
    },
    {
      id: 'res-demo-9',
      name: 'Clara Lindqvist',
      area: 'Harbor View',
      livesAlone: true,
      hasHeating: true,
      usesMedicalEquipment: false,
      status: 'due',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-11.2),
      nextCheckInAt: hoursFromNow(0.8),
      notes: 'Check-in window closes soon.',
    },
    {
      id: 'res-demo-10',
      name: 'Walter Brooks',
      area: 'Eastgate',
      livesAlone: false,
      hasHeating: true,
      usesMedicalEquipment: true,
      status: 'safe',
      volunteerStatus: 'resolved',
      resolvedBy: 'Jordan Taylor',
      resolvedAt: hoursFromNow(-2),
      lastCheckInAt: hoursFromNow(-2),
      nextCheckInAt: hoursFromNow(10),
      notes: 'Neighbor confirmed backup battery charged.',
    },
    {
      id: 'res-demo-11',
      name: 'Nadia Hassan',
      area: 'Midtown',
      livesAlone: true,
      hasHeating: true,
      usesMedicalEquipment: false,
      status: 'safe',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-0.8),
      nextCheckInAt: hoursFromNow(11.2),
      notes: 'Checked in warm and comfortable.',
    },
    {
      id: 'res-demo-12',
      name: 'George Takahashi',
      area: 'Parkview',
      livesAlone: false,
      hasHeating: true,
      usesMedicalEquipment: false,
      status: 'safe',
      volunteerStatus: 'none',
      lastCheckInAt: hoursFromNow(-2.5),
      nextCheckInAt: hoursFromNow(9.5),
      notes: 'Checked in with spouse.',
    },
  ];

  return templates.map((item, idx) => {
    const coords = coordsForArea(centerLat, centerLng, item.area);
    const helpRequest = item.helpRequest
      ? {
          ...item.helpRequest,
          lat: coords.lat,
          lng: coords.lng,
        }
      : null;

    return {
      ...item,
      phone: `(312) 555-01${String(idx + 1).padStart(2, '0')}`,
      city: cityLabel,
      timezone,
      lat: coords.lat,
      lng: coords.lng,
      helpRequest,
      isDemo: true,
    };
  });
}

function createDemoShelters(centerLat, centerLng, locationLabel = 'Local Area') {
  const shelterTemplates = [
    {
      id: 'shelter-demo-1',
      name: 'Central Warming Center',
      area: 'Downtown',
      street: '240 Main St',
      dLat: 0.006,
      dLng: 0.005,
      hours: 'Open 24 hours during Cold Alerts',
      openCots: 42,
      totalCots: 60,
      powerStatus: 'generator',
      sidewalkStatus: 'plowed',
      staffNote: 'Hot soup, warm tea, and medical charging stations open on ground floor.',
      phone: '(555) 014-1200',
      amenities: ['Backup generator', 'Wheelchair accessible', 'Hot soup & tea', 'Medical charging'],
    },
    {
      id: 'shelter-demo-2',
      name: 'Hillcrest Community Refuge',
      area: 'Hillcrest',
      street: '1120 Oak Ave',
      dLat: 0.024,
      dLng: -0.021,
      hours: 'Open 24 hours during Cold Alerts',
      openCots: 18,
      totalCots: 35,
      powerStatus: 'generator',
      sidewalkStatus: 'plowed',
      staffNote: 'Extra winter coats and blankets available; pets welcome in quiet annex.',
      phone: '(555) 018-4410',
      amenities: ['Backup generator', 'Wheelchair accessible', 'Blankets & warm coats', 'Pet-friendly area'],
    },
    {
      id: 'shelter-demo-3',
      name: 'Northside Lakeview Haven',
      area: 'Northside',
      street: '890 Cedar Blvd',
      dLat: 0.031,
      dLng: 0.015,
      hours: '6:00 PM – 10:00 AM & Cold Snap Days',
      openCots: 24,
      totalCots: 45,
      powerStatus: 'grid',
      sidewalkStatus: 'unplowed',
      staffNote: 'Quiet senior seating room with nurse check-ins and oxygen outlet access.',
      phone: '(555) 016-2890',
      amenities: ['Wheelchair accessible', 'Hot meals', 'Medical charging', 'Quiet senior room'],
    },
    {
      id: 'shelter-demo-4',
      name: 'Southside Hearth Center',
      area: 'Southside',
      street: '610 Elm St',
      dLat: -0.029,
      dLng: -0.011,
      hours: 'Open 24 hours during Cold Alerts',
      openCots: 29,
      totalCots: 50,
      powerStatus: 'generator',
      sidewalkStatus: 'plowed',
      staffNote: 'Hot breakfast and dinner served; volunteer shuttle loops every 45 min.',
      phone: '(555) 019-9300',
      amenities: ['Backup generator', 'Hot breakfast & dinner', 'Medical charging', 'Volunteer shuttle'],
    },
    {
      id: 'shelter-demo-5',
      name: 'Oakwood Senior Warm Hall',
      area: 'Oakwood',
      street: '415 Maple Terrace',
      dLat: -0.019,
      dLng: -0.025,
      hours: 'Open 7:00 AM – 11:00 PM & Overnight Alerts',
      openCots: 4,
      totalCots: 20,
      powerStatus: 'grid',
      sidewalkStatus: 'icy',
      ageHours: -24 * 8,
      staffNote: 'Step-free entrance; almost full tonight — call ahead or check Central Warming.',
      phone: '(555) 017-6620',
      amenities: ['Wheelchair accessible', 'Quiet senior room', 'Hot soup & tea', 'Blankets & warm coats'],
    },
  ];

  const defaultUpdatedAt = hoursFromNow(-0.2);

  return shelterTemplates.map((item) => ({
    id: item.id,
    name: item.name,
    area: item.area,
    address: `${item.street}, ${locationLabel}`,
    lat: Number((centerLat + item.dLat).toFixed(5)),
    lng: Number((centerLng + item.dLng).toFixed(5)),
    hours: item.hours,
    openCots: item.openCots,
    totalCots: item.totalCots,
    capacityText: `${item.openCots} of ${item.totalCots} cots available`,
    powerStatus: item.powerStatus,
    sidewalkStatus: item.sidewalkStatus || 'plowed',
    staffNote: item.staffNote,
    updatedAt: typeof item.ageHours === 'number' ? hoursFromNow(item.ageHours) : defaultUpdatedAt,
    phone: item.phone,
    amenities: item.amenities,
    isDemo: true,
  }));
}

function readStorage(key) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function clearLocationStorage() {
  window.localStorage.removeItem(STORAGE_KEYS.LOCATION);
  window.localStorage.removeItem(STORAGE_KEYS.DEMO_ANCHOR);
  window.localStorage.removeItem(STORAGE_KEYS.RESIDENTS);
  window.localStorage.removeItem(STORAGE_KEYS.SHELTERS);
  window.localStorage.removeItem(STORAGE_KEYS.CURRENT_RESIDENT_ID);
  window.localStorage.removeItem(STORAGE_KEYS.SHELTER_HOLDS);
}

function getActiveAnchor() {
  const saved = readStorage(STORAGE_KEYS.LOCATION);
  if (!saved) {
    return null;
  }

  if (
    saved.countryCode !== 'US' ||
    typeof saved.lat !== 'number' ||
    typeof saved.lng !== 'number'
  ) {
    clearLocationStorage();
    return null;
  }

  if (
    /district of columbia/i.test(saved.displayName || '') ||
    /district of columbia/i.test(saved.state || '') ||
    /\bd\.?c\.?,/i.test(saved.displayName || '')
  ) {
    const cleanCity =
      String(saved.shortName || 'Washington')
        .replace(/,?\s*\bd\.?c\.?$/i, '')
        .trim() || 'Washington';
    const migrated = {
      ...saved,
      shortName: cleanCity,
      state: 'DC',
      displayName: `${cleanCity}, DC`,
    };
    writeStorage(STORAGE_KEYS.LOCATION, migrated);
    return migrated;
  }

  return saved;
}

function seedDemoForLocation(location) {
  const key = anchorKey(location.lat, location.lng);
  const label = location.shortName || location.displayName || 'Your location';
  const fullCityLabel = location.displayName || label;
  const tz = resolveUSCityTimezone(location);
  const freshResidents = createDemoResidents(location.lat, location.lng, fullCityLabel, tz);
  const freshShelters = createDemoShelters(location.lat, location.lng, label);

  const existingResidents = readStorage(STORAGE_KEYS.RESIDENTS);
  const userResidents = Array.isArray(existingResidents)
    ? existingResidents
        .filter((r) => !r.isDemo)
        .map((r) => {
          const coords = randomResidentCoords(location.lat, location.lng);
          return {
            ...r,
            lat: coords.lat,
            lng: coords.lng,
            city: fullCityLabel,
            timezone: tz,
          };
        })
    : [];

  const mergedResidents = [...userResidents, ...freshResidents];
  writeStorage(STORAGE_KEYS.RESIDENTS, mergedResidents);
  writeStorage(STORAGE_KEYS.SHELTERS, freshShelters);
  writeStorage(STORAGE_KEYS.DEMO_ANCHOR, key);

  return { residents: mergedResidents, shelters: freshShelters };
}

function ensureInitialized() {
  const activeLoc = getActiveAnchor();
  if (!activeLoc) {
    return { residents: [], shelters: [] };
  }

  const expectedKey = anchorKey(activeLoc.lat, activeLoc.lng);
  const storedAnchor = readStorage(STORAGE_KEYS.DEMO_ANCHOR);
  let residents = readStorage(STORAGE_KEYS.RESIDENTS);
  let shelters = readStorage(STORAGE_KEYS.SHELTERS);

  if (
    storedAnchor !== expectedKey ||
    !Array.isArray(residents) ||
    residents.length === 0 ||
    !Array.isArray(shelters) ||
    shelters.length === 0
  ) {
    return seedDemoForLocation(activeLoc);
  }

  return { residents, shelters };
}

export async function getSavedLocation() {
  return getActiveAnchor();
}

export async function saveLocation(location) {
  if (location.countryCode !== 'US') {
    throw new Error('WarmCheck only works in the United States.');
  }

  const rawShort = String(location.shortName || location.name || 'Your location').trim();
  const rawState = String(location.state || location.admin1 || '').trim();
  const isDC =
    /^district of columbia$/i.test(rawState) ||
    /^d\.?c\.?$/i.test(rawState) ||
    /\bd\.?c\.?$/i.test(rawShort);

  const shortName = isDC
    ? rawShort.replace(/,?\s*\bd\.?c\.?$/i, '').trim() || 'Washington'
    : rawShort;
  const state = isDC ? 'DC' : rawState;
  const displayName = isDC
    ? `${shortName}, DC`
    : location.displayName || (state ? `${shortName}, ${state}` : shortName);

  const normalized = {
    lat: Number(location.lat),
    lng: Number(location.lng),
    shortName,
    displayName,
    state,
    timezone: resolveUSCityTimezone({
      shortName,
      state,
      displayName,
      timezone: location.timezone || '',
    }),
    countryCode: 'US',
    source: location.source || 'search',
    savedAt: new Date().toISOString(),
  };

  const previous = getActiveAnchor();
  const changedCoords =
    !previous || anchorKey(previous.lat, previous.lng) !== anchorKey(normalized.lat, normalized.lng);

  writeStorage(STORAGE_KEYS.LOCATION, normalized);

  if (changedCoords) {
    seedDemoForLocation(normalized);
  }

  return normalized;
}

export async function clearSavedLocation() {
  window.localStorage.removeItem(STORAGE_KEYS.LOCATION);
}

export function calculatePriority(resident) {
  const reasons = [];
  let score = 0;

  if (resident.status === 'needs_help') {
    score += 5;
    reasons.push({ key: 'needs_help', label: 'Needs help', points: 5 });
  }
  if (!resident.hasHeating) {
    score += 3;
    reasons.push({ key: 'no_heating', label: 'No heating', points: 3 });
  }
  if (resident.usesMedicalEquipment) {
    score += 3;
    reasons.push({ key: 'medical_equipment', label: 'Medical equipment', points: 3 });
  }
  if (resident.status === 'missed') {
    score += 2;
    reasons.push({ key: 'missed_checkin', label: 'Missed check-in', points: 2 });
  }
  if (resident.livesAlone) {
    score += 1;
    reasons.push({ key: 'lives_alone', label: 'Lives alone', points: 1 });
  }

  return { score, reasons };
}

export function getStatusDisplay(resident, nowMs = Date.now()) {
  if (resident.status === 'needs_help') {
    return { key: 'needs_help', label: 'Needs Help', colorGroup: 'red' };
  }
  if (resident.status === 'missed') {
    return { key: 'missed', label: 'Missed Check-In', colorGroup: 'red' };
  }
  if (resident.nextCheckInAt && Date.parse(resident.nextCheckInAt) <= nowMs) {
    return { key: 'overdue', label: 'Check-in overdue', colorGroup: 'red' };
  }
  if (resident.status === 'due') {
    return { key: 'due', label: 'Check-In Due', colorGroup: 'yellow' };
  }
  return { key: 'safe', label: 'Safe', colorGroup: 'green' };
}

export async function getResidents() {
  assertRoleDataAccess('volunteer', 'Viewing the community resident list');
  const { residents } = ensureInitialized();
  const nowMs = Date.now();
  return residents.map((resident) => {
    const statusDisplay = getStatusDisplay(resident, nowMs);
    const inEmergency =
      resident.status === 'needs_help' ||
      resident.status === 'missed' ||
      statusDisplay.key === 'overdue';
    return {
      ...resident,
      phone: inEmergency ? resident.phone || '' : '',
      priority: calculatePriority(resident),
      statusDisplay,
    };
  });
}

export async function getResidentById(id) {
  const residents = await getResidents();
  return residents.find((r) => r.id === id) || null;
}

export async function getCurrentResident() {
  ensureInitialized();
  const id = readStorage(STORAGE_KEYS.CURRENT_RESIDENT_ID);
  if (!id) return null;
  const { residents } = ensureInitialized();
  const found = residents.find((r) => r.id === id);
  if (!found) return null;
  return {
    ...found,
    priority: calculatePriority(found),
    statusDisplay: getStatusDisplay(found),
  };
}

export async function registerResident(profile) {
  const activeLoc = getActiveAnchor();
  if (!activeLoc) {
    throw new Error('Please choose a location first.');
  }

  const trimmedName = String(profile.name || '').trim();
  const trimmedArea = String(profile.area || profile.neighbourhood || '').trim();
  if (!trimmedName || !trimmedArea) {
    throw new Error('Name and neighbourhood are required.');
  }

  const { residents } = ensureInitialized();
  const existingId = readStorage(STORAGE_KEYS.CURRENT_RESIDENT_ID);
  const nowIso = new Date().toISOString();

  const existingIndex = existingId ? residents.findIndex((r) => r.id === existingId) : -1;

  let savedResident;
  if (existingIndex >= 0) {
    const prev = residents[existingIndex];
    const hasCoords = typeof prev.lat === 'number' && typeof prev.lng === 'number';
    const coords = hasCoords
      ? { lat: prev.lat, lng: prev.lng }
      : randomResidentCoords(activeLoc.lat, activeLoc.lng);

    savedResident = {
      ...prev,
      name: trimmedName,
      area: trimmedArea,
      phone: String(profile.phone || prev.phone || '').trim(),
      city: activeLoc.displayName || activeLoc.shortName || prev.city || '',
      timezone: resolveUSCityTimezone(activeLoc),
      lat: coords.lat,
      lng: coords.lng,
      livesAlone: Boolean(profile.livesAlone),
      hasHeating: Boolean(profile.hasHeating),
      usesMedicalEquipment: Boolean(profile.usesMedicalEquipment),
      emergencyContact: profile.emergencyContact || prev.emergencyContact || null,
    };
    residents[existingIndex] = savedResident;
  } else {
    const coords = randomResidentCoords(activeLoc.lat, activeLoc.lng);
    savedResident = {
      id: `res-user-${Date.now()}`,
      name: trimmedName,
      area: trimmedArea,
      phone: String(profile.phone || '').trim(),
      city: activeLoc.displayName || activeLoc.shortName || '',
      timezone: resolveUSCityTimezone(activeLoc),
      lat: coords.lat,
      lng: coords.lng,
      livesAlone: Boolean(profile.livesAlone),
      hasHeating: Boolean(profile.hasHeating),
      usesMedicalEquipment: Boolean(profile.usesMedicalEquipment),
      emergencyContact: profile.emergencyContact || null,
      status: 'due',
      volunteerStatus: 'none',
      lastCheckInAt: null,
      nextCheckInAt: nowIso,
      notes: 'Registered via WarmCheck Resident page.',
      isDemo: false,
    };
    residents.unshift(savedResident);
  }

  writeStorage(STORAGE_KEYS.RESIDENTS, residents);
  writeStorage(STORAGE_KEYS.CURRENT_RESIDENT_ID, savedResident.id);
  return {
    ...savedResident,
    priority: calculatePriority(savedResident),
    statusDisplay: getStatusDisplay(savedResident),
  };
}

export async function submitCheckIn(residentId, type, helpDetails = null) {
  assertRoleDataAccess('resident', 'Submitting resident check-in');
  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) {
    throw new Error('Resident record not found.');
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const isHelp = type === 'needs_help';
  const existing = residents[index];
  const intervalHours = Number(existing.checkInIntervalHours) || CHECKIN_INTERVAL_HOURS;
  const nextCheckIn = isHelp
    ? null
    : new Date(now.getTime() + intervalHours * HOUR_MS).toISOString();
  const nextStatus = isHelp ? 'needs_help' : 'safe';
  const hasExactCoords =
    isHelp &&
    helpDetails?.exactLocation &&
    typeof helpDetails.exactLocation.lat === 'number' &&
    typeof helpDetails.exactLocation.lng === 'number';

  const helpLat = hasExactCoords ? Number(helpDetails.exactLocation.lat) : existing.lat;
  const helpLng = hasExactCoords ? Number(helpDetails.exactLocation.lng) : existing.lng;
  const locationPrecision = hasExactCoords ? 'exact' : 'approximate';

  const nextHelpRequest = isHelp
    ? {
        choices: Array.isArray(helpDetails?.choices) ? helpDetails.choices : [],
        otherText: String(helpDetails?.otherText || '').trim(),
        address: String(helpDetails?.address || '').trim(),
        lat: helpLat,
        lng: helpLng,
        locationPrecision,
        requestedAt: nowIso,
      }
    : null;

  const updated = {
    ...existing,
    status: nextStatus,
    volunteerStatus: isHelp ? 'none' : existing.volunteerStatus,
    lastCheckInAt: nowIso,
    nextCheckInAt: nextCheckIn,
    helpRequest: nextHelpRequest,
    outageReport: isHelp ? existing.outageReport || null : null,
  };

  residents[index] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);

  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
  };
}

export async function submitOutageReport(residentId, { issueType, details = '' }) {
  assertRoleDataAccess('resident', 'Submitting utility outage reports');
  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) {
    throw new Error('Resident record not found.');
  }

  const nowIso = new Date().toISOString();
  const trimmedDetails = String(details || '').trim().slice(0, 280);
  const existing = residents[index];

  const outageReport = {
    id: `outage-${Date.now()}`,
    issueType: String(issueType || 'No heat / furnace'),
    details: trimmedDetails,
    stage: 'received',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const mappedChoice = issueType.toLowerCase().includes('power')
    ? 'Power outage'
    : 'No heat';

  const updated = {
    ...existing,
    status: 'needs_help',
    volunteerStatus: 'none',
    lastCheckInAt: nowIso,
    nextCheckInAt: null,
    outageReport,
    helpRequest: existing.helpRequest || {
      choices: [mappedChoice],
      otherText: trimmedDetails,
      address: '',
      lat: existing.lat,
      lng: existing.lng,
      locationPrecision: 'approximate',
      requestedAt: nowIso,
    },
  };

  residents[index] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);
  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
  };
}

export async function claimCaseForVolunteer(residentId, volunteerName = 'Guest') {
  assertRoleDataAccess('volunteer', 'Claiming volunteer cases');
  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) {
    throw new Error('Resident record not found.');
  }

  const prev = residents[index];
  const nowIso = new Date().toISOString();
  const updated = {
    ...prev,
    volunteerStatus: prev.volunteerStatus === 'contacted' ? 'contacted' : 'assigned',
    assignedTo: String(volunteerName || 'Guest').trim() || 'Guest',
    assignedAt: nowIso,
    outageReport: prev.outageReport
      ? {
          ...prev.outageReport,
          stage: prev.outageReport.stage === 'received' ? 'assigned' : prev.outageReport.stage,
          updatedAt: nowIso,
        }
      : prev.outageReport || null,
  };

  residents[index] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);
  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
  };
}

export async function markCaseContacted(residentId) {
  assertRoleDataAccess('volunteer', 'Updating case contacted status');
  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) {
    throw new Error('Resident record not found.');
  }

  const prev = residents[index];
  const nowIso = new Date().toISOString();
  const updated = {
    ...prev,
    volunteerStatus: 'contacted',
    contactedAt: nowIso,
    outageReport: prev.outageReport
      ? { ...prev.outageReport, stage: 'contacted', updatedAt: nowIso }
      : prev.outageReport || null,
  };
  residents[index] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);

  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
  };
}

export async function markCaseResolved(residentId, resolvedByName = 'Guest') {
  assertRoleDataAccess('volunteer', 'Resolving volunteer cases');
  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) {
    throw new Error('Resident record not found.');
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const nextCheckIn = new Date(now.getTime() + CHECKIN_INTERVAL_HOURS * HOUR_MS);
  const prev = residents[index];

  const updated = {
    ...prev,
    status: 'safe',
    volunteerStatus: 'resolved',
    resolvedBy: String(resolvedByName || 'Guest').trim() || 'Guest',
    resolvedAt: nowIso,
    lastCheckInAt: nowIso,
    nextCheckInAt: nextCheckIn.toISOString(),
    helpRequest: null,
    outageReport: prev.outageReport
      ? { ...prev.outageReport, stage: 'resolved', updatedAt: nowIso }
      : prev.outageReport || null,
  };
  residents[index] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);

  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
  };
}

export async function saveEmergencyDebrief(residentId, { reachedInTime, note = '' }) {
  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) throw new Error('Resident record not found.');

  const updated = {
    ...residents[index],
    lastDebrief: {
      reachedInTime: Boolean(reachedInTime),
      note: String(note || '').trim().slice(0, 280),
      submittedAt: new Date().toISOString(),
    },
  };
  residents[index] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);
  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
  };
}

export async function simulateMissedCheckIn() {
  assertRoleDataAccess('volunteer', 'Simulating missed check-ins');
  const { residents } = ensureInitialized();
  if (residents.length === 0) {
    throw new Error('Please choose a location first.');
  }

  const candidateIndex = residents.findIndex(
    (r) => r.status === 'due' || r.status === 'safe'
  );

  const targetIndex = candidateIndex >= 0 ? candidateIndex : 0;
  const target = residents[targetIndex];
  const updated = {
    ...target,
    status: 'missed',
    volunteerStatus: 'none',
    nextCheckInAt: hoursFromNow(-1.5),
  };

  residents[targetIndex] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);

  return {
    affectedResident: {
      ...updated,
      priority: calculatePriority(updated),
      statusDisplay: getStatusDisplay(updated),
    },
    residents: await getResidents(),
  };
}

export async function resetDemoData() {
  const activeLoc = getActiveAnchor();
  if (!activeLoc) {
    return { residents: [], shelters: [] };
  }

  window.localStorage.removeItem(STORAGE_KEYS.CURRENT_RESIDENT_ID);
  window.localStorage.removeItem(STORAGE_KEYS.RESIDENTS);
  window.localStorage.removeItem(STORAGE_KEYS.SHELTERS);
  window.localStorage.removeItem(STORAGE_KEYS.SHELTER_HOLDS);
  const { shelters } = seedDemoForLocation(activeLoc);

  return {
    residents: await getResidents(),
    shelters: shelters.map(normalizeShelter),
  };
}

export function isShelterDataStale(updatedAt, nowMs = Date.now()) {
  if (!updatedAt) return true;
  const ts = Date.parse(updatedAt);
  if (Number.isNaN(ts)) return true;
  return nowMs - ts > SEVEN_DAYS_MS;
}

function normalizeShelter(shelter) {
  let openCots = typeof shelter.openCots === 'number' ? shelter.openCots : null;
  let totalCots = typeof shelter.totalCots === 'number' ? shelter.totalCots : null;

  if (openCots === null || totalCots === null) {
    const match = String(shelter.capacityText || '').match(/(\d+)\s+of\s+(\d+)/i);
    if (match) {
      openCots = Number(match[1]);
      totalCots = Number(match[2]);
    } else {
      openCots = 20;
      totalCots = 40;
    }
  }

  const clampedTotal = Math.max(1, totalCots);
  const clampedOpen = Math.max(0, Math.min(clampedTotal, openCots));
  const amenities = Array.isArray(shelter.amenities) ? shelter.amenities : [];
  const inferredPower =
    shelter.powerStatus ||
    (amenities.some((a) => /generator/i.test(a)) ? 'generator' : 'grid');

  return {
    ...shelter,
    openCots: clampedOpen,
    totalCots: clampedTotal,
    capacityText: `${clampedOpen} of ${clampedTotal} cots available`,
    powerStatus: inferredPower,
    sidewalkStatus: shelter.sidewalkStatus || 'plowed',
    staffNote:
      shelter.staffNote ||
      'Warm seating, blankets, and drinking water available during cold alerts.',
    updatedAt: shelter.updatedAt || new Date().toISOString(),
    amenities,
  };
}

export function calculateDistanceMiles(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 3958.8; // Earth radius in miles
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export async function getShelters() {
  const { shelters } = ensureInitialized();
  return shelters.map(normalizeShelter);
}

export async function updateShelterStatus(shelterId, updates) {
  const { shelters } = ensureInitialized();
  const normalizedList = shelters.map(normalizeShelter);
  const index = normalizedList.findIndex((s) => s.id === shelterId);
  if (index === -1) {
    throw new Error('Shelter not found.');
  }

  const prev = normalizedList[index];
  const nextTotal =
    typeof updates.totalCots === 'number'
      ? Math.max(1, updates.totalCots)
      : prev.totalCots;
  const nextOpen =
    typeof updates.openCots === 'number'
      ? Math.max(0, Math.min(nextTotal, updates.openCots))
      : Math.min(nextTotal, prev.openCots);

  const nextPower = updates.powerStatus || prev.powerStatus;
  let nextAmenities = Array.isArray(updates.amenities)
    ? updates.amenities
    : prev.amenities;

  if (nextPower === 'generator' && !nextAmenities.includes('Backup generator')) {
    nextAmenities = ['Backup generator', ...nextAmenities];
  } else if (nextPower !== 'generator') {
    nextAmenities = nextAmenities.filter((a) => a !== 'Backup generator');
  }

  if (updates.updatedAt) {
    const parsedTs = Date.parse(updates.updatedAt);
    if (Number.isNaN(parsedTs) || parsedTs > Date.now() + 5 * 60 * 1000) {
      throw new Error('Timestamp cannot be in the future.');
    }
  }

  const updated = normalizeShelter({
    ...prev,
    ...updates,
    totalCots: nextTotal,
    openCots: nextOpen,
    powerStatus: nextPower,
    sidewalkStatus: updates.sidewalkStatus || prev.sidewalkStatus || 'plowed',
    amenities: nextAmenities,
    updatedAt: new Date().toISOString(),
  });

  normalizedList[index] = updated;
  writeStorage(STORAGE_KEYS.SHELTERS, normalizedList);
  return updated;
}

export async function addShelter(input) {
  const activeLoc = getActiveAnchor();
  if (!activeLoc) {
    throw new Error('Please choose a location first.');
  }

  const name = String(input.name || '').trim();
  const area = String(input.area || 'Downtown').trim();
  const street = String(input.street || '').trim();
  if (!name) {
    throw new Error('Shelter name is required.');
  }

  const { shelters } = ensureInitialized();
  const normalizedList = shelters.map(normalizeShelter);
  const coords = coordsForArea(activeLoc.lat, activeLoc.lng, area);
  const cityLabel = activeLoc.shortName || activeLoc.displayName || 'Local Area';
  const totalCots = Math.max(1, Number(input.totalCots) || 25);
  const openCots = Math.max(0, Math.min(totalCots, Number(input.openCots ?? totalCots)));
  const powerStatus = input.powerStatus || 'generator';
  const baseAmenities = Array.isArray(input.amenities) ? input.amenities : [];
  const amenities =
    powerStatus === 'generator' && !baseAmenities.includes('Backup generator')
      ? ['Backup generator', ...baseAmenities]
      : baseAmenities;

  const created = normalizeShelter({
    id: `shelter-user-${Date.now()}`,
    name,
    area,
    address: `${street || `${Math.floor(100 + Math.random() * 800)} Community Way`}, ${cityLabel}`,
    lat: Number((coords.lat + (Math.random() * 0.006 - 0.003)).toFixed(5)),
    lng: Number((coords.lng + (Math.random() * 0.006 - 0.003)).toFixed(5)),
    hours: String(input.hours || 'Open 24 hours during Cold Alerts').trim(),
    openCots,
    totalCots,
    powerStatus,
    sidewalkStatus: input.sidewalkStatus || 'plowed',
    staffNote:
      String(input.staffNote || '').trim() ||
      'Warm seating, hot drinks, and device charging available.',
    phone: String(input.phone || '(555) 015-2020').trim(),
    amenities,
    updatedAt: new Date().toISOString(),
    isDemo: false,
  });

  const nextList = [created, ...normalizedList];
  writeStorage(STORAGE_KEYS.SHELTERS, nextList);
  return created;
}

export async function getShelterHolds() {
  const holds = readStorage(STORAGE_KEYS.SHELTER_HOLDS);
  return Array.isArray(holds) ? holds : [];
}

export async function reserveShelterCot(shelterId, residentName = 'Guest Resident') {
  const { shelters } = ensureInitialized();
  const normalizedList = shelters.map(normalizeShelter);
  const index = normalizedList.findIndex((s) => s.id === shelterId);
  if (index === -1) throw new Error('Shelter not found.');

  const target = normalizedList[index];
  if (target.powerStatus === 'offline' || target.openCots <= 0) {
    throw new Error('No open cots are available at this shelter right now.');
  }

  const holds = await getShelterHolds();
  if (holds.some((h) => h.shelterId === shelterId)) {
    return { shelter: target, holds };
  }

  const updatedShelter = await updateShelterStatus(shelterId, {
    openCots: target.openCots - 1,
  });

  const nextHolds = [
    ...holds,
    {
      id: `hold-${Date.now()}`,
      shelterId,
      shelterName: target.name,
      residentName: String(residentName || 'Guest Resident').trim(),
      createdAt: new Date().toISOString(),
    },
  ];
  writeStorage(STORAGE_KEYS.SHELTER_HOLDS, nextHolds);

  return { shelter: updatedShelter, holds: nextHolds };
}

export async function cancelShelterHold(shelterId) {
  const holds = await getShelterHolds();
  const existing = holds.find((h) => h.shelterId === shelterId);
  if (!existing) {
    return { holds };
  }

  const nextHolds = holds.filter((h) => h.shelterId !== shelterId);
  writeStorage(STORAGE_KEYS.SHELTER_HOLDS, nextHolds);

  const shelters = await getShelters();
  const target = shelters.find((s) => s.id === shelterId);
  let updatedShelter = target || null;
  if (target) {
    updatedShelter = await updateShelterStatus(shelterId, {
      openCots: Math.min(target.totalCots, target.openCots + 1),
    });
  }

  return { shelter: updatedShelter, holds: nextHolds };
}

export async function requestShelterRide(shelter, residentOverride = null) {
  const activeLoc = getActiveAnchor();
  if (!activeLoc) {
    throw new Error('Please choose a location first.');
  }

  const { residents } = ensureInitialized();
  const currentId = readStorage(STORAGE_KEYS.CURRENT_RESIDENT_ID);
  const existing = currentId ? residents.find((r) => r.id === currentId) : null;

  if (existing) {
    const updated = await submitCheckIn(existing.id, 'needs_help', {
      choices: ['Transport to a shelter'],
      otherText: `Ride requested to ${shelter.name} (${shelter.address}).`,
    });
    return { resident: updated, createdNew: false };
  }

  const name = String(residentOverride?.name || '').trim();
  const area = String(residentOverride?.area || shelter.area || 'Downtown').trim();
  if (!name) {
    throw new Error('Please enter your name so volunteers know who to pick up.');
  }

  const registered = await registerResident({
    name,
    area,
    livesAlone: true,
    hasHeating: false,
    usesMedicalEquipment: false,
  });

  const updated = await submitCheckIn(registered.id, 'needs_help', {
    choices: ['Transport to a shelter'],
    otherText: `Ride requested to ${shelter.name} (${shelter.address}).`,
  });

  return { resident: updated, createdNew: true };
}

export async function getLargerTextPreference() {
  const mode = await getFontSizeMode();
  return mode !== 'default';
}

export async function setLargerTextPreference(enabled) {
  await setFontSizeMode(enabled ? 'large' : 'default');
  return Boolean(enabled);
}

export async function getFontSizeMode() {
  try {
    const mode = window.localStorage.getItem(STORAGE_KEYS.FONT_SIZE_MODE);
    if (mode === 'large' || mode === 'xlarge' || mode === 'default') {
      return mode;
    }
    return window.localStorage.getItem(STORAGE_KEYS.LARGER_TEXT) === 'true' ? 'large' : 'default';
  } catch {
    return 'default';
  }
}

export async function setFontSizeMode(mode) {
  const normalized = mode === 'xlarge' || mode === 'large' ? mode : 'default';
  try {
    window.localStorage.setItem(STORAGE_KEYS.FONT_SIZE_MODE, normalized);
    window.localStorage.setItem(STORAGE_KEYS.LARGER_TEXT, String(normalized !== 'default'));
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export async function getHighContrastPreference() {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.HIGH_CONTRAST) === 'true';
  } catch {
    return false;
  }
}

export async function setHighContrastPreference(enabled) {
  const value = Boolean(enabled);
  try {
    window.localStorage.setItem(STORAGE_KEYS.HIGH_CONTRAST, String(value));
  } catch {
    // Ignore storage quota errors
  }
  return value;
}

export async function getLanguagePreference() {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.LANGUAGE) === 'es' ? 'es' : 'en';
  } catch {
    return 'en';
  }
}

export async function setLanguagePreference(lang) {
  const normalized = lang === 'es' ? 'es' : 'en';
  try {
    window.localStorage.setItem(STORAGE_KEYS.LANGUAGE, normalized);
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export async function isColdBannerDismissed(bannerKey) {
  try {
    const saved = readStorage(STORAGE_KEYS.ALERT_DISMISSED);
    if (!saved || saved.key !== bannerKey) return false;
    return Date.now() - Number(saved.dismissedAt || 0) < ALERT_DISMISS_DURATION_MS;
  } catch {
    return false;
  }
}

export async function dismissColdBanner(bannerKey) {
  try {
    writeStorage(STORAGE_KEYS.ALERT_DISMISSED, {
      key: String(bannerKey || ''),
      dismissedAt: Date.now(),
    });
  } catch {
    // Ignore storage quota errors
  }
}

export async function getThemePreference() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.THEME);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export async function setThemePreference(theme) {
  const value = theme === 'dark' ? 'dark' : 'light';
  try {
    window.localStorage.setItem(STORAGE_KEYS.THEME, value);
  } catch {
    // Ignore storage quota errors
  }
  return value;
}
