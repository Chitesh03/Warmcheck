const CACHE_TTL_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;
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

const WINTER_EMERGENCY_PATTERNS = [
  /\bsnow\b/i,
  /\bblizzards?\b/i,
  /\bwinter storms?\b/i,
  /\bice storms?\b/i,
  /\bpower outages?\b/i,
  /\bhouse fires?\b/i,
  /\bpileups?\b/i,
  /\bcarbon monoxide\b/i,
];

const EXCLUDED_TOPIC_PATTERNS = [
  /\b(election|elections|senate|senator|congress|congressional|democrat|democrats|democratic|republican|republicans|gop|white house|presidential|campaign|ballot|voters?|legislation|tariffs?|impeach(?:ment)?|caucus|parliament|veto)\b/i,
  /\b(stocks?|wall street|nasdaq|dow jones|earnings|quarterly|revenue|profits?|ipo|merger|acquisition|ceo|cfo|shareholders?|dividend|crypto|bitcoin|blockchain|startup|layoffs?|inflation|interest rates?|market rally)\b/i,
  /\b(ai|artificial intelligence|chatgpt|openai|iphone|android|apple|google|microsoft|meta|nvidia|tesla|cybersecurity|ransomware|software|hardware|smartphone|data breach|semiconductors?|chipmakers?|tech giant)\b/i,
  /\b(nfl|nba|mlb|nhl|mls|ncaa|ufc|pga|fifa|olympics|super bowl|world series|playoffs?|championship|tournament|quarterback|touchdown|home run|hat trick|slam dunk|roster|draft pick|free agent|halftime|overtime|scoreboard)\b/i,
];

function decodeXmlEntities(text) {
  return String(text || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .trim();
}

function extractTagValue(itemXml, tagName) {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = itemXml.match(regex);
  return match ? decodeXmlEntities(match[1]) : '';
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

function expandState(state) {
  const clean = sanitizeTerm(state);
  if (!clean) return '';
  const upper = clean.toUpperCase();
  if (upper === 'DC') return 'DC';
  return US_STATE_NAMES[upper] || clean;
}

export function buildGoogleNewsQuery(city, state) {
  const cleanCity = sanitizeTerm(city);
  const fullState = expandState(state);
  const locationParts = [`"${cleanCity}"`];

  if (fullState && fullState.toLowerCase() !== cleanCity.toLowerCase()) {
    locationParts.push(`"${fullState}"`);
  }

  const hazardTerms =
    '(snow OR blizzard OR "winter storm" OR "ice storm" OR "power outage" OR "house fire" OR pileup OR "carbon monoxide")';

  return `${locationParts.join(' ')} ${hazardTerms} when:3d`;
}

export function matchesWinterEmergencyHeadline(title) {
  const text = String(title || '');
  return WINTER_EMERGENCY_PATTERNS.some((pattern) => pattern.test(text));
}

export function isExcludedTopic(title) {
  const text = String(title || '');
  return EXCLUDED_TOPIC_PATTERNS.some((pattern) => pattern.test(text));
}

export function parseGoogleNewsRss(xmlText) {
  const itemMatches = String(xmlText || '').match(/<item>[\s\S]*?<\/item>/gi) || [];
  const parsedItems = [];

  for (const itemXml of itemMatches) {
    const rawTitle = extractTagValue(itemXml, 'title');
    const url = extractTagValue(itemXml, 'link');
    const pubDate = extractTagValue(itemXml, 'pubDate');
    const sourceTag = extractTagValue(itemXml, 'source');

    if (!rawTitle || !url) continue;

    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      continue;
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      continue;
    }

    let title = rawTitle;
    let source = sourceTag;

    if (!source) {
      const suffixMatch = rawTitle.match(/^(.*)\s+-\s+([^-]+)$/);
      if (suffixMatch) {
        title = suffixMatch[1].trim();
        source = suffixMatch[2].trim();
      } else {
        source = parsedUrl.hostname.replace(/^www\./, '');
      }
    } else {
      const suffix = ` - ${source}`;
      if (title.endsWith(suffix)) {
        title = title.slice(0, -suffix.length).trim();
      }
    }

    const publishedDate = pubDate ? new Date(pubDate) : null;
    const publishedMs =
      publishedDate && !Number.isNaN(publishedDate.getTime()) ? publishedDate.getTime() : 0;

    parsedItems.push({
      title,
      source,
      url,
      seenAt: publishedMs ? new Date(publishedMs).toISOString() : null,
      publishedMs,
    });
  }

  // Sort newest first
  parsedItems.sort((a, b) => b.publishedMs - a.publishedMs);

  const seenUrls = new Set();
  const seenTitles = new Set();
  const stories = [];

  for (const item of parsedItems) {
    if (!matchesWinterEmergencyHeadline(item.title)) continue;
    if (isExcludedTopic(item.title)) continue;

    const urlKey = normalizeUrlKey(item.url);
    const titleKey = normalizeTitleKey(item.title);
    if (seenUrls.has(urlKey) || (titleKey && seenTitles.has(titleKey))) {
      continue;
    }

    seenUrls.add(urlKey);
    if (titleKey) seenTitles.add(titleKey);

    stories.push({
      id: urlKey,
      title: item.title,
      source: item.source,
      url: item.url,
      seenAt: item.seenAt,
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

  const q = buildGoogleNewsQuery(city, state);
  const rssUrl =
    'https://news.google.com/rss/search?' +
    new URLSearchParams({
      q,
      hl: 'en-US',
      gl: 'US',
      ceid: 'US:en',
    }).toString();

  try {
    const response = await fetch(rssUrl, {
      headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      console.error(`[api/news] Google News RSS failed with status ${response.status} for "${q}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).json({ error: `Google News returned status ${response.status}.` });
      return;
    }

    const xmlText = await response.text();
    if (!xmlText.includes('<rss') && !xmlText.includes('<channel')) {
      console.error('[api/news] Google News RSS returned unexpected non-RSS payload');
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).json({ error: 'Google News returned an unexpected response.' });
      return;
    }

    const stories = parseGoogleNewsRss(xmlText);
    const payload = {
      city,
      state,
      stories,
      fetchedAt: new Date().toISOString(),
    };

    memoryCache.set(cacheKey, { storedAt: Date.now(), payload });
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=60');
    res.status(200).json(payload);
  } catch (error) {
    console.error('[api/news] Google News RSS request failed:', error?.message || error);
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Unable to reach Google News RSS.' });
  }
}
