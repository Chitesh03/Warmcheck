import { useEffect, useState } from 'react';
import VolunteerAuthPanel from '../components/VolunteerAuthPanel';
import VolunteerDashboard from '../components/VolunteerDashboard';
import { getVolunteerSession, signOutVolunteer } from '../services/auth';

export default function VolunteerPage({ location, theme }) {
  const [checkingSession, setCheckingSession] = useState(true);
  const [session, setSession] = useState({
    signedIn: false,
    name: '',
    age: null,
    email: '',
    phone: '',
    isDemo: false,
  });

  const cityLabel = location?.displayName || location?.shortName || 'your area';

  useEffect(() => {
    let active = true;
    getVolunteerSession()
      .then((loaded) => {
        if (!active) return;
        setSession(loaded);
        setCheckingSession(false);
      })
      .catch(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    const cleared = await signOutVolunteer();
    setSession(cleared);
  }

  if (checkingSession) {
    return (
      <div className="mx-auto w-full max-w-xl rounded-2xl border-2 border-edge bg-surface p-6 text-lg text-ink">
        Checking volunteer sign-in...
      </div>
    );
  }

  if (session.signedIn) {
    return (
      <VolunteerDashboard
        session={session}
        location={location}
        theme={theme}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      <VolunteerAuthPanel
        cityLabel={cityLabel}
        theme={theme}
        onAuthenticated={(nextSession) => setSession(nextSession)}
      />
    </div>
  );
}
