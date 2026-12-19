const KEYS = {
  QUIZ: 'warmcheck_readiness_quiz_v1',
  CHECKLIST: 'warmcheck_readiness_checklist_v1',
  RESOURCES: 'warmcheck_resource_requests_v1',
  OFFLINE_QUEUE: 'warmcheck_offline_queue_v1',
  EMERGENCY_MODE: 'warmcheck_emergency_mode_v1',
  SMS_VOICE_LOG: 'warmcheck_sms_voice_log_v1',
  VOLUNTEER_STATS: 'warmcheck_volunteer_stats_v1',
  BUDDY_PINGS: 'warmcheck_buddy_pings_v1',
  ESCALATION_SIM_HOUR: 'warmcheck_escalation_sim_hour_v1',
  SENIOR_MODE: 'warmcheck_senior_mode_v1',
  WEATHER_ALERT_CACHE: 'warmcheck_weather_alert_cache_v1',
};

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

// ---------- Readiness Quiz & Personal Checklist ----------

export const QUIZ_QUESTIONS = [
  {
    id: 'heating',
    question: 'What is your primary home heating source?',
    options: [
      { value: 'electric', label: 'Electric heat / heat pump' },
      { value: 'gas', label: 'Natural gas / furnace' },
      { value: 'wood', label: 'Wood stove / fireplace / space heater' },
      { value: 'none', label: 'Unreliable or no working heat' },
    ],
  },
  {
    id: 'medical',
    question: 'Does anyone in your home depend on powered medical devices or daily meds?',
    options: [
      { value: 'oxygen', label: 'Yes — oxygen concentrator / CPAP / dialysis' },
      { value: 'meds', label: 'Yes — refrigerated or critical daily medication' },
      { value: 'none', label: 'No powered medical devices' },
    ],
  },
  {
    id: 'pets',
    question: 'Do you have pets or service animals in your home?',
    options: [
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
    ],
  },
  {
    id: 'living',
    question: 'Do you live alone or have limited mobility?',
    options: [
      { value: 'alone_limited', label: 'Live alone & may need help moving/evacuating' },
      { value: 'alone', label: 'Live alone' },
      { value: 'with_others', label: 'Live with family / roommates' },
    ],
  },
  {
    id: 'transport',
    question: 'If asked to evacuate or go to a warming centre, do you have a ride?',
    options: [
      { value: 'car', label: 'Yes — reliable vehicle' },
      { value: 'transit', label: 'Public transit only' },
      { value: 'no_ride', label: 'No — I would need a volunteer ride' },
    ],
  },
  {
    id: 'hazard',
    question: 'Which local hazards are most likely in your area?',
    options: [
      { value: 'winter', label: 'Severe snow / freezing cold snaps' },
      { value: 'fire', label: 'Wildfires / smoke & evacuations' },
      { value: 'both', label: 'Both winter storms and wildfires' },
    ],
  },
];

export function generateChecklistFromQuiz(answers = {}) {
  const items = [
    { id: 'water', category: 'Essentials', label: 'Store 3 gallons of drinking water per person (3-day supply)', priority: 'high' },
    { id: 'food', category: 'Essentials', label: 'Stock 3 days of non-perishable food + manual can opener', priority: 'high' },
    { id: 'flashlight', category: 'Power & Light', label: 'Keep flashlight, lanterns, and extra batteries accessible', priority: 'high' },
    { id: 'phone_bank', category: 'Power & Light', label: 'Fully charge phones and portable battery bank before alerts', priority: 'high' },
    { id: 'buddies', category: 'Community', label: 'Save 2 neighbor buddies in your WarmCheck profile', priority: 'high' },
    { id: 'sms_code', category: 'Community', label: 'Practice SMS check-in replies ("OK" / "HELP") in case data drops', priority: 'medium' },
  ];

  if (answers.heating === 'electric' || answers.heating === 'none') {
    items.push(
      { id: 'blankets', category: 'Warmth', label: 'Keep thermal blankets, sleeping bags, and warm layers in one room', priority: 'high' },
      { id: 'drafts', category: 'Warmth', label: 'Seal window drafts with towels/weatherstripping and pick one interior room', priority: 'medium' }
    );
  }
  if (answers.heating === 'gas' || answers.heating === 'wood') {
    items.push(
      { id: 'co_alarm', category: 'Safety', label: 'Test battery-backed carbon monoxide (CO) and smoke detectors', priority: 'high' },
      { id: 'heater_clearance', category: 'Safety', label: 'Keep space heaters 3 ft from curtains/bedding; never use a stove for heat', priority: 'high' }
    );
  }
  if (answers.medical === 'oxygen') {
    items.push(
      { id: 'oxygen_backup', category: 'Medical', label: 'Keep backup oxygen tanks or battery pack charged; flag "Oxygen machine" in WarmCheck', priority: 'critical' },
      { id: 'utility_priority', category: 'Medical', label: 'Register medical baseline priority with your electric utility company', priority: 'high' }
    );
  }
  if (answers.medical === 'meds') {
    items.push(
      { id: 'meds_7day', category: 'Medical', label: 'Set aside a 7-day supply of critical medications + printed dosage list', priority: 'critical' },
      { id: 'cooler_pack', category: 'Medical', label: 'Keep insulated cooler + ice packs ready for refrigerated medication', priority: 'high' }
    );
  }
  if (answers.pets === 'yes') {
    items.push(
      { id: 'pet_go_bag', category: 'Pets', label: 'Pack 3 days of pet food, water bowl, leash, carrier, and vaccination card', priority: 'high' },
      { id: 'pet_flag', category: 'Pets', label: 'Enable the Pets flag in your WarmCheck profile for pet-friendly shelter routing', priority: 'medium' }
    );
  }
  if (answers.living === 'alone_limited' || answers.living === 'alone') {
    items.push(
      { id: 'senior_mode', category: 'Accessibility', label: 'Bookmark WarmCheck Senior Mode & test Voice check-in ("Press 1 if OK")', priority: 'high' }
    );
  }
  if (answers.transport === 'no_ride' || answers.transport === 'transit') {
    items.push(
      { id: 'shelter_plan', category: 'Evacuation', label: 'Pin the nearest accessible warming centre & confirm volunteer ride contact', priority: 'high' }
    );
  }
  if (answers.hazard === 'winter' || answers.hazard === 'both') {
    items.push(
      { id: 'pipes', category: 'Home', label: 'Know where your main water shutoff is; drip faucets below 20°F', priority: 'medium' },
      { id: 'ice_melt', category: 'Home', label: 'Store rock salt/sand and keep clear path for volunteers if needed', priority: 'medium' }
    );
  }
  if (answers.hazard === 'fire' || answers.hazard === 'both') {
    items.push(
      { id: 'go_bag', category: 'Fire Ready', label: 'Prepare a 10-minute grab-and-go bag (IDs, cash, N95 masks, meds)', priority: 'critical' },
      { id: 'fire_mode_plan', category: 'Fire Ready', label: 'Identify 2 evacuation exits and practice Fire Mode (Evacuated / Still here / Need ride)', priority: 'high' }
    );
  }

  return items;
}

export function getSavedQuiz() {
  return readJson(KEYS.QUIZ, null);
}

export function saveQuiz(answers) {
  const payload = { answers, completedAt: new Date().toISOString() };
  writeJson(KEYS.QUIZ, payload);
  return payload;
}

export function getChecklistState() {
  return readJson(KEYS.CHECKLIST, {});
}

export function setChecklistItem(itemId, checked) {
  const current = getChecklistState();
  const next = { ...current, [itemId]: Boolean(checked) };
  writeJson(KEYS.CHECKLIST, next);
  return next;
}

export function resetChecklistState() {
  writeJson(KEYS.CHECKLIST, {});
  return {};
}

// ---------- Emergency Mode (Winter / Fire) ----------

export function getEmergencyMode() {
  return readJson(KEYS.EMERGENCY_MODE, 'winter') === 'fire' ? 'fire' : 'winter';
}

export function setEmergencyMode(mode) {
  const normalized = mode === 'fire' ? 'fire' : 'winter';
  writeJson(KEYS.EMERGENCY_MODE, normalized);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('warmcheck-mode-changed', { detail: normalized }));
  }
  return normalized;
}

// ---------- Senior Mode ----------

export function getSeniorMode() {
  return readJson(KEYS.SENIOR_MODE, false) === true;
}

export function setSeniorMode(enabled) {
  const val = Boolean(enabled);
  writeJson(KEYS.SENIOR_MODE, val);
  return val;
}

// ---------- Weather Alert Cache for Auto-Triggers ----------

export function saveCachedWeatherAlert(payload) {
  writeJson(KEYS.WEATHER_ALERT_CACHE, {
    ...payload,
    savedAt: new Date().toISOString(),
  });
}

export function getCachedWeatherAlert() {
  return readJson(KEYS.WEATHER_ALERT_CACHE, null);
}

// ---------- Auto-Escalation Timeline (8 PM -> 10 PM -> 8 AM) ----------

export function getSimulatedEscalationHour() {
  const val = readJson(KEYS.ESCALATION_SIM_HOUR, null);
  return typeof val === 'number' ? val : null;
}

export function setSimulatedEscalationHour(hourOrNull) {
  writeJson(KEYS.ESCALATION_SIM_HOUR, typeof hourOrNull === 'number' ? hourOrNull : null);
}

export function evaluateEscalationStage(resident, nowDate = new Date()) {
  if (!resident) {
    return { stage: 'unknown', label: 'No profile', badgeColor: 'gray', hour: nowDate.getHours(), shouldPingBuddies: false, shouldAlertVolunteers: false };
  }
  if (resident.status === 'needs_help') {
    return {
      stage: 'escalated',
      label: '🔴 Immediate volunteer escalation',
      detail: 'Help requested — buddies & verified volunteers notified.',
      badgeColor: 'red',
      hour: nowDate.getHours(),
      shouldPingBuddies: true,
      shouldAlertVolunteers: true,
    };
  }
  const simHour = getSimulatedEscalationHour();
  const hour = simHour !== null ? simHour : nowDate.getHours();
  const lastCheckMs = resident.lastCheckInAt ? Date.parse(resident.lastCheckInAt) : 0;
  const checkedInToday =
    lastCheckMs > 0 &&
    Date.now() - lastCheckMs < 14 * 60 * 60 * 1000 &&
    resident.status === 'safe';

  if (checkedInToday && simHour === null) {
    return {
      stage: 'safe',
      label: '🟢 Checked in OK',
      detail: 'Next 8:00 PM reminder scheduled automatically.',
      badgeColor: 'green',
      hour,
      shouldPingBuddies: false,
      shouldAlertVolunteers: false,
    };
  }

  // Simulated / live clock window
  if (hour >= 6 && hour < 12 && (!checkedInToday || simHour !== null)) {
    return {
      stage: 'morning_red',
      label: '🔴 Morning escalation (8:00 AM)',
      detail: 'Still no check-in by morning — escalated to verified volunteers.',
      badgeColor: 'red',
      hour,
      shouldPingBuddies: true,
      shouldAlertVolunteers: true,
    };
  }
  if (hour >= 22 || hour < 6) {
    return {
      stage: 'warning_10pm',
      label: '🟡 10:00 PM buddy warning',
      detail: 'No reply to 8:00 PM reminder — 2 neighbor buddies pinged first.',
      badgeColor: 'yellow',
      hour,
      shouldPingBuddies: true,
      shouldAlertVolunteers: false,
    };
  }
  if (hour >= 20 && hour < 22) {
    return {
      stage: 'reminder_8pm',
      label: '🔔 8:00 PM check-in reminder',
      detail: 'Tap "I\'m OK" before 10:00 PM so your buddies aren\'t worried.',
      badgeColor: 'amber',
      hour,
      shouldPingBuddies: false,
      shouldAlertVolunteers: false,
    };
  }

  return {
    stage: 'scheduled',
    label: '🟢 Watching (next reminder 8:00 PM)',
    detail: '8 PM reminder → 10 PM 🟡 buddies → morning 🔴 volunteers.',
    badgeColor: 'green',
    hour,
    shouldPingBuddies: false,
    shouldAlertVolunteers: false,
  };
}

// ---------- Buddy Pings ----------

export function getBuddyPings() {
  return readJson(KEYS.BUDDY_PINGS, []);
}

export function logBuddyPing({ residentId, residentName, buddies = [], reason = '' }) {
  const existing = getBuddyPings();
  const entry = {
    id: `ping-${Date.now()}`,
    residentId,
    residentName,
    buddies: buddies.slice(0, 2).map((b) => ({ name: b.name, phone: b.phone })),
    reason,
    sentAt: new Date().toISOString(),
  };
  const next = [entry, ...existing].slice(0, 40);
  writeJson(KEYS.BUDDY_PINGS, next);
  return entry;
}

// ---------- Resource Requests ("5 homes need blankets") ----------

const DEFAULT_RESOURCES = [
  { id: 'blankets', label: 'Blankets', emoji: '🛏️', pledged: 3, fulfilled: 0, extraNeeded: 0 },
  { id: 'food', label: 'Food kits', emoji: '🍞', pledged: 4, fulfilled: 0, extraNeeded: 0 },
  { id: 'medication', label: 'Medication pickups', emoji: '💊', pledged: 2, fulfilled: 0, extraNeeded: 0 },
  { id: 'water', label: 'Drinking water', emoji: '💧', pledged: 5, fulfilled: 0, extraNeeded: 0 },
  { id: 'heaters', label: 'Portable heaters / batteries', emoji: '🔋', pledged: 1, fulfilled: 0, extraNeeded: 0 },
  { id: 'rides', label: 'Evacuation / shelter rides', emoji: '🚗', pledged: 2, fulfilled: 0, extraNeeded: 0 },
];

export function getResourceState() {
  const saved = readJson(KEYS.RESOURCES, null);
  if (!Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_RESOURCES;
  }
  return saved;
}

export function updateResourceItem(id, patch) {
  const list = getResourceState();
  const next = list.map((item) => (item.id === id ? { ...item, ...patch } : item));
  writeJson(KEYS.RESOURCES, next);
  return next;
}

export function aggregateResourceRequests(residents = []) {
  const base = getResourceState();
  const counts = {
    blankets: 0,
    food: 0,
    medication: 0,
    water: 0,
    heaters: 0,
    rides: 0,
  };

  for (const r of residents) {
    if (r.volunteerStatus === 'resolved') continue;
    const choices = Array.isArray(r.helpRequest?.choices) ? r.helpRequest.choices : [];
    const note = String(r.helpRequest?.otherText || r.notes || '').toLowerCase();

    if (choices.includes('No heat') || !r.hasHeating) counts.blankets += 1;
    if (choices.includes('Power out') || choices.includes('Power outage')) counts.heaters += 1;
    if (choices.includes('Food') || choices.includes('Food or water')) {
      counts.food += 1;
      counts.water += 1;
    }
    if (choices.includes('Medication')) counts.medication += 1;
    if (
      choices.includes('Stuck') ||
      choices.includes('Transport to a shelter') ||
      r.fireStatus === 'need_ride'
    ) {
      counts.rides += 1;
    }
    if (note.includes('blanket')) counts.blankets += 1;
    if (note.includes('water')) counts.water += 1;
    if (note.includes('heater') || note.includes('battery') || note.includes('batteries')) {
      counts.heaters += 1;
    }
  }

  return base.map((item) => ({
    ...item,
    homesNeed: Math.max(0, (counts[item.id] || 0) + (Number(item.extraNeeded) || 0) - (Number(item.fulfilled) || 0)),
    rawNeed: (counts[item.id] || 0) + (Number(item.extraNeeded) || 0),
  }));
}

// ---------- Offline Sync Queue ----------

export function getOfflineQueue() {
  return readJson(KEYS.OFFLINE_QUEUE, []);
}

export function enqueueOfflineAction(action) {
  const queue = getOfflineQueue();
  const item = {
    ...action,
    queueId: `oq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    queuedAt: new Date().toISOString(),
  };
  const next = [...queue, item];
  writeJson(KEYS.OFFLINE_QUEUE, next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('warmcheck-queue-changed', { detail: next.length }));
  }
  return item;
}

export function clearOfflineQueue() {
  writeJson(KEYS.OFFLINE_QUEUE, []);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('warmcheck-queue-changed', { detail: 0 }));
  }
}

// ---------- SMS / Voice Inbound Log ----------

export function getSmsVoiceLog() {
  return readJson(KEYS.SMS_VOICE_LOG, []);
}

export function appendSmsVoiceLog(entry) {
  const list = getSmsVoiceLog();
  const item = {
    id: `sv-${Date.now()}`,
    ...entry,
    timestamp: new Date().toISOString(),
  };
  const next = [item, ...list].slice(0, 50);
  writeJson(KEYS.SMS_VOICE_LOG, next);
  return item;
}

// ---------- Volunteer Badges & Streaks ----------

export function getVolunteerStats(volunteerKey = 'default') {
  const all = readJson(KEYS.VOLUNTEER_STATS, {});
  return (
    all[volunteerKey] || {
      resolvedCount: 0,
      contactedCount: 0,
      claimedCount: 0,
      nightResponses: 0,
      streakDays: 0,
      lastActiveDate: '',
      totalResponseMinutes: 0,
      responseSamples: 0,
    }
  );
}

export function recordVolunteerAction(volunteerKey = 'default', type, responseMinutes = null) {
  const all = readJson(KEYS.VOLUNTEER_STATS, {});
  const cur = getVolunteerStats(volunteerKey);
  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterdayStr = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  let nextStreak = cur.streakDays || 0;
  if (cur.lastActiveDate !== todayStr) {
    nextStreak = cur.lastActiveDate === yesterdayStr ? nextStreak + 1 : Math.max(1, nextStreak || 1);
  }

  const updated = {
    ...cur,
    streakDays: nextStreak,
    lastActiveDate: todayStr,
    claimedCount: cur.claimedCount + (type === 'claim' ? 1 : 0),
    contactedCount: cur.contactedCount + (type === 'contact' ? 1 : 0),
    resolvedCount: cur.resolvedCount + (type === 'resolve' ? 1 : 0),
    nightResponses:
      cur.nightResponses +
      (new Date().getHours() >= 20 || new Date().getHours() < 6 ? 1 : 0),
    totalResponseMinutes:
      typeof responseMinutes === 'number' && responseMinutes > 0
        ? (cur.totalResponseMinutes || 0) + responseMinutes
        : cur.totalResponseMinutes || 0,
    responseSamples:
      typeof responseMinutes === 'number' && responseMinutes > 0
        ? (cur.responseSamples || 0) + 1
        : cur.responseSamples || 0,
  };

  writeJson(KEYS.VOLUNTEER_STATS, { ...all, [volunteerKey]: updated });
  return updated;
}

export function computeVolunteerBadges(stats, residents = []) {
  const resolvedByTotal = Math.max(
    stats.resolvedCount || 0,
    residents.filter((r) => r.volunteerStatus === 'resolved').length
  );
  const streak = Math.max(stats.streakDays || 0, resolvedByTotal > 0 ? 1 : 0);
  const avgMins =
    stats.responseSamples > 0
      ? Math.round(stats.totalResponseMinutes / stats.responseSamples)
      : null;

  return [
    {
      id: 'first_check',
      title: 'First Responder',
      desc: 'Claim or follow up on your first resident',
      icon: '🤝',
      earned: stats.claimedCount + stats.contactedCount + resolvedByTotal >= 1,
    },
    {
      id: 'storm_hero',
      title: '5-Home Hero',
      desc: 'Resolve 5 community check-ins',
      icon: '🏅',
      earned: resolvedByTotal >= 5,
    },
    {
      id: 'streak_3',
      title: '3-Day Streak',
      desc: 'Stay active 3 consecutive days',
      icon: '🔥',
      earned: streak >= 3,
    },
    {
      id: 'rapid_reply',
      title: 'Rapid Reply',
      desc: 'Average response under 40 minutes',
      icon: '⚡',
      earned: avgMins !== null && avgMins <= 40,
    },
    {
      id: 'night_owl',
      title: 'Night Owl Watch',
      desc: 'Respond between 8 PM and 6 AM',
      icon: '🦉',
      earned: (stats.nightResponses || 0) >= 1,
    },
    {
      id: 'verified_trust',
      title: 'Verified Neighbor',
      desc: 'Approved by City Admin for full address access',
      icon: '🛡️',
      earned: Boolean(stats.verified),
    },
  ];
}

// ---------- Post-Storm Report ----------

export function buildPostStormReport(residents = []) {
  const totalHomes = residents.length;
  const checkedIn = residents.filter(
    (r) => r.status === 'safe' || r.status === 'needs_help' || Boolean(r.lastCheckInAt)
  ).length;
  const safeCount = residents.filter((r) => r.status === 'safe').length;
  const helpCount = residents.filter((r) => r.status === 'needs_help').length;
  const escalatedCount = residents.filter(
    (r) =>
      r.status === 'needs_help' ||
      r.status === 'missed' ||
      r.statusDisplay?.key === 'overdue'
  ).length;
  const resolvedCount = residents.filter((r) => r.volunteerStatus === 'resolved').length;
  const petHomes = residents.filter((r) => r.hasPets).length;
  const medicalHomes = residents.filter((r) => r.usesMedicalEquipment).length;

  // Calculate average response time from timestamps
  const durations = [];
  for (const r of residents) {
    const startMs = Date.parse(r.helpRequest?.requestedAt || r.lastCheckInAt || '');
    const endMs = Date.parse(r.resolvedAt || r.contactedAt || r.assignedAt || '');
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
      const mins = Math.round((endMs - startMs) / 60000);
      if (mins <= 24 * 60) durations.push(Math.max(1, mins));
    }
  }
  const avgResponseMinutes =
    durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : null;

  const needsBreakdown = {};
  for (const r of residents) {
    const choices = Array.isArray(r.helpRequest?.choices) ? r.helpRequest.choices : [];
    for (const c of choices) {
      needsBreakdown[c] = (needsBreakdown[c] || 0) + 1;
    }
  }

  const debriefs = residents.filter((r) => r.lastDebrief);
  const reachedInTimePct =
    debriefs.length > 0
      ? Math.round(
          (debriefs.filter((r) => r.lastDebrief.reachedInTime).length / debriefs.length) * 100
        )
      : null;

  const fireCounts = {
    evacuated: residents.filter((r) => r.fireStatus === 'evacuated').length,
    still_here: residents.filter((r) => r.fireStatus === 'still_here').length,
    need_ride: residents.filter((r) => r.fireStatus === 'need_ride').length,
  };

  return {
    generatedAt: new Date().toISOString(),
    totalHomes,
    checkedIn,
    safeCount,
    helpCount,
    escalatedCount,
    resolvedCount,
    petHomes,
    medicalHomes,
    avgResponseMinutes,
    needsBreakdown,
    reachedInTimePct,
    debriefCount: debriefs.length,
    fireCounts,
  };
}
