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
import {
  CHECKER_CATALOG,
  CHESS_CATALOG,
  ENCOUNTER_PRESETS,
} from './data/presets';
import {
  BoardTheme,
  CampaignData,
  CheckerKind,
  CheckerObject,
  ChessRank,
  CombatantToken,
  EncounterState,
  ExportConfig,
  Faction,
  FogSettings,
  PlayerSnapshot,
  TerrainType,
  ToolMode,
  ViewRole,
  squareKey,
} from './types/map';
import {
  buildPlayerSnapshot,
  decodePlayerShareHash,
  encodePlayerShareUrl,
  exportCampaignJson,
  flushPendingStorage,
  loadDmCampaign,
  loadPlayerSnapshot,
  publishPlayerSnapshot,
  sanitizeEncounterForPlayer,
  saveDmCampaign,
  subscribePlayerSync,
  verifyStorageIntegrity,
} from './utils/campaignStorage';
import {
  clearDmPassword,
  hasDmPassword,
  isDmLocked,
  setDmLockedState,
  setDmPassword,
  verifyDmPassword,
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

function loadInitialCampaign(): CampaignData {
  const stored = loadDmCampaign();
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
    id: 'default-campaign',
    name: 'Shattered Bastion Campaign',
    updatedAt: new Date().toISOString(),
    activeMapId: initialMaps[0].id,
    maps: initialMaps,
  };
}

function detectInitialMode(): {
  role: ViewRole;
  remoteSnapshot: PlayerSnapshot | null;
} {
  if (typeof window === 'undefined') {
    return { role: 'dm', remoteSnapshot: null };
  }
  const hashSnap = decodePlayerShareHash();
  if (hashSnap) {
    return { role: 'player', remoteSnapshot: hashSnap };
  }
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'player') {
    return { role: 'player', remoteSnapshot: null };
  }
  return { role: 'dm', remoteSnapshot: null };
}

export default function App() {
  const initialMode = useMemo(() => detectInitialMode(), []);
  const [viewRole, setViewRole] = useState<ViewRole>(initialMode.role);
  const [remoteSnapshot, setRemoteSnapshot] = useState<PlayerSnapshot | null>(
    initialMode.remoteSnapshot
  );
  const [syncedSnapshot, setSyncedSnapshot] = useState<PlayerSnapshot | null>(() =>
    loadPlayerSnapshot()
  );

  const [campaign, setCampaign] = useState<CampaignData>(loadInitialCampaign);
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
    hasDmPassword()
  );
  const [dmLocked, setDmLocked] = useState<boolean>(() => isDmLocked());

  const exportSvgRef = useRef<SVGSVGElement | null>(null);
  const dragStrokeSnapshotRef = useRef<boolean>(false);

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

  // Debounced DM campaign storage save
  useEffect(() => {
    if (remoteSnapshot) return;
    saveDmCampaign(campaign);
  }, [campaign, remoteSnapshot]);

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

  // Immediate sub-millisecond BroadcastChannel push + debounced Player snapshot save
  useEffect(() => {
    if (remoteSnapshot || !autoSyncPlayer || viewRole !== 'dm') return;
    const snap = buildPlayerSnapshot(
      campaign.name,
      dmEncounter,
      dmVisibleSquares
    );
    publishPlayerSnapshot(snap);
  }, [
    autoSyncPlayer,
    campaign.name,
    dmEncounter,
    dmVisibleSquares,
    remoteSnapshot,
    viewRole,
  ]);

  // Listen for cross-tab Player updates only when in Player View
  useEffect(() => {
    if (remoteSnapshot || viewRole !== 'player') return;
    return subscribePlayerSync((snap) => {
      setSyncedSnapshot(snap);
    });
  }, [remoteSnapshot, viewRole]);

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
      setCampaign({
        id: parsed.id || makeId('camp'),
        name: parsed.name || 'Imported Campaign',
        updatedAt: new Date().toISOString(),
        activeMapId:
          normalizedMaps.find((m) => m.id === parsed.activeMapId)?.id ??
          normalizedMaps[0].id,
        maps: normalizedMaps,
      });
      setHistory([]);
      setRedoStack([]);
      setSelectedId(null);
      setSelectedSquare(null);
      showNotice(`Restored campaign "${parsed.name}".`);
    } catch {
      showNotice('Could not parse campaign JSON file.');
    }
  };

  const handleCopyPlayerLink = async () => {
    const snap = buildPlayerSnapshot(campaign.name, dmEncounter);
    publishPlayerSnapshot(snap);
    const url = encodePlayerShareUrl(snap);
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
                    campaign.name,
                    dmEncounter,
                    dmVisibleSquares
                  );
                  publishPlayerSnapshot(snap, true);
                  setSyncedSnapshot(snap);
                  if (dmPasswordSet) {
                    setDmLockedState(true);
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
            onUnlock={async (pwd) => {
              const ok = await verifyDmPassword(pwd);
              if (ok) {
                setDmLockedState(false);
                setDmLocked(false);
              }
              return ok;
            }}
            onSwitchToPlayerView={() => {
              const snap = buildPlayerSnapshot(
                campaign.name,
                dmEncounter,
                dmVisibleSquares
              );
              publishPlayerSnapshot(snap, true);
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
            encounter={dmEncounter}
            selectedId={selectedId}
            selectedSquare={selectedSquare}
            exportConfig={exportConfig}
            isExporting={isExporting}
            autoSyncPlayer={autoSyncPlayer}
            storageReport={storageReport}
            dmPasswordSet={dmPasswordSet}
            onChangeTab={setInspectorTab}
            onUpdateCampaignName={(name) =>
              setCampaign((prev) => ({
                ...prev,
                name,
                updatedAt: new Date().toISOString(),
              }))
            }
            onSelectCampaignMap={(mapId) => {
              setCampaign((prev) => ({ ...prev, activeMapId: mapId }));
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
            onPushPlayerSync={() => {
              const snap = buildPlayerSnapshot(
                campaign.name,
                dmEncounter,
                dmVisibleSquares
              );
              publishPlayerSnapshot(snap, true);
              setSyncedSnapshot(snap);
              showNotice('Pushed map & Fog of War to Player Storage.');
            }}
            onCopyPlayerLink={handleCopyPlayerLink}
            onVerifyStorage={() => {
              const snap = buildPlayerSnapshot(
                campaign.name,
                dmEncounter,
                dmVisibleSquares
              );
              const res = verifyStorageIntegrity(campaign, snap);
              const dmKb = (res.dmBytes / 1024).toFixed(1);
              const plKb = (res.playerBytes / 1024).toFixed(1);
              setStorageReport(
                res.dmVerified && res.playerVerified
                  ? `Verified · DM ${dmKb} KB · Player ${plKb} KB · ${res.roundTripMs} ms`
                  : 'Storage verification failed'
              );
            }}
            onSetDmPassword={async (pwd) => {
              await setDmPassword(pwd);
              setDmPasswordSet(true);
              setDmLocked(false);
              showNotice('DM password saved.');
            }}
            onLockDmView={() => {
              setDmLockedState(true);
              setDmLocked(true);
              setSelectedId(null);
            }}
            onRemoveDmPassword={() => {
              clearDmPassword();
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
                    if (dmPasswordSet) {
                      setDmLockedState(true);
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
