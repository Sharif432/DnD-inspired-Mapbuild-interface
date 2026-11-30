import crypto from 'node:crypto';

export interface CampaignIndexEntry {
  id: string;
  name: string;
  updatedAt: string;
  mapCount: number;
}

const SESSION_SECRET_FALLBACK = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envSecret = process.env.DM_SESSION_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return Buffer.from(envSecret, 'utf8');
  }
  return SESSION_SECRET_FALLBACK;
}

export function isUpstashConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return Boolean(url && token && /^https?:\/\//i.test(url));
}

export function isValidCampaignId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,64}$/.test(id);
}

// Method 1: Keyed Namespace per Campaign
export const CAMPAIGN_INDEX_KEY = 'bg:campaigns:index';

export function dmCampaignKey(campaignId: string): string {
  return `bg:campaign:${campaignId}:dm`;
}

export function playerSnapshotKey(campaignId: string): string {
  return `bg:campaign:${campaignId}:player`;
}

export function dmAuthKey(campaignId: string): string {
  return `bg:campaign:${campaignId}:auth`;
}

async function upstashCommand<T = unknown>(
  args: Array<string | number>
): Promise<T> {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!baseUrl || !token) {
    throw new Error('Upstash Redis credentials are not configured.');
  }

  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });

  if (!res.ok) {
    throw new Error(`Upstash REST error (${res.status})`);
  }

  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) {
    throw new Error(data.error);
  }
  return data.result as T;
}

export async function redisGetJson<T>(key: string): Promise<T | null> {
  const raw = await upstashCommand<string | null>(['GET', key]);
  if (!raw) return null;
  if (typeof raw === 'string') {
    return JSON.parse(raw) as T;
  }
  return raw as unknown as T;
}

export async function redisSetJson(key: string, value: unknown): Promise<void> {
  await upstashCommand(['SET', key, JSON.stringify(value)]);
}

export async function redisDel(key: string): Promise<void> {
  await upstashCommand(['DEL', key]);
}

export function hashPasscodeScrypt(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscodeScrypt(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const storedBuf = Buffer.from(hexHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function signDmBearerToken(campaignId: string): string {
  const payload = JSON.stringify({
    cid: campaignId,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12h session
  });
  const b64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(b64)
    .digest('base64url');
  return `${b64}.${sig}`;
}

export function verifyDmBearerToken(
  authHeader: string | undefined,
  campaignId: string
): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice('Bearer '.length).trim();
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const b64 = token.slice(0, dot);
  const sig = token.slice(dot + 1);

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(b64)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(b64, 'base64url').toString('utf8')
    ) as { cid?: string; exp?: number };
    if (parsed.cid !== campaignId) return false;
    if (!parsed.exp || Date.now() > parsed.exp) return false;
    return true;
  } catch {
    return false;
  }
}
