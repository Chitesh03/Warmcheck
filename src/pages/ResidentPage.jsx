import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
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
  MessageSquare,
  MessageSquarePlus,
  Mic,
  PawPrint,
  PhoneCall,
  Pill,
  ShieldAlert,
  Smartphone,
  Square,
  ThermometerSnowflake,
  User,
  Users,
  Utensils,
  Wrench,
  X,
  ZapOff,
} from 'lucide-react';
import HelpLocationPickerMap from '../components/HelpLocationPickerMap';
import SeniorModeView from '../components/SeniorModeView';
import VoiceCheckInModal from '../components/VoiceCheckInModal';
import SmsSimulatorModal from '../components/SmsSimulatorModal';
import {
  getCurrentResident,
  getStatusDisplay,
  queueOfflineCheckIn,
  recordSelfCheckMovement,
  registerResident,
  saveEmergencyDebrief,
  submitCheckIn,
  submitOutageReport,
  updateFireStatus,
  updateResidentExtendedFields,
} from '../services/data';
import {
  evaluateEscalationStage,
  getCachedWeatherAlert,
  getEmergencyMode,
  getSeniorMode,
  getSimulatedEscalationHour,
  logBuddyPing,
  setEmergencyMode,
  setSeniorMode,
  setSimulatedEscalationHour,
} from '../services/features';
import { t } from '../utils/i18n';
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
  { id: 'No heat', label: '🔥 No heat', icon: Flame },
  { id: 'Medication', label: '💊 Medication', icon: Pill },
  { id: 'Food', label: '🍞 Food', icon: Utensils },
  { id: 'Stuck', label: '🚗 Stuck', icon: Car },
  { id: 'Power out', label: '⚡ Power out', icon: ZapOff },
  { id: 'Medical problem', label: 'Medical problem', icon: HeartPulse },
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

export default function ResidentPage({ location, theme, lang = 'en' }) {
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
  const [medicalDetails, setMedicalDetails] = useState('');
  const [hasPets, setHasPets] = useState(false);
  const [petDetails, setPetDetails] = useState('');
  const [buddy1Name, setBuddy1Name] = useState('');
  const [buddy1Phone, setBuddy1Phone] = useState('');
  const [buddy2Name, setBuddy2Name] = useState('');
  const [buddy2Phone, setBuddy2Phone] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactRelationship, setEmergencyContactRelationship] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');

  // Extended Manage modes
  const [seniorMode, setSeniorModeState] = useState(() => getSeniorMode());
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [emergencyMode, setEmergencyModeState] = useState(() => getEmergencyMode());
  const [simHour, setSimHour] = useState(() => getSimulatedEscalationHour());
  const [featureBanner, setFeatureBanner] = useState('');
  const [cachedWeatherAlert, setCachedWeatherAlert] = useState(() => getCachedWeatherAlert());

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
          setMedicalDetails(current.medicalDetails || '');
          setHasPets(Boolean(current.hasPets));
          setPetDetails(current.petDetails || '');
          setBuddy1Name(current.buddies?.[0]?.name || '');
          setBuddy1Phone(current.buddies?.[0]?.phone || '');
          setBuddy2Name(current.buddies?.[1]?.name || '');
          setBuddy2Phone(current.buddies?.[1]?.phone || '');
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
      setCachedWeatherAlert(getCachedWeatherAlert());
    }, 60000);
    const onModeChange = (e) => setEmergencyModeState(e.detail || getEmergencyMode());
    window.addEventListener('warmcheck-mode-changed', onModeChange);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('warmcheck-mode-changed', onModeChange);
    };
  }, []);

  // Self-check mode: listen for phone motion (devicemotion) when enabled
  useEffect(() => {
    if (!resident?.id || !resident?.selfCheckEnabled) return undefined;
    let lastTrigger = 0;
    const onMotion = (event) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc) return;
      const magnitude = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
      if (magnitude > 14 && Date.now() - lastTrigger > 60000) {
        lastTrigger = Date.now();
        recordSelfCheckMovement(resident.id, true).then((updated) => {
          if (updated) {
            setResident(updated);
            setFeatureBanner('Self-check: phone movement detected — auto-checked in SAFE.');
          }
        });
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [resident?.id, resident?.selfCheckEnabled]);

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
    setMedicalDetails(resident.medicalDetails || '');
    setHasPets(Boolean(resident.hasPets));
    setPetDetails(resident.petDetails || '');
    setBuddy1Name(resident.buddies?.[0]?.name || '');
    setBuddy1Phone(resident.buddies?.[0]?.phone || '');
    setBuddy2Name(resident.buddies?.[1]?.name || '');
    setBuddy2Phone(resident.buddies?.[1]?.phone || '');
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
      const buddies = [
        buddy1Name.trim() ? { name: buddy1Name.trim(), phone: buddy1Phone.trim() } : null,
        buddy2Name.trim() ? { name: buddy2Name.trim(), phone: buddy2Phone.trim() } : null,
      ].filter(Boolean);
      const saved = await registerResident({
        name: name.trim(),
        area: neighbourhood.trim(),
        phone: formattedResidentPhone,
        livesAlone,
        hasHeating,
        usesMedicalEquipment,
        medicalDetails: medicalDetails.trim(),
        hasPets,
        petDetails: petDetails.trim(),
        buddies,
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
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        queueOfflineCheckIn(resident.id, 'ok');
        const nextIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        setResident((prev) =>
          prev
            ? {
                ...prev,
                status: 'safe',
                lastCheckInAt: new Date().toISOString(),
                nextCheckInAt: nextIso,
                helpRequest: null,
              }
            : prev
        );
        setFeatureBanner('Offline: Check-in saved locally & queued to sync when online.');
        return;
      }
      const updated = await submitCheckIn(resident.id, 'ok');
      setResident(updated);
      setFeatureBanner('Checked in OK! Next 8:00 PM reminder scheduled.');
    } catch (err) {
      setActionError(err?.message || 'Could not save your check-in. Please try again.');
    } finally {
      setCheckingIn(false);
    }
  }

  async function handleToggleSeniorMode(enabled) {
    const val = setSeniorMode(enabled);
    setSeniorModeState(val);
  }

  async function handleToggleSelfCheck(enabled) {
    if (!resident) return;
    setActionError('');
    try {
      const updated = await updateResidentExtendedFields(resident.id, {
        selfCheckEnabled: Boolean(enabled),
      });
      if (updated) {
        setResident(updated);
        setFeatureBanner(
          enabled
            ? 'Self-check mode ON — phone movement will auto check you in safe.'
            : 'Self-check mode turned off.'
        );
      }
    } catch (err) {
      setActionError(err?.message || 'Could not update self-check mode.');
    }
  }

  async function handleSimulateMovement() {
    if (!resident) return;
    setActionError('');
    try {
      const updated = await recordSelfCheckMovement(resident.id, true);
      if (updated) {
        setResident(updated);
        setFeatureBanner('Movement detected (simulated) — auto-checked in SAFE.');
      }
    } catch (err) {
      setActionError(err?.message || 'Could not record movement.');
    }
  }

  async function handleFireStatus(nextFire) {
    if (!resident) return;
    setActionError('');
    try {
      const updated = await updateFireStatus(resident.id, nextFire);
      if (updated) {
        setResident(updated);
        setFeatureBanner(
          nextFire === 'evacuated'
            ? '🔥 Fire Mode: Marked EVACUATED.'
            : nextFire === 'still_here'
              ? '🔥 Fire Mode: Marked STILL HERE. Volunteers are watching.'
              : '🔥 Fire Mode: Ride request sent to verified volunteers!'
        );
      }
    } catch (err) {
      setActionError(err?.message || 'Could not update Fire Mode status.');
    }
  }

  async function handlePingBuddies(reason = 'Manual test ping') {
    if (!resident) return;
    const buddies =
      resident.buddies?.length > 0
        ? resident.buddies
        : resident.emergencyContact?.name
          ? [{ name: resident.emergencyContact.name, phone: resident.emergencyContact.phone }]
          : [{ name: 'Neighbor Buddy 1', phone: '(555) 010-1001' }, { name: 'Neighbor Buddy 2', phone: '(555) 010-1002' }];
    logBuddyPing({
      residentId: resident.id,
      residentName: resident.name,
      buddies,
      reason,
    });
    setFeatureBanner(
      `Buddy ping logged: ${buddies.map((b) => b.name).join(' & ')} alerted first (${reason}).`
    );
  }

  async function handleVoiceAction(action) {
    if (action === 'ok') {
      await handleOkCheckIn();
    } else if (action === 'help') {
      setVoiceOpen(false);
      openHelpDialog();
    } else if (action === 'evacuated') {
      await handleFireStatus('evacuated');
    }
  }

  async function handleApplySms(data) {
    if (!resident || !data) return;
    setActionError('');
    try {
      if (data.action === 'ok') {
        await handleOkCheckIn();
      } else if (data.fireStatus) {
        await handleFireStatus(data.fireStatus);
      } else if (data.action === 'help') {
        const updated = await submitCheckIn(resident.id, 'needs_help', {
          choices: data.choices?.length ? data.choices : ['Something else'],
          otherText: `SMS check-in: ${data.receivedBody || ''}`.trim(),
        });
        setResident(updated);
        setFeatureBanner('SMS help request logged for volunteer follow-up.');
      }
    } catch (err) {
      setActionError(err?.message || 'Could not apply SMS check-in.');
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
    setActionError('');
    try {
      const updated = await saveEmergencyDebrief(resident.id, {
        reachedInTime,
        note: debriefNote,
      });
      setResident(updated);
      setDebriefNote('');
      setFeatureBanner('Thank you — your feedback was saved.');
    } catch (err) {
      setActionError(err?.message || 'Could not save feedback.');
    }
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

              {usesMedicalEquipment && (
                <div className="pl-2">
                  <label htmlFor="resident-medical-details" className="block text-sm font-bold text-ink">
                    Medical device note (jumps priority during power/heat outages)
                  </label>
                  <input
                    id="resident-medical-details"
                    type="text"
                    value={medicalDetails}
                    onChange={(e) => setMedicalDetails(e.target.value)}
                    placeholder="e.g. Oxygen machine, CPAP, insulin fridge"
                    className="mt-1 min-h-[46px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                  />
                </div>
              )}

              <ToggleRow
                id="resident-has-pets"
                label="I have pets or service animals"
                hint="Flags pet-friendly shelter & evacuation ride needs."
                icon={PawPrint}
                checked={hasPets}
                onChange={setHasPets}
              />

              {hasPets && (
                <div className="pl-2">
                  <label htmlFor="resident-pet-details" className="block text-sm font-bold text-ink">
                    Pet details (optional)
                  </label>
                  <input
                    id="resident-pet-details"
                    type="text"
                    value={petDetails}
                    onChange={(e) => setPetDetails(e.target.value)}
                    placeholder="e.g. 1 dog, 2 cats"
                    className="mt-1 min-h-[46px] w-full rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base text-ink"
                  />
                </div>
              )}
            </fieldset>

            {/* Buddy System (2 Neighbours Pinged First) */}
            <div className="space-y-3 rounded-xl border border-edge-subtle bg-canvas p-4">
              <p className="flex items-center gap-2 text-base font-bold text-ink">
                <Users className="h-5 w-5 text-accent-text" aria-hidden="true" />
                <span>Buddy System (2 neighbors pinged first at 10 PM)</span>
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={buddy1Name}
                  onChange={(e) => setBuddy1Name(e.target.value)}
                  placeholder="Buddy 1 name (e.g. Alex next door)"
                  className="min-h-[46px] rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-sm text-ink"
                />
                <input
                  type="tel"
                  value={buddy1Phone}
                  onChange={(e) => setBuddy1Phone(formatUSPhoneInput(e.target.value))}
                  placeholder="Buddy 1 phone"
                  className="min-h-[46px] rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-sm text-ink"
                />
                <input
                  type="text"
                  value={buddy2Name}
                  onChange={(e) => setBuddy2Name(e.target.value)}
                  placeholder="Buddy 2 name (e.g. Maya across street)"
                  className="min-h-[46px] rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-sm text-ink"
                />
                <input
                  type="tel"
                  value={buddy2Phone}
                  onChange={(e) => setBuddy2Phone(formatUSPhoneInput(e.target.value))}
                  placeholder="Buddy 2 phone"
                  className="min-h-[46px] rounded-xl border-2 border-edge bg-surface px-3.5 py-2 text-sm text-ink"
                />
              </div>
            </div>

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
  const escalation = evaluateEscalationStage(resident, new Date(nowMs));
  const weatherUrgent =
    cachedWeatherAlert &&
    (cachedWeatherAlert.level === 'extreme' || cachedWeatherAlert.level === 'severe');

  if (seniorMode) {
    return (
      <>
        <SeniorModeView
          resident={resident}
          checkingIn={checkingIn}
          lang={lang}
          onOk={handleOkCheckIn}
          onHelp={() => {
            handleToggleSeniorMode(false);
            openHelpDialog();
          }}
          onOpenVoice={() => setVoiceOpen(true)}
          onExit={() => handleToggleSeniorMode(false)}
        />
        <VoiceCheckInModal
          open={voiceOpen}
          onClose={() => setVoiceOpen(false)}
          onAction={handleVoiceAction}
          residentName={resident.name}
        />
      </>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      {/* Weather-Triggered "Check in now" Banner */}
      {weatherUrgent && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-500 bg-amber-400/20 px-4 py-3 text-ink"
        >
          <div className="flex items-center gap-2.5 text-sm font-extrabold">
            <Bell className="h-5 w-5 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              {t(lang, 'weatherAlertActive')} ({cachedWeatherAlert.badge || 'Cold Alert'}) — {t(lang, 'pleaseCheckInNow')}
            </span>
          </div>
          <button
            type="button"
            onClick={handleOkCheckIn}
            className="wc-btn min-h-[40px] rounded-xl bg-amber-400 px-3.5 py-1.5 text-sm font-extrabold text-slate-950"
          >
            {t(lang, 'checkInCta')}
          </button>
        </div>
      )}

      {/* Feature Status Toast */}
      {featureBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border-2 border-emerald-500/70 bg-emerald-500/15 px-4 py-3 text-sm font-bold text-ink"
        >
          <span>{featureBanner}</span>
          <button type="button" onClick={() => setFeatureBanner('')} aria-label="Dismiss" className="p-1">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Quick Access Bar: Senior Mode, Voice, SMS, Fire Mode */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => handleToggleSeniorMode(true)}
          className="wc-btn flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl border-2 border-emerald-500/70 bg-emerald-500/15 px-3 py-2 text-sm font-extrabold text-ink hover:bg-emerald-500/25"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>{t(lang, 'seniorMode')}</span>
        </button>

        <button
          type="button"
          onClick={() => setVoiceOpen(true)}
          className="wc-btn flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl border-2 border-amber-500/70 bg-amber-500/15 px-3 py-2 text-sm font-extrabold text-ink hover:bg-amber-500/25"
        >
          <Mic className="h-4 w-4 text-accent-text" aria-hidden="true" />
          <span>{t(lang, 'voiceCheckIn')}</span>
        </button>

        <button
          type="button"
          onClick={() => setSmsOpen(true)}
          className="wc-btn flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl border-2 border-sky-500/70 bg-sky-500/15 px-3 py-2 text-sm font-extrabold text-ink hover:bg-sky-500/25"
        >
          <MessageSquare className="h-4 w-4 text-sky-link" aria-hidden="true" />
          <span>{t(lang, 'smsCheckIn')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const next = emergencyMode === 'fire' ? 'winter' : 'fire';
            setEmergencyMode(next);
            setEmergencyModeState(next);
          }}
          className={`wc-btn flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-extrabold ${
            emergencyMode === 'fire'
              ? 'border-orange-400 bg-orange-500 text-slate-950'
              : 'border-edge bg-surface text-ink hover:border-orange-400'
          }`}
        >
          <Flame className="h-4 w-4" aria-hidden="true" />
          <span>{emergencyMode === 'fire' ? t(lang, 'fireOn') : t(lang, 'fireMode')}</span>
        </button>
      </div>

      {/* Fire Mode Check-In Panel */}
      {emergencyMode === 'fire' && (
        <section
          aria-label="Fire mode status"
          className="rounded-2xl border-2 border-orange-500 bg-orange-500/15 p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-ink">
              <Flame className="h-6 w-6 text-orange-400" aria-hidden="true" />
              <span>Fire Mode Evacuation Check-In</span>
            </h2>
            {resident.fireStatus && resident.fireStatus !== 'none' && (
              <span className="rounded-lg bg-orange-500 px-2.5 py-0.5 text-xs font-extrabold uppercase text-slate-950">
                Current: {resident.fireStatus.replace('_', ' ')}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => handleFireStatus('evacuated')}
              className={`wc-btn min-h-[56px] rounded-xl border-2 px-4 py-2 text-base font-extrabold ${
                resident.fireStatus === 'evacuated'
                  ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                  : 'border-edge bg-surface text-ink hover:border-emerald-500'
              }`}
            >
              ✅ {t(lang, 'evacuated')}
            </button>
            <button
              type="button"
              onClick={() => handleFireStatus('still_here')}
              className={`wc-btn min-h-[56px] rounded-xl border-2 px-4 py-2 text-base font-extrabold ${
                resident.fireStatus === 'still_here'
                  ? 'border-amber-300 bg-amber-400 text-slate-950'
                  : 'border-edge bg-surface text-ink hover:border-amber-500'
              }`}
            >
              🏠 {t(lang, 'stillHere')}
            </button>
            <button
              type="button"
              onClick={() => handleFireStatus('need_ride')}
              className={`wc-btn min-h-[56px] rounded-xl border-2 px-4 py-2 text-base font-extrabold ${
                resident.fireStatus === 'need_ride'
                  ? 'border-red-300 bg-red-600 text-white'
                  : 'border-edge bg-surface text-ink hover:border-red-500'
              }`}
            >
              🚗 {t(lang, 'needRide')}
            </button>
          </div>
        </section>
      )}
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
              🏥 Medical equipment{resident.medicalDetails ? `: ${resident.medicalDetails}` : ''}
            </span>
          )}
          {resident.hasPets && (
            <span className="rounded-lg border border-sky-500/60 bg-sky-500/15 px-3 py-1.5 text-sm font-bold text-ink">
              🐾 Pets{resident.petDetails ? `: ${resident.petDetails}` : ''}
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
          {t(lang, 'howDoingNow')}
        </h2>
        <p className="mt-1 text-base text-ink-muted">
          {t(lang, 'tapButtonHint')}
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
              <span>{t(lang, 'imOk')}</span>
            </span>
            <span className="mt-1 text-sm font-bold text-slate-900">
              {t(lang, 'marksSafe')}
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
              <span>{t(lang, 'iNeedHelp')}</span>
            </span>
            <span className="mt-1 text-sm font-bold text-red-100">
              {t(lang, 'chooseHelp')}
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
            <span>{t(lang, 'editMyDetails')}</span>
          </button>
        </div>
      </section>

      {/* Auto-Escalation Ladder (8 PM -> 10 PM -> Morning) + Buddy System + Self-Check Mode */}
      <section
        aria-label="Auto-escalation and buddy system"
        className="wc-card-enter wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-ink">
              {t(lang, 'escalationTitle')}
            </h2>
            <p className="mt-1 text-sm font-bold text-accent-text">{escalation.label}</p>
            <p className="text-sm text-ink-muted">{escalation.detail}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { h: null, label: 'Live' },
              { h: 20, label: '8 PM' },
              { h: 22, label: '10 PM 🟡' },
              { h: 8, label: '8 AM 🔴' },
            ].map((item) => (
              <button
                key={String(item.h)}
                type="button"
                onClick={() => {
                  setSimulatedEscalationHour(item.h);
                  setSimHour(item.h);
                }}
                className={`rounded-lg border px-2.5 py-1 text-xs font-extrabold ${
                  simHour === item.h
                    ? 'border-amber-500 bg-amber-400 text-slate-950'
                    : 'border-edge bg-canvas text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs font-bold">
          <div className={`rounded-xl border-2 p-2.5 ${escalation.stage === 'reminder_8pm' ? 'border-amber-500 bg-amber-400/20 text-ink' : 'border-edge-subtle bg-canvas text-ink-muted'}`}>
            8:00 PM · Reminder push
          </div>
          <div className={`rounded-xl border-2 p-2.5 ${escalation.stage === 'warning_10pm' ? 'border-amber-400 bg-amber-400/25 text-ink' : 'border-edge-subtle bg-canvas text-ink-muted'}`}>
            10:00 PM 🟡 · 2 buddies pinged
          </div>
          <div className={`rounded-xl border-2 p-2.5 ${escalation.stage === 'morning_red' || escalation.stage === 'escalated' ? 'border-red-500 bg-red-600/20 text-ink' : 'border-edge-subtle bg-canvas text-ink-muted'}`}>
            Morning 🔴 · Volunteers alerted
          </div>
        </div>

        {/* Buddy System Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge-subtle bg-canvas p-3.5">
          <div className="text-sm">
            <p className="flex items-center gap-1.5 font-extrabold text-ink">
              <Users className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>{t(lang, 'buddySystem')} ({t(lang, 'buddyHint')})</span>
            </p>
            <p className="text-ink-muted">
              {resident.buddies?.length > 0
                ? resident.buddies.map((b) => `${b.name}${b.phone ? ` (${b.phone})` : ''}`).join(' · ')
                : 'Tap "Edit my details" to add 2 neighbor buddies.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handlePingBuddies('10 PM Escalation Check')}
            className="wc-btn min-h-[40px] rounded-xl border-2 border-amber-500/80 bg-surface px-3.5 py-1.5 text-xs font-extrabold text-ink hover:bg-amber-400/20"
          >
            {t(lang, 'testBuddyPing')}
          </button>
        </div>

        {/* Self-Check Mode Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge-subtle bg-canvas p-3.5">
          <div className="text-sm">
            <p className="flex items-center gap-1.5 font-extrabold text-ink">
              <Smartphone className="h-4 w-4 text-sky-link" aria-hidden="true" />
              <span>{t(lang, 'selfCheckMode')} ({t(lang, 'selfCheckHint')})</span>
            </p>
            <p className="text-ink-muted">
              {resident.selfCheckEnabled ? 'Active · listening to motion sensors' : 'Off'}
              {resident.lastMovedAt
                ? ` · Last moved: ${formatLocationDateTime(resident.lastMovedAt, cityTimezone)}`
                : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleToggleSelfCheck(!resident.selfCheckEnabled)}
              className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold ${
                resident.selfCheckEnabled
                  ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                  : 'border-edge bg-surface text-ink'
              }`}
            >
              {resident.selfCheckEnabled ? 'ON' : 'Enable'}
            </button>
            <button
              type="button"
              onClick={handleSimulateMovement}
              className="wc-btn inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-edge bg-surface px-3 py-1.5 text-xs font-extrabold text-ink"
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(lang, 'simulateMove')}</span>
            </button>
          </div>
        </div>

        {(resident.emergencyContact?.phone || resident.emergencyContact?.relationship) && (
          <p className="text-xs font-bold text-ink-muted">
            Emergency contact: {resident.emergencyContact.name || 'Saved'}
            {resident.emergencyContact.relationship && ` · ${resident.emergencyContact.relationship}`}
            {resident.emergencyContact.phone && ` (${resident.emergencyContact.phone})`}
          </p>
        )}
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
              <span>{t(lang, 'reportOutageTitle')}</span>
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
            {outageSubmitting ? '...' : t(lang, 'submitOutage')}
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
            {t(lang, 'recentCheckIns')}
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
                    <div>{formatLocationDateTime(entry.created_at, cityTimezone)}</div>
                    {entry.next_check_in && (
                      <div className="text-xs">
                        Next: {formatLocationDateTime(entry.next_check_in, cityTimezone)}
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

      <VoiceCheckInModal
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onAction={handleVoiceAction}
        residentName={resident.name}
      />

      <SmsSimulatorModal
        open={smsOpen}
        onClose={() => setSmsOpen(false)}
        residentPhone={resident.phone || '(312) 555-0199'}
        onApplySms={handleApplySms}
      />
    </div>
  );
}
