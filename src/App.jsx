import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Layout from './components/Layout';
import LocationGate from './components/LocationGate';
import RoleGate from './components/RoleGate';
import HomePage from './pages/HomePage';
import ForecastPage from './pages/ForecastPage';
import ResidentPage from './pages/ResidentPage';
import VolunteerPage from './pages/VolunteerPage';
import SheltersPage from './pages/SheltersPage';
import ComingSoonPage from './pages/ComingSoonPage';
import { clearSelectedRole, getSelectedRole } from './services/auth';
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

function PendingRouteRedirect({ targetRoute, onDone }) {
  const navigate = useNavigate();

  useEffect(() => {
    if (targetRoute) {
      navigate(targetRoute, { replace: true });
      onDone();
    }
  }, [targetRoute, navigate, onDone]);

  return null;
}

export default function App() {
  const [selectedRole, setSelectedRoleState] = useState(() => getSelectedRole());
  const [pendingRoute, setPendingRoute] = useState(null);
  const [location, setLocation] = useState(null);
  const [loadingLocation, setLoadingLocation] = useState(true);
  const [isChangingLocation, setIsChangingLocation] = useState(false);
  const [fontSizeMode, setFontSizeModeState] = useState('default');
  const [highContrast, setHighContrastState] = useState(false);
  const [lang, setLangState] = useState('en');
  const [theme, setTheme] = useState('dark');
  const largerText = fontSizeMode !== 'default';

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
            // Keep existing location if timezone backfill is temporarily unavailable
          }
        }
      })
      .catch(() => {
        if (active) {
          setLoadingLocation(false);
        }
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
  }

  function handleRoleComplete({ role, destination }) {
    setSelectedRoleState(role);
    if (destination) {
      setPendingRoute(destination);
    }
  }

  function handleSwitchRole() {
    clearSelectedRole();
    setSelectedRoleState(null);
    setPendingRoute(null);
  }

  if (loadingLocation) {
    return (
      <div className="min-h-screen bg-canvas porch-ambient text-ink flex items-center justify-center px-4">
        <p className="text-xl font-bold text-accent-text">Loading WarmCheck...</p>
      </div>
    );
  }

  if (!selectedRole) {
    return (
      <RoleGate
        location={location}
        onComplete={handleRoleComplete}
        largerText={largerText}
        onToggleLargerText={handleToggleLargerText}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  if (!location || isChangingLocation) {
    return (
      <LocationGate
        currentLocation={location}
        onSelectLocation={handleSelectLocation}
        onCancel={location ? () => setIsChangingLocation(false) : null}
        largerText={largerText}
        onToggleLargerText={handleToggleLargerText}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  return (
    <BrowserRouter>
      <ScrollManager />
      <PendingRouteRedirect targetRoute={pendingRoute} onDone={() => setPendingRoute(null)} />
      <Layout
        location={location}
        onChangeLocation={() => setIsChangingLocation(true)}
        onSwitchRole={handleSwitchRole}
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
        <Routes>
          <Route
            path="/"
            element={
              <HomePage location={location} largerText={largerText} theme={theme} lang={lang} />
            }
          />
          <Route
            path="/forecast"
            element={<ForecastPage location={location} theme={theme} lang={lang} />}
          />
          <Route
            path="/resident"
            element={<ResidentPage location={location} theme={theme} lang={lang} />}
          />
          <Route
            path="/volunteer"
            element={<VolunteerPage location={location} theme={theme} lang={lang} />}
          />
          <Route
            path="/shelters"
            element={<SheltersPage location={location} theme={theme} lang={lang} />}
          />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
