const VOLUNTEER_SESSION_KEY = 'warmcheck_volunteer_session_v1';
const VOLUNTEER_ACCOUNTS_KEY = 'warmcheck_volunteer_accounts_v1';
const RESIDENT_SESSION_KEY = 'warmcheck_resident_session_v1';
const RESIDENT_ACCOUNTS_KEY = 'warmcheck_resident_accounts_v1';
const SELECTED_ROLE_KEY = 'warmcheck_selected_role_v1';
const PBKDF2_ITERATIONS = 100000;

export function getSelectedRole() {
  try {
    const val = window.localStorage.getItem(SELECTED_ROLE_KEY);
    return val === 'resident' || val === 'volunteer' ? val : null;
  } catch {
    return null;
  }
}

export function setSelectedRole(role) {
  try {
    if (role === 'resident' || role === 'volunteer') {
      window.localStorage.setItem(SELECTED_ROLE_KEY, role);
    } else {
      window.localStorage.removeItem(SELECTED_ROLE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSelectedRole() {
  setSelectedRole(null);
}

export function normalizeVolunteerName(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function cleanDisplayName(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ');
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
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) {
    throw new Error('Secure password hashing is unavailable in this browser.');
  }

  const encoder = new TextEncoder();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await cryptoApi.subtle.deriveBits(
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
  const saltBytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(saltBytes);
  const hashHex = await derivePasswordHash(password, saltBytes);
  return {
    saltHex: bytesToHex(saltBytes),
    hashHex,
  };
}

export const INVALID_US_PHONE_MESSAGE = 'Enter a valid US phone number';
export const INVALID_LOGIN_MESSAGE = 'Gmail or password is incorrect.';

/**
 * Extract 10 US phone digits ignoring +1 (or leading 1), spaces, dashes, and brackets.
 * Returns null when the input is not a valid 10-digit NANP US phone number.
 */
function extractUSPhoneDigits(rawPhone) {
  const trimmed = String(rawPhone ?? '').trim();
  if (!trimmed || !/^[+\d\s()-]+$/.test(trimmed)) {
    return null;
  }

  const compact = trimmed.replace(/[\s()-]/g, '');
  let digits = '';

  if (compact.startsWith('+')) {
    if (!/^\+1\d{10}$/.test(compact)) {
      return null;
    }
    digits = compact.slice(2);
  } else if (/^1\d{10}$/.test(compact)) {
    digits = compact.slice(1);
  } else if (/^\d{10}$/.test(compact)) {
    digits = compact;
  } else {
    return null;
  }

  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? digits : null;
}

/**
 * Validate and normalize a US phone number (NANP 10-digit rules).
 * Accepts 10 digits with optional +1 prefix, spaces, dashes, or brackets.
 * Area code and 3-digit exchange must each start with 2-9.
 */
export function formatAndValidateUSPhone(rawPhone) {
  const digits = extractUSPhoneDigits(rawPhone);
  if (!digits) {
    const error = new Error(INVALID_US_PHONE_MESSAGE);
    error.field = 'phone';
    throw error;
  }

  return {
    digits,
    formatted: `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`,
  };
}

function readAccounts() {
  try {
    const raw = window.localStorage.getItem(VOLUNTEER_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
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
          name: session.name || 'Volunteer',
          age: session.age ?? null,
          email: session.email || '',
          phone: session.phone || '',
          isDemo: Boolean(session.isDemo),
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
  try {
    const raw = window.localStorage.getItem(VOLUNTEER_SESSION_KEY);
    if (!raw) return { signedIn: false, name: '', age: null, email: '', phone: '', isDemo: false };
    const parsed = JSON.parse(raw);
    if (parsed?.signedIn) {
      return {
        signedIn: true,
        name: String(parsed.name || 'Volunteer'),
        age: typeof parsed.age === 'number' ? parsed.age : null,
        email: String(parsed.email || ''),
        phone: String(parsed.phone || ''),
        isDemo: Boolean(parsed.isDemo),
      };
    }
    return { signedIn: false, name: '', age: null, email: '', phone: '', isDemo: false };
  } catch {
    return { signedIn: false, name: '', age: null, email: '', phone: '', isDemo: false };
  }
}

export function getMaskedPhoneDisplay(rawPhone) {
  const digits = extractUSPhoneDigits(rawPhone);
  if (!digits) return 'WarmCheck Relay Active';
  return `(***) ***-${digits.slice(6)}`;
}

export async function signUpVolunteer({
  fullName,
  age,
  email,
  phone,
  password,
  confirmPassword,
  waiverAccepted,
  emergencyContactName = '',
  emergencyContactPhone = '',
  availabilityHours = 'Flexible',
}) {
  const displayName = cleanDisplayName(fullName);
  const normalizedName = normalizeVolunteerName(displayName);
  const ageText = String(age ?? '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');
  const rawConfirm = String(confirmPassword || '');
  const cleanEmergencyName = cleanDisplayName(emergencyContactName);
  const rawEmergencyPhone = String(emergencyContactPhone || '').trim();
  const cleanAvailability = String(availabilityHours || 'Flexible').trim();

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

  if (!/^[^\s@]+@gmail\.com$/i.test(cleanEmail)) {
    const error = new Error('Please enter a valid @gmail.com address.');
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

  const accounts = readAccounts();

  if (accounts.some((acc) => String(acc.email || '').toLowerCase() === cleanEmail)) {
    const error = new Error('An account with this Gmail address already exists.');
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
    emergencyContactName: cleanEmergencyName,
    emergencyContactPhone: parsedEmergencyPhone ? parsedEmergencyPhone.formatted : '',
    availabilityHours: cleanAvailability,
    waiverAcceptedAt: new Date().toISOString(),
    passwordSalt: saltHex,
    passwordHash: hashHex,
    createdAt: new Date().toISOString(),
  };

  writeAccounts([...accounts, newAccount]);

  const session = {
    signedIn: true,
    name: newAccount.name,
    age: newAccount.age,
    email: newAccount.email,
    phone: newAccount.phone,
    isDemo: false,
  };
  writeSession(session);
  setSelectedRole('volunteer');
  return session;
}

export async function signInVolunteer({ email, identifier, password }) {
  const rawEmail = String(email ?? identifier ?? '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!/^[^\s@]+@gmail\.com$/i.test(rawEmail) || !rawPassword) {
    throw new Error(INVALID_LOGIN_MESSAGE);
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

  const session = {
    signedIn: true,
    name: account.name,
    age: account.age ?? null,
    email: account.email || '',
    phone: account.phone || '',
    isDemo: false,
  };
  writeSession(session);
  setSelectedRole('volunteer');
  return session;
}

export async function signInDemoVolunteer() {
  const session = {
    signedIn: true,
    name: 'Demo Volunteer',
    age: null,
    email: '',
    phone: '',
    isDemo: true,
  };
  writeSession(session);
  setSelectedRole('volunteer');
  return session;
}

export async function signOutVolunteer() {
  writeSession(null);
  return { signedIn: false, name: '', age: null, email: '', phone: '', isDemo: false };
}

export async function signInResident({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!/^[^\s@]+@gmail\.com$/i.test(cleanEmail) || rawPassword.length < 6) {
    throw new Error(
      'Please enter a valid @gmail.com address and a password of at least 6 characters.'
    );
  }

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
        email: cleanEmail,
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

  const session = { signedIn: true, email: cleanEmail };
  try {
    window.localStorage.setItem(RESIDENT_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore quota error
  }
  setSelectedRole('resident');
  return session;
}

export async function signOutResident() {
  try {
    window.localStorage.removeItem(RESIDENT_SESSION_KEY);
  } catch {
    // Ignore
  }
  clearSelectedRole();
  return { signedIn: false, email: '' };
}
