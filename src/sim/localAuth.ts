export interface SavedAccountData<TCareer = unknown, TCampaign = unknown> {
  career: TCareer;
  campaign: TCampaign;
  updatedAt: number;
}

interface StoredAccountRecord {
  username: string;
  saltHex: string;
  hashHex: string;
  createdAt: number;
  updatedAt: number;
  data?: SavedAccountData;
}

const ACCOUNTS_KEY = 'skyline_local_accounts_v1';
const ACTIVE_USER_KEY = 'skyline_local_active_user_v1';
const PBKDF2_ITERATIONS = 100000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(hex.length / 2);
  const out = new Uint8Array(buf);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function readAccounts(): Record<string, StoredAccountRecord> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredAccountRecord>) : {};
  } catch {
    return {};
  }
}

function writeAccounts(map: Record<string, StoredAccountRecord>): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

async function hashPassword(password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toHex(new Uint8Array(bits));
}

function normalizeUserKey(username: string): string {
  return username.trim().toLowerCase();
}

export function getActiveLocalUser(): string | null {
  try {
    const activeKey = localStorage.getItem(ACTIVE_USER_KEY);
    if (!activeKey) return null;
    const accounts = readAccounts();
    return accounts[activeKey]?.username || null;
  } catch {
    return null;
  }
}

export function getLocalAccountNames(): string[] {
  const accounts = readAccounts();
  return Object.values(accounts)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((r) => r.username);
}

export async function createLocalAccount<TCareer, TCampaign>(
  usernameInput: string,
  password: string,
  career: TCareer,
  campaign: TCampaign
): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const username = usernameInput.trim();
  if (username.length < 2 || username.length > 20) {
    return { ok: false, error: 'Username must be 2–20 characters.' };
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
    return { ok: false, error: 'Use letters, numbers, _, ., or - only.' };
  }
  if (password.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }
  const key = normalizeUserKey(username);
  const accounts = readAccounts();
  if (accounts[key]) {
    return { ok: false, error: 'That username is already taken on this device.' };
  }

  const saltBuf = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuf);
  crypto.getRandomValues(salt);
  const hashHex = await hashPassword(password, salt);
  const now = Date.now();

  accounts[key] = {
    username,
    saltHex: toHex(salt),
    hashHex,
    createdAt: now,
    updatedAt: now,
    data: { career, campaign, updatedAt: now },
  };
  writeAccounts(accounts);
  try {
    localStorage.setItem(ACTIVE_USER_KEY, key);
  } catch {
    // ignore
  }
  return { ok: true, username };
}

export async function signInLocalAccount<TCareer, TCampaign>(
  usernameInput: string,
  password: string
): Promise<
  | { ok: true; username: string; data: SavedAccountData<TCareer, TCampaign> | null }
  | { ok: false; error: string }
> {
  const username = usernameInput.trim();
  if (!username || !password) {
    return { ok: false, error: 'Enter both a username and password.' };
  }
  const key = normalizeUserKey(username);
  const accounts = readAccounts();
  const record = accounts[key];
  if (!record) {
    return { ok: false, error: 'No local account found with that username.' };
  }

  const hashHex = await hashPassword(password, fromHex(record.saltHex));
  if (hashHex !== record.hashHex) {
    return { ok: false, error: 'Incorrect password.' };
  }

  record.updatedAt = Date.now();
  accounts[key] = record;
  writeAccounts(accounts);
  try {
    localStorage.setItem(ACTIVE_USER_KEY, key);
  } catch {
    // ignore
  }
  return {
    ok: true,
    username: record.username,
    data: (record.data as SavedAccountData<TCareer, TCampaign> | undefined) || null,
  };
}

export function saveLocalAccountData<TCareer, TCampaign>(
  username: string | null,
  career: TCareer,
  campaign: TCampaign
): void {
  if (!username) return;
  const key = normalizeUserKey(username);
  const accounts = readAccounts();
  const record = accounts[key];
  if (!record) return;
  const now = Date.now();
  record.updatedAt = now;
  record.data = { career, campaign, updatedAt: now };
  accounts[key] = record;
  writeAccounts(accounts);
}

export function signOutLocalAccount(): void {
  try {
    localStorage.removeItem(ACTIVE_USER_KEY);
  } catch {
    // ignore
  }
}
