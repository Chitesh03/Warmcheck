import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import LocationGate from './components/LocationGate';
import HomePage from './pages/HomePage';
import ForecastPage from './pages/ForecastPage';
import ResidentPage from './pages/ResidentPage';
import ComingSoonPage from './pages/ComingSoonPage';
import {
  getLargerTextPreference,
  getSavedLocation,
  getThemePreference,
  saveLocation,
  setLargerTextPreference,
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

export default function App() {
  const [location, setLocation] = useState(null);
  const [loadingLocation, setLoadingLocation] = useState(true);
  const [isChangingLocation, setIsChangingLocation] = useState(false);
  const [largerText, setLargerText] = useState(false);
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    getLargerTextPreference().then((enabled) => {
      setLargerText(enabled);
      document.documentElement.classList.toggle('larger-text', enabled);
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
    const next = !largerText;
    setLargerText(next);
    document.documentElement.classList.toggle('larger-text', next);
    await setLargerTextPreference(next);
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

  if (loadingLocation) {
    return (
      <div className="min-h-screen bg-canvas porch-ambient text-ink flex items-center justify-center px-4">
        <p className="text-xl font-bold text-accent-text">Loading WarmCheck...</p>
      </div>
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
      <Layout
        location={location}
        onChangeLocation={() => setIsChangingLocation(true)}
        largerText={largerText}
        onToggleLargerText={handleToggleLargerText}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      >
        <Routes>
          <Route
            path="/"
            element={<HomePage location={location} largerText={largerText} theme={theme} />}
          />
          <Route
            path="/forecast"
            element={<ForecastPage location={location} theme={theme} />}
          />
          <Route path="/resident" element={<ResidentPage location={location} theme={theme} />} />
          <Route
            path="/volunteer"
            element={
              <ComingSoonPage
                title="Volunteer Dashboard"
                description={`Ready for Phase 2: glowing porch-light map markers around ${location.displayName}, priority score list, contacted/resolved actions, and demo controls.`}
                showHelpRequests
                location={location}
              />
            }
          />
          <Route
            path="/shelters"
            element={
              <ComingSoonPage
                title="Warming Shelters"
                description={`Ready for Phase 2: warming shelter map and accessible cards around ${location.displayName}.`}
              />
            }
          />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
