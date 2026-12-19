import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Car,
  CheckCircle2,
  CheckSquare,
  Clock,
  Compass,
  Droplets,
  Edit3,
  Flame,
  HeartPulse,
  Home,
  Loader2,
  MapPin,
  MessageSquarePlus,
  PhoneCall,
  Pill,
  ShieldAlert,
  Square,
  ThermometerSnowflake,
  User,
  Utensils,
  Wrench,
  X,
  ZapOff,
} from 'lucide-react';
import HelpLocationPickerMap from '../components/HelpLocationPickerMap';
import {
  getCurrentResident,
  getStatusDisplay,
  registerResident,
  saveEmergencyDebrief,
  submitCheckIn,
  submitOutageReport,
} from '../services/data';
import {
  activateResidentSession,
  formatAndValidateUSPhone,
  formatUSPhoneInput,
} from '../services/auth';
import { geocodeUSAddress, verifyUSLocation } from '../services/weather';
import {
  formatLocationDateTime,
  getCheckInTimeStatus,
  resolveUSCityTimezone,
} from '../utils/formatTime';

const OUTAGE_ISSUES = [
  { id: 'No heat / furnace failure', label: 'No heat / furnace failure', icon: Flame },
  { id: 'Power outage', label: 'Power outage', icon: ZapOff },
  { id: 'Frozen / burst pipes', label: 'Frozen / burst pipes', icon: Droplets },
  { id: 'Drafts / low fuel', label: 'Drafts / low fuel', icon: ThermometerSnowflake },
];

const OUTAGE_STAGES = [
  { key: 'received', label: 'Received' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'resolved', label: 'Resolved' },
];

const HELP_CHOICES = [
  { id: 'No heat', label: 'No heat', icon: Flame },
  { id: 'Medical problem', label: 'Medical problem', icon: HeartPulse },
  { id: 'Food or water', label: 'Food or water', icon: Utensils },
  { id: 'Medication', label: 'Medication', icon: Pill },
  { id: 'Power outage', label: 'Power outage', icon: ZapOff },
  { id: 'Transport to a shelter', label: 'Transport to a shelter', icon: Car },
  { id: 'Something else', label: 'Something else', icon: MessageSquarePlus },
];

function getStatusStyles(statusKey, isLight) {
  switch (statusKey) {
    case 'safe':
      return {
        card: isLight
          ? 'border-emerald-700 bg-emerald-50'
          : 'border-emerald-500/60 bg-emerald-950/30',
        pill: 'bg-emerald-500 text-slate-950',
        icon: CheckCircle2,
      };
    case 'due':
      return {
        card: isLight
          ? 'border-amber-700 bg-amber-50'
          : 'border-amber-400/70 bg-amber-950/35',
        pill: 'bg-amber-400 text-slate-950',
        icon: Clock,
      };
    case 'missed':
    case 'overdue':
      return {
        card: isLight ? 'border-red-700 bg-red-50' : 'border-red-500/70 bg-red-950/45',
        pill: 'bg-red-600 text-white',
        icon: AlertTriangle,
      };
    case 'needs_help':
    default:
      return {
        card: isLight ? 'border-red-700 bg-red-50' : 'border-red-500/80 bg-red-950/60',
        pill: 'bg-red-600 text-white',
        icon: ShieldAlert,
      };
  }
}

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
          checked ? 'bg-amber-400 text-slate-950' : 'bg-surface border border-edge text-ink-muted'
        }`}
      >
        {checked ? 'Yes' : 'No'}
      </span>
    </label>
  );
}

export default function ResidentPage({ location, theme }) {
  const [resident, setResident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [neighbourhood, setNeighbourhood] = useState('');
  const [livesAlone, setLivesAlone] = useState(false);
  const [hasHeating, setHasHeating] = useState(true);
  const [usesMedicalEquipment, setUsesMedicalEquipment] = useState(false);
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactRelationship, setEmergencyContactRelationship] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [actionError, setActionError] = useState('');

  // Utility / heating outage reporting state
  const [selectedOutageIssue, setSelectedOutageIssue] = useState('');
  const [outageDetails, setOutageDetails] = useState('');
  const [outageSubmitting, setOutageSubmitting] = useState(false);
  const [outageMessage, setOutageMessage] = useState('');
  const [debriefNote, setDebriefNote] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Help request dialog state (Step 1: choices, Step 2: exact emergency location)
  const [helpDialogOpen, setHelpDialogOpen] = useState(false);
  const [helpStep, setHelpStep] = useState('choices');
  const [selectedHelpChoices, setSelectedHelpChoices] = useState([]);
  const [otherHelpText, setOtherHelpText] = useState('');
  const [helpAddress, setHelpAddress] = useState('');
  const [exactCoords, setExactCoords] = useState(null);
  const [coordsSource, setCoordsSource] = useState(null);
  const [addressLookupLoading, setAddressLookupLoading] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [helpDialogError, setHelpDialogError] = useState('');

  const isLight = theme === 'light';

  const loadCurrent = useCallback(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    getCurrentResident()
      .then((current) => {
        if (!active) return;
        if (current) {
          setResident(current);
          setName(current.name);
          setPhone(current.phone || '');
          setNeighbourhood(current.area);
          setLivesAlone(Boolean(current.livesAlone));
          setHasHeating(Boolean(current.hasHeating));
          setUsesMedicalEquipment(Boolean(current.usesMedicalEquipment));
          setEmergencyContactName(current.emergencyContact?.name || '');
          setEmergencyContactRelationship(current.emergencyContact?.relationship || '');
          setEmergencyContactPhone(current.emergencyContact?.phone || '');
        }
        setLoading(false);
      })
      .catch((err) => {
        if (active) {
          setLoadError(err?.message || 'Could not load your resident check-in profile.');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => loadCurrent(), [loadCurrent]);

  // Live 1-minute re-evaluation so overdue status & timer update without page refresh
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!helpDialogOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setHelpDialogOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [helpDialogOpen]);

  function openEditForm() {
    if (!resident) return;
    setName(resident.name);
    setPhone(resident.phone || '');
    setNeighbourhood(resident.area);
    setLivesAlone(Boolean(resident.livesAlone));
    setHasHeating(Boolean(resident.hasHeating));
    setUsesMedicalEquipment(Boolean(resident.usesMedicalEquipment));
    setEmergencyContactName(resident.emergencyContact?.name || '');
    setEmergencyContactRelationship(resident.emergencyContact?.relationship || '');
    setEmergencyContactPhone(resident.emergencyContact?.phone || '');
    setErrors({});
    setActionError('');
    setIsEditing(true);
  }

  function openHelpDialog() {
    setHelpStep('choices');
    setSelectedHelpChoices(resident?.helpRequest?.choices || []);
    setOtherHelpText(resident?.helpRequest?.otherText || '');
    setHelpAddress(resident?.helpRequest?.address || '');
    if (
      resident?.helpRequest?.locationPrecision === 'exact' &&
      typeof resident.helpRequest.lat === 'number' &&
      typeof resident.helpRequest.lng === 'number'
    ) {
      setExactCoords({ lat: resident.helpRequest.lat, lng: resident.helpRequest.lng });
      setCoordsSource(resident?.helpRequest?.address ? 'address' : 'pin');
    } else {
      setExactCoords(null);
      setCoordsSource(null);
    }
    setGeoError('');
    setHelpDialogError('');
    setHelpDialogOpen(true);
  }

  function toggleHelpChoice(choiceId) {
    setHelpDialogError('');
    setSelectedHelpChoices((prev) =>
      prev.includes(choiceId) ? prev.filter((item) => item !== choiceId) : [...prev, choiceId]
    );
  }

  function handleContinueToLocation(event) {
    event.preventDefault();
    if (selectedHelpChoices.length === 0) {
      setHelpDialogError('Choose at least one option, or press Cancel.');
      return;
    }

    if (
      selectedHelpChoices.includes('Something else') &&
      selectedHelpChoices.length === 1 &&
      !otherHelpText.trim()
    ) {
      setHelpDialogError('Please type a short note describing what help you need.');
      return;
    }

    setHelpDialogError('');
    setHelpStep('location');
  }

  function handleUseCurrentEmergencyLocation() {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('Location detection is unavailable here. Drag the pin on the map or skip.');
      return;
    }

    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const exactLat = position.coords.latitude;
          const exactLng = position.coords.longitude;
          await verifyUSLocation(exactLat, exactLng);
          setExactCoords({ lat: exactLat, lng: exactLng });
          setCoordsSource('gps');
          setGeoError('');
        } catch (error) {
          if (error?.code === 'OUTSIDE_US') {
            setGeoError('WarmCheck only works in the United States.');
          } else {
            setGeoError('Could not verify your location. You can drag the pin on the map or skip.');
          }
        } finally {
          setGeoLoading(false);
        }
      },
      (error) => {
        setGeoLoading(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGeoError('Location permission was denied. Place the pin on the map or skip.');
        } else {
          setGeoError('Could not detect your location. Place the pin on the map or skip.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  async function handleLookupHelpAddress() {
    const trimmed = helpAddress.trim();
    if (!trimmed) {
      setGeoError('Enter a street address or intersection first.');
      return null;
    }
    setGeoError('');
    setHelpDialogError('');
    setAddressLookupLoading(true);
    try {
      const cityHint = resident?.city || location?.displayName || location?.shortName || '';
      const found = await geocodeUSAddress(trimmed, cityHint);
      if (!found) {
        setGeoError(
          'Could not find that exact street on the map. Tap or drag the pin on the map, or use your current location.'
        );
        return null;
      }
      const nextCoords = { lat: found.lat, lng: found.lng };
      setExactCoords(nextCoords);
      setCoordsSource('address');
      return nextCoords;
    } catch {
      setGeoError('Address lookup failed. Please tap or drag the pin on the map.');
      return null;
    } finally {
      setAddressLookupLoading(false);
    }
  }

  async function submitHelpRequest(useExactLocation) {
    if (!resident) return;
    setHelpDialogError('');
    setActionError('');
    setCheckingIn(true);

    try {
      let resolvedExact = useExactLocation ? exactCoords : null;
      if (useExactLocation && !resolvedExact && helpAddress.trim()) {
        const cityHint = resident?.city || location?.displayName || location?.shortName || '';
        const geocoded = await geocodeUSAddress(helpAddress.trim(), cityHint);
        if (geocoded) {
          resolvedExact = { lat: geocoded.lat, lng: geocoded.lng };
          setExactCoords(resolvedExact);
        } else {
          setGeoError(
            'Could not match that exact street address. Please tap/drag the pin on the map or tap "Send with approximate location" below.'
          );
          setCheckingIn(false);
          return;
        }
      }

      const updated = await submitCheckIn(resident.id, 'needs_help', {
        choices: selectedHelpChoices,
        otherText: selectedHelpChoices.includes('Something else') ? otherHelpText.trim() : '',
        address: helpAddress.trim(),
        exactLocation: resolvedExact,
      });
      setResident(updated);
      setHelpDialogOpen(false);
    } catch (err) {
      setHelpDialogError(err?.message || 'Could not save your request. Please try again.');
    } finally {
      setCheckingIn(false);
    }
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    const nextErrors = {};

    if (!name.trim()) {
      nextErrors.name = 'Please enter your name.';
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

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setActionError('');
    setSaving(true);

    try {
      const saved = await registerResident({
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
      await activateResidentSession({ name: name.trim(), phone: formattedResidentPhone });
      setResident(saved);
      setIsEditing(false);
    } catch (err) {
      setActionError(err?.message || 'Could not save your details. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleOkCheckIn() {
    if (!resident) return;
    setActionError('');
    setCheckingIn(true);
    try {
      const updated = await submitCheckIn(resident.id, 'ok');
      setResident(updated);
    } catch (err) {
      setActionError(err?.message || 'Could not save your check-in. Please try again.');
    } finally {
      setCheckingIn(false);
    }
  }

  async function handleOutageSubmit(event) {
    event.preventDefault();
    if (!resident || !selectedOutageIssue) return;
    setOutageSubmitting(true);
    setOutageMessage('');
    setActionError('');
    try {
      const updated = await submitOutageReport(resident.id, {
        issueType: selectedOutageIssue,
        details: outageDetails,
      });
      setResident(updated);
      setSelectedOutageIssue('');
      setOutageDetails('');
      setOutageMessage('Outage report saved and queued for volunteer follow-up.');
    } catch (err) {
      setActionError(err?.message || 'Could not submit outage report.');
    } finally {
      setOutageSubmitting(false);
    }
  }

  async function handleDebriefSubmit(reachedInTime) {
    if (!resident) return;
    const updated = await saveEmergencyDebrief(resident.id, {
      reachedInTime,
      note: debriefNote,
    });
    setResident(updated);
    setDebriefNote('');
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-2xl rounded-2xl border border-edge bg-surface p-6 text-lg text-ink">
        Loading your resident check-in profile...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className={`mx-auto w-full max-w-2xl rounded-2xl border-2 p-6 text-center space-y-4 ${
          isLight ? 'border-red-700 bg-red-50 text-red-950' : 'border-red-400 bg-red-950/60 text-red-50'
        }`}
      >
        <p className="text-xl font-extrabold">Unable to load your profile</p>
        <p className="text-base">{loadError}</p>
        <button
          type="button"
          onClick={loadCurrent}
          className="wc-btn inline-flex min-h-[48px] items-center justify-center rounded-xl bg-amber-400 px-6 py-2.5 text-base font-extrabold text-slate-950 hover:bg-amber-300"
        >
          Try again
        </button>
      </div>
    );
  }

  const showForm = !resident || isEditing;
  const cityLabel = location?.displayName || location?.shortName || 'Your location';

  if (showForm) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <section className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-8">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/60 bg-amber-500/15 px-3.5 py-1 text-sm font-bold text-accent-text">
              {cityLabel}
            </span>
            <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
              {isEditing ? 'Edit your details' : 'Resident registration'}
            </h1>
            <p className="text-base text-ink-muted">
              Share a few details so check-ins reflect your home situation during cold weather.
            </p>
          </div>

          <form onSubmit={handleFormSubmit} noValidate className="mt-6 space-y-5">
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
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'resident-name-error' : undefined}
                className={`mt-2 min-h-[48px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                  errors.name ? 'border-red-600' : 'border-edge focus:border-amber-500'
                }`}
              />
              {errors.name && (
                <p
                  id="resident-name-error"
                  role="alert"
                  className={`mt-2 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
                >
                  {errors.name}
                </p>
              )}
            </div>

              <div>
                <label htmlFor="resident-phone-edit" className="block text-base font-bold text-ink">
                  Phone number <span className={isLight ? 'text-red-700' : 'text-red-400'}>*</span>
                </label>
                <input
                  id="resident-phone-edit"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhone(formatUSPhoneInput(e.target.value));
                    if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
                  }}
                  placeholder="(555) 123-4567"
                  className={`mt-2 min-h-[48px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                    errors.phone ? 'border-red-600' : 'border-edge focus:border-amber-500'
                  }`}
                />
                <p className="mt-1 text-sm font-medium text-ink-muted">
                  Used only so volunteers can reach you in an emergency.
                </p>
                {errors.phone && (
                  <p role="alert" className={`mt-1.5 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                    {errors.phone}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="resident-neighbourhood"
                  className="block text-base font-bold text-ink"
                >
                Neighbourhood
              </label>
              <input
                id="resident-neighbourhood"
                type="text"
                value={neighbourhood}
                onChange={(e) => {
                  setNeighbourhood(e.target.value);
                  if (errors.neighbourhood) {
                    setErrors((prev) => ({ ...prev, neighbourhood: '' }));
                  }
                }}
                placeholder="e.g. West End, Oakwood, Northside"
                aria-invalid={Boolean(errors.neighbourhood)}
                aria-describedby={
                  errors.neighbourhood ? 'resident-neighbourhood-error' : undefined
                }
                className={`mt-2 min-h-[48px] w-full rounded-xl border-2 bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted ${
                  errors.neighbourhood ? 'border-red-600' : 'border-edge focus:border-amber-500'
                }`}
              />
              {errors.neighbourhood && (
                <p
                  id="resident-neighbourhood-error"
                  role="alert"
                  className={`mt-2 text-base font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
                >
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

            {/* Emergency Contact */}
            <div className="space-y-3 rounded-xl border border-edge-subtle bg-canvas p-4">
              <p className="text-base font-bold text-ink">
                Emergency contact
              </p>
              <p className="text-sm text-ink-muted">
                Used only if two consecutive check-ins or a 10:00 AM escalation go unanswered.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="resident-ec-name" className="block text-sm font-bold text-ink">
                    Contact name{' '}
                    <span className={isLight ? 'text-red-700' : 'text-red-400'} aria-hidden="true">
                      *
                    </span>
                  </label>
                  <input
                    id="resident-ec-name"
                    type="text"
                    required
                    value={emergencyContactName}
                    onChange={(e) => {
                      setEmergencyContactName(e.target.value);
                      if (errors.emergencyContactName) {
                        setErrors((prev) => ({ ...prev, emergencyContactName: '' }));
                      }
                    }}
                    placeholder="e.g. Sarah Kowalski"
                    aria-invalid={Boolean(errors.emergencyContactName)}
                    aria-describedby={
                      errors.emergencyContactName ? 'resident-ec-name-error' : undefined
                    }
                    className={`mt-1 min-h-[48px] w-full rounded-xl border-2 bg-surface px-3.5 py-2 text-base text-ink placeholder:text-ink-muted ${
                      errors.emergencyContactName
                        ? 'border-red-600'
                        : 'border-edge focus:border-amber-500'
                    }`}
                  />
                  {errors.emergencyContactName && (
                    <p
                      id="resident-ec-name-error"
                      role="alert"
                      className={`mt-1 text-sm font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
                    >
                      {errors.emergencyContactName}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="resident-ec-relationship"
                    className="block text-sm font-bold text-ink"
                  >
                    Relationship{' '}
                    <span className={isLight ? 'text-red-700' : 'text-red-400'} aria-hidden="true">
                      *
                    </span>
                  </label>
                  <input
                    id="resident-ec-relationship"
                    type="text"
                    required
                    value={emergencyContactRelationship}
                    onChange={(e) => {
                      setEmergencyContactRelationship(e.target.value);
                      if (errors.emergencyContactRelationship) {
                        setErrors((prev) => ({ ...prev, emergencyContactRelationship: '' }));
                      }
                    }}
                    placeholder="e.g., Daughter, Son, Neighbor, Friend"
                    aria-invalid={Boolean(errors.emergencyContactRelationship)}
                    aria-describedby={
                      errors.emergencyContactRelationship
                        ? 'resident-ec-relationship-error'
                        : undefined
                    }
                    className={`mt-1 min-h-[48px] w-full rounded-xl border-2 bg-surface px-3.5 py-2 text-base text-ink placeholder:text-ink-muted ${
                      errors.emergencyContactRelationship
                        ? 'border-red-600'
                        : 'border-edge focus:border-amber-500'
                    }`}
                  />
                  {errors.emergencyContactRelationship && (
                    <p
                      id="resident-ec-relationship-error"
                      role="alert"
                      className={`mt-1 text-sm font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
                    >
                      {errors.emergencyContactRelationship}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="resident-ec-phone" className="block text-sm font-bold text-ink">
                    Contact US phone{' '}
                    <span className={isLight ? 'text-red-700' : 'text-red-400'} aria-hidden="true">
                      *
                    </span>
                  </label>
                  <input
                    id="resident-ec-phone"
                    type="tel"
                    required
                    value={emergencyContactPhone}
                    onChange={(e) => {
                      setEmergencyContactPhone(e.target.value);
                      if (errors.emergencyContactPhone) {
                        setErrors((prev) => ({ ...prev, emergencyContactPhone: '' }));
                      }
                    }}
                    placeholder="(212) 555-0123"
                    aria-invalid={Boolean(errors.emergencyContactPhone)}
                    aria-describedby={
                      errors.emergencyContactPhone ? 'resident-ec-phone-error' : undefined
                    }
                    className={`mt-1 min-h-[48px] w-full rounded-xl border-2 bg-surface px-3.5 py-2 text-base text-ink placeholder:text-ink-muted ${
                      errors.emergencyContactPhone
                        ? 'border-red-600'
                        : 'border-edge focus:border-amber-500'
                    }`}
                  />
                  {errors.emergencyContactPhone && (
                    <p
                      id="resident-ec-phone-error"
                      role="alert"
                      className={`mt-1 text-sm font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}
                    >
                      {errors.emergencyContactPhone}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {actionError && (
              <p
                role="alert"
                className={`rounded-xl border-2 p-3 text-base font-bold ${
                  isLight
                    ? 'border-red-700 bg-red-50 text-red-900'
                    : 'border-red-400/70 bg-red-950/60 text-red-100'
                }`}
              >
                {actionError}
              </p>
            )}

            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <button
                type="submit"
                disabled={saving}
                className="wc-btn inline-flex min-h-[56px] w-full items-center justify-center rounded-xl bg-amber-400 px-6 py-3.5 text-lg font-extrabold text-slate-950 shadow-porch hover:bg-amber-300 disabled:opacity-60 sm:flex-1"
              >
                {saving ? 'Saving...' : isEditing ? 'Save details' : 'Save & continue to check-in'}
              </button>

              {isEditing && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setErrors({});
                    setActionError('');
                  }}
                  className="wc-btn inline-flex min-h-[56px] w-full items-center justify-center rounded-xl border-2 border-edge bg-surface px-6 py-3.5 text-base font-bold text-ink hover:bg-surface-hover sm:w-auto"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
    );
  }

  const cityTimezone = resolveUSCityTimezone(location);
  const timeStatus = getCheckInTimeStatus(resident.nextCheckInAt, cityTimezone, nowMs);
  const statusMeta = getStatusDisplay(resident, nowMs);
  const style = getStatusStyles(statusMeta.key, isLight);
  const StatusIcon = style.icon;
  const lastCheckInText =
    formatLocationDateTime(resident.lastCheckInAt, cityTimezone) || 'Not checked in yet';
  const medicalSelectedInDialog = selectedHelpChoices.includes('Medical problem');
  const otherSelectedInDialog = selectedHelpChoices.includes('Something else');

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      {/* Resident Identity & Current Status Card */}
      <section className={`wc-card-enter wc-surface-card rounded-2xl border-2 p-5 sm:p-7 ${style.card}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-bold uppercase tracking-wide text-ink-muted">
              {cityLabel}
            </p>
            <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
              {resident.name}
            </h1>
            <p className="inline-flex items-center gap-1.5 text-base font-bold text-ink-muted">
              <Home className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
              <span>Neighbourhood: {resident.area}</span>
            </p>
            {resident.phone && (
              <p className="text-sm font-bold text-ink-muted">
                Emergency phone: {resident.phone}
              </p>
            )}
          </div>

          <div className="flex flex-col items-end gap-2">
            <span
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-1.5 text-base font-extrabold ${style.pill}`}
            >
              <StatusIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Status: {statusMeta.label}</span>
            </span>
            <a
              href="#checkin"
              className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-base font-extrabold text-slate-950 shadow-porch hover:bg-amber-300"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Check in</span>
            </a>
          </div>
        </div>

        {/* Saved Help Request Box (never claims anyone has been notified) */}
        {resident.status === 'needs_help' && (
          <div
            role="alert"
            className={`mt-5 space-y-3 rounded-xl border-2 p-4 ${
              isLight
                ? 'border-red-700 bg-white text-red-950'
                : 'border-red-400 bg-canvas/90 text-slate-100'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-lg font-extrabold">Your request is saved.</p>
              <a
                href="tel:911"
                className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-base font-extrabold text-white hover:bg-red-500"
              >
                <PhoneCall className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Call 911 in an emergency</span>
              </a>
            </div>

            {resident.helpRequest?.choices?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {resident.helpRequest.choices.map((choice) => (
                  <span
                    key={choice}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-extrabold ${
                      isLight
                        ? 'border-red-300 bg-red-50 text-red-950'
                        : 'border-red-400/50 bg-red-950/70 text-red-100'
                    }`}
                  >
                    {choice}
                  </span>
                ))}
              </div>
            )}

            {resident.helpRequest?.otherText && (
              <p className="text-base">
                <strong>Note:</strong> {resident.helpRequest.otherText}
              </p>
            )}

            {resident.helpRequest?.address && (
              <p className="text-base">
                <strong>Address:</strong> {resident.helpRequest.address}
              </p>
            )}

            {resident.helpRequest?.locationPrecision && (
              <p className="inline-flex items-center gap-1.5 text-sm font-extrabold">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {resident.helpRequest.locationPrecision === 'exact'
                    ? 'Exact location saved'
                    : 'Approximate location'}
                </span>
              </p>
            )}

            {resident.helpRequest?.requestedAt && (
              <p className="text-sm font-bold opacity-85">
                Saved at: {formatLocationDateTime(resident.helpRequest.requestedAt, cityTimezone)}
              </p>
            )}
          </div>
        )}

        {/* Last & Next Check-In Times (always local timezone, never shows past dates as Next check-in) */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-edge-subtle bg-surface p-4">
            <p className="text-sm font-bold uppercase tracking-wide text-ink-muted">
              Last check-in
            </p>
            <p className="mt-1 text-lg font-bold text-ink">{lastCheckInText}</p>
          </div>

          <div className="rounded-xl border border-edge-subtle bg-surface p-4">
            <p className="text-sm font-bold uppercase tracking-wide text-ink-muted">
              Next check-in
            </p>
            {resident.status === 'needs_help' ? (
              <p className={`mt-1 text-lg font-bold ${isLight ? 'text-red-700' : 'text-red-300'}`}>
                Follow-up needed now
              </p>
            ) : timeStatus.isOverdue ? (
              <div className="mt-1 space-y-2.5">
                <p
                  role="alert"
                  className={`text-lg font-extrabold ${isLight ? 'text-red-700' : 'text-red-300'}`}
                >
                  {timeStatus.overdueText}
                </p>
                <button
                  type="button"
                  disabled={checkingIn}
                  onClick={handleOkCheckIn}
                  className="wc-btn inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-base font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>Check in now</span>
                </button>
              </div>
            ) : (
              <p className="mt-1 text-lg font-bold text-accent-text">{timeStatus.nextText}</p>
            )}
          </div>
        </div>

        {/* Household summary tags */}
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-lg border border-edge-subtle bg-surface px-3 py-1.5 text-sm font-bold text-ink">
            {resident.livesAlone ? 'Lives alone' : 'Lives with others'}
          </span>
          <span
            className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${
              resident.hasHeating
                ? 'border-edge-subtle bg-surface text-ink'
                : isLight
                  ? 'border-amber-700 bg-amber-100 text-amber-950'
                  : 'border-amber-400/70 bg-amber-950/60 text-amber-200'
            }`}
          >
            {resident.hasHeating ? 'Has working heating' : 'No working heating'}
          </span>
          {resident.usesMedicalEquipment && (
            <span
              className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${
                isLight
                  ? 'border-amber-700 bg-amber-100 text-amber-950'
                  : 'border-amber-400/70 bg-amber-950/60 text-amber-200'
              }`}
            >
              Uses powered medical equipment
            </span>
          )}
        </div>
      </section>

      {/* Large Check-In Buttons */}
      <section
        id="checkin"
        aria-labelledby="checkin-actions-heading"
        className="wc-card-enter wc-delay-1 wc-surface-card scroll-mt-24 rounded-2xl border-2 border-edge bg-surface p-5 sm:p-7"
      >
        <h2 id="checkin-actions-heading" className="font-display text-xl font-bold text-ink">
          How are you doing right now?
        </h2>
        <p className="mt-1 text-base text-ink-muted">
          Tap one button below to update your check-in status.
        </p>

        {actionError && (
          <p
            role="alert"
            className={`mt-4 rounded-xl border-2 p-3 text-base font-bold ${
              isLight
                ? 'border-red-700 bg-red-50 text-red-900'
                : 'border-red-400/70 bg-red-950/60 text-red-100'
            }`}
          >
            {actionError}
          </p>
        )}

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            disabled={checkingIn}
            onClick={handleOkCheckIn}
            className="wc-btn flex min-h-[80px] w-full flex-col items-center justify-center rounded-2xl bg-emerald-500 px-6 py-4 text-center text-slate-950 shadow-lg hover:bg-emerald-400 disabled:opacity-60"
          >
            <span className="flex items-center gap-2.5 text-2xl font-extrabold">
              <CheckCircle2 className="h-7 w-7 shrink-0" aria-hidden="true" />
              <span>I&apos;m OK</span>
            </span>
            <span className="mt-1 text-sm font-bold text-slate-900">
              Marks Safe · clears any help request
            </span>
          </button>

          <button
            type="button"
            disabled={checkingIn}
            onClick={openHelpDialog}
            className="wc-btn flex min-h-[80px] w-full flex-col items-center justify-center rounded-2xl border-2 border-red-300/70 bg-red-600 px-6 py-4 text-center text-white shadow-lg hover:bg-red-500 disabled:opacity-60"
          >
            <span className="flex items-center gap-2.5 text-2xl font-extrabold">
              <AlertTriangle className="h-7 w-7 shrink-0" aria-hidden="true" />
              <span>I need help</span>
            </span>
            <span className="mt-1 text-sm font-bold text-red-100">
              Choose what help you need
            </span>
          </button>
        </div>

        <div className="mt-6 border-t border-edge-subtle pt-5">
          <button
            type="button"
            onClick={openEditForm}
            className="wc-btn inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-5 py-3 text-base font-bold text-ink hover:border-amber-500 hover:bg-surface-hover sm:w-auto"
          >
            <Edit3 className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
            <span>Edit my details</span>
          </button>
        </div>
      </section>

      {/* Daily 10:00 AM Escalation & Emergency Contact Info */}
      <section
        aria-label="Daily wellness check-in schedule"
        className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-ink">
              Daily wellness schedule
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Check in by <strong>10:00 AM</strong> local time. Unanswered check-ins escalate to
              volunteers after <strong>24 hours</strong> (<strong>12 hours</strong> during Cold
              Advisories), and activate emergency contacts if two cycles are missed.
            </p>
          </div>
          {(resident.emergencyContact?.phone || resident.emergencyContact?.relationship) && (
            <span className="rounded-xl border border-edge bg-canvas px-3 py-1.5 text-sm font-bold text-ink">
              Emergency contact: {resident.emergencyContact.name || 'Saved'}
              {resident.emergencyContact.relationship &&
                ` · ${resident.emergencyContact.relationship}`}
              {resident.emergencyContact.phone && ` (${resident.emergencyContact.phone})`}
            </span>
          )}
        </div>
      </section>

      {/* Post-Emergency Debrief when a case was resolved */}
      {resident.volunteerStatus === 'resolved' && !resident.lastDebrief && (
        <section
          aria-label="Follow-up feedback"
          className={`wc-surface-card rounded-2xl border-2 p-5 sm:p-6 ${
            isLight ? 'border-emerald-700 bg-emerald-50' : 'border-emerald-500/70 bg-emerald-950/35'
          }`}
        >
          <h2 className="font-display text-xl font-extrabold text-ink">
            Post-assistance check-in
          </h2>
          <p className="mt-1 text-base text-ink-muted">
            Your last help request was marked resolved. Did a volunteer reach you in time?
          </p>
          <input
            type="text"
            maxLength={280}
            value={debriefNote}
            onChange={(e) => setDebriefNote(e.target.value)}
            placeholder="Optional feedback for volunteers (up to 280 chars)"
            className="mt-3 min-h-[48px] w-full rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base text-ink placeholder:text-ink-muted"
          />
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => handleDebriefSubmit(true)}
              className="wc-btn min-h-[48px] rounded-xl bg-emerald-500 px-5 py-2.5 text-base font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Yes, reached in time
            </button>
            <button
              type="button"
              onClick={() => handleDebriefSubmit(false)}
              className="wc-btn min-h-[48px] rounded-xl border-2 border-edge bg-surface px-5 py-2.5 text-base font-bold text-ink hover:bg-surface-hover"
            >
              Needed faster response
            </button>
          </div>
        </section>
      )}

      {/* Heating / Utility Outage Reporting + Status Workflow */}
      <section
        aria-labelledby="outage-report-heading"
        className="wc-card-enter wc-delay-2 wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="outage-report-heading"
              className="flex items-center gap-2 font-display text-xl font-extrabold text-ink"
            >
              <Wrench className="h-5 w-5 text-accent-text" aria-hidden="true" />
              <span>Report heating or utility outage</span>
            </h2>
            <p className="mt-1 text-base text-ink-muted">
              Select the issue in your home and track volunteer progress from Received to Resolved.
            </p>
          </div>
        </div>

        {/* Status Tracking Workflow */}
        {resident.outageReport && (
          <div className="mt-4 rounded-xl border-2 border-amber-500/70 bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-base font-extrabold text-ink">
                Active Outage: {resident.outageReport.issueType}
              </p>
              <span className="text-xs font-bold text-ink-muted">
                Updated{' '}
                {formatLocationDateTime(resident.outageReport.updatedAt, cityTimezone)}
              </span>
            </div>
            {resident.outageReport.details && (
              <p className="mt-1 text-sm text-ink-muted">{resident.outageReport.details}</p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {OUTAGE_STAGES.map((stage, idx) => {
                const currentIdx = OUTAGE_STAGES.findIndex(
                  (s) => s.key === resident.outageReport.stage
                );
                const reached = idx <= currentIdx;
                return (
                  <div
                    key={stage.key}
                    className={`rounded-xl border-2 px-3 py-2 text-center text-sm font-extrabold ${
                      reached
                        ? 'border-amber-500 bg-amber-400 text-slate-950'
                        : 'border-edge-subtle bg-surface text-ink-muted'
                    }`}
                  >
                    {idx + 1}. {stage.label}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {outageMessage && (
          <p
            role="status"
            className={`mt-4 rounded-xl border-2 p-3 text-base font-bold ${
              isLight
                ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                : 'border-emerald-400/70 bg-emerald-950/50 text-emerald-100'
            }`}
          >
            {outageMessage}
          </p>
        )}

        <form onSubmit={handleOutageSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {OUTAGE_ISSUES.map(({ id, label, icon: Icon }) => {
              const selected = selectedOutageIssue === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedOutageIssue(id)}
                  aria-pressed={selected}
                  className={`wc-btn flex min-h-[60px] items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-base font-extrabold ${
                    selected
                      ? 'border-amber-500 bg-amber-400 text-slate-950'
                      : 'border-edge bg-canvas text-ink hover:bg-surface-hover'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="outage-details" className="text-sm font-bold text-ink">
                Optional details
              </label>
              <span aria-live="polite" className="text-xs font-bold text-ink-muted">
                {outageDetails.length} / 280 characters
              </span>
            </div>
            <textarea
              id="outage-details"
              rows={2}
              maxLength={280}
              value={outageDetails}
              onChange={(e) => setOutageDetails(e.target.value.slice(0, 280))}
              placeholder="e.g. Furnace stopped around 6 AM; indoor temp dropping."
              className="mt-1.5 w-full rounded-xl border-2 border-edge bg-canvas px-4 py-2.5 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
            />
          </div>

          <button
            type="submit"
            disabled={outageSubmitting || !selectedOutageIssue}
            className="wc-btn inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-amber-400 px-6 py-3 text-base font-extrabold text-slate-950 shadow-porch hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {outageSubmitting ? 'Sending...' : 'Submit outage report'}
          </button>
        </form>
      </section>

      {/* Check-in History */}
      {Array.isArray(resident.checkIns) && resident.checkIns.length > 0 && (
        <section
          aria-labelledby="resident-history-heading"
          className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6 space-y-3"
        >
          <h2 id="resident-history-heading" className="font-display text-xl font-extrabold text-ink">
            Recent check-ins
          </h2>
          <ul className="space-y-2">
            {resident.checkIns.slice(0, 5).map((entry) => {
              let summary = '';
              if (entry.note && String(entry.note).trim().startsWith('{')) {
                try {
                  summary = JSON.parse(entry.note).summary || '';
                } catch {
                  summary = '';
                }
              } else {
                summary = String(entry.note || '').trim();
              }
              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge-subtle bg-canvas px-4 py-3 text-sm"
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="font-extrabold capitalize text-ink">
                      {String(entry.status || 'due').replace(/_/g, ' ')}
                    </span>
                    {summary && <p className="text-ink-muted">{summary}</p>}
                  </div>
                  <div className="text-right font-bold text-ink-muted">
                    <div>{formatLocationDateTime(entry.created_at, activeTimezone)}</div>
                    {entry.next_check_in && (
                      <div className="text-xs">
                        Next: {formatLocationDateTime(entry.next_check_in, activeTimezone)}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Help Options + Exact Location Dialog */}
      {helpDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHelpDialogOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-dialog-title"
            className="wc-card-enter max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-edge bg-surface p-5 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-3 border-b border-edge-subtle pb-4">
              <div>
                <h2
                  id="help-dialog-title"
                  className="font-display text-2xl font-extrabold text-ink sm:text-3xl"
                >
                  {helpStep === 'choices' ? 'What help do you need?' : 'Where are you right now?'}
                </h2>
                <p className="mt-1 text-base text-ink-muted">
                  {helpStep === 'choices'
                    ? 'You can select more than one option.'
                    : 'Confirm your exact spot or skip to send with an approximate location.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHelpDialogOpen(false)}
                aria-label="Close dialog"
                className="wc-btn inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl border border-edge bg-surface text-ink hover:bg-surface-hover"
              >
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            {helpStep === 'choices' ? (
              <form onSubmit={handleContinueToLocation} className="mt-4 space-y-4">
                {/* Immediate prominent Call 911 button when Medical problem is picked */}
                {medicalSelectedInDialog && (
                  <div
                    role="alert"
                    className={`space-y-3 rounded-xl border-2 p-4 ${
                      isLight
                        ? 'border-red-700 bg-red-50 text-red-950'
                        : 'border-red-400 bg-red-950/60 text-red-50'
                    }`}
                  >
                    <p className="text-lg font-extrabold">
                      If this is a medical emergency, call 911 right now.
                    </p>
                    <a
                      href="tel:911"
                      className="wc-btn flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-red-600 px-5 py-3 text-xl font-extrabold text-white hover:bg-red-500"
                    >
                      <PhoneCall className="h-6 w-6 shrink-0" aria-hidden="true" />
                      <span>Call 911</span>
                    </a>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {HELP_CHOICES.map(({ id, label, icon: Icon }) => {
                    const isSelected = selectedHelpChoices.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleHelpChoice(id)}
                        className={`wc-btn flex min-h-[64px] w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left ${
                          isSelected
                            ? 'border-amber-500 bg-amber-400 text-slate-950 shadow-porch'
                            : 'border-edge bg-surface text-ink hover:border-amber-500 hover:bg-surface-hover'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <Icon
                            className={`h-6 w-6 shrink-0 ${
                              isSelected ? 'text-slate-950' : 'text-ink'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-lg font-extrabold leading-tight">{label}</span>
                        </span>
                        {isSelected ? (
                          <CheckSquare className="h-6 w-6 shrink-0" aria-hidden="true" />
                        ) : (
                          <Square className="h-6 w-6 shrink-0 opacity-60" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {otherSelectedInDialog && (
                  <div className="pt-1">
                    <label htmlFor="help-other-text" className="block text-base font-bold text-ink">
                      Describe what else you need
                    </label>
                    <input
                      id="help-other-text"
                      type="text"
                      maxLength={200}
                      value={otherHelpText}
                      onChange={(e) => {
                        setOtherHelpText(e.target.value);
                        if (helpDialogError) setHelpDialogError('');
                      }}
                      placeholder="Short note (e.g. extra blankets, generator help)"
                      className="mt-2 min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
                    />
                  </div>
                )}

                {helpDialogError && (
                  <p
                    role="alert"
                    className={`rounded-xl border-2 p-3 text-base font-bold ${
                      isLight
                        ? 'border-red-700 bg-red-50 text-red-900'
                        : 'border-red-400/70 bg-red-950/60 text-red-100'
                    }`}
                  >
                    {helpDialogError}
                  </p>
                )}

                <div className="flex flex-col gap-3 border-t border-edge-subtle pt-4 sm:flex-row">
                  <button
                    type="submit"
                    className="wc-btn inline-flex min-h-[56px] w-full items-center justify-center rounded-xl bg-amber-400 px-6 py-3.5 text-lg font-extrabold text-slate-950 hover:bg-amber-300 sm:flex-1"
                  >
                    Next: Confirm location
                  </button>
                  <button
                    type="button"
                    onClick={() => setHelpDialogOpen(false)}
                    className="wc-btn inline-flex min-h-[56px] w-full items-center justify-center rounded-xl border-2 border-edge bg-surface px-6 py-3.5 text-lg font-bold text-ink hover:bg-surface-hover sm:w-auto"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 space-y-4">
                {/* Use current location (US only) */}
                <button
                  type="button"
                  onClick={handleUseCurrentEmergencyLocation}
                  disabled={geoLoading}
                  className="wc-btn inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-amber-400 px-5 py-3 text-lg font-extrabold text-slate-950 shadow-porch hover:bg-amber-300 disabled:opacity-60"
                >
                  {geoLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Compass className="h-5 w-5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {geoLoading ? 'Checking US location...' : 'Use my current location'}
                  </span>
                </button>

                {geoError && (
                  <p
                    role="alert"
                    className={`rounded-xl border-2 p-3 text-base font-bold ${
                      isLight
                        ? 'border-amber-600 bg-surface text-ink'
                        : 'border-amber-400/70 bg-amber-950/40 text-amber-100'
                    }`}
                  >
                    {geoError}
                  </p>
                )}

                {/* Street address or intersection + Find on map */}
                <div>
                  <label htmlFor="help-address" className="block text-base font-bold text-ink">
                    Street address or intersection (optional)
                  </label>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      id="help-address"
                      type="text"
                      maxLength={160}
                      value={helpAddress}
                      onChange={(e) => {
                        setHelpAddress(e.target.value);
                        if (coordsSource === 'address') {
                          setExactCoords(null);
                          setCoordsSource(null);
                        }
                        if (geoError) setGeoError('');
                      }}
                      placeholder="e.g. Central Ave & 66th Street, New York"
                      className="min-h-[48px] min-w-0 flex-1 rounded-xl border-2 border-edge bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
                    />
                    <button
                      type="button"
                      disabled={addressLookupLoading || !helpAddress.trim()}
                      onClick={handleLookupHelpAddress}
                      className="wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-amber-500 bg-surface px-4 py-2.5 text-base font-extrabold text-ink hover:bg-surface-hover disabled:opacity-50"
                    >
                      {addressLookupLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <MapPin className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                      )}
                      <span>{addressLookupLoading ? 'Finding...' : 'Find on map'}</span>
                    </button>
                  </div>
                </div>

                {/* Draggable pin map */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base font-bold text-ink">
                      Or tap / drag the pin on the map
                    </span>
                    <span
                      className={`rounded-lg px-2.5 py-1 text-sm font-extrabold ${
                        exactCoords
                          ? 'bg-emerald-500 text-slate-950'
                          : 'border border-edge bg-surface text-ink-muted'
                      }`}
                    >
                      {exactCoords ? 'Exact pin set' : 'Pin not confirmed yet'}
                    </span>
                  </div>

                  <HelpLocationPickerMap
                    initialLat={resident.lat || location.lat}
                    initialLng={resident.lng || location.lng}
                    exactCoords={exactCoords}
                    onSelectCoords={(coords) => {
                      setExactCoords(coords);
                      setCoordsSource('pin');
                      if (geoError) setGeoError('');
                    }}
                  />
                </div>

                {helpDialogError && (
                  <p
                    role="alert"
                    className={`rounded-xl border-2 p-3 text-base font-bold ${
                      isLight
                        ? 'border-red-700 bg-red-50 text-red-900'
                        : 'border-red-400/70 bg-red-950/60 text-red-100'
                    }`}
                  >
                    {helpDialogError}
                  </p>
                )}

                <div className="flex flex-col gap-3 border-t border-edge-subtle pt-4">
                  {exactCoords ? (
                    <button
                      type="button"
                      disabled={checkingIn}
                      onClick={() => submitHelpRequest(true)}
                      className="wc-btn flex min-h-[56px] w-full items-center justify-center rounded-xl bg-red-600 px-6 py-3.5 text-lg font-extrabold text-white hover:bg-red-500 disabled:opacity-60"
                    >
                      {checkingIn ? 'Saving...' : 'Send request (exact location)'}
                    </button>
                  ) : helpAddress.trim() ? (
                    <>
                      <button
                        type="button"
                        disabled={checkingIn || addressLookupLoading}
                        onClick={() => submitHelpRequest(true)}
                        className="wc-btn flex min-h-[56px] w-full items-center justify-center rounded-xl bg-red-600 px-6 py-3.5 text-lg font-extrabold text-white hover:bg-red-500 disabled:opacity-60"
                      >
                        {checkingIn ? 'Finding exact spot & sending...' : 'Find address & send (exact location)'}
                      </button>
                      {geoError && (
                        <button
                          type="button"
                          disabled={checkingIn}
                          onClick={() => submitHelpRequest(false)}
                          className="wc-btn flex min-h-[48px] w-full items-center justify-center rounded-xl border-2 border-edge bg-surface px-4 py-2.5 text-base font-bold text-ink hover:bg-surface-hover disabled:opacity-60"
                        >
                          Send anyway with approximate location
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={checkingIn}
                      onClick={() => submitHelpRequest(false)}
                      className="wc-btn flex min-h-[56px] w-full items-center justify-center rounded-xl bg-red-600 px-6 py-3.5 text-lg font-extrabold text-white hover:bg-red-500 disabled:opacity-60"
                    >
                      {checkingIn ? 'Saving...' : 'Skip location & send (Approximate location)'}
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setHelpStep('choices')}
                      className="wc-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover"
                    >
                      <ArrowLeft className="h-4 w-4 text-ink" aria-hidden="true" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHelpDialogOpen(false)}
                      className="wc-btn inline-flex min-h-[48px] items-center justify-center rounded-xl border-2 border-edge bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
