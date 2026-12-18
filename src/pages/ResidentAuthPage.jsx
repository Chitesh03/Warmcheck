import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Flame,
  HeartPulse,
  Loader2,
  LogIn,
  MapPin,
  Search,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  formatAndValidateUSPhone,
  formatUSPhoneInput,
  signInResident,
  signUpResident,
  updateCurrentUserPhone,
} from '../services/auth';
import { registerResident } from '../services/data';
import { searchCities, verifyUSLocation } from '../services/weather';

const QUICK_US_CITIES = [
  {
    lat: 41.8781,
    lng: -87.6298,
    shortName: 'Chicago',
    state: 'Illinois',
    displayName: 'Chicago, Illinois',
    timezone: 'America/Chicago',
    countryCode: 'US',
  },
  {
    lat: 40.7128,
    lng: -74.006,
    shortName: 'New York',
    state: 'New York',
    displayName: 'New York, New York',
    timezone: 'America/New_York',
    countryCode: 'US',
  },
  {
    lat: 44.9778,
    lng: -93.265,
    shortName: 'Minneapolis',
    state: 'Minnesota',
    displayName: 'Minneapolis, Minnesota',
    timezone: 'America/Chicago',
    countryCode: 'US',
  },
  {
    lat: 42.3601,
    lng: -71.0589,
    shortName: 'Boston',
    state: 'Massachusetts',
    displayName: 'Boston, Massachusetts',
    timezone: 'America/New_York',
    countryCode: 'US',
  },
  {
    lat: 42.8864,
    lng: -78.8784,
    shortName: 'Buffalo',
    state: 'New York',
    displayName: 'Buffalo, New York',
    timezone: 'America/New_York',
    countryCode: 'US',
  },
];

function ToggleRow({ id, label, hint, icon: Icon, checked, onChange }) {
  return (
    <label
      htmlFor={id}
      className={`wc-btn flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-xl border-2 p-4 ${
        checked
          ? 'border-amber-500 bg-amber-500/15 text-ink'
          : 'border-edge bg-canvas text-ink hover:bg-surface-hover'
      }`}
    >
      <span className="flex min-w-0 items-start gap-3">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-1 h-5 w-5 shrink-0 accent-amber-500"
        />
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-base font-bold text-ink">
            <Icon className="h-5 w-5 shrink-0 text-accent-text" aria-hidden="true" />
            <span>{label}</span>
          </span>
          {hint && <span className="mt-0.5 block text-sm text-ink-muted">{hint}</span>}
        </span>
      </span>

      <span
        className={`shrink-0 rounded-lg px-3 py-1 text-sm font-extrabold ${
          checked ? 'bg-amber-400 text-slate-950' : 'border border-edge bg-surface text-ink-muted'
        }`}
      >
        {checked ? 'Yes' : 'No'}
      </span>
    </label>
  );
}

export default function ResidentAuthPage({ location, onSelectLocation, theme }) {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('mode') === 'signup' ? 'signup' : 'login';
  const [tab, setTab] = useState(initialTab); // 'login' | 'signup'
  const navigate = useNavigate();

  function switchTab(nextTab) {
    setTab(nextTab);
    setLoginError('');
    setSubmitError('');
    setErrors({});
    setLoginPassword('');
    setSignupPassword('');
    setShowPassword(false);
    setShowSignupPassword(false);
  }

  // Log in state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [needsPhoneStep, setNeedsPhoneStep] = useState(false);
  const [missingPhoneInput, setMissingPhoneInput] = useState('');
  const [missingPhoneError, setMissingPhoneError] = useState('');

  // Sign up Step 1 fields (exact existing resident fields & validation)
  const [name, setName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [neighbourhood, setNeighbourhood] = useState('');
  const [livesAlone, setLivesAlone] = useState(false);
  const [hasHeating, setHasHeating] = useState(true);
  const [usesMedicalEquipment, setUsesMedicalEquipment] = useState(false);
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactRelationship, setEmergencyContactRelationship] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');

  // Sign up Step 2: "Where are you located?" (NEVER triggers browser GPS on load!)
  const [selectedCity, setSelectedCity] = useState(location || null);
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState([]);
  const [citySearching, setCitySearching] = useState(false);
  const [citySearchDone, setCitySearchDone] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoMessage, setGeoMessage] = useState('');

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const isLight = theme === 'light';

  async function handleLoginSubmit(event) {
    event.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const nextSession = await signInResident({ email: loginEmail, password: loginPassword });
      setLoginPassword('');
      if (!nextSession.phone) {
        setNeedsPhoneStep(true);
      } else {
        navigate('/resident', { replace: true });
      }
    } catch (err) {
      setLoginError(err?.message || 'Email or password is incorrect.');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleSaveMissingPhone(event) {
    event.preventDefault();
    setMissingPhoneError('');
    try {
      await updateCurrentUserPhone(missingPhoneInput);
      setNeedsPhoneStep(false);
      navigate('/resident', { replace: true });
    } catch (err) {
      setMissingPhoneError(err?.message || 'Enter a valid US phone number');
    }
  }

  async function handleCitySearch() {
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) {
      setErrors((prev) => ({ ...prev, location: 'Enter at least 2 letters of a US city.' }));
      return;
    }
    setErrors((prev) => ({ ...prev, location: '' }));
    setCitySearching(true);
    setCitySearchDone(true);
    try {
      const matches = await searchCities(trimmed);
      setCityResults(matches);
    } catch {
      setGeoMessage('City search unavailable right now. Choose a quick US city below.');
      setCityResults([]);
    } finally {
      setCitySearching(false);
    }
  }

  function handleUseCurrentLocation() {
    setGeoMessage('');
    setErrors((prev) => ({ ...prev, location: '' }));

    if (!navigator.geolocation) {
      setGeoMessage('Location detection is unavailable here. Search or pick a US city instead.');
      return;
    }

    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const verified = await verifyUSLocation(pos.coords.latitude, pos.coords.longitude);
          setSelectedCity(verified);
          setGeoMessage(`Location detected: ${verified.displayName}`);
        } catch (err) {
          if (err?.code === 'OUTSIDE_US') {
            setGeoMessage('WarmCheck only works in the US. Please select a US city manually.');
          } else {
            setGeoMessage('Could not verify your GPS location. Please pick your city manually.');
          }
        } finally {
          setGeoLoading(false);
        }
      },
      (err) => {
        setGeoLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoMessage('Location permission denied. You can search and select your city below.');
        } else {
          setGeoMessage('Could not detect your location. Please pick your city below.');
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  async function handleSignupSubmit(event) {
    event.preventDefault();
    const nextErrors = {};

    if (!name.trim()) {
      nextErrors.name = 'Please enter your name.';
    }

    const cleanEmail = signupEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (signupPassword.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    let formattedResidentPhone = '';
    if (!phone.trim()) {
      nextErrors.phone = 'Phone number is required';
    } else {
      try {
        formattedResidentPhone = formatAndValidateUSPhone(phone).formatted;
      } catch (err) {
        nextErrors.phone = err.message;
      }
    }

    if (!neighbourhood.trim()) {
      nextErrors.neighbourhood = 'Please enter your neighbourhood.';
    }
    if (!emergencyContactName.trim()) {
      nextErrors.emergencyContactName = 'Contact name is required';
    }
    if (!emergencyContactRelationship.trim()) {
      nextErrors.emergencyContactRelationship = 'Relationship is required';
    }

    let formattedEmergencyPhone = '';
    if (!emergencyContactPhone.trim()) {
      nextErrors.emergencyContactPhone = 'Phone number is required';
    } else {
      try {
        formattedEmergencyPhone = formatAndValidateUSPhone(emergencyContactPhone).formatted;
      } catch (err) {
        nextErrors.emergencyContactPhone = err.message;
      }
    }

    if (!selectedCity) {
      nextErrors.location = 'Please select your US city or press Use my current location.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError('');
    setSaving(true);

    try {
      await onSelectLocation(selectedCity);
      const cityDisplay = selectedCity.displayName || selectedCity.shortName || '';
      await signUpResident({
        fullName: name.trim(),
        email: cleanEmail,
        password: signupPassword,
        phone: formattedResidentPhone,
        city: cityDisplay,
        area: neighbourhood.trim(),
        livesAlone,
        hasHeating,
        usesMedicalEquipment,
        emergencyContact: {
          name: emergencyContactName.trim(),
          relationship: emergencyContactRelationship.trim(),
          phone: formattedEmergencyPhone,
        },
      });
      await registerResident({
        name: name.trim(),
        area: neighbourhood.trim(),
        phone: formattedResidentPhone,
        livesAlone,
        hasHeating,
        usesMedicalEquipment,
        emergencyContact: {
          name: emergencyContactName.trim(),
          relationship: emergencyContactRelationship.trim(),
          phone: formattedEmergencyPhone,
        },
      });
      setSignupPassword('');
      navigate('/resident', { replace: true });
    } catch (err) {
      setSubmitError(err?.message || 'Could not save your details. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <section className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-8">
        {/* Top Resident Welcome Banner — login view only */}
        {tab === 'login' && (
          <div
            className={`mb-4 rounded-xl border-2 px-4 py-2 text-center text-sm sm:text-base font-medium leading-snug break-words ${
              isLight
                ? 'border-amber-600 bg-amber-50 text-amber-900'
                : 'border-amber-400/80 bg-amber-500/15 text-amber-200'
            }`}
          >
            Welcome back. Stay warm, stay connected.
          </div>
        )}

        {tab === 'signup' && (
          <div className="mb-4">
            <button
              type="button"
              onClick={() => switchTab('login')}
              className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover"
            >
              <ArrowLeft className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
              <span>Back to log in</span>
            </button>
          </div>
        )}

        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/60 bg-amber-500/15 px-3.5 py-1 text-sm font-bold text-accent-text">
            <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Resident Access</span>
          </div>

          <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
            {needsPhoneStep
              ? 'Add your phone number'
              : tab === 'signup'
                ? 'Resident registration'
                : 'Resident log in'}
          </h1>
          <p className="text-base text-ink-muted">
            {needsPhoneStep
              ? 'Used only so volunteers can reach you in an emergency.'
              : tab === 'signup'
                ? 'Step 1: Enter your details. Step 2: Tell us where you are located.'
                : 'Sign in with your email and password to open your resident dashboard.'}
          </p>
        </div>

        {tab === 'login' ? (
          needsPhoneStep ? (
            <form onSubmit={handleSaveMissingPhone} noValidate className="mt-5 space-y-4">
              <div>
                <label htmlFor="res-missing-phone" className="block text-base font-bold text-ink">
                  Phone number <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
                </label>
                <input
                  id="res-missing-phone"
                  type="tel"
                  required
                  value={missingPhoneInput}
                  onChange={(e) => {
                    setMissingPhoneInput(formatUSPhoneInput(e.target.value));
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
          ) : (
            <>
              <form onSubmit={handleLoginSubmit} noValidate className="mt-6 space-y-5">
                <div>
                  <label htmlFor="res-auth-email" className="block text-lg font-bold text-ink">
                    Email
                  </label>
                  <input
                    id="res-auth-email"
                    type="email"
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="yourname@example.com"
                    className="mt-2 min-h-[52px] w-full rounded-xl border-2 border-edge bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
                  />
                </div>

                <div>
                  <label htmlFor="res-auth-password" className="block text-lg font-bold text-ink">
                    Password
                  </label>
                  <div className="mt-2 flex items-stretch gap-2">
                    <input
                      id="res-auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="min-h-[52px] min-w-0 flex-1 rounded-xl border-2 border-edge bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="wc-btn inline-flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-base font-bold text-ink hover:bg-surface-hover"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      <span>{showPassword ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                </div>

                {loginError && (
                  <p
                    role="alert"
                    className={`rounded-xl border-2 p-3 text-base font-bold ${
                      isLight
                        ? 'border-red-700 bg-red-50 text-red-900'
                        : 'border-red-400/70 bg-red-950/60 text-red-100'
                    }`}
                  >
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loggingIn}
                  className="wc-btn flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-edge bg-surface px-6 py-3.5 text-lg font-extrabold text-ink hover:bg-surface-hover disabled:opacity-60"
                >
                  <LogIn className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                  <span>{loggingIn ? 'Logging in...' : 'Log in'}</span>
                </button>
              </form>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => switchTab('signup')}
                  className="wc-btn flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-amber-500/80 bg-surface px-6 py-3.5 text-lg font-extrabold text-ink hover:bg-surface-hover"
                >
                  <UserPlus className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                  <span>Sign up as a resident</span>
                </button>
              </div>
            </>
          )
        ) : (
          <div className="mt-6">
            <form onSubmit={handleSignupSubmit} noValidate className="space-y-5">
              {/* Step 1: Resident details */}
              <div>
                <label htmlFor="resident-name" className="block text-base font-bold text-ink">
                  Full name
                </label>
                <input
                  id="resident-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                  }}
                  placeholder="e.g. Martha Kowalski"
                  className={`mt-2 min-h-[48px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                    errors.name ? 'border-red-600' : 'border-edge focus:border-amber-500'
                  }`}
                />
                {errors.name && (
                  <p role="alert" className={`mt-1.5 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                    {errors.name}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="resident-signup-email" className="block text-base font-bold text-ink">
                  Email <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
                </label>
                <input
                  id="resident-signup-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={signupEmail}
                  onChange={(e) => {
                    setSignupEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                  }}
                  placeholder="yourname@example.com"
                  className={`mt-2 min-h-[48px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                    errors.email ? 'border-red-600' : 'border-edge focus:border-amber-500'
                  }`}
                />
                {errors.email && (
                  <p role="alert" className={`mt-1.5 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                    {errors.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="resident-signup-password" className="block text-base font-bold text-ink">
                  Password <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
                </label>
                <div className="mt-2 flex items-stretch gap-2">
                  <input
                    id="resident-signup-password"
                    type={showSignupPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={signupPassword}
                    onChange={(e) => {
                      setSignupPassword(e.target.value);
                      if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                    }}
                    placeholder="At least 6 characters"
                    className={`min-h-[48px] min-w-0 flex-1 rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                      errors.password ? 'border-red-600' : 'border-edge focus:border-amber-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignupPassword((p) => !p)}
                    aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                    className="wc-btn inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-edge bg-surface px-3.5 text-base font-bold text-ink hover:bg-surface-hover"
                  >
                    {showSignupPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    <span>{showSignupPassword ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                {errors.password && (
                  <p role="alert" className={`mt-1.5 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                    {errors.password}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="resident-phone" className="block text-base font-bold text-ink">
                  Phone number <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
                </label>
                <input
                  id="resident-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(formatUSPhoneInput(e.target.value));
                    if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
                  }}
                  placeholder="(555) 123-4567"
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'resident-phone-note resident-phone-error' : 'resident-phone-note'}
                  className={`mt-2 min-h-[48px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                    errors.phone ? 'border-red-600' : 'border-edge focus:border-amber-500'
                  }`}
                />
                <p id="resident-phone-note" className="mt-1 text-sm font-medium text-ink-muted">
                  Used only so volunteers can reach you in an emergency.
                </p>
                {errors.phone && (
                  <p
                    id="resident-phone-error"
                    role="alert"
                    className={`mt-1.5 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
                  >
                    {errors.phone}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="resident-neighbourhood" className="block text-base font-bold text-ink">
                  Neighbourhood
                </label>
                <input
                  id="resident-neighbourhood"
                  type="text"
                  value={neighbourhood}
                  onChange={(e) => {
                    setNeighbourhood(e.target.value);
                    if (errors.neighbourhood) setErrors((prev) => ({ ...prev, neighbourhood: '' }));
                  }}
                  placeholder="e.g. West End, Oakwood, Northside"
                  className={`mt-2 min-h-[48px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                    errors.neighbourhood ? 'border-red-600' : 'border-edge focus:border-amber-500'
                  }`}
                />
                {errors.neighbourhood && (
                  <p role="alert" className={`mt-1.5 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                    {errors.neighbourhood}
                  </p>
                )}
              </div>

              <fieldset className="space-y-3 pt-1">
                <legend className="text-base font-bold text-ink">Household situation</legend>
                <ToggleRow
                  id="resident-lives-alone"
                  label="I live alone"
                  hint="Helps identify residents without someone nearby."
                  icon={User}
                  checked={livesAlone}
                  onChange={setLivesAlone}
                />
                <ToggleRow
                  id="resident-has-heating"
                  label="My home has working heating"
                  hint="Turn off if your heat is out or unreliable."
                  icon={Flame}
                  checked={hasHeating}
                  onChange={setHasHeating}
                />
                <ToggleRow
                  id="resident-medical-equipment"
                  label="I use powered medical equipment"
                  hint="For example: oxygen concentrator, CPAP, or home dialysis."
                  icon={HeartPulse}
                  checked={usesMedicalEquipment}
                  onChange={setUsesMedicalEquipment}
                />
              </fieldset>

              {/* Emergency contact */}
              <div className="space-y-3 rounded-xl border border-edge-subtle bg-canvas p-4">
                <p className="text-base font-bold text-ink">Emergency contact</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="resident-ec-name" className="block text-sm font-bold text-ink">
                      Contact name <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
                    </label>
                    <input
                      id="resident-ec-name"
                      type="text"
                      required
                      value={emergencyContactName}
                      onChange={(e) => {
                        setEmergencyContactName(e.target.value);
                        if (errors.emergencyContactName) setErrors((p) => ({ ...p, emergencyContactName: '' }));
                      }}
                      placeholder="e.g. Sarah Kowalski"
                      className={`mt-1 min-h-[48px] w-full rounded-xl border-2 bg-surface px-3.5 py-2 text-base text-ink ${
                        errors.emergencyContactName ? 'border-red-600' : 'border-edge focus:border-amber-500'
                      }`}
                    />
                    {errors.emergencyContactName && (
                      <p role="alert" className={`mt-1 text-sm font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                        {errors.emergencyContactName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="resident-ec-relationship" className="block text-sm font-bold text-ink">
                      Relationship <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
                    </label>
                    <input
                      id="resident-ec-relationship"
                      type="text"
                      required
                      value={emergencyContactRelationship}
                      onChange={(e) => {
                        setEmergencyContactRelationship(e.target.value);
                        if (errors.emergencyContactRelationship) {
                          setErrors((p) => ({ ...p, emergencyContactRelationship: '' }));
                        }
                      }}
                      placeholder="e.g., Daughter, Son, Neighbor, Friend"
                      className={`mt-1 min-h-[48px] w-full rounded-xl border-2 bg-surface px-3.5 py-2 text-base text-ink ${
                        errors.emergencyContactRelationship ? 'border-red-600' : 'border-edge focus:border-amber-500'
                      }`}
                    />
                    {errors.emergencyContactRelationship && (
                      <p role="alert" className={`mt-1 text-sm font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                        {errors.emergencyContactRelationship}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="resident-ec-phone" className="block text-sm font-bold text-ink">
                      Contact US phone <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
                    </label>
                    <input
                      id="resident-ec-phone"
                      type="tel"
                      required
                      value={emergencyContactPhone}
                      onChange={(e) => {
                        setEmergencyContactPhone(e.target.value);
                        if (errors.emergencyContactPhone) {
                          setErrors((p) => ({ ...p, emergencyContactPhone: '' }));
                        }
                      }}
                      placeholder="(212) 555-0123"
                      className={`mt-1 min-h-[48px] w-full rounded-xl border-2 bg-surface px-3.5 py-2 text-base text-ink ${
                        errors.emergencyContactPhone ? 'border-red-600' : 'border-edge focus:border-amber-500'
                      }`}
                    />
                    {errors.emergencyContactPhone && (
                      <p role="alert" className={`mt-1 text-sm font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                        {errors.emergencyContactPhone}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Step 2: "Where are you located?" */}
              <div className="space-y-3 rounded-xl border-2 border-amber-500/70 bg-canvas p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-base font-extrabold text-ink">Where are you located?</p>
                  {selectedCity && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1 text-sm font-extrabold text-slate-950">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>{selectedCity.displayName}</span>
                    </span>
                  )}
                </div>

                {/* Option B: Manual Use my current location (only asks when pressed) */}
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={geoLoading}
                  className="wc-btn inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2.5 text-base font-bold text-ink hover:border-amber-500 hover:bg-surface-hover"
                >
                  {geoLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Compass className="h-5 w-5 text-accent-text" aria-hidden="true" />
                  )}
                  <span>{geoLoading ? 'Checking US location...' : 'Use my current location'}</span>
                </button>

                {geoMessage && (
                  <p role="status" className="text-sm font-bold text-accent-text">
                    {geoMessage}
                  </p>
                )}

                {/* Option A: Search or pick a US city */}
                <div className="space-y-2 pt-1">
                  <label htmlFor="resident-city-search" className="block text-sm font-bold text-ink">
                    Or search / choose your US city
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                      <input
                        id="resident-city-search"
                        type="text"
                        value={cityQuery}
                        onChange={(e) => setCityQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCitySearch();
                          }
                        }}
                        placeholder="Type US city (e.g. Chicago, Buffalo)"
                        className="min-h-[48px] w-full rounded-xl border-2 border-edge bg-surface pl-9 pr-3 py-2 text-base text-ink placeholder:text-ink-muted"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCitySearch}
                      disabled={citySearching}
                      className="wc-btn min-h-[48px] rounded-xl border-2 border-edge bg-surface px-4 text-base font-bold text-ink hover:bg-surface-hover"
                    >
                      {citySearching ? '...' : 'Find city'}
                    </button>
                  </div>

                  {cityResults.length > 0 ? (
                    <ul className="space-y-1.5 pt-1">
                      {cityResults.map((c) => (
                        <li key={`${c.id || c.displayName}-${c.lat}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCity({
                                lat: c.lat,
                                lng: c.lng,
                                shortName: c.name,
                                state: c.admin1,
                                displayName: c.displayName,
                                timezone: c.timezone || '',
                                countryCode: 'US',
                              });
                              setErrors((prev) => ({ ...prev, location: '' }));
                            }}
                            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-edge bg-surface px-3.5 py-2 text-left text-base font-bold text-ink hover:border-amber-500"
                          >
                            <span className="flex items-center gap-2">
                              <MapPin className="h-4 w-4 text-amber-500" aria-hidden="true" />
                              <span>{c.displayName}</span>
                            </span>
                            <span className="text-sm text-accent-text">Select</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    citySearchDone &&
                    !citySearching && (
                      <p className="text-sm font-bold text-ink-muted">
                        No matching US city found. Pick one below or check spelling.
                      </p>
                    )
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {QUICK_US_CITIES.map((city) => {
                      const active = selectedCity?.displayName === city.displayName;
                      return (
                        <button
                          key={city.displayName}
                          type="button"
                          onClick={() => {
                            setSelectedCity(city);
                            setErrors((prev) => ({ ...prev, location: '' }));
                          }}
                          className={`rounded-xl border px-3 py-1.5 text-sm font-bold ${
                            active
                              ? 'border-amber-500 bg-amber-400 text-slate-950'
                              : 'border-edge bg-surface text-ink hover:bg-surface-hover'
                          }`}
                        >
                          {city.displayName}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {errors.location && (
                  <p role="alert" className={`text-sm font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                    {errors.location}
                  </p>
                )}
              </div>

              {submitError && (
                <p role="alert" className="rounded-xl border-2 border-red-600 p-3 text-base font-bold text-red-700">
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="wc-btn flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-lg font-extrabold text-slate-950 shadow-porch hover:bg-amber-300 disabled:opacity-60"
              >
                <UserPlus className="h-5 w-5" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save & continue to check-in'}</span>
              </button>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}
