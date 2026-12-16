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
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getColdWarningLevel(tempF, feelsLikeF, locationName = 'your area') {
  const effective = Math.min(tempF, feelsLikeF);

  if (effective <= 0) {
    return {
      level: 'extreme',
      badge: 'Extreme Cold Warning',
      headline: `Dangerous sub-zero wind chill in ${locationName}`,
      advice:
        'Check in every 6 hours, stay indoors if possible, and alert a volunteer immediately if indoor heat drops.',
    };
  }

  if (effective <= 20) {
    return {
      level: 'severe',
      badge: 'Cold Snap Advisory',
      headline: `Bitter freezing temperatures around ${locationName}`,
      advice:
        'Keep doors sealed, check space heaters safely, and verify powered medical devices have charged backups.',
    };
  }

  if (effective <= 35) {
    return {
      level: 'watch',
      badge: 'Winter Cold Watch',
      headline: `Near-freezing winter conditions in ${locationName}`,
      advice:
        'Complete your scheduled check-in and confirm heating is working before nightfall.',
    };
  }

  return {
    level: 'mild',
    badge: 'Winter Readiness Active',
    headline: `Winter monitoring is active for ${locationName}`,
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
      const normalizedName = normalizeCityText(item.name);
      return normalizedName.includes(normalizedQuery);
    })
    .sort((a, b) => {
      const aNorm = normalizeCityText(a.name);
      const bNorm = normalizeCityText(b.name);

      const aExact = aNorm === normalizedQuery ? 0 : 1;
      const bExact = bNorm === normalizedQuery ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;

      const aStarts = aNorm.startsWith(normalizedQuery) ? 0 : 1;
      const bStarts = bNorm.startsWith(normalizedQuery) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;

      return (b.population || 0) - (a.population || 0);
    });

  return filtered.map((item) => {
    const state = item.admin1 || '';
    const displayName = state ? `${item.name}, ${state}` : item.name;

    return {
      id: item.id,
      name: item.name,
      admin1: state,
      countryCode: 'US',
      population: item.population || 0,
      displayName,
      lat: item.latitude,
      lng: item.longitude,
    };
  });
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
    countryCode: 'US',
    source: 'geolocation',
  };
}

export async function fetchLocationWeather(location) {
  if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
    throw new Error('Location coordinates are required');
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${location.lat}&longitude=${location.lng}` +
    '&current=temperature_2m,apparent_temperature,wind_speed_10m,weather_code' +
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
  const label = location.displayName || location.shortName || 'Your location';
  const warning = getColdWarningLevel(tempF, feelsLikeF, label);

  return {
    locationLabel: label,
    tempF,
    tempC,
    feelsLikeF,
    windMph,
    condition,
    observedAt: current.time,
    warning,
  };
}
