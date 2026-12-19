function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildVoiceResponse(digit) {
  const d = String(digit || '').trim();
  if (d === '1') {
    return {
      action: 'ok',
      message: 'Thank you. You are marked safe on WarmCheck for the next 24 hours. Stay warm and goodbye.',
      twiml: `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="alice">Thank you. You are marked safe on WarmCheck for the next 24 hours. Stay warm and goodbye.</Say></Response>`,
    };
  }
  if (d === '2') {
    return {
      action: 'help',
      message: 'Your help request has been logged. A local volunteer will follow up shortly. If this is an emergency, hang up and dial 9 1 1.',
      twiml: `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="alice">Your help request has been logged. A local volunteer will follow up shortly. If this is a life-threatening emergency, please hang up and dial 9 1 1 immediately.</Say></Response>`,
    };
  }
  if (d === '3') {
    return {
      action: 'evacuated',
      message: 'Marked evacuated under Fire Mode. Stay safe.',
      twiml: `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="alice">You have been marked evacuated under Fire Mode. Stay safe.</Say></Response>`,
    };
  }
  if (d === '9') {
    return {
      action: 'call_911',
      message: 'For life-threatening emergencies, please hang up and dial 9 1 1 immediately.',
      twiml: `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="alice">For life-threatening emergencies, please hang up and dial 9 1 1 immediately.</Say></Response>`,
    };
  }
  return {
    action: 'prompt',
    message:
      'Hello, this is WarmCheck. Press 1 if you are warm and safe. Press 2 if you need help from a volunteer. Press 3 if you have evacuated. Press 9 for emergency instructions.',
    twiml: `<?xml version="1.0" encoding="UTF-8"?><Response><Gather numDigits="1" action="/api/voice" method="POST" timeout="10"><Say voice="alice">Hello, this is WarmCheck. Press 1 if you are warm and safe. Press 2 if you need help from a volunteer. Press 3 if you have evacuated. Press 9 for emergency instructions.</Say></Gather><Say voice="alice">We did not receive a response. Goodbye.</Say></Response>`,
  };
}

export default async function handler(req, res) {
  const reqUrl = new URL(req.url || '/api/voice', 'http://localhost');
  const digit = String(req.body?.Digits ?? req.query?.digit ?? reqUrl.searchParams.get('digit') ?? '').trim();
  const result = buildVoiceResponse(digit);

  if (
    String(req.headers?.accept || '').includes('application/json') ||
    reqUrl.searchParams.get('format') === 'json'
  ) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(200).json({ ...result, timestamp: new Date().toISOString() });
    return;
  }

  res.setHeader('Content-Type', 'text/xml; charset=utf-8');
  if (typeof res.send === 'function') {
    res.status(200).send(result.twiml);
  } else {
    res.statusCode = 200;
    res.end?.(result.twiml);
  }
}
