import { ExternalLink, Navigation, Route, X } from 'lucide-react';

export default function RoutePlannerPanel({
  routePlan,
  isActive,
  onGenerate,
  onClear,
  onFocusStop,
}) {
  if (!isActive || !routePlan || routePlan.stops.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-sky-500/60 bg-sky-500/10 p-4">
        <div className="space-y-0.5">
          <p className="flex items-center gap-2 text-base font-extrabold text-ink">
            <Route className="h-5 w-5 text-sky-link" aria-hidden="true" />
            <span>5-Stop Route Planner</span>
          </p>
          <p className="text-sm text-ink-muted">
            Automatically optimizes the top 5 highest-priority unresolved stops into the shortest driving loop.
          </p>
        </div>
        <button
          type="button"
          onClick={onGenerate}
          className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          <span>Plan 5 stops</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border-2 border-amber-500/80 bg-amber-500/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 text-base font-extrabold text-ink">
            <Route className="h-5 w-5 text-accent-text" aria-hidden="true" />
            <span>Optimized {routePlan.stops.length}-Stop Route</span>
          </p>
          <p className="text-sm font-bold text-ink-muted">
            {routePlan.totalKm} km ({routePlan.totalMiles} mi) · ~{routePlan.estimatedMinutes} min incl. doorstep checks
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {routePlan.googleMapsUrl && (
            <a
              href={routePlan.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>Open in Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={onClear}
            className="wc-btn inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-edge bg-surface px-3 py-1.5 text-sm font-bold text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <ol className="space-y-2">
        {routePlan.stops.map((stop) => (
          <li key={stop.id}>
            <button
              type="button"
              onClick={() => onFocusStop?.(stop)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-edge-subtle bg-surface px-3.5 py-2.5 text-left hover:border-amber-500"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400 text-sm font-extrabold text-slate-950">
                  {stop.stopNumber}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-ink">{stop.name}</p>
                  <p className="truncate text-xs font-bold text-ink-muted">
                    {stop.addressLabel} · Score {stop.priorityScore}
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-xs font-extrabold text-sky-link">
                +{stop.legKm} km
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
