const DM_AUTH_STORAGE_KEY = 'bastion-grid-dm-auth-v1';

interface DmAuthRecord {
  hash: string;
  locked: boolean;
}

async function hashPassword(password: string): Promise<string> {
  const salted = `bastion-grid-dm-lock:${password}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(salted);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below if subtle crypto is unavailable
  }
  let h = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

function readAuthRecord(): DmAuthRecord | null {
  try {
    const raw = localStorage.getItem(DM_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DmAuthRecord;
    if (parsed && typeof parsed.hash === 'string') {
      return { hash: parsed.hash, locked: Boolean(parsed.locked) };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeAuthRecord(record: DmAuthRecord): void {
  try {
    localStorage.setItem(DM_AUTH_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage errors
  }
}

export function hasDmPassword(): boolean {
  return Boolean(readAuthRecord()?.hash);
}

export function isDmLocked(): boolean {
  const rec = readAuthRecord();
  if (!rec) return false;
  return rec.locked;
}

export async function setDmPassword(password: string): Promise<void> {
  const hash = await hashPassword(password);
  writeAuthRecord({ hash, locked: false });
}

export async function verifyDmPassword(password: string): Promise<boolean> {
  const rec = readAuthRecord();
  if (!rec) return true;
  const candidate = await hashPassword(password);
  return candidate === rec.hash;
}

export function setDmLockedState(locked: boolean): void {
  const rec = readAuthRecord();
  if (!rec) return;
  writeAuthRecord({ ...rec, locked });
}

export function clearDmPassword(): void {
  try {
    localStorage.removeItem(DM_AUTH_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
