import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  LogIn,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import {
  formatAndValidateUSPhone,
  formatUSPhoneInput,
  signInDemoVolunteer,
  signInVolunteer,
  signUpVolunteer,
  updateCurrentUserPhone,
} from '../services/auth';

export default function VolunteerAuthPanel({
  cityLabel = 'your area',
  theme,
  onAuthenticated,
}) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'

  // Login form state (Gmail + Password)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Sign-up form state (existing volunteer sign-up process)
  const [signupName, setSignupName] = useState('');
  const [signupAge, setSignupAge] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirm, setSignupConfirm] = useState('');
  const [signupEmergencyName, setSignupEmergencyName] = useState('');
  const [signupEmergencyPhone, setSignupEmergencyPhone] = useState('');
  const [signupAvailability, setSignupAvailability] = useState('Daytime & Evenings (8 AM – 9 PM)');
  const [signupWaiver, setSignupWaiver] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showSignupConfirm, setShowSignupConfirm] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingSession, setPendingSession] = useState(null);
  const [missingPhone, setMissingPhone] = useState('');
  const [missingPhoneError, setMissingPhoneError] = useState('');

  const isLight = theme === 'light';

  function switchMode(nextMode) {
    setMode(nextMode);
    setFieldErrors({});
    setFormError('');
    setLoginPassword('');
    setSignupPassword('');
    setSignupConfirm('');
    setShowLoginPassword(false);
    setShowSignupPassword(false);
    setShowSignupConfirm(false);
  }

  async function handleDemoSignIn() {
    setFieldErrors({});
    setFormError('');
    setSubmitting(true);
    try {
      const nextSession = await signInDemoVolunteer();
      onAuthenticated?.(nextSession);
    } catch {
      setFormError('Could not start demo session. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    setFieldErrors({});
    setFormError('');

    const cleanEmail = loginEmail.trim().toLowerCase();
    if (!/^[^\s@]+@gmail\.com$/i.test(cleanEmail) || !loginPassword) {
      setFormError('Gmail or password is incorrect.');
      return;
    }

    setSubmitting(true);
    try {
      const nextSession = await signInVolunteer({
        email: cleanEmail,
        password: loginPassword,
      });
      setLoginPassword('');
      if (!nextSession.phone) {
        setPendingSession(nextSession);
      } else {
        onAuthenticated?.(nextSession);
      }
    } catch (err) {
      setFormError(err?.message || 'Gmail or password is incorrect.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveMissingPhone(event) {
    event.preventDefault();
    setMissingPhoneError('');
    try {
      const updated = await updateCurrentUserPhone(missingPhone);
      setPendingSession(null);
      onAuthenticated?.(updated);
    } catch (err) {
      setMissingPhoneError(err?.message || 'Enter a valid US phone number');
    }
  }

  async function handleSignupSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    const cleanName = signupName.trim();
    const ageText = signupAge.trim();
    const cleanEmail = signupEmail.trim().toLowerCase();

    if (!cleanName) {
      nextErrors.fullName = 'Please enter your full name.';
    }

    if (!/^\d+$/.test(ageText)) {
      nextErrors.age = 'Please enter a whole-number age between 18 and 100.';
    } else {
      const numericAge = Number(ageText);
      if (numericAge < 18) {
        nextErrors.age = 'Volunteers must be 18 or older.';
      } else if (numericAge > 100) {
        nextErrors.age = 'Please enter an age between 18 and 100.';
      }
    }

    if (!/^[^\s@]+@gmail\.com$/i.test(cleanEmail)) {
      nextErrors.email = 'Please enter a valid @gmail.com address.';
    }

    try {
      formatAndValidateUSPhone(signupPhone);
    } catch (err) {
      nextErrors.phone = err.message;
    }

    if (signupPassword.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }

    if (signupPassword !== signupConfirm) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (signupEmergencyPhone.trim()) {
      try {
        formatAndValidateUSPhone(signupEmergencyPhone);
      } catch (err) {
        nextErrors.emergencyContactPhone = err.message;
      }
    }

    if (!signupWaiver) {
      nextErrors.waiver = 'Please accept the Volunteer Safety Waiver to continue.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError('');
      return;
    }

    setFieldErrors({});
    setFormError('');
    setSubmitting(true);

    try {
      const nextSession = await signUpVolunteer({
        fullName: cleanName,
        age: ageText,
        email: cleanEmail,
        phone: signupPhone,
        password: signupPassword,
        confirmPassword: signupConfirm,
        waiverAccepted: signupWaiver,
        emergencyContactName: signupEmergencyName,
        emergencyContactPhone: signupEmergencyPhone,
        availabilityHours: signupAvailability,
      });
      setSignupPassword('');
      setSignupConfirm('');
      onAuthenticated?.(nextSession);
    } catch (err) {
      if (err?.field) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setFormError(err?.message || 'Unable to create account. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="volunteer-auth-heading"
      className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-8"
    >
      {/* Top Volunteer Welcome Banner */}
      <div
        className={`mb-5 rounded-xl border-2 px-4 py-3 text-center text-base font-extrabold tracking-wide ${
          isLight
            ? 'border-amber-600 bg-amber-50 text-slate-950'
            : 'border-amber-400/80 bg-amber-500/15 text-amber-200'
        }`}
      >
        WELCOME VOLUNTEER SIGN IN AND HELP PEOPLE
      </div>

      {mode === 'signup' && (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover"
          >
            <ArrowLeft className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
            <span>Back to log in</span>
          </button>
        </div>
      )}

      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/60 bg-amber-500/15 px-3.5 py-1 text-sm font-bold text-accent-text">
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Volunteer Access</span>
        </div>

        <h1
          id="volunteer-auth-heading"
          className="font-display text-2xl font-extrabold text-ink sm:text-3xl"
        >
          {mode === 'signup' ? 'Sign up as a volunteer' : 'Volunteer log in'}
        </h1>
        <p className="text-base text-ink-muted">
          {mode === 'signup'
            ? `Create a local volunteer account for ${cityLabel}.`
            : `Log in to follow up on check-ins and help requests around ${cityLabel}.`}
        </p>
      </div>

      {/* Demo notice */}
      <div
        role="note"
        className={`mt-5 flex items-start gap-3 rounded-xl border-2 p-4 text-base font-bold ${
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

      {pendingSession ? (
        <form onSubmit={handleSaveMissingPhone} noValidate className="mt-5 space-y-4">
          <h2 className="font-display text-xl font-extrabold text-ink">
            Add your phone number
          </h2>
          <p className="text-base text-ink-muted">
            Used only so volunteers can reach you in an emergency.
          </p>
          <div>
            <label htmlFor="vol-missing-phone" className="block text-base font-bold text-ink">
              Phone number <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
            </label>
            <input
              id="vol-missing-phone"
              type="tel"
              required
              value={missingPhone}
              onChange={(e) => {
                setMissingPhone(formatUSPhoneInput(e.target.value));
                if (missingPhoneError) setMissingPhoneError('');
              }}
              placeholder="(555) 123-4567"
              className={`mt-1.5 min-h-[48px] w-full rounded-xl border-2 bg-canvas px-4 py-2.5 text-base text-ink ${
                missingPhoneError ? 'border-red-600' : 'border-edge focus:border-amber-500'
              }`}
            />
            {missingPhoneError && (
              <p role="alert" className={`mt-1 text-sm font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                {missingPhoneError}
              </p>
            )}
          </div>
          <button
            type="submit"
            className="wc-btn flex min-h-[52px] w-full items-center justify-center rounded-xl bg-amber-400 px-6 py-3 text-lg font-extrabold text-slate-950 hover:bg-amber-300"
          >
            Save phone number &amp; continue
          </button>
        </form>
      ) : mode === 'login' ? (
        <>
          {/* One-tap demo volunteer button */}
          <div className="mt-5">
            <button
              type="button"
              onClick={handleDemoSignIn}
              disabled={submitting}
              className="wc-btn flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-2xl bg-amber-400 px-5 py-3.5 text-lg font-extrabold text-slate-950 shadow-porch hover:bg-amber-300 disabled:opacity-60"
            >
              <Sparkles className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span>Try demo volunteer</span>
            </button>
          </div>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-edge-subtle" />
            <span className="text-sm font-bold uppercase tracking-wider text-ink-muted">
              Or log in
            </span>
            <div className="h-px flex-1 bg-edge-subtle" />
          </div>

          <form onSubmit={handleLoginSubmit} noValidate className="space-y-5">
            <div>
              <label htmlFor="vol-login-gmail" className="block text-lg font-bold text-ink">
                Gmail
              </label>
              <input
                id="vol-login-gmail"
                type="email"
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => {
                  setLoginEmail(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="yourname@gmail.com"
                className="mt-2 min-h-[52px] w-full rounded-xl border-2 border-edge bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
              />
            </div>

            <div>
              <label htmlFor="vol-login-password" className="block text-lg font-bold text-ink">
                Password
              </label>
              <div className="mt-2 flex items-stretch gap-2">
                <input
                  id="vol-login-password"
                  type={showLoginPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Enter your password"
                  className="min-h-[52px] min-w-0 flex-1 rounded-xl border-2 border-edge bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-pressed={showLoginPassword}
                  aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  className="wc-btn inline-flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-base font-bold text-ink hover:bg-surface-hover"
                >
                  {showLoginPassword ? (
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

            {formError && (
              <p
                role="alert"
                className={`rounded-xl border-2 p-3 text-base font-bold ${
                  isLight
                    ? 'border-red-700 bg-red-50 text-red-900'
                    : 'border-red-400/70 bg-red-950/60 text-red-100'
                }`}
              >
                {formError}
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

          <div className="mt-4">
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className="wc-btn flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-amber-500/80 bg-surface px-6 py-3.5 text-lg font-extrabold text-ink hover:bg-surface-hover"
            >
              <UserPlus className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
              <span>Sign up as a volunteer</span>
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={handleSignupSubmit} noValidate className="mt-6 space-y-5">
          <div>
            <label htmlFor="signup-full-name" className="block text-lg font-bold text-ink">
              Full name
            </label>
            <input
              id="signup-full-name"
              type="text"
              autoComplete="name"
              value={signupName}
              onChange={(e) => {
                setSignupName(e.target.value);
                if (fieldErrors.fullName) setFieldErrors((prev) => ({ ...prev, fullName: '' }));
              }}
              placeholder="e.g. Jordan Taylor"
              aria-invalid={Boolean(fieldErrors.fullName)}
              aria-describedby={fieldErrors.fullName ? 'signup-name-error' : undefined}
              className={`mt-2 min-h-[52px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                fieldErrors.fullName ? 'border-red-600' : 'border-edge focus:border-amber-500'
              }`}
            />
            {fieldErrors.fullName && (
              <p
                id="signup-name-error"
                role="alert"
                className={`mt-2 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
              >
                {fieldErrors.fullName}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-age" className="block text-lg font-bold text-ink">
              Age (18 to 100)
            </label>
            <input
              id="signup-age"
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              value={signupAge}
              onChange={(e) => {
                setSignupAge(e.target.value);
                if (fieldErrors.age) setFieldErrors((prev) => ({ ...prev, age: '' }));
              }}
              placeholder="e.g. 34"
              aria-invalid={Boolean(fieldErrors.age)}
              aria-describedby={fieldErrors.age ? 'signup-age-error' : undefined}
              className={`mt-2 min-h-[52px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                fieldErrors.age ? 'border-red-600' : 'border-edge focus:border-amber-500'
              }`}
            />
            {fieldErrors.age && (
              <p
                id="signup-age-error"
                role="alert"
                className={`mt-2 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
              >
                {fieldErrors.age}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-lg font-bold text-ink">
              Gmail address
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              value={signupEmail}
              onChange={(e) => {
                setSignupEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
              }}
              placeholder="yourname@gmail.com"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
              className={`mt-2 min-h-[52px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                fieldErrors.email ? 'border-red-600' : 'border-edge focus:border-amber-500'
              }`}
            />
            {fieldErrors.email && (
              <p
                id="signup-email-error"
                role="alert"
                className={`mt-2 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
              >
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-phone" className="block text-lg font-bold text-ink">
              Phone number <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
            </label>
            <input
              id="signup-phone"
              type="tel"
              required
              autoComplete="tel"
              value={signupPhone}
              onChange={(e) => {
                setSignupPhone(formatUSPhoneInput(e.target.value));
                if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: '' }));
              }}
              placeholder="(555) 123-4567"
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby={
                fieldErrors.phone ? 'signup-phone-note signup-phone-error' : 'signup-phone-note'
              }
              className={`mt-2 min-h-[52px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                fieldErrors.phone ? 'border-red-600' : 'border-edge focus:border-amber-500'
              }`}
            />
            <p id="signup-phone-note" className="mt-1.5 text-sm font-medium text-ink-muted">
              Used only so volunteers can reach you in an emergency.
            </p>
            {fieldErrors.phone && (
              <p
                id="signup-phone-error"
                role="alert"
                className={`mt-2 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
              >
                {fieldErrors.phone}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-lg font-bold text-ink">
              Password (8 or more characters)
            </label>
            <div className="mt-2 flex items-stretch gap-2">
              <input
                id="signup-password"
                type={showSignupPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={signupPassword}
                onChange={(e) => {
                  setSignupPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
                }}
                placeholder="At least 8 characters"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'signup-password-error' : undefined}
                className={`min-h-[52px] min-w-0 flex-1 rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                  fieldErrors.password ? 'border-red-600' : 'border-edge focus:border-amber-500'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowSignupPassword((prev) => !prev)}
                aria-pressed={showSignupPassword}
                aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                className="wc-btn inline-flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-base font-bold text-ink hover:bg-surface-hover"
              >
                {showSignupPassword ? (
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
            {fieldErrors.password && (
              <p
                id="signup-password-error"
                role="alert"
                className={`mt-2 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
              >
                {fieldErrors.password}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-confirm" className="block text-lg font-bold text-ink">
              Confirm password
            </label>
            <div className="mt-2 flex items-stretch gap-2">
              <input
                id="signup-confirm"
                type={showSignupConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                value={signupConfirm}
                onChange={(e) => {
                  setSignupConfirm(e.target.value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                  }
                }}
                placeholder="Re-enter your password"
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                aria-describedby={
                  fieldErrors.confirmPassword ? 'signup-confirm-error' : undefined
                }
                className={`min-h-[52px] min-w-0 flex-1 rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                  fieldErrors.confirmPassword
                    ? 'border-red-600'
                    : 'border-edge focus:border-amber-500'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowSignupConfirm((prev) => !prev)}
                aria-pressed={showSignupConfirm}
                aria-label={showSignupConfirm ? 'Hide confirm password' : 'Show confirm password'}
                className="wc-btn inline-flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-base font-bold text-ink hover:bg-surface-hover"
              >
                {showSignupConfirm ? (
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
            {fieldErrors.confirmPassword && (
              <p
                id="signup-confirm-error"
                role="alert"
                className={`mt-2 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
              >
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-edge-subtle bg-canvas p-4">
            <p className="text-base font-bold text-ink">
              Availability &amp; emergency contact (optional)
            </p>

            <div>
              <label htmlFor="signup-availability" className="block text-sm font-bold text-ink">
                Typical availability hours
              </label>
              <select
                id="signup-availability"
                value={signupAvailability}
                onChange={(e) => setSignupAvailability(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-base font-bold text-ink"
              >
                <option value="Mornings (7 AM – 12 PM)">Mornings (7 AM – 12 PM)</option>
                <option value="Daytime & Evenings (8 AM – 9 PM)">
                  Daytime &amp; Evenings (8 AM – 9 PM)
                </option>
                <option value="Evenings & Overnight (5 PM – 11 PM)">
                  Evenings &amp; Overnight (5 PM – 11 PM)
                </option>
                <option value="Flexible / Cold Alerts Only">Flexible / Cold Alerts Only</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="signup-ec-name" className="block text-sm font-bold text-ink">
                  Emergency contact name
                </label>
                <input
                  id="signup-ec-name"
                  type="text"
                  value={signupEmergencyName}
                  onChange={(e) => setSignupEmergencyName(e.target.value)}
                  placeholder="e.g. Morgan Taylor"
                  className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-base text-ink placeholder:text-ink-muted"
                />
              </div>
              <div>
                <label htmlFor="signup-ec-phone" className="block text-sm font-bold text-ink">
                  Emergency contact phone
                </label>
                <input
                  id="signup-ec-phone"
                  type="tel"
                  value={signupEmergencyPhone}
                  onChange={(e) => {
                    setSignupEmergencyPhone(e.target.value);
                    if (fieldErrors.emergencyContactPhone) {
                      setFieldErrors((prev) => ({ ...prev, emergencyContactPhone: '' }));
                    }
                  }}
                  placeholder="(212) 555-0123"
                  aria-invalid={Boolean(fieldErrors.emergencyContactPhone)}
                  className={`mt-1 min-h-[48px] w-full rounded-xl border-2 bg-surface px-3.5 py-2 text-base text-ink placeholder:text-ink-muted ${
                    fieldErrors.emergencyContactPhone ? 'border-red-600' : 'border-edge'
                  }`}
                />
                {fieldErrors.emergencyContactPhone && (
                  <p
                    role="alert"
                    className={`mt-1 text-sm font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
                  >
                    {fieldErrors.emergencyContactPhone}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-waiver"
              className={`flex min-h-[56px] cursor-pointer items-start gap-3 rounded-xl border-2 p-3.5 ${
                fieldErrors.waiver
                  ? 'border-red-600 bg-red-500/10'
                  : signupWaiver
                    ? 'border-amber-500 bg-amber-500/10'
                    : 'border-edge bg-canvas'
              }`}
            >
              <input
                id="signup-waiver"
                type="checkbox"
                checked={signupWaiver}
                onChange={(e) => {
                  setSignupWaiver(e.target.checked);
                  if (fieldErrors.waiver) setFieldErrors((prev) => ({ ...prev, waiver: '' }));
                }}
                className="mt-1 h-5 w-5 shrink-0 accent-amber-500"
              />
              <span className="text-sm font-bold text-ink">
                <strong>Volunteer Safety Waiver (required):</strong> I confirm I am 18+, will call
                911 for medical or safety emergencies, will never handle resident cash or
                medications, and will keep neighbor addresses confidential.
              </span>
            </label>
            {fieldErrors.waiver && (
              <p
                role="alert"
                className={`mt-2 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
              >
                {fieldErrors.waiver}
              </p>
            )}
          </div>

          {formError && (
            <p
              role="alert"
              className={`rounded-xl border-2 p-3 text-base font-bold ${
                isLight
                  ? 'border-red-700 bg-red-50 text-red-900'
                  : 'border-red-400/70 bg-red-950/60 text-red-100'
              }`}
            >
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="wc-btn flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-amber-400 px-6 py-3.5 text-lg font-extrabold text-slate-950 shadow-porch hover:bg-amber-300 disabled:opacity-60"
          >
            <UserPlus className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{submitting ? 'Creating account...' : 'Sign up'}</span>
          </button>
        </form>
      )}
    </section>
  );
}
