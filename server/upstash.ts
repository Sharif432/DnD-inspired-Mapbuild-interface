import crypto from 'node:crypto';
import { decodeRedisPayload, encodeRedisPayload } from './redisCodec.js';

export interface CampaignIndexEntry {
  id: string;
  name: string;
  updatedAt: string;
  mapCount: number;
}

export interface WorkspaceMetaRecord {
  id: string;
  label: string;
  passcodeHash?: string;
  activeCampaignId?: string;
  activeMapId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RedisSessionRecord {
  workspaceId: string;
  activeCampaignId?: string;
  activeMapId?: string;
  createdAt: string;
  lastSeenAt: string;
}

export const WORKSPACE_SESSION_COOKIE = 'bg_ws_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

const SESSION_SECRET_FALLBACK = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envSecret = process.env.DM_SESSION_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return Buffer.from(envSecret, 'utf8');
  }
  return SESSION_SECRET_FALLBACK;
}

export function getStorageName(): string {
  const raw = process.env.STORAGE_NAME?.trim().toLowerCase();
  if (raw && /^[a-z0-9][a-z0-9_-]{1,31}$/.test(raw)) {
    return raw;
  }
  return 'dnd-storage_upstash';
}

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

export function getUpstashCredentials(): {
  baseUrl: string | null;
  token: string | null;
  readOnlyToken: string | null;
} {
  const url = (
    cleanEnvValue(process.env.UPSTASH_REDIS_REST_URL) ||
    cleanEnvValue(process.env.KV_REST_API_URL)
  ).replace(/\/+$/, '');
  const token =
    cleanEnvValue(process.env.UPSTASH_REDIS_REST_TOKEN) ||
    cleanEnvValue(process.env.KV_REST_API_TOKEN);
  const readOnlyToken =
    cleanEnvValue(process.env.KV_REST_API_READ_ONLY_TOKEN) || token;

  if (!url || !token || !/^https?:\/\//i.test(url)) {
    return { baseUrl: null, token: null, readOnlyToken: null };
  }
  return { baseUrl: url, token, readOnlyToken };
}

export function getUpstashEnvDiagnostics(): {
  hasUrl: boolean;
  hasToken: boolean;
  hasReadOnlyToken: boolean;
  missingVars: string[];
} {
  const rawUrl =
    cleanEnvValue(process.env.UPSTASH_REDIS_REST_URL) ||
    cleanEnvValue(process.env.KV_REST_API_URL);
  const rawToken =
    cleanEnvValue(process.env.UPSTASH_REDIS_REST_TOKEN) ||
    cleanEnvValue(process.env.KV_REST_API_TOKEN);
  const rawReadOnly = cleanEnvValue(process.env.KV_REST_API_READ_ONLY_TOKEN);

  const hasUrl = Boolean(rawUrl && /^https?:\/\//i.test(rawUrl));
  const hasToken = Boolean(rawToken);
  const hasReadOnlyToken = Boolean(rawReadOnly);

  const missingVars: string[] = [];
  if (!hasUrl) missingVars.push('KV_REST_API_URL (or UPSTASH_REDIS_REST_URL)');
  if (!hasToken) {
    missingVars.push('KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_TOKEN)');
  }

  return { hasUrl, hasToken, hasReadOnlyToken, missingVars };
}

export function isUpstashConfigured(): boolean {
  const { baseUrl, token } = getUpstashCredentials();
  return Boolean(baseUrl && token);
}

export function isValidCampaignId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,64}$/.test(id);
}

export function normalizeWorkspaceId(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidWorkspaceId(id: string): boolean {
  return /^[a-z0-9][a-z0-9_-]{2,47}$/.test(id);
}

// Method 1 + Workspace Namespace Keys scoped by official STORAGE_NAME
export function wsMetaKey(workspaceId: string): string {
  return `${getStorageName()}:ws:${workspaceId}:meta`;
}

export function wsIndexKey(workspaceId: string): string {
  return `${getStorageName()}:ws:${workspaceId}:index`;
}

export function wsCampaignHashKey(
  workspaceId: string,
  campaignId: string
): string {
  return `${getStorageName()}:ws:${workspaceId}:campaign:${campaignId}`;
}

// Legacy string keys preserved for transparent read fallback & cleanup
export function wsDmCampaignKey(workspaceId: string, campaignId: string): string {
  return `${getStorageName()}:ws:${workspaceId}:campaign:${campaignId}:dm`;
}

export function wsPlayerSnapshotKey(
  workspaceId: string,
  campaignId: string
): string {
  return `${getStorageName()}:ws:${workspaceId}:campaign:${campaignId}:player`;
}

export function wsDmAuthKey(workspaceId: string, campaignId: string): string {
  return `${getStorageName()}:ws:${workspaceId}:campaign:${campaignId}:auth`;
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function wsSessionKey(rawToken: string): string {
  return `${getStorageName()}:session:${hashSessionToken(rawToken)}`;
}

export function createOpaqueSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

async function upstashCommand<T = unknown>(
  args: Array<string | number>,
  options?: { readOnly?: boolean }
): Promise<T> {
  const { baseUrl, token, readOnlyToken } = getUpstashCredentials();
  const activeToken = options?.readOnly ? readOnlyToken : token;

  if (!baseUrl || !activeToken) {
    throw new Error('Upstash Redis credentials are not configured.');
  }

  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${activeToken}`,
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

export async function redisGetJson<T>(
  key: string,
  options?: { readOnly?: boolean }
): Promise<T | null> {
  const raw = await upstashCommand<unknown>(['GET', key], options);
  return decodeRedisPayload<T>(raw);
}

export async function redisSetJson(key: string, value: unknown): Promise<number> {
  const encoded = encodeRedisPayload(value);
  await upstashCommand(['SET', key, encoded]);
  return Buffer.byteLength(encoded, 'utf8');
}

export async function redisSetJsonEx(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<number> {
  const encoded = encodeRedisPayload(value);
  await upstashCommand(['SET', key, encoded, 'EX', ttlSeconds]);
  return Buffer.byteLength(encoded, 'utf8');
}

export async function redisHGetJson<T>(
  key: string,
  field: string,
  options?: { readOnly?: boolean }
): Promise<T | null> {
  const raw = await upstashCommand<unknown>(['HGET', key, field], options);
  return decodeRedisPayload<T>(raw);
}

export async function redisHSetJsonFields(
  key: string,
  fields: Record<string, unknown>
): Promise<number> {
  const entries = Object.entries(fields);
  if (entries.length === 0) return 0;
  const args: Array<string | number> = ['HSET', key];
  let totalBytes = 0;
  for (const [field, value] of entries) {
    const encoded = encodeRedisPayload(value);
    totalBytes += Buffer.byteLength(encoded, 'utf8');
    args.push(field, encoded);
  }
  await upstashCommand(args);
  return totalBytes;
}

export async function redisHGetAllJson(
  key: string,
  options?: { readOnly?: boolean }
): Promise<Record<string, unknown> | null> {
  const raw = await upstashCommand<unknown>(['HGETALL', key], options);
  if (!raw) return null;

  const out: Record<string, unknown> = {};
  if (Array.isArray(raw)) {
    if (raw.length === 0) return null;
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const field = String(raw[i]);
      out[field] = decodeRedisPayload(raw[i + 1]);
    }
    return Object.keys(out).length > 0 ? out : null;
  }

  if (typeof raw === 'object') {
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length === 0) return null;
    for (const [field, val] of entries) {
      out[field] = decodeRedisPayload(val);
    }
    return out;
  }

  return null;
}

export async function redisHDelFields(
  key: string,
  fields: string[]
): Promise<void> {
  if (fields.length === 0) return;
  await upstashCommand(['HDEL', key, ...fields]);
}

export async function redisExpire(key: string, ttlSeconds: number): Promise<void> {
  await upstashCommand(['EXPIRE', key, ttlSeconds]);
}

export async function redisDel(...keys: string[]): Promise<void> {
  const filtered = keys.filter(Boolean);
  if (filtered.length === 0) return;
  await upstashCommand(['DEL', ...filtered]);
}

export async function pingUpstash(): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await upstashCommand<string>(['PING']);
    return { ok: res === 'PONG' || Boolean(res) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Upstash connection failed',
    };
  }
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
    exp: Date.now() + 1000 * 60 * 60 * 12,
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

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function formatSessionCookie(
  token: string,
  maxAgeSeconds: number,
  isSecure: boolean,
  crossSite = false
): string {
  const parts = [
    `${WORKSPACE_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    isSecure && crossSite ? 'SameSite=None' : 'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}
