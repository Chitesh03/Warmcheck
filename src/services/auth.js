import { isSupabaseConfigured, supabase } from './supabase.js';

const VOLUNTEER_SESSION_KEY = 'warmcheck_volunteer_session_v1';
const VOLUNTEER_ACCOUNTS_KEY = 'warmcheck_volunteer_accounts_v1';
const RESIDENT_SESSION_KEY = 'warmcheck_resident_session_v1';
const RESIDENT_ACCOUNTS_KEY = 'warmcheck_resident_accounts_v1';
const SELECTED_ROLE_KEY = 'warmcheck_selected_role_v1';
const AUTH_CACHE_KEY = 'warmcheck_auth_cache_v1';
const PBKDF2_ITERATIONS = 100000;

const EMPTY_SESSION = {
  signedIn: false,
  userId: '',
  role: null,
  name: '',
  email: '',
  phone: '',
  city: '',
  verified: false,
};

let authListenerAttached = false;
let initPromise = null;

function cleanDisplayName(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ');
}

function isPlaceholderDisplayName(name) {
  const cleaned = cleanDisplayName(name);
  return !cleaned || /^(resident|volunteer)$/i.test(cleaned);
}

export function resolveDisplayName(name, email = '') {
  const cleaned = cleanDisplayName(name);
  if (!isPlaceholderDisplayName(cleaned)) {
    return cleaned;
  }
  const emailStr = String(email || '').trim();
  if (emailStr.includes('@')) {
    const localPart = cleanDisplayName(emailStr.split('@')[0]);
    if (localPart) return localPart;
  }
  return 'Guest';
}

function readSavedCityLabel() {
  try {
    const raw = window.localStorage.getItem('warmcheck_location_v1');
    const parsed = raw ? JSON.parse(raw) : null;
    return String(parsed?.displayName || parsed?.shortName || '').trim();
  } catch {
    return '';
  }
}

export function getSelectedRole() {
  try {
    const val = window.localStorage.getItem(SELECTED_ROLE_KEY);
    return val === 'resident' || val === 'volunteer' || val === 'admin' ? val : null;
  } catch {
    return null;
  }
}

export function setSelectedRole(role) {
  try {
    if (role === 'resident' || role === 'volunteer' || role === 'admin') {
      window.localStorage.setItem(SELECTED_ROLE_KEY, role);
    }
  } catch {
    // Ignore storage error
  }
}

export function clearSelectedRole() {
  try {
    window.localStorage.removeItem(SELECTED_ROLE_KEY);
  } catch {
    // Ignore storage error
  }
}

export function emitAuthChange() {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('warmcheck-auth-changed'));
    }
  } catch {
    // Ignore in non-DOM test environments
  }
}

export function subscribeAuthChange(callback) {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const handler = () => callback(getAuthSession());
  window.addEventListener('warmcheck-auth-changed', handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener('warmcheck-auth-changed', handler);
    window.removeEventListener('storage', handler);
  };
}

function writeCachedSession(session) {
  try {
    if (session?.signedIn) {
      const normalizedRole =
        session.role === 'volunteer' || session.role === 'admin' ? session.role : 'resident';
      const normalized = {
        signedIn: true,
        userId: String(session.userId || ''),
        role: normalizedRole,
        name: resolveDisplayName(session.name, session.email),
        email: String(session.email || '').trim().toLowerCase(),
        phone: String(session.phone || '').trim(),
        city: String(session.city || '').trim(),
        verified: normalizedRole === 'admin' ? true : Boolean(session.verified),
      };
      window.localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(normalized));
      setSelectedRole(normalized.role);
      return normalized;
    }
    window.localStorage.removeItem(AUTH_CACHE_KEY);
    clearSelectedRole();
    return { ...EMPTY_SESSION };
  } catch {
    return session?.signedIn ? session : { ...EMPTY_SESSION };
  }
}

export function getAuthSession() {
  try {
    const role = getSelectedRole();
    const rawCache = window.localStorage.getItem(AUTH_CACHE_KEY);
    if (rawCache) {
      const parsed = JSON.parse(rawCache);
      if (
        parsed?.signedIn &&
        (parsed.role === 'resident' || parsed.role === 'volunteer' || parsed.role === 'admin') &&
        (!role || parsed.role === role)
      ) {
        return {
          signedIn: true,
          userId: String(parsed.userId || ''),
          role: parsed.role,
          name: resolveDisplayName(parsed.name, parsed.email),
          email: String(parsed.email || ''),
          phone: String(parsed.phone || ''),
          city: String(parsed.city || ''),
          verified: parsed.role === 'admin' ? true : Boolean(parsed.verified),
        };
      }
    }

    if (role === 'volunteer') {
      const raw = window.localStorage.getItem(VOLUNTEER_SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed?.signedIn) {
        return {
          signedIn: true,
          userId: String(parsed.userId || ''),
          role: 'volunteer',
          name: resolveDisplayName(parsed.name, parsed.email),
          email: String(parsed.email || ''),
          phone: String(parsed.phone || ''),
          city: String(parsed.city || ''),
          verified: Boolean(parsed.verified),
        };
      }
    }
    if (role === 'resident') {
      const raw = window.localStorage.getItem(RESIDENT_SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed?.signedIn) {
        return {
          signedIn: true,
          userId: String(parsed.userId || ''),
          role: 'resident',
          name: resolveDisplayName(parsed.name, parsed.email),
          email: String(parsed.email || ''),
          phone: String(parsed.phone || ''),
          city: String(parsed.city || ''),
          verified: false,
        };
      }
    }

    return { ...EMPTY_SESSION };
  } catch {
    return { ...EMPTY_SESSION };
  }
}

export function formatAndValidateUSPhone(rawPhone) {
  const value = String(rawPhone || '').trim();
  const invalidError = new Error('Enter a valid US phone number');
  invalidError.field = 'phone';

  if (!value || /[a-zA-Z]/.test(value)) {
    throw invalidError;
  }

  let digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1);
  }

  if (digits.length !== 10) {
    throw invalidError;
  }

  if (digits[0] < '2' || digits[0] > '9' || digits[3] < '2' || digits[3] > '9') {
    throw invalidError;
  }

  const area = digits.slice(0, 3);
  const exchange = digits.slice(3, 6);
  const line = digits.slice(6);
  return {
    digits,
    formatted: `(${area}) ${exchange}-${line}`,
  };
}

export function formatUSPhoneInput(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1);
  }
  digits = digits.slice(0, 10);
  if (!digits) return '';
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

export function getMaskedPhoneDisplay(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  const last4 = digits.length >= 4 ? digits.slice(-4) : '0000';
  return `WarmCheck Relay (***) ***-${last4}`;
}

function mapSupabaseAuthError(error, fallbackMessage) {
  const msg = String(error?.message || '').trim();
  const lower = msg.toLowerCase();
  if (!msg) return fallbackMessage;
  if (lower.includes('invalid login credentials')) {
    return 'Email or password is incorrect.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address before logging in.';
  }
  if (lower.includes('already registered') || lower.includes('already exists')) {
    return 'An account with this email already exists.';
  }
  if (lower.includes('password should be')) {
    return 'Password must be at least 6 characters.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (lower.includes('invalid email')) {
    return 'Please enter a valid email address.';
  }
  return msg;
}

async function fetchOrCreateProfile(user, fallback = {}) {
  if (!isSupabaseConfigured || !supabase || !user?.id) {
    return null;
  }

  const { data: existing, error: fetchError } = await supabase
    .from('profiles')
    .select('id, name, role, phone, city')
    .eq('id', user.id)
    .maybeSingle();

  if (fetchError) {
    throw new Error(fetchError.message || 'Could not load your user profile.');
  }

  if (existing) {
    const metaPhone = String(user.user_metadata?.phone || '').trim();
    if (!existing.phone && metaPhone) {
      try {
        await supabase.from('profiles').update({ phone: metaPhone }).eq('id', user.id);
      } catch {
        // Non-blocking backfill
      }
      return { ...existing, phone: metaPhone };
    }
    return existing;
  }

  const meta = user.user_metadata || {};
  const profileRow = {
    id: user.id,
    name: resolveDisplayName(fallback.name || meta.name, user.email),
    role:
      fallback.role === 'volunteer' || meta.role === 'volunteer' ? 'volunteer' : 'resident',
    phone: String(fallback.phone || meta.phone || '').trim(),
    city: String(fallback.city || meta.city || readSavedCityLabel()).trim(),
  };

  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .upsert(profileRow, { onConflict: 'id' })
    .select('id, name, role, phone, city')
    .single();

  if (insertError) {
    throw new Error(insertError.message || 'Could not save your user profile.');
  }

  return inserted;
}

async function applySupabaseUserSession(user, fallbackProfile = {}) {
  if (!user) {
    writeCachedSession(null);
    emitAuthChange();
    return { ...EMPTY_SESSION };
  }

  const profile = await fetchOrCreateProfile(user, fallbackProfile);
  const role =
    profile?.role === 'admin'
      ? 'admin'
      : profile?.role === 'volunteer'
        ? 'volunteer'
        : 'resident';
  const session = writeCachedSession({
    signedIn: true,
    userId: user.id,
    role,
    name: resolveDisplayName(profile?.name || user.user_metadata?.name, user.email),
    email: String(user.email || '').toLowerCase(),
    phone: String(profile?.phone || user.user_metadata?.phone || ''),
    city: String(profile?.city || user.user_metadata?.city || ''),
    verified: role === 'admin' ? true : Boolean(profile?.verified),
  });
  emitAuthChange();
  return session;
}

export async function initAuthSession() {
  if (!isSupabaseConfigured || !supabase) {
    return getAuthSession();
  }

  if (!authListenerAttached) {
    authListenerAttached = true;
    supabase.auth.onAuthStateChange(async (event, sbSession) => {
      if (sbSession?.user) {
        try {
          await applySupabaseUserSession(sbSession.user);
        } catch {
          // Keep fallback metadata if profile read temporarily fails
          writeCachedSession({
            signedIn: true,
            userId: sbSession.user.id,
            role:
              sbSession.user.user_metadata?.role === 'admin'
                ? 'admin'
                : sbSession.user.user_metadata?.role === 'volunteer'
                  ? 'volunteer'
                  : 'resident',
            name: resolveDisplayName(
              sbSession.user.user_metadata?.name,
              sbSession.user.email
            ),
            email: sbSession.user.email || '',
            phone: sbSession.user.user_metadata?.phone || '',
            city: sbSession.user.user_metadata?.city || '',
          });
          emitAuthChange();
        }
      } else if (event === 'SIGNED_OUT') {
        writeSession(null);
        try {
          window.localStorage.removeItem(RESIDENT_SESSION_KEY);
        } catch {}
        writeCachedSession(null);
        emitAuthChange();
      } else {
        writeCachedSession(null);
        emitAuthChange();
      }
    });
  }

  if (!initPromise) {
    initPromise = (async () => {
      try {
        const {
          data: { session: sbSession },
        } = await supabase.auth.getSession();
        if (sbSession?.user) {
          return await applySupabaseUserSession(sbSession.user);
        }
        writeCachedSession(null);
        emitAuthChange();
        return { ...EMPTY_SESSION };
      } catch {
        return getAuthSession();
      } finally {
        initPromise = null;
      }
    })();
  }

  return initPromise;
}

// ---------- Local test / offline helpers preserved ----------

function normalizeNameForCompare(name) {
  return cleanDisplayName(name).toLowerCase();
}

function getCrypto() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto;
  }
  return null;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const clean = String(hex || '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePasswordHash(password, saltBytes) {
  const cryptoObj = getCrypto();
  if (!cryptoObj?.subtle) {
    throw new Error('Secure password hashing is unavailable in this browser.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await cryptoObj.subtle.importKey(
    'raw',
    encoder.encode(String(password)),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await cryptoObj.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

async function createSaltedHash(password) {
  const cryptoObj = getCrypto();
  if (!cryptoObj?.getRandomValues) {
    throw new Error('Secure random generator is unavailable in this browser.');
  }
  const saltBytes = new Uint8Array(16);
  cryptoObj.getRandomValues(saltBytes);
  const hashHex = await derivePasswordHash(password, saltBytes);
  return { saltHex: bytesToHex(saltBytes), hashHex };
}

function readAccounts() {
  try {
    const raw = window.localStorage.getItem(VOLUNTEER_ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts) {
  window.localStorage.setItem(VOLUNTEER_ACCOUNTS_KEY, JSON.stringify(accounts));
}

function writeSession(session) {
  try {
    if (session?.signedIn) {
      window.localStorage.setItem(
        VOLUNTEER_SESSION_KEY,
        JSON.stringify({
          signedIn: true,
          userId: session.userId || '',
          name: cleanDisplayName(session.name || ''),
          age: session.age ?? null,
          email: session.email || '',
          phone: session.phone || '',
          city: session.city || '',
          verified: Boolean(session.verified),
        })
      );
    } else {
      window.localStorage.removeItem(VOLUNTEER_SESSION_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function getVolunteerSession() {
  if (isSupabaseConfigured && supabase) {
    const current = await initAuthSession();
    if (current.signedIn && current.role === 'volunteer') {
      return {
        signedIn: true,
        userId: current.userId,
        name: current.name,
        age: null,
        email: current.email,
        phone: current.phone,
        city: current.city,
      };
    }
  }
  try {
    const raw = window.localStorage.getItem(VOLUNTEER_SESSION_KEY);
    if (!raw) {
      return { signedIn: false, name: '', age: null, email: '', phone: '' };
    }
    const parsed = JSON.parse(raw);
    if (parsed?.signedIn) {
      return {
        signedIn: true,
        userId: String(parsed.userId || ''),
        name: resolveDisplayName(parsed.name, parsed.email),
        age: typeof parsed.age === 'number' ? parsed.age : null,
        email: String(parsed.email || ''),
        phone: String(parsed.phone || ''),
        city: String(parsed.city || ''),
        verified: Boolean(parsed.verified),
      };
    }
    return { signedIn: false, name: '', age: null, email: '', phone: '' };
  } catch {
    return { signedIn: false, name: '', age: null, email: '', phone: '' };
  }
}

const INVALID_LOGIN_MESSAGE = 'Email or password is incorrect.';

export async function signUpVolunteer({
  fullName,
  age,
  email,
  phone,
  password,
  confirmPassword,
  waiverAccepted = true,
  emergencyContactName = '',
  emergencyContactPhone = '',
  availabilityHours = '',
  city = '',
}) {
  const displayName = cleanDisplayName(fullName);
  const normalizedName = normalizeNameForCompare(displayName);
  const ageText = String(age ?? '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');
  const rawConfirm = String(confirmPassword ?? '');
  const cleanEmergencyName = cleanDisplayName(emergencyContactName);
  const rawEmergencyPhone = String(emergencyContactPhone || '').trim();
  const cleanAvailability = String(availabilityHours || '').trim();

  if (!displayName) {
    const error = new Error('Please enter your full name.');
    error.field = 'fullName';
    throw error;
  }

  if (!/^\d+$/.test(ageText)) {
    const error = new Error('Please enter a whole-number age between 18 and 100.');
    error.field = 'age';
    throw error;
  }

  const numericAge = Number(ageText);
  if (numericAge < 18) {
    const error = new Error('Volunteers must be 18 or older.');
    error.field = 'age';
    throw error;
  }
  if (numericAge > 100) {
    const error = new Error('Please enter an age between 18 and 100.');
    error.field = 'age';
    throw error;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    const error = new Error('Please enter a valid email address.');
    error.field = 'email';
    throw error;
  }

  const parsedPhone = formatAndValidateUSPhone(phone);

  if (rawPassword.length < 8) {
    const error = new Error('Password must be at least 8 characters.');
    error.field = 'password';
    throw error;
  }

  if (rawPassword !== rawConfirm) {
    const error = new Error('Passwords do not match.');
    error.field = 'confirmPassword';
    throw error;
  }

  let parsedEmergencyPhone = null;
  if (rawEmergencyPhone) {
    try {
      parsedEmergencyPhone = formatAndValidateUSPhone(rawEmergencyPhone);
    } catch (err) {
      const error = new Error(err.message);
      error.field = 'emergencyContactPhone';
      throw error;
    }
  }

  if (waiverAccepted === false) {
    const error = new Error('Please accept the Volunteer Safety Waiver to continue.');
    error.field = 'waiver';
    throw error;
  }

  const resolvedCity = String(city || readSavedCityLabel()).trim();

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: rawPassword,
      options: {
        data: {
          name: displayName,
          role: 'volunteer',
          phone: parsedPhone.formatted,
          city: resolvedCity,
          age: numericAge,
          emergencyContactName: cleanEmergencyName,
          emergencyContactPhone: parsedEmergencyPhone ? parsedEmergencyPhone.formatted : '',
          availabilityHours: cleanAvailability,
        },
      },
    });

    if (error) {
      throw new Error(mapSupabaseAuthError(error, 'Unable to create volunteer account.'));
    }

    if (!data?.user?.id) {
      throw new Error('Unable to create volunteer account. Please try again.');
    }

    const { error: profileError } = await supabase.from('profiles').upsert(
      {
        id: data.user.id,
        name: displayName,
        role: 'volunteer',
        phone: parsedPhone.formatted,
        city: resolvedCity,
      },
      { onConflict: 'id' }
    );

    if (profileError) {
      if (!data.session) {
        throw new Error(
          'Account created! Please confirm your email address, then log in.'
        );
      }
      throw new Error(profileError.message || 'Could not save volunteer profile.');
    }

    if (!data.session) {
      throw new Error(
        'Account created! Please check your email to confirm your account before logging in.'
      );
    }

    return applySupabaseUserSession(data.user, {
      name: displayName,
      role: 'volunteer',
      phone: parsedPhone.formatted,
      city: resolvedCity,
    });
  }

  // Fallback for offline/non-Supabase unit tests
  const accounts = readAccounts();

  if (accounts.some((acc) => String(acc.email || '').toLowerCase() === cleanEmail)) {
    const error = new Error('An account with this email already exists.');
    error.field = 'email';
    throw error;
  }

  if (
    accounts.some(
      (acc) =>
        acc.phoneDigits === parsedPhone.digits ||
        (acc.phone && String(acc.phone) === parsedPhone.formatted)
    )
  ) {
    const error = new Error('An account with this phone number already exists.');
    error.field = 'phone';
    throw error;
  }

  const { saltHex, hashHex } = await createSaltedHash(rawPassword);

  const newAccount = {
    id: `vol-${Date.now()}`,
    name: displayName,
    normalizedName,
    age: numericAge,
    email: cleanEmail,
    phone: parsedPhone.formatted,
    phoneDigits: parsedPhone.digits,
    city: resolvedCity,
    emergencyContactName: cleanEmergencyName,
    emergencyContactPhone: parsedEmergencyPhone ? parsedEmergencyPhone.formatted : '',
    availabilityHours: cleanAvailability,
    waiverAcceptedAt: new Date().toISOString(),
    verified: false,
    passwordSalt: saltHex,
    passwordHash: hashHex,
    createdAt: new Date().toISOString(),
  };

  writeAccounts([...accounts, newAccount]);

  const session = writeCachedSession({
    signedIn: true,
    userId: newAccount.id,
    role: 'volunteer',
    name: newAccount.name,
    age: newAccount.age,
    email: newAccount.email,
    phone: newAccount.phone,
    city: newAccount.city,
    verified: Boolean(newAccount.verified),
  });
  writeSession(session);
  try {
    window.localStorage.removeItem(RESIDENT_SESSION_KEY);
  } catch {}
  emitAuthChange();
  return session;
}

export async function signInVolunteer({ email, identifier, password }) {
  const rawEmail = String(email ?? identifier ?? '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || !rawPassword) {
    throw new Error(INVALID_LOGIN_MESSAGE);
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: rawEmail,
      password: rawPassword,
    });

    if (error) {
      throw new Error(mapSupabaseAuthError(error, INVALID_LOGIN_MESSAGE));
    }

    return applySupabaseUserSession(data.user, { role: 'volunteer' });
  }

  const accounts = readAccounts();
  const account = accounts.find(
    (acc) => String(acc.email || '').trim().toLowerCase() === rawEmail
  );

  if (!account || !account.passwordSalt || !account.passwordHash) {
    throw new Error(INVALID_LOGIN_MESSAGE);
  }

  const candidateHash = await derivePasswordHash(
    rawPassword,
    hexToBytes(account.passwordSalt)
  );

  if (!constantTimeEqualHex(candidateHash, account.passwordHash)) {
    throw new Error(INVALID_LOGIN_MESSAGE);
  }

  const session = writeCachedSession({
    signedIn: true,
    userId: account.id,
    role: 'volunteer',
    name: account.name,
    age: account.age ?? null,
    email: account.email || '',
    phone: account.phone || '',
    city: account.city || '',
    verified: Boolean(account.verified),
  });
  writeSession(session);
  try {
    window.localStorage.removeItem(RESIDENT_SESSION_KEY);
  } catch {}
  emitAuthChange();
  return session;
}

export async function signOutVolunteer() {
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Continue clearing local cache
    }
  }
  writeSession(null);
  writeCachedSession(null);
  emitAuthChange();
  return { signedIn: false, name: '', age: null, email: '', phone: '' };
}

export async function activateResidentSession({
  userId = '',
  name = '',
  email = '',
  phone = '',
  city = '',
} = {}) {
  let prevSession = null;
  try {
    const rawPrev = window.localStorage.getItem(RESIDENT_SESSION_KEY);
    prevSession = rawPrev ? JSON.parse(rawPrev) : null;
  } catch {
    prevSession = null;
  }
  const cleanEmail = String(email || prevSession?.email || '').trim().toLowerCase();
  const session = writeCachedSession({
    signedIn: true,
    userId: String(userId || prevSession?.userId || ''),
    role: 'resident',
    name: resolveDisplayName(name, cleanEmail),
    email: cleanEmail,
    phone: String(phone || prevSession?.phone || '').trim(),
    city: String(city || prevSession?.city || readSavedCityLabel()).trim(),
  });
  writeSession(null);
  try {
    window.localStorage.setItem(RESIDENT_SESSION_KEY, JSON.stringify(session));
  } catch {}
  emitAuthChange();
  return session;
}

export async function signUpResident({
  fullName,
  email,
  password,
  phone,
  city = '',
  area = '',
  livesAlone = false,
  hasHeating = true,
  usesMedicalEquipment = false,
  emergencyContact = null,
}) {
  const displayName = cleanDisplayName(fullName);
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!displayName) {
    const err = new Error('Please enter your full name.');
    err.field = 'name';
    throw err;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    const err = new Error('Please enter a valid email address.');
    err.field = 'email';
    throw err;
  }
  if (rawPassword.length < 6) {
    const err = new Error('Password must be at least 6 characters.');
    err.field = 'password';
    throw err;
  }

  const parsedPhone = formatAndValidateUSPhone(phone);
  const resolvedCity = String(city || readSavedCityLabel()).trim();

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: rawPassword,
      options: {
        data: {
          name: displayName,
          role: 'resident',
          phone: parsedPhone.formatted,
          city: resolvedCity,
          area: String(area || '').trim(),
          livesAlone: Boolean(livesAlone),
          hasHeating: Boolean(hasHeating),
          usesMedicalEquipment: Boolean(usesMedicalEquipment),
          emergencyContact: emergencyContact || null,
        },
      },
    });

    if (error) {
      throw new Error(mapSupabaseAuthError(error, 'Could not create resident account.'));
    }

    if (!data?.user?.id) {
      throw new Error('Could not create resident account. Please try again.');
    }

    const { error: profileError } = await supabase.from('profiles').upsert(
      {
        id: data.user.id,
        name: displayName,
        role: 'resident',
        phone: parsedPhone.formatted,
        city: resolvedCity,
      },
      { onConflict: 'id' }
    );

    if (profileError) {
      if (!data.session) {
        throw new Error(
          'Account created! Please confirm your email address, then log in.'
        );
      }
      throw new Error(profileError.message || 'Could not save your resident profile.');
    }

    if (!data.session) {
      throw new Error(
        'Account created! Please check your email to confirm your account before logging in.'
      );
    }

    return applySupabaseUserSession(data.user, {
      name: displayName,
      role: 'resident',
      phone: parsedPhone.formatted,
      city: resolvedCity,
    });
  }

  return activateResidentSession({
    userId: `res-acc-${Date.now()}`,
    name: displayName,
    email: cleanEmail,
    phone: parsedPhone.formatted,
    city: resolvedCity,
  });
}

export async function signInResident({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || rawPassword.length < 6) {
    throw new Error(
      'Please enter a valid email address and a password of at least 6 characters.'
    );
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: rawPassword,
    });

    if (error) {
      throw new Error(mapSupabaseAuthError(error, INVALID_LOGIN_MESSAGE));
    }

    return applySupabaseUserSession(data.user, { role: 'resident' });
  }

  // Fallback for offline/non-Supabase unit tests
  let residentAccounts = [];
  try {
    const raw = window.localStorage.getItem(RESIDENT_ACCOUNTS_KEY);
    residentAccounts = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(residentAccounts)) residentAccounts = [];
  } catch {
    residentAccounts = [];
  }

  const existing = residentAccounts.find(
    (acc) => String(acc.email || '').trim().toLowerCase() === cleanEmail
  );

  let resolvedPhone = existing?.phone || '';
  if (!resolvedPhone) {
    try {
      const curId = JSON.parse(
        window.localStorage.getItem('warmcheck_current_resident_id_v1') || 'null'
      );
      const rawRes = window.localStorage.getItem('warmcheck_residents_v1');
      const resList = rawRes ? JSON.parse(rawRes) : [];
      if (curId && Array.isArray(resList)) {
        const curRec = resList.find((r) => r.id === curId);
        if (curRec?.phone) {
          resolvedPhone = String(curRec.phone).trim();
        }
      }
    } catch {
      // Ignore storage read error
    }
  }
  let resolvedName = existing?.name || '';
  if (isPlaceholderDisplayName(resolvedName)) {
    try {
      const curId = JSON.parse(
        window.localStorage.getItem('warmcheck_current_resident_id_v1') || 'null'
      );
      const rawRes = window.localStorage.getItem('warmcheck_residents_v1');
      const resList = rawRes ? JSON.parse(rawRes) : [];
      if (curId && Array.isArray(resList)) {
        const curRec = resList.find((r) => r.id === curId);
        if (curRec && !isPlaceholderDisplayName(curRec.name)) {
          resolvedName = cleanDisplayName(curRec.name);
        }
      }
    } catch {
      // Ignore storage read error
    }
  }
  resolvedName = resolveDisplayName(resolvedName, cleanEmail);

  if (existing && existing.passwordSalt && existing.passwordHash) {
    const candidateHash = await derivePasswordHash(
      rawPassword,
      hexToBytes(existing.passwordSalt)
    );
    if (!constantTimeEqualHex(candidateHash, existing.passwordHash)) {
      throw new Error(INVALID_LOGIN_MESSAGE);
    }
  } else {
    const { saltHex, hashHex } = await createSaltedHash(rawPassword);
    const updated = [
      ...residentAccounts,
      {
        id: `res-acc-${Date.now()}`,
        name: resolvedName,
        email: cleanEmail,
        phone: resolvedPhone,
        passwordSalt: saltHex,
        passwordHash: hashHex,
        createdAt: new Date().toISOString(),
      },
    ];
    try {
      window.localStorage.setItem(RESIDENT_ACCOUNTS_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota error
    }
  }

  return activateResidentSession({
    name: resolvedName,
    email: cleanEmail,
    phone: resolvedPhone,
  });
}

export async function updateCurrentUserPhone(rawPhone) {
  const parsed = formatAndValidateUSPhone(rawPhone);
  const current = getAuthSession();
  if (!current.signedIn) {
    throw new Error('Not signed in.');
  }

  if (isSupabaseConfigured && supabase && current.userId) {
    const { error } = await supabase
      .from('profiles')
      .update({ phone: parsed.formatted })
      .eq('id', current.userId);
    if (error) {
      throw new Error(error.message || 'Could not update your phone number.');
    }
    try {
      await supabase.auth.updateUser({ data: { phone: parsed.formatted } });
    } catch {
      // Profile table update succeeded
    }
    const updated = writeCachedSession({ ...current, phone: parsed.formatted });
    emitAuthChange();
    return updated;
  }

  if (current.role === 'volunteer') {
    const accounts = readAccounts();
    const updatedAccounts = accounts.map((acc) => {
      if (
        acc.email &&
        current.email &&
        String(acc.email).toLowerCase() === current.email.toLowerCase()
      ) {
        return { ...acc, phone: parsed.formatted, phoneDigits: parsed.digits };
      }
      return acc;
    });
    writeAccounts(updatedAccounts);
    const raw = window.localStorage.getItem(VOLUNTEER_SESSION_KEY);
    const parsedSession = raw ? JSON.parse(raw) : {};
    writeSession({ ...parsedSession, signedIn: true, phone: parsed.formatted });
    const updated = writeCachedSession({ ...current, phone: parsed.formatted });
    emitAuthChange();
    return updated;
  }

  return activateResidentSession({
    name: current.name,
    email: current.email,
    phone: parsed.formatted,
  });
}

export async function signOutResident() {
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore
    }
  }
  try {
    window.localStorage.removeItem(RESIDENT_SESSION_KEY);
  } catch {
    // Ignore
  }
  writeCachedSession(null);
  emitAuthChange();
  return { signedIn: false, email: '' };
}

export async function logoutAll() {
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore
    }
  }
  writeSession(null);
  try {
    window.localStorage.removeItem(RESIDENT_SESSION_KEY);
  } catch {}
  writeCachedSession(null);
  emitAuthChange();
  return { ...EMPTY_SESSION };
}

const VERIFIED_VOLUNTEERS_KEY = 'warmcheck_verified_volunteers_v1';

function readVerifiedMap() {
  try {
    const raw = window.localStorage.getItem(VERIFIED_VOLUNTEERS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function isVolunteerVerified(userIdOrEmail) {
  if (!userIdOrEmail) return false;
  const key = String(userIdOrEmail).trim().toLowerCase();
  const map = readVerifiedMap();
  if (typeof map[key] === 'boolean') return map[key];
  const accounts = readAccounts();
  const match = accounts.find(
    (a) =>
      String(a.id || '').toLowerCase() === key ||
      String(a.email || '').toLowerCase() === key
  );
  return Boolean(match?.verified);
}

export function listVolunteersForAdmin() {
  const accounts = readAccounts();
  const map = readVerifiedMap();
  const current = getAuthSession();
  const list = accounts.map((acc) => ({
    id: acc.id,
    name: acc.name,
    email: acc.email,
    phone: acc.phone,
    city: acc.city || '',
    availabilityHours: acc.availabilityHours || '',
    waiverAcceptedAt: acc.waiverAcceptedAt || acc.createdAt,
    verified:
      typeof map[String(acc.email || '').toLowerCase()] === 'boolean'
        ? map[String(acc.email || '').toLowerCase()]
        : typeof map[String(acc.id || '').toLowerCase()] === 'boolean'
          ? map[String(acc.id || '').toLowerCase()]
          : Boolean(acc.verified),
  }));

  if (
    current.signedIn &&
    current.role === 'volunteer' &&
    !list.some(
      (v) =>
        (current.email && v.email.toLowerCase() === current.email.toLowerCase()) ||
        (current.userId && v.id === current.userId)
    )
  ) {
    const k = String(current.email || current.userId).toLowerCase();
    list.unshift({
      id: current.userId || 'active-vol',
      name: current.name,
      email: current.email,
      phone: current.phone,
      city: current.city,
      availabilityHours: 'Active session',
      waiverAcceptedAt: new Date().toISOString(),
      verified: typeof map[k] === 'boolean' ? map[k] : Boolean(current.verified),
    });
  }

  return list;
}

export function setVolunteerVerified(identifier, verified) {
  const key = String(identifier || '').trim().toLowerCase();
  if (!key) return false;
  const val = Boolean(verified);
  const map = readVerifiedMap();
  map[key] = val;

  const accounts = readAccounts();
  let updatedAccounts = false;
  const nextAccounts = accounts.map((acc) => {
    if (
      String(acc.email || '').toLowerCase() === key ||
      String(acc.id || '').toLowerCase() === key
    ) {
      updatedAccounts = true;
      if (acc.id) map[String(acc.id).toLowerCase()] = val;
      if (acc.email) map[String(acc.email).toLowerCase()] = val;
      return { ...acc, verified: val };
    }
    return acc;
  });

  try {
    window.localStorage.setItem(VERIFIED_VOLUNTEERS_KEY, JSON.stringify(map));
  } catch {}
  if (updatedAccounts) {
    writeAccounts(nextAccounts);
  }

  // Keep active session in sync if this volunteer is currently signed in
  const current = getAuthSession();
  if (
    current.signedIn &&
    current.role === 'volunteer' &&
    (String(current.email || '').toLowerCase() === key ||
      String(current.userId || '').toLowerCase() === key)
  ) {
    const updated = writeCachedSession({ ...current, verified: val });
    writeSession(updated);
    emitAuthChange();
  }
  return val;
}

const ADMIN_ACCOUNTS_KEY = 'warmcheck_admin_accounts_v1';
const ADMIN_LOCKOUT_KEY = 'warmcheck_admin_lockout_v1';
const ADMIN_MAX_ATTEMPTS = 5;
const ADMIN_LOCKOUT_MS = 30 * 1000;

function readAdminAccounts() {
  try {
    const raw = window.localStorage.getItem(ADMIN_ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAdminAccounts(list) {
  window.localStorage.setItem(ADMIN_ACCOUNTS_KEY, JSON.stringify(list));
}

function readAdminLockout() {
  try {
    const raw = window.localStorage.getItem(ADMIN_LOCKOUT_KEY);
    return raw ? JSON.parse(raw) : { attempts: 0, lockedUntil: 0 };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function writeAdminLockout(state) {
  try {
    window.localStorage.setItem(ADMIN_LOCKOUT_KEY, JSON.stringify(state));
  } catch {}
}

export function hasAdminAccount() {
  if (isSupabaseConfigured && supabase) return true;
  return readAdminAccounts().length > 0;
}

export async function setupFirstAdmin({ name, email, password, confirmPassword }) {
  if (isSupabaseConfigured && supabase) {
    throw new Error('Admin accounts are managed in Supabase Auth.');
  }
  if (readAdminAccounts().length > 0) {
    throw new Error('An admin account already exists. Please sign in.');
  }
  const cleanName = cleanDisplayName(name) || 'City Coordinator';
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');
  const rawConfirm = String(confirmPassword ?? '');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (rawPassword.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  if (rawPassword !== rawConfirm) {
    throw new Error('Passwords do not match.');
  }

  const { saltHex, hashHex } = await createSaltedHash(rawPassword);
  const city = readSavedCityLabel() || 'Chicago, Illinois';
  const account = {
    id: `admin-${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    city,
    passwordSalt: saltHex,
    passwordHash: hashHex,
    createdAt: new Date().toISOString(),
  };
  writeAdminAccounts([account]);
  writeAdminLockout({ attempts: 0, lockedUntil: 0 });

  const session = writeCachedSession({
    signedIn: true,
    userId: account.id,
    role: 'admin',
    name: account.name,
    email: account.email,
    phone: '',
    city: account.city,
    verified: true,
  });
  emitAuthChange();
  return session;
}

export async function signInAdmin({ email, password } = {}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  const lock = readAdminLockout();
  if (lock.lockedUntil && Date.now() < lock.lockedUntil) {
    const secs = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
    throw new Error(`Too many failed attempts. Please wait ${secs}s before trying again.`);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !rawPassword) {
    throw new Error(INVALID_LOGIN_MESSAGE);
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: rawPassword,
    });
    if (error) {
      const nextAttempts = (lock.attempts || 0) + 1;
      writeAdminLockout(
        nextAttempts >= ADMIN_MAX_ATTEMPTS
          ? { attempts: 0, lockedUntil: Date.now() + ADMIN_LOCKOUT_MS }
          : { attempts: nextAttempts, lockedUntil: 0 }
      );
      throw new Error(INVALID_LOGIN_MESSAGE);
    }

    const session = await applySupabaseUserSession(data.user, {});
    if (session.role !== 'admin') {
      await logoutAll();
      throw new Error('Access denied: this account does not have administrator permissions.');
    }
    writeAdminLockout({ attempts: 0, lockedUntil: 0 });
    return session;
  }

  const accounts = readAdminAccounts();
  const account = accounts.find(
    (acc) => String(acc.email || '').trim().toLowerCase() === cleanEmail
  );

  if (!account || !account.passwordSalt || !account.passwordHash) {
    const nextAttempts = (lock.attempts || 0) + 1;
    writeAdminLockout(
      nextAttempts >= ADMIN_MAX_ATTEMPTS
        ? { attempts: 0, lockedUntil: Date.now() + ADMIN_LOCKOUT_MS }
        : { attempts: nextAttempts, lockedUntil: 0 }
    );
    throw new Error(INVALID_LOGIN_MESSAGE);
  }

  const candidateHash = await derivePasswordHash(
    rawPassword,
    hexToBytes(account.passwordSalt)
  );

  if (!constantTimeEqualHex(candidateHash, account.passwordHash)) {
    const nextAttempts = (lock.attempts || 0) + 1;
    writeAdminLockout(
      nextAttempts >= ADMIN_MAX_ATTEMPTS
        ? { attempts: 0, lockedUntil: Date.now() + ADMIN_LOCKOUT_MS }
        : { attempts: nextAttempts, lockedUntil: 0 }
    );
    throw new Error(INVALID_LOGIN_MESSAGE);
  }

  writeAdminLockout({ attempts: 0, lockedUntil: 0 });
  const session = writeCachedSession({
    signedIn: true,
    userId: account.id,
    role: 'admin',
    name: account.name,
    email: account.email,
    phone: '',
    city: account.city || readSavedCityLabel() || 'Chicago, Illinois',
    verified: true,
  });
  emitAuthChange();
  return session;
}

export async function signOutAdmin() {
  return logoutAll();
}
