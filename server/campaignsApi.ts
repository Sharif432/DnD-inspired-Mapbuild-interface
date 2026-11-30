import {
  CAMPAIGN_INDEX_KEY,
  CampaignIndexEntry,
  dmAuthKey,
  dmCampaignKey,
  hashPasscodeScrypt,
  isUpstashConfigured,
  isValidCampaignId,
  playerSnapshotKey,
  redisDel,
  redisGetJson,
  redisSetJson,
  signDmBearerToken,
  verifyDmBearerToken,
  verifyPasscodeScrypt,
} from './upstash';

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
}

function getHeader(
  req: ApiRequestLike,
  name: string
): string | undefined {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0];
  return val;
}

function extractCampaignId(req: ApiRequestLike): string | null {
  const raw = req.params?.id ?? req.query?.id;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (typeof id !== 'string' || !isValidCampaignId(id)) return null;
  return id;
}

async function isAuthorizedForCampaign(
  req: ApiRequestLike,
  campaignId: string
): Promise<{ authorized: boolean; passwordRequired: boolean }> {
  const storedAuth = await redisGetJson<{ hash: string }>(dmAuthKey(campaignId));
  if (!storedAuth?.hash) {
    return { authorized: true, passwordRequired: false };
  }
  const ok = verifyDmBearerToken(getHeader(req, 'authorization'), campaignId);
  return { authorized: ok, passwordRequired: true };
}

async function upsertCampaignIndex(entry: CampaignIndexEntry): Promise<void> {
  const current =
    (await redisGetJson<CampaignIndexEntry[]>(CAMPAIGN_INDEX_KEY)) ?? [];
  const next = [
    entry,
    ...current.filter((item) => item.id !== entry.id),
  ].slice(0, 100);
  await redisSetJson(CAMPAIGN_INDEX_KEY, next);
}

async function removeFromCampaignIndex(campaignId: string): Promise<void> {
  const current =
    (await redisGetJson<CampaignIndexEntry[]>(CAMPAIGN_INDEX_KEY)) ?? [];
  const next = current.filter((item) => item.id !== campaignId);
  await redisSetJson(CAMPAIGN_INDEX_KEY, next);
}

export async function handleHealth(
  _req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  res.status(200).json({
    ok: true,
    storage: isUpstashConfigured() ? 'upstash-redis' : 'local-only',
    upstashConfigured: isUpstashConfigured(),
  });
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

  if (req.method === 'GET') {
    const list =
      (await redisGetJson<CampaignIndexEntry[]>(CAMPAIGN_INDEX_KEY)) ?? [];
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

  const campaignId = extractCampaignId(req);
  if (!campaignId) {
    res.status(400).json({ error: 'Invalid campaign ID' });
    return;
  }

  const authCheck = await isAuthorizedForCampaign(req, campaignId);

  if (req.method === 'GET') {
    if (!authCheck.authorized) {
      res.status(401).json({
        error: 'DM password required',
        passwordRequired: true,
      });
      return;
    }
    const campaign = await redisGetJson<Record<string, unknown>>(
      dmCampaignKey(campaignId)
    );
    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found' });
      return;
    }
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
    const body = req.body as {
      id?: string;
      name?: string;
      updatedAt?: string;
      activeMapId?: string;
      maps?: unknown[];
    };
    if (
      !body ||
      typeof body.name !== 'string' ||
      !Array.isArray(body.maps) ||
      body.maps.length === 0
    ) {
      res.status(400).json({ error: 'Invalid campaign payload' });
      return;
    }
    const sanitizedRecord = {
      ...body,
      id: campaignId,
      updatedAt: new Date().toISOString(),
    };
    await redisSetJson(dmCampaignKey(campaignId), sanitizedRecord);
    await upsertCampaignIndex({
      id: campaignId,
      name: body.name.slice(0, 80),
      updatedAt: sanitizedRecord.updatedAt,
      mapCount: body.maps.length,
    });
    res.status(200).json({ ok: true, updatedAt: sanitizedRecord.updatedAt });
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
      redisDel(dmCampaignKey(campaignId)),
      redisDel(playerSnapshotKey(campaignId)),
      redisDel(dmAuthKey(campaignId)),
      removeFromCampaignIndex(campaignId),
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
    const snapshot = await redisGetJson<Record<string, unknown>>(
      playerSnapshotKey(campaignId)
    );
    if (!snapshot) {
      res.status(404).json({ error: 'Player map not published yet' });
      return;
    }
    res.status(200).json({ snapshot });
    return;
  }

  if (req.method === 'PUT') {
    const authCheck = await isAuthorizedForCampaign(req, campaignId);
    if (!authCheck.authorized) {
      res.status(401).json({ error: 'DM password required' });
      return;
    }
    const body = req.body as {
      campaignName?: string;
      map?: unknown;
      visibleSquares?: unknown[];
    };
    if (!body || !body.map || !Array.isArray(body.visibleSquares)) {
      res.status(400).json({ error: 'Invalid player snapshot payload' });
      return;
    }
    const payload = {
      ...body,
      campaignId,
      updatedAt: new Date().toISOString(),
    };
    await redisSetJson(playerSnapshotKey(campaignId), payload);
    res.status(200).json({ ok: true, updatedAt: payload.updatedAt });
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

  const campaignId = extractCampaignId(req);
  if (!campaignId) {
    res.status(400).json({ error: 'Invalid campaign ID' });
    return;
  }

  if (req.method === 'GET') {
    const storedAuth = await redisGetJson<{ hash: string }>(
      dmAuthKey(campaignId)
    );
    res.status(200).json({ passwordSet: Boolean(storedAuth?.hash) });
    return;
  }

  if (req.method === 'POST') {
    const body = req.body as {
      action?: 'verify' | 'set' | 'remove';
      password?: string;
    };
    const action = body?.action;
    const password = typeof body?.password === 'string' ? body.password : '';
    const storedAuth = await redisGetJson<{ hash: string }>(
      dmAuthKey(campaignId)
    );

    if (action === 'verify') {
      if (!storedAuth?.hash) {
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
        const hasValidSession = verifyDmBearerToken(
          getHeader(req, 'authorization'),
          campaignId
        );
        if (!hasValidSession) {
          res.status(401).json({ error: 'Current DM session required to change password' });
          return;
        }
      }
      const hash = hashPasscodeScrypt(password.trim());
      await redisSetJson(dmAuthKey(campaignId), { hash });
      res.status(200).json({
        ok: true,
        token: signDmBearerToken(campaignId),
      });
      return;
    }

    if (action === 'remove') {
      if (storedAuth?.hash) {
        const hasValidSession = verifyDmBearerToken(
          getHeader(req, 'authorization'),
          campaignId
        );
        if (!hasValidSession) {
          res.status(401).json({ error: 'DM session required to remove password' });
          return;
        }
      }
      await redisDel(dmAuthKey(campaignId));
      res.status(200).json({ ok: true });
      return;
    }

    res.status(400).json({ error: 'Invalid auth action' });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
