import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Flame, HeartPulse, Phone, RotateCcw, Utensils, Zap } from 'lucide-react';

const QUIZ_QUESTIONS = [
  {
    id: 'heat',
    topic: 'Heat',
    icon: Flame,
    question: 'Is your heating working and set to at least 68°F (20°C)?',
    tip: 'Keep extra blankets and warm layers within reach, close unused rooms, and check WarmCheck Shelters or call 211 if heat fails.',
  },
  {
    id: 'food',
    topic: 'Food',
    icon: Utensils,
    question: 'Do you have 3 days of ready-to-eat food and drinking water?',
    tip: 'Stock canned soups, peanut butter, crackers, and bottled water that do not need a stove or electricity.',
  },
  {
    id: 'medicine',
    topic: 'Medicine',
    icon: HeartPulse,
    question: 'Do you have at least a 3-day supply of your medicines?',
    tip: 'Request prescription refills before severe cold arrives and keep a written list of your medicines and doses nearby.',
  },
  {
    id: 'power',
    topic: 'Power',
    icon: Zap,
    question: 'Do you have flashlights and charged backups in case power goes out?',
    tip: 'Charge portable phone and medical battery packs, place flashlights by your bed, and never use candles or gas ovens for heat.',
  },
  {
    id: 'contact',
    topic: 'Contact person',
    icon: Phone,
    question: 'Do you have a neighbor, friend, or family member checking on you?',
    tip: 'Choose one trusted person to call or text every 12 hours, and write their phone number in large print next to your phone.',
  },
];

export default function ReadinessQuizCard({ theme, orangeCardBorder }) {
  const [answers, setAnswers] = useState({});
  const isLight = theme === 'light';

  const answeredCount = QUIZ_QUESTIONS.filter(
    (q) => answers[q.id] === 'yes' || answers[q.id] === 'no'
  ).length;
  const yesCount = QUIZ_QUESTIONS.filter((q) => answers[q.id] === 'yes').length;
  const noQuestions = QUIZ_QUESTIONS.filter((q) => answers[q.id] === 'no');
  const progressPercent = Math.round((answeredCount / QUIZ_QUESTIONS.length) * 100);
  const allAnswered = answeredCount === QUIZ_QUESTIONS.length;

  function setAnswer(id, value) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }

  function resetQuiz() {
    setAnswers({});
  }

  return (
    <section
      aria-labelledby="quiz-heading"
      className={`wc-surface-card rounded-2xl border-2 bg-surface p-5 shadow-porch sm:p-7 ${orangeCardBorder}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge-subtle pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="h-7 w-7 shrink-0 text-accent-text" aria-hidden="true" />
            <h2
              id="quiz-heading"
              className="font-display text-[2rem] font-extrabold leading-tight text-ink"
            >
              Am I ready?
            </h2>
          </div>
          <p className="mt-1 text-[1.25rem] text-ink-muted">
            Answer 5 quick yes or no questions for winter tips.
          </p>
        </div>

        {answeredCount > 0 && (
          <button
            type="button"
            onClick={resetQuiz}
            className="wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover"
          >
            <RotateCcw className="h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
            <span>Reset quiz</span>
          </button>
        )}
      </div>

      {/* Progress bar & live score */}
      <div className="mt-5 space-y-2 rounded-xl border border-edge-subtle bg-canvas p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[1.125rem] font-extrabold text-ink">
          <span>
            {answeredCount} of {QUIZ_QUESTIONS.length} answered
          </span>
          <span className="text-accent-text">
            Score: {yesCount} / {QUIZ_QUESTIONS.length}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={answeredCount}
          aria-valuemin={0}
          aria-valuemax={QUIZ_QUESTIONS.length}
          aria-label="Quiz progress"
          className="h-4 w-full overflow-hidden rounded-full border border-edge-subtle bg-surface"
        >
          <div
            className="h-full rounded-full bg-amber-400 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* 5 Yes / No Questions */}
      <ol className="mt-5 space-y-4">
        {QUIZ_QUESTIONS.map((item, idx) => {
          const Icon = item.icon;
          const answer = answers[item.id];
          return (
            <li
              key={item.id}
              className="rounded-2xl border border-edge-subtle bg-canvas p-4 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Icon className="mt-1 h-6 w-6 shrink-0 text-accent-text" aria-hidden="true" />
                  <p className="text-[1.25rem] font-bold leading-snug text-ink">
                    {idx + 1}. {item.question}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:flex sm:shrink-0">
                  <button
                    type="button"
                    aria-pressed={answer === 'yes'}
                    onClick={() => setAnswer(item.id, 'yes')}
                    className={`wc-btn min-h-[52px] min-w-[88px] rounded-xl border-2 px-4 py-2 text-[1.125rem] font-extrabold ${
                      answer === 'yes'
                        ? 'border-emerald-600 bg-emerald-500 text-slate-950'
                        : 'border-edge bg-surface text-ink hover:bg-surface-hover'
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    aria-pressed={answer === 'no'}
                    onClick={() => setAnswer(item.id, 'no')}
                    className={`wc-btn min-h-[52px] min-w-[88px] rounded-xl border-2 px-4 py-2 text-[1.125rem] font-extrabold ${
                      answer === 'no'
                        ? 'border-amber-600 bg-amber-400 text-slate-950'
                        : 'border-edge bg-surface text-ink hover:bg-surface-hover'
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>

              {answer === 'no' && (
                <div
                  className={`mt-3 rounded-xl border-l-4 border-amber-500 bg-surface p-3.5 text-[1.125rem] ${
                    isLight ? 'text-ink' : 'text-slate-100'
                  }`}
                >
                  <strong className="text-accent-text">{item.topic} tip:</strong> {item.tip}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {/* Final Summary Banner */}
      {allAnswered && (
        <div
          className={`mt-5 rounded-2xl border-2 p-5 ${
            noQuestions.length === 0
              ? isLight
                ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                : 'border-emerald-500/70 bg-emerald-950/35 text-emerald-50'
              : `${orangeCardBorder} bg-canvas text-ink`
          }`}
        >
          <div className="flex items-start gap-3">
            <CheckCircle2
              className={`mt-1 h-7 w-7 shrink-0 ${
                noQuestions.length === 0
                  ? isLight
                    ? 'text-emerald-700'
                    : 'text-emerald-400'
                  : 'text-accent-text'
              }`}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-[1.375rem] font-extrabold">
                Readiness score: {yesCount} out of {QUIZ_QUESTIONS.length}
              </p>
              <p className="text-[1.125rem]">
                {noQuestions.length === 0
                  ? 'Great job — all 5 winter essentials are in place.'
                  : `Review the ${noQuestions.length} tip${
                      noQuestions.length === 1 ? '' : 's'
                    } highlighted above to get ready before the next cold snap.`}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
