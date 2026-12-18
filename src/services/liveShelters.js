const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const SESSION_CACHE_KEY = 'warmcheck_live_shelters_cache_10m_v1';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const NOMINATIM_MIN_INTERVAL_MS = 1100;
const REQUEST_TIMEOUT_MS = 25000;
const MAX_RETRIES_PER_ENDPOINT = 2;

const memoryCache = new Map();
let lastNominatimAt = 0;
let nominatimQueue = Promise.resolve();

function normalizeCityKey(city) {
  return String(city || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function readCache(cityKey) {
  const now = Date.now();
  if (memoryCache.has(cityKey)) {
    const entry = memoryCache.get(cityKey);
    if (entry && now - (entry.fetchedAt || 0) <= CACHE_TTL_MS) {
      return entry;
    }
    memoryCache.delete(cityKey);
  }

  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const entry = parsed && typeof parsed === 'object' ? parsed[cityKey] : null;
    if (entry && now - (entry.fetchedAt || 0) <= CACHE_TTL_MS) {
      memoryCache.set(cityKey, entry);
      return entry;
    }
  } catch {
    // Ignore sessionStorage parse errors
  }
  return null;
}

function writeCache(cityKey, entry) {
  memoryCache.set(cityKey, entry);
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const store = parsed && typeof parsed === 'object' ? parsed : {};
    const now = Date.now();

    for (const k of Object.keys(store)) {
      if (!store[k] || now - (store[k].fetchedAt || 0) > CACHE_TTL_MS) {
        delete store[k];
      }
    }

    store[cityKey] = entry;

    const keys = Object.keys(store);
    if (keys.length > 20) {
      keys
        .sort((a, b) => (store[a]?.fetchedAt || 0) - (store[b]?.fetchedAt || 0))
        .slice(0, keys.length - 20)
        .forEach((oldKey) => {
          delete store[oldKey];
        });
    }

    window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(store));
  } catch {
    // Ignore sessionStorage quota issues
  }
}

export function clearLiveSheltersCache() {
  memoryCache.clear();
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(SESSION_CACHE_KEY);
    }
  } catch {
    // Ignore
  }
}

function buildRequestHeaders(extra = {}) {
  const headers = {
    Accept: 'application/json',
    ...extra,
  };
  if (typeof window === 'undefined') {
    headers['User-Agent'] = 'WarmCheck/1.0 (community-cold-snap-safety)';
    headers['Referer'] = 'https://warmcheck.local/';
  }
  return headers;
}

function createAbortError(message, isCancelled = false) {
  const err = new Error(message);
  err.name = 'AbortError';
  err.isCancelled = isCancelled;
  return err;
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw createAbortError('Request superseded by a newer search.', true);
  }
}

function sleepWithAbort(ms, signal) {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError('Request superseded by a newer search.', true));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener?.('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
}

async function fetchWithTimeoutAndSignal(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS, outerSignal = null) {
  throwIfAborted(outerSignal);
  const controller = new AbortController();
  let timedOut = false;

  const onOuterAbort = () => controller.abort();
  outerSignal?.addEventListener?.('abort', onOuterAbort, { once: true });

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
  } catch (err) {
    if (outerSignal?.aborted) {
      throw createAbortError('Request superseded by a newer search.', true);
    }
    if (timedOut || err?.name === 'AbortError') {
      throw new Error('Request timed out after 25s.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener?.('abort', onOuterAbort);
  }
}

async function parseJsonResponseSafe(response, sourceLabel) {
  const contentType = String(response?.headers?.get?.('content-type') || '').toLowerCase();
  if (contentType && !contentType.includes('json')) {
    throw new Error(`${sourceLabel} returned non-JSON response (${contentType}).`);
  }

  if (typeof response.text === 'function') {
    const rawText = await response.text();
    const trimmed = String(rawText || '').trim();
    if (!trimmed || trimmed.startsWith('<')) {
      throw new Error(`${sourceLabel} returned HTML/XML instead of JSON.`);
    }
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new Error(`${sourceLabel} returned invalid JSON.`);
    }
  }

  return response.json();
}

function enqueueNominatimFetch(url, label, outerSignal = null) {
  const task = nominatimQueue.then(async () => {
    throwIfAborted(outerSignal);
    const elapsed = Date.now() - lastNominatimAt;
    if (elapsed < NOMINATIM_MIN_INTERVAL_MS) {
      await sleepWithAbort(NOMINATIM_MIN_INTERVAL_MS - elapsed, outerSignal);
    }
    throwIfAborted(outerSignal);
    lastNominatimAt = Date.now();

    const response = await fetchWithTimeoutAndSignal(
      url,
      {
        method: 'GET',
        headers: buildRequestHeaders(),
      },
      REQUEST_TIMEOUT_MS,
      outerSignal
    );

    if (!response.ok) {
      console.log(`[Shelters] Nominatim (${label}) status=${response.status} results=0`);
      throw new Error(`OpenStreetMap location lookup failed (HTTP ${response.status}).`);
    }

    const data = await parseJsonResponseSafe(response, 'Nominatim');
    const count = Array.isArray(data) ? data.length : 0;
    console.log(`[Shelters] Nominatim (${label}) status=${response.status} results=${count}`);
    return data;
  });

  nominatimQueue = task.catch(() => {});
  return task;
}

export async function geocodeCityWithNominatim(cityQuery, { signal = null } = {}) {
  const trimmed = String(cityQuery || '').trim();
  if (!trimmed) {
    throw new Error('Please enter a city name.');
  }

  const url = `${NOMINATIM_URL}?q=${encodeURIComponent(trimmed)}&format=json&limit=1`;
  const results = await enqueueNominatimFetch(url, trimmed, signal);
  const first = Array.isArray(results) ? results[0] : null;
  if (!first) return null;

  const lat = parseFloat(first.lat);
  const lon = parseFloat(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }

  return {
    lat,
    lon,
    displayName: String(first.display_name || trimmed).trim(),
  };
}

export function buildOverpassQuery(lat, lon) {
  return `[out:json][timeout:25];
(
  nwr["amenity"="social_facility"](around:10000,${lat},${lon});
  nwr["amenity"="shelter"](around:10000,${lat},${lon});
  nwr["amenity"="community_centre"](around:10000,${lat},${lon});
  nwr["amenity"="place_of_worship"]["name"~"Mission|Rescue|Shelter|Salvation",i](around:10000,${lat},${lon});
  nwr["amenity"="library"](around:10000,${lat},${lon});
  nwr["emergency"="assembly_point"](around:10000,${lat},${lon});
  nwr["name"~"shelter|rescue|mission|warming|homeless",i](around:10000,${lat},${lon});
);
out center tags 120;`;
}

export function mapOverpassElementToShelter(element) {
  const tags = element?.tags;
  if (!tags || typeof tags !== 'object') return null;

  const name = String(tags.name || '').trim();
  if (!name) return null;

  const isWayOrRel = element.type === 'way' || element.type === 'relation';
  const rawLat = isWayOrRel
    ? element.center?.lat ?? element.lat
    : element.lat ?? element.center?.lat;
  const rawLon = isWayOrRel
    ? element.center?.lon ?? element.lon
    : element.lon ?? element.center?.lon;
  const lat = parseFloat(rawLat);
  const lng = parseFloat(rawLon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const streetPart = [tags['addr:housenumber'], tags['addr:street']]
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim())
    .join(' ');
  const cityPart =
    tags['addr:city'] !== undefined && tags['addr:city'] !== null
      ? String(tags['addr:city']).trim()
      : '';
  const address = [streetPart, cityPart].filter(Boolean).join(', ') || 'Not listed';

  const hours = String(tags.opening_hours || '').trim() || 'Hours not listed';
  const rawPhone = tags.phone || tags['contact:phone'] || '';
  const phone = String(rawPhone).trim() || 'Not listed';
  const wheelchairAccessible = tags.wheelchair === 'yes';

  return {
    id: `osm-${element.type || 'node'}-${element.id}`,
    name,
    address,
    city: cityPart,
    area: cityPart || 'OpenStreetMap',
    lat,
    lng,
    hours,
    phone,
    wheelchairAccessible,
    source: 'OpenStreetMap',
  };
}

export function mapNominatimSearchResultToShelter(item) {
  if (!item || typeof item !== 'object') return null;

  const rawDisplay = String(item.display_name || '').trim();
  const name =
    String(item.name || '').trim() ||
    (rawDisplay ? rawDisplay.split(',')[0].trim() : '');
  if (!name) return null;

  const lat = parseFloat(item.lat);
  const lng = parseFloat(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const addr = item.address && typeof item.address === 'object' ? item.address : {};
  const streetPart = [addr.house_number, addr.road]
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim())
    .join(' ');
  const cityPart = String(addr.city || addr.town || addr.village || '').trim();
  const statePart = String(addr.state || '').trim();
  const combined = [streetPart, cityPart, statePart].filter(Boolean).join(', ');
  const address = combined || rawDisplay || 'Not listed';

  return {
    id: `nom-${item.place_id || `${lat}-${lng}`}`,
    name,
    address,
    city: cityPart,
    area: cityPart || 'OpenStreetMap',
    lat,
    lng,
    hours: 'Hours not listed',
    phone: 'Not listed',
    wheelchairAccessible: false,
    source: 'OpenStreetMap (search)',
  };
}

function dedupeShelters(list) {
  const seen = new Set();
  const mapped = [];
  for (const shelter of list) {
    if (!shelter) continue;
    const key = `${shelter.name.toLowerCase()}|${shelter.lat.toFixed(4)}|${shelter.lng.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    mapped.push(shelter);
  }
  return mapped;
}

export async function fetchOverpassShelters(
  lat,
  lon,
  { onStatusChange, signal = null, backoffBaseMs = 700 } = {}
) {
  const query = buildOverpassQuery(lat, lon);
  const body = new URLSearchParams({ data: query }).toString();
  let lastError = null;

  for (let epIndex = 0; epIndex < OVERPASS_ENDPOINTS.length; epIndex += 1) {
    const endpoint = OVERPASS_ENDPOINTS[epIndex];

    for (let retry = 0; retry < MAX_RETRIES_PER_ENDPOINT; retry += 1) {
      throwIfAborted(signal);

      if (epIndex > 0 || retry > 0) {
        onStatusChange?.('Trying another server...');
        const delayMs = backoffBaseMs * (retry + 1);
        if (delayMs > 0) {
          await sleepWithAbort(delayMs, signal);
        }
      }

      try {
        const response = await fetchWithTimeoutAndSignal(
          endpoint,
          {
            method: 'POST',
            headers: buildRequestHeaders({
              'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            }),
            body,
          },
          REQUEST_TIMEOUT_MS,
          signal
        );

        if (!response.ok) {
          console.log(
            `[Shelters] Overpass endpoint=${endpoint} try=${retry + 1} status=${response.status} results=0`
          );
          lastError = new Error(`Overpass returned HTTP ${response.status}.`);
          continue;
        }

        const payload = await parseJsonResponseSafe(response, 'Overpass');
        const elements = Array.isArray(payload?.elements) ? payload.elements : [];
        const mapped = dedupeShelters(elements.map(mapOverpassElementToShelter));
        console.log(
          `[Shelters] Overpass endpoint=${endpoint} try=${retry + 1} status=${response.status} elements=${elements.length} results=${mapped.length}`
        );
        return mapped;
      } catch (err) {
        if (err?.isCancelled) {
          throw err;
        }
        console.log(
          `[Shelters] Overpass endpoint=${endpoint} try=${retry + 1} error=${err?.message || 'failed'}`
        );
        lastError = err;
      }
    }
  }

  throw lastError || new Error('All Overpass servers failed to respond.');
}

export async function searchSheltersWithNominatim(cityQuery, { signal = null } = {}) {
  const trimmed = String(cityQuery || '').trim();
  const url = `${NOMINATIM_URL}?q=homeless+shelter+${encodeURIComponent(trimmed)}&format=json&limit=20&addressdetails=1`;
  const results = await enqueueNominatimFetch(url, `homeless shelter ${trimmed}`, signal);
  if (!Array.isArray(results)) return [];
  return dedupeShelters(results.map(mapNominatimSearchResultToShelter));
}

export async function loadSheltersForCity(cityQuery, options = {}) {
  const cleanCity = String(cityQuery || '').trim();
  if (!cleanCity) {
    return {
      shelters: [],
      centerLat: null,
      centerLng: null,
      source: 'OpenStreetMap',
      cityQuery: '',
    };
  }

  const cityKey = normalizeCityKey(cleanCity);
  const forceRefresh = Boolean(options.forceRefresh);
  const onStatusChange = options.onStatusChange;
  const signal = options.signal || null;
  const backoffBaseMs = typeof options.backoffBaseMs === 'number' ? options.backoffBaseMs : 800;

  if (!forceRefresh) {
    const cached = readCache(cityKey);
    if (cached) {
      console.log(`[Shelters] Cache hit city="${cleanCity}" results=${cached.shelters?.length || 0}`);
      return cached;
    }
  }

  throwIfAborted(signal);
  const geo = await geocodeCityWithNominatim(cleanCity, { signal });
  if (!geo) {
    const emptyResult = {
      shelters: [],
      centerLat: null,
      centerLng: null,
      source: 'OpenStreetMap',
      cityQuery: cleanCity,
      fetchedAt: Date.now(),
    };
    writeCache(cityKey, emptyResult);
    return emptyResult;
  }

  let overpassError = null;
  try {
    const osmShelters = await fetchOverpassShelters(geo.lat, geo.lon, {
      onStatusChange,
      signal,
      backoffBaseMs,
    });
    const result = {
      shelters: osmShelters,
      centerLat: geo.lat,
      centerLng: geo.lon,
      source: 'OpenStreetMap',
      cityQuery: cleanCity,
      fetchedAt: Date.now(),
    };
    writeCache(cityKey, result);
    return result;
  } catch (err) {
    if (err?.isCancelled) {
      throw err;
    }
    overpassError = err;
  }

  // Fallback live source ONLY if it yields > 0 results; otherwise propagate the Overpass failure
  onStatusChange?.('Trying another server...');
  try {
    const fallbackShelters = await searchSheltersWithNominatim(cleanCity, { signal });
    if (fallbackShelters.length > 0) {
      const fallbackResult = {
        shelters: fallbackShelters,
        centerLat: geo.lat,
        centerLng: geo.lon,
        source: 'OpenStreetMap (search)',
        cityQuery: cleanCity,
        fetchedAt: Date.now(),
      };
      writeCache(cityKey, fallbackResult);
      return fallbackResult;
    }
  } catch (fallbackErr) {
    if (fallbackErr?.isCancelled) {
      throw fallbackErr;
    }
  }

  throw overpassError || new Error('Could not reach Overpass servers.');
}
