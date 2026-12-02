import {
  CampaignIndexEntry,
  RedisSessionRecord,
  SESSION_TTL_SECONDS,
  WORKSPACE_SESSION_COOKIE,
  WorkspaceMetaRecord,
  createOpaqueSessionToken,
  formatSessionCookie,
  getStorageName,
  getUpstashEnvDiagnostics,
  hashPasscodeScrypt,
  isUpstashConfigured,
  isValidCampaignId,
  isValidWorkspaceId,
  normalizeWorkspaceId,
  parseCookies,
  pingUpstash,
  redisDel,
  redisExpire,
  redisGetJson,
  redisHDelFields,
  redisHGetAllJson,
  redisHGetJson,
  redisHSetJsonFields,
  redisSetJson,
  redisSetJsonEx,
  signDmBearerToken,
  verifyDmBearerToken,
  verifyPasscodeScrypt,
  wsCampaignHashKey,
  wsDmAuthKey,
  wsDmCampaignKey,
  wsIndexKey,
  wsMetaKey,
  wsPlayerSnapshotKey,
  wsSessionKey,
} from './upstash.js';
import {
  packEncounterRecord,
  packPlayerSnapshotRecord,
  unpackEncounterRecord,
  unpackPlayerSnapshotRecord,
} from './redisCodec.js';

export interface ApiRequestLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, unknown>;
  params?: Record<string, string>;
}

export interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  json: (data: unknown) => void;
  setHeader?: (name: string, value: string | string[]) => unknown;
}

interface SessionPayload extends RedisSessionRecord {
  unlockedCampaigns?: string[];
}

function getHeader(
  req: ApiRequestLike,
  name: string
): string | undefined {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0];
  return val;
}

function isSecureRequest(req: ApiRequestLike): boolean {
  const proto = getHeader(req, 'x-forwarded-proto');
  return Boolean(
    proto?.includes('https') ||
      process.env.VERCEL === '1' ||
      process.env.NODE_ENV === 'production'
  );
}

function isCrossSiteRequest(req: ApiRequestLike): boolean {
  return getHeader(req, 'sec-fetch-site')?.toLowerCase() === 'cross-site';
}

function parseRequestBody<T>(req: ApiRequestLike): T | null {
  if (!req.body) return null;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as T;
    } catch {
      return null;
    }
  }
  if (typeof req.body === 'object') {
    return req.body as T;
  }
  return null;
}

function extractQueryString(req: ApiRequestLike, key: string): string | null {
  const raw = req.params?.[key] ?? req.query?.[key];
  const val = Array.isArray(raw) ? raw[0] : raw;
  return typeof val === 'string' ? val : null;
}

function extractCampaignId(req: ApiRequestLike): string | null {
  const id = extractQueryString(req, 'id');
  if (!id || !isValidCampaignId(id)) return null;
  return id;
}

function extractWorkspaceToken(req: ApiRequestLike): string | null {
  const headerToken = getHeader(req, 'x-workspace-session')?.trim();
  if (headerToken && headerToken.length >= 16) return headerToken;
  const cookies = parseCookies(getHeader(req, 'cookie'));
  const cookieToken = cookies[WORKSPACE_SESSION_COOKIE]?.trim();
  if (cookieToken && cookieToken.length >= 16) return cookieToken;
  return null;
}

async function resolveWorkspaceSession(req: ApiRequestLike): Promise<{
  token: string;
  session: SessionPayload;
  meta: WorkspaceMetaRecord;
} | null> {
  const token = extractWorkspaceToken(req);
  if (!token) return null;

  const key = wsSessionKey(token);
  const session = await redisGetJson<SessionPayload>(key);
  if (!session?.workspaceId || !isValidWorkspaceId(session.workspaceId)) {
    return null;
  }

  const meta = await redisGetJson<WorkspaceMetaRecord>(
    wsMetaKey(session.workspaceId)
  );
  if (!meta) return null;

  return { token, session, meta };
}

interface CampaignHashMeta {
  id: string;
  name: string;
  updatedAt: string;
  activeMapId: string;
  mapIds: string[];
  partyRoster?: unknown[];
}

async function loadCampaignAuthHash(
  workspaceId: string,
  campaignId: string
): Promise<{ hash: string } | null> {
  const hashKey = wsCampaignHashKey(workspaceId, campaignId);
  const fromHash = await redisHGetJson<{ hash: string }>(hashKey, 'auth');
  if (fromHash?.hash) return fromHash;

  const legacy = await redisGetJson<{ hash: string }>(
    wsDmAuthKey(workspaceId, campaignId)
  );
  if (legacy?.hash) {
    // Opportunistically migrate auth into Campaign Hash
    await redisHSetJsonFields(hashKey, { auth: legacy }).catch(() => {});
    return legacy;
  }
  return null;
}

async function loadCampaignFromRedis(
  workspaceId: string,
  campaignId: string
): Promise<Record<string, unknown> | null> {
  const hashKey = wsCampaignHashKey(workspaceId, campaignId);
  const fields = await redisHGetAllJson(hashKey);

  if (fields && fields.meta && typeof fields.meta === 'object') {
    const meta = fields.meta as Partial<CampaignHashMeta>;
    const orderedIds = Array.isArray(meta.mapIds)
      ? meta.mapIds.filter((x): x is string => typeof x === 'string')
      : [];
    const seen = new Set<string>();
    const maps: Array<Record<string, unknown>> = [];

    for (const mapId of orderedIds) {
      const rawMap = fields[`map:${mapId}`];
      if (rawMap && typeof rawMap === 'object') {
        maps.push(unpackEncounterRecord(rawMap as Record<string, unknown>));
        seen.add(mapId);
      }
    }
    for (const [k, val] of Object.entries(fields)) {
      if (!k.startsWith('map:')) continue;
      const mapId = k.slice(4);
      if (seen.has(mapId) || !val || typeof val !== 'object') continue;
      maps.push(unpackEncounterRecord(val as Record<string, unknown>));
    }

    if (maps.length > 0) {
      return {
        id: meta.id || campaignId,
        name: meta.name || 'Campaign',
        updatedAt: meta.updatedAt || new Date().toISOString(),
        activeMapId:
          meta.activeMapId || (maps[0].id as string | undefined) || '',
        maps,
        ...(Array.isArray(meta.partyRoster)
          ? { partyRoster: meta.partyRoster }
          : {}),
      };
    }
  }

  // Legacy fallback for existing string-based campaigns
  const legacy = await redisGetJson<Record<string, unknown>>(
    wsDmCampaignKey(workspaceId, campaignId)
  );
  if (!legacy) return null;

  const rawMaps = Array.isArray(legacy.maps) ? legacy.maps : [];
  const maps = rawMaps
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .map((m) => unpackEncounterRecord(m));

  const normalized: Record<string, unknown> = {
    ...legacy,
    id: campaignId,
    maps,
  };

  // Lazily migrate legacy string campaign into Option 5 Redis Hash
  if (maps.length > 0) {
    await saveCampaignToRedis(workspaceId, {
      id: campaignId,
      name: typeof legacy.name === 'string' ? legacy.name : 'Campaign',
      updatedAt:
        typeof legacy.updatedAt === 'string'
          ? legacy.updatedAt
          : new Date().toISOString(),
      activeMapId:
        typeof legacy.activeMapId === 'string'
          ? legacy.activeMapId
          : String(maps[0].id ?? ''),
      maps,
      partyRoster: Array.isArray(legacy.partyRoster)
        ? legacy.partyRoster
        : undefined,
    }).catch(() => {});
  }

  return normalized;
}

async function saveCampaignToRedis(
  workspaceId: string,
  payload: {
    id: string;
    name: string;
    updatedAt: string;
    activeMapId: string;
    maps: Array<Record<string, unknown>>;
    allMapIds?: string[];
    partialMaps?: boolean;
    partyRoster?: unknown[];
  }
): Promise<{ storedBytes: number; needsFullSync?: boolean; mapCount: number }> {
  const hashKey = wsCampaignHashKey(workspaceId, payload.id);
  const existingMeta = await redisHGetJson<CampaignHashMeta>(hashKey, 'meta');

  if (payload.partialMaps && !existingMeta) {
    return { storedBytes: 0, needsFullSync: true, mapCount: 0 };
  }

  const providedMapIds = payload.maps
    .map((m) => (typeof m.id === 'string' ? m.id : ''))
    .filter(Boolean);
  const allMapIds =
    Array.isArray(payload.allMapIds) && payload.allMapIds.length > 0
      ? payload.allMapIds.filter((x): x is string => typeof x === 'string')
      : providedMapIds;

  const activeMapId =
    payload.activeMapId || allMapIds[0] || providedMapIds[0] || '';

  const resolvedPartyRoster = Array.isArray(payload.partyRoster)
    ? payload.partyRoster
    : Array.isArray(existingMeta?.partyRoster)
    ? existingMeta.partyRoster
    : undefined;

  const meta: CampaignHashMeta = {
    id: payload.id,
    name: payload.name,
    updatedAt: payload.updatedAt,
    activeMapId,
    mapIds: allMapIds,
    ...(resolvedPartyRoster ? { partyRoster: resolvedPartyRoster } : {}),
  };

  const fields: Record<string, unknown> = { meta };
  for (const m of payload.maps) {
    const mapId = typeof m.id === 'string' ? m.id : '';
    if (!mapId) continue;
    fields[`map:${mapId}`] = packEncounterRecord(m);
  }

  const storedBytes = await redisHSetJsonFields(hashKey, fields);

  // Clean up any removed maps from the Hash
  if (existingMeta && Array.isArray(existingMeta.mapIds)) {
    const keepSet = new Set(allMapIds);
    const removedFields = existingMeta.mapIds
      .filter((id) => id && !keepSet.has(id))
      .map((id) => `map:${id}`);
    if (removedFields.length > 0) {
      await redisHDelFields(hashKey, removedFields);
    }
  }

  return { storedBytes, mapCount: allMapIds.length };
}

async function isAuthorizedForCampaign(
  req: ApiRequestLike,
  workspaceId: string,
  campaignId: string,
  session: SessionPayload
): Promise<{ authorized: boolean; passwordRequired: boolean }> {
  const storedAuth = await loadCampaignAuthHash(workspaceId, campaignId);
  if (!storedAuth?.hash) {
    return { authorized: true, passwordRequired: false };
  }
  if (session.unlockedCampaigns?.includes(campaignId)) {
    return { authorized: true, passwordRequired: true };
  }
  const ok = verifyDmBearerToken(getHeader(req, 'authorization'), campaignId);
  return { authorized: ok, passwordRequired: true };
}

async function upsertWorkspaceCampaignIndex(
  workspaceId: string,
  entry: CampaignIndexEntry
): Promise<void> {
  const current =
    (await redisGetJson<CampaignIndexEntry[]>(wsIndexKey(workspaceId))) ?? [];
  const next = [
    entry,
    ...current.filter((item) => item.id !== entry.id),
  ].slice(0, 100);
  await redisSetJson(wsIndexKey(workspaceId), next);
}

async function removeFromWorkspaceCampaignIndex(
  workspaceId: string,
  campaignId: string
): Promise<void> {
  const current =
    (await redisGetJson<CampaignIndexEntry[]>(wsIndexKey(workspaceId))) ?? [];
  const next = current.filter((item) => item.id !== campaignId);
  await redisSetJson(wsIndexKey(workspaceId), next);
}

function sanitizeWorkspaceMetaForClient(meta: WorkspaceMetaRecord) {
  return {
    id: meta.id,
    label: meta.label,
    hasPasscode: Boolean(meta.passcodeHash),
    activeCampaignId: meta.activeCampaignId ?? null,
    activeMapId: meta.activeMapId ?? null,
    updatedAt: meta.updatedAt,
  };
}

export async function handleHealth(
  _req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  const configured = isUpstashConfigured();
  const diag = getUpstashEnvDiagnostics();
  let pingOk = false;
  let pingError: string | undefined;

  if (configured) {
    const ping = await pingUpstash();
    pingOk = ping.ok;
    pingError = ping.error;
  }

  res.status(200).json({
    ok: true,
    storage: configured ? 'upstash-redis' : 'local-only',
    upstashConfigured: configured,
    storageName: getStorageName(),
    storageFormat: 'hash-bitset-gzip-v5',
    pingOk,
    pingError,
    missingVars: diag.missingVars,
    hasReadOnlyToken: diag.hasReadOnlyToken,
  });
}

export async function handleWorkspaceSession(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  if (!isUpstashConfigured()) {
    res.status(200).json({
      authenticated: false,
      upstashConfigured: false,
    });
    return;
  }

  const secure = isSecureRequest(req);
  const crossSite = isCrossSiteRequest(req);

  if (req.method === 'GET') {
    const resolved = await resolveWorkspaceSession(req);
    if (!resolved) {
      res.status(200).json({
        authenticated: false,
        upstashConfigured: true,
      });
      return;
    }

    const { token, session, meta } = resolved;
    const now = new Date().toISOString();
    const updatedSession: SessionPayload = {
      ...session,
      lastSeenAt: now,
    };
    await redisSetJsonEx(wsSessionKey(token), updatedSession, SESSION_TTL_SECONDS);

    const campaigns =
      (await redisGetJson<CampaignIndexEntry[]>(wsIndexKey(meta.id))) ?? [];
    const targetCampaignId =
      session.activeCampaignId ?? meta.activeCampaignId ?? campaigns[0]?.id ?? null;

    let activeCampaign: Record<string, unknown> | null = null;
    let activeCampaignLocked = false;
    let passwordRequired = false;

    if (targetCampaignId && isValidCampaignId(targetCampaignId)) {
      const authCheck = await isAuthorizedForCampaign(
        req,
        meta.id,
        targetCampaignId,
        updatedSession
      );
      passwordRequired = authCheck.passwordRequired;
      if (!authCheck.authorized) {
        activeCampaignLocked = true;
      } else {
        activeCampaign = await loadCampaignFromRedis(meta.id, targetCampaignId);
      }
    }

    res.status(200).json({
      authenticated: true,
      upstashConfigured: true,
      workspace: sanitizeWorkspaceMetaForClient(meta),
      campaigns,
      activeCampaignId: targetCampaignId,
      activeMapId: session.activeMapId ?? meta.activeMapId ?? null,
      activeCampaign,
      activeCampaignLocked,
      passwordRequired,
    });
    return;
  }

  if (req.method === 'POST') {
    const body =
      parseRequestBody<{
        action?: 'login' | 'logout' | 'set_passcode';
        workspaceId?: string;
        passcode?: string;
        label?: string;
      }>(req) ?? {};
    const action = body?.action ?? 'login';

    if (action === 'logout') {
      const token = extractWorkspaceToken(req);
      if (token) {
        await redisDel(wsSessionKey(token));
      }
      res.setHeader?.(
        'Set-Cookie',
        formatSessionCookie('', 0, secure, crossSite)
      );
      res.status(200).json({ ok: true, authenticated: false });
      return;
    }

    if (action === 'set_passcode') {
      const resolved = await resolveWorkspaceSession(req);
      if (!resolved) {
        res.status(401).json({ error: 'Workspace session required' });
        return;
      }
      const nextPasscode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
      const updatedMeta: WorkspaceMetaRecord = {
        ...resolved.meta,
        passcodeHash: nextPasscode ? hashPasscodeScrypt(nextPasscode) : undefined,
        updatedAt: new Date().toISOString(),
      };
      await redisSetJson(wsMetaKey(resolved.meta.id), updatedMeta);
      res.status(200).json({
        ok: true,
        workspace: sanitizeWorkspaceMetaForClient(updatedMeta),
      });
      return;
    }

    const rawWs = typeof body?.workspaceId === 'string' ? body.workspaceId : '';
    const wsId = normalizeWorkspaceId(rawWs);
    if (!isValidWorkspaceId(wsId)) {
      res.status(400).json({
        error:
          'Workspace Code must be 3–48 characters (letters, numbers, hyphens, or underscores).',
      });
      return;
    }

    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    const existingMeta = await redisGetJson<WorkspaceMetaRecord>(wsMetaKey(wsId));
    const now = new Date().toISOString();
    let created = false;
    let meta: WorkspaceMetaRecord;

    if (!existingMeta) {
      created = true;
      meta = {
        id: wsId,
        label:
          typeof body?.label === 'string' && body.label.trim()
            ? body.label.trim().slice(0, 60)
            : wsId,
        passcodeHash: passcode ? hashPasscodeScrypt(passcode) : undefined,
        createdAt: now,
        updatedAt: now,
      };
      await redisSetJson(wsMetaKey(wsId), meta);
      await redisSetJson(wsIndexKey(wsId), []);
    } else {
      if (existingMeta.passcodeHash) {
        if (!passcode || !verifyPasscodeScrypt(passcode, existingMeta.passcodeHash)) {
          res.status(401).json({
            ok: false,
            passcodeRequired: true,
            error: passcode
              ? 'Incorrect Workspace Passcode.'
              : 'This DM Workspace requires its passcode.',
          });
          return;
        }
      }
      meta = existingMeta;
    }

    const newToken = createOpaqueSessionToken();
    const sessionRecord: SessionPayload = {
      workspaceId: meta.id,
      activeCampaignId: meta.activeCampaignId,
      activeMapId: meta.activeMapId,
      createdAt: now,
      lastSeenAt: now,
      unlockedCampaigns: [],
    };
    await redisSetJsonEx(wsSessionKey(newToken), sessionRecord, SESSION_TTL_SECONDS);
    res.setHeader?.(
      'Set-Cookie',
      formatSessionCookie(newToken, SESSION_TTL_SECONDS, secure, crossSite)
    );

    const campaigns =
      (await redisGetJson<CampaignIndexEntry[]>(wsIndexKey(meta.id))) ?? [];
    const targetCampaignId = meta.activeCampaignId ?? campaigns[0]?.id ?? null;

    let activeCampaign: Record<string, unknown> | null = null;
    let activeCampaignLocked = false;
    let passwordRequired = false;

    if (targetCampaignId && isValidCampaignId(targetCampaignId)) {
      const authCheck = await isAuthorizedForCampaign(
        req,
        meta.id,
        targetCampaignId,
        sessionRecord
      );
      passwordRequired = authCheck.passwordRequired;
      if (!authCheck.authorized) {
        activeCampaignLocked = true;
      } else {
        activeCampaign = await loadCampaignFromRedis(meta.id, targetCampaignId);
      }
    }

    res.status(200).json({
      ok: true,
      authenticated: true,
      created,
      sessionToken: newToken,
      workspace: sanitizeWorkspaceMetaForClient(meta),
      campaigns,
      activeCampaignId: targetCampaignId,
      activeMapId: meta.activeMapId ?? null,
      activeCampaign,
      activeCampaignLocked,
      passwordRequired,
    });
    return;
  }

  if (req.method === 'PUT' || req.method === 'PATCH') {
    const resolved = await resolveWorkspaceSession(req);
    if (!resolved) {
      res.status(401).json({ error: 'Workspace session required' });
      return;
    }

    const body =
      parseRequestBody<{
        activeCampaignId?: string;
        activeMapId?: string;
        label?: string;
      }>(req) ?? {};
    const now = new Date().toISOString();
    const nextCampaignId =
      typeof body?.activeCampaignId === 'string' &&
      isValidCampaignId(body.activeCampaignId)
        ? body.activeCampaignId
        : resolved.meta.activeCampaignId;
    const nextMapId =
      typeof body?.activeMapId === 'string' && body.activeMapId.length <= 80
        ? body.activeMapId
        : resolved.meta.activeMapId;

    const updatedSession: SessionPayload = {
      ...resolved.session,
      activeCampaignId: nextCampaignId,
      activeMapId: nextMapId,
      lastSeenAt: now,
    };
    const updatedMeta: WorkspaceMetaRecord = {
      ...resolved.meta,
      label:
        typeof body?.label === 'string' && body.label.trim()
          ? body.label.trim().slice(0, 60)
          : resolved.meta.label,
      activeCampaignId: nextCampaignId,
      activeMapId: nextMapId,
      updatedAt: now,
    };

    await Promise.all([
      redisSetJsonEx(
        wsSessionKey(resolved.token),
        updatedSession,
        SESSION_TTL_SECONDS
      ),
      redisSetJson(wsMetaKey(resolved.meta.id), updatedMeta),
    ]);

    res.status(200).json({
      ok: true,
      workspace: sanitizeWorkspaceMetaForClient(updatedMeta),
    });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}

export async function handleCampaignIndex(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  if (!isUpstashConfigured()) {
    res.status(503).json({
      error: 'Upstash Redis not configured',
      upstashConfigured: false,
    });
    return;
  }

  const resolved = await resolveWorkspaceSession(req);
  if (!resolved) {
    res.status(401).json({ error: 'Workspace session required' });
    return;
  }

  if (req.method === 'GET') {
    const list =
      (await redisGetJson<CampaignIndexEntry[]>(
        wsIndexKey(resolved.meta.id)
      )) ?? [];
    res.status(200).json({ campaigns: list });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}

export async function handleCampaignDm(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  if (!isUpstashConfigured()) {
    res.status(503).json({
      error: 'Upstash Redis not configured',
      upstashConfigured: false,
    });
    return;
  }

  const resolved = await resolveWorkspaceSession(req);
  if (!resolved) {
    res.status(401).json({ error: 'Workspace session required' });
    return;
  }

  const campaignId = extractCampaignId(req);
  if (!campaignId) {
    res.status(400).json({ error: 'Invalid campaign ID' });
    return;
  }

  const wsId = resolved.meta.id;
  const authCheck = await isAuthorizedForCampaign(
    req,
    wsId,
    campaignId,
    resolved.session
  );

  if (req.method === 'GET') {
    if (!authCheck.authorized) {
      res.status(401).json({
        error: 'DM password required',
        passwordRequired: true,
      });
      return;
    }
    const campaign = await loadCampaignFromRedis(wsId, campaignId);
    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found' });
      return;
    }
    // Record active campaign on session in Upstash Redis
    const now = new Date().toISOString();
    await Promise.all([
      redisSetJsonEx(
        wsSessionKey(resolved.token),
        { ...resolved.session, activeCampaignId: campaignId, lastSeenAt: now },
        SESSION_TTL_SECONDS
      ),
      redisSetJson(wsMetaKey(wsId), {
        ...resolved.meta,
        activeCampaignId: campaignId,
        activeMapId:
          typeof campaign.activeMapId === 'string'
            ? campaign.activeMapId
            : resolved.meta.activeMapId,
        updatedAt: now,
      }),
    ]);

    res.status(200).json({
      campaign,
      passwordRequired: authCheck.passwordRequired,
    });
    return;
  }

  if (req.method === 'PUT') {
    if (!authCheck.authorized) {
      res.status(401).json({
        error: 'DM password required',
        passwordRequired: true,
      });
      return;
    }
    const body = parseRequestBody<{
      id?: string;
      name?: string;
      updatedAt?: string;
      activeMapId?: string;
      maps?: Array<Record<string, unknown>>;
      allMapIds?: string[];
      partialMaps?: boolean;
      partyRoster?: unknown[];
    }>(req);
    if (
      !body ||
      typeof body.name !== 'string' ||
      !Array.isArray(body.maps) ||
      (body.maps.length === 0 && !body.partialMaps)
    ) {
      res.status(400).json({ error: 'Invalid campaign payload' });
      return;
    }
    const now = new Date().toISOString();
    const saveResult = await saveCampaignToRedis(wsId, {
      id: campaignId,
      name: body.name,
      updatedAt: now,
      activeMapId:
        typeof body.activeMapId === 'string' ? body.activeMapId : '',
      maps: body.maps,
      allMapIds: body.allMapIds,
      partialMaps: Boolean(body.partialMaps),
      partyRoster: Array.isArray(body.partyRoster) ? body.partyRoster : undefined,
    });

    if (saveResult.needsFullSync) {
      res.status(409).json({
        error: 'Full campaign sync required to initialize Hash',
        needsFullSync: true,
      });
      return;
    }

    await Promise.all([
      upsertWorkspaceCampaignIndex(wsId, {
        id: campaignId,
        name: body.name.slice(0, 80),
        updatedAt: now,
        mapCount: saveResult.mapCount,
      }),
      redisSetJsonEx(
        wsSessionKey(resolved.token),
        {
          ...resolved.session,
          activeCampaignId: campaignId,
          activeMapId:
            typeof body.activeMapId === 'string'
              ? body.activeMapId
              : resolved.session.activeMapId,
          lastSeenAt: now,
        },
        SESSION_TTL_SECONDS
      ),
      redisSetJson(wsMetaKey(wsId), {
        ...resolved.meta,
        activeCampaignId: campaignId,
        activeMapId:
          typeof body.activeMapId === 'string'
            ? body.activeMapId
            : resolved.meta.activeMapId,
        updatedAt: now,
      }),
    ]);

    res.status(200).json({
      ok: true,
      updatedAt: now,
      storedBytes: saveResult.storedBytes,
    });
    return;
  }

  if (req.method === 'DELETE') {
    if (!authCheck.authorized) {
      res.status(401).json({
        error: 'DM password required',
        passwordRequired: true,
      });
      return;
    }
    await Promise.all([
      redisDel(
        wsCampaignHashKey(wsId, campaignId),
        wsDmCampaignKey(wsId, campaignId),
        wsPlayerSnapshotKey(wsId, campaignId),
        wsDmAuthKey(wsId, campaignId)
      ),
      removeFromWorkspaceCampaignIndex(wsId, campaignId),
    ]);
    res.status(200).json({ ok: true });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}

export async function handleCampaignPlayer(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  if (!isUpstashConfigured()) {
    res.status(503).json({
      error: 'Upstash Redis not configured',
      upstashConfigured: false,
    });
    return;
  }

  const campaignId = extractCampaignId(req);
  if (!campaignId) {
    res.status(400).json({ error: 'Invalid campaign ID' });
    return;
  }

  if (req.method === 'GET') {
    res.setHeader?.(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, max-age=0'
    );
    const rawW = extractQueryString(req, 'w');
    let wsId = rawW ? normalizeWorkspaceId(rawW) : null;
    if (wsId && !isValidWorkspaceId(wsId)) {
      res.status(400).json({ error: 'Invalid workspace ID' });
      return;
    }
    if (!wsId) {
      const resolved = await resolveWorkspaceSession(req);
      wsId = resolved?.meta.id ?? null;
    }
    if (!wsId) {
      res.status(400).json({ error: 'Workspace ID required for Player View' });
      return;
    }
    const hashKey = wsCampaignHashKey(wsId, campaignId);
    let rawSnapshot = await redisHGetJson<Record<string, unknown>>(
      hashKey,
      'player',
      { readOnly: true }
    );
    if (!rawSnapshot) {
      rawSnapshot = await redisGetJson<Record<string, unknown>>(
        wsPlayerSnapshotKey(wsId, campaignId),
        { readOnly: true }
      );
    }
    if (!rawSnapshot) {
      res.status(404).json({ error: 'Player map not published yet' });
      return;
    }
    const snapshot = unpackPlayerSnapshotRecord(rawSnapshot);
    res.status(200).json({ snapshot });
    return;
  }

  if (req.method === 'PUT') {
    const resolved = await resolveWorkspaceSession(req);
    if (!resolved) {
      res.status(401).json({ error: 'Workspace session required' });
      return;
    }
    const wsId = resolved.meta.id;
    const authCheck = await isAuthorizedForCampaign(
      req,
      wsId,
      campaignId,
      resolved.session
    );
    if (!authCheck.authorized) {
      res.status(401).json({ error: 'DM password required' });
      return;
    }
    const body = parseRequestBody<{
      campaignName?: string;
      map?: unknown;
      visibleSquares?: unknown[];
      revision?: number;
      updatedAt?: string;
    }>(req);
    if (!body || !body.map || !Array.isArray(body.visibleSquares)) {
      res.status(400).json({ error: 'Invalid player snapshot payload' });
      return;
    }

    const hashKey = wsCampaignHashKey(wsId, campaignId);
    const incomingRevision =
      typeof body.revision === 'number' && Number.isFinite(body.revision)
        ? body.revision
        : Date.now();

    const existing =
      (await redisHGetJson<{ revision?: number }>(hashKey, 'player', {
        readOnly: true,
      })) ??
      (await redisGetJson<{ revision?: number }>(
        wsPlayerSnapshotKey(wsId, campaignId),
        { readOnly: true }
      ));
    if (
      typeof existing?.revision === 'number' &&
      incomingRevision < existing.revision
    ) {
      res.status(200).json({
        ok: true,
        staleIgnored: true,
        revision: existing.revision,
      });
      return;
    }

    const updatedAt =
      typeof body.updatedAt === 'string' && body.updatedAt
        ? body.updatedAt
        : new Date().toISOString();
    const packedPayload = packPlayerSnapshotRecord({
      ...body,
      workspaceId: wsId,
      campaignId,
      revision: incomingRevision,
      updatedAt,
    });
    const [storedBytes] = await Promise.all([
      redisHSetJsonFields(hashKey, { player: packedPayload }),
      redisExpire(wsSessionKey(resolved.token), SESSION_TTL_SECONDS),
    ]);
    res.status(200).json({
      ok: true,
      updatedAt,
      revision: incomingRevision,
      storedBytes,
    });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}

export async function handleCampaignAuth(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  if (!isUpstashConfigured()) {
    res.status(503).json({
      error: 'Upstash Redis not configured',
      upstashConfigured: false,
    });
    return;
  }

  const resolved = await resolveWorkspaceSession(req);
  if (!resolved) {
    res.status(401).json({ error: 'Workspace session required' });
    return;
  }

  const campaignId = extractCampaignId(req);
  if (!campaignId) {
    res.status(400).json({ error: 'Invalid campaign ID' });
    return;
  }

  const wsId = resolved.meta.id;

  if (req.method === 'GET') {
    const storedAuth = await loadCampaignAuthHash(wsId, campaignId);
    res.status(200).json({ passwordSet: Boolean(storedAuth?.hash) });
    return;
  }

  if (req.method === 'POST') {
    const body =
      parseRequestBody<{
        action?: 'verify' | 'set' | 'remove';
        password?: string;
      }>(req) ?? {};
    const action = body?.action;
    const password = typeof body?.password === 'string' ? body.password : '';
    const storedAuth = await loadCampaignAuthHash(wsId, campaignId);

    const markCampaignUnlockedInSession = async () => {
      const unlocked = new Set(resolved.session.unlockedCampaigns ?? []);
      unlocked.add(campaignId);
      await redisSetJsonEx(
        wsSessionKey(resolved.token),
        {
          ...resolved.session,
          unlockedCampaigns: Array.from(unlocked),
          lastSeenAt: new Date().toISOString(),
        },
        SESSION_TTL_SECONDS
      );
    };

    if (action === 'verify') {
      if (!storedAuth?.hash) {
        await markCampaignUnlockedInSession();
        res.status(200).json({
          ok: true,
          token: signDmBearerToken(campaignId),
        });
        return;
      }
      const match = verifyPasscodeScrypt(password, storedAuth.hash);
      if (!match) {
        res.status(401).json({ ok: false, error: 'Incorrect DM password' });
        return;
      }
      await markCampaignUnlockedInSession();
      res.status(200).json({
        ok: true,
        token: signDmBearerToken(campaignId),
      });
      return;
    }

    if (action === 'set') {
      if (password.trim().length < 2) {
        res.status(400).json({ error: 'Password must be at least 2 characters' });
        return;
      }
      if (storedAuth?.hash) {
        const authCheck = await isAuthorizedForCampaign(
          req,
          wsId,
          campaignId,
          resolved.session
        );
        if (!authCheck.authorized) {
          res.status(401).json({ error: 'Current DM session required to change password' });
          return;
        }
      }
      const hash = hashPasscodeScrypt(password.trim());
      await Promise.all([
        redisHSetJsonFields(wsCampaignHashKey(wsId, campaignId), {
          auth: { hash },
        }),
        redisDel(wsDmAuthKey(wsId, campaignId)),
      ]);
      await markCampaignUnlockedInSession();
      res.status(200).json({
        ok: true,
        token: signDmBearerToken(campaignId),
      });
      return;
    }

    if (action === 'remove') {
      if (storedAuth?.hash) {
        const authCheck = await isAuthorizedForCampaign(
          req,
          wsId,
          campaignId,
          resolved.session
        );
        if (!authCheck.authorized) {
          res.status(401).json({ error: 'DM session required to remove password' });
          return;
        }
      }
      await Promise.all([
        redisHDelFields(wsCampaignHashKey(wsId, campaignId), ['auth']),
        redisDel(wsDmAuthKey(wsId, campaignId)),
      ]);
      res.status(200).json({ ok: true });
      return;
    }

    res.status(400).json({ error: 'Invalid auth action' });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
