import { CheckCircle2, PhoneCall, Mic, LogOut, ShieldAlert } from 'lucide-react';
import { t } from '../utils/i18n';

export default function SeniorModeView({
  resident,
  checkingIn,
  onOk,
  onHelp,
  onOpenVoice,
  onExit,
  lang = 'en',
}) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-canvas p-4 sm:p-8">
      {/* Minimal Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-extrabold uppercase tracking-wide text-accent-text">
            {t(lang, 'seniorMode')}
          </p>
          <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
            {resident?.name || 'Resident'}
          </h1>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="wc-btn inline-flex min-h-[52px] items-center gap-2 rounded-2xl border-2 border-edge bg-surface px-5 py-2.5 text-base font-extrabold text-ink hover:border-amber-500"
        >
          <LogOut className="h-5 w-5" aria-hidden="true" />
          <span>{t(lang, 'exitSeniorMode')}</span>
        </button>
      </div>

      {/* Giant Primary Button */}
      <button
        type="button"
        disabled={checkingIn}
        onClick={onOk}
        className="wc-btn my-6 flex flex-1 w-full flex-col items-center justify-center gap-4 rounded-3xl border-4 border-emerald-200 bg-emerald-500 px-6 py-10 text-center text-slate-950 shadow-2xl hover:bg-emerald-400 disabled:opacity-60"
      >
        <CheckCircle2 className="h-24 w-24 sm:h-32 sm:w-32 shrink-0" aria-hidden="true" />
        <span className="font-display text-5xl font-extrabold sm:text-7xl">
          {checkingIn ? '...' : t(lang, 'imOk').toUpperCase()}
        </span>
        <span className="text-xl font-extrabold sm:text-2xl">
          {t(lang, 'seniorSubtitle')}
        </span>
      </button>

      {/* Clear Secondary Bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          disabled={checkingIn}
          onClick={onHelp}
          className="wc-btn flex min-h-[76px] items-center justify-center gap-3 rounded-2xl border-2 border-red-300 bg-red-600 px-5 py-4 text-xl font-extrabold text-white hover:bg-red-500"
        >
          <ShieldAlert className="h-7 w-7 shrink-0" aria-hidden="true" />
          <span>{t(lang, 'iNeedHelp')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenVoice}
          className="wc-btn flex min-h-[76px] items-center justify-center gap-3 rounded-2xl border-2 border-amber-500 bg-amber-400 px-5 py-4 text-xl font-extrabold text-slate-950 hover:bg-amber-300"
        >
          <Mic className="h-7 w-7 shrink-0" aria-hidden="true" />
          <span>{t(lang, 'voiceCheckIn')}</span>
        </button>

        <a
          href="tel:911"
          className="wc-btn flex min-h-[76px] items-center justify-center gap-3 rounded-2xl border-2 border-edge bg-surface px-5 py-4 text-xl font-extrabold text-ink hover:border-red-500"
        >
          <PhoneCall className="h-7 w-7 text-red-500 shrink-0" aria-hidden="true" />
          <span>{t(lang, 'emergency911')}</span>
        </a>
      </div>
    </div>
  );
}
