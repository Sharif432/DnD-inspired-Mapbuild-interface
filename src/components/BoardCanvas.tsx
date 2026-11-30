import React, { useCallback, useRef, useState } from 'react';
import { BOARD_THEMES, TERRAIN_CATALOG } from '../data/presets';
import {
  EncounterState,
  ToolMode,
  ViewRole,
  formatCoord,
  squareKey,
} from '../types/map';
import { getSquareFogState } from '../utils/fogOfWar';
import {
  CheckerTokenSvg,
  ChessTokenSvg,
  TerrainCellSvg,
} from './TopDownPieces';
import {
  Check,
  CloudFog,
  Eraser,
  Eye,
  EyeOff,
  MousePointer,
  Redo2,
  Ruler,
  Sparkles,
  Tag,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface BoardCanvasProps {
  encounter: EncounterState;
  viewRole: ViewRole;
  visibleSquares: Set<string>;
  toolMode: ToolMode;
  selectedId: string | null;
  selectedSquare: { col: number; row: number } | null;
  showCoords: boolean;
  showLabels: boolean;
  showGmSecrets: boolean;
  muted: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onChangeToolMode: (mode: ToolMode) => void;
  onToggleFogEnabled: () => void;
  onToggleCoords: () => void;
  onToggleLabels: () => void;
  onToggleGmSecrets: () => void;
  onToggleMuted: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearPieces: () => void;
  onSquareAction: (col: number, row: number, isDrag: boolean) => void;
  onMoveEntity: (
    entityId: string,
    targetCol: number,
    targetRow: number
  ) => void;
  onSelectEntity: (id: string | null, col: number, row: number) => void;
  onRenameEntity: (id: string, newName: string) => void;
}

export const BoardCanvas: React.FC<BoardCanvasProps> = ({
  encounter,
  viewRole,
  visibleSquares,
  toolMode,
  selectedId,
  selectedSquare,
  showCoords,
  showLabels,
  showGmSecrets,
  muted,
  canUndo,
  canRedo,
  onChangeToolMode,
  onToggleFogEnabled,
  onToggleCoords,
  onToggleLabels,
  onToggleGmSecrets,
  onToggleMuted,
  onUndo,
  onRedo,
  onClearPieces,
  onSquareAction,
  onMoveEntity,
  onSelectEntity,
  onRenameEntity,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredSquare, setHoveredSquare] = useState<{
    col: number;
    row: number;
  } | null>(null);
  const [isPointerDown, setIsPointerDown] = useState(false);
  const [draggingEntityId, setDraggingEntityId] = useState<string | null>(null);
  const [measureOrigin, setMeasureOrigin] = useState<{
    col: number;
    row: number;
  } | null>(null);
  const [measureTarget, setMeasureTarget] = useState<{
    col: number;
    row: number;
  } | null>(null);
  const [quickRename, setQuickRename] = useState<{
    id: string;
    value: string;
    coord: string;
  } | null>(null);

  const isPlayerView = viewRole === 'player';
  const effectiveToolMode: ToolMode = isPlayerView
    ? toolMode === 'measure'
      ? 'measure'
      : 'select'
    : toolMode;

  const theme = BOARD_THEMES[encounter.theme];
  const sq = 100;
  const margin = showCoords ? 42 : 0;
  const boardW = encounter.cols * sq;
  const boardH = encounter.rows * sq;
  const totalW = boardW + margin * 2;
  const totalH = boardH + margin * 2;
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  const getSquareFromEvent = useCallback(
    (e: React.PointerEvent<SVGSVGElement>): { col: number; row: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      const scaleX = totalW / rect.width;
      const scaleY = totalH / rect.height;
      const svgX = (e.clientX - rect.left) * scaleX - margin;
      const svgY = (e.clientY - rect.top) * scaleY - margin;

      const col = Math.floor(svgX / sq);
      const row = Math.floor(svgY / sq);
      if (col < 0 || col >= encounter.cols || row < 0 || row >= encounter.rows) {
        return null;
      }
      return { col, row };
    },
    [encounter.cols, encounter.rows, margin, totalH, totalW]
  );

  const findEntityAt = useCallback(
    (col: number, row: number): string | null => {
      const combatant = encounter.combatants.find(
        (c) => c.col === col && c.row === row
      );
      if (combatant) {
        if (isPlayerView) {
          const fog = getSquareFogState(col, row, encounter, visibleSquares);
          if (combatant.faction !== 'ally' && fog !== 'visible') return null;
          if (fog === 'hidden') return null;
        }
        return combatant.id;
      }
      const obj = encounter.objects.find(
        (o) =>
          o.col === col &&
          o.row === row &&
          (!isPlayerView && showGmSecrets ? true : !o.hiddenFromPlayers)
      );
      if (obj && isPlayerView) {
        const fog = getSquareFogState(col, row, encounter, visibleSquares);
        if (fog === 'hidden') return null;
      }
      return obj ? obj.id : null;
    },
    [encounter, isPlayerView, showGmSecrets, visibleSquares]
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const cell = getSquareFromEvent(e);
    if (!cell) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPointerDown(true);

    if (effectiveToolMode === 'measure') {
      setMeasureOrigin(cell);
      setMeasureTarget(cell);
      return;
    }

    if (effectiveToolMode === 'select') {
      const entityId = findEntityAt(cell.col, cell.row);
      onSelectEntity(entityId, cell.col, cell.row);
      if (entityId && !isPlayerView) {
        setDraggingEntityId(entityId);
      }
      return;
    }

    if (!isPlayerView) {
      onSquareAction(cell.col, cell.row, false);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const cell = getSquareFromEvent(e);
    setHoveredSquare(cell);
    if (!cell || !isPointerDown) return;

    if (effectiveToolMode === 'measure') {
      setMeasureTarget(cell);
      return;
    }

    if (
      !isPlayerView &&
      (effectiveToolMode === 'paint_terrain' ||
        effectiveToolMode === 'erase' ||
        effectiveToolMode === 'fog_reveal' ||
        effectiveToolMode === 'fog_hide')
    ) {
      onSquareAction(cell.col, cell.row, true);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const cell = getSquareFromEvent(e);

    if (!isPlayerView && effectiveToolMode === 'select' && draggingEntityId && cell) {
      onMoveEntity(draggingEntityId, cell.col, cell.row);
    }

    setIsPointerDown(false);
    setDraggingEntityId(null);
  };

  const handleDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isPlayerView) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = totalW / rect.width;
    const scaleY = totalH / rect.height;
    const col = Math.floor(((e.clientX - rect.left) * scaleX - margin) / sq);
    const row = Math.floor(((e.clientY - rect.top) * scaleY - margin) / sq);
    if (col < 0 || col >= encounter.cols || row < 0 || row >= encounter.rows) return;

    const combatant = encounter.combatants.find((c) => c.col === col && c.row === row);
    if (combatant) {
      setQuickRename({
        id: combatant.id,
        value: combatant.name,
        coord: formatCoord(col, row),
      });
      return;
    }
    const obj = encounter.objects.find((o) => o.col === col && o.row === row);
    if (obj) {
      setQuickRename({
        id: obj.id,
        value: obj.name,
        coord: formatCoord(col, row),
      });
    }
  };

  const visibleObjects = encounter.objects.filter((o) => {
    if (isPlayerView || !showGmSecrets) {
      if (o.hiddenFromPlayers) return false;
    }
    if (isPlayerView && encounter.fog.enabled) {
      const state = getSquareFogState(o.col, o.row, encounter, visibleSquares);
      return state !== 'hidden';
    }
    return true;
  });

  const visibleCombatants = encounter.combatants.filter((c) => {
    if (!isPlayerView || !encounter.fog.enabled) return true;
    const state = getSquareFogState(c.col, c.row, encounter, visibleSquares);
    if (c.faction === 'ally') return state !== 'hidden';
    return state === 'visible';
  });

  // Measure calculation (5e D&D grid rule: 1 diagonal = 5 ft)
  let measureDistFt = 0;
  let measureSquares = 0;
  if (measureOrigin && measureTarget) {
    const dx = Math.abs(measureTarget.col - measureOrigin.col);
    const dy = Math.abs(measureTarget.row - measureOrigin.row);
    measureSquares = Math.max(dx, dy);
    measureDistFt = measureSquares * 5;
  }

  const hoveredFogState =
    hoveredSquare && encounter.fog.enabled
      ? getSquareFogState(hoveredSquare.col, hoveredSquare.row, encounter, visibleSquares)
      : 'visible';

  const hoveredTerrainId = hoveredSquare
    ? encounter.terrain[squareKey(hoveredSquare.col, hoveredSquare.row)] ?? 'clear'
    : null;
  const hoveredTerrainName =
    hoveredFogState === 'hidden' && isPlayerView
      ? 'Unexplored Fog'
      : hoveredTerrainId
      ? TERRAIN_CATALOG.find((t) => t.id === hoveredTerrainId)?.name ?? 'Clear Floor'
      : null;

  const selectedCombatant = encounter.combatants.find((c) => c.id === selectedId) ?? null;

  return (
    <main className="flex-1 min-w-0 flex flex-col h-full bg-[#11151C] overflow-hidden relative">
      {/* Compact Workspace Toolbar */}
      <div className="px-4 py-2.5 border-b border-[#252D3D] bg-[#151A24] flex items-center justify-between gap-4 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          {!isPlayerView && (
            <button
              type="button"
              onClick={() => onChangeToolMode('select')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveToolMode === 'select'
                  ? 'bg-amber-500 text-[#11151C]'
                  : 'bg-[#1E2533] text-[#CBD5E1] hover:bg-[#273042]'
              }`}
            >
              <MousePointer className="w-3.5 h-3.5" />
              <span>Select / Move</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setMeasureOrigin(null);
              setMeasureTarget(null);
              onChangeToolMode(
                isPlayerView && effectiveToolMode === 'measure' ? 'select' : 'measure'
              );
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              effectiveToolMode === 'measure'
                ? 'bg-amber-500 text-[#11151C]'
                : 'bg-[#1E2533] text-[#CBD5E1] hover:bg-[#273042]'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>Measure 5ft</span>
          </button>

          {!isPlayerView && (
            <>
              <button
                type="button"
                onClick={() => onChangeToolMode('fog_reveal')}
                title="Paint to reveal Fog of War manually"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveToolMode === 'fog_reveal'
                    ? 'bg-sky-500 text-[#11151C]'
                    : 'bg-[#1E2533] text-[#CBD5E1] hover:bg-[#273042]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Reveal Fog</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeToolMode('fog_hide')}
                title="Paint to hide explored squares back under fog"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveToolMode === 'fog_hide'
                    ? 'bg-slate-400 text-[#11151C]'
                    : 'bg-[#1E2533] text-[#CBD5E1] hover:bg-[#273042]'
                }`}
              >
                <CloudFog className="w-3.5 h-3.5" />
                <span>Hide Fog</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeToolMode('erase')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveToolMode === 'erase'
                    ? 'bg-red-500 text-white'
                    : 'bg-[#1E2533] text-[#CBD5E1] hover:bg-[#273042]'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Erase</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isPlayerView && (
            <button
              type="button"
              onClick={onToggleFogEnabled}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                encounter.fog.enabled
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-200'
                  : 'bg-transparent border-[#252D3D] text-[#8A94A6] hover:text-white'
              }`}
            >
              <CloudFog className="w-3.5 h-3.5" />
              <span>{encounter.fog.enabled ? 'Fog ON' : 'Fog OFF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleCoords}
            className={`px-2.5 py-1.5 rounded-md text-xs font-mono transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
              showCoords
                ? 'bg-[#232C3D] border-[#3B4863] text-white'
                : 'bg-transparent border-[#252D3D] text-[#8A94A6] hover:text-white'
            }`}
          >
            A1–Z
          </button>

          <button
            type="button"
            onClick={onToggleLabels}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
              showLabels
                ? 'bg-[#232C3D] border-[#3B4863] text-white'
                : 'bg-transparent border-[#252D3D] text-[#8A94A6] hover:text-white'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Labels</span>
          </button>

          {!isPlayerView && (
            <>
              <button
                type="button"
                onClick={onToggleGmSecrets}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                  showGmSecrets
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                    : 'bg-transparent border-[#252D3D] text-[#8A94A6] hover:text-white'
                }`}
              >
                {showGmSecrets ? (
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span>{showGmSecrets ? 'GM Secrets' : 'Hide Traps'}</span>
              </button>

              <div className="w-px h-5 bg-[#272F3F] mx-1" />

              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                className="p-1.5 rounded-md text-[#CBD5E1] hover:bg-[#232B3B] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                title="Redo (Ctrl+Y)"
                className="p-1.5 rounded-md text-[#CBD5E1] hover:bg-[#232B3B] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <Redo2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onToggleMuted}
                title={muted ? 'Unmute tabletop sounds' : 'Mute tabletop sounds'}
                className="p-1.5 rounded-md text-[#CBD5E1] hover:bg-[#232B3B] transition-colors cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-[#64748B]" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={onClearPieces}
                title="Remove all pieces & objects"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#94A3B8] hover:text-red-300 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Quick Inline Rename Bar (triggered on double-clicking any chess piece or checker) */}
      {quickRename && !isPlayerView && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRenameEntity(quickRename.id, quickRename.value.trim() || 'Unnamed');
            setQuickRename(null);
          }}
          className="absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-lg bg-[#1A212E] border border-amber-500/70 shadow-xl"
        >
          <span className="font-mono text-xs text-amber-300">
            {quickRename.coord}
          </span>
          <input
            type="text"
            autoFocus
            value={quickRename.value}
            onChange={(e) =>
              setQuickRename((prev) =>
                prev ? { ...prev, value: e.target.value } : null
              )
            }
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuickRename(null);
            }}
            placeholder="Rename piece..."
            className="bg-[#10141C] border border-[#2D3648] rounded px-2.5 py-1 text-xs text-white focus:outline-none focus:border-amber-500 w-44"
          />
          <button
            type="submit"
            className="p-1.5 rounded bg-amber-500 text-[#11151C] hover:bg-amber-400 cursor-pointer"
            title="Save name"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setQuickRename(null)}
            className="p-1.5 rounded text-[#94A3B8] hover:text-white cursor-pointer"
            title="Cancel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {/* Main Center Tactical Chessboard Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-5 overflow-hidden relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${totalW} ${totalH}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          onPointerLeave={() => {
            setHoveredSquare(null);
            if (!isPointerDown) setDraggingEntityId(null);
          }}
          className="max-w-full max-h-full w-auto h-auto select-none touch-none rounded-lg shadow-[0_20px_60px_rgba(0,0,0,0.65)] border border-[#2C3446]"
          style={{
            cursor:
              effectiveToolMode === 'select'
                ? draggingEntityId
                  ? 'grabbing'
                  : 'default'
                : effectiveToolMode === 'measure'
                ? 'crosshair'
                : 'cell',
          }}
        >
          {/* Outer Board Frame */}
          <rect x="0" y="0" width={totalW} height={totalH} fill={theme.boardMargin} />

          {/* Coordinates */}
          {showCoords && (
            <g pointerEvents="none">
              {Array.from({ length: encounter.cols }).map((_, c) => (
                <React.Fragment key={`coord-c-${c}`}>
                  <text
                    x={margin + c * sq + sq / 2}
                    y={27}
                    textAnchor="middle"
                    fill={theme.coordInk}
                    fontSize="18"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {letters[c] ?? c + 1}
                  </text>
                  <text
                    x={margin + c * sq + sq / 2}
                    y={margin + boardH + 28}
                    textAnchor="middle"
                    fill={theme.coordInk}
                    fontSize="18"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {letters[c] ?? c + 1}
                  </text>
                </React.Fragment>
              ))}
              {Array.from({ length: encounter.rows }).map((_, r) => (
                <React.Fragment key={`coord-r-${r}`}>
                  <text
                    x={21}
                    y={margin + r * sq + sq / 2 + 6}
                    textAnchor="middle"
                    fill={theme.coordInk}
                    fontSize="18"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {r + 1}
                  </text>
                  <text
                    x={margin + boardW + 21}
                    y={margin + r * sq + sq / 2 + 6}
                    textAnchor="middle"
                    fill={theme.coordInk}
                    fontSize="18"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {r + 1}
                  </text>
                </React.Fragment>
              ))}
            </g>
          )}

          {/* Chessboard Grid & Layers */}
          <g transform={`translate(${margin}, ${margin})`}>
            {Array.from({ length: encounter.rows }).map((_, r) =>
              Array.from({ length: encounter.cols }).map((__, c) => {
                const isLight = (c + r) % 2 === 0;
                const terrain = encounter.terrain[squareKey(c, r)] ?? 'clear';
                const fogState = encounter.fog.enabled
                  ? getSquareFogState(c, r, encounter, visibleSquares)
                  : 'visible';
                const hideSquareCompletely = isPlayerView && fogState === 'hidden';
                const isHovered =
                  hoveredSquare?.col === c && hoveredSquare?.row === r;
                const isSelectedSq =
                  selectedSquare?.col === c && selectedSquare?.row === r;

                return (
                  <g key={`cell-${c}-${r}`}>
                    {hideSquareCompletely ? (
                      <rect
                        x={c * sq}
                        y={r * sq}
                        width={sq}
                        height={sq}
                        fill="#080B10"
                      />
                    ) : (
                      <>
                        <rect
                          x={c * sq}
                          y={r * sq}
                          width={sq}
                          height={sq}
                          fill={isLight ? theme.lightSquare : theme.darkSquare}
                        />
                        {terrain !== 'clear' && (
                          <TerrainCellSvg
                            type={terrain}
                            theme={theme}
                            x={c * sq}
                            y={r * sq}
                            size={sq}
                          />
                        )}
                      </>
                    )}
                    {isHovered && (
                      <rect
                        x={c * sq + 2}
                        y={r * sq + 2}
                        width={sq - 4}
                        height={sq - 4}
                        fill={
                          draggingEntityId
                            ? 'rgba(245, 158, 11, 0.22)'
                            : 'rgba(255, 255, 255, 0.12)'
                        }
                        stroke="rgba(245, 158, 11, 0.8)"
                        strokeWidth="2.5"
                        pointerEvents="none"
                      />
                    )}
                    {isSelectedSq && !selectedId && (
                      <rect
                        x={c * sq + 2}
                        y={r * sq + 2}
                        width={sq - 4}
                        height={sq - 4}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="3"
                        pointerEvents="none"
                      />
                    )}
                  </g>
                );
              })
            )}

            {/* Crisp Grid Lines */}
            <g stroke={theme.gridLine} strokeWidth="1.5" pointerEvents="none">
              {Array.from({ length: encounter.cols + 1 }).map((_, c) => (
                <line key={`v-${c}`} x1={c * sq} y1={0} x2={c * sq} y2={boardH} />
              ))}
              {Array.from({ length: encounter.rows + 1 }).map((_, r) => (
                <line key={`h-${r}`} x1={0} y1={r * sq} x2={boardW} y2={r * sq} />
              ))}
            </g>

            {/* Checker Objects */}
            {visibleObjects.map((obj) => (
              <CheckerTokenSvg
                key={obj.id}
                obj={obj}
                x={obj.col * sq}
                y={obj.row * sq}
                size={sq}
                selected={selectedId === obj.id}
                showLabel={showLabels}
              />
            ))}

            {/* Fog Shroud Overlay */}
            {encounter.fog.enabled && (
              <g pointerEvents="none">
                {Array.from({ length: encounter.rows }).map((_, r) =>
                  Array.from({ length: encounter.cols }).map((__, c) => {
                    const fogState = getSquareFogState(c, r, encounter, visibleSquares);
                    if (fogState === 'visible') return null;

                    if (isPlayerView) {
                      if (fogState === 'explored') {
                        return (
                          <rect
                            key={`fog-${c}-${r}`}
                            x={c * sq}
                            y={r * sq}
                            width={sq}
                            height={sq}
                            fill="rgba(8, 11, 16, 0.62)"
                          />
                        );
                      }
                      // Unexplored opaque fog subtle pattern
                      return (
                        <g key={`fog-${c}-${r}`}>
                          <rect
                            x={c * sq}
                            y={r * sq}
                            width={sq}
                            height={sq}
                            fill="#080B10"
                          />
                          <path
                            d={`M${c * sq + 20} ${r * sq + 80} L${c * sq + 80} ${r * sq + 20}`}
                            stroke="rgba(148, 163, 184, 0.06)"
                            strokeWidth="2"
                          />
                        </g>
                      );
                    }

                    // DM View translucent fog overlay so DM sees full board + visibility boundary
                    return (
                      <g key={`dm-fog-${c}-${r}`}>
                        <rect
                          x={c * sq}
                          y={r * sq}
                          width={sq}
                          height={sq}
                          fill={
                            fogState === 'hidden'
                              ? 'rgba(8, 11, 16, 0.52)'
                              : 'rgba(8, 11, 16, 0.24)'
                          }
                        />
                        {fogState === 'hidden' && (
                          <path
                            d={`M${c * sq + 18} ${r * sq + 82} L${c * sq + 82} ${r * sq + 18}`}
                            stroke="rgba(148, 163, 184, 0.14)"
                            strokeWidth="1.5"
                            strokeDasharray="4 4"
                          />
                        )}
                      </g>
                    );
                  })
                )}
              </g>
            )}

            {/* Selected Ally Vision Radius Preview in DM View */}
            {!isPlayerView &&
              encounter.fog.enabled &&
              selectedCombatant &&
              selectedCombatant.faction === 'ally' &&
              (selectedCombatant.visionFt ?? 30) > 0 && (
                <circle
                  cx={selectedCombatant.col * sq + sq / 2}
                  cy={selectedCombatant.row * sq + sq / 2}
                  r={((selectedCombatant.visionFt ?? 30) / 5 + 0.5) * sq}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                  strokeDasharray="10 6"
                  opacity="0.7"
                  pointerEvents="none"
                />
              )}

            {/* Chess Combatant Markers */}
            {visibleCombatants.map((token) => (
              <ChessTokenSvg
                key={token.id}
                token={token}
                x={token.col * sq}
                y={token.row * sq}
                size={sq}
                selected={selectedId === token.id}
                showLabel={showLabels}
                showAura={!isPlayerView}
              />
            ))}

            {/* Tactical 5ft Distance Ruler Overlay */}
            {effectiveToolMode === 'measure' && measureOrigin && measureTarget && (
              <g pointerEvents="none">
                <circle
                  cx={measureOrigin.col * sq + sq / 2}
                  cy={measureOrigin.row * sq + sq / 2}
                  r="14"
                  fill="#F59E0B"
                  stroke="#11151C"
                  strokeWidth="3"
                />
                <line
                  x1={measureOrigin.col * sq + sq / 2}
                  y1={measureOrigin.row * sq + sq / 2}
                  x2={measureTarget.col * sq + sq / 2}
                  y2={measureTarget.row * sq + sq / 2}
                  stroke="#F59E0B"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray="10 8"
                />
                <circle
                  cx={measureTarget.col * sq + sq / 2}
                  cy={measureTarget.row * sq + sq / 2}
                  r="12"
                  fill="#F59E0B"
                  stroke="#11151C"
                  strokeWidth="3"
                />
                <g
                  transform={`translate(${
                    ((measureOrigin.col + measureTarget.col) / 2) * sq + sq / 2
                  }, ${
                    ((measureOrigin.row + measureTarget.row) / 2) * sq + sq / 2 - 22
                  })`}
                >
                  <rect
                    x="-54"
                    y="-16"
                    width="108"
                    height="28"
                    rx="5"
                    fill="#11151C"
                    stroke="#F59E0B"
                    strokeWidth="2"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#FEF3C7"
                    fontSize="15"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {measureDistFt} ft ({measureSquares} sq)
                  </text>
                </g>
              </g>
            )}
          </g>
        </svg>
      </div>

      {/* Clean Unboxed Status Readout Strip */}
      <div className="px-4 py-2 border-t border-[#252D3D] bg-[#151A24] flex items-center justify-between text-xs text-[#94A3B8] tabular-nums">
        <div className="flex items-center gap-2.5 truncate">
          {hoveredSquare ? (
            <>
              <span className="font-mono font-semibold text-[#F1F5F9]">
                {formatCoord(hoveredSquare.col, hoveredSquare.row)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{hoveredTerrainName}</span>
            </>
          ) : (
            <span>
              {isPlayerView
                ? 'Player View · Use Measure 5ft to plan movement'
                : 'Double-click any chess or checker piece to rename'}
            </span>
          )}
          {effectiveToolMode === 'measure' && measureOrigin && measureTarget && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-amber-300">
                Range: {measureDistFt} ft ({measureSquares} sq)
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px]">
          <span>{isPlayerView ? 'Player View' : 'DM Studio'}</span>
          <span aria-hidden="true">·</span>
          <span>
            {encounter.cols}×{encounter.rows} ({encounter.cols * 5}×{encounter.rows * 5} ft)
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {visibleCombatants.length} Combatants · {visibleObjects.length} Objects
          </span>
        </div>
      </div>
    </main>
  );
};
