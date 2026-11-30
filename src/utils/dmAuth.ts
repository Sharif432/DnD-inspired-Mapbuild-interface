const LEGACY_DM_AUTH_KEY = 'bastion-grid-dm-auth-v1';

function authKeyForCampaign(campaignId: string): string {
  return `bastion-grid-dm-auth:${campaignId}`;
}

interface DmAuthRecord {
  hash: string;
  locked: boolean;
}

async function hashPassword(password: string, campaignId: string): Promise<string> {
  const salted = `bastion-grid-dm-lock:${campaignId}:${password}`;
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

async function hashLegacyPassword(password: string): Promise<string> {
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
    // Fallback below
  }
  let h = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

function readAuthRecord(campaignId: string): { record: DmAuthRecord; isLegacy: boolean } | null {
  try {
    const raw = localStorage.getItem(authKeyForCampaign(campaignId));
    if (raw) {
      const parsed = JSON.parse(raw) as DmAuthRecord;
      if (parsed && typeof parsed.hash === 'string') {
        return {
          record: { hash: parsed.hash, locked: Boolean(parsed.locked) },
          isLegacy: false,
        };
      }
    }
    if (campaignId === 'default-campaign') {
      const legacy = localStorage.getItem(LEGACY_DM_AUTH_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy) as DmAuthRecord;
        if (parsed && typeof parsed.hash === 'string') {
          return {
            record: { hash: parsed.hash, locked: Boolean(parsed.locked) },
            isLegacy: true,
          };
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeAuthRecord(campaignId: string, record: DmAuthRecord): void {
  try {
    localStorage.setItem(authKeyForCampaign(campaignId), JSON.stringify(record));
  } catch {
    // Ignore storage errors
  }
}

export function hasLocalDmPassword(campaignId: string): boolean {
  return Boolean(readAuthRecord(campaignId)?.record.hash);
}

export function isLocalDmLocked(campaignId: string): boolean {
  const found = readAuthRecord(campaignId);
  if (!found) return false;
  return found.record.locked;
}

export async function setLocalDmPassword(
  campaignId: string,
  password: string
): Promise<void> {
  const hash = await hashPassword(password, campaignId);
  writeAuthRecord(campaignId, { hash, locked: false });
  if (campaignId === 'default-campaign') {
    try {
      localStorage.removeItem(LEGACY_DM_AUTH_KEY);
    } catch {
      // Ignore
    }
  }
}

export async function verifyLocalDmPassword(
  campaignId: string,
  password: string
): Promise<boolean> {
  const found = readAuthRecord(campaignId);
  if (!found) return true;
  const candidate = found.isLegacy
    ? await hashLegacyPassword(password)
    : await hashPassword(password, campaignId);
  return candidate === found.record.hash;
}

export function setLocalDmLockedState(campaignId: string, locked: boolean): void {
  const found = readAuthRecord(campaignId);
  if (!found) return;
  writeAuthRecord(campaignId, { ...found.record, locked });
}

export function clearLocalDmPassword(campaignId: string): void {
  try {
    localStorage.removeItem(authKeyForCampaign(campaignId));
    if (campaignId === 'default-campaign') {
      localStorage.removeItem(LEGACY_DM_AUTH_KEY);
    }
  } catch {
    // Ignore
  }
}
