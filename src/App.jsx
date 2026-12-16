import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import LocationGate from './components/LocationGate';
import HomePage from './pages/HomePage';
import ComingSoonPage from './pages/ComingSoonPage';
import { getSavedLocation, saveLocation } from './services/data';

export default function App() {
  const [location, setLocation] = useState(null);
  const [loadingLocation, setLoadingLocation] = useState(true);
  const [isChangingLocation, setIsChangingLocation] = useState(false);

  useEffect(() => {
    let active = true;
    getSavedLocation()
      .then((saved) => {
        if (active) {
          setLocation(saved);
          setLoadingLocation(false);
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

  async function handleSelectLocation(nextLocation) {
    const saved = await saveLocation(nextLocation);
    setLocation(saved);
    setIsChangingLocation(false);
  }

  if (loadingLocation) {
    return (
      <div className="min-h-screen bg-night-950 porch-ambient text-slate-100 flex items-center justify-center px-4">
        <p className="text-lg font-bold text-porch-300">Loading WarmCheck...</p>
      </div>
    );
  }

  if (!location || isChangingLocation) {
    return (
      <LocationGate
        currentLocation={location}
        onSelectLocation={handleSelectLocation}
        onCancel={location ? () => setIsChangingLocation(false) : null}
      />
    );
  }

  return (
    <BrowserRouter>
      <Layout
        location={location}
        onChangeLocation={() => setIsChangingLocation(true)}
      >
        <Routes>
          <Route path="/" element={<HomePage location={location} />} />
          <Route
            path="/resident"
            element={
              <ComingSoonPage
                title="Resident Check-In Page"
                description={`Ready for Phase 2: resident registration form in ${location.displayName}, I'm OK / I need help buttons, and last/next check-in times.`}
              />
            }
          />
          <Route
            path="/volunteer"
            element={
              <ComingSoonPage
                title="Volunteer Dashboard"
                description={`Ready for Phase 2: glowing porch-light map markers around ${location.displayName}, priority score list, contacted/resolved actions, and demo controls.`}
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
