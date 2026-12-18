import { useNavigate } from 'react-router-dom';
import VolunteerAuthPanel from '../components/VolunteerAuthPanel';

export default function VolunteerAuthPage({ location, theme }) {
  const navigate = useNavigate();
  const cityLabel = location?.displayName || location?.shortName || 'your area';

  return (
    <div className="mx-auto w-full max-w-xl">
      <VolunteerAuthPanel
        cityLabel={cityLabel}
        theme={theme}
        onAuthenticated={() => {
          navigate('/volunteer', { replace: true });
        }}
      />
    </div>
  );
}
