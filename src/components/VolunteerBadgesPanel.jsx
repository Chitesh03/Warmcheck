import { Award, Flame, ShieldCheck } from 'lucide-react';
import { computeVolunteerBadges, getVolunteerStats } from '../services/features';

export default function VolunteerBadgesPanel({ volunteerKey, verified = false, residents = [] }) {
  const rawStats = getVolunteerStats(volunteerKey);
  const stats = { ...rawStats, verified };
  const badges = computeVolunteerBadges(stats, residents);
  const earnedCount = badges.filter((b) => b.earned).length;
  const resolvedCount = Math.max(
    stats.resolvedCount || 0,
    residents.filter((r) => r.volunteerStatus === 'resolved').length
  );
  const streak = Math.max(stats.streakDays || 0, resolvedCount > 0 ? 1 : 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border-2 border-amber-500/70 bg-amber-500/10 p-4">
          <div className="flex items-center justify-between text-sm font-bold text-ink-muted">
            <span>Active Streak</span>
            <Flame className="h-5 w-5 text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-1 font-display text-3xl font-extrabold text-ink">
            {streak} {streak === 1 ? 'day' : 'days'}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-emerald-500/70 bg-emerald-500/10 p-4">
          <div className="flex items-center justify-between text-sm font-bold text-ink-muted">
            <span>Badges Earned</span>
            <Award className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-1 font-display text-3xl font-extrabold text-ink">
            {earnedCount} / {badges.length}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-sky-500/70 bg-sky-500/10 p-4">
          <div className="flex items-center justify-between text-sm font-bold text-ink-muted">
            <span>Resolved Homes</span>
            <ShieldCheck className="h-5 w-5 text-sky-link" aria-hidden="true" />
          </div>
          <p className="mt-1 font-display text-3xl font-extrabold text-ink">{resolvedCount}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {badges.map((badge) => (
          <div
            key={badge.id}
            className={`rounded-2xl border-2 p-4 transition ${
              badge.earned
                ? 'border-amber-500 bg-surface shadow-porch'
                : 'border-edge-subtle bg-canvas opacity-65'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-3xl" aria-hidden="true">{badge.icon}</span>
              <span
                className={`rounded-lg px-2 py-0.5 text-xs font-extrabold ${
                  badge.earned ? 'bg-emerald-500 text-slate-950' : 'bg-surface border border-edge text-ink-muted'
                }`}
              >
                {badge.earned ? 'Earned' : 'Locked'}
              </span>
            </div>
            <p className="mt-2 text-base font-extrabold text-ink">{badge.title}</p>
            <p className="text-sm text-ink-muted">{badge.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
