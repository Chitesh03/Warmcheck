import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Wrench, AlertTriangle } from 'lucide-react';
import { getResidents } from '../services/data';
import { formatLocationDateTime } from '../utils/formatTime';

export default function ComingSoonPage({ title, description, showHelpRequests = false, location }) {
  const [helpCases, setHelpCases] = useState([]);

  useEffect(() => {
    if (!showHelpRequests) return undefined;
    let active = true;
    getResidents().then((residents) => {
      if (!active) return;
      setHelpCases(residents.filter((r) => r.status === 'needs_help'));
    });
    return () => {
      active = false;
    };
  }, [showHelpRequests]);

  return (
    <section className="wc-card-enter wc-surface-card mx-auto max-w-2xl space-y-6 rounded-2xl border-2 border-edge bg-surface p-6 sm:p-8">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/60 bg-amber-500/15 px-3.5 py-1.5 text-sm font-bold text-accent-text">
          <Wrench className="h-4 w-4" aria-hidden="true" />
          <span>Next Build Phase</span>
        </div>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-ink sm:text-3xl">{title}</h1>
        <p className="mt-3 text-base text-ink-muted">{description}</p>
      </div>

      {showHelpRequests && helpCases.length > 0 && (
        <div className="space-y-3 border-t border-edge-subtle pt-5">
          <h2 className="font-display text-xl font-bold text-ink">
            Active Needs-Help Requests ({helpCases.length})
          </h2>
          <ul className="space-y-3">
            {helpCases.map((person) => (
              <li
                key={person.id}
                className="rounded-xl border border-edge bg-surface-alt p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-lg font-extrabold text-ink">
                    {person.name} · {person.area}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1 text-sm font-extrabold text-white">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    Needs Help
                  </span>
                </div>
                {person.helpRequest?.choices?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {person.helpRequest.choices.map((choice) => (
                      <span
                        key={choice}
                        className="rounded-lg border border-edge bg-surface px-2.5 py-1 text-sm font-bold text-ink"
                      >
                        {choice}
                      </span>
                    ))}
                  </div>
                )}
                {person.helpRequest?.otherText && (
                  <p className="text-base text-ink">Note: {person.helpRequest.otherText}</p>
                )}
                {person.helpRequest?.requestedAt && (
                  <p className="text-sm font-bold text-ink-muted">
                    Requested:{' '}
                    {formatLocationDateTime(person.helpRequest.requestedAt, location?.timezone)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <Link
          to="/"
          className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-base font-extrabold text-slate-950 hover:bg-amber-300"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </div>
    </section>
  );
}
