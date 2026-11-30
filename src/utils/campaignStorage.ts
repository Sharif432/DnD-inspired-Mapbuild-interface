import {
  CampaignData,
  EncounterState,
  PlayerSnapshot,
} from '../types/map';
import { computeVisibleSquares } from './fogOfWar';

export const DM_CAMPAIGN_STORAGE_KEY = 'bastion-grid-dm-campaign-v1';
export const PLAYER_SNAPSHOT_STORAGE_KEY = 'bastion-grid-player-snapshot-v1';
const SYNC_CHANNEL_NAME = 'bastion-grid-campaign-sync';

let persistentChannel: BroadcastChannel | null = null;
let dmSaveTimer: ReturnType<typeof setTimeout> | null = null;
let playerSaveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingDmCampaign: CampaignData | null = null;
let pendingPlayerSnapshot: PlayerSnapshot | null = null;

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
    // Strip hidden traps/objects and sanitize combatant secrets (HP/AC/notes on enemies)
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
    // Only preserve explored squares that are visible or remembered
    exploredSquares: encounter.fog.rememberExplored
      ? encounter.exploredSquares
      : Object.fromEntries(Array.from(visibleSet).map((k) => [k, true])),
  };
}

export function buildPlayerSnapshot(
  campaignName: string,
  encounter: EncounterState,
  precomputedVisible?: Set<string>
): PlayerSnapshot {
  const visibleSet = precomputedVisible ?? computeVisibleSquares(encounter);
  const sanitizedMap = sanitizeEncounterForPlayer(encounter, visibleSet);
  return {
    campaignName,
    updatedAt: new Date().toISOString(),
    map: sanitizedMap,
    visibleSquares: Array.from(visibleSet),
  };
}

export function saveDmCampaign(campaign: CampaignData, immediate = false): void {
  pendingDmCampaign = campaign;
  if (dmSaveTimer) {
    clearTimeout(dmSaveTimer);
    dmSaveTimer = null;
  }

  const writeNow = () => {
    if (!pendingDmCampaign) return;
    try {
      localStorage.setItem(
        DM_CAMPAIGN_STORAGE_KEY,
        JSON.stringify(pendingDmCampaign)
      );
      pendingDmCampaign = null;
    } catch {
      // Ignore quota failures
    }
  };

  if (immediate) {
    writeNow();
  } else {
    dmSaveTimer = setTimeout(writeNow, 120);
  }
}

export function loadDmCampaign(): CampaignData | null {
  try {
    const raw = localStorage.getItem(DM_CAMPAIGN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignData;
    if (
      parsed &&
      Array.isArray(parsed.maps) &&
      parsed.maps.length > 0 &&
      typeof parsed.activeMapId === 'string'
    ) {
      return parsed;
    }
  } catch {
    // Fallback cleanly
  }
  return null;
}

export function publishPlayerSnapshot(
  snapshot: PlayerSnapshot,
  immediatePersist = false
): void {
  // 1. Sub-millisecond cross-tab sync via persistent BroadcastChannel (structured clone)
  try {
    const ch = getSyncChannel();
    ch?.postMessage({ type: 'PLAYER_SNAPSHOT', payload: snapshot });
  } catch {
    // Ignore BroadcastChannel errors
  }

  // 2. Debounced localStorage write so rapid drags/paints never block UI thread
  pendingPlayerSnapshot = snapshot;
  if (playerSaveTimer) {
    clearTimeout(playerSaveTimer);
    playerSaveTimer = null;
  }

  const persistNow = () => {
    if (!pendingPlayerSnapshot) return;
    try {
      localStorage.setItem(
        PLAYER_SNAPSHOT_STORAGE_KEY,
        JSON.stringify(pendingPlayerSnapshot)
      );
      pendingPlayerSnapshot = null;
    } catch {
      // Ignore quota failures
    }
  };

  if (immediatePersist) {
    persistNow();
  } else {
    playerSaveTimer = setTimeout(persistNow, 120);
  }
}

export function flushPendingStorage(): void {
  if (dmSaveTimer) {
    clearTimeout(dmSaveTimer);
    dmSaveTimer = null;
  }
  if (pendingDmCampaign) {
    try {
      localStorage.setItem(
        DM_CAMPAIGN_STORAGE_KEY,
        JSON.stringify(pendingDmCampaign)
      );
      pendingDmCampaign = null;
    } catch {
      // Ignore
    }
  }

  if (playerSaveTimer) {
    clearTimeout(playerSaveTimer);
    playerSaveTimer = null;
  }
  if (pendingPlayerSnapshot) {
    try {
      localStorage.setItem(
        PLAYER_SNAPSHOT_STORAGE_KEY,
        JSON.stringify(pendingPlayerSnapshot)
      );
      pendingPlayerSnapshot = null;
    } catch {
      // Ignore
    }
  }
}

export function loadPlayerSnapshot(): PlayerSnapshot | null {
  try {
    const raw = localStorage.getItem(PLAYER_SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerSnapshot;
    if (parsed && parsed.map && Array.isArray(parsed.visibleSquares)) {
      return parsed;
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

export function subscribePlayerSync(
  onSnapshot: (snapshot: PlayerSnapshot) => void
): () => void {
  const ch = getSyncChannel();
  const handleMessage = (event: MessageEvent) => {
    if (event.data?.type === 'PLAYER_SNAPSHOT' && event.data.payload) {
      onSnapshot(event.data.payload as PlayerSnapshot);
    }
  };
  ch?.addEventListener('message', handleMessage);

  const onStorage = (e: StorageEvent) => {
    if (e.key === PLAYER_SNAPSHOT_STORAGE_KEY && e.newValue) {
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

export interface StorageVerificationResult {
  dmVerified: boolean;
  playerVerified: boolean;
  dmBytes: number;
  playerBytes: number;
  roundTripMs: number;
}

export function verifyStorageIntegrity(
  campaign: CampaignData,
  snapshot: PlayerSnapshot
): StorageVerificationResult {
  const t0 = performance.now();
  saveDmCampaign(campaign, true);
  publishPlayerSnapshot(snapshot, true);

  const dmRaw = localStorage.getItem(DM_CAMPAIGN_STORAGE_KEY) ?? '';
  const playerRaw = localStorage.getItem(PLAYER_SNAPSHOT_STORAGE_KEY) ?? '';
  const dmParsed = loadDmCampaign();
  const playerParsed = loadPlayerSnapshot();
  const t1 = performance.now();

  return {
    dmVerified: Boolean(
      dmParsed &&
        dmParsed.id === campaign.id &&
        dmParsed.maps.length === campaign.maps.length
    ),
    playerVerified: Boolean(
      playerParsed && playerParsed.map.id === snapshot.map.id
    ),
    dmBytes: new Blob([dmRaw]).size,
    playerBytes: new Blob([playerRaw]).size,
    roundTripMs: Number((t1 - t0).toFixed(2)),
  };
}

export function encodePlayerShareUrl(snapshot: PlayerSnapshot): string {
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
  return `${base}?mode=player#player=${b64}`;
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
