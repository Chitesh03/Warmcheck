import { resolveUSCityTimezone } from '../utils/formatTime.js';
import { normalizeLang } from '../utils/i18n.js';
import { roundCoordsApprox } from '../utils/geo.js';
import { isSupabaseConfigured, supabase } from './supabase.js';
import { getAuthSession, isVolunteerVerified, resolveDisplayName } from './auth.js';
import {
  clearOfflineQueue,
  enqueueOfflineAction,
  getEmergencyMode,
  getOfflineQueue,
  recordVolunteerAction,
} from './features.js';

const STORAGE_KEYS = {
  LOCATION: 'warmcheck_location_v1',
  RESIDENTS: 'warmcheck_residents_v1',
  SHELTERS: 'warmcheck_shelters_v1',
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
    return role === 'resident' || role === 'volunteer' || role === 'admin' ? role : null;
  } catch {
    return null;
  }
}

function assertRoleDataAccess(allowedRole, actionLabel) {
  const activeRole = readSessionRole();
  if (activeRole === 'admin') return;
  if (activeRole && activeRole !== allowedRole) {
    throw new Error(`Access denied: ${actionLabel} is restricted to ${allowedRole}s.`);
  }
}

function hoursFromNow(hours) {
  return new Date(Date.now() + hours * HOUR_MS).toISOString();
}

function hashSeed(str) {
  const s = String(str || 'warmcheck');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function deterministicCoords(seed, centerLat = 41.8781, centerLng = -87.6298) {
  const h = hashSeed(seed);
  const angle = ((h % 360) * Math.PI) / 180;
  const radius = 0.005 + ((h % 100) / 100) * 0.02;
  return {
    lat: Number((Number(centerLat) + radius * Math.sin(angle)).toFixed(5)),
    lng: Number((Number(centerLng) + radius * Math.cos(angle)).toFixed(5)),
  };
}

function parseCheckInNote(rawNote) {
  const text = String(rawNote || '').trim();
  if (!text) return { summary: '' };
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch {
      // Fallback to raw text summary
    }
  }
  return { summary: text };
}

function serializeCheckInNote(payload) {
  if (!payload || typeof payload !== 'object') {
    return String(payload || '').trim();
  }
  return JSON.stringify(payload);
}

function buildResidentFromProfileAndCheckIns(
  profile,
  checkIns = [],
  anchorLocation = null,
  userMeta = {}
) {
  const ordered = [...checkIns].sort(
    (a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0)
  );
  const latest = ordered[0] || null;
  const noteMeta = parseCheckInNote(latest?.note);
  const cityLabel =
    String(profile?.city || anchorLocation?.displayName || anchorLocation?.shortName || '').trim() ||
    'Local Area';
  const anchorLat = Number(anchorLocation?.lat ?? 41.8781);
  const anchorLng = Number(anchorLocation?.lng ?? -87.6298);
  const fallbackCoords = deterministicCoords(profile?.id || cityLabel, anchorLat, anchorLng);

  const area =
    String(noteMeta.area || userMeta.area || '').trim() ||
    cityLabel.split(',')[0].trim() ||
    'Downtown';

  const helpRequest = noteMeta.helpRequest || null;
  const lat =
    typeof helpRequest?.lat === 'number'
      ? helpRequest.lat
      : typeof userMeta.lat === 'number'
        ? userMeta.lat
        : fallbackCoords.lat;
  const lng =
    typeof helpRequest?.lng === 'number'
      ? helpRequest.lng
      : typeof userMeta.lng === 'number'
        ? userMeta.lng
        : fallbackCoords.lng;

  const status = latest?.status || 'due';
  const residentObj = {
    id: profile.id,
    name: resolveDisplayName(profile?.name || userMeta.name, userMeta.email || ''),
    area,
    phone: String(profile?.phone || userMeta.phone || '').trim(),
    city: cityLabel,
    timezone: resolveUSCityTimezone({ displayName: cityLabel, timezone: anchorLocation?.timezone }),
    lat,
    lng,
    livesAlone: noteMeta.livesAlone ?? Boolean(userMeta.livesAlone),
    hasHeating:
      noteMeta.hasHeating !== undefined
        ? Boolean(noteMeta.hasHeating)
        : userMeta.hasHeating !== undefined
          ? Boolean(userMeta.hasHeating)
          : true,
    usesMedicalEquipment: noteMeta.usesMedicalEquipment ?? Boolean(userMeta.usesMedicalEquipment),
    medicalDetails: String(noteMeta.medicalDetails || userMeta.medicalDetails || '').trim(),
    hasPets: noteMeta.hasPets ?? Boolean(userMeta.hasPets),
    petDetails: String(noteMeta.petDetails || userMeta.petDetails || '').trim(),
    buddies: Array.isArray(noteMeta.buddies)
      ? noteMeta.buddies.slice(0, 2)
      : Array.isArray(userMeta.buddies)
        ? userMeta.buddies.slice(0, 2)
        : [],
    fireStatus: noteMeta.fireStatus || userMeta.fireStatus || 'none',
    selfCheckEnabled: noteMeta.selfCheckEnabled ?? Boolean(userMeta.selfCheckEnabled),
    lastMovedAt: noteMeta.lastMovedAt || userMeta.lastMovedAt || null,
    emergencyContact: noteMeta.emergencyContact || userMeta.emergencyContact || null,
    status,
    volunteerStatus:
      noteMeta.volunteerStatus || (status === 'safe' && noteMeta.resolvedBy ? 'resolved' : 'none'),
    assignedTo: noteMeta.assignedTo || '',
    assignedAt: noteMeta.assignedAt || null,
    contactedAt: noteMeta.contactedAt || null,
    resolvedBy: noteMeta.resolvedBy || '',
    resolvedAt: noteMeta.resolvedAt || null,
    lastCheckInAt: latest?.created_at || null,
    nextCheckInAt: latest ? latest.next_check_in ?? null : null,
    helpRequest,
    outageReport: noteMeta.outageReport || null,
    lastDebrief: noteMeta.lastDebrief || null,
    notes: String(noteMeta.summary || '').trim(),
    checkIns: ordered,
  };

  return {
    ...residentObj,
    priority: calculatePriority(residentObj),
    statusDisplay: getStatusDisplay(residentObj),
  };
}

function parseCapacityFromDb(rawCapacity, rawStatus) {
  const statusStr = String(rawStatus || 'open').toLowerCase();
  const capStr = String(rawCapacity ?? '').trim();
  const pairMatch = capStr.match(/(\d+)\s*(?:of|\/)\s*(\d+)/i);
  if (pairMatch) {
    const open = Number(pairMatch[1]);
    const total = Math.max(1, Number(pairMatch[2]));
    return {
      openCots: statusStr === 'full' || statusStr === 'closed' || statusStr === 'offline' ? 0 : Math.min(total, open),
      totalCots: total,
    };
  }
  const singleMatch = capStr.match(/(\d+)/);
  const total = singleMatch ? Math.max(1, Number(singleMatch[1])) : 30;
  let open = total;
  if (statusStr === 'full' || statusStr === 'closed' || statusStr === 'offline') {
    open = 0;
  } else if (statusStr === 'filling' || statusStr === 'limited') {
    open = Math.max(1, Math.min(5, Math.ceil(total * 0.2)));
  }
  return { openCots: open, totalCots: total };
}

function mapDbShelterToUi(row, anchorLocation = null) {
  const statusLower = String(row.status || 'open').toLowerCase();
  const { openCots, totalCots } = parseCapacityFromDb(row.capacity, row.status);
  const anchorLat = Number(anchorLocation?.lat ?? 41.8781);
  const anchorLng = Number(anchorLocation?.lng ?? -87.6298);
  const coords = deterministicCoords(`shelter-${row.id || row.name}`, anchorLat, anchorLng);
  const cityStr = String(row.city || anchorLocation?.shortName || anchorLocation?.displayName || '').trim();
  const addressStr = String(row.address || '').trim();
  const areaGuess =
    LOCAL_AREAS.find((a) => addressStr.toLowerCase().includes(a.toLowerCase())) ||
    cityStr.split(',')[0].trim() ||
    'Downtown';

  const powerStatus =
    statusLower === 'offline' || statusLower === 'power_offline'
      ? 'offline'
      : statusLower === 'grid'
        ? 'grid'
        : 'generator';

  const amenities = ['Wheelchair accessible', 'Hot food & drinks', 'Charging stations'];
  if (powerStatus === 'generator') {
    amenities.unshift('Backup generator');
  }

  return normalizeShelter({
    id: row.id,
    name: String(row.name || 'Warming Shelter'),
    area: areaGuess,
    city: cityStr,
    address: addressStr || cityStr,
    lat: typeof row.lat === 'number' ? row.lat : coords.lat,
    lng: typeof row.lng === 'number' ? row.lng : coords.lng,
    hours: String(row.hours || 'Open 24 hours during Cold Alerts'),
    openCots,
    totalCots,
    status: row.status || 'open',
    capacity: row.capacity,
    powerStatus,
    sidewalkStatus: row.sidewalk_status || 'plowed',
    staffNote:
      row.staff_note ||
      'Warm seating, blankets, and drinking water available during cold alerts.',
    phone: String(row.phone || '').trim(),
    amenities,
    updatedAt: row.updated_at || new Date().toISOString(),
    source: 'Supabase',
    capacityKnown: true,
  });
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

function ensureInitialized() {
  const residents = readStorage(STORAGE_KEYS.RESIDENTS);
  const shelters = readStorage(STORAGE_KEYS.SHELTERS);
  return {
    residents: Array.isArray(residents) ? residents : [],
    shelters: Array.isArray(shelters) ? shelters : [],
  };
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

  writeStorage(STORAGE_KEYS.LOCATION, normalized);

  return normalized;
}

export async function clearSavedLocation() {
  window.localStorage.removeItem(STORAGE_KEYS.LOCATION);
}

export function calculatePriority(resident) {
  const reasons = [];
  let score = 0;
  const choices = Array.isArray(resident.helpRequest?.choices) ? resident.helpRequest.choices : [];
  const hasPowerOutage =
    choices.includes('Power out') ||
    choices.includes('Power outage') ||
    /power/i.test(String(resident.outageReport?.issueType || ''));
  const hasNoHeat = !resident.hasHeating || choices.includes('No heat');

  if (resident.status === 'needs_help') {
    score += 5;
    reasons.push({ key: 'needs_help', label: 'Needs help', points: 5 });
  }
  if (resident.fireStatus === 'need_ride') {
    score += 5;
    reasons.push({ key: 'fire_ride', label: '🔥 Needs evacuation ride', points: 5 });
  } else if (resident.fireStatus === 'still_here') {
    score += 2;
    reasons.push({ key: 'fire_still_here', label: '🔥 Still at home', points: 2 });
  }
  if (hasNoHeat) {
    score += 3;
    reasons.push({ key: 'no_heating', label: 'No heating', points: 3 });
  }
  if (resident.usesMedicalEquipment) {
    const medDetail = String(resident.medicalDetails || '').trim();
    const isOutageBoost = hasPowerOutage || hasNoHeat;
    const pts = isOutageBoost ? 5 : 3;
    score += pts;
    reasons.push({
      key: 'medical_equipment',
      label: isOutageBoost
        ? `⚡ Medical outage${medDetail ? ` (${medDetail})` : ''}`
        : `Medical equipment${medDetail ? ` (${medDetail})` : ''}`,
      points: pts,
    });
  }
  if (resident.hasPets) {
    const petPts = getEmergencyMode() === 'fire' ? 2 : 1;
    score += petPts;
    reasons.push({
      key: 'pets',
      label: `Pets${resident.petDetails ? ` (${resident.petDetails})` : ''}`,
      points: petPts,
    });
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
  const session = getAuthSession();
  const activeLoc = getActiveAnchor();
  const nowMs = Date.now();

  const canSeeExactAddress =
    session.role === 'admin' ||
    Boolean(session.verified) ||
    isVolunteerVerified(session.email) ||
    isVolunteerVerified(session.userId);

  const applyPrivacyMask = (built, statusDisplay) => {
    const inEmergency =
      built.status === 'needs_help' ||
      built.status === 'missed' ||
      statusDisplay.key === 'overdue' ||
      built.fireStatus === 'need_ride';

    if (canSeeExactAddress) {
      return {
        ...built,
        addressVisible: true,
        phone: inEmergency ? built.phone || '' : '',
        statusDisplay,
      };
    }

    const approxMain = roundCoordsApprox(built.lat, built.lng);
    const approxHelp = built.helpRequest
      ? {
          ...built.helpRequest,
          address: '',
          lat: approxMain.lat,
          lng: approxMain.lng,
          locationPrecision: 'approximate',
          redactedForUnverified: true,
        }
      : null;

    return {
      ...built,
      lat: approxMain.lat,
      lng: approxMain.lng,
      helpRequest: approxHelp,
      addressVisible: false,
      phone: '',
      statusDisplay,
    };
  };

  if (isSupabaseConfigured && supabase) {
    let profileRows = [];
    let checkInRows = [];

    const { data: joinedRows, error: joinError } = await supabase
      .from('check_ins')
      .select(
        'id, resident_id, status, note, created_at, next_check_in, profiles(id, name, role, phone, city)'
      )
      .order('created_at', { ascending: false });

    const { data: residentProfiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id, name, role, phone, city')
      .eq('role', 'resident');

    if (profilesError && joinError) {
      throw new Error(
        profilesError.message || joinError.message || 'Could not load residents from Supabase.'
      );
    }

    if (Array.isArray(residentProfiles)) {
      profileRows = residentProfiles;
    }

    if (!joinError && Array.isArray(joinedRows)) {
      checkInRows = joinedRows;
      // Include any profile found only via join if profiles query was limited by RLS
      const knownIds = new Set(profileRows.map((p) => p.id));
      for (const row of joinedRows) {
        const joinedProfile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
        if (joinedProfile?.id && !knownIds.has(joinedProfile.id)) {
          knownIds.add(joinedProfile.id);
          profileRows.push(joinedProfile);
        }
      }
    } else {
      const { data: rawCheckIns, error: rawErr } = await supabase
        .from('check_ins')
        .select('id, resident_id, status, note, created_at, next_check_in')
        .order('created_at', { ascending: false });
      if (rawErr) {
        throw new Error(rawErr.message || 'Could not load check-ins from Supabase.');
      }
      checkInRows = Array.isArray(rawCheckIns) ? rawCheckIns : [];
    }

    const checkInsByResident = new Map();
    for (const row of checkInRows) {
      if (!row?.resident_id) continue;
      if (!checkInsByResident.has(row.resident_id)) {
        checkInsByResident.set(row.resident_id, []);
      }
      checkInsByResident.get(row.resident_id).push(row);
    }

    // Ensure any check-in whose resident_id wasn't in residentProfiles still displays gracefully
    const profileMap = new Map(profileRows.map((p) => [p.id, p]));
    for (const [resId, list] of checkInsByResident.entries()) {
      if (!profileMap.has(resId)) {
        const joined = Array.isArray(list[0]?.profiles)
          ? list[0].profiles[0]
          : list[0]?.profiles;
        profileMap.set(
          resId,
          joined || {
            id: resId,
            name: 'Resident',
            role: 'resident',
            phone: '',
            city: activeLoc?.displayName || '',
          }
        );
      }
    }

    return Array.from(profileMap.values()).map((prof) => {
      const built = buildResidentFromProfileAndCheckIns(
        prof,
        checkInsByResident.get(prof.id) || [],
        activeLoc
      );
      const statusDisplay = getStatusDisplay(built, nowMs);
      return applyPrivacyMask(built, statusDisplay);
    });
  }

  const { residents } = ensureInitialized();
  return residents.map((resident) => {
    const statusDisplay = getStatusDisplay(resident, nowMs);
    const built = {
      ...resident,
      priority: calculatePriority(resident),
    };
    return applyPrivacyMask(built, statusDisplay);
  });
}

export async function getResidentById(id) {
  const residents = await getResidents();
  return residents.find((r) => r.id === id) || null;
}

export async function getCurrentResident() {
  const session = getAuthSession();
  const activeLoc = getActiveAnchor();

  if (isSupabaseConfigured && supabase) {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return null;
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, name, role, phone, city')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      throw new Error(profileError.message || 'Could not load your resident profile.');
    }

    const { data: checkIns, error: checkInsError } = await supabase
      .from('check_ins')
      .select('id, resident_id, status, note, created_at, next_check_in')
      .eq('resident_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20);

    if (checkInsError) {
      throw new Error(checkInsError.message || 'Could not load your check-ins.');
    }

    const effectiveProfile = profile || {
      id: user.id,
      name: user.user_metadata?.name || session.name,
      role: 'resident',
      phone: user.user_metadata?.phone || session.phone,
      city: user.user_metadata?.city || activeLoc?.displayName || '',
    };

    return buildResidentFromProfileAndCheckIns(
      effectiveProfile,
      Array.isArray(checkIns) ? checkIns : [],
      activeLoc,
      { ...(user.user_metadata || {}), email: user.email || '' }
    );
  }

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

  const session = getAuthSession();
  if (isSupabaseConfigured && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new Error('Please sign in first to save your resident profile.');
    }

    const cityLabel = String(
      activeLoc.displayName || activeLoc.shortName || session.city || ''
    ).trim();
    const phoneStr = String(profile.phone || session.phone || '').trim();
    const coords = deterministicCoords(user.id, activeLoc.lat, activeLoc.lng);

    const { error: upsertErr } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        name: trimmedName,
        role: 'resident',
        phone: phoneStr,
        city: cityLabel,
      },
      { onConflict: 'id' }
    );
    if (upsertErr) {
      throw new Error(upsertErr.message || 'Could not update resident profile.');
    }

    try {
      await supabase.auth.updateUser({
        data: {
          name: trimmedName,
          phone: phoneStr,
          city: cityLabel,
          area: trimmedArea,
          livesAlone: Boolean(profile.livesAlone),
          hasHeating: Boolean(profile.hasHeating),
          usesMedicalEquipment: Boolean(profile.usesMedicalEquipment),
          medicalDetails: String(profile.medicalDetails || '').trim(),
          hasPets: Boolean(profile.hasPets),
          petDetails: String(profile.petDetails || '').trim(),
          buddies: Array.isArray(profile.buddies) ? profile.buddies.slice(0, 2) : [],
          selfCheckEnabled: Boolean(profile.selfCheckEnabled),
          emergencyContact: profile.emergencyContact || null,
          lat: coords.lat,
          lng: coords.lng,
        },
      });
    } catch {
      // Metadata sync is optional
    }

    const { data: existingCheckIns } = await supabase
      .from('check_ins')
      .select('id, resident_id, status, note, created_at, next_check_in')
      .eq('resident_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1);

    if (!existingCheckIns || existingCheckIns.length === 0) {
      await supabase.from('check_ins').insert({
        resident_id: user.id,
        status: 'due',
        note: serializeCheckInNote({
          area: trimmedArea,
          livesAlone: Boolean(profile.livesAlone),
          hasHeating: Boolean(profile.hasHeating),
          usesMedicalEquipment: Boolean(profile.usesMedicalEquipment),
          medicalDetails: String(profile.medicalDetails || '').trim(),
          hasPets: Boolean(profile.hasPets),
          petDetails: String(profile.petDetails || '').trim(),
          buddies: Array.isArray(profile.buddies) ? profile.buddies.slice(0, 2) : [],
          selfCheckEnabled: Boolean(profile.selfCheckEnabled),
          emergencyContact: profile.emergencyContact || null,
          summary: 'Registered via WarmCheck Resident page.',
        }),
        next_check_in: new Date().toISOString(),
      });
    }

    return getCurrentResident();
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
      medicalDetails: String(profile.medicalDetails ?? prev.medicalDetails ?? '').trim(),
      hasPets: profile.hasPets !== undefined ? Boolean(profile.hasPets) : Boolean(prev.hasPets),
      petDetails: String(profile.petDetails ?? prev.petDetails ?? '').trim(),
      buddies: Array.isArray(profile.buddies)
        ? profile.buddies.slice(0, 2)
        : Array.isArray(prev.buddies)
          ? prev.buddies.slice(0, 2)
          : [],
      selfCheckEnabled:
        profile.selfCheckEnabled !== undefined
          ? Boolean(profile.selfCheckEnabled)
          : Boolean(prev.selfCheckEnabled),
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
      medicalDetails: String(profile.medicalDetails || '').trim(),
      hasPets: Boolean(profile.hasPets),
      petDetails: String(profile.petDetails || '').trim(),
      buddies: Array.isArray(profile.buddies) ? profile.buddies.slice(0, 2) : [],
      fireStatus: 'none',
      selfCheckEnabled: Boolean(profile.selfCheckEnabled),
      lastMovedAt: null,
      emergencyContact: profile.emergencyContact || null,
      status: 'due',
      volunteerStatus: 'none',
      lastCheckInAt: null,
      nextCheckInAt: nowIso,
      notes: 'Registered via WarmCheck Resident page.',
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
  const session = getAuthSession();

  if (isSupabaseConfigured && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const targetId = user?.id || residentId;
    if (!targetId) {
      throw new Error('Resident record not found.');
    }

    const current = await getCurrentResident();
    const now = new Date();
    const nowIso = now.toISOString();
    const isHelp = type === 'needs_help';
    const nextCheckIn = isHelp
      ? null
      : new Date(now.getTime() + CHECKIN_INTERVAL_HOURS * HOUR_MS).toISOString();
    const nextStatus = isHelp ? 'needs_help' : 'safe';

    const hasExactCoords =
      isHelp &&
      helpDetails?.exactLocation &&
      typeof helpDetails.exactLocation.lat === 'number' &&
      typeof helpDetails.exactLocation.lng === 'number';

    const helpLat = hasExactCoords
      ? Number(helpDetails.exactLocation.lat)
      : current?.lat ?? null;
    const helpLng = hasExactCoords
      ? Number(helpDetails.exactLocation.lng)
      : current?.lng ?? null;

    const helpRequest = isHelp
      ? {
          choices: Array.isArray(helpDetails?.choices) ? helpDetails.choices : [],
          otherText: String(helpDetails?.otherText || '').trim(),
          address: String(helpDetails?.address || '').trim(),
          lat: helpLat,
          lng: helpLng,
          locationPrecision: hasExactCoords ? 'exact' : 'approximate',
          requestedAt: nowIso,
        }
      : null;

    const summary = isHelp
      ? [
          ...(helpRequest?.choices || []),
          helpRequest?.otherText,
          helpRequest?.address,
        ]
          .filter(Boolean)
          .join(' · ') || 'Help requested'
      : 'Checked in OK';

    const notePayload = serializeCheckInNote({
      summary,
      area: current?.area || '',
      livesAlone: Boolean(current?.livesAlone),
      hasHeating: current ? Boolean(current.hasHeating) : true,
      usesMedicalEquipment: Boolean(current?.usesMedicalEquipment),
      medicalDetails: String(current?.medicalDetails || '').trim(),
      hasPets: Boolean(current?.hasPets),
      petDetails: String(current?.petDetails || '').trim(),
      buddies: Array.isArray(current?.buddies) ? current.buddies.slice(0, 2) : [],
      fireStatus: current?.fireStatus || 'none',
      selfCheckEnabled: Boolean(current?.selfCheckEnabled),
      lastMovedAt: current?.lastMovedAt || null,
      emergencyContact: current?.emergencyContact || null,
      helpRequest,
      outageReport: isHelp ? current?.outageReport || null : null,
      volunteerStatus: isHelp ? 'none' : current?.volunteerStatus || 'none',
    });

    const { error } = await supabase.from('check_ins').insert({
      resident_id: targetId,
      status: nextStatus,
      note: notePayload,
      next_check_in: nextCheckIn,
    });

    if (error) {
      throw new Error(error.message || 'Could not save check-in to Supabase.');
    }

    return getCurrentResident();
  }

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
  const session = getAuthSession();
  const nowIso = new Date().toISOString();
  const trimmedDetails = String(details || '').trim().slice(0, 280);
  const mappedChoice = String(issueType || '').toLowerCase().includes('power')
    ? 'Power outage'
    : 'No heat';

  if (isSupabaseConfigured && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const targetId = user?.id || residentId;
    const current = await getCurrentResident();
    const outageReport = {
      id: `outage-${Date.now()}`,
      issueType: String(issueType || 'No heat / furnace'),
      details: trimmedDetails,
      stage: 'received',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const helpRequest = current?.helpRequest || {
      choices: [mappedChoice],
      otherText: trimmedDetails,
      address: '',
      lat: current?.lat ?? null,
      lng: current?.lng ?? null,
      locationPrecision: 'approximate',
      requestedAt: nowIso,
    };
    const notePayload = serializeCheckInNote({
      summary: `${outageReport.issueType}${trimmedDetails ? `: ${trimmedDetails}` : ''}`,
      area: current?.area || '',
      livesAlone: Boolean(current?.livesAlone),
      hasHeating: current ? Boolean(current.hasHeating) : true,
      usesMedicalEquipment: Boolean(current?.usesMedicalEquipment),
      medicalDetails: String(current?.medicalDetails || '').trim(),
      hasPets: Boolean(current?.hasPets),
      petDetails: String(current?.petDetails || '').trim(),
      buddies: Array.isArray(current?.buddies) ? current.buddies.slice(0, 2) : [],
      fireStatus: current?.fireStatus || 'none',
      selfCheckEnabled: Boolean(current?.selfCheckEnabled),
      lastMovedAt: current?.lastMovedAt || null,
      emergencyContact: current?.emergencyContact || null,
      outageReport,
      helpRequest,
      volunteerStatus: 'none',
    });

    const { error } = await supabase.from('check_ins').insert({
      resident_id: targetId,
      status: 'needs_help',
      note: notePayload,
      next_check_in: null,
    });
    if (error) {
      throw new Error(error.message || 'Could not submit outage report.');
    }
    return getCurrentResident();
  }

  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) {
    throw new Error('Resident record not found.');
  }

  const existing = residents[index];
  const outageReport = {
    id: `outage-${Date.now()}`,
    issueType: String(issueType || 'No heat / furnace'),
    details: trimmedDetails,
    stage: 'received',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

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

async function fetchLatestResidentRecordForVolunteer(residentId) {
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, name, role, phone, city')
    .eq('id', residentId)
    .maybeSingle();

  const { data: rows, error } = await supabase
    .from('check_ins')
    .select('id, resident_id, status, note, created_at, next_check_in')
    .eq('resident_id', residentId)
    .order('created_at', { ascending: false })
    .limit(5);

  if (error) {
    throw new Error(error.message || 'Could not load resident check-in.');
  }

  const latest = Array.isArray(rows) ? rows[0] : null;
  const noteMeta = parseCheckInNote(latest?.note);
  return {
    profile: profile || { id: residentId, name: 'Resident', role: 'resident', phone: '', city: '' },
    latest,
    rows: Array.isArray(rows) ? rows : [],
    noteMeta,
  };
}

export async function claimCaseForVolunteer(residentId, volunteerName = 'Guest') {
  assertRoleDataAccess('volunteer', 'Claiming volunteer cases');
  const session = getAuthSession();
  const nowIso = new Date().toISOString();
  const cleanVolunteer = String(volunteerName || 'Guest').trim() || 'Guest';

  if (isSupabaseConfigured && supabase) {
    const { profile, latest, noteMeta } = await fetchLatestResidentRecordForVolunteer(residentId);
    const nextMeta = {
      ...noteMeta,
      volunteerStatus: noteMeta.volunteerStatus === 'contacted' ? 'contacted' : 'assigned',
      assignedTo: cleanVolunteer,
      assignedAt: nowIso,
      outageReport: noteMeta.outageReport
        ? {
            ...noteMeta.outageReport,
            stage: noteMeta.outageReport.stage === 'received' ? 'assigned' : noteMeta.outageReport.stage,
            updatedAt: nowIso,
          }
        : noteMeta.outageReport || null,
    };

    if (latest?.id) {
      const { data: updatedRows, error: updErr } = await supabase
        .from('check_ins')
        .update({ note: serializeCheckInNote(nextMeta) })
        .eq('id', latest.id)
        .select('id, resident_id, status, note, created_at, next_check_in');
      if (!updErr && Array.isArray(updatedRows) && updatedRows.length > 0) {
        return buildResidentFromProfileAndCheckIns(profile, updatedRows, getActiveAnchor());
      }
    }

    const { data: inserted, error: insErr } = await supabase
      .from('check_ins')
      .insert({
        resident_id: residentId,
        status: latest?.status || 'needs_help',
        note: serializeCheckInNote(nextMeta),
        next_check_in: latest?.next_check_in ?? null,
      })
      .select('id, resident_id, status, note, created_at, next_check_in')
      .single();
    if (insErr) {
      throw new Error(insErr.message || 'Could not claim resident case.');
    }
    return buildResidentFromProfileAndCheckIns(profile, [inserted], getActiveAnchor());
  }

  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) {
    throw new Error('Resident record not found.');
  }

  const prev = residents[index];
  const updated = {
    ...prev,
    volunteerStatus: prev.volunteerStatus === 'contacted' ? 'contacted' : 'assigned',
    assignedTo: cleanVolunteer,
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
  const session = getAuthSession();
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured && supabase) {
    const { profile, latest, noteMeta } = await fetchLatestResidentRecordForVolunteer(residentId);
    const nextMeta = {
      ...noteMeta,
      volunteerStatus: 'contacted',
      contactedAt: nowIso,
      outageReport: noteMeta.outageReport
        ? { ...noteMeta.outageReport, stage: 'contacted', updatedAt: nowIso }
        : noteMeta.outageReport || null,
    };

    if (latest?.id) {
      const { data: updatedRows, error: updErr } = await supabase
        .from('check_ins')
        .update({ note: serializeCheckInNote(nextMeta) })
        .eq('id', latest.id)
        .select('id, resident_id, status, note, created_at, next_check_in');
      if (!updErr && Array.isArray(updatedRows) && updatedRows.length > 0) {
        return buildResidentFromProfileAndCheckIns(profile, updatedRows, getActiveAnchor());
      }
    }

    const { data: inserted, error: insErr } = await supabase
      .from('check_ins')
      .insert({
        resident_id: residentId,
        status: latest?.status || 'needs_help',
        note: serializeCheckInNote(nextMeta),
        next_check_in: latest?.next_check_in ?? null,
      })
      .select('id, resident_id, status, note, created_at, next_check_in')
      .single();
    if (insErr) {
      throw new Error(insErr.message || 'Could not mark case contacted.');
    }
    return buildResidentFromProfileAndCheckIns(profile, [inserted], getActiveAnchor());
  }

  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) {
    throw new Error('Resident record not found.');
  }

  const prev = residents[index];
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
  const session = getAuthSession();
  const now = new Date();
  const nowIso = now.toISOString();
  const nextCheckInIso = new Date(now.getTime() + CHECKIN_INTERVAL_HOURS * HOUR_MS).toISOString();
  const cleanResolver = String(resolvedByName || 'Guest').trim() || 'Guest';

  if (isSupabaseConfigured && supabase) {
    const { profile, noteMeta } = await fetchLatestResidentRecordForVolunteer(residentId);
    const nextMeta = {
      ...noteMeta,
      summary: `Resolved by ${cleanResolver}`,
      volunteerStatus: 'resolved',
      resolvedBy: cleanResolver,
      resolvedAt: nowIso,
      helpRequest: null,
      outageReport: noteMeta.outageReport
        ? { ...noteMeta.outageReport, stage: 'resolved', updatedAt: nowIso }
        : noteMeta.outageReport || null,
    };

    const { data: inserted, error: insErr } = await supabase
      .from('check_ins')
      .insert({
        resident_id: residentId,
        status: 'safe',
        note: serializeCheckInNote(nextMeta),
        next_check_in: nextCheckInIso,
      })
      .select('id, resident_id, status, note, created_at, next_check_in')
      .single();

    if (insErr) {
      throw new Error(insErr.message || 'Could not mark case resolved.');
    }
    return buildResidentFromProfileAndCheckIns(profile, [inserted], getActiveAnchor());
  }

  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) {
    throw new Error('Resident record not found.');
  }

  const prev = residents[index];

  const updated = {
    ...prev,
    status: 'safe',
    volunteerStatus: 'resolved',
    resolvedBy: cleanResolver,
    resolvedAt: nowIso,
    lastCheckInAt: nowIso,
    nextCheckInAt: nextCheckInIso,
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
  const session = getAuthSession();
  const debrief = {
    reachedInTime: Boolean(reachedInTime),
    note: String(note || '').trim().slice(0, 280),
    submittedAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured && supabase) {
    const current = await getCurrentResident();
    if (!current) throw new Error('Resident record not found.');
    const latest = current.checkIns?.[0] || null;
    const prevMeta = parseCheckInNote(latest?.note);
    const nextMeta = { ...prevMeta, lastDebrief: debrief };

    if (latest?.id) {
      await supabase
        .from('check_ins')
        .update({ note: serializeCheckInNote(nextMeta) })
        .eq('id', latest.id);
    }
    return getCurrentResident();
  }

  const { residents } = ensureInitialized();
  const index = residents.findIndex((r) => r.id === residentId);
  if (index === -1) throw new Error('Resident record not found.');

  const updated = {
    ...residents[index],
    lastDebrief: debrief,
  };
  residents[index] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);
  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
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

export async function getShelters(options = {}) {
  const activeLoc = getActiveAnchor();
  const cityFilter = String(options?.city || '').trim();
  const cityToken = cityFilter.split(',')[0].trim();

  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('shelters')
      .select('id, name, address, city, hours, capacity, status, phone')
      .order('name', { ascending: true });

    if (cityToken) {
      query = query.or(
        `city.ilike.%${cityToken}%,address.ilike.%${cityToken}%`
      );
    }

    const { data, error } = await query;

    if (error) {
      throw new Error(error.message || 'Could not load shelters from Supabase.');
    }

    return (Array.isArray(data) ? data : []).map((row) =>
      mapDbShelterToUi(row, activeLoc)
    );
  }

  const { shelters } = ensureInitialized();
  const normalized = shelters.map(normalizeShelter);
  if (!cityToken) return normalized;
  const lower = cityToken.toLowerCase();
  return normalized.filter(
    (s) =>
      String(s.city || '').toLowerCase().includes(lower) ||
      String(s.address || '').toLowerCase().includes(lower)
  );
}

export async function updateShelterStatus(shelterId, updates) {
  const activeLoc = getActiveAnchor();
  if (isSupabaseConfigured && supabase) {
    const currentList = await getShelters();
    const prev = currentList.find((s) => s.id === shelterId);
    if (!prev) {
      throw new Error('Shelter not found.');
    }

    const nextTotal =
      typeof updates.totalCots === 'number'
        ? Math.max(1, updates.totalCots)
        : prev.totalCots;
    const nextOpen =
      typeof updates.openCots === 'number'
        ? Math.max(0, Math.min(nextTotal, updates.openCots))
        : Math.min(nextTotal, prev.openCots);
    const nextPower = updates.powerStatus || prev.powerStatus;

    const dbStatus =
      nextPower === 'offline' ? 'offline' : nextOpen === 0 ? 'full' : 'open';

    const { data, error } = await supabase
      .from('shelters')
      .update({
        status: dbStatus,
        capacity: `${nextOpen} of ${nextTotal}`,
      })
      .eq('id', shelterId)
      .select('id, name, address, city, hours, capacity, status, phone')
      .single();

    if (error) {
      throw new Error(error.message || 'Could not update shelter in Supabase.');
    }

    const mapped = mapDbShelterToUi(data, activeLoc);
    return normalizeShelter({
      ...mapped,
      ...updates,
      totalCots: nextTotal,
      openCots: nextOpen,
      powerStatus: nextPower,
      updatedAt: new Date().toISOString(),
    });
  }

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

  const cityLabel = activeLoc.shortName || activeLoc.displayName || 'Local Area';
  const totalCots = Math.max(1, Number(input.totalCots) || 25);
  const openCots = Math.max(0, Math.min(totalCots, Number(input.openCots ?? totalCots)));
  const powerStatus = input.powerStatus || 'generator';
  const address = `${street || `${Math.floor(100 + Math.random() * 800)} Community Way`}, ${cityLabel}`;
  const hours = String(input.hours || 'Open 24 hours during Cold Alerts').trim();
  const phone = String(input.phone || '(555) 015-2020').trim();

  if (isSupabaseConfigured && supabase) {
    const dbStatus = powerStatus === 'offline' ? 'offline' : openCots === 0 ? 'full' : 'open';
    const { data, error } = await supabase
      .from('shelters')
      .insert({
        name,
        address,
        city: activeLoc.displayName || cityLabel,
        hours,
        capacity: `${openCots} of ${totalCots}`,
        status: dbStatus,
        phone,
      })
      .select('id, name, address, city, hours, capacity, status, phone')
      .single();

    if (error) {
      throw new Error(error.message || 'Could not add shelter to Supabase.');
    }
    return mapDbShelterToUi(data, activeLoc);
  }

  const { shelters } = ensureInitialized();
  const normalizedList = shelters.map(normalizeShelter);
  const coords = coordsForArea(activeLoc.lat, activeLoc.lng, area);
  const baseAmenities = Array.isArray(input.amenities) ? input.amenities : [];
  const amenities =
    powerStatus === 'generator' && !baseAmenities.includes('Backup generator')
      ? ['Backup generator', ...baseAmenities]
      : baseAmenities;

  const created = normalizeShelter({
    id: `shelter-user-${Date.now()}`,
    name,
    area,
    address,
    lat: Number((coords.lat + (Math.random() * 0.006 - 0.003)).toFixed(5)),
    lng: Number((coords.lng + (Math.random() * 0.006 - 0.003)).toFixed(5)),
    hours,
    openCots,
    totalCots,
    powerStatus,
    sidewalkStatus: input.sidewalkStatus || 'plowed',
    staffNote:
      String(input.staffNote || '').trim() ||
      'Warm seating, hot drinks, and device charging available.',
    phone,
    amenities,
    updatedAt: new Date().toISOString(),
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
  const shelters = await getShelters();
  const target = shelters.find((s) => s.id === shelterId);
  if (!target) throw new Error('Shelter not found.');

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

  const session = getAuthSession();
  if (isSupabaseConfigured && supabase) {
    const existing = await getCurrentResident();
    if (!existing) {
      throw new Error('Please sign in as a resident to request a ride.');
    }
    const updated = await submitCheckIn(existing.id, 'needs_help', {
      choices: ['Transport to a shelter'],
      otherText: `Ride requested to ${shelter.name} (${shelter.address}).`,
    });
    return { resident: updated, createdNew: false };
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
    return normalizeLang(window.localStorage.getItem(STORAGE_KEYS.LANGUAGE));
  } catch {
    return 'en';
  }
}

export async function setLanguagePreference(lang) {
  const normalized = normalizeLang(lang);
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

// ---------- Extended Feature Helpers ----------

export async function updateResidentExtendedFields(residentId, patch = {}) {
  const { residents } = ensureInitialized();
  const idx = residents.findIndex((r) => r.id === residentId);
  if (idx === -1) return null;
  const updated = {
    ...residents[idx],
    ...patch,
    buddies: Array.isArray(patch.buddies)
      ? patch.buddies.slice(0, 2)
      : residents[idx].buddies || [],
  };
  residents[idx] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);
  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
  };
}

export async function updateFireStatus(residentId, fireStatus) {
  const allowed = ['none', 'evacuated', 'still_here', 'need_ride'];
  const nextFire = allowed.includes(fireStatus) ? fireStatus : 'none';
  const nowIso = new Date().toISOString();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineAction({ kind: 'fire_status', residentId, fireStatus: nextFire });
  }

  const { residents } = ensureInitialized();
  const idx = residents.findIndex((r) => r.id === residentId);
  if (idx === -1) return null;
  const prev = residents[idx];
  const isRide = nextFire === 'need_ride';
  const updated = {
    ...prev,
    fireStatus: nextFire,
    status: isRide ? 'needs_help' : nextFire === 'evacuated' ? 'safe' : prev.status,
    lastCheckInAt: nowIso,
    nextCheckInAt: nextFire === 'evacuated' ? new Date(Date.now() + CHECKIN_INTERVAL_HOURS * HOUR_MS).toISOString() : prev.nextCheckInAt,
    helpRequest: isRide
      ? {
          choices: ['Stuck', 'Transport to a shelter'],
          otherText: 'Fire mode: resident needs evacuation ride.',
          address: prev.helpRequest?.address || '',
          lat: prev.helpRequest?.lat ?? prev.lat,
          lng: prev.helpRequest?.lng ?? prev.lng,
          locationPrecision: prev.helpRequest?.locationPrecision || 'approximate',
          requestedAt: nowIso,
        }
      : nextFire === 'evacuated'
        ? null
        : prev.helpRequest,
  };
  residents[idx] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);
  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
  };
}

export async function recordSelfCheckMovement(residentId, autoCheckIn = true) {
  const nowIso = new Date().toISOString();
  const { residents } = ensureInitialized();
  const idx = residents.findIndex((r) => r.id === residentId);
  if (idx === -1) return null;
  const prev = residents[idx];
  const shouldMarkSafe = autoCheckIn && prev.status !== 'needs_help';
  const updated = {
    ...prev,
    lastMovedAt: nowIso,
    autoCheckedInAt: shouldMarkSafe ? nowIso : prev.autoCheckedInAt || null,
    status: shouldMarkSafe ? 'safe' : prev.status,
    lastCheckInAt: shouldMarkSafe ? nowIso : prev.lastCheckInAt,
    nextCheckInAt: shouldMarkSafe
      ? new Date(Date.now() + CHECKIN_INTERVAL_HOURS * HOUR_MS).toISOString()
      : prev.nextCheckInAt,
  };
  residents[idx] = updated;
  writeStorage(STORAGE_KEYS.RESIDENTS, residents);
  return {
    ...updated,
    priority: calculatePriority(updated),
    statusDisplay: getStatusDisplay(updated),
  };
}

export function queueOfflineCheckIn(residentId, type, helpDetails = null) {
  return enqueueOfflineAction({ kind: 'checkin', residentId, type, helpDetails });
}

export async function flushOfflineCheckInQueue() {
  const queue = getOfflineQueue();
  if (!Array.isArray(queue) || queue.length === 0) return { synced: 0 };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { synced: 0 };

  let synced = 0;
  for (const item of queue) {
    try {
      if (item.kind === 'checkin' && item.residentId) {
        await submitCheckIn(item.residentId, item.type, item.helpDetails || null);
        synced += 1;
      } else if (item.kind === 'fire_status' && item.residentId) {
        await updateFireStatus(item.residentId, item.fireStatus);
        synced += 1;
      }
    } catch {
      // Leave item best-effort; continue
    }
  }
  clearOfflineQueue();
  return { synced };
}

export async function recordVolunteerCaseMetric(volunteerKey, type, resident = null) {
  let responseMins = null;
  if (type === 'resolve' && resident) {
    const startMs = Date.parse(resident.helpRequest?.requestedAt || resident.lastCheckInAt || '');
    if (!Number.isNaN(startMs)) {
      responseMins = Math.max(1, Math.min(24 * 60, Math.round((Date.now() - startMs) / 60000)));
    }
  }
  return recordVolunteerAction(volunteerKey || 'default', type, responseMins);
}

export async function seedSampleNeighborhood(location = null) {
  const anchor = location || getActiveAnchor() || {
    lat: 41.8781,
    lng: -87.6298,
    displayName: 'Chicago, Illinois',
    shortName: 'Chicago',
    timezone: 'America/Chicago',
  };
  const now = Date.now();
  const isoAgo = (mins) => new Date(now - mins * 60 * 1000).toISOString();
  const isoAhead = (hrs) => new Date(now + hrs * HOUR_MS).toISOString();
  const baseLat = Number(anchor.lat) || 41.8781;
  const baseLng = Number(anchor.lng) || -87.6298;

  const sampleDefs = [
    {
      id: 'sample-1', name: 'Martha Kowalski', area: 'Maple District', phone: '(312) 555-0141',
      dLat: 0.008, dLng: -0.006, address: '412 Maple St, Apt 2B',
      livesAlone: true, hasHeating: false, usesMedicalEquipment: true, medicalDetails: 'Oxygen machine',
      hasPets: true, petDetails: '1 cat (Mittens)', status: 'needs_help',
      choices: ['No heat', 'Power out'], otherText: 'Power went out 2 hrs ago, backup battery at 40%. Need extra blankets.',
      minsAgo: 38,
    },
    {
      id: 'sample-2', name: 'Harold Jenkins', area: 'Maple District', phone: '(312) 555-0142',
      dLat: 0.011, dLng: -0.003, address: '428 Maple St',
      livesAlone: true, hasHeating: true, usesMedicalEquipment: false, hasPets: false,
      status: 'needs_help', choices: ['Medication', 'Food'], otherText: 'Snowed in, need insulin pickup and food.',
      minsAgo: 25,
    },
    {
      id: 'sample-3', name: 'Elena Morales', area: 'Downtown', phone: '(312) 555-0143',
      dLat: 0.004, dLng: 0.005, address: '185 State St, Unit 401',
      livesAlone: false, hasHeating: false, usesMedicalEquipment: false, hasPets: true, petDetails: '2 dogs',
      status: 'needs_help', choices: ['No heat', 'Stuck'], otherText: 'Furnace shut off; driveway iced over. Need blankets & ride.',
      minsAgo: 52, fireStatus: 'need_ride',
    },
    {
      id: 'sample-4', name: 'Arthur Chen', area: 'Oakwood', phone: '(312) 555-0144',
      dLat: -0.009, dLng: -0.011, address: '702 Oakwood Ave',
      livesAlone: true, hasHeating: true, usesMedicalEquipment: true, medicalDetails: 'CPAP machine',
      hasPets: false, status: 'missed', choices: [], minsAgo: 960,
    },
    {
      id: 'sample-5', name: 'Dorothy Patel', area: 'Riverfront', phone: '(312) 555-0145',
      dLat: 0.015, dLng: 0.009, address: '910 River Walk',
      livesAlone: true, hasHeating: true, usesMedicalEquipment: false, hasPets: true, petDetails: '1 small dog',
      status: 'needs_help', choices: ['Food'], otherText: 'Low on groceries and water; would appreciate extra blankets.',
      minsAgo: 44,
    },
    {
      id: 'sample-6', name: 'Samuel Brooks', area: 'Maple District', phone: '(312) 555-0146',
      dLat: 0.006, dLng: -0.012, address: '390 Maple St',
      livesAlone: false, hasHeating: true, usesMedicalEquipment: false, hasPets: false,
      status: 'safe', fireStatus: 'evacuated', minsAgo: 18,
    },
    {
      id: 'sample-7', name: 'Rosa Delgado', area: 'Downtown', phone: '(312) 555-0147',
      dLat: -0.004, dLng: 0.008, address: '220 Wabash Ave',
      livesAlone: true, hasHeating: true, usesMedicalEquipment: false, hasPets: false,
      status: 'safe', volunteerStatus: 'resolved', resolvedBy: 'Community Volunteer', resolvedMinsAgo: 12, minsAgo: 55,
      lastDebrief: { reachedInTime: true, note: 'Checked in quickly with blankets!', submittedAt: isoAgo(5) },
    },
    {
      id: 'sample-8', name: 'George Novak', area: 'Oakwood', phone: '(312) 555-0148',
      dLat: -0.013, dLng: -0.004, address: '744 Oakwood Ave',
      livesAlone: true, hasHeating: true, usesMedicalEquipment: false, hasPets: false,
      status: 'due', fireStatus: 'still_here', minsAgo: 720,
    },
    {
      id: 'sample-9', name: 'Priya Nair', area: 'Northside', phone: '(312) 555-0149',
      dLat: 0.022, dLng: 0.003, address: '1205 N Clark St',
      livesAlone: false, hasHeating: true, usesMedicalEquipment: false, hasPets: true, petDetails: '1 bird',
      status: 'safe', minsAgo: 35,
    },
    {
      id: 'sample-10', name: 'Walter Hughes', area: 'Riverfront', phone: '(312) 555-0150',
      dLat: 0.012, dLng: 0.015, address: '812 River Rd',
      livesAlone: true, hasHeating: false, usesMedicalEquipment: false, hasPets: false,
      status: 'safe', volunteerStatus: 'resolved', resolvedBy: 'Community Volunteer', resolvedMinsAgo: 20, minsAgo: 62,
      lastDebrief: { reachedInTime: true, note: 'Space heater delivered fast.', submittedAt: isoAgo(15) },
    },
  ];

  const { residents: existing } = ensureInitialized();
  const nonSample = existing.filter((r) => !String(r.id || '').startsWith('sample-'));

  const seeded = sampleDefs.map((s) => ({
    id: s.id,
    name: s.name,
    area: s.area,
    phone: s.phone,
    city: anchor.displayName || anchor.shortName || 'Chicago, Illinois',
    timezone: resolveUSCityTimezone(anchor),
    lat: Number((baseLat + s.dLat).toFixed(5)),
    lng: Number((baseLng + s.dLng).toFixed(5)),
    livesAlone: s.livesAlone,
    hasHeating: s.hasHeating,
    usesMedicalEquipment: s.usesMedicalEquipment,
    medicalDetails: s.medicalDetails || '',
    hasPets: s.hasPets,
    petDetails: s.petDetails || '',
    buddies: [
      { name: 'Neighbor Alex', phone: '(312) 555-0191' },
      { name: 'Neighbor Sam', phone: '(312) 555-0192' },
    ],
    fireStatus: s.fireStatus || 'none',
    selfCheckEnabled: false,
    status: s.status,
    volunteerStatus: s.volunteerStatus || 'none',
    resolvedBy: s.resolvedBy || '',
    resolvedAt: s.resolvedMinsAgo ? isoAgo(s.resolvedMinsAgo) : null,
    lastDebrief: s.lastDebrief || null,
    lastCheckInAt: isoAgo(s.minsAgo),
    nextCheckInAt: s.status === 'safe' ? isoAhead(20) : s.status === 'due' ? isoAhead(2) : null,
    helpRequest:
      s.status === 'needs_help'
        ? {
            choices: s.choices,
            otherText: s.otherText || '',
            address: s.address,
            lat: Number((baseLat + s.dLat).toFixed(5)),
            lng: Number((baseLng + s.dLng).toFixed(5)),
            locationPrecision: 'exact',
            requestedAt: isoAgo(s.minsAgo),
          }
        : null,
    notes: s.otherText || 'Sample neighborhood household',
  }));

  const combined = [...nonSample, ...seeded];
  writeStorage(STORAGE_KEYS.RESIDENTS, combined);
  return combined.length;
}
