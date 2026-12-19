import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Flame,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { getResidents } from '../services/data';
import { buildPostStormReport } from '../services/features';
import { t } from '../utils/i18n';

export default function ImpactPage({ location, theme, lang = 'en' }) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [liveReport, setLiveReport] = useState(null);

  const cityLabel = location?.displayName || location?.shortName || 'Your Community';
  const isLight = theme === 'light';

  useEffect(() => {
    // Load live stats gracefully when permitted (admin/volunteer or localStorage)
    getResidents()
      .then((list) => setLiveReport(buildPostStormReport(list)))
      .catch(() => {
        try {
          const raw = window.localStorage.getItem('warmcheck_residents_v1');
          const arr = raw ? JSON.parse(raw) : [];
          if (Array.isArray(arr) && arr.length > 0) {
            setLiveReport(buildPostStormReport(arr));
          }
        } catch {
          // Leave null to display illustrative benchmarks labeled clearly
        }
      });
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') setSlideIdx((p) => Math.min(3, p + 1));
      if (e.key === 'ArrowLeft') setSlideIdx((p) => Math.max(0, p - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const slides = [
    {
      id: 'problem',
      kicker: 'Slide 1 · The Problem',
      title: 'When the grid fails, vulnerable neighbors go invisible.',
      body: 'Older adults, residents on powered medical devices (oxygen concentrators, CPAP), and non-English-speaking households face the highest risk during extreme cold snaps and wildfires.',
      cards: [
        { stat: '1 in 4', label: 'Older adults live alone and lack immediate neighbor check-ins during outages' },
        { stat: 'Hours', label: 'Delay before 911 wellness checks reach residents who cannot use complex apps' },
        { stat: 'Zero', label: 'Unified tools connecting NWS alerts, buddies, verified volunteers & warming centres' },
      ],
    },
    {
      id: 'solution',
      kicker: 'Slide 2 · The Solution',
      title: 'WarmCheck: Prepare · Manage · Respond · Trust',
      body: 'One offline-ready community network designed for seniors, families, volunteers, and city coordinators across winter storms and wildfire evacuations.',
      cards: [
        { stat: '🟦 Prepare', label: 'Readiness quiz → personal checklist, 8-day forecast, live radar, NWS alerts & warming centres map' },
        { stat: '🟨 Manage', label: '1-tap OK/Help, needs tags, pets & oxygen priority, buddy pings, Senior/Voice/SMS modes, 4 languages' },
        { stat: '🟥 Respond', label: 'Priority queue, 2 km filters, 5-stop route planner, heatmap, Fire mode, resources & post-storm reports' },
      ],
    },
    {
      id: 'impact',
      kicker: liveReport ? 'Slide 3 · Live Network Impact Stats' : 'Slide 3 · Impact Stats (Pilot Model)',
      title: liveReport
        ? `Live Snapshot — ${cityLabel}`
        : `Projected Pilot Impact — ${cityLabel}`,
      body: liveReport
        ? 'Real-time metrics computed directly from local WarmCheck resident check-ins and volunteer follow-ups.'
        : 'Illustrative city pilot targets (load sample neighborhood in City Admin to see live computed numbers).',
      cards: liveReport
        ? [
            { stat: `${liveReport.checkedIn} / ${liveReport.totalHomes}`, label: 'Households checked in during current cycle' },
            { stat: `${liveReport.escalatedCount}`, label: 'Escalated cases flagged & routed by priority score' },
            {
              stat: liveReport.avgResponseMinutes ? `${liveReport.avgResponseMinutes} min` : '—',
              label: 'Average volunteer follow-up response time',
            },
            { stat: `${liveReport.medicalHomes}`, label: 'Medical-equipment homes protected with priority jump' },
            { stat: `${liveReport.petHomes}`, label: 'Pet households flagged for shelter & rescue routing' },
            {
              stat: liveReport.reachedInTimePct !== null ? `${liveReport.reachedInTimePct}%` : `${liveReport.resolvedCount}`,
              label: liveReport.reachedInTimePct !== null ? 'Reported reached in time (post-storm debrief)' : 'Total cases marked resolved',
            },
          ]
        : [
            { stat: '47', label: 'Check-ins logged per storm event (pilot benchmark)' },
            { stat: '6', label: 'Escalated cases caught via 8 PM → 10 PM buddy → morning ladder' },
            { stat: '38 min', label: 'Avg volunteer doorstep response using 5-stop route planner' },
            { stat: '100%', label: 'Exact home addresses hidden from unverified volunteers' },
            { stat: '4', label: 'Languages supported (EN / ES / ZH / HI) + Senior & Voice modes' },
            { stat: 'Offline', label: 'Installable PWA + SMS ("OK"/"HELP") fallback when data drops' },
          ],
    },
    {
      id: 'trust',
      kicker: 'Slide 4 · Access, Privacy & Scale',
      title: 'Built for trust — accessible with or without smartphones.',
      body: 'WarmCheck pairs strict privacy gates with ultra-low-friction check-in channels so no neighbor is left behind.',
      cards: [
        { stat: '🔒 Privacy', label: 'Only City-Admin-verified volunteers unlock exact street addresses & emergency phones' },
        { stat: '📞 Equity', label: 'Senior one-button mode, Voice IVR ("Press 1 if OK"), SMS ("OK"/"HELP") & EN/ES/ZH/HI' },
        { stat: '🏙️ Ready', label: 'Printable post-storm reports, CSV exports & City Admin dashboard ready to deploy city-wide' },
      ],
    },
  ];

  const current = slides[slideIdx];

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-canvas p-6 sm:p-10'
          : 'mx-auto max-w-5xl space-y-5'
      }
    >
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
            <Flame className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-display text-lg font-extrabold text-ink">
            WarmCheck · {t(lang, 'impactSlide')} {slideIdx + 1} / {slides.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-sm font-bold text-ink hover:border-amber-500"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
                <span>Exit presentation</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
                <span>Full-screen slide</span>
              </>
            )}
          </button>
          {!isFullscreen && (
            <Link
              to="/"
              className="wc-btn inline-flex min-h-[44px] items-center rounded-xl border-2 border-edge bg-surface px-4 py-2 text-sm font-bold text-ink hover:border-amber-500"
            >
              {t(lang, 'navHome')}
            </Link>
          )}
        </div>
      </div>

      {/* Main Slide Canvas */}
      <article
        className={`wc-card-enter wc-surface-card flex flex-col justify-between rounded-3xl border-2 p-6 shadow-porch sm:p-12 ${
          isLight
            ? 'border-amber-600 bg-surface'
            : 'border-amber-400/70 bg-gradient-to-br from-night-900 via-surface to-night-800'
        } ${isFullscreen ? 'flex-1 my-6' : 'min-h-[440px]'}`}
      >
        <div className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-1 text-sm font-extrabold text-slate-950">
            {current.kicker}
          </span>
          <h1 className="font-display text-3xl font-extrabold leading-tight text-ink sm:text-5xl">
            {current.title}
          </h1>
          <p className="max-w-3xl text-lg font-medium text-ink-muted sm:text-xl">
            {current.body}
          </p>
        </div>

        <div
          className={`mt-8 grid grid-cols-1 gap-4 ${
            current.cards.length > 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-3'
          }`}
        >
          {current.cards.map((card, i) => (
            <div
              key={i}
              className="rounded-2xl border-2 border-edge-subtle bg-canvas/90 p-5 space-y-1.5"
            >
              <p className="font-display text-3xl font-extrabold text-accent-text sm:text-4xl">
                {card.stat}
              </p>
              <p className="text-base font-semibold text-ink">{card.label}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-edge-subtle pt-4 text-sm font-bold text-ink-muted">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            <span>Offline PWA · Privacy-first · OpenStreetMap &amp; NWS</span>
          </span>
          <span className="inline-flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Users className="h-4 w-4" aria-hidden="true" /> Community-powered
            </span>
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-4 w-4" aria-hidden="true" /> City-ready
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" /> Accessible
            </span>
          </span>
        </div>
      </article>

      {/* Slide Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setSlideIdx((p) => Math.max(0, p - 1))}
          disabled={slideIdx === 0}
          className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-5 py-2.5 text-base font-extrabold text-ink hover:border-amber-500 disabled:opacity-40"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Previous</span>
        </button>

        <div className="flex items-center gap-2">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSlideIdx(i)}
              aria-label={`Go to slide ${i + 1}`}
              className={`h-3.5 rounded-full transition-all ${
                i === slideIdx ? 'w-10 bg-amber-400' : 'w-3.5 bg-edge hover:bg-amber-400/60'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => setSlideIdx((p) => Math.min(slides.length - 1, p + 1))}
          disabled={slideIdx === slides.length - 1}
          className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-base font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-40"
        >
          <span>Next slide</span>
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
