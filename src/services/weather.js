import { resolveUSCityTimezone } from '../utils/formatTime.js';

const WEATHER_CODE_LABELS = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Freezing fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Freezing drizzle',
  57: 'Heavy freezing drizzle',
  61: 'Light rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Freezing rain',
  67: 'Heavy freezing rain',
  71: 'Light snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Light rain showers',
  81: 'Rain showers',
  85: 'Snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
};

function normalizeCityText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatUSCityDisplay(name, admin1) {
  const rawName = String(name || '').trim();
  const rawState = String(admin1 || '').trim();
  const isDC =
    /^district of columbia$/i.test(rawState) ||
    /^d\.?c\.?$/i.test(rawState) ||
    /\bd\.?c\.?$/i.test(rawName);

  if (isDC) {
    const cleanCity = rawName.replace(/,?\s*\bd\.?c\.?$/i, '').trim() || 'Washington';
    return {
      shortName: cleanCity,
      state: 'DC',
      displayName: `${cleanCity}, DC`,
    };
  }

  return {
    shortName: rawName,
    state: rawState,
    displayName: rawState ? `${rawName}, ${rawState}` : rawName,
  };
}

export function getColdWarningLevel(tempF, feelsLikeF) {
  const effective = Math.min(tempF, feelsLikeF);

  if (effective <= 0) {
    return {
      level: 'extreme',
      badge: 'Extreme Cold Warning',
      headline: 'Dangerous sub-zero wind chill',
      advice:
        'Check in every 12 hours, stay indoors if possible, and seek warm shelter if indoor heat drops.',
    };
  }

  if (effective <= 20) {
    return {
      level: 'severe',
      badge: 'Cold Snap Advisory',
      headline: 'Bitter freezing temperatures',
      advice:
        'Keep doors sealed, check space heaters safely, and verify powered medical devices have charged backups.',
    };
  }

  if (effective <= 35) {
    return {
      level: 'watch',
      badge: 'Winter Cold Watch',
      headline: 'Near-freezing winter conditions',
      advice:
        'Complete your scheduled check-in and confirm heating is working before nightfall.',
    };
  }

  return {
    level: 'mild',
    badge: 'Winter Readiness Active',
    headline: 'Above-freezing winter conditions',
    advice:
      'Temperatures are above freezing right now, but overnight drops happen fast. Keep emergency contacts handy.',
  };
}

export async function searchCities(query) {
  const trimmed = query.trim();
  const normalizedQuery = normalizeCityText(trimmed);
  if (normalizedQuery.length < 2) {
    return [];
  }

  const url =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}` +
    '&count=20&language=en&format=json&countryCode=US';

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Geocoding service returned ${response.status}`);
  }

  const payload = await response.json();
  const results = Array.isArray(payload.results) ? payload.results : [];

  const filtered = results
    .filter((item) => {
      if (item.country_code !== 'US') return false;
      const formatted = formatUSCityDisplay(item.name, item.admin1);
      const normalizedName = normalizeCityText(formatted.shortName);
      const normalizedDisplay = normalizeCityText(formatted.displayName);
      return (
        normalizedName.includes(normalizedQuery) || normalizedDisplay.includes(normalizedQuery)
      );
    })
    .sort((a, b) => {
      const aNorm = normalizeCityText(formatUSCityDisplay(a.name, a.admin1).shortName);
      const bNorm = normalizeCityText(formatUSCityDisplay(b.name, b.admin1).shortName);

      const aExact = aNorm === normalizedQuery ? 0 : 1;
      const bExact = bNorm === normalizedQuery ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;

      const aStarts = aNorm.startsWith(normalizedQuery) ? 0 : 1;
      const bStarts = bNorm.startsWith(normalizedQuery) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;

      return (b.population || 0) - (a.population || 0);
    });

  return filtered.map((item) => {
    const formatted = formatUSCityDisplay(item.name, item.admin1);

    return {
      id: item.id,
      name: formatted.shortName,
      admin1: formatted.state,
      countryCode: 'US',
      population: item.population || 0,
      timezone:
        item.timezone ||
        resolveUSCityTimezone({
          shortName: formatted.shortName,
          state: formatted.state,
          displayName: formatted.displayName,
        }),
      displayName: formatted.displayName,
      lat: item.latitude,
      lng: item.longitude,
    };
  });
}

export async function fetchTimezoneForCoords(latitude, longitude) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    '&current=temperature_2m&timezone=auto';
  const response = await fetch(url);
  if (!response.ok) {
    return '';
  }
  const payload = await response.json();
  return payload?.timezone || '';
}

export async function verifyUSLocation(latitude, longitude) {
  const roundedLat = Number(latitude).toFixed(4);
  const roundedLng = Number(longitude).toFixed(4);

  const response = await fetch(`https://api.weather.gov/points/${roundedLat},${roundedLng}`, {
    headers: {
      Accept: 'application/geo+json',
    },
  });

  if (response.status === 404) {
    const error = new Error('WarmCheck only works in the United States.');
    error.code = 'OUTSIDE_US';
    throw error;
  }

  if (!response.ok) {
    const error = new Error(`Location verification failed (${response.status}).`);
    error.code = 'VERIFY_FAILED';
    throw error;
  }

  const payload = await response.json();
  const rel = payload?.properties?.relativeLocation?.properties;
  const city = rel?.city?.trim() || '';
  const state = rel?.state?.trim() || '';
  let timezone = payload?.properties?.timeZone || '';
  if (!timezone) {
    timezone = await fetchTimezoneForCoords(roundedLat, roundedLng).catch(() => '');
  }

  let displayName = 'Your location';
  let shortName = 'Your location';

  if (city && state) {
    shortName = city;
    displayName = `${city}, ${state}`;
  } else if (city) {
    shortName = city;
    displayName = city;
  }

  return {
    lat: Number(roundedLat),
    lng: Number(roundedLng),
    shortName,
    displayName,
    state,
    timezone,
    countryCode: 'US',
    source: 'geolocation',
  };
}

function formatLocalClockTime(isoLocal) {
  if (!isoLocal || isoLocal.length < 16) return '';
  const hh = Number(isoLocal.slice(11, 13));
  const mm = isoLocal.slice(14, 16);
  if (Number.isNaN(hh)) return '';
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${mm} ${period}`;
}

export async function fetchLocationWeather(location) {
  if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
    throw new Error('Location coordinates are required');
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${location.lat}&longitude=${location.lng}` +
    '&current=temperature_2m,apparent_temperature,wind_speed_10m,weather_code' +
    '&daily=sunrise,sunset&forecast_days=1' +
    '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto';

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Weather service returned ${response.status}`);
  }

  const payload = await response.json();
  const current = payload.current;
  if (!current) {
    throw new Error('Weather data unavailable');
  }

  const tempF = Math.round(current.temperature_2m);
  const feelsLikeF = Math.round(current.apparent_temperature);
  const tempC = Math.round(((current.temperature_2m - 32) * 5) / 9);
  const windMph = Math.round(current.wind_speed_10m);
  const condition = WEATHER_CODE_LABELS[current.weather_code] || 'Winter conditions';
  const label = formatUSCityDisplay(
    location.shortName || location.displayName || 'Your location',
    location.state
  ).displayName;
  const warning = getColdWarningLevel(tempF, feelsLikeF);
  const sunrise = formatLocalClockTime(payload?.daily?.sunrise?.[0]);
  const sunset = formatLocalClockTime(payload?.daily?.sunset?.[0]);

  return {
    locationLabel: label,
    timezone: payload.timezone || location.timezone || '',
    tempF,
    tempC,
    feelsLikeF,
    windMph,
    condition,
    observedAt: current.time,
    sunrise,
    sunset,
    warning,
  };
}

export function getWeatherIconType(code) {
  if (code === 0 || code === 1) return 'sun';
  if (code === 2) return 'partly';
  if (code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'rain';
}

function formatDayLabels(dateStr, index) {
  const safeMidday = new Date(`${dateStr}T12:00:00Z`);
  const dayName =
    index === 0
      ? 'Today'
      : new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(safeMidday);
  const fullDayName =
    index === 0
      ? 'Today'
      : new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(safeMidday);
  const shortDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(safeMidday);

  return { dayName, fullDayName, shortDate };
}

function formatHourLabel(hour24) {
  if (hour24 === 0) return '12 AM';
  if (hour24 < 12) return `${hour24} AM`;
  if (hour24 === 12) return '12 PM';
  return `${hour24 - 12} PM`;
}

function formatHourFullLabel(hour24) {
  if (hour24 === 0) return '12:00 AM';
  if (hour24 < 12) return `${hour24}:00 AM`;
  if (hour24 === 12) return '12:00 PM';
  return `${hour24 - 12}:00 PM`;
}

export async function fetchLocationForecast(location) {
  if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
    throw new Error('Location coordinates are required');
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${location.lat}&longitude=${location.lng}` +
    '&hourly=temperature_2m,precipitation_probability,precipitation,wind_speed_10m,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
    '&forecast_days=8&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto';

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Forecast service returned ${response.status}`);
  }

  const payload = await response.json();
  const daily = payload?.daily;
  const hourly = payload?.hourly;
  if (!daily?.time?.length || !hourly?.time?.length) {
    throw new Error('Forecast data unavailable');
  }

  const hourlyByDate = new Map();
  hourly.time.forEach((timeStr, idx) => {
    const dateKey = timeStr.slice(0, 10);
    const hourNum = Number(timeStr.slice(11, 13));
    const point = {
      timeStr,
      hour: hourNum,
      shortHour: formatHourLabel(hourNum),
      fullHour: formatHourFullLabel(hourNum),
      tempF: Math.round(hourly.temperature_2m[idx]),
      precipChance: Math.round(hourly.precipitation_probability?.[idx] ?? 0),
      precipIn: Number((hourly.precipitation?.[idx] ?? 0).toFixed(2)),
      windMph: Math.round(hourly.wind_speed_10m?.[idx] ?? 0),
      weatherCode: hourly.weather_code?.[idx] ?? 0,
      condition: WEATHER_CODE_LABELS[hourly.weather_code?.[idx]] || 'Winter conditions',
    };

    if (!hourlyByDate.has(dateKey)) {
      hourlyByDate.set(dateKey, []);
    }
    hourlyByDate.get(dateKey).push(point);
  });

  const days = daily.time.map((dateStr, idx) => {
    const labels = formatDayLabels(dateStr, idx);
    const code = daily.weather_code?.[idx] ?? 0;
    return {
      dateStr,
      ...labels,
      weatherCode: code,
      iconType: getWeatherIconType(code),
      condition: WEATHER_CODE_LABELS[code] || 'Winter conditions',
      highF: Math.round(daily.temperature_2m_max[idx]),
      lowF: Math.round(daily.temperature_2m_min[idx]),
      hours: hourlyByDate.get(dateStr) || [],
    };
  });

  return {
    locationLabel: location.displayName || location.shortName || 'Your location',
    timezone: payload.timezone || location.timezone || '',
    days,
  };
}

export async function fetchActiveAlerts(location) {
  if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
    throw new Error('Location coordinates are required');
  }

  const roundedLat = Number(location.lat).toFixed(4);
  const roundedLng = Number(location.lng).toFixed(4);
  const url = `https://api.weather.gov/alerts/active?point=${roundedLat},${roundedLng}`;

  const response = await fetch(url, {
    headers: {
      Accept: 'application/geo+json',
    },
  });

  if (!response.ok) {
    throw new Error(`Alerts service returned ${response.status}`);
  }

  const payload = await response.json();
  const features = Array.isArray(payload?.features) ? payload.features : [];

  return features.map((feature, index) => {
    const props = feature?.properties || {};
    return {
      id: feature?.id || props.id || `weather-alert-${index}`,
      kind: 'weather',
      event: props.event || 'Weather Alert',
      headline: props.headline || props.event || 'Active weather alert',
      severity: props.severity || 'Unknown',
      timestamp: props.effective || props.sent || props.onset || null,
      source: props.senderName || 'National Weather Service',
      description: String(props.description || '').trim(),
      instruction: String(props.instruction || '').trim(),
    };
  });
}

function haversineMiles(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const earthRadiusMiles = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMiles * c;
}

export async function fetchNearbyWildfires(location) {
  if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
    throw new Error('Location coordinates are required');
  }

  const params = new URLSearchParams({
    where: "IncidentTypeCategory <> 'RX'",
    geometry: `${location.lng},${location.lat}`,
    geometryType: 'esriGeometryPoint',
    spatialRel: 'esriSpatialRelIntersects',
    distance: '100',
    units: 'esriSRUnit_StatuteMile',
    inSR: '4326',
    outSR: '4326',
    outFields:
      'OBJECTID,IncidentName,IncidentTypeCategory,IncidentSize,DiscoveryAcres,FinalAcres,InitialResponseAcres,PercentContained,FireDiscoveryDateTime,ModifiedOnDateTime_dt,FireCause,IncidentShortDescription,POOCity,POOCounty,POOState',
    f: 'json',
  });

  const url =
    'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0/query?' +
    params.toString();

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Wildfire service returned ${response.status}`);
  }

  const payload = await response.json();
  if (payload?.error) {
    throw new Error(payload.error.message || 'Wildfire service error');
  }

  const features = Array.isArray(payload?.features) ? payload.features : [];

  return features
    .filter((feature) => {
      const attrs = feature?.attributes || {};
      const cat = String(attrs.IncidentTypeCategory || '').toUpperCase();
      const name = String(attrs.IncidentName || '');
      return cat !== 'RX' && !/\bRX\b|prescribed/i.test(name);
    })
    .map((feature, index) => {
      const attrs = feature?.attributes || {};
      const geom = feature?.geometry;
      const hasGeom = geom && typeof geom.y === 'number' && typeof geom.x === 'number';
      const distanceMiles = hasGeom
        ? haversineMiles(location.lat, location.lng, geom.y, geom.x)
        : null;

      const rawAcres =
        attrs.IncidentSize ??
        attrs.FinalAcres ??
        attrs.DiscoveryAcres ??
        attrs.InitialResponseAcres;
      const acres =
        typeof rawAcres === 'number' && !Number.isNaN(rawAcres) ? rawAcres : null;

      const rawContained = attrs.PercentContained;
      const containment =
        typeof rawContained === 'number' && !Number.isNaN(rawContained)
          ? Math.round(rawContained)
          : null;

      let severity = 'Minor';
      if ((acres !== null && acres >= 1000) || (acres !== null && acres >= 100 && containment !== null && containment < 25)) {
        severity = 'Severe';
      } else if ((acres !== null && acres >= 100) || (containment !== null && containment < 50)) {
        severity = 'Moderate';
      }

      const rawTs = attrs.ModifiedOnDateTime_dt || attrs.FireDiscoveryDateTime;
      const timestamp =
        typeof rawTs === 'number' && !Number.isNaN(rawTs) ? new Date(rawTs).toISOString() : null;
      const discoveryTimestamp =
        typeof attrs.FireDiscoveryDateTime === 'number' && !Number.isNaN(attrs.FireDiscoveryDateTime)
          ? new Date(attrs.FireDiscoveryDateTime).toISOString()
          : null;

      const areaParts = [
        attrs.POOCity,
        attrs.POOCounty ? `${attrs.POOCounty} County` : null,
        attrs.POOState ? String(attrs.POOState).replace(/^US-/, '') : null,
      ].filter(Boolean);

      return {
        id: `fire-${attrs.OBJECTID ?? index}`,
        kind: 'fire',
        name: attrs.IncidentName || 'Unnamed wildfire',
        severity,
        distanceMiles,
        acres,
        containment,
        timestamp,
        discoveryTimestamp,
        source: 'NIFC / WFIGS',
        areaLabel: areaParts.join(', '),
        cause: attrs.FireCause || '',
        description: String(attrs.IncidentShortDescription || '').trim(),
      };
    })
    .sort((a, b) => (a.distanceMiles ?? 999) - (b.distanceMiles ?? 999));
}

export async function fetchLocalNews(location) {
  const city = String(location?.shortName || location?.displayName || '').split(',')[0].trim();
  if (!city) {
    throw new Error('City is required for local news');
  }

  const state = String(location?.state || '').trim();
  const params = new URLSearchParams({ city });
  if (state) {
    params.set('state', state);
  }

  const response = await fetch(`/api/news?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`News service returned ${response.status}`);
  }

  const payload = await response.json();
  return {
    stories: Array.isArray(payload?.stories) ? payload.stories : [],
    fetchedAt: payload?.fetchedAt || new Date().toISOString(),
  };
}

function buildAddressCandidates(rawAddress, cityHint = '') {
  const cleaned = String(rawAddress || '')
    .replace(/\b(?:apt|apartment|unit|ste|suite|fl|floor|rm|room)\s*#?\s*[a-z0-9-]+/gi, '')
    .replace(/#\s*[a-z0-9-]+/gi, '')
    .replace(/\s*,\s*,/g, ',')
    .replace(/^,\s*|,\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const hint = String(cityHint || '').trim();
  const hintCity = hint.split(',')[0].trim().toLowerCase();
  const hasHint = hintCity && cleaned.toLowerCase().includes(hintCity);
  const withHint = !hasHint && hint ? `${cleaned}, ${hint}` : cleaned;

  const candidates = [withHint];
  if (withHint !== cleaned) {
    candidates.push(cleaned);
  }

  // Handle intersections written with commas or "and", e.g. "Central Ave, 66th Street, New York"
  const parts = withHint
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    const intersection =
      parts.length >= 3
        ? `${parts[0]} & ${parts[1]}, ${parts.slice(2).join(', ')}`
        : `${parts[0]} & ${parts[1]}`;
    candidates.push(intersection);
  }

  return [...new Set(candidates)];
}

export async function geocodeUSAddress(addressQuery, cityHint = '') {
  const candidates = buildAddressCandidates(addressQuery, cityHint);
  for (const candidate of candidates) {
    try {
      const params = new URLSearchParams({
        q: candidate,
        format: 'jsonv2',
        countrycodes: 'us',
        addressdetails: '1',
        limit: '3',
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        {
          headers: { Accept: 'application/json' },
        }
      );
      if (!response.ok) continue;
      const results = await response.json();
      if (Array.isArray(results) && results.length > 0) {
        const hit = results[0];
        const lat = Number(hit.lat);
        const lng = Number(hit.lon);
        if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
          return {
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            displayName: String(hit.display_name || candidate),
          };
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}
