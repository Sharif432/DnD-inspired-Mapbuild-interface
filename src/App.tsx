/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BoardCanvas } from './components/BoardCanvas';
import { DmLockScreen } from './components/DmLockScreen';
import { ExportBoardSvg } from './components/ExportBoardSvg';
import { LeftPalette } from './components/LeftPalette';
import { PlayerSidebar } from './components/PlayerSidebar';
import { InspectorTab, RightInspector } from './components/RightInspector';
import { WorkspaceModal } from './components/WorkspaceModal';
import {
  CHECKER_CATALOG,
  CHESS_CATALOG,
  ENCOUNTER_PRESETS,
} from './data/presets';
import {
  BoardTheme,
  CampaignData,
  CampaignSummary,
  CheckerKind,
  CheckerObject,
  ChessRank,
  CombatantToken,
  EncounterState,
  ExportConfig,
  Faction,
  FogSettings,
  PlayerSnapshot,
  StorageBackendMode,
  TerrainType,
  ToolMode,
  ViewRole,
  WorkspaceInfo,
  squareKey,
} from './types/map';
import {
  buildPlayerSnapshot,
  checkStorageBackend,
  decodePlayerShareHash,
  deleteLocalCampaign,
  deleteRemoteCampaign,
  encodePlayerShareUrl,
  exportCampaignJson,
  fetchRemoteCampaignIndex,
  fetchRemoteDmCampaign,
  fetchRemotePlayerSnapshot,
  fetchWorkspaceSession,
  flushPendingStorage,
  loadAllLocalDmCampaigns,
  loadDmCampaign,
  loadLocalCampaignIndex,
  loadPlayerSnapshot,
  loginWorkspaceSession,
  logoutWorkspaceSession,
  publishPlayerSnapshot,
  publishRemotePlayerSnapshotNow,
  removeRemoteCampaignAuth,
  sanitizeEncounterForPlayer,
  saveDmCampaign,
  saveRemoteDmCampaignNow,
  scheduleRemoteDmSave,
  scheduleRemotePlayerPublish,
  selectNewerPlayerSnapshot,
  setActiveCampaignIdLocal,
  setRemoteCampaignAuth,
  subscribePlayerSync,
  toCampaignSummary,
  updateWorkspaceSessionPosition,
  verifyRemoteCampaignAuth,
  verifyStorageIntegrity,
} from './utils/campaignStorage';
import {
  clearLocalDmPassword,
  hasLocalDmPassword,
  isLocalDmLocked,
  setLocalDmLockedState,
  setLocalDmPassword,
  verifyLocalDmPassword,
} from './utils/dmAuth';
import {
  computeVisibleSquares,
  mergeExploredSquares,
} from './utils/fogOfWar';
import { playTabletopSound } from './utils/sound';
import {
  exportEncounterJson,
  exportPngFromElement,
  exportSvgFromElement,
} from './utils/vttExport';
import { Download } from 'lucide-react';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function normalizeEncounter(enc: EncounterState): EncounterState {
  const fog: FogSettings = enc.fog ?? {
    enabled: true,
    wallsBlockSight: true,
    rememberExplored: true,
  };
  const normalized: EncounterState = {
    ...enc,
    id: enc.id || makeId('map'),
    fog,
    exploredSquares: enc.exploredSquares ?? {},
    combatants: enc.combatants.map((c) => ({
      ...c,
      visionFt: c.visionFt ?? (c.faction === 'ally' ? 30 : 0),
    })),
  };
  const visible = computeVisibleSquares(normalized);
  return {
    ...normalized,
    exploredSquares: mergeExploredSquares(
      normalized.exploredSquares,
      visible,
      fog.rememberExplored
    ),
  };
}

function isSafeCampaignId(id: string | null): id is string {
  return Boolean(id && /^[a-zA-Z0-9_-]{3,64}$/.test(id));
}

function isSafeWorkspaceId(id: string | null): id is string {
  return Boolean(id && /^[a-z0-9][a-z0-9_-]{2,47}$/i.test(id));
}

function loadInitialCampaign(urlCampaignId: string | null): CampaignData {
  const stored = loadDmCampaign(urlCampaignId ?? undefined);
  if (stored) {
    return {
      ...stored,
      maps: stored.maps.map(normalizeEncounter),
    };
  }
  const initialMaps = ENCOUNTER_PRESETS.slice(0, 3).map((p) =>
    normalizeEncounter(structuredClone(p.state))
  );
  return {
    id: urlCampaignId ?? 'default-campaign',
    name: 'Shattered Bastion Campaign',
    updatedAt: new Date().toISOString(),
    activeMapId: initialMaps[0].id,
    maps: initialMaps,
  };
}

function detectInitialMode(): {
  role: ViewRole;
  remoteSnapshot: PlayerSnapshot | null;
  urlCampaignId: string | null;
  urlWorkspaceId: string | null;
} {
  if (typeof window === 'undefined') {
    return {
      role: 'dm',
      remoteSnapshot: null,
      urlCampaignId: null,
      urlWorkspaceId: null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const rawCid = params.get('c');
  const rawWid = params.get('w');
  const urlCampaignId = isSafeCampaignId(rawCid) ? rawCid : null;
  const urlWorkspaceId = isSafeWorkspaceId(rawWid) ? rawWid.toLowerCase() : null;

  const hashSnap = decodePlayerShareHash();
  if (hashSnap) {
    return {
      role: 'player',
      remoteSnapshot: hashSnap,
      urlCampaignId: hashSnap.campaignId ?? urlCampaignId,
      urlWorkspaceId: hashSnap.workspaceId ?? urlWorkspaceId,
    };
  }
  if (params.get('mode') === 'player') {
    return { role: 'player', remoteSnapshot: null, urlCampaignId, urlWorkspaceId };
  }
  return { role: 'dm', remoteSnapshot: null, urlCampaignId, urlWorkspaceId };
}

export default function App() {
  const initialMode = useMemo(() => detectInitialMode(), []);
  const [viewRole, setViewRole] = useState<ViewRole>(initialMode.role);
  const [remoteSnapshot, setRemoteSnapshot] = useState<PlayerSnapshot | null>(
    initialMode.remoteSnapshot
  );

  const [campaign, setCampaign] = useState<CampaignData>(() =>
    loadInitialCampaign(initialMode.urlCampaignId)
  );
  const [campaignIndex, setCampaignIndex] = useState<CampaignSummary[]>(() => {
    const local = loadLocalCampaignIndex();
    return local.length > 0
      ? local
      : [toCampaignSummary(loadInitialCampaign(initialMode.urlCampaignId))];
  });
  const [storageBackend, setStorageBackend] =
    useState<StorageBackendMode>('local-storage');
  const [storageName, setStorageName] = useState<string>('dnd-storage_upstash');
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>([]);
  const [storageStatusError, setStorageStatusError] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState<boolean>(false);

  const [syncedSnapshot, setSyncedSnapshot] = useState<PlayerSnapshot | null>(() =>
    loadPlayerSnapshot(initialMode.urlCampaignId ?? undefined)
  );

  // Server-issued DM session tokens kept strictly in React memory (never persisted to storage)
  const [dmTokens, setDmTokens] = useState<Record<string, string>>({});
  const [pendingUnlockCampaignId, setPendingUnlockCampaignId] = useState<string | null>(
    null
  );

  const [history, setHistory] = useState<EncounterState[]>([]);
  const [redoStack, setRedoStack] = useState<EncounterState[]>([]);
  const [autoSyncPlayer, setAutoSyncPlayer] = useState<boolean>(true);

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [selectedTerrain, setSelectedTerrain] = useState<TerrainType>('wall');
  const [selectedRank, setSelectedRank] = useState<ChessRank>('knight');
  const [selectedFaction, setSelectedFaction] = useState<Faction>('ally');
  const [selectedCheckerKind, setSelectedCheckerKind] =
    useState<CheckerKind>('loot_crate');
  const [placeCheckerHidden, setPlaceCheckerHidden] = useState<boolean>(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<{
    col: number;
    row: number;
  } | null>(null);

  const [showCoords, setShowCoords] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [showGmSecrets, setShowGmSecrets] = useState<boolean>(true);
  const [muted, setMuted] = useState<boolean>(false);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('inspector');
  const [exportConfig, setExportConfig] = useState<ExportConfig>({
    pxPerSquare: 140,
    mode: 'player',
    gridStyle: 'crisp',
    includeCoordinates: true,
    includeLabels: true,
    applyFogOfWar: true,
  });
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [storageReport, setStorageReport] = useState<string | null>(null);
  const [dmPasswordSet, setDmPasswordSet] = useState<boolean>(() =>
    hasLocalDmPassword(campaign.id)
  );
  const [dmLocked, setDmLocked] = useState<boolean>(() =>
    isLocalDmLocked(campaign.id)
  );

  const exportSvgRef = useRef<SVGSVGElement | null>(null);
  const dragStrokeSnapshotRef = useRef<boolean>(false);
  const remoteBootReadyRef = useRef<boolean>(false);
  const skipNextSaveRef = useRef<boolean>(false);
  const dmTokensRef = useRef<Record<string, string>>(dmTokens);
  dmTokensRef.current = dmTokens;
  const wsTokenRef = useRef<string | null>(workspaceToken);
  wsTokenRef.current = workspaceToken;

  const dmEncounter = useMemo(() => {
    return (
      campaign.maps.find((m) => m.id === campaign.activeMapId) ??
      campaign.maps[0]
    );
  }, [campaign]);

  const dmVisibleSquares = useMemo(
    () => computeVisibleSquares(dmEncounter),
    [dmEncounter]
  );

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 2800);
    return () => clearTimeout(t);
  }, [notice]);

  // Keep campaignIndex summary synchronized with active campaign edits
  useEffect(() => {
    setCampaignIndex((prev) => {
      const summary = toCampaignSummary(campaign);
      const exists = prev.find((c) => c.id === campaign.id);
      if (
        exists &&
        exists.name === summary.name &&
        exists.mapCount === summary.mapCount &&
        exists.updatedAt === summary.updatedAt
      ) {
        return prev;
      }
      return [summary, ...prev.filter((c) => c.id !== campaign.id)];
    });
  }, [campaign]);

  // Probe Upstash Redis backend & hydrate Redis-backed DM Workspace Session on startup
  useEffect(() => {
    let cancelled = false;

    const initBackend = async () => {
      const health = await checkStorageBackend();
      if (cancelled) return;
      setStorageBackend(health.storage);
      setStorageName(health.storageName);
      setMissingEnvVars(health.missingVars ?? []);
      setStorageStatusError(
        health.errorDetail ?? (health.upstashConfigured && !health.pingOk ? health.pingError ?? null : null)
      );

      if (!health.upstashConfigured) {
        remoteBootReadyRef.current = true;
        return;
      }

      if (initialMode.role === 'player' && !initialMode.remoteSnapshot) {
        const targetCid = initialMode.urlCampaignId ?? campaign.id;
        const snap = await fetchRemotePlayerSnapshot(
          targetCid,
          initialMode.urlWorkspaceId
        );
        if (!cancelled && snap) {
          setSyncedSnapshot((prev) => selectNewerPlayerSnapshot(prev, snap));
        }
        remoteBootReadyRef.current = true;
        return;
      }

      if (initialMode.role === 'dm') {
        const sessionRes = await fetchWorkspaceSession(wsTokenRef.current);
        if (cancelled) return;

        if (!sessionRes.authenticated || !sessionRes.workspace) {
          setWorkspace(null);
          setShowWorkspaceModal(true);
          remoteBootReadyRef.current = true;
          return;
        }

        setWorkspace(sessionRes.workspace);
        if (sessionRes.campaigns && sessionRes.campaigns.length > 0) {
          setCampaignIndex(sessionRes.campaigns);
        }

        const requestedCid =
          initialMode.urlCampaignId ??
          sessionRes.activeCampaignId ??
          sessionRes.campaigns?.[0]?.id ??
          null;

        if (
          requestedCid &&
          sessionRes.activeCampaign &&
          sessionRes.activeCampaign.id === requestedCid
        ) {
          skipNextSaveRef.current = true;
          const hydrated: CampaignData = {
            ...sessionRes.activeCampaign,
            maps: sessionRes.activeCampaign.maps.map(normalizeEncounter),
          };
          setCampaign(hydrated);
          setActiveCampaignIdLocal(hydrated.id);
          saveDmCampaign(hydrated, true);
          setDmPasswordSet(Boolean(sessionRes.passwordRequired));
          setDmLocked(false);
        } else if (requestedCid) {
          const res = await fetchRemoteDmCampaign(
            requestedCid,
            dmTokensRef.current[requestedCid],
            wsTokenRef.current
          );
          if (cancelled) return;
          if (res.status === 'ok') {
            skipNextSaveRef.current = true;
            const hydrated: CampaignData = {
              ...res.campaign,
              maps: res.campaign.maps.map(normalizeEncounter),
            };
            setCampaign(hydrated);
            setActiveCampaignIdLocal(hydrated.id);
            saveDmCampaign(hydrated, true);
            setDmPasswordSet(res.passwordRequired);
            setDmLocked(false);
          } else if (res.status === 'locked') {
            setPendingUnlockCampaignId(requestedCid);
            setDmPasswordSet(true);
            setDmLocked(true);
          }
        }
      }
      remoteBootReadyRef.current = true;
    };

    void initBackend();
    return () => {
      cancelled = true;
    };
    // Run once on startup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced DM campaign storage save (local Method 1 + Upstash Redis Workspace)
  useEffect(() => {
    if (remoteSnapshot) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveDmCampaign(campaign);
    if (
      storageBackend === 'upstash-redis' &&
      workspace &&
      remoteBootReadyRef.current &&
      !dmLocked
    ) {
      scheduleRemoteDmSave(
        campaign,
        dmTokens[campaign.id],
        workspaceToken,
        () => {
          setDmLocked(true);
          setDmPasswordSet(true);
        }
      );
    }
  }, [
    campaign,
    dmLocked,
    dmTokens,
    remoteSnapshot,
    storageBackend,
    workspace,
    workspaceToken,
  ]);

  // Flush pending storage writes on page hide/unload so no edits are lost
  useEffect(() => {
    const onFlush = () => flushPendingStorage();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingStorage();
    };
    window.addEventListener('beforeunload', onFlush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onFlush);
      document.removeEventListener('visibilitychange', onVisibility);
      flushPendingStorage();
    };
  }, []);

  // Immediate sub-millisecond BroadcastChannel push + debounced Player snapshot save (local + Upstash)
  useEffect(() => {
    if (remoteSnapshot || !autoSyncPlayer || viewRole !== 'dm' || dmLocked) {
      return;
    }
    const snap = buildPlayerSnapshot(
      campaign.id,
      campaign.name,
      dmEncounter,
      dmVisibleSquares,
      workspace?.id
    );
    publishPlayerSnapshot(campaign.id, snap);
    if (
      storageBackend === 'upstash-redis' &&
      workspace &&
      remoteBootReadyRef.current
    ) {
      scheduleRemotePlayerPublish(
        campaign.id,
        snap,
        dmTokens[campaign.id],
        workspaceToken
      );
    }
  }, [
    autoSyncPlayer,
    campaign.id,
    campaign.name,
    dmEncounter,
    dmLocked,
    dmTokens,
    dmVisibleSquares,
    remoteSnapshot,
    storageBackend,
    viewRole,
    workspace,
    workspaceToken,
  ]);

  // Listen for cross-tab Player updates AND remote Upstash Player polling when in Player View
  useEffect(() => {
    if (remoteSnapshot || viewRole !== 'player') return;
    const targetId = initialMode.urlCampaignId ?? campaign.id;
    const targetWs = initialMode.urlWorkspaceId ?? workspace?.id ?? null;
    let localUpdateGeneration = 0;

    const unsubscribe = subscribePlayerSync(targetId, (snap) => {
      localUpdateGeneration += 1;
      setSyncedSnapshot((prev) => selectNewerPlayerSnapshot(prev, snap));
    });

    if (storageBackend !== 'upstash-redis') {
      return unsubscribe;
    }

    let cancelled = false;
    let pollInFlight = false;
    const pollRemote = async () => {
      if (cancelled || pollInFlight) return;
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return;
      }
      pollInFlight = true;
      const genAtStart = localUpdateGeneration;
      try {
        const snap = await fetchRemotePlayerSnapshot(targetId, targetWs);
        if (cancelled || !snap) return;
        // Ignore stale in-flight HTTP poll if a newer BroadcastChannel push arrived meanwhile
        if (localUpdateGeneration !== genAtStart) return;
        setSyncedSnapshot((prev) => selectNewerPlayerSnapshot(prev, snap));
      } finally {
        pollInFlight = false;
      }
    };
    void pollRemote();
    const timer = setInterval(pollRemote, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollRemote();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubscribe();
    };
  }, [
    campaign.id,
    initialMode.urlCampaignId,
    initialMode.urlWorkspaceId,
    remoteSnapshot,
    storageBackend,
    viewRole,
    workspace?.id,
  ]);

  const updateActiveMap = useCallback(
    (
      updater: (prev: EncounterState) => EncounterState,
      recordHistory = true,
      recomputeFog = true
    ) => {
      setCampaign((prevCamp) => {
        const current =
          prevCamp.maps.find((m) => m.id === prevCamp.activeMapId) ??
          prevCamp.maps[0];
        let nextMap = updater(current);

        if (recomputeFog) {
          const vis = computeVisibleSquares(nextMap);
          nextMap = {
            ...nextMap,
            exploredSquares: mergeExploredSquares(
              nextMap.exploredSquares,
              vis,
              nextMap.fog.rememberExplored
            ),
          };
        }

        if (recordHistory) {
          setHistory((h) => [...h.slice(-39), current]);
          setRedoStack([]);
        }

        return {
          ...prevCamp,
          updatedAt: new Date().toISOString(),
          maps: prevCamp.maps.map((m) =>
            m.id === current.id ? nextMap : m
          ),
        };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setCampaign((prevCamp) => {
        const current =
          prevCamp.maps.find((m) => m.id === prevCamp.activeMapId) ??
          prevCamp.maps[0];
        setRedoStack((r) => [...r, current]);
        return {
          ...prevCamp,
          maps: prevCamp.maps.map((m) =>
            m.id === current.id ? previous : m
          ),
        };
      });
      setSelectedId(null);
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setCampaign((prevCamp) => {
        const current =
          prevCamp.maps.find((m) => m.id === prevCamp.activeMapId) ??
          prevCamp.maps[0];
        setHistory((h) => [...h, current]);
        return {
          ...prevCamp,
          maps: prevCamp.maps.map((m) =>
            m.id === current.id ? next : m
          ),
        };
      });
      setSelectedId(null);
      return r.slice(0, -1);
    });
  }, []);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId || viewRole === 'player') return;
    updateActiveMap((prev) => ({
      ...prev,
      combatants: prev.combatants.filter((c) => c.id !== selectedId),
      objects: prev.objects.filter((o) => o.id !== selectedId),
    }));
    playTabletopSound('erase', muted);
    setSelectedId(null);
  }, [muted, selectedId, updateActiveMap, viewRole]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (viewRole === 'player') {
        if (e.key.toLowerCase() === 'm') setToolMode('measure');
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId) {
          e.preventDefault();
          handleDeleteSelected();
        }
        return;
      }
      if (e.key.toLowerCase() === 'v') setToolMode('select');
      else if (e.key.toLowerCase() === 'm') setToolMode('measure');
      else if (e.key.toLowerCase() === 'e') setToolMode('erase');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDeleteSelected, handleRedo, handleUndo, selectedId, viewRole]);

  const handleAddExampleMap = (presetId: string) => {
    const found = ENCOUNTER_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    const exampleCopy = normalizeEncounter({
      ...structuredClone(found.state),
      id: makeId('map'),
    });
    setCampaign((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      activeMapId: exampleCopy.id,
      maps: [...prev.maps, exampleCopy],
    }));
    setHistory([]);
    setRedoStack([]);
    setSelectedId(null);
    setSelectedSquare(null);
    playTabletopSound('terrain', muted);
    showNotice(`Added example "${exampleCopy.title}" as a new map.`);
  };

  const handleRenameEntity = useCallback(
    (id: string, newName: string) => {
      updateActiveMap(
        (prev) => ({
          ...prev,
          combatants: prev.combatants.map((c) =>
            c.id === id ? { ...c, name: newName } : c
          ),
          objects: prev.objects.map((o) =>
            o.id === id ? { ...o, name: newName } : o
          ),
        }),
        true,
        false
      );
    },
    [updateActiveMap]
  );

  const handleSquareAction = (col: number, row: number, isDrag: boolean) => {
    if (!isDrag) {
      dragStrokeSnapshotRef.current = false;
    }

    if (toolMode === 'fog_reveal' || toolMode === 'fog_hide') {
      const key = squareKey(col, row);
      const wantReveal = toolMode === 'fog_reveal';
      if (Boolean(dmEncounter.exploredSquares[key]) === wantReveal) return;
      const record = !isDrag || !dragStrokeSnapshotRef.current;
      dragStrokeSnapshotRef.current = true;
      updateActiveMap(
        (prev) => {
          const nextExplored = { ...prev.exploredSquares };
          if (wantReveal) {
            nextExplored[key] = true;
          } else {
            delete nextExplored[key];
          }
          return { ...prev, exploredSquares: nextExplored };
        },
        record,
        false
      );
      return;
    }

    if (toolMode === 'paint_terrain') {
      const key = squareKey(col, row);
      if (
        dmEncounter.terrain[key] === selectedTerrain ||
        (selectedTerrain === 'clear' && !dmEncounter.terrain[key])
      ) {
        return;
      }
      const record = !isDrag || !dragStrokeSnapshotRef.current;
      dragStrokeSnapshotRef.current = true;
      updateActiveMap((prev) => {
        const nextTerrain = { ...prev.terrain };
        if (selectedTerrain === 'clear') {
          delete nextTerrain[key];
        } else {
          nextTerrain[key] = selectedTerrain;
        }
        return { ...prev, terrain: nextTerrain };
      }, record);
      playTabletopSound('terrain', muted);
      return;
    }

    if (toolMode === 'place_combatant') {
      const meta = CHESS_CATALOG.find((c) => c.rank === selectedRank)!;
      const existingAtCell = dmEncounter.combatants.find(
        (c) => c.col === col && c.row === row
      );
      const countOfRank =
        dmEncounter.combatants.filter(
          (c) => c.rank === selectedRank && c.faction === selectedFaction
        ).length + 1;
      const newToken: CombatantToken = {
        id: makeId('c'),
        col,
        row,
        rank: selectedRank,
        faction: selectedFaction,
        name:
          selectedFaction === 'ally'
            ? `${meta.title} ${countOfRank}`
            : `${meta.title} ${countOfRank}`,
        roleNote: meta.archetype.split('/')[0].trim(),
        hp: meta.defaultHp,
        ac: meta.defaultAc,
        auraFt: 0,
        visionFt: selectedFaction === 'ally' ? 30 : 0,
        facingDeg: selectedFaction === 'enemy' ? 180 : 0,
        bloodied: false,
      };
      updateActiveMap((prev) => ({
        ...prev,
        combatants: [
          ...prev.combatants.filter((c) => c.id !== existingAtCell?.id),
          newToken,
        ],
      }));
      setSelectedId(newToken.id);
      setSelectedSquare({ col, row });
      setInspectorTab('inspector');
      playTabletopSound('piece', muted);
      return;
    }

    if (toolMode === 'place_object') {
      const meta = CHECKER_CATALOG.find((c) => c.kind === selectedCheckerKind)!;
      const existingObj = dmEncounter.objects.find(
        (o) => o.col === col && o.row === row
      );
      const newObj: CheckerObject = {
        id: makeId('o'),
        col,
        row,
        kind: meta.kind,
        category: meta.category,
        name: meta.name,
        dc: meta.defaultDc,
        details: meta.defaultDetails,
        hiddenFromPlayers: placeCheckerHidden,
        state: 'active',
      };
      updateActiveMap((prev) => ({
        ...prev,
        objects: [
          ...prev.objects.filter((o) => o.id !== existingObj?.id),
          newObj,
        ],
      }));
      setSelectedId(newObj.id);
      setSelectedSquare({ col, row });
      setInspectorTab('inspector');
      playTabletopSound('checker', muted);
      return;
    }

    if (toolMode === 'erase') {
      const hasCombatant = dmEncounter.combatants.some(
        (c) => c.col === col && c.row === row
      );
      const hasObject = dmEncounter.objects.some(
        (o) => o.col === col && o.row === row
      );
      const key = squareKey(col, row);
      const hasTerrain = Boolean(dmEncounter.terrain[key]);

      if (!hasCombatant && !hasObject && !hasTerrain) return;

      const record = !isDrag || !dragStrokeSnapshotRef.current;
      dragStrokeSnapshotRef.current = true;

      updateActiveMap((prev) => {
        if (hasCombatant || hasObject) {
          return {
            ...prev,
            combatants: prev.combatants.filter(
              (c) => !(c.col === col && c.row === row)
            ),
            objects: prev.objects.filter(
              (o) => !(o.col === col && o.row === row)
            ),
          };
        }
        const nextTerrain = { ...prev.terrain };
        delete nextTerrain[key];
        return { ...prev, terrain: nextTerrain };
      }, record);
      playTabletopSound('erase', muted);
    }
  };

  const handleMoveEntity = (
    entityId: string,
    targetCol: number,
    targetRow: number
  ) => {
    const combatant = dmEncounter.combatants.find((c) => c.id === entityId);
    if (combatant) {
      if (combatant.col === targetCol && combatant.row === targetRow) return;
      updateActiveMap((prev) => ({
        ...prev,
        combatants: prev.combatants.map((c) =>
          c.id === entityId ? { ...c, col: targetCol, row: targetRow } : c
        ),
      }));
      setSelectedSquare({ col: targetCol, row: targetRow });
      playTabletopSound('piece', muted);
      return;
    }

    const obj = dmEncounter.objects.find((o) => o.id === entityId);
    if (obj) {
      if (obj.col === targetCol && obj.row === targetRow) return;
      updateActiveMap((prev) => ({
        ...prev,
        objects: prev.objects.map((o) =>
          o.id === entityId ? { ...o, col: targetCol, row: targetRow } : o
        ),
      }));
      setSelectedSquare({ col: targetCol, row: targetRow });
      playTabletopSound('checker', muted);
    }
  };

  // Resolve active display encounter & visible squares for DM View vs Player View
  const activePlayerSnapshot = useMemo(() => {
    if (remoteSnapshot) return remoteSnapshot;
    if (viewRole === 'player' && syncedSnapshot) return syncedSnapshot;
    return {
      campaignName: campaign.name,
      updatedAt: campaign.updatedAt,
      map: sanitizeEncounterForPlayer(dmEncounter, dmVisibleSquares),
      visibleSquares: Array.from(dmVisibleSquares),
    };
  }, [
    campaign.name,
    campaign.updatedAt,
    dmEncounter,
    dmVisibleSquares,
    remoteSnapshot,
    syncedSnapshot,
    viewRole,
  ]);

  const displayedEncounter =
    viewRole === 'player' ? activePlayerSnapshot.map : dmEncounter;

  const displayedVisibleSquares = useMemo(() => {
    if (viewRole === 'player') {
      return new Set(activePlayerSnapshot.visibleSquares);
    }
    return dmVisibleSquares;
  }, [activePlayerSnapshot.visibleSquares, dmVisibleSquares, viewRole]);

  const effectiveExportConfig: ExportConfig =
    viewRole === 'player'
      ? { ...exportConfig, mode: 'player', applyFogOfWar: true }
      : exportConfig;

  const handleDownloadPng = async () => {
    if (!exportSvgRef.current) return;
    setIsExporting(true);
    try {
      await exportPngFromElement(
        exportSvgRef.current,
        displayedEncounter,
        effectiveExportConfig
      );
      playTabletopSound('export', muted);
      showNotice(
        `Exported ${displayedEncounter.cols * effectiveExportConfig.pxPerSquare}px VTT PNG (${
          effectiveExportConfig.mode === 'player' ? 'Player Map' : 'GM Reference'
        })`
      );
    } catch {
      showNotice('PNG export failed — try SVG export instead.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!exportSvgRef.current) return;
    exportSvgFromElement(
      exportSvgRef.current,
      displayedEncounter,
      effectiveExportConfig
    );
    playTabletopSound('export', muted);
    showNotice('Exported vector SVG map.');
  };

  const handleImportMapJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as EncounterState;
      if (
        !parsed ||
        typeof parsed.cols !== 'number' ||
        typeof parsed.rows !== 'number' ||
        !Array.isArray(parsed.combatants) ||
        !Array.isArray(parsed.objects)
      ) {
        showNotice('Invalid encounter JSON file.');
        return;
      }
      const norm = normalizeEncounter({ ...parsed, id: makeId('map') });
      setCampaign((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        activeMapId: norm.id,
        maps: [...prev.maps, norm],
      }));
      setSelectedId(null);
      setSelectedSquare(null);
      showNotice(`Added "${norm.title}" to campaign.`);
    } catch {
      showNotice('Could not parse map JSON file.');
    }
  };

  const handleImportCampaignJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as CampaignData;
      if (
        !parsed ||
        !Array.isArray(parsed.maps) ||
        parsed.maps.length === 0
      ) {
        showNotice('Invalid campaign JSON file.');
        return;
      }
      const normalizedMaps = parsed.maps.map(normalizeEncounter);
      const restoredId = isSafeCampaignId(parsed.id) ? parsed.id : makeId('camp');
      const restored: CampaignData = {
        id: restoredId,
        name: parsed.name || 'Imported Campaign',
        updatedAt: new Date().toISOString(),
        activeMapId:
          normalizedMaps.find((m) => m.id === parsed.activeMapId)?.id ??
          normalizedMaps[0].id,
        maps: normalizedMaps,
      };
      setCampaign(restored);
      syncBrowserCampaignQuery(restored.id);
      setHistory([]);
      setRedoStack([]);
      setSelectedId(null);
      setSelectedSquare(null);
      showNotice(`Restored campaign "${restored.name}".`);
    } catch {
      showNotice('Could not parse campaign JSON file.');
    }
  };

  const syncBrowserCampaignQuery = (
    campaignId: string,
    wsId?: string | null
  ) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('c', campaignId);
      if (wsId) url.searchParams.set('w', wsId);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore URL update errors
    }
  };

  const recheckUpstashConnection = async (): Promise<boolean> => {
    const health = await checkStorageBackend();
    setStorageBackend(health.storage);
    setStorageName(health.storageName);
    setMissingEnvVars(health.missingVars ?? []);
    setStorageStatusError(
      health.errorDetail ??
        (health.upstashConfigured && !health.pingOk
          ? health.pingError ?? null
          : null)
    );
    if (!health.upstashConfigured) {
      showNotice(
        health.errorDetail
          ? `Upstash check failed: ${health.errorDetail}`
          : 'Upstash Redis environment variables are still missing in this runtime.'
      );
      return false;
    }

    const sessionRes = await fetchWorkspaceSession(wsTokenRef.current);
    if (sessionRes.authenticated && sessionRes.workspace) {
      setWorkspace(sessionRes.workspace);
      if (sessionRes.campaigns && sessionRes.campaigns.length > 0) {
        setCampaignIndex(sessionRes.campaigns);
      }
      showNotice(`Connected to Upstash Redis (${health.storageName}).`);
    } else {
      setShowWorkspaceModal(true);
      showNotice(`Upstash Redis detected (${health.storageName}). Sign in to a DM Workspace.`);
    }
    return true;
  };

  const handleUploadLocalCampaignsToWorkspace = async (
    overrideToken?: string | null,
    overrideWsId?: string | null,
    forceUpstashReady?: boolean
  ) => {
    const token = overrideToken ?? workspaceToken;
    const wsId = overrideWsId ?? workspace?.id;
    if ((!forceUpstashReady && storageBackend !== 'upstash-redis') || !wsId) return;

    const mergedById = new Map<string, CampaignData>();
    for (const localCamp of loadAllLocalDmCampaigns()) {
      mergedById.set(localCamp.id, localCamp);
    }
    mergedById.set(campaign.id, campaign);
    const listToUpload = Array.from(mergedById.values());
    let uploaded = 0;

    for (const camp of listToUpload) {
      const normCamp: CampaignData = {
        ...camp,
        maps: camp.maps.map(normalizeEncounter),
      };
      const res = await saveRemoteDmCampaignNow(normCamp, dmTokens[camp.id], token);
      if (res.ok) {
        uploaded += 1;
        const activeEnc =
          normCamp.maps.find((m) => m.id === normCamp.activeMapId) ??
          normCamp.maps[0];
        const snap = buildPlayerSnapshot(
          normCamp.id,
          normCamp.name,
          activeEnc,
          undefined,
          wsId
        );
        await publishRemotePlayerSnapshotNow(
          normCamp.id,
          snap,
          dmTokens[camp.id],
          token
        );
      }
    }

    const refreshed = await fetchRemoteCampaignIndex(token);
    if (refreshed && refreshed.length > 0) {
      setCampaignIndex(refreshed);
    }
    showNotice(
      `Uploaded ${uploaded} local ${uploaded === 1 ? 'campaign' : 'campaigns'} to "${wsId}".`
    );
  };

  const handleConnectWorkspace = async (params: {
    workspaceId: string;
    passcode: string;
    uploadLocalOnCreate: boolean;
  }): Promise<{ ok: boolean; error?: string }> => {
    flushPendingStorage();
    const res = await loginWorkspaceSession({
      workspaceId: params.workspaceId,
      passcode: params.passcode,
    });
    if (!res.authenticated || !res.workspace) {
      return { ok: false, error: res.error ?? 'Could not open workspace.' };
    }

    const nextToken = res.sessionToken ?? null;
    wsTokenRef.current = nextToken;
    setWorkspaceToken(nextToken);
    setWorkspace(res.workspace);
    setDmTokens({});
    setPendingUnlockCampaignId(null);
    setStorageReport(null);

    const hasRemoteCampaigns = Boolean(res.campaigns && res.campaigns.length > 0);

    if ((res.created || !hasRemoteCampaigns) && params.uploadLocalOnCreate) {
      await handleUploadLocalCampaignsToWorkspace(nextToken, res.workspace.id, true);
      await updateWorkspaceSessionPosition(
        { activeCampaignId: campaign.id, activeMapId: campaign.activeMapId },
        nextToken
      );
      syncBrowserCampaignQuery(campaign.id, res.workspace.id);
      return { ok: true };
    }

    if (res.campaigns && res.campaigns.length > 0) {
      setCampaignIndex(res.campaigns);
    }

    if (res.activeCampaign) {
      skipNextSaveRef.current = true;
      const loaded: CampaignData = {
        ...res.activeCampaign,
        maps: res.activeCampaign.maps.map(normalizeEncounter),
      };
      setCampaign(loaded);
      saveDmCampaign(loaded, true);
      setDmPasswordSet(Boolean(res.passwordRequired));
      setDmLocked(false);
      syncBrowserCampaignQuery(loaded.id, res.workspace.id);
      showNotice(`Loaded workspace "${res.workspace.id}" from Upstash Redis.`);
    } else if (res.activeCampaignLocked && res.activeCampaignId) {
      setPendingUnlockCampaignId(res.activeCampaignId);
      setDmPasswordSet(true);
      setDmLocked(true);
      syncBrowserCampaignQuery(res.activeCampaignId, res.workspace.id);
    } else {
      await saveRemoteDmCampaignNow(campaign, null, nextToken);
      const snap = buildPlayerSnapshot(
        campaign.id,
        campaign.name,
        dmEncounter,
        dmVisibleSquares,
        res.workspace.id
      );
      await publishRemotePlayerSnapshotNow(campaign.id, snap, null, nextToken);
      const refreshed = await fetchRemoteCampaignIndex(nextToken);
      if (refreshed) setCampaignIndex(refreshed);
      syncBrowserCampaignQuery(campaign.id, res.workspace.id);
      showNotice(`Connected workspace "${res.workspace.id}".`);
    }

    return { ok: true };
  };

  const handleLogoutWorkspace = async () => {
    flushPendingStorage();
    await logoutWorkspaceSession(wsTokenRef.current);
    wsTokenRef.current = null;
    setWorkspaceToken(null);
    setWorkspace(null);
    setDmTokens({});
    setPendingUnlockCampaignId(null);
    showNotice('Signed out of DM Workspace.');
  };

  const handleSelectCampaign = async (targetId: string) => {
    if (targetId === campaign.id && !pendingUnlockCampaignId) return;
    flushPendingStorage();
    setSelectedId(null);
    setSelectedSquare(null);
    setHistory([]);
    setRedoStack([]);
    setStorageReport(null);

    if (storageBackend === 'upstash-redis' && workspace) {
      const res = await fetchRemoteDmCampaign(
        targetId,
        dmTokens[targetId],
        workspaceToken
      );
      if (res.status === 'locked') {
        setPendingUnlockCampaignId(targetId);
        setDmPasswordSet(true);
        setDmLocked(true);
        syncBrowserCampaignQuery(targetId, workspace.id);
        return;
      }
      if (res.status === 'ok') {
        skipNextSaveRef.current = true;
        const loaded: CampaignData = {
          ...res.campaign,
          maps: res.campaign.maps.map(normalizeEncounter),
        };
        setCampaign(loaded);
        saveDmCampaign(loaded, true);
        setPendingUnlockCampaignId(null);
        setDmPasswordSet(res.passwordRequired);
        setDmLocked(false);
        syncBrowserCampaignQuery(loaded.id, workspace.id);
        showNotice(`Switched to "${loaded.name}".`);
        return;
      }
    }

    const local = loadDmCampaign(targetId);
    if (local) {
      skipNextSaveRef.current = true;
      const loaded: CampaignData = {
        ...local,
        maps: local.maps.map(normalizeEncounter),
      };
      setCampaign(loaded);
      setActiveCampaignIdLocal(loaded.id);
      setPendingUnlockCampaignId(null);
      setDmPasswordSet(hasLocalDmPassword(loaded.id));
      setDmLocked(isLocalDmLocked(loaded.id));
      syncBrowserCampaignQuery(loaded.id, workspace?.id);
      showNotice(`Switched to "${loaded.name}".`);
    } else {
      showNotice('Campaign could not be loaded.');
    }
  };

  const handleCreateNewCampaign = async () => {
    flushPendingStorage();
    const freshMap = normalizeEncounter({
      ...structuredClone(ENCOUNTER_PRESETS[4].state),
      id: makeId('map'),
      title: 'Encounter 1',
    });
    const newCamp: CampaignData = {
      id: makeId('camp'),
      name: `Campaign ${campaignIndex.length + 1}`,
      updatedAt: new Date().toISOString(),
      activeMapId: freshMap.id,
      maps: [freshMap],
    };

    skipNextSaveRef.current = true;
    setCampaign(newCamp);
    saveDmCampaign(newCamp, true);
    const snap = buildPlayerSnapshot(
      newCamp.id,
      newCamp.name,
      freshMap,
      undefined,
      workspace?.id
    );
    publishPlayerSnapshot(newCamp.id, snap, true);
    setSyncedSnapshot(snap);
    setPendingUnlockCampaignId(null);
    setDmPasswordSet(false);
    setDmLocked(false);
    setHistory([]);
    setRedoStack([]);
    setSelectedId(null);
    setSelectedSquare(null);
    setStorageReport(null);
    syncBrowserCampaignQuery(newCamp.id, workspace?.id);

    if (storageBackend === 'upstash-redis' && workspace) {
      await saveRemoteDmCampaignNow(newCamp, null, workspaceToken);
      await publishRemotePlayerSnapshotNow(newCamp.id, snap, null, workspaceToken);
    }
    showNotice(`Created isolated campaign "${newCamp.name}".`);
  };

  const handleDeleteCampaign = async (targetId: string) => {
    if (campaignIndex.length <= 1) return;
    if (storageBackend === 'upstash-redis' && workspace) {
      const del = await deleteRemoteCampaign(
        targetId,
        dmTokens[targetId],
        workspaceToken
      );
      if (!del.ok && del.locked) {
        showNotice('Unlock this campaign with its DM password before deleting.');
        return;
      }
    }
    const remaining = deleteLocalCampaign(targetId);
    setCampaignIndex(remaining);
    const nextId = remaining[0]?.id;
    if (nextId) {
      await handleSelectCampaign(nextId);
    }
    showNotice('Campaign deleted.');
  };

  const handleCopyPlayerLink = async () => {
    const snap = buildPlayerSnapshot(
      campaign.id,
      campaign.name,
      dmEncounter,
      dmVisibleSquares,
      workspace?.id
    );
    publishPlayerSnapshot(campaign.id, snap, true);
    if (storageBackend === 'upstash-redis' && workspace) {
      await publishRemotePlayerSnapshotNow(
        campaign.id,
        snap,
        dmTokens[campaign.id],
        workspaceToken
      );
    }
    const url = encodePlayerShareUrl(snap, campaign.id, workspace?.id);
    try {
      await navigator.clipboard.writeText(url);
      showNotice('Copied shareable Player View link to clipboard.');
    } catch {
      window.history.replaceState(null, '', url);
      showNotice('Player link ready in address bar.');
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#11151C] text-[#E6E9EF] overflow-hidden">
      {/* Top Bar Contract: [Brand title] — [4-5 links] — [1 primary action] */}
      <header className="h-14 px-6 border-b border-[#252D3D] bg-[#141923] flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="font-[Cinzel] text-lg font-bold tracking-wide text-[#F8FAFC] whitespace-nowrap shrink-0"
        >
          Bastion Grid
        </a>

        {/* Zone 2: Concise Role & Preset Links */}
        <nav
          aria-label="Workspace Views and Presets"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#94A3B8]"
        >
          {!remoteSnapshot && (
            <>
              <button
                type="button"
                onClick={() => {
                  setViewRole('dm');
                  setSelectedId(null);
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewRole === 'dm'
                    ? 'border-amber-500 text-white'
                    : 'border-transparent hover:text-white'
                }`}
              >
                DM View
              </button>
              <button
                type="button"
                onClick={() => {
                  const snap = buildPlayerSnapshot(
                    campaign.id,
                    campaign.name,
                    dmEncounter,
                    dmVisibleSquares,
                    workspace?.id
                  );
                  publishPlayerSnapshot(campaign.id, snap, true);
                  if (
                    autoSyncPlayer &&
                    storageBackend === 'upstash-redis' &&
                    workspace
                  ) {
                    void publishRemotePlayerSnapshotNow(
                      campaign.id,
                      snap,
                      dmTokens[campaign.id],
                      workspaceToken
                    );
                  }
                  setSyncedSnapshot(snap);
                  if (dmPasswordSet) {
                    setLocalDmLockedState(campaign.id, true);
                    setDmLocked(true);
                  }
                  setViewRole('player');
                  setSelectedId(null);
                  setToolMode('select');
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewRole === 'player'
                    ? 'border-sky-400 text-white'
                    : 'border-transparent hover:text-white'
                }`}
              >
                Player View
              </button>
            </>
          )}

          {viewRole === 'dm' && !dmLocked && (
            <>
              <button
                type="button"
                onClick={() => setInspectorTab('inspector')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  inspectorTab === 'inspector'
                    ? 'border-[#4B5873] text-white'
                    : 'border-transparent hover:text-white'
                }`}
              >
                Inspector
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('campaign')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  inspectorTab === 'campaign'
                    ? 'border-[#4B5873] text-white'
                    : 'border-transparent hover:text-white'
                }`}
              >
                Campaign
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('export')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  inspectorTab === 'export'
                    ? 'border-[#4B5873] text-white'
                    : 'border-transparent hover:text-white'
                }`}
              >
                VTT Export
              </button>
            </>
          )}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={isExporting || (viewRole === 'dm' && dmLocked)}
            onClick={handleDownloadPng}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11151C] text-xs font-bold transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? 'Exporting…' : 'Export VTT PNG'}</span>
          </button>
        </div>
      </header>

      {/* Main Tactical Studio */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden relative">
        {viewRole === 'dm' && dmLocked ? (
          <DmLockScreen
            campaignName={
              pendingUnlockCampaignId
                ? campaignIndex.find((c) => c.id === pendingUnlockCampaignId)?.name
                : campaign.name
            }
            onUnlock={async (pwd) => {
              const targetId = pendingUnlockCampaignId ?? campaign.id;
              if (storageBackend === 'upstash-redis' && workspace) {
                const authRes = await verifyRemoteCampaignAuth(
                  targetId,
                  pwd,
                  workspaceToken
                );
                if (!authRes.ok || !authRes.token) {
                  return false;
                }
                const nextToken = authRes.token;
                setDmTokens((prev) => ({ ...prev, [targetId]: nextToken }));
                if (pendingUnlockCampaignId) {
                  const remoteRes = await fetchRemoteDmCampaign(
                    targetId,
                    nextToken,
                    workspaceToken
                  );
                  if (remoteRes.status === 'ok') {
                    skipNextSaveRef.current = true;
                    const loaded: CampaignData = {
                      ...remoteRes.campaign,
                      maps: remoteRes.campaign.maps.map(normalizeEncounter),
                    };
                    setCampaign(loaded);
                    saveDmCampaign(loaded, true);
                  }
                  setPendingUnlockCampaignId(null);
                }
                setDmLocked(false);
                return true;
              }

              const ok = await verifyLocalDmPassword(targetId, pwd);
              if (ok) {
                setLocalDmLockedState(targetId, false);
                setPendingUnlockCampaignId(null);
                setDmLocked(false);
              }
              return ok;
            }}
            onSwitchToPlayerView={() => {
              const snap = buildPlayerSnapshot(
                campaign.id,
                campaign.name,
                dmEncounter,
                dmVisibleSquares,
                workspace?.id
              );
              publishPlayerSnapshot(campaign.id, snap, true);
              setSyncedSnapshot(snap);
              setViewRole('player');
              setSelectedId(null);
              setToolMode('select');
            }}
          />
        ) : (
          <>
            {viewRole === 'dm' && (
          <LeftPalette
            toolMode={toolMode}
            selectedTerrain={selectedTerrain}
            selectedRank={selectedRank}
            selectedFaction={selectedFaction}
            selectedCheckerKind={selectedCheckerKind}
            placeCheckerHidden={placeCheckerHidden}
            boardTheme={dmEncounter.theme}
            boardCols={dmEncounter.cols}
            boardRows={dmEncounter.rows}
            onSelectTerrain={(t) => {
              setSelectedTerrain(t);
              setToolMode('paint_terrain');
            }}
            onSelectCombatant={(rank, faction) => {
              setSelectedRank(rank);
              setSelectedFaction(faction);
              setToolMode('place_combatant');
            }}
            onSelectChecker={(kind) => {
              setSelectedCheckerKind(kind);
              const meta = CHECKER_CATALOG.find((c) => c.kind === kind);
              if (meta) setPlaceCheckerHidden(meta.defaultHidden);
              setToolMode('place_object');
            }}
            onTogglePlaceCheckerHidden={() =>
              setPlaceCheckerHidden((prev) => !prev)
            }
            onChangeTheme={(theme: BoardTheme) => {
              updateActiveMap((prev) => ({ ...prev, theme }), true, false);
            }}
            onChangeSize={(cols, rows) => {
              updateActiveMap((prev) => ({
                ...prev,
                cols,
                rows,
                combatants: prev.combatants.filter(
                  (c) => c.col < cols && c.row < rows
                ),
                objects: prev.objects.filter(
                  (o) => o.col < cols && o.row < rows
                ),
              }));
              setSelectedId(null);
              setSelectedSquare(null);
            }}
          />
        )}

        <BoardCanvas
          encounter={displayedEncounter}
          viewRole={viewRole}
          visibleSquares={displayedVisibleSquares}
          toolMode={toolMode}
          selectedId={selectedId}
          selectedSquare={selectedSquare}
          showCoords={showCoords}
          showLabels={showLabels}
          showGmSecrets={showGmSecrets}
          muted={muted}
          canUndo={history.length > 0}
          canRedo={redoStack.length > 0}
          onChangeToolMode={setToolMode}
          onToggleFogEnabled={() => {
            updateActiveMap(
              (prev) => ({
                ...prev,
                fog: { ...prev.fog, enabled: !prev.fog.enabled },
              }),
              true,
              true
            );
          }}
          onToggleCoords={() => setShowCoords((v) => !v)}
          onToggleLabels={() => setShowLabels((v) => !v)}
          onToggleGmSecrets={() => setShowGmSecrets((v) => !v)}
          onToggleMuted={() => setMuted((v) => !v)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onClearPieces={() => {
            if (
              dmEncounter.combatants.length === 0 &&
              dmEncounter.objects.length === 0
            ) {
              return;
            }
            updateActiveMap((prev) => ({
              ...prev,
              combatants: [],
              objects: [],
            }));
            setSelectedId(null);
            playTabletopSound('erase', muted);
          }}
          onSquareAction={handleSquareAction}
          onMoveEntity={handleMoveEntity}
          onSelectEntity={(id, col, row) => {
            setSelectedId(id);
            setSelectedSquare({ col, row });
            if (id && viewRole === 'dm') setInspectorTab('inspector');
          }}
          onRenameEntity={handleRenameEntity}
        />

        {viewRole === 'dm' ? (
          <RightInspector
            activeTab={inspectorTab}
            campaign={campaign}
            campaignIndex={campaignIndex}
            storageBackend={storageBackend}
            storageName={storageName}
            missingEnvVars={missingEnvVars}
            storageStatusError={storageStatusError}
            workspace={workspace}
            encounter={dmEncounter}
            selectedId={selectedId}
            selectedSquare={selectedSquare}
            exportConfig={exportConfig}
            isExporting={isExporting}
            autoSyncPlayer={autoSyncPlayer}
            storageReport={storageReport}
            dmPasswordSet={dmPasswordSet}
            onChangeTab={setInspectorTab}
            onOpenWorkspaceModal={() => setShowWorkspaceModal(true)}
            onRecheckUpstash={recheckUpstashConnection}
            onLogoutWorkspace={handleLogoutWorkspace}
            onUploadLocalCampaignsToWorkspace={() =>
              void handleUploadLocalCampaignsToWorkspace()
            }
            onSelectCampaign={handleSelectCampaign}
            onCreateNewCampaign={handleCreateNewCampaign}
            onDeleteCampaign={handleDeleteCampaign}
            onUpdateCampaignName={(name) =>
              setCampaign((prev) => ({
                ...prev,
                name,
                updatedAt: new Date().toISOString(),
              }))
            }
            onSelectCampaignMap={(mapId) => {
              setCampaign((prev) => ({ ...prev, activeMapId: mapId }));
              if (storageBackend === 'upstash-redis' && workspace) {
                void updateWorkspaceSessionPosition(
                  { activeCampaignId: campaign.id, activeMapId: mapId },
                  workspaceToken
                );
              }
              setHistory([]);
              setRedoStack([]);
              setSelectedId(null);
              setSelectedSquare(null);
            }}
            onAddCampaignMap={() => {
              const blank = normalizeEncounter({
                ...structuredClone(ENCOUNTER_PRESETS[4].state),
                id: makeId('map'),
                title: `Encounter ${campaign.maps.length + 1}`,
              });
              setCampaign((prev) => ({
                ...prev,
                updatedAt: new Date().toISOString(),
                activeMapId: blank.id,
                maps: [...prev.maps, blank],
              }));
              setHistory([]);
              setRedoStack([]);
              setSelectedId(null);
              setSelectedSquare(null);
            }}
            onAddExampleMap={handleAddExampleMap}
            onDuplicateCampaignMap={() => {
              const copy = normalizeEncounter({
                ...structuredClone(dmEncounter),
                id: makeId('map'),
                title: `${dmEncounter.title} (Copy)`,
              });
              setCampaign((prev) => ({
                ...prev,
                updatedAt: new Date().toISOString(),
                activeMapId: copy.id,
                maps: [...prev.maps, copy],
              }));
              setSelectedId(null);
              showNotice(`Duplicated "${dmEncounter.title}".`);
            }}
            onDeleteCampaignMap={(mapId) => {
              if (campaign.maps.length <= 1) return;
              setCampaign((prev) => {
                const remaining = prev.maps.filter((m) => m.id !== mapId);
                return {
                  ...prev,
                  updatedAt: new Date().toISOString(),
                  activeMapId:
                    prev.activeMapId === mapId
                      ? remaining[0].id
                      : prev.activeMapId,
                  maps: remaining,
                };
              });
              setSelectedId(null);
            }}
            onExportCampaignJson={() => {
              exportCampaignJson(campaign);
              showNotice('Saved full DM Campaign JSON.');
            }}
            onImportCampaignJson={handleImportCampaignJson}
            onToggleAutoSyncPlayer={() => setAutoSyncPlayer((v) => !v)}
            onPushPlayerSync={async () => {
              const snap = buildPlayerSnapshot(
                campaign.id,
                campaign.name,
                dmEncounter,
                dmVisibleSquares,
                workspace?.id
              );
              publishPlayerSnapshot(campaign.id, snap, true);
              setSyncedSnapshot(snap);
              if (storageBackend === 'upstash-redis' && workspace) {
                await publishRemotePlayerSnapshotNow(
                  campaign.id,
                  snap,
                  dmTokens[campaign.id],
                  workspaceToken
                );
                showNotice('Pushed map & Fog of War to Upstash Redis.');
              } else {
                showNotice('Pushed map & Fog of War to Player Storage.');
              }
            }}
            onCopyPlayerLink={handleCopyPlayerLink}
            onVerifyStorage={async () => {
              const snap = buildPlayerSnapshot(
                campaign.id,
                campaign.name,
                dmEncounter,
                dmVisibleSquares,
                workspace?.id
              );
              const res = await verifyStorageIntegrity(campaign, snap, {
                upstashConfigured:
                  storageBackend === 'upstash-redis' && Boolean(workspace),
                workspaceId: workspace?.id,
                dmToken: dmTokens[campaign.id],
                wsToken: workspaceToken,
              });
              const dmKb = (
                (res.remoteDmBytes ?? res.dmBytes) / 1024
              ).toFixed(1);
              const plKb = (
                (res.remotePlayerBytes ?? res.playerBytes) / 1024
              ).toFixed(1);
              const tag =
                res.backend === 'upstash-redis'
                  ? 'Upstash Hash (Option 5)'
                  : 'Local Keyed';
              const savedPct =
                res.backend === 'upstash-redis' &&
                res.remoteDmBytes &&
                res.dmBytes > 0
                  ? Math.max(
                      0,
                      Math.round((1 - res.remoteDmBytes / res.dmBytes) * 100)
                    )
                  : null;
              setStorageReport(
                res.dmVerified && res.playerVerified
                  ? `${tag} · DM ${dmKb} KB${savedPct !== null ? ` (-${savedPct}%)` : ''} · Player ${plKb} KB · ${res.roundTripMs} ms`
                  : 'Storage verification failed'
              );
            }}
            onSetDmPassword={async (pwd) => {
              if (storageBackend === 'upstash-redis' && workspace) {
                const res = await setRemoteCampaignAuth(
                  campaign.id,
                  pwd,
                  dmTokens[campaign.id],
                  workspaceToken
                );
                if (!res.ok || !res.token) {
                  showNotice(res.error ?? 'Could not save Upstash DM password.');
                  return;
                }
                const nextToken = res.token;
                setDmTokens((prev) => ({ ...prev, [campaign.id]: nextToken }));
              } else {
                await setLocalDmPassword(campaign.id, pwd);
              }
              setDmPasswordSet(true);
              setDmLocked(false);
              showNotice('DM password saved for this campaign.');
            }}
            onLockDmView={() => {
              setDmTokens((prev) => {
                const next = { ...prev };
                delete next[campaign.id];
                return next;
              });
              setLocalDmLockedState(campaign.id, true);
              setDmLocked(true);
              setSelectedId(null);
            }}
            onRemoveDmPassword={async () => {
              if (storageBackend === 'upstash-redis' && workspace) {
                const res = await removeRemoteCampaignAuth(
                  campaign.id,
                  dmTokens[campaign.id],
                  workspaceToken
                );
                if (!res.ok) {
                  showNotice(res.error ?? 'Could not remove DM password.');
                  return;
                }
              }
              clearLocalDmPassword(campaign.id);
              setDmPasswordSet(false);
              setDmLocked(false);
              showNotice('DM password removed.');
            }}
            onUpdateTitle={(title) =>
              updateActiveMap((prev) => ({ ...prev, title }), false, false)
            }
            onUpdateFogSettings={(patch) =>
              updateActiveMap(
                (prev) => ({
                  ...prev,
                  fog: { ...prev.fog, ...patch },
                }),
                true,
                true
              )
            }
            onResetFog={() => {
              updateActiveMap(
                (prev) => {
                  const vis = computeVisibleSquares(prev);
                  const fresh: Record<string, boolean> = {};
                  vis.forEach((k) => {
                    fresh[k] = true;
                  });
                  return { ...prev, exploredSquares: fresh };
                },
                true,
                false
              );
              showNotice('Fog reset to current party sightlines.');
            }}
            onRevealAllFog={() => {
              updateActiveMap(
                (prev) => {
                  const all: Record<string, boolean> = {};
                  for (let r = 0; r < prev.rows; r++) {
                    for (let c = 0; c < prev.cols; c++) {
                      all[squareKey(c, r)] = true;
                    }
                  }
                  return { ...prev, exploredSquares: all };
                },
                true,
                false
              );
              showNotice('Revealed entire board.');
            }}
            onUpdateCombatant={(id, patch) => {
              const affectsVision =
                patch.visionFt !== undefined || patch.faction !== undefined;
              updateActiveMap(
                (prev) => ({
                  ...prev,
                  combatants: prev.combatants.map((c) =>
                    c.id === id ? { ...c, ...patch } : c
                  ),
                }),
                false,
                affectsVision
              );
            }}
            onDeleteCombatant={(id) => {
              updateActiveMap((prev) => ({
                ...prev,
                combatants: prev.combatants.filter((c) => c.id !== id),
              }));
              if (selectedId === id) setSelectedId(null);
              playTabletopSound('erase', muted);
            }}
            onUpdateObject={(id, patch) => {
              updateActiveMap(
                (prev) => ({
                  ...prev,
                  objects: prev.objects.map((o) =>
                    o.id === id ? { ...o, ...patch } : o
                  ),
                }),
                false,
                false
              );
            }}
            onDeleteObject={(id) => {
              updateActiveMap((prev) => ({
                ...prev,
                objects: prev.objects.filter((o) => o.id !== id),
              }));
              if (selectedId === id) setSelectedId(null);
              playTabletopSound('erase', muted);
            }}
            onSelectEntity={(id, col, row) => {
              setSelectedId(id);
              setSelectedSquare({ col, row });
              setToolMode('select');
              setInspectorTab('inspector');
            }}
            onRenameEntity={handleRenameEntity}
            onChangeExportConfig={(patch) =>
              setExportConfig((prev) => ({ ...prev, ...patch }))
            }
            onDownloadPng={handleDownloadPng}
            onDownloadSvg={handleDownloadSvg}
            onExportJson={() => {
              exportEncounterJson(dmEncounter);
              showNotice('Saved encounter map JSON.');
            }}
            onImportJson={handleImportMapJson}
          />
        ) : (
          <PlayerSidebar
            campaignName={activePlayerSnapshot.campaignName}
            encounter={displayedEncounter}
            visibleSquares={displayedVisibleSquares}
            selectedId={selectedId}
            isRemoteShare={Boolean(remoteSnapshot)}
            lastSyncedAt={activePlayerSnapshot.updatedAt}
            onSelectEntity={(id, col, row) => {
              setSelectedId(id);
              setSelectedSquare({ col, row });
            }}
            onSwitchToDm={
              remoteSnapshot
                ? undefined
                : () => {
                    if (dmPasswordSet && !dmTokens[campaign.id]) {
                      setLocalDmLockedState(campaign.id, true);
                      setDmLocked(true);
                    }
                    setViewRole('dm');
                    setSelectedId(null);
                  }
            }
          />
        )}
          </>
        )}

        {/* Non-blocking Export / Sync Toast */}
        {notice && (
          <div
            role="status"
            className="fixed bottom-12 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-[#1E2533] border border-amber-500/50 text-xs font-medium text-amber-100 shadow-lg pointer-events-none z-50"
          >
            {notice}
          </div>
        )}

        {showWorkspaceModal && (
          <WorkspaceModal
            currentWorkspaceId={workspace?.id ?? null}
            upstashConfigured={storageBackend === 'upstash-redis'}
            missingEnvVars={missingEnvVars}
            storageStatusError={storageStatusError}
            localCampaignCount={loadAllLocalDmCampaigns().length}
            onRecheckConnection={recheckUpstashConnection}
            onConnect={handleConnectWorkspace}
            onClose={() => setShowWorkspaceModal(false)}
          />
        )}
      </div>

      {/* Hidden Pixel-Aligned VTT Export SVG */}
      <div
        aria-hidden="true"
        className="fixed -left-[99999px] top-0 pointer-events-none"
      >
        <ExportBoardSvg
          svgRef={exportSvgRef}
          encounter={displayedEncounter}
          config={effectiveExportConfig}
        />
      </div>
    </div>
  );
}
