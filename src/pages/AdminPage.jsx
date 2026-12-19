import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  Flame,
  Lock,
  LogOut,
  MessageSquare,
  Printer,
  ShieldCheck,
  ShieldOff,
  Snowflake,
  Users,
} from 'lucide-react';
import {
  getAuthSession,
  hasAdminAccount,
  listVolunteersForAdmin,
  setVolunteerVerified,
  setupFirstAdmin,
  signInAdmin,
  signOutAdmin,
} from '../services/auth';
import { isSupabaseConfigured } from '../services/supabase';
import { getResidents, seedSampleNeighborhood } from '../services/data';
import {
  buildPostStormReport,
  getBuddyPings,
  getEmergencyMode,
  getSimulatedEscalationHour,
  getSmsVoiceLog,
  setEmergencyMode,
  setSimulatedEscalationHour,
} from '../services/features';
import NeighbourhoodHeatmap from '../components/NeighbourhoodHeatmap';
import ResourceRequestsPanel from '../components/ResourceRequestsPanel';
import SmsSimulatorModal from '../components/SmsSimulatorModal';
import { t } from '../utils/i18n';

export default function AdminPage({ location, theme, lang = 'en' }) {
  const [session, setSession] = useState(() => getAuthSession());
  const [adminExists, setAdminExists] = useState(() => hasAdminAccount());

  // Login / First-time setup form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Admin Console state
  const [residents, setResidents] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [mode, setMode] = useState(() => getEmergencyMode());
  const [simHour, setSimHour] = useState(() => getSimulatedEscalationHour());
  const [tab, setTab] = useState('overview');
  const [smsOpen, setSmsOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const cityLabel = location?.displayName || location?.shortName || 'Your City';
  const isLight = theme === 'light';

  const refreshAll = useCallback(async () => {
    setVolunteers(listVolunteersForAdmin());
    try {
      const list = await getResidents();
      setResidents(list);
    } catch {
      try {
        const raw = window.localStorage.getItem('warmcheck_residents_v1');
        setResidents(raw ? JSON.parse(raw) : []);
      } catch {
        setResidents([]);
      }
    }
  }, []);

  useEffect(() => {
    if (session?.signedIn && session.role === 'admin') {
      refreshAll();
    }
  }, [session, refreshAll]);

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);
    try {
      const next = await signInAdmin({ email, password });
      setPassword('');
      setSession(next);
    } catch (err) {
      setAuthError(err?.message || 'Email or password is incorrect.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetupSubmit(e) {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);
    try {
      const next = await setupFirstAdmin({
        name,
        email,
        password,
        confirmPassword,
      });
      setPassword('');
      setConfirmPassword('');
      setAdminExists(true);
      setSession(next);
    } catch (err) {
      setAuthError(err?.message || 'Could not create administrator account.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminLogout() {
    const cleared = await signOutAdmin();
    setSession(cleared);
    setAdminExists(hasAdminAccount());
    setStatusMsg('');
    setResidents([]);
    setVolunteers([]);
  }

  async function handleToggleVerify(vol) {
    const targetKey = vol.email || vol.id;
    setVolunteerVerified(targetKey, !vol.verified);
    setStatusMsg(
      !vol.verified
        ? `Verified ${vol.name} — exact resident addresses unlocked.`
        : `Revoked verification for ${vol.name} — exact addresses hidden.`
    );
    await refreshAll();
  }

  function handleModeSwitch(nextMode) {
    const saved = setEmergencyMode(nextMode);
    setMode(saved);
    setStatusMsg(
      saved === 'fire'
        ? '🔥 Fire Mode activated across Resident & Volunteer dashboards.'
        : '❄️ Winter Cold-Snap Mode activated.'
    );
  }

  function handleSimHour(hour) {
    setSimulatedEscalationHour(hour);
    setSimHour(hour);
    setStatusMsg(
      hour === null
        ? 'Escalation clock reset to live device time.'
        : `Escalation ladder simulated at ${hour}:00 (${hour === 20 ? '8 PM reminder' : hour === 22 ? '10 PM 🟡 buddies' : '8 AM 🔴 volunteers'}).`
    );
  }

  async function handleSeedSample() {
    const count = await seedSampleNeighborhood(location);
    setStatusMsg(`Loaded ${count} households across Maple District, Downtown, Oakwood, Riverfront & Northside.`);
    await refreshAll();
  }

  const report = buildPostStormReport(residents);
  const buddyPings = getBuddyPings();
  const smsLog = getSmsVoiceLog();

  function exportReportCsv() {
    const rows = [
      ['Metric', 'Value'],
      ['City', cityLabel],
      ['Generated At', report.generatedAt],
      ['Total Homes', report.totalHomes],
      ['Checked In', report.checkedIn],
      ['Safe', report.safeCount],
      ['Needs Help', report.helpCount],
      ['Escalated', report.escalatedCount],
      ['Resolved', report.resolvedCount],
      ['Avg Response (min)', report.avgResponseMinutes ?? 'N/A'],
      ['Medical Homes', report.medicalHomes],
      ['Pet Homes', report.petHomes],
      ['Reached In Time (%)', report.reachedInTimePct ?? 'N/A'],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `warmcheck-post-storm-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Protected Admin Login Gate (also blocks resident/volunteer sessions)
  if (!session?.signedIn || session.role !== 'admin') {
    const isSetupMode = !adminExists && !isSupabaseConfigured;
    return (
      <section className="mx-auto max-w-md rounded-2xl border-2 border-edge bg-surface p-6 shadow-porch sm:p-8 space-y-5">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/60 bg-amber-500/15 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wide text-accent-text">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restricted Access</span>
          </span>
          <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
            {isSetupMode ? 'Admin Account Setup' : 'Administrator Sign In'}
          </h1>
          <p className="text-sm text-ink-muted">
            {isSetupMode
              ? 'No local administrator account exists yet. Create the first coordinator account to lock and manage this console.'
              : 'Authorized city emergency coordinators only. Please sign in with your administrator credentials.'}
          </p>
        </div>

        {session?.signedIn && session.role !== 'admin' && (
          <div
            role="alert"
            className="rounded-xl border-2 border-amber-500/70 bg-amber-500/15 px-4 py-3 text-sm font-bold text-ink"
          >
            Currently signed in as a <strong>{session.role}</strong>. Sign in with an administrator
            account below to access this console.
          </div>
        )}

        <form onSubmit={isSetupMode ? handleSetupSubmit : handleLoginSubmit} className="space-y-4">
          {isSetupMode && (
            <div>
              <label htmlFor="admin-name" className="block text-sm font-bold text-ink">
                Full name
              </label>
              <input
                id="admin-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="City Coordinator"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-4 py-2.5 text-base text-ink focus:border-amber-500"
              />
            </div>
          )}

          <div>
            <label htmlFor="admin-email" className="block text-sm font-bold text-ink">
              Email address
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (authError) setAuthError('');
              }}
              placeholder="coordinator@city.gov"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-4 py-2.5 text-base text-ink focus:border-amber-500"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-sm font-bold text-ink">
              Password {isSetupMode && <span className="text-ink-muted">(8+ characters)</span>}
            </label>
            <div className="mt-1.5 flex items-stretch gap-2">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (authError) setAuthError('');
                }}
                placeholder="••••••••"
                className="min-h-[48px] min-w-0 flex-1 rounded-xl border-2 border-edge bg-canvas px-4 py-2.5 text-base text-ink focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border-2 border-edge bg-canvas text-ink hover:bg-surface-hover"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {isSetupMode && (
            <div>
              <label htmlFor="admin-confirm-password" className="block text-sm font-bold text-ink">
                Confirm password
              </label>
              <input
                id="admin-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (authError) setAuthError('');
                }}
                placeholder="Re-enter password"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border-2 border-edge bg-canvas px-4 py-2.5 text-base text-ink focus:border-amber-500"
              />
            </div>
          )}

          {authError && (
            <p
              role="alert"
              className={`rounded-xl border-2 px-3.5 py-2.5 text-sm font-bold ${
                isLight
                  ? 'border-red-700 bg-red-50 text-red-900'
                  : 'border-red-400/70 bg-red-950/60 text-red-100'
              }`}
            >
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="wc-btn flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-base font-extrabold text-slate-950 shadow-porch hover:bg-amber-300 disabled:opacity-60"
          >
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <span>
              {submitting
                ? 'Verifying...'
                : isSetupMode
                  ? 'Create Admin Account'
                  : 'Sign in as Admin'}
            </span>
          </button>
        </form>

        <div className="border-t border-edge-subtle pt-3 text-center">
          <Link to="/" className="text-sm font-bold text-ink-muted hover:text-ink underline">
            ← Return to Home
          </Link>
        </div>

        <p className="text-[11px] text-ink-muted">
          {isSupabaseConfigured
            ? 'Authenticated via Supabase Auth (requires role = "admin" in profiles).'
            : 'Local mode stores your password as a salted PBKDF2-SHA256 hash with a 5-attempt lockout. Enable Supabase Auth + RLS for production multi-device security.'}
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <section className="wc-surface-card rounded-2xl border-2 border-amber-500/80 bg-surface p-5 shadow-porch sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-0.5 text-xs font-extrabold text-slate-950">
              City Admin · {session.name} · {cityLabel}
            </span>
            <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
              {t(lang, 'cityAdminTitle')}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSeedSample}
              className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-edge bg-canvas px-4 py-2 text-sm font-bold text-ink hover:border-amber-500"
            >
              <Database className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>Load sample neighborhood (10 homes)</span>
            </button>

            <button
              type="button"
              onClick={() => setSmsOpen(true)}
              className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-sky-500/80 bg-sky-500/10 px-4 py-2 text-sm font-bold text-ink hover:bg-sky-500/20"
            >
              <MessageSquare className="h-4 w-4 text-sky-link" aria-hidden="true" />
              <span>SMS / Webhook test</span>
            </button>

            <Link
              to="/impact"
              className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
            >
              Open pitch slide
            </Link>

            <button
              type="button"
              onClick={handleAdminLogout}
              className="wc-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-red-500/60 bg-canvas px-4 py-2 text-sm font-extrabold text-red-500 hover:bg-red-500/10"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{t(lang, 'logout')}</span>
            </button>
          </div>
        </div>

        {/* Emergency Mode + Escalation Ladder Controls */}
        <div className="grid grid-cols-1 gap-3 border-t border-edge-subtle pt-4 md:grid-cols-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-extrabold text-ink-muted mr-1">Incident mode:</span>
            <button
              type="button"
              onClick={() => handleModeSwitch('winter')}
              className={`wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 px-3.5 py-1.5 text-sm font-extrabold ${
                mode === 'winter'
                  ? 'border-sky-400 bg-sky-500 text-slate-950'
                  : 'border-edge bg-canvas text-ink'
              }`}
            >
              <Snowflake className="h-4 w-4" aria-hidden="true" />
              <span>{t(lang, 'winterMode')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('fire')}
              className={`wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 px-3.5 py-1.5 text-sm font-extrabold ${
                mode === 'fire'
                  ? 'border-orange-400 bg-orange-500 text-slate-950'
                  : 'border-edge bg-canvas text-ink'
              }`}
            >
              <Flame className="h-4 w-4" aria-hidden="true" />
              <span>{t(lang, 'fireMode')} 🔥</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-extrabold text-ink-muted mr-1">Escalation clock:</span>
            {[
              { val: null, label: 'Live' },
              { val: 20, label: '8 PM' },
              { val: 22, label: '10 PM 🟡' },
              { val: 8, label: '8 AM 🔴' },
            ].map((opt) => (
              <button
                key={String(opt.val)}
                type="button"
                onClick={() => handleSimHour(opt.val)}
                className={`min-h-[38px] rounded-xl border-2 px-3 py-1 text-xs font-extrabold ${
                  simHour === opt.val
                    ? 'border-amber-500 bg-amber-400 text-slate-950'
                    : 'border-edge bg-canvas text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {statusMsg && (
          <p
            role="status"
            className={`rounded-xl border-2 px-4 py-2.5 text-sm font-bold ${
              isLight ? 'border-emerald-700 bg-emerald-50 text-emerald-950' : 'border-emerald-500/70 bg-emerald-950/40 text-emerald-100'
            }`}
          >
            {statusMsg}
          </p>
        )}
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Post-Storm Report & Verification' },
          { id: 'heatmap', label: 'Neighbourhood Heatmap' },
          { id: 'resources', label: 'Resource Requests' },
          { id: 'logs', label: `Buddy & SMS Logs (${buddyPings.length + smsLog.length})` },
        ].map((tItem) => (
          <button
            key={tItem.id}
            type="button"
            onClick={() => setTab(tItem.id)}
            className={`wc-btn min-h-[44px] rounded-xl border-2 px-4 py-2 text-sm font-extrabold ${
              tab === tItem.id
                ? 'border-amber-500 bg-amber-400 text-slate-950'
                : 'border-edge bg-surface text-ink hover:border-amber-500/60'
            }`}
          >
            {tItem.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Post-Storm Report Card */}
          <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-extrabold text-ink sm:text-2xl">
                  {t(lang, 'postStormReport')}
                </h2>
                <p className="text-sm font-bold text-accent-text">
                  {report.checkedIn} check-ins · {report.escalatedCount} escalated · avg response{' '}
                  {report.avgResponseMinutes ? `${report.avgResponseMinutes} min` : '—'}
                </p>
              </div>
              <div className="flex gap-2 print:hidden">
                <button
                  type="button"
                  onClick={exportReportCsv}
                  className="wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-edge bg-canvas px-3.5 py-1.5 text-sm font-bold text-ink hover:border-amber-500"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{t(lang, 'exportCsv')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 text-sm font-extrabold text-slate-950"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  <span>{t(lang, 'print')}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-edge-subtle bg-canvas p-3.5">
                <p className="text-xs font-bold text-ink-muted">Total Check-Ins</p>
                <p className="font-display text-2xl font-extrabold text-ink">
                  {report.checkedIn} / {report.totalHomes}
                </p>
              </div>
              <div className="rounded-xl border border-edge-subtle bg-canvas p-3.5">
                <p className="text-xs font-bold text-ink-muted">Escalated</p>
                <p className="font-display text-2xl font-extrabold text-red-500">
                  {report.escalatedCount}
                </p>
              </div>
              <div className="rounded-xl border border-edge-subtle bg-canvas p-3.5">
                <p className="text-xs font-bold text-ink-muted">Avg Response</p>
                <p className="font-display text-2xl font-extrabold text-accent-text">
                  {report.avgResponseMinutes ? `${report.avgResponseMinutes} min` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-edge-subtle bg-canvas p-3.5">
                <p className="text-xs font-bold text-ink-muted">Resolved Cases</p>
                <p className="font-display text-2xl font-extrabold text-emerald-500">
                  {report.resolvedCount}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm font-bold text-ink">
              <div className="rounded-xl border border-edge-subtle bg-canvas p-3">
                🏥 Medical-equipment homes: <span className="text-accent-text">{report.medicalHomes}</span>
              </div>
              <div className="rounded-xl border border-edge-subtle bg-canvas p-3">
                🐾 Homes with pets: <span className="text-accent-text">{report.petHomes}</span>
              </div>
              <div className="rounded-xl border border-edge-subtle bg-canvas p-3">
                💬 Debrief on-time:{' '}
                <span className="text-emerald-500">
                  {report.reachedInTimePct !== null ? `${report.reachedInTimePct}% (${report.debriefCount})` : 'No debriefs yet'}
                </span>
              </div>
            </div>
          </section>

          {/* Volunteer Verification Queue */}
          <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="h-6 w-6 text-accent-text" aria-hidden="true" />
              <div>
                <h2 className="font-display text-xl font-extrabold text-ink">
                  Volunteer Verification Queue
                </h2>
                <p className="text-sm text-ink-muted">
                  Only <strong>Verified</strong> volunteers can view residents&apos; exact street addresses and precise GPS pins.
                </p>
              </div>
            </div>

            {volunteers.length === 0 ? (
              <p className="rounded-xl border border-edge-subtle bg-canvas p-4 text-sm font-bold text-ink-muted">
                No local volunteer accounts registered yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {volunteers.map((v) => (
                  <li
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-edge-subtle bg-canvas p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-extrabold text-ink">{v.name}</span>
                        <span
                          className={`rounded-lg px-2.5 py-0.5 text-xs font-extrabold ${
                            v.verified ? 'bg-emerald-500 text-slate-950' : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {v.verified ? 'Verified · Full address access' : 'Pending · Approx area only'}
                        </span>
                      </div>
                      <p className="text-sm text-ink-muted">
                        {v.email} · {v.phone} {v.city ? `· ${v.city}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleVerify(v)}
                      className={`wc-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-sm font-extrabold ${
                        v.verified
                          ? 'border-2 border-red-500/70 bg-surface text-red-500 hover:bg-red-500/10'
                          : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      }`}
                    >
                      {v.verified ? (
                        <>
                          <ShieldOff className="h-4 w-4" aria-hidden="true" />
                          <span>Revoke</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Verify volunteer</span>
                        </>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === 'heatmap' && (
        <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6">
          <NeighbourhoodHeatmap residents={residents} center={location} emergencyMode={mode} />
        </section>
      )}

      {tab === 'resources' && (
        <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6">
          <ResourceRequestsPanel residents={residents} />
        </section>
      )}

      {tab === 'logs' && (
        <section className="wc-surface-card rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-extrabold text-ink">
              Buddy System Pings ({buddyPings.length})
            </h2>
            {buddyPings.length === 0 ? (
              <p className="mt-1 text-sm text-ink-muted">No buddy pings triggered yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {buddyPings.map((p) => (
                  <li key={p.id} className="rounded-xl border border-edge-subtle bg-canvas p-3 text-sm">
                    <span className="font-extrabold text-ink">{p.residentName}</span> → pinged{' '}
                    {p.buddies.map((b) => b.name).join(' & ')} ({p.reason})
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-edge-subtle pt-4">
            <h2 className="font-display text-lg font-extrabold text-ink">
              SMS / Voice Check-In Log ({smsLog.length})
            </h2>
            {smsLog.length === 0 ? (
              <p className="mt-1 text-sm text-ink-muted">No SMS or Voice check-ins recorded yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {smsLog.map((item) => (
                  <li key={item.id} className="rounded-xl border border-edge-subtle bg-canvas p-3 text-sm">
                    <span className="rounded bg-amber-400 px-1.5 py-0.5 text-xs font-extrabold text-slate-950 uppercase mr-2">
                      {item.channel}
                    </span>
                    <span className="font-bold text-ink">{item.from}:</span> &ldquo;{item.body}&rdquo; → {item.action}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <SmsSimulatorModal open={smsOpen} onClose={() => setSmsOpen(false)} />
    </div>
  );
}
