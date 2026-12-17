const CACHE_TTL_MS = 15 * 60 * 1000;
const memoryCache = new Map();

const US_STATE_NAMES = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DE: 'Delaware',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
};

function parseGdeltDate(seendate) {
  const raw = String(seendate || '').trim();
  const match = raw.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (match) {
    const [, y, m, d, hh, mm, ss] = match;
    return `${y}-${m}-${d}T${hh}:${mm}:${ss}Z`;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function normalizeUrlKey(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.hostname.replace(/^www\./, '').toLowerCase()}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return String(rawUrl || '').trim().toLowerCase();
  }
}

function normalizeTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeTerm(value) {
  return String(value || '')
    .replace(/["()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function expandStateName(state) {
  const clean = sanitizeTerm(state);
  if (!clean) return '';
  const upper = clean.toUpperCase();
  if (upper === 'DC') return '';
  return US_STATE_NAMES[upper] || clean;
}

function formatGdeltTerm(term) {
  return /\s/.test(term) ? `"${term}"` : term;
}

export function buildGdeltQuery(city, state) {
  const cleanCity = sanitizeTerm(city);
  const fullState = expandStateName(state);
  const locationParts = [formatGdeltTerm(cleanCity)];

  if (fullState && fullState.toLowerCase() !== cleanCity.toLowerCase()) {
    locationParts.push(formatGdeltTerm(fullState));
  }

  const hazardTerms = '(fire OR snowstorm OR blizzard OR "ice storm" OR "power outage" OR crash)';
  return `${locationParts.join(' ')} ${hazardTerms} sourcelang:english sourcecountry:US`;
}

export default async function handler(req, res) {
  const reqUrl = new URL(req.url || '/api/news', 'http://localhost');
  const city = String(req.query?.city ?? reqUrl.searchParams.get('city') ?? '').trim();
  const state = String(req.query?.state ?? reqUrl.searchParams.get('state') ?? '').trim();

  if (!city) {
    res.status(400).json({ error: 'City query parameter is required.' });
    return;
  }

  const cacheKey = `${city.toLowerCase()}|${state.toLowerCase()}`;
  const cached = memoryCache.get(cacheKey);
  if (cached && Date.now() - cached.storedAt < CACHE_TTL_MS) {
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=60');
    res.status(200).json(cached.payload);
    return;
  }

  const query = buildGdeltQuery(city, state);
  const gdeltUrl =
    'https://api.gdeltproject.org/api/v2/doc/doc?' +
    new URLSearchParams({
      query,
      mode: 'ArtList',
      maxrecords: '30',
      format: 'json',
      sort: 'DateDesc',
      timespan: '24h',
    }).toString();

  try {
    const response = await fetch(gdeltUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });

    if (response.status === 429) {
      res.status(429).json({
        error: 'News source rate limit reached. Please wait a few seconds and try again.',
      });
      return;
    }

    if (!response.ok) {
      res.status(502).json({ error: `GDELT returned status ${response.status}.` });
      return;
    }

    const rawText = await response.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: 'News service returned an unreadable response.' });
      return;
    }

    const rawArticles = Array.isArray(data?.articles) ? data.articles : [];
    const seenUrls = new Set();
    const seenTitles = new Set();
    const stories = [];

    for (const article of rawArticles) {
      const title = String(article?.title || '').trim();
      const url = String(article?.url || '').trim();
      if (!title || !url) continue;

      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch {
        continue;
      }
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        continue;
      }

      const urlKey = normalizeUrlKey(url);
      const titleKey = normalizeTitleKey(title);
      if (seenUrls.has(urlKey) || (titleKey && seenTitles.has(titleKey))) {
        continue;
      }

      seenUrls.add(urlKey);
      if (titleKey) seenTitles.add(titleKey);

      stories.push({
        id: urlKey,
        title,
        source: String(article?.domain || parsedUrl.hostname.replace(/^www\./, '')).trim(),
        url,
        seenAt: parseGdeltDate(article?.seendate),
      });

      if (stories.length >= 8) break;
    }

    const payload = {
      city,
      state,
      stories,
      fetchedAt: new Date().toISOString(),
    };

    memoryCache.set(cacheKey, { storedAt: Date.now(), payload });
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=60');
    res.status(200).json(payload);
  } catch {
    res.status(502).json({ error: 'Unable to reach GDELT news service.' });
  }
}
