function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function parseSmsCommand(rawBody) {
  const clean = String(rawBody || '').trim().toUpperCase();
  if (!clean) {
    return {
      action: 'unknown',
      status: null,
      fireStatus: null,
      choices: [],
      reply:
        'WarmCheck SMS: Reply OK (safe), HELP (needs help), HEAT (no heat), MEDS (medication), FOOD (food), STUCK (stuck), POWER (power out), EVAC (evacuated), STILL (still here), or RIDE (need ride). For emergencies call 911.',
    };
  }

  if (/\b(OK|SAFE|GOOD|FINE|YES|1)\b/.test(clean)) {
    return {
      action: 'ok',
      status: 'safe',
      fireStatus: null,
      choices: [],
      reply: 'WarmCheck: Got it — you are marked SAFE for the next 24 hours. Reply HELP anytime if you need assistance.',
    };
  }

  if (/\b(EVAC|EVACUATED|LEFT)\b/.test(clean)) {
    return {
      action: 'fire',
      status: 'safe',
      fireStatus: 'evacuated',
      choices: [],
      reply: 'WarmCheck Fire Mode: Marked EVACUATED. Stay safe and reply RIDE if you need transport.',
    };
  }

  if (/\b(STILL|HOME|HERE|STAYING)\b/.test(clean)) {
    return {
      action: 'fire',
      status: 'due',
      fireStatus: 'still_here',
      choices: [],
      reply: 'WarmCheck Fire Mode: Marked STILL HERE. Volunteers are monitoring. Call 911 if in immediate danger or reply RIDE to evacuate.',
    };
  }

  if (/\b(RIDE|CAR|TRANSPORT|PICKUP)\b/.test(clean)) {
    return {
      action: 'help',
      status: 'needs_help',
      fireStatus: 'need_ride',
      choices: ['Stuck'],
      reply: 'WarmCheck: Ride request logged! A volunteer will reach out. Call 911 for immediate danger.',
    };
  }

  const choices = [];
  if (/\b(HEAT|COLD|FURNACE|NO HEAT)\b/.test(clean)) choices.push('No heat');
  if (/\b(MED|MEDS|MEDICATION|OXYGEN|INSULIN)\b/.test(clean)) choices.push('Medication');
  if (/\b(FOOD|WATER|HUNGRY|GROCERIES)\b/.test(clean)) choices.push('Food');
  if (/\b(STUCK|TRAPPED|SNOWED)\b/.test(clean)) choices.push('Stuck');
  if (/\b(POWER|OUTAGE|ELECTRIC|BLACKOUT)\b/.test(clean)) choices.push('Power out');

  if (/\b(HELP|SOS|URGENT|2)\b/.test(clean) || choices.length > 0) {
    const label = choices.length > 0 ? choices.join(', ') : 'General assistance';
    return {
      action: 'help',
      status: 'needs_help',
      fireStatus: null,
      choices: choices.length > 0 ? choices : ['Something else'],
      reply: `WarmCheck ALERT: Help request logged (${label}). A verified volunteer is being alerted. For life-threatening emergencies, call 911 immediately.`,
    };
  }

  return {
    action: 'unknown',
    status: null,
    fireStatus: null,
    choices: [],
    reply:
      'WarmCheck: Reply OK, HELP, HEAT, MEDS, FOOD, STUCK, POWER, EVAC, STILL, or RIDE. Call 911 for life-threatening emergencies.',
  };
}

async function readBodyParams(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return new Promise((resolve) => {
    let raw = '';
    req.on?.('data', (chunk) => {
      raw += chunk;
    });
    req.on?.('end', () => {
      const trimmed = raw.trim();
      if (!trimmed) return resolve({});
      if (trimmed.startsWith('{')) {
        try {
          return resolve(JSON.parse(trimmed));
        } catch {
          return resolve({});
        }
      }
      const params = new URLSearchParams(trimmed);
      return resolve(Object.fromEntries(params.entries()));
    });
    req.on?.('error', () => resolve({}));
  });
}

export default async function handler(req, res) {
  const reqUrl = new URL(req.url || '/api/sms', 'http://localhost');
  const method = String(req.method || 'GET').toUpperCase();

  const body = method === 'POST' ? await readBodyParams(req) : {};
  const from = String(body.From ?? req.query?.from ?? reqUrl.searchParams.get('from') ?? 'unknown').trim();
  const messageBody = String(body.Body ?? req.query?.body ?? reqUrl.searchParams.get('body') ?? '').trim();
  const wantJson =
    String(req.headers?.accept || '').includes('application/json') ||
    reqUrl.searchParams.get('format') === 'json';

  const parsed = parseSmsCommand(messageBody);
  const payload = {
    from,
    receivedBody: messageBody,
    ...parsed,
    timestamp: new Date().toISOString(),
  };

  if (wantJson) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json(payload);
    return;
  }

  const twiml = `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(
    parsed.reply
  )}</Message></Response>`;
  res.setHeader('Content-Type', 'text/xml; charset=utf-8');
  if (typeof res.send === 'function') {
    res.status(200).send(twiml);
  } else {
    res.statusCode = 200;
    res.end?.(twiml);
  }
}
