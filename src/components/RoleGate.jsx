import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  Flame,
  LogIn,
  Moon,
  ShieldAlert,
  Sun,
  Type,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import VolunteerAuthPanel from './VolunteerAuthPanel';
import { setSelectedRole, signInResident } from '../services/auth';

export default function RoleGate({
  location,
  onComplete,
  largerText,
  onToggleLargerText,
  theme,
  onToggleTheme,
}) {
  const [step, setStep] = useState('choose'); // 'choose' | 'resident' | 'volunteer'
  const [residentEmail, setResidentEmail] = useState('');
  const [residentPassword, setResidentPassword] = useState('');
  const [showResidentPassword, setShowResidentPassword] = useState(false);
  const [residentError, setResidentError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isLight = theme === 'light';
  const cityLabel = location?.displayName || location?.shortName || 'your area';

  async function handleResidentLogin(event) {
    event.preventDefault();
    setResidentError('');
    setSubmitting(true);
    try {
      await signInResident({
        email: residentEmail,
        password: residentPassword,
      });
      setResidentPassword('');
      onComplete({ role: 'resident', destination: '/' });
    } catch (err) {
      setResidentError(err?.message || 'Gmail or password is incorrect.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleResidentSignup() {
    setSelectedRole('resident');
    onComplete({ role: 'resident', destination: '/resident' });
  }

  function handleVolunteerAuthenticated() {
    setSelectedRole('volunteer');
    onComplete({ role: 'volunteer', destination: '/volunteer' });
  }

  return (
    <div className="min-h-screen bg-canvas porch-ambient text-ink flex flex-col">
      {/* Top accessibility controls matching LocationGate */}
      <header className="sticky top-0 z-30 border-b border-edge/70 bg-surface/65 backdrop-blur-md backdrop-saturate-150 wc-surface-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-accent-text ring-1 ring-amber-500/50 shadow-porch"
              aria-hidden="true"
            >
              <Flame className="h-5 w-5" />
            </span>
            <div>
              <span className="block font-display text-lg font-extrabold tracking-tight text-ink sm:text-xl">
                WarmCheck
              </span>
              <span className="hidden text-xs font-bold text-ink-muted sm:block">
                Cold-Snap Check-In Across the USA
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLargerText}
              aria-pressed={largerText}
              aria-label={`Larger text: ${largerText ? 'On' : 'Off'}`}
              className={`wc-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-extrabold ${
                largerText
                  ? 'border-amber-500 bg-amber-400 text-slate-950'
                  : 'border-edge bg-surface text-ink hover:bg-surface-alt'
              }`}
            >
              <Type className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Larger text</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-pressed={isLight}
              aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
              className="wc-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-2 text-sm font-extrabold text-ink hover:bg-surface-alt"
            >
              {isLight ? (
                <>
                  <Moon className="h-5 w-5 shrink-0 text-sky-700" aria-hidden="true" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              ) : (
                <>
                  <Sun className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span className="hidden sm:inline">Light</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        {step === 'choose' && (
          <section
            aria-labelledby="role-gate-heading"
            className="wc-card-enter wc-surface-card rounded-2xl border-2 border-amber-500/80 bg-surface p-6 shadow-porch sm:p-8"
          >
            <h1
              id="role-gate-heading"
              className="font-display text-3xl font-extrabold leading-tight text-ink sm:text-4xl"
            >
              Are you a volunteer or a resident?
            </h1>
            <p className="mt-2 text-base font-medium text-ink-muted sm:text-lg">
              Choose your role to continue to sign in or get started.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setResidentError('');
                  setStep('resident');
                }}
                className="wc-btn flex min-h-[140px] flex-col items-start justify-between gap-3 rounded-2xl bg-amber-400 p-5 text-left text-slate-950 shadow-porch hover:bg-amber-300"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-950/15">
                  <UserCheck className="h-7 w-7" aria-hidden="true" />
                </span>
                <div>
                  <span className="block font-display text-2xl font-extrabold">Resident</span>
                  <span className="mt-1 block text-sm font-bold text-slate-900">
                    Check in during cold weather, find shelters, or ask for help.
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStep('volunteer')}
                className={`wc-btn flex min-h-[140px] flex-col items-start justify-between gap-3 rounded-2xl border-2 bg-surface p-5 text-left text-ink hover:bg-surface-hover ${
                  isLight ? 'border-amber-600' : 'border-amber-400/80'
                }`}
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20 text-accent-text">
                  <ShieldAlert className="h-7 w-7" aria-hidden="true" />
                </span>
                <div>
                  <span className="block font-display text-2xl font-extrabold">Volunteer</span>
                  <span className="mt-1 block text-sm font-bold text-ink-muted">
                    Sign in to follow up on neighbors and emergency requests.
                  </span>
                </div>
              </button>
            </div>
          </section>
        )}

        {step === 'resident' && (
          <section
            aria-labelledby="resident-auth-heading"
            className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-6 shadow-porch sm:p-8"
          >
            <div className="mb-4">
              <button
                type="button"
                onClick={() => {
                  setResidentError('');
                  setStep('choose');
                }}
                className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover"
              >
                <ArrowLeft className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                <span>Back</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/60 bg-amber-500/15 px-3.5 py-1 text-sm font-bold text-accent-text">
                <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Resident</span>
              </div>
              <h1
                id="resident-auth-heading"
                className="font-display text-2xl font-extrabold text-ink sm:text-3xl"
              >
                Resident Log in or Sign up
              </h1>
              <p className="text-base text-ink-muted">
                Log in with your Gmail and password, or sign up with the resident registration form.
              </p>
            </div>

            {/* Sign up button leading to existing resident registration form */}
            <div className="mt-5">
              <button
                type="button"
                onClick={handleResidentSignup}
                className="wc-btn flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-2xl bg-amber-400 px-5 py-3.5 text-lg font-extrabold text-slate-950 shadow-porch hover:bg-amber-300"
              >
                <UserPlus className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Sign up as a resident</span>
              </button>
            </div>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-edge-subtle" />
              <span className="text-sm font-bold uppercase tracking-wider text-ink-muted">
                Or log in
              </span>
              <div className="h-px flex-1 bg-edge-subtle" />
            </div>

            <div
              role="note"
              className={`mb-4 flex items-start gap-3 rounded-xl border-2 p-3.5 text-sm font-bold ${
                isLight
                  ? 'border-amber-600 bg-surface text-ink'
                  : 'border-amber-400/70 bg-amber-950/35 text-amber-100'
              }`}
            >
              <AlertTriangle
                className={`mt-0.5 h-5 w-5 shrink-0 ${isLight ? 'text-amber-700' : 'text-amber-300'}`}
                aria-hidden="true"
              />
              <span>Demo only: don&apos;t use your real Gmail password.</span>
            </div>

            <form onSubmit={handleResidentLogin} noValidate className="space-y-4">
              <div>
                <label htmlFor="res-login-gmail" className="block text-lg font-bold text-ink">
                  Gmail
                </label>
                <input
                  id="res-login-gmail"
                  type="email"
                  autoComplete="email"
                  value={residentEmail}
                  onChange={(e) => {
                    setResidentEmail(e.target.value);
                    if (residentError) setResidentError('');
                  }}
                  placeholder="yourname@gmail.com"
                  className="mt-2 min-h-[52px] w-full rounded-xl border-2 border-edge bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
                />
              </div>

              <div>
                <label htmlFor="res-login-password" className="block text-lg font-bold text-ink">
                  Password
                </label>
                <div className="mt-2 flex items-stretch gap-2">
                  <input
                    id="res-login-password"
                    type={showResidentPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={residentPassword}
                    onChange={(e) => {
                      setResidentPassword(e.target.value);
                      if (residentError) setResidentError('');
                    }}
                    placeholder="Enter your password"
                    className="min-h-[52px] min-w-0 flex-1 rounded-xl border-2 border-edge bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResidentPassword((p) => !p)}
                    aria-pressed={showResidentPassword}
                    aria-label={showResidentPassword ? 'Hide password' : 'Show password'}
                    className="wc-btn inline-flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-base font-bold text-ink hover:bg-surface-hover"
                  >
                    {showResidentPassword ? (
                      <>
                        <EyeOff className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                        <span>Show</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {residentError && (
                <p
                  role="alert"
                  className={`rounded-xl border-2 p-3 text-base font-bold ${
                    isLight
                      ? 'border-red-700 bg-red-50 text-red-900'
                      : 'border-red-400/70 bg-red-950/60 text-red-100'
                  }`}
                >
                  {residentError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="wc-btn flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-edge bg-surface px-6 py-3.5 text-lg font-extrabold text-ink hover:bg-surface-hover disabled:opacity-60"
              >
                <LogIn className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                <span>{submitting ? 'Logging in...' : 'Log in'}</span>
              </button>
            </form>
          </section>
        )}

        {step === 'volunteer' && (
          <div className="space-y-4">
            <div>
              <button
                type="button"
                onClick={() => setStep('choose')}
                className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover"
              >
                <ArrowLeft className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                <span>Back</span>
              </button>
            </div>
            <VolunteerAuthPanel
              cityLabel={cityLabel}
              theme={theme}
              onAuthenticated={handleVolunteerAuthenticated}
            />
          </div>
        )}
      </main>
    </div>
  );
}
