const US_CITY_TIMEZONES = {
  'new york': 'America/New_York',
  manhattan: 'America/New_York',
  brooklyn: 'America/New_York',
  boston: 'America/New_York',
  buffalo: 'America/New_York',
  miami: 'America/New_York',
  orlando: 'America/New_York',
  atlanta: 'America/New_York',
  washington: 'America/New_York',
  'washington, dc': 'America/New_York',
  philadelphia: 'America/New_York',
  charlotte: 'America/New_York',
  'winston-salem': 'America/New_York',
  detroit: 'America/Detroit',
  indianapolis: 'America/Indiana/Indianapolis',
  chicago: 'America/Chicago',
  minneapolis: 'America/Chicago',
  milwaukee: 'America/Chicago',
  dallas: 'America/Chicago',
  houston: 'America/Chicago',
  austin: 'America/Chicago',
  'san antonio': 'America/Chicago',
  'new orleans': 'America/Chicago',
  'st. louis': 'America/Chicago',
  'kansas city': 'America/Chicago',
  denver: 'America/Denver',
  boulder: 'America/Denver',
  'salt lake city': 'America/Denver',
  albuquerque: 'America/Denver',
  boise: 'America/Boise',
  phoenix: 'America/Phoenix',
  tucson: 'America/Phoenix',
  'los angeles': 'America/Los_Angeles',
  'san francisco': 'America/Los_Angeles',
  'san diego': 'America/Los_Angeles',
  seattle: 'America/Los_Angeles',
  portland: 'America/Los_Angeles',
  'las vegas': 'America/Los_Angeles',
  sacramento: 'America/Los_Angeles',
  anchorage: 'America/Anchorage',
  fairbanks: 'America/Anchorage',
  honolulu: 'Pacific/Honolulu',
};

const US_STATE_TIMEZONES = {
  alabama: 'America/Chicago',
  alaska: 'America/Anchorage',
  arizona: 'America/Phoenix',
  arkansas: 'America/Chicago',
  california: 'America/Los_Angeles',
  colorado: 'America/Denver',
  connecticut: 'America/New_York',
  delaware: 'America/New_York',
  dc: 'America/New_York',
  'district of columbia': 'America/New_York',
  florida: 'America/New_York',
  georgia: 'America/New_York',
  hawaii: 'Pacific/Honolulu',
  idaho: 'America/Boise',
  illinois: 'America/Chicago',
  indiana: 'America/Indiana/Indianapolis',
  iowa: 'America/Chicago',
  kansas: 'America/Chicago',
  kentucky: 'America/New_York',
  louisiana: 'America/Chicago',
  maine: 'America/New_York',
  maryland: 'America/New_York',
  massachusetts: 'America/New_York',
  michigan: 'America/Detroit',
  minnesota: 'America/Chicago',
  mississippi: 'America/Chicago',
  missouri: 'America/Chicago',
  montana: 'America/Denver',
  nebraska: 'America/Chicago',
  nevada: 'America/Los_Angeles',
  'new hampshire': 'America/New_York',
  'new jersey': 'America/New_York',
  'new mexico': 'America/Denver',
  'new york': 'America/New_York',
  'north carolina': 'America/New_York',
  'north dakota': 'America/Chicago',
  ohio: 'America/New_York',
  oklahoma: 'America/Chicago',
  oregon: 'America/Los_Angeles',
  pennsylvania: 'America/New_York',
  'rhode island': 'America/New_York',
  'south carolina': 'America/New_York',
  'south dakota': 'America/Chicago',
  tennessee: 'America/Chicago',
  texas: 'America/Chicago',
  utah: 'America/Denver',
  vermont: 'America/New_York',
  virginia: 'America/New_York',
  washington: 'America/Los_Angeles',
  'west virginia': 'America/New_York',
  wisconsin: 'America/Chicago',
  wyoming: 'America/Denver',
};

export function resolveUSCityTimezone(locationMeta) {
  if (!locationMeta) return 'America/Chicago';
  if (typeof locationMeta === 'string') {
    const key = locationMeta.trim().toLowerCase();
    return US_CITY_TIMEZONES[key] || US_STATE_TIMEZONES[key] || 'America/Chicago';
  }

  if (locationMeta.timezone && String(locationMeta.timezone).includes('/')) {
    return String(locationMeta.timezone).trim();
  }

  const cityKey = String(locationMeta.shortName || locationMeta.city || '')
    .trim()
    .toLowerCase();
  if (cityKey && US_CITY_TIMEZONES[cityKey]) {
    return US_CITY_TIMEZONES[cityKey];
  }

  const displayKey = String(locationMeta.displayName || '').trim().toLowerCase();
  if (displayKey) {
    const cityPart = displayKey.split(',')[0].trim();
    const statePart = displayKey.split(',')[1]?.trim() || '';
    if (US_CITY_TIMEZONES[displayKey]) return US_CITY_TIMEZONES[displayKey];
    if (US_CITY_TIMEZONES[cityPart]) return US_CITY_TIMEZONES[cityPart];
    if (US_STATE_TIMEZONES[statePart]) return US_STATE_TIMEZONES[statePart];
  }

  const stateKey = String(locationMeta.state || locationMeta.admin1 || '')
    .trim()
    .toLowerCase();
  if (stateKey && US_STATE_TIMEZONES[stateKey]) {
    return US_STATE_TIMEZONES[stateKey];
  }

  return 'America/Chicago';
}

export function formatLocalDateTime(isoString, timeZone = 'America/Chicago') {
  return formatLocationDateTime(isoString, timeZone);
}

export function getCheckInTimeStatus(nextCheckInIso, timeZoneOrNow = 'America/Chicago', maybeNowMs) {
  const timeZone =
    typeof timeZoneOrNow === 'string' && timeZoneOrNow ? timeZoneOrNow : 'America/Chicago';
  const nowMs =
    typeof timeZoneOrNow === 'number'
      ? timeZoneOrNow
      : typeof maybeNowMs === 'number'
        ? maybeNowMs
        : Date.now();

  if (!nextCheckInIso) {
    return { isOverdue: false, overdueText: '', nextText: 'Due now' };
  }

  const targetMs = Date.parse(nextCheckInIso);
  if (Number.isNaN(targetMs)) {
    return { isOverdue: false, overdueText: '', nextText: 'Due now' };
  }

  const diffMs = targetMs - nowMs;
  if (diffMs > 0) {
    return {
      isOverdue: false,
      overdueText: '',
      nextText: formatLocationDateTime(nextCheckInIso, timeZone) || 'Scheduled',
    };
  }

  const totalMinutes = Math.max(1, Math.floor(Math.abs(diffMs) / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hourLabel = hours === 1 ? 'hour' : 'hours';
  const minLabel = minutes === 1 ? 'minute' : 'minutes';

  return {
    isOverdue: true,
    overdueText: `Overdue by ${hours} ${hourLabel} ${minutes} ${minLabel}`,
    nextText: '',
  };
}

export function formatLocationDateTime(isoString, timeZone = 'America/Chicago') {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;

  const resolvedTz = timeZone || 'America/Chicago';
  const options = {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    timeZone: resolvedTz,
  };

  try {
    return new Intl.DateTimeFormat('en-US', options).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      ...options,
      timeZone: 'America/Chicago',
    }).format(date);
  }
}

export function formatLocationClock(dateInput, timeZone = 'America/Chicago') {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;

  const buildParts = (tz) => {
    const timeOptions = {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short',
      timeZone: tz || 'America/Chicago',
    };
    const dateOptions = {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: tz || 'America/Chicago',
    };

    const parts = new Intl.DateTimeFormat('en-US', timeOptions).formatToParts(safeDate);
    const tzNamePart = parts.find((p) => p.type === 'timeZoneName');
    const timeZoneAbbr = tzNamePart ? tzNamePart.value : '';
    const timeText = parts
      .filter((p) => p.type !== 'timeZoneName')
      .map((p) => p.value)
      .join('')
      .trim()
      .replace(/,\s*$/, '');

    const dateText = new Intl.DateTimeFormat('en-US', dateOptions).format(safeDate);
    return { timeText, timeZoneAbbr, dateText };
  };

  try {
    return buildParts(timeZone || 'America/Chicago');
  } catch {
    return buildParts('America/Chicago');
  }
}
