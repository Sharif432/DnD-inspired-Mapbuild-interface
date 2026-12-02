import {
  CampaignData,
  CampaignSummary,
  EncounterState,
  PlayerSnapshot,
  StorageBackendMode,
  WorkspaceInfo,
} from '../types/map';
import { computeVisibleSquares } from './fogOfWar';

export const LEGACY_DM_CAMPAIGN_STORAGE_KEY = 'bastion-grid-dm-campaign-v1';
export const LEGACY_PLAYER_SNAPSHOT_STORAGE_KEY = 'bastion-grid-player-snapshot-v1';

export const CAMPAIGN_INDEX_STORAGE_KEY = 'bastion-grid-campaigns-index-v1';
export const ACTIVE_CAMPAIGN_ID_STORAGE_KEY = 'bastion-grid-active-campaign-v1';

export function localDmCampaignKey(campaignId: string): string {
  return `bastion-grid-campaign:${campaignId}:dm`;
}

export function localPlayerSnapshotKey(campaignId: string): string {
  return `bastion-grid-campaign:${campaignId}:player`;
}

const SYNC_CHANNEL_NAME = 'bastion-grid-campaign-sync';

let persistentChannel: BroadcastChannel | null = null;
let dmLocalSaveTimer: ReturnType<typeof setTimeout> | null = null;
let playerLocalSaveTimer: ReturnType<typeof setTimeout> | null = null;
let dmRemoteSaveTimer: ReturnType<typeof setTimeout> | null = null;
let playerRemoteSaveTimer: ReturnType<typeof setTimeout> | null = null;

let pendingDmCampaign: CampaignData | null = null;
let pendingPlayerSnapshot: { campaignId: string; snapshot: PlayerSnapshot } | null = null;
let pendingRemoteDm: {
  campaign: CampaignData;
  dmToken?: string | null;
  wsToken?: string | null;
} | null = null;
let pendingRemotePlayer: {
  campaignId: string;
  snapshot: PlayerSnapshot;
  dmToken?: string | null;
  wsToken?: string | null;
} | null = null;
const lastSyncedMapRefsByCampaign = new Map<string, Map<string, EncounterState>>();

function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!persistentChannel) {
    try {
      persistentChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return persistentChannel;
}

export function sanitizeEncounterForPlayer(
  encounter: EncounterState,
  visibleSet: Set<string>
): EncounterState {
  return {
    ...encounter,
    objects: encounter.objects
      .filter((o) => !o.hiddenFromPlayers)
      .map((o) => ({
        ...o,
        dc: '',
        details: o.state === 'looted' ? 'Looted' : '',
      })),
    combatants: encounter.combatants.map((c) => {
      if (c.faction === 'ally') return c;
      return {
        ...c,
        hp: '',
        ac: '',
        roleNote: '',
        auraFt: 0,
      };
    }),
    exploredSquares: encounter.fog.rememberExplored
      ? encounter.exploredSquares
      : Object.fromEntries(Array.from(visibleSet).map((k) => [k, true])),
  };
}

let lastSnapshotRevision = 0;

function nextSnapshotRevision(): number {
  const next = Math.max(Date.now(), lastSnapshotRevision + 1);
  lastSnapshotRevision = next;
  return next;
}

export function selectNewerPlayerSnapshot(
  current: PlayerSnapshot | null,
  incoming: PlayerSnapshot | null
): PlayerSnapshot | null {
  if (!incoming) return current;
  if (!current) {
    if (typeof incoming.revision === 'number') {
      lastSnapshotRevision = Math.max(lastSnapshotRevision, incoming.revision);
    }
    return incoming;
  }
  if (
    incoming.campaignId &&
    current.campaignId &&
    incoming.campaignId !== current.campaignId
  ) {
    if (typeof incoming.revision === 'number') {
      lastSnapshotRevision = Math.max(lastSnapshotRevision, incoming.revision);
    }
    return incoming;
  }

  if (
    typeof incoming.revision === 'number' &&
    typeof current.revision === 'number'
  ) {
    if (incoming.revision > current.revision) {
      lastSnapshotRevision = Math.max(lastSnapshotRevision, incoming.revision);
      return incoming;
    }
    return current;
  }

  // Fallback when comparing legacy snapshots without revision
  if (typeof incoming.revision === 'number') {
    lastSnapshotRevision = Math.max(lastSnapshotRevision, incoming.revision);
    return incoming;
  }
  const incTime = Date.parse(incoming.updatedAt);
  const curTime = Date.parse(current.updatedAt);
  if (Number.isFinite(incTime) && Number.isFinite(curTime)) {
    return incTime > curTime ? incoming : current;
  }
  return incoming.updatedAt === current.updatedAt ? current : incoming;
}

export function buildPlayerSnapshot(
  campaignId: string,
  campaignName: string,
  encounter: EncounterState,
  precomputedVisible?: Set<string>,
  workspaceId?: string
): PlayerSnapshot {
  const visibleSet = precomputedVisible ?? computeVisibleSquares(encounter);
  const sanitizedMap = sanitizeEncounterForPlayer(encounter, visibleSet);
  const revision = nextSnapshotRevision();
  return {
    workspaceId,
    campaignId,
    campaignName,
    updatedAt: new Date().toISOString(),
    revision,
    map: sanitizedMap,
    visibleSquares: Array.from(visibleSet),
  };
}

export function toCampaignSummary(campaign: CampaignData): CampaignSummary {
  return {
    id: campaign.id,
    name: campaign.name,
    updatedAt: campaign.updatedAt,
    mapCount: campaign.maps.length,
  };
}

function readLocalCampaignIndex(): CampaignSummary[] {
  try {
    const raw = localStorage.getItem(CAMPAIGN_INDEX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CampaignSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCampaignIndex(list: CampaignSummary[]): void {
  try {
    localStorage.setItem(CAMPAIGN_INDEX_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

function upsertLocalCampaignIndex(summary: CampaignSummary): CampaignSummary[] {
  const current = readLocalCampaignIndex();
  const next = [summary, ...current.filter((item) => item.id !== summary.id)].slice(
    0,
    100
  );
  writeLocalCampaignIndex(next);
  return next;
}

export function getActiveCampaignIdLocal(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CAMPAIGN_ID_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setActiveCampaignIdLocal(campaignId: string): void {
  try {
    localStorage.setItem(ACTIVE_CAMPAIGN_ID_STORAGE_KEY, campaignId);
  } catch {
    // Ignore
  }
}

export function loadLocalCampaignIndex(): CampaignSummary[] {
  const list = readLocalCampaignIndex();
  if (list.length > 0) return list;

  try {
    const legacyRaw = localStorage.getItem(LEGACY_DM_CAMPAIGN_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as CampaignData;
      if (legacy?.id && Array.isArray(legacy.maps) && legacy.maps.length > 0) {
        localStorage.setItem(localDmCampaignKey(legacy.id), JSON.stringify(legacy));
        const summary = toCampaignSummary(legacy);
        writeLocalCampaignIndex([summary]);
        setActiveCampaignIdLocal(legacy.id);
        return [summary];
      }
    }
  } catch {
    // Ignore migration errors
  }
  return [];
}

export function loadAllLocalDmCampaigns(): CampaignData[] {
  const index = loadLocalCampaignIndex();
  const out: CampaignData[] = [];
  for (const item of index) {
    const camp = loadDmCampaign(item.id);
    if (camp) out.push(camp);
  }
  return out;
}

function writeDmLocalNow(campaign: CampaignData): void {
  try {
    localStorage.setItem(localDmCampaignKey(campaign.id), JSON.stringify(campaign));
    upsertLocalCampaignIndex(toCampaignSummary(campaign));
    setActiveCampaignIdLocal(campaign.id);
  } catch {
    // Ignore quota failures
  }
}

export function saveDmCampaign(campaign: CampaignData, immediate = false): void {
  pendingDmCampaign = campaign;
  if (dmLocalSaveTimer) {
    clearTimeout(dmLocalSaveTimer);
    dmLocalSaveTimer = null;
  }

  if (immediate) {
    writeDmLocalNow(campaign);
    pendingDmCampaign = null;
  } else {
    dmLocalSaveTimer = setTimeout(() => {
      if (!pendingDmCampaign) return;
      writeDmLocalNow(pendingDmCampaign);
      pendingDmCampaign = null;
    }, 120);
  }
}

export function loadDmCampaign(campaignId?: string): CampaignData | null {
  try {
    const targetId =
      campaignId ?? getActiveCampaignIdLocal() ?? loadLocalCampaignIndex()[0]?.id;
    if (targetId) {
      const raw = localStorage.getItem(localDmCampaignKey(targetId));
      if (raw) {
        const parsed = JSON.parse(raw) as CampaignData;
        if (
          parsed &&
          Array.isArray(parsed.maps) &&
          parsed.maps.length > 0 &&
          typeof parsed.activeMapId === 'string'
        ) {
          return parsed;
        }
      }
    }

    const legacyRaw = localStorage.getItem(LEGACY_DM_CAMPAIGN_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as CampaignData;
      if (
        parsed &&
        Array.isArray(parsed.maps) &&
        parsed.maps.length > 0 &&
        typeof parsed.activeMapId === 'string' &&
        (!campaignId || parsed.id === campaignId)
      ) {
        writeDmLocalNow(parsed);
        return parsed;
      }
    }
  } catch {
    // Fallback cleanly
  }
  return null;
}

export function deleteLocalCampaign(campaignId: string): CampaignSummary[] {
  try {
    localStorage.removeItem(localDmCampaignKey(campaignId));
    localStorage.removeItem(localPlayerSnapshotKey(campaignId));
  } catch {
    // Ignore
  }
  const next = readLocalCampaignIndex().filter((item) => item.id !== campaignId);
  writeLocalCampaignIndex(next);
  return next;
}

export function publishPlayerSnapshot(
  campaignId: string,
  snapshot: PlayerSnapshot,
  immediatePersist = false
): void {
  const scopedSnapshot: PlayerSnapshot = {
    ...snapshot,
    campaignId,
  };

  try {
    const ch = getSyncChannel();
    ch?.postMessage({
      type: 'PLAYER_SNAPSHOT',
      campaignId,
      payload: scopedSnapshot,
    });
  } catch {
    // Ignore BroadcastChannel errors
  }

  pendingPlayerSnapshot = { campaignId, snapshot: scopedSnapshot };
  if (playerLocalSaveTimer) {
    clearTimeout(playerLocalSaveTimer);
    playerLocalSaveTimer = null;
  }

  const persistNow = () => {
    if (!pendingPlayerSnapshot) return;
    try {
      localStorage.setItem(
        localPlayerSnapshotKey(pendingPlayerSnapshot.campaignId),
        JSON.stringify(pendingPlayerSnapshot.snapshot)
      );
      pendingPlayerSnapshot = null;
    } catch {
      // Ignore quota failures
    }
  };

  if (immediatePersist) {
    persistNow();
  } else {
    playerLocalSaveTimer = setTimeout(persistNow, 120);
  }
}

export function loadPlayerSnapshot(campaignId?: string): PlayerSnapshot | null {
  try {
    const targetId =
      campaignId ?? getActiveCampaignIdLocal() ?? loadLocalCampaignIndex()[0]?.id;
    if (targetId) {
      const raw = localStorage.getItem(localPlayerSnapshotKey(targetId));
      if (raw) {
        const parsed = JSON.parse(raw) as PlayerSnapshot;
        if (parsed && parsed.map && Array.isArray(parsed.visibleSquares)) {
          return parsed;
        }
      }
    }
    const legacyRaw = localStorage.getItem(LEGACY_PLAYER_SNAPSHOT_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as PlayerSnapshot;
      if (parsed && parsed.map && Array.isArray(parsed.visibleSquares)) {
        return parsed;
      }
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

export function subscribePlayerSync(
  campaignId: string,
  onSnapshot: (snapshot: PlayerSnapshot) => void
): () => void {
  const targetKey = localPlayerSnapshotKey(campaignId);
  const ch = getSyncChannel();
  const handleMessage = (event: MessageEvent) => {
    if (
      event.data?.type === 'PLAYER_SNAPSHOT' &&
      event.data?.campaignId === campaignId &&
      event.data.payload
    ) {
      onSnapshot(event.data.payload as PlayerSnapshot);
    }
  };
  ch?.addEventListener('message', handleMessage);

  const onStorage = (e: StorageEvent) => {
    if (e.key === targetKey && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue) as PlayerSnapshot;
        if (parsed?.map) onSnapshot(parsed);
      } catch {
        // Ignore
      }
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    ch?.removeEventListener('message', handleMessage);
    window.removeEventListener('storage', onStorage);
  };
}

// --- Upstash Redis REST API + Workspace Session Client ---

function buildApiHeaders(
  dmToken?: string | null,
  wsToken?: string | null
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (dmToken) {
    headers.Authorization = `Bearer ${dmToken}`;
  }
  if (wsToken) {
    headers['X-Workspace-Session'] = wsToken;
  }
  return headers;
}

export interface StorageHealthCheckResult {
  upstashConfigured: boolean;
  storage: StorageBackendMode;
  storageName: string;
  pingOk: boolean;
  pingError?: string;
  missingVars?: string[];
  errorDetail?: string;
}

export async function checkStorageBackend(): Promise<StorageHealthCheckResult> {
  try {
    const res = await fetch('/api/health', {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (!res.ok) {
      return {
        upstashConfigured: false,
        storage: 'local-storage',
        storageName: 'dnd-storage_upstash',
        pingOk: false,
        errorDetail: `/api/health returned HTTP ${res.status}`,
      };
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return {
        upstashConfigured: false,
        storage: 'local-storage',
        storageName: 'dnd-storage_upstash',
        pingOk: false,
        errorDetail: '/api/health did not return JSON',
      };
    }
    const data = (await res.json()) as {
      upstashConfigured?: boolean;
      storageName?: string;
      pingOk?: boolean;
      pingError?: string;
      missingVars?: string[];
    };
    const upstashConfigured = Boolean(data.upstashConfigured);
    const storageName =
      typeof data.storageName === 'string' && data.storageName.trim()
        ? data.storageName.trim()
        : 'dnd-storage_upstash';
    return {
      upstashConfigured,
      storage: upstashConfigured ? 'upstash-redis' : 'local-storage',
      storageName,
      pingOk: Boolean(data.pingOk),
      pingError: data.pingError,
      missingVars: Array.isArray(data.missingVars) ? data.missingVars : [],
    };
  } catch (err) {
    return {
      upstashConfigured: false,
      storage: 'local-storage',
      storageName: 'dnd-storage_upstash',
      pingOk: false,
      errorDetail:
        err instanceof Error ? err.message : 'Unable to reach /api/health',
    };
  }
}

export interface WorkspaceSessionResponse {
  authenticated: boolean;
  upstashConfigured: boolean;
  created?: boolean;
  sessionToken?: string;
  workspace?: WorkspaceInfo;
  campaigns?: CampaignSummary[];
  activeCampaignId?: string | null;
  activeMapId?: string | null;
  activeCampaign?: CampaignData | null;
  activeCampaignLocked?: boolean;
  passwordRequired?: boolean;
  passcodeRequired?: boolean;
  error?: string;
}

export async function fetchWorkspaceSession(
  wsToken?: string | null
): Promise<WorkspaceSessionResponse> {
  try {
    const res = await fetch('/api/workspace/session', {
      headers: buildApiHeaders(null, wsToken),
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { authenticated: false, upstashConfigured: false };
    }
    return (await res.json()) as WorkspaceSessionResponse;
  } catch {
    return { authenticated: false, upstashConfigured: false };
  }
}

export async function loginWorkspaceSession(params: {
  workspaceId: string;
  passcode?: string;
  label?: string;
}): Promise<WorkspaceSessionResponse> {
  try {
    const res = await fetch('/api/workspace/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        action: 'login',
        workspaceId: params.workspaceId,
        passcode: params.passcode ?? '',
        label: params.label,
      }),
    });
    const data = (await res.json()) as WorkspaceSessionResponse;
    return {
      ...data,
      authenticated: res.ok && Boolean(data.authenticated),
      upstashConfigured: true,
    };
  } catch {
    return {
      authenticated: false,
      upstashConfigured: true,
      error: 'Network error connecting to Upstash workspace.',
    };
  }
}

export async function logoutWorkspaceSession(
  wsToken?: string | null
): Promise<void> {
  try {
    await fetch('/api/workspace/session', {
      method: 'POST',
      headers: buildApiHeaders(null, wsToken),
      credentials: 'same-origin',
      body: JSON.stringify({ action: 'logout' }),
    });
  } catch {
    // Ignore logout failures
  }
}

export async function updateWorkspacePasscode(
  passcode: string,
  wsToken?: string | null
): Promise<{ ok: boolean; workspace?: WorkspaceInfo; error?: string }> {
  try {
    const res = await fetch('/api/workspace/session', {
      method: 'POST',
      headers: buildApiHeaders(null, wsToken),
      credentials: 'same-origin',
      body: JSON.stringify({ action: 'set_passcode', passcode }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      workspace?: WorkspaceInfo;
      error?: string;
    };
    return { ok: res.ok && Boolean(data.ok), workspace: data.workspace, error: data.error };
  } catch {
    return { ok: false, error: 'Network error' };
  }
}

export async function updateWorkspaceSessionPosition(
  patch: { activeCampaignId?: string; activeMapId?: string; label?: string },
  wsToken?: string | null
): Promise<void> {
  try {
    await fetch('/api/workspace/session', {
      method: 'PUT',
      headers: buildApiHeaders(null, wsToken),
      credentials: 'same-origin',
      body: JSON.stringify(patch),
    });
  } catch {
    // Ignore background position sync error
  }
}

export async function fetchRemoteCampaignIndex(
  wsToken?: string | null
): Promise<CampaignSummary[] | null> {
  try {
    const res = await fetch('/api/campaigns', {
      headers: buildApiHeaders(null, wsToken),
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { campaigns?: CampaignSummary[] };
    return Array.isArray(data.campaigns) ? data.campaigns : [];
  } catch {
    return null;
  }
}

export type RemoteDmFetchResult =
  | { status: 'ok'; campaign: CampaignData; passwordRequired: boolean }
  | { status: 'locked' }
  | { status: 'not_found' }
  | { status: 'unavailable' };

export async function fetchRemoteDmCampaign(
  campaignId: string,
  dmToken?: string | null,
  wsToken?: string | null
): Promise<RemoteDmFetchResult> {
  try {
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/dm`,
      {
        headers: buildApiHeaders(dmToken, wsToken),
        credentials: 'same-origin',
        cache: 'no-store',
      }
    );
    if (res.status === 401) return { status: 'locked' };
    if (res.status === 404) return { status: 'not_found' };
    if (!res.ok) return { status: 'unavailable' };
    const data = (await res.json()) as {
      campaign?: CampaignData;
      passwordRequired?: boolean;
    };
    if (!data.campaign) return { status: 'not_found' };
    return {
      status: 'ok',
      campaign: data.campaign,
      passwordRequired: Boolean(data.passwordRequired),
    };
  } catch {
    return { status: 'unavailable' };
  }
}

function recordSyncedMapRefs(campaign: CampaignData): void {
  lastSyncedMapRefsByCampaign.set(
    campaign.id,
    new Map(campaign.maps.map((m) => [m.id, m]))
  );
}

function buildIncrementalCampaignBody(campaign: CampaignData): {
  body: Record<string, unknown>;
  isPartial: boolean;
} {
  const prevRefs = lastSyncedMapRefsByCampaign.get(campaign.id);
  if (!prevRefs || prevRefs.size === 0 || campaign.maps.length <= 1) {
    return { body: campaign as unknown as Record<string, unknown>, isPartial: false };
  }
  const dirtyMaps = campaign.maps.filter((m) => prevRefs.get(m.id) !== m);
  if (dirtyMaps.length === campaign.maps.length) {
    return { body: campaign as unknown as Record<string, unknown>, isPartial: false };
  }
  return {
    isPartial: true,
    body: {
      id: campaign.id,
      name: campaign.name,
      updatedAt: campaign.updatedAt,
      activeMapId: campaign.activeMapId,
      allMapIds: campaign.maps.map((m) => m.id),
      maps: dirtyMaps,
      partialMaps: true,
      partyRoster: campaign.partyRoster,
    },
  };
}

export async function saveRemoteDmCampaignNow(
  campaign: CampaignData,
  dmToken?: string | null,
  wsToken?: string | null,
  keepalive = false,
  incremental = false
): Promise<{ ok: boolean; locked?: boolean; storedBytes?: number }> {
  try {
    const prepared = incremental
      ? buildIncrementalCampaignBody(campaign)
      : { body: campaign as unknown as Record<string, unknown>, isPartial: false };

    let res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaign.id)}/dm`,
      {
        method: 'PUT',
        headers: buildApiHeaders(dmToken, wsToken),
        credentials: 'same-origin',
        keepalive,
        body: JSON.stringify(prepared.body),
      }
    );

    if (res.status === 409 && prepared.isPartial) {
      res = await fetch(
        `/api/campaigns/${encodeURIComponent(campaign.id)}/dm`,
        {
          method: 'PUT',
          headers: buildApiHeaders(dmToken, wsToken),
          credentials: 'same-origin',
          keepalive,
          body: JSON.stringify(campaign),
        }
      );
    }

    if (res.status === 401) return { ok: false, locked: true };
    if (!res.ok) return { ok: false };
    recordSyncedMapRefs(campaign);
    const data = (await res.json().catch(() => ({}))) as {
      storedBytes?: number;
    };
    return { ok: true, storedBytes: data.storedBytes };
  } catch {
    return { ok: false };
  }
}

export function scheduleRemoteDmSave(
  campaign: CampaignData,
  dmToken?: string | null,
  wsToken?: string | null,
  onLocked?: () => void
): void {
  pendingRemoteDm = { campaign, dmToken, wsToken };
  if (dmRemoteSaveTimer) {
    clearTimeout(dmRemoteSaveTimer);
    dmRemoteSaveTimer = null;
  }
  dmRemoteSaveTimer = setTimeout(async () => {
    const target = pendingRemoteDm;
    pendingRemoteDm = null;
    if (!target) return;
    const res = await saveRemoteDmCampaignNow(
      target.campaign,
      target.dmToken,
      target.wsToken,
      false,
      true
    );
    if (res.locked && onLocked) onLocked();
  }, 240);
}

export async function deleteRemoteCampaign(
  campaignId: string,
  dmToken?: string | null,
  wsToken?: string | null
): Promise<{ ok: boolean; locked?: boolean }> {
  try {
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/dm`,
      {
        method: 'DELETE',
        headers: buildApiHeaders(dmToken, wsToken),
        credentials: 'same-origin',
      }
    );
    if (res.status === 401) return { ok: false, locked: true };
    if (res.ok) {
      lastSyncedMapRefsByCampaign.delete(campaignId);
    }
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

async function publishRemotePlayerSnapshotDetailed(
  campaignId: string,
  snapshot: PlayerSnapshot,
  dmToken?: string | null,
  wsToken?: string | null,
  keepalive = false
): Promise<{ ok: boolean; storedBytes?: number }> {
  try {
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/player`,
      {
        method: 'PUT',
        headers: buildApiHeaders(dmToken, wsToken),
        credentials: 'same-origin',
        keepalive,
        body: JSON.stringify(snapshot),
      }
    );
    if (!res.ok) return { ok: false };
    const data = (await res.json().catch(() => ({}))) as {
      storedBytes?: number;
    };
    return { ok: true, storedBytes: data.storedBytes };
  } catch {
    return { ok: false };
  }
}

export async function publishRemotePlayerSnapshotNow(
  campaignId: string,
  snapshot: PlayerSnapshot,
  dmToken?: string | null,
  wsToken?: string | null,
  keepalive = false
): Promise<boolean> {
  const res = await publishRemotePlayerSnapshotDetailed(
    campaignId,
    snapshot,
    dmToken,
    wsToken,
    keepalive
  );
  return res.ok;
}

export function scheduleRemotePlayerPublish(
  campaignId: string,
  snapshot: PlayerSnapshot,
  dmToken?: string | null,
  wsToken?: string | null
): void {
  pendingRemotePlayer = { campaignId, snapshot, dmToken, wsToken };
  if (playerRemoteSaveTimer) {
    clearTimeout(playerRemoteSaveTimer);
    playerRemoteSaveTimer = null;
  }
  playerRemoteSaveTimer = setTimeout(() => {
    const target = pendingRemotePlayer;
    pendingRemotePlayer = null;
    if (!target) return;
    void publishRemotePlayerSnapshotNow(
      target.campaignId,
      target.snapshot,
      target.dmToken,
      target.wsToken
    );
  }, 40);
}

export async function fetchRemotePlayerSnapshot(
  campaignId: string,
  workspaceId?: string | null
): Promise<PlayerSnapshot | null> {
  try {
    const params = new URLSearchParams();
    if (workspaceId) params.set('w', workspaceId);
    params.set('_ts', String(Date.now()));
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/player?${params.toString()}`,
      { cache: 'no-store', credentials: 'same-origin' }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { snapshot?: PlayerSnapshot };
    if (data.snapshot && data.snapshot.map && Array.isArray(data.snapshot.visibleSquares)) {
      return data.snapshot;
    }
    return null;
  } catch {
    return null;
  }
}

export async function getRemoteCampaignAuthStatus(
  campaignId: string,
  wsToken?: string | null
): Promise<{ passwordSet: boolean } | null> {
  try {
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/auth`,
      {
        headers: buildApiHeaders(null, wsToken),
        credentials: 'same-origin',
        cache: 'no-store',
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as { passwordSet: boolean };
  } catch {
    return null;
  }
}

export async function verifyRemoteCampaignAuth(
  campaignId: string,
  password: string,
  wsToken?: string | null
): Promise<{ ok: boolean; token?: string }> {
  try {
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/auth`,
      {
        method: 'POST',
        headers: buildApiHeaders(null, wsToken),
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'verify', password }),
      }
    );
    if (!res.ok) return { ok: false };
    return (await res.json()) as { ok: boolean; token?: string };
  } catch {
    return { ok: false };
  }
}

export async function setRemoteCampaignAuth(
  campaignId: string,
  password: string,
  currentDmBearer?: string | null,
  wsToken?: string | null
): Promise<{ ok: boolean; token?: string; error?: string }> {
  try {
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/auth`,
      {
        method: 'POST',
        headers: buildApiHeaders(currentDmBearer, wsToken),
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'set', password }),
      }
    );
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      error?: string;
    };
    return { ok: res.ok && Boolean(data.ok), token: data.token, error: data.error };
  } catch {
    return { ok: false, error: 'Network error' };
  }
}

export async function removeRemoteCampaignAuth(
  campaignId: string,
  currentDmBearer?: string | null,
  wsToken?: string | null
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/auth`,
      {
        method: 'POST',
        headers: buildApiHeaders(currentDmBearer, wsToken),
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'remove' }),
      }
    );
    const data = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: res.ok && Boolean(data.ok), error: data.error };
  } catch {
    return { ok: false, error: 'Network error' };
  }
}

export function flushPendingStorage(): void {
  if (dmLocalSaveTimer) {
    clearTimeout(dmLocalSaveTimer);
    dmLocalSaveTimer = null;
  }
  if (pendingDmCampaign) {
    writeDmLocalNow(pendingDmCampaign);
    pendingDmCampaign = null;
  }

  if (playerLocalSaveTimer) {
    clearTimeout(playerLocalSaveTimer);
    playerLocalSaveTimer = null;
  }
  if (pendingPlayerSnapshot) {
    try {
      localStorage.setItem(
        localPlayerSnapshotKey(pendingPlayerSnapshot.campaignId),
        JSON.stringify(pendingPlayerSnapshot.snapshot)
      );
      pendingPlayerSnapshot = null;
    } catch {
      // Ignore
    }
  }

  if (dmRemoteSaveTimer) {
    clearTimeout(dmRemoteSaveTimer);
    dmRemoteSaveTimer = null;
  }
  if (pendingRemoteDm) {
    const target = pendingRemoteDm;
    pendingRemoteDm = null;
    void saveRemoteDmCampaignNow(
      target.campaign,
      target.dmToken,
      target.wsToken,
      true
    );
  }

  if (playerRemoteSaveTimer) {
    clearTimeout(playerRemoteSaveTimer);
    playerRemoteSaveTimer = null;
  }
  if (pendingRemotePlayer) {
    const target = pendingRemotePlayer;
    pendingRemotePlayer = null;
    void publishRemotePlayerSnapshotNow(
      target.campaignId,
      target.snapshot,
      target.dmToken,
      target.wsToken,
      true
    );
  }
}

export interface StorageVerificationResult {
  dmVerified: boolean;
  playerVerified: boolean;
  dmBytes: number;
  playerBytes: number;
  remoteDmBytes?: number;
  remotePlayerBytes?: number;
  roundTripMs: number;
  backend: StorageBackendMode;
}

export async function verifyStorageIntegrity(
  campaign: CampaignData,
  snapshot: PlayerSnapshot,
  options?: {
    upstashConfigured?: boolean;
    workspaceId?: string | null;
    dmToken?: string | null;
    wsToken?: string | null;
  }
): Promise<StorageVerificationResult> {
  const t0 = performance.now();
  saveDmCampaign(campaign, true);
  publishPlayerSnapshot(campaign.id, snapshot, true);

  const dmRaw = localStorage.getItem(localDmCampaignKey(campaign.id)) ?? '';
  const playerRaw =
    localStorage.getItem(localPlayerSnapshotKey(campaign.id)) ?? '';
  const dmParsed = loadDmCampaign(campaign.id);
  const playerParsed = loadPlayerSnapshot(campaign.id);

  let backend: StorageBackendMode = 'local-storage';
  let dmOk = Boolean(
    dmParsed &&
      dmParsed.id === campaign.id &&
      dmParsed.maps.length === campaign.maps.length
  );
  let playerOk = Boolean(
    playerParsed && playerParsed.map.id === snapshot.map.id
  );
  let remoteDmBytes: number | undefined;
  let remotePlayerBytes: number | undefined;

  if (options?.upstashConfigured && options?.workspaceId) {
    const dmSaved = await saveRemoteDmCampaignNow(
      campaign,
      options.dmToken,
      options.wsToken
    );
    const playerSaved = await publishRemotePlayerSnapshotDetailed(
      campaign.id,
      snapshot,
      options.dmToken,
      options.wsToken
    );
    remoteDmBytes = dmSaved.storedBytes;
    remotePlayerBytes = playerSaved.storedBytes;
    const [dmLoaded, playerLoaded] = await Promise.all([
      fetchRemoteDmCampaign(campaign.id, options.dmToken, options.wsToken),
      fetchRemotePlayerSnapshot(campaign.id, options.workspaceId),
    ]);
    backend = 'upstash-redis';
    dmOk =
      dmOk &&
      dmSaved.ok &&
      dmLoaded.status === 'ok' &&
      dmLoaded.campaign.id === campaign.id;
    playerOk =
      playerOk &&
      playerSaved.ok &&
      Boolean(playerLoaded && playerLoaded.map.id === snapshot.map.id);
  }

  const t1 = performance.now();
  return {
    dmVerified: dmOk,
    playerVerified: playerOk,
    dmBytes: new Blob([dmRaw]).size,
    playerBytes: new Blob([playerRaw]).size,
    remoteDmBytes,
    remotePlayerBytes,
    roundTripMs: Number((t1 - t0).toFixed(2)),
    backend,
  };
}

export function encodePlayerShareUrl(
  snapshot: PlayerSnapshot,
  campaignId: string,
  workspaceId?: string | null
): string {
  const json = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const base = `${window.location.origin}${window.location.pathname}`;
  const wsParam = workspaceId ? `&w=${encodeURIComponent(workspaceId)}` : '';
  return `${base}?mode=player${wsParam}&c=${encodeURIComponent(campaignId)}#player=${b64}`;
}

export function decodePlayerShareHash(): PlayerSnapshot | null {
  try {
    const hash = window.location.hash;
    if (!hash.startsWith('#player=')) return null;
    const b64 = hash
      .slice('#player='.length)
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as PlayerSnapshot;
    if (parsed?.map && Array.isArray(parsed.visibleSquares)) {
      return parsed;
    }
  } catch {
    // Invalid hash ignored
  }
  return null;
}

export function exportCampaignJson(campaign: CampaignData): void {
  const json = JSON.stringify(campaign, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const slug =
    campaign.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'campaign';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}-campaign.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
