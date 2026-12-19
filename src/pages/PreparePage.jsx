import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Presentation,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  QUIZ_QUESTIONS,
  generateChecklistFromQuiz,
  getChecklistState,
  getSavedQuiz,
  resetChecklistState,
  saveQuiz,
  setChecklistItem,
} from '../services/features';
import { t } from '../utils/i18n';

const DEFAULT_ANSWERS = {
  heating: 'electric',
  medical: 'none',
  pets: 'no',
  living: 'alone',
  transport: 'car',
  hazard: 'winter',
};

export default function PreparePage({ location, theme, lang = 'en' }) {
  const saved = useMemo(() => getSavedQuiz(), []);
  const [answers, setAnswers] = useState(() => saved?.answers || DEFAULT_ANSWERS);
  const [showChecklist, setShowChecklist] = useState(() => Boolean(saved?.answers));
  const [checkedMap, setCheckedMap] = useState(() => getChecklistState());

  const isLight = theme === 'light';
  const cityLabel = location?.displayName || location?.shortName || 'your area';
  const checklist = useMemo(() => generateChecklistFromQuiz(answers), [answers]);

  const groupedChecklist = useMemo(() => {
    const groups = {};
    for (const item of checklist) {
      if (!groups[item.category]) groups[item.category] = [];
      groups[item.category].push(item);
    }
    return Object.entries(groups);
  }, [checklist]);

  const completedCount = checklist.filter((item) => Boolean(checkedMap[item.id])).length;
  const pct = checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;

  function handleSubmitQuiz(e) {
    e.preventDefault();
    saveQuiz(answers);
    setShowChecklist(true);
  }

  function handleToggleItem(id) {
    const next = setChecklistItem(id, !checkedMap[id]);
    setCheckedMap(next);
  }

  function handleReset() {
    setCheckedMap(resetChecklistState());
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header */}
      <section className="wc-card-enter wc-surface-card rounded-2xl border-2 border-amber-500/70 bg-surface p-5 shadow-porch sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/60 bg-amber-500/15 px-3.5 py-1 text-sm font-bold text-accent-text">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Prepare · {cityLabel}</span>
            </span>
            <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
              {t(lang, 'prepareTitle')}
            </h1>
            <p className="text-base text-ink-muted">
              {t(lang, 'prepareSubtitle')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/forecast"
              className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-sm font-bold text-ink hover:border-amber-500"
            >
              <CalendarDays className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>Forecast</span>
            </Link>
            <Link
              to="/shelters"
              className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-sm font-bold text-ink hover:border-amber-500"
            >
              <Building2 className="h-4 w-4 text-sky-link" aria-hidden="true" />
              <span>{t(lang, 'warmingCentres')}</span>
            </Link>
            <Link
              to="/impact"
              className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-sm font-bold text-ink hover:border-amber-500"
            >
              <Presentation className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>{t(lang, 'impactSlide')}</span>
            </Link>
          </div>
        </div>
      </section>

      {!showChecklist ? (
        <form
          onSubmit={handleSubmitQuiz}
          className="wc-card-enter wc-delay-1 wc-surface-card space-y-6 rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-7"
        >
          {QUIZ_QUESTIONS.map((q, idx) => (
            <fieldset key={q.id} className="space-y-3 border-b border-edge-subtle pb-5 last:border-b-0 last:pb-0">
              <legend className="text-lg font-extrabold text-ink">
                {idx + 1}. {q.question}
              </legend>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {q.options.map((opt) => {
                  const selected = answers[q.id] === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.value }))}
                      className={`wc-btn flex min-h-[54px] items-center justify-between gap-2 rounded-xl border-2 px-4 py-3 text-left text-base font-bold ${
                        selected
                          ? 'border-amber-500 bg-amber-400 text-slate-950 shadow-porch'
                          : 'border-edge bg-canvas text-ink hover:border-amber-500/70'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {selected && <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}

          <button
            type="submit"
            className="wc-btn inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-6 py-3 text-lg font-extrabold text-slate-950 shadow-porch hover:bg-amber-300"
          >
            <Sparkles className="h-5 w-5" aria-hidden="true" />
            <span>{t(lang, 'generateChecklist')}</span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>
      ) : (
        <section className="wc-card-enter wc-delay-1 wc-surface-card space-y-5 rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge-subtle pb-4">
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-ink sm:text-2xl">
                <ClipboardCheck className="h-6 w-6 text-emerald-500" aria-hidden="true" />
                <span>{t(lang, 'yourChecklist')}</span>
              </h2>
              <p className="text-base font-bold text-accent-text">
                {completedCount} / {checklist.length} {t(lang, 'readyOf')} ({pct}%)
              </p>
            </div>

            <div className="flex flex-wrap gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setShowChecklist(false)}
                className="wc-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-sm font-bold text-ink hover:border-amber-500"
              >
                {t(lang, 'editQuizAnswers')}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="wc-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-sm font-bold text-ink hover:border-amber-500"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{t(lang, 'resetTicks')}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="wc-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>{t(lang, 'print')}</span>
              </button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="h-4 w-full overflow-hidden rounded-full border border-edge-subtle bg-canvas">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          {groupedChecklist.map(([category, items]) => (
            <div key={category} className="space-y-2.5">
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-ink-muted">
                {category}
              </h3>
              <ul className="space-y-2">
                {items.map((item) => {
                  const checked = Boolean(checkedMap[item.id]);
                  return (
                    <li key={item.id}>
                      <label
                        className={`flex min-h-[54px] cursor-pointer items-center gap-3 rounded-xl border-2 p-3.5 transition ${
                          checked
                            ? isLight
                              ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                              : 'border-emerald-500/70 bg-emerald-950/35 text-emerald-100'
                            : 'border-edge-subtle bg-canvas text-ink hover:border-amber-500/70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleItem(item.id)}
                          className="h-5 w-5 shrink-0 accent-emerald-500"
                        />
                        <span className={`flex-1 text-base font-bold ${checked ? 'line-through opacity-75' : ''}`}>
                          {item.label}
                        </span>
                        {item.priority === 'critical' && (
                          <span className="rounded-lg bg-red-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                            Critical
                          </span>
                        )}
                        {item.priority === 'high' && !checked && (
                          <span className="rounded-lg bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-slate-950">
                            High
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
