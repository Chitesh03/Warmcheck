const CACHE_TTL_MS = 15 * 60 * 1000;
const memoryCache = new Map();
const USER_AGENT = 'WarmCheck/1.0 (community-cold-snap-safety)';

const EXCLUDED_NAME_RE = /\b(station|stop|transit|bus|train|subway|metro|cta|mma|fitness|gym|crossfit|bar|brewery|restaurant|coffee|cafe|bank|atm|parking|hotel|motel|apartments?|condos?)\b/i;
const EXCLUDED_CLASS_RE = /^(highway|railway|bus_stop|shop|tourism|aeroway|waterway)$/i;

function isValidShelterPlace(item) {
  if (!item || typeof item !== 'object') return false;
  const lat = parseFloat(item.lat);
  const lng = parseFloat(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;

  const rawClass = String(item.class || item.category || '');
  const rawType = String(item.type || '');
  if (EXCLUDED_CLASS_RE.test(rawClass) || EXCLUDED_CLASS_RE.test(rawType)) {
    return false;
  }

  const rawDisplay = String(item.display_name || '').trim();
  const name = String(item.name || '').trim() || rawDisplay.split(',')[0].trim();
  if (!name || name.length < 3) return false;
  if (EXCLUDED_NAME_RE.test(name)) return false;
  // Filter out pure street names returned by generic shelter search
  if (/^(north|south|east|west|n\.?|s\.?|e\.?|w\.?)?\s*[a-z0-9\s]+(street|avenue|road|boulevard|drive|lane|way|court|place|plaza)$/i.test(name)) {
    return false;
  }
  return true;
}

function mapNominatimItem(item, categoryLabel = 'Warming centre') {
  const rawDisplay = String(item.display_name || '').trim();
  const name = String(item.name || '').trim() || rawDisplay.split(',')[0].trim();
  const addr = item.address && typeof item.address === 'object' ? item.address : {};
  const street = [addr.house_number, addr.road].filter(Boolean).join(' ').trim();
  const city = String(addr.city || addr.town || addr.village || addr.municipality || '').trim();
  const state = String(addr.state || '').trim();
  const address = [street, city, state].filter(Boolean).join(', ') || rawDisplay || 'Not listed';
  const extratags = item.extratags && typeof item.extratags === 'object' ? item.extratags : {};
  const hours = String(extratags.opening_hours || '').trim() || 'Call ahead for hours';
  const phone = String(extratags.phone || extratags['contact:phone'] || '').trim() || 'Not listed';
  const wheelchairAccessible =
    extratags.wheelchair === 'yes' ||
    String(item.type || '') === 'library' ||
    String(item.type || '') === 'community_centre';

  return {
    id: `nom-${item.place_id || `${item.lat}-${item.lon}`}`,
    name,
    address,
    city,
    area: city || categoryLabel,
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
    hours,
    phone,
    category: categoryLabel,
    wheelchairAccessible,
    source: 'OpenStreetMap',
  };
}

function dedupe(list) {
  const seen = new Set();
  const out = [];
  for (const s of list) {
    if (!s) continue;
    const key = `${s.name.toLowerCase().slice(0, 28)}|${s.lat.toFixed(3)}|${s.lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 8000) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  if (!text || text.trim().startsWith('<')) throw new Error('Non-JSON response');
  return JSON.parse(text);
}

async function geocodeCity(cityQuery) {
  const url =
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(cityQuery)}` +
    '&format=jsonv2&limit=1&countrycodes=us';
  const results = await fetchJsonWithTimeout(url, {}, 7000);
  const hit = Array.isArray(results) ? results[0] : null;
  if (!hit) return null;
  const lat = parseFloat(hit.lat);
  const lon = parseFloat(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, displayName: String(hit.display_name || cityQuery) };
}

async function fetchBoundedNominatim(lat, lon, query, categoryLabel) {
  const d = 0.09; // ~10 km box
  const viewbox = `${lon - d},${lat + d},${lon + d},${lat - d}`;
  const url =
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=12&addressdetails=1&extratags=1&bounded=1` +
    `&viewbox=${viewbox}&q=${encodeURIComponent(query)}`;
  const data = await fetchJsonWithTimeout(url, {}, 7000);
  if (!Array.isArray(data)) return [];
  return data.filter(isValidShelterPlace).map((item) => mapNominatimItem(item, categoryLabel));
}

async function fetchFastOverpass(lat, lon) {
  const query = `[out:json][timeout:6];(node["amenity"="social_facility"](around:9000,${lat},${lon});node["amenity"="shelter"](around:9000,${lat},${lon});node["amenity"="community_centre"](around:9000,${lat},${lon}););out tags 40;`;
  const data = await fetchJsonWithTimeout(
    'https://overpass-api.de/api/interpreter',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({ data: query }).toString(),
    },
    6500
  );
  const elements = Array.isArray(data?.elements) ? data.elements : [];
  return elements
    .map((el) => {
      const tags = el?.tags || {};
      const name = String(tags.name || '').trim();
      const elLat = parseFloat(el.lat);
      const elLng = parseFloat(el.lon);
      if (!name || !Number.isFinite(elLat) || !Number.isFinite(elLng)) return null;
      const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ').trim();
      const city = String(tags['addr:city'] || '').trim();
      return {
        id: `osm-${el.type || 'node'}-${el.id}`,
        name,
        address: [street, city].filter(Boolean).join(', ') || 'See map pin',
        city,
        area: city || 'OpenStreetMap',
        lat: elLat,
        lng: elLng,
        hours: String(tags.opening_hours || '').trim() || 'Call ahead for hours',
        phone: String(tags.phone || tags['contact:phone'] || '').trim() || 'Not listed',
        wheelchairAccessible: tags.wheelchair === 'yes',
        source: 'OpenStreetMap',
      };
    })
    .filter(Boolean);
}

export default async function handler(req, res) {
  const reqUrl = new URL(req.url || '/api/shelters', 'http://localhost');
  const city = String(req.query?.city ?? reqUrl.searchParams.get('city') ?? '').trim();
  const rawLat = parseFloat(req.query?.lat ?? reqUrl.searchParams.get('lat'));
  const rawLng = parseFloat(req.query?.lng ?? reqUrl.searchParams.get('lng'));

  const cacheKey = `${city.toLowerCase()}|${Number.isFinite(rawLat) ? rawLat.toFixed(2) : ''}|${Number.isFinite(rawLng) ? rawLng.toFixed(2) : ''}`;
  const cached = memoryCache.get(cacheKey);
  if (cached && Date.now() - cached.storedAt < CACHE_TTL_MS) {
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=120');
    res.status(200).json(cached.payload);
    return;
  }

  let lat = Number.isFinite(rawLat) ? rawLat : null;
  let lon = Number.isFinite(rawLng) ? rawLng : null;

  if ((lat === null || lon === null) && city) {
    try {
      const geo = await geocodeCity(city);
      if (geo) {
        lat = geo.lat;
        lon = geo.lon;
      }
    } catch {
      // Continue below
    }
  }

  if (lat === null || lon === null) {
    res.status(400).json({ error: 'Valid city or coordinates required.', shelters: [] });
    return;
  }

  // Run fast Nominatim category queries sequentially with polite delay (or fast Overpass in parallel)
  const collected = [];
  const overpassPromise = fetchFastOverpass(lat, lon).catch(() => []);

  const queries = [
    { q: 'community center', label: 'Community centre' },
    { q: 'Salvation Army', label: 'Shelter & assistance' },
    { q: 'library', label: 'Warming centre (library)' },
    { q: 'YMCA', label: 'Community centre' },
  ];

  for (const item of queries) {
    try {
      const hits = await fetchBoundedNominatim(lat, lon, item.q, item.label);
      collected.push(...hits);
    } catch {
      // Continue to next query
    }
    if (collected.length >= 18) break;
    await new Promise((r) => setTimeout(r, 350));
  }

  const overpassHits = await overpassPromise;
  const merged = dedupe([...overpassHits, ...collected]).slice(0, 40);

  const payload = {
    city,
    centerLat: lat,
    centerLng: lon,
    shelters: merged,
    source: overpassHits.length > 0 ? 'OpenStreetMap' : 'OpenStreetMap (search)',
    fetchedAt: Date.now(),
  };

  if (merged.length > 0) {
    memoryCache.set(cacheKey, { storedAt: Date.now(), payload });
  }

  res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=120');
  res.status(200).json(payload);
}
