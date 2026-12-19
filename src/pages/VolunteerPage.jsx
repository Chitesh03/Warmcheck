import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import VolunteerAuthPanel from '../components/VolunteerAuthPanel';
import VolunteerDashboard from '../components/VolunteerDashboard';
import { getVolunteerSession, logoutAll } from '../services/auth';

export default function VolunteerPage({ location, theme, lang = 'en' }) {
  const navigate = useNavigate();
  const [checkingSession, setCheckingSession] = useState(true);
  const [session, setSession] = useState({
    signedIn: false,
    name: '',
    age: null,
    email: '',
    phone: '',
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
    await logoutAll();
    navigate('/', { replace: true });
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
        lang={lang}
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
