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

const STATE_NAME_TO_CODE = Object.fromEntries(
  Object.entries(US_STATE_NAMES).map(([code, name]) => [name.toLowerCase(), code])
);

const WINTER_EMERGENCY_PATTERNS = [
  /\bsnow\b/i,
  /\bsnowstorms?\b/i,
  /\bblizzards?\b/i,
  /\bice storms?\b/i,
  /\bicy roads?\b/i,
  /\bfreezing rain\b/i,
  /\bwinter storms?\b/i,
  /\bextreme cold\b/i,
  /\bhypothermia\b/i,
  /\bcarbon monoxide\b/i,
  /\bpower outages?\b/i,
  /\bhouse fires?\b/i,
  /\bapartment fires?\b/i,
  /\bpileups?\b/i,
  /\bweather crash(?:es)?\b/i,
  /\broad closures?\b/i,
];

const EXCLUDED_TOPIC_PATTERNS = [
  // Politics
  /\b(election|elections|senate|senator|congress|congressional|democrat|democrats|democratic|republican|republicans|gop|white house|presidential|campaign|ballot|voters?|legislation|tariffs?|impeach(?:ment)?|caucus|governor|mayor|parliament|veto)\b/i,
  // Business / Finance
  /\b(stocks?|wall street|nasdaq|dow jones|earnings|quarterly|revenue|profits?|ipo|merger|acquisition|ceo|cfo|shareholders?|dividend|crypto|bitcoin|blockchain|startup|layoffs?|inflation|interest rates?|market rally)\b/i,
  // Tech
  /\b(ai|artificial intelligence|chatgpt|openai|iphone|android|apple|google|microsoft|meta|nvidia|tesla|cybersecurity|ransomware|software|hardware|smartphone|data breach|semiconductors?|chipmakers?|tech giant)\b/i,
  // Sports
  /\b(nfl|nba|mlb|nhl|mls|ncaa|ufc|pga|fifa|olympics|super bowl|world series|playoffs?|championship|tournament|quarterback|touchdown|home run|hat trick|slam dunk|roster|draft pick|free agent|halftime|overtime|scoreboard|football|basketball|baseball|hockey|soccer|tennis|golf|esports)\b/i,
];

const EXCLUDED_URL_SEGMENT = /\/(politics|business|finance|markets|tech|technology|sports|nfl|nba|mlb|nhl)\//i;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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

function resolveStateMeta(state) {
  const clean = sanitizeTerm(state);
  if (!clean) return { fullName: '', abbr: '' };
  const upper = clean.toUpperCase();
  if (upper === 'DC' || /^district of columbia$/i.test(clean)) {
    return { fullName: 'District of Columbia', abbr: 'DC' };
  }
  if (US_STATE_NAMES[upper]) {
    return { fullName: US_STATE_NAMES[upper], abbr: upper };
  }
  return {
    fullName: clean,
    abbr: STATE_NAME_TO_CODE[clean.toLowerCase()] || '',
  };
}

function formatGdeltTerm(term) {
  return /\s/.test(term) ? `"${term}"` : term;
}

export function buildGdeltQuery(city, state) {
  const cleanCity = sanitizeTerm(city);
  const { fullName: fullState } = resolveStateMeta(state);

  let locationClause = formatGdeltTerm(cleanCity);
  if (fullState && fullState.toLowerCase() !== cleanCity.toLowerCase()) {
    locationClause = `(${formatGdeltTerm(cleanCity)} OR ${formatGdeltTerm(fullState)})`;
  }

  const hazardTerms =
    '(snow OR snowstorm OR blizzard OR "ice storm" OR "icy road" OR "freezing rain" OR "winter storm" OR "extreme cold" OR hypothermia OR "carbon monoxide" OR "power outage" OR "house fire" OR "apartment fire" OR pileup OR "weather crash" OR "road closure")';

  return `${locationClause} ${hazardTerms} sourcelang:english sourcecountry:US`;
}

export function matchesWinterEmergencyHeadline(title) {
  const text = String(title || '');
  return WINTER_EMERGENCY_PATTERNS.some((pattern) => pattern.test(text));
}

export function isExcludedTopic(title, url) {
  const text = String(title || '');
  if (EXCLUDED_URL_SEGMENT.test(String(url || ''))) {
    return true;
  }
  return EXCLUDED_TOPIC_PATTERNS.some((pattern) => pattern.test(text));
}

export function matchesLocationInHeadlineOrSource(title, sourceDomain, city, state) {
  const cleanCity = sanitizeTerm(city);
  const { fullName: fullState, abbr } = resolveStateMeta(state);
  const headline = String(title || '');
  const domain = String(sourceDomain || '').toLowerCase();
  const compactDomain = domain.replace(/[^a-z0-9]/g, '');

  if (cleanCity) {
    const cityRegex = new RegExp(`\\b${escapeRegex(cleanCity)}\\b`, 'i');
    if (cityRegex.test(headline)) return true;

    const compactCity = cleanCity.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (compactCity.length >= 4 && compactDomain.includes(compactCity)) return true;
  }

  if (fullState) {
    const stateRegex = new RegExp(`\\b${escapeRegex(fullState)}\\b`, 'i');
    if (stateRegex.test(headline)) return true;

    const compactState = fullState.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (compactState.length >= 4 && compactDomain.includes(compactState)) return true;
  }

  if (abbr) {
    // Match uppercase 2-letter state abbreviation as a whole word (e.g., "Chicago, IL" or "D.C." / "DC")
    const abbrRegex =
      abbr === 'DC' ? /\bD\.?C\.?\b/ : new RegExp(`\\b${escapeRegex(abbr)}\\b`);
    if (abbrRegex.test(headline)) return true;
  }

  return false;
}

export function filterAndDeduplicateArticles(rawArticles, city, state) {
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

    const source = String(article?.domain || parsedUrl.hostname.replace(/^www\./, '')).trim();

    if (!matchesWinterEmergencyHeadline(title)) continue;
    if (!matchesLocationInHeadlineOrSource(title, source, city, state)) continue;
    if (isExcludedTopic(title, url)) continue;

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
      source,
      url,
      seenAt: parseGdeltDate(article?.seendate),
    });

    if (stories.length >= 8) break;
  }

  return stories;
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
      maxrecords: '100',
      format: 'json',
      sort: 'DateDesc',
      timespan: '72h',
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
    const stories = filterAndDeduplicateArticles(rawArticles, city, state);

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
