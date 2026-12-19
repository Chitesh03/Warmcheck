import { useState } from 'react';
import { CheckCircle2, PackagePlus, Plus } from 'lucide-react';
import { aggregateResourceRequests, updateResourceItem } from '../services/features';

export default function ResourceRequestsPanel({ residents = [] }) {
  const [tick, setTick] = useState(0);
  const resources = aggregateResourceRequests(residents);
  void tick;

  function handleBump(id, field, delta) {
    const target = resources.find((r) => r.id === id);
    if (!target) return;
    const nextVal = Math.max(0, (Number(target[field]) || 0) + delta);
    updateResourceItem(id, { [field]: nextVal });
    setTick((t) => t + 1);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-xl font-extrabold text-ink">
            Community Resource Requests
          </h3>
          <p className="text-sm text-ink-muted">
            Live totals aggregated from resident help tags, heating status, and Fire Mode ride requests.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {resources.map((item) => (
          <div
            key={item.id}
            className={`rounded-2xl border-2 p-4 space-y-3 ${
              item.homesNeed > 0
                ? 'border-amber-500/80 bg-surface'
                : 'border-edge-subtle bg-canvas'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-base font-extrabold text-ink">
                  <span className="mr-1.5" aria-hidden="true">{item.emoji}</span>
                  {item.label}
                </p>
                <p className="mt-0.5 text-sm font-bold text-accent-text">
                  {item.homesNeed > 0
                    ? `${item.homesNeed} ${item.homesNeed === 1 ? 'home needs' : 'homes need'} ${item.label.toLowerCase()}`
                    : 'All current requests covered'}
                </p>
              </div>
              <span className="rounded-lg border border-edge bg-canvas px-2.5 py-1 text-xs font-extrabold text-ink">
                Pledged: {item.pledged}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleBump(item.id, 'extraNeeded', 1)}
                className="wc-btn inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-edge bg-canvas px-3 py-1 text-xs font-extrabold text-ink hover:border-amber-500"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Need +1</span>
              </button>
              <button
                type="button"
                onClick={() => handleBump(item.id, 'pledged', 1)}
                className="wc-btn inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-sky-500/70 bg-sky-500/10 px-3 py-1 text-xs font-extrabold text-ink hover:bg-sky-500/20"
              >
                <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pledge +1</span>
              </button>
              <button
                type="button"
                disabled={item.homesNeed === 0}
                onClick={() => handleBump(item.id, 'fulfilled', 1)}
                className="wc-btn inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Deliver 1</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
