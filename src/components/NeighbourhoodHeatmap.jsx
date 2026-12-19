import { useMemo } from 'react';
import { Circle, MapContainer, Popup, TileLayer } from 'react-leaflet';
import { Flame, MapPin } from 'lucide-react';
import { buildNeighbourhoodHeatmap } from '../utils/geo';

function getToneStyles(tone) {
  if (tone === 'critical') {
    return {
      bar: 'bg-red-500',
      badge: 'bg-red-600 text-white',
      color: '#ef4444',
      label: 'Needs attention',
    };
  }
  if (tone === 'warning') {
    return {
      bar: 'bg-amber-400',
      badge: 'bg-amber-400 text-slate-950',
      color: '#f59e0b',
      label: 'Monitoring',
    };
  }
  return {
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-500 text-slate-950',
    color: '#10b981',
    label: 'Covered',
  };
}

export default function NeighbourhoodHeatmap({ residents = [], center, emergencyMode = 'winter' }) {
  const safeCenter = center || { lat: 41.8781, lng: -87.6298 };
  const buckets = useMemo(
    () => buildNeighbourhoodHeatmap(residents, safeCenter),
    [residents, safeCenter]
  );

  if (buckets.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-edge bg-canvas p-6 text-center text-base font-bold text-ink-muted">
        No check-in data yet. Load the sample neighborhood or register residents to view the heatmap.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl border-2 border-edge bg-canvas">
        <MapContainer
          center={[safeCenter.lat, safeCenter.lng]}
          zoom={12}
          scrollWheelZoom={false}
          className="h-[300px] w-full sm:h-[360px]"
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            className="osm-base-tiles"
          />
          {buckets.map((b) => {
            const style = getToneStyles(b.tone);
            const radiusMeters = Math.max(380, Math.min(1100, b.total * 190));
            return (
              <Circle
                key={b.area}
                center={[b.lat, b.lng]}
                radius={radiusMeters}
                pathOptions={{
                  color: style.color,
                  fillColor: style.color,
                  fillOpacity: 0.32,
                  weight: 2.5,
                }}
              >
                <Popup>
                  <div className="space-y-1 text-slate-900">
                    <p className="text-sm font-extrabold">{b.area}</p>
                    <p className="text-xs font-bold">
                      {b.checkedIn}/{b.total} checked in ({b.checkedRatio}%)
                    </p>
                    {b.needsHelp > 0 && (
                      <p className="text-xs font-bold text-red-700">
                        {b.needsHelp} need help
                      </p>
                    )}
                    {b.overdue > 0 && (
                      <p className="text-xs font-bold text-amber-800">
                        {b.overdue} overdue/missed
                      </p>
                    )}
                  </div>
                </Popup>
              </Circle>
            );
          })}
        </MapContainer>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {buckets.map((b) => {
          const style = getToneStyles(b.tone);
          return (
            <div
              key={b.area}
              className="rounded-2xl border-2 border-edge-subtle bg-canvas p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-accent-text shrink-0" aria-hidden="true" />
                  <span className="font-display text-lg font-extrabold text-ink">{b.area}</span>
                </div>
                <span className={`rounded-lg px-2.5 py-0.5 text-xs font-extrabold ${style.badge}`}>
                  {b.checkedIn}/{b.total} checked in ({b.checkedRatio}%)
                </span>
              </div>

              <div className="h-3 w-full overflow-hidden rounded-full bg-surface border border-edge-subtle">
                <div className={`h-full ${style.bar} transition-all`} style={{ width: `${b.checkedRatio}%` }} />
              </div>

              <div className="flex flex-wrap gap-2 text-xs font-bold text-ink-muted">
                <span>🟢 Safe: {b.safe}</span>
                <span>🔴 Need help: {b.needsHelp}</span>
                <span>🟡 Overdue: {b.overdue}</span>
                {emergencyMode === 'fire' && (
                  <span className="inline-flex items-center gap-1 text-orange-400">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    Evac {b.evacuated} · Here {b.stillHere} · Ride {b.needRide}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
