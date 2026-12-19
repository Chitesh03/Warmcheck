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
import PreparePage from './pages/PreparePage';
import ImpactPage from './pages/ImpactPage';
import AdminPage from './pages/AdminPage';
import { normalizeLang } from './utils/i18n';
import {
  getAuthSession,
  initAuthSession,
  logoutAll,
  subscribeAuthChange,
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
    const dest =
      active.role === 'admin'
        ? '/admin'
        : active.role === 'volunteer'
          ? '/volunteer'
          : '/resident';
    const message =
      allowedRole === 'volunteer'
        ? 'That page is for volunteers only.'
        : 'That page is for residents only.';
    return <RedirectWithToast to={dest} message={message} onNotify={onRedirect} />;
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

  async function handleToggleLanguage(nextLangArg) {
    const order = ['en', 'es', 'zh', 'hi'];
    const next =
      typeof nextLangArg === 'string'
        ? normalizeLang(nextLangArg)
        : order[(order.indexOf(normalizeLang(lang)) + 1) % order.length];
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
              <ResidentPage location={effectiveLocation} theme={theme} lang={lang} />
            </RequireRole>
          }
        />

        <Route
          path="/volunteer"
          element={
            <RequireRole allowedRole="volunteer" session={session} onRedirect={showRedirectToast}>
              <VolunteerPage location={effectiveLocation} theme={theme} lang={lang} />
            </RequireRole>
          }
        />

        <Route
          path="/prepare"
          element={<PreparePage location={effectiveLocation} theme={theme} lang={lang} />}
        />

        <Route
          path="/impact"
          element={<ImpactPage location={effectiveLocation} theme={theme} lang={lang} />}
        />

        <Route
          path="/admin"
          element={<AdminPage location={effectiveLocation} theme={theme} lang={lang} />}
        />

        <Route
          path="/forecast"
          element={<ForecastPage location={effectiveLocation} theme={theme} lang={lang} />}
        />

        <Route
          path="/shelters"
          element={<SheltersPage location={effectiveLocation} theme={theme} lang={lang} />}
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
