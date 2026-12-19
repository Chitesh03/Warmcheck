export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function haversineMiles(lat1, lng1, lat2, lng2) {
  return Math.round(haversineKm(lat1, lng1, lat2, lng2) * 0.621371 * 10) / 10;
}

export function roundCoordsApprox(lat, lng) {
  // Rounds to ~0.01 deg (~1.1 km) so unverified volunteers cannot pinpoint an exact house
  return {
    lat: Math.round(Number(lat) * 100) / 100,
    lng: Math.round(Number(lng) * 100) / 100,
  };
}

export function planFiveStopRoute(origin, candidates = [], maxStops = 5) {
  if (!origin || !Array.isArray(candidates) || candidates.length === 0) {
    return {
      stops: [],
      totalKm: 0,
      totalMiles: 0,
      estimatedMinutes: 0,
      googleMapsUrl: '',
    };
  }

  const remaining = candidates
    .filter((c) => typeof c.lat === 'number' && typeof c.lng === 'number')
    .slice(0, Math.max(maxStops, candidates.length));

  const stops = [];
  let curLat = Number(origin.lat);
  let curLng = Number(origin.lng);
  let totalKm = 0;

  while (stops.length < maxStops && remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const dist = haversineKm(curLat, curLng, remaining[i].lat, remaining[i].lng);
      // Slight priority tie-breaker for higher urgency homes
      const weighted = dist - Math.min(0.6, (remaining[i].priorityScore || 0) * 0.05);
      if (weighted < bestDist) {
        bestDist = weighted;
        bestIdx = i;
      }
    }

    const picked = remaining.splice(bestIdx, 1)[0];
    const legKm = haversineKm(curLat, curLng, picked.lat, picked.lng);
    totalKm += legKm;
    stops.push({
      ...picked,
      stopNumber: stops.length + 1,
      legKm: Math.round(legKm * 10) / 10,
      legMiles: Math.round(legKm * 0.621371 * 10) / 10,
    });
    curLat = picked.lat;
    curLng = picked.lng;
  }

  const totalRoundedKm = Math.round(totalKm * 10) / 10;
  const totalMiles = Math.round(totalKm * 0.621371 * 10) / 10;
  // Estimate 3 min/km urban driving + 6 min per doorstep wellness check
  const estimatedMinutes = Math.max(5, Math.round(totalKm * 3 + stops.length * 6));

  let googleMapsUrl = '';
  if (stops.length > 0) {
    const dest = stops[stops.length - 1];
    const waypoints = stops
      .slice(0, -1)
      .map((s) => `${s.lat},${s.lng}`)
      .join('|');
    const params = new URLSearchParams({
      api: '1',
      origin: `${origin.lat},${origin.lng}`,
      destination: `${dest.lat},${dest.lng}`,
      travelmode: 'driving',
    });
    if (waypoints) params.set('waypoints', waypoints);
    googleMapsUrl = `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  return {
    stops,
    totalKm: totalRoundedKm,
    totalMiles,
    estimatedMinutes,
    googleMapsUrl,
  };
}

export function buildNeighbourhoodHeatmap(residents = [], fallbackCenter = { lat: 41.8781, lng: -87.6298 }) {
  const byArea = new Map();

  for (const r of residents) {
    const area = String(r.area || 'Unknown').trim() || 'Unknown';
    if (!byArea.has(area)) {
      byArea.set(area, {
        area,
        total: 0,
        checkedIn: 0,
        needsHelp: 0,
        overdue: 0,
        safe: 0,
        evacuated: 0,
        stillHere: 0,
        needRide: 0,
        latSum: 0,
        lngSum: 0,
        coordCount: 0,
      });
    }
    const bucket = byArea.get(area);
    bucket.total += 1;

    const statusKey = r.statusDisplay?.key || r.status;
    if (statusKey === 'safe' || r.status === 'safe') {
      bucket.checkedIn += 1;
      bucket.safe += 1;
    } else if (statusKey === 'needs_help' || r.status === 'needs_help') {
      bucket.needsHelp += 1;
      bucket.checkedIn += 1;
    } else if (statusKey === 'missed' || statusKey === 'overdue') {
      bucket.overdue += 1;
    }

    if (r.fireStatus === 'evacuated') bucket.evacuated += 1;
    if (r.fireStatus === 'still_here') bucket.stillHere += 1;
    if (r.fireStatus === 'need_ride') bucket.needRide += 1;

    const lat = r.helpRequest?.lat ?? r.lat;
    const lng = r.helpRequest?.lng ?? r.lng;
    if (typeof lat === 'number' && typeof lng === 'number') {
      bucket.latSum += lat;
      bucket.lngSum += lng;
      bucket.coordCount += 1;
    }
  }

  return Array.from(byArea.values())
    .map((b) => {
      const checkedRatio = b.total > 0 ? Math.round((b.checkedIn / b.total) * 100) : 0;
      const lat = b.coordCount > 0 ? b.latSum / b.coordCount : fallbackCenter.lat;
      const lng = b.coordCount > 0 ? b.lngSum / b.coordCount : fallbackCenter.lng;
      let tone = 'good';
      if (b.needsHelp > 0 || b.overdue >= Math.ceil(b.total * 0.4) || checkedRatio < 50) {
        tone = 'critical';
      } else if (checkedRatio < 80 || b.overdue > 0) {
        tone = 'warning';
      }
      return {
        ...b,
        checkedRatio,
        lat,
        lng,
        tone,
      };
    })
    .sort((a, b) => b.needsHelp - a.needsHelp || a.checkedRatio - b.checkedRatio);
}
