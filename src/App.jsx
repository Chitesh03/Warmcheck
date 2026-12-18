import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, X } from 'lucide-react';
import Layout from './components/Layout';
import LocationGate from './components/LocationGate';
import HomePage from './pages/HomePage';
import ForecastPage from './pages/ForecastPage';
import ResidentPage from './pages/ResidentPage';
import ResidentAuthPage from './pages/ResidentAuthPage';
import VolunteerPage from './pages/VolunteerPage';
import VolunteerAuthPage from './pages/VolunteerAuthPage';
import SheltersPage from './pages/SheltersPage';
import {
  formatUSPhoneInput,
  getAuthSession,
  initAuthSession,
  logoutAll,
  subscribeAuthChange,
  updateCurrentUserPhone,
} from './services/auth';
import {
  getFontSizeMode,
  getHighContrastPreference,
  getLanguagePreference,
  getSavedLocation,
  getThemePreference,
  saveLocation,
  setFontSizeMode,
  setHighContrastPreference,
  setLanguagePreference,
  setThemePreference,
} from './services/data';
import { fetchTimezoneForCoords } from './services/weather';

const DEFAULT_FALLBACK_LOCATION = {
  lat: 41.8781,
  lng: -87.6298,
  shortName: 'Chicago',
  state: 'Illinois',
  displayName: 'Chicago, Illinois',
  timezone: 'America/Chicago',
  countryCode: 'US',
};

function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior = prefersReduced ? 'auto' : 'smooth';

    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior, block: 'start' });
        return;
      }
    }

    window.scrollTo({ top: 0, behavior });
  }, [pathname, hash]);

  return null;
}

function RedirectWithToast({ to, message, onNotify }) {
  useEffect(() => {
    if (message && onNotify) {
      onNotify(message);
    }
  }, [message, onNotify]);

  return <Navigate to={to} replace />;
}

function MissingPhoneGate() {
  const [phoneInput, setPhoneInput] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await updateCurrentUserPhone(phoneInput);
    } catch (err) {
      setError(err?.message || 'Enter a valid US phone number');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-lg rounded-2xl border-2 border-amber-500 bg-surface p-6 shadow-porch">
      <h1 className="font-display text-2xl font-extrabold text-ink">
        Add your US phone number
      </h1>
      <p className="mt-1 text-base text-ink-muted">
        Used only so volunteers can reach you in an emergency.
      </p>
      <form onSubmit={handleSave} noValidate className="mt-4 space-y-4">
        <div>
          <label htmlFor="gate-phone" className="block text-base font-bold text-ink">
            Phone number <span className="text-red-600">*</span>
          </label>
          <input
            id="gate-phone"
            type="tel"
            required
            value={phoneInput}
            onChange={(e) => {
              setPhoneInput(formatUSPhoneInput(e.target.value));
              if (error) setError('');
            }}
            placeholder="(555) 123-4567"
            className={`mt-1.5 min-h-[48px] w-full rounded-xl border-2 bg-canvas px-4 py-2.5 text-base text-ink ${
              error ? 'border-red-600' : 'border-edge focus:border-amber-500'
            }`}
          />
          {error && (
            <p role="alert" className="mt-1.5 text-sm font-bold text-red-600">
              {error}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={saving}
          className="wc-btn flex min-h-[52px] w-full items-center justify-center rounded-xl bg-amber-400 px-6 py-3 text-lg font-extrabold text-slate-950 hover:bg-amber-300"
        >
          {saving ? 'Saving...' : 'Save phone number & continue'}
        </button>
      </form>
    </div>
  );
}

function RequireRole({ allowedRole, session, onRedirect, children }) {
  const liveSession = getAuthSession();
  const active = liveSession.signedIn ? liveSession : session;

  if (!active?.signedIn) {
    return (
      <RedirectWithToast
        to="/"
        message={`Please sign in as a ${allowedRole} to open that page.`}
        onNotify={onRedirect}
      />
    );
  }

  if (active.role !== allowedRole) {
    const dest = active.role === 'volunteer' ? '/volunteer' : '/resident';
    const message =
      allowedRole === 'volunteer'
        ? 'That page is for volunteers only.'
        : 'That page is for residents only.';
    return <RedirectWithToast to={dest} message={message} onNotify={onRedirect} />;
  }

  if (!active.phone) {
    return <MissingPhoneGate />;
  }

  return children;
}

function PublicAuthRoute({ ownRole, session, onRedirect, children }) {
  const liveSession = getAuthSession();
  const active = liveSession.signedIn ? liveSession : session;

  if (active?.signedIn) {
    const dest = active.role === 'volunteer' ? '/volunteer' : '/resident';
    const message =
      active.role !== ownRole
        ? ownRole === 'volunteer'
          ? 'That page is for volunteers only.'
          : 'That page is for residents only.'
        : '';
    return <RedirectWithToast to={dest} message={message} onNotify={onRedirect} />;
  }

  return children;
}

function AppShell() {
  const navigate = useNavigate();
  const [session, setSession] = useState(() => getAuthSession());
  const [authReady, setAuthReady] = useState(false);
  const [location, setLocation] = useState(null);
  const [loadingLocation, setLoadingLocation] = useState(true);
  const [isChangingLocation, setIsChangingLocation] = useState(false);
  const [fontSizeMode, setFontSizeModeState] = useState('default');
  const [highContrast, setHighContrastState] = useState(false);
  const [lang, setLangState] = useState('en');
  const [theme, setTheme] = useState(() => {
    try {
      return document.documentElement.getAttribute('data-theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const [redirectToast, setRedirectToast] = useState('');
  const largerText = fontSizeMode !== 'default';

  const showRedirectToast = useCallback((message) => {
    setRedirectToast(message);
  }, []);

  useEffect(() => {
    if (!redirectToast) return undefined;
    const timer = window.setTimeout(() => setRedirectToast(''), 5000);
    return () => window.clearTimeout(timer);
  }, [redirectToast]);

  useEffect(() => {
    const unsubscribe = subscribeAuthChange(setSession);
    let active = true;
    initAuthSession()
      .then((nextSession) => {
        if (active) {
          setSession(nextSession);
          setAuthReady(true);
        }
      })
      .catch(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  function applyFontClasses(mode) {
    document.documentElement.classList.toggle('larger-text', mode === 'large');
    document.documentElement.classList.toggle('xl-text', mode === 'xlarge');
  }

  useEffect(() => {
    getFontSizeMode().then((mode) => {
      setFontSizeModeState(mode);
      applyFontClasses(mode);
    });

    getHighContrastPreference().then((enabled) => {
      setHighContrastState(enabled);
      document.documentElement.setAttribute('data-contrast', enabled ? 'high' : 'standard');
    });

    getLanguagePreference().then((savedLang) => {
      setLangState(savedLang);
      document.documentElement.setAttribute('lang', savedLang);
    });

    getThemePreference().then((savedTheme) => {
      setTheme(savedTheme);
      document.documentElement.setAttribute('data-theme', savedTheme);
    });
  }, []);

  useEffect(() => {
    let active = true;
    getSavedLocation()
      .then(async (saved) => {
        if (!active) return;
        setLocation(saved);
        setLoadingLocation(false);

        if (saved && !saved.timezone) {
          try {
            const timezone = await fetchTimezoneForCoords(saved.lat, saved.lng);
            if (active && timezone) {
              const updated = await saveLocation({ ...saved, timezone });
              if (active) setLocation(updated);
            }
          } catch {
            // Keep existing location if timezone backfill is unavailable
          }
        }
      })
      .catch(() => {
        if (active) setLoadingLocation(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleToggleLargerText() {
    const nextMode =
      fontSizeMode === 'default'
        ? 'large'
        : fontSizeMode === 'large'
          ? 'xlarge'
          : 'default';
    setFontSizeModeState(nextMode);
    applyFontClasses(nextMode);
    await setFontSizeMode(nextMode);
  }

  async function handleToggleHighContrast() {
    const next = !highContrast;
    setHighContrastState(next);
    document.documentElement.setAttribute('data-contrast', next ? 'high' : 'standard');
    await setHighContrastPreference(next);
  }

  async function handleToggleLanguage() {
    const next = lang === 'en' ? 'es' : 'en';
    setLangState(next);
    document.documentElement.setAttribute('lang', next);
    await setLanguagePreference(next);
  }

  async function handleToggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    await setThemePreference(next);
  }

  async function handleSelectLocation(nextLocation) {
    const saved = await saveLocation(nextLocation);
    setLocation(saved);
    setIsChangingLocation(false);
    return saved;
  }

  async function handleLogout() {
    const cleared = await logoutAll();
    setSession(cleared);
    navigate('/', { replace: true });
  }

  if (loadingLocation || !authReady) {
    return (
      <div className="min-h-screen bg-canvas porch-ambient text-ink flex items-center justify-center px-4">
        <p className="text-xl font-bold text-accent-text">Loading WarmCheck...</p>
      </div>
    );
  }

  if (isChangingLocation) {
    return (
      <LocationGate
        currentLocation={location}
        onSelectLocation={handleSelectLocation}
        onCancel={() => setIsChangingLocation(false)}
        largerText={largerText}
        onToggleLargerText={handleToggleLargerText}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  const effectiveLocation = location || DEFAULT_FALLBACK_LOCATION;

  return (
    <Layout
      location={location}
      onChangeLocation={() => setIsChangingLocation(true)}
      session={session}
      onLogout={handleLogout}
      largerText={largerText}
      fontSizeMode={fontSizeMode}
      onToggleLargerText={handleToggleLargerText}
      highContrast={highContrast}
      onToggleHighContrast={handleToggleHighContrast}
      lang={lang}
      onToggleLanguage={handleToggleLanguage}
      theme={theme}
      onToggleTheme={handleToggleTheme}
    >
      {redirectToast && (
        <div
          role="alert"
          className={`mb-4 flex items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-base font-bold shadow-porch ${
            theme === 'light'
              ? 'border-amber-700 bg-amber-50 text-amber-950'
              : 'border-amber-400 bg-amber-950/70 text-amber-100'
          }`}
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{redirectToast}</span>
          </span>
          <button
            type="button"
            onClick={() => setRedirectToast('')}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 hover:bg-black/10"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      <Routes>
        <Route
          path="/"
          element={
            <HomePage
              location={location}
              onChangeLocation={() => setIsChangingLocation(true)}
              session={session}
              theme={theme}
              lang={lang}
            />
          }
        />

        <Route
          path="/resident/start"
          element={
            <PublicAuthRoute ownRole="resident" session={session} onRedirect={showRedirectToast}>
              <ResidentAuthPage
                location={location}
                onSelectLocation={handleSelectLocation}
                theme={theme}
              />
            </PublicAuthRoute>
          }
        />

        <Route
          path="/volunteer/start"
          element={
            <PublicAuthRoute ownRole="volunteer" session={session} onRedirect={showRedirectToast}>
              <VolunteerAuthPage location={effectiveLocation} theme={theme} />
            </PublicAuthRoute>
          }
        />

        <Route
          path="/resident"
          element={
            <RequireRole allowedRole="resident" session={session} onRedirect={showRedirectToast}>
              <ResidentPage location={effectiveLocation} theme={theme} />
            </RequireRole>
          }
        />

        <Route
          path="/volunteer"
          element={
            <RequireRole allowedRole="volunteer" session={session} onRedirect={showRedirectToast}>
              <VolunteerPage location={effectiveLocation} theme={theme} />
            </RequireRole>
          }
        />

        <Route
          path="/forecast"
          element={<ForecastPage location={effectiveLocation} theme={theme} />}
        />

        <Route
          path="/shelters"
          element={<SheltersPage location={effectiveLocation} theme={theme} />}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <AppShell />
    </BrowserRouter>
  );
}
