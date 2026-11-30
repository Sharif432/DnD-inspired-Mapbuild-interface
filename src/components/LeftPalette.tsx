import React, { useState } from 'react';
import {
  BOARD_SIZES,
  BOARD_THEMES,
  CHECKER_CATALOG,
  CHESS_CATALOG,
  TERRAIN_CATALOG,
} from '../data/presets';
import {
  BoardTheme,
  CheckerCategory,
  CheckerKind,
  ChessRank,
  Faction,
  TerrainType,
  ToolMode,
} from '../types/map';
import {
  CheckerGlyph,
  ChessSilhouetteGlyph,
  TerrainCellSvg,
} from './TopDownPieces';
import { Eye, EyeOff } from 'lucide-react';

interface LeftPaletteProps {
  toolMode: ToolMode;
  selectedTerrain: TerrainType;
  selectedRank: ChessRank;
  selectedFaction: Faction;
  selectedCheckerKind: CheckerKind;
  placeCheckerHidden: boolean;
  boardTheme: BoardTheme;
  boardCols: number;
  boardRows: number;
  onSelectTerrain: (t: TerrainType) => void;
  onSelectCombatant: (rank: ChessRank, faction: Faction) => void;
  onSelectChecker: (kind: CheckerKind) => void;
  onTogglePlaceCheckerHidden: () => void;
  onChangeTheme: (theme: BoardTheme) => void;
  onChangeSize: (cols: number, rows: number) => void;
}

type PaletteTab = 'terrain' | 'chess' | 'checkers';

const CATEGORY_LABELS: Record<CheckerCategory, string> = {
  loot: 'Loot & Objectives',
  trap: 'Traps & Hazards',
  mechanism: 'Mechanisms',
  obstacle: 'Cover & Props',
};

export const LeftPalette: React.FC<LeftPaletteProps> = ({
  toolMode,
  selectedTerrain,
  selectedRank,
  selectedFaction,
  selectedCheckerKind,
  placeCheckerHidden,
  boardTheme,
  boardCols,
  boardRows,
  onSelectTerrain,
  onSelectCombatant,
  onSelectChecker,
  onTogglePlaceCheckerHidden,
  onChangeTheme,
  onChangeSize,
}) => {
  const [activeTab, setActiveTab] = useState<PaletteTab>('terrain');
  const currentTheme = BOARD_THEMES[boardTheme];

  const categories: CheckerCategory[] = ['loot', 'trap', 'mechanism', 'obstacle'];

  return (
    <aside className="w-72 shrink-0 bg-[#171C26] border-r border-[#272F3F] flex flex-col h-full overflow-hidden">
      {/* Segmented Palette Mode Tabs */}
      <div className="p-3 border-b border-[#272F3F]">
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#10141C] rounded-lg border border-[#232A38]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('terrain');
              onSelectTerrain(selectedTerrain);
            }}
            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'terrain'
                ? 'bg-[#263042] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Terrain
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('chess');
              onSelectCombatant(selectedRank, selectedFaction);
            }}
            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'chess'
                ? 'bg-[#263042] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Chess Pieces
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('checkers');
              onSelectChecker(selectedCheckerKind);
            }}
            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'checkers'
                ? 'bg-[#263042] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Checkers
          </button>
        </div>
      </div>

      {/* Scrollable Catalog List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {activeTab === 'terrain' && (
          <div className="space-y-1.5">
            <p className="text-xs text-[#8A94A6] px-1 pb-1">
              Click or drag on grid squares to sculpt modular terrain.
            </p>
            {TERRAIN_CATALOG.map((item) => {
              const isActive =
                toolMode === 'paint_terrain' && selectedTerrain === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTerrain(item.id)}
                  className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition-colors border cursor-pointer ${
                    isActive
                      ? 'bg-[#232B3B] border-amber-500/70 text-white'
                      : 'bg-[#1B212D] border-transparent hover:border-[#2E384D] text-[#D1D5DB]'
                  }`}
                >
                  <svg
                    viewBox="0 0 100 100"
                    className="w-9 h-9 shrink-0 rounded border border-[#2D3648]"
                  >
                    <rect
                      x="0"
                      y="0"
                      width="100"
                      height="100"
                      fill={currentTheme.lightSquare}
                    />
                    <TerrainCellSvg type={item.id} theme={currentTheme} />
                  </svg>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#F1F5F9] truncate">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-[#8A94A6] truncate">
                      {item.rule}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {activeTab === 'chess' && (
          <div className="space-y-3">
            <div>
              <div className="text-xs text-[#8A94A6] px-1 mb-1.5">
                Combatant Faction
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#10141C] rounded-lg border border-[#232A38]">
                {(['ally', 'enemy', 'neutral'] as Faction[]).map((fac) => (
                  <button
                    key={fac}
                    type="button"
                    onClick={() => onSelectCombatant(selectedRank, fac)}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedFaction === fac
                        ? fac === 'ally'
                          ? 'bg-blue-600/30 text-blue-200 border border-blue-500/40'
                          : fac === 'enemy'
                          ? 'bg-red-600/30 text-red-200 border border-red-500/40'
                          : 'bg-amber-600/30 text-amber-200 border border-amber-500/40'
                        : 'text-[#94A3B8] hover:text-white border border-transparent'
                    }`}
                  >
                    {fac === 'ally' ? 'Party' : fac === 'enemy' ? 'Hostile' : 'Neutral'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-[#8A94A6] px-1">
                Select a piece, then click a square to deploy combatant.
              </p>
              {CHESS_CATALOG.map((piece) => {
                const isActive =
                  toolMode === 'place_combatant' && selectedRank === piece.rank;
                return (
                  <button
                    key={piece.rank}
                    type="button"
                    onClick={() => onSelectCombatant(piece.rank, selectedFaction)}
                    className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition-colors border cursor-pointer ${
                      isActive
                        ? 'bg-[#232B3B] border-amber-500/70 text-white'
                        : 'bg-[#1B212D] border-transparent hover:border-[#2E384D] text-[#D1D5DB]'
                    }`}
                  >
                    <svg
                      viewBox="0 0 100 100"
                      className="w-9 h-9 shrink-0 rounded bg-[#12161F] border border-[#2B3445]"
                    >
                      <ChessSilhouetteGlyph
                        rank={piece.rank}
                        faction={selectedFaction}
                      />
                    </svg>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#F1F5F9] truncate">
                        {piece.title}
                      </div>
                      <div className="text-[11px] text-[#8A94A6] truncate">
                        {piece.archetype}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'checkers' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={onTogglePlaceCheckerHidden}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                placeCheckerHidden
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                  : 'bg-[#1B212D] border-[#2A3346] text-[#CBD5E1] hover:border-[#3A4660]'
              }`}
            >
              <span className="flex items-center gap-2">
                {placeCheckerHidden ? (
                  <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Eye className="w-3.5 h-3.5 text-[#94A3B8]" />
                )}
                <span>
                  {placeCheckerHidden ? 'Place as GM Secret' : 'Visible to Players'}
                </span>
              </span>
              <span className="font-mono text-[11px] opacity-80">
                {placeCheckerHidden ? 'Hidden' : 'Public'}
              </span>
            </button>

            {categories.map((cat) => {
              const items = CHECKER_CATALOG.filter((c) => c.category === cat);
              return (
                <div key={cat} className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-[#8A94A6] px-1">
                    {CATEGORY_LABELS[cat]}
                  </div>
                  {items.map((item) => {
                    const isActive =
                      toolMode === 'place_object' &&
                      selectedCheckerKind === item.kind;
                    return (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => onSelectChecker(item.kind)}
                        className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition-colors border cursor-pointer ${
                          isActive
                            ? 'bg-[#232B3B] border-amber-500/70 text-white'
                            : 'bg-[#1B212D] border-transparent hover:border-[#2E384D] text-[#D1D5DB]'
                        }`}
                      >
                        <svg
                          viewBox="0 0 100 100"
                          className="w-9 h-9 shrink-0 rounded bg-[#12161F] border border-[#2B3445]"
                        >
                          <CheckerGlyph kind={item.kind} />
                        </svg>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[#F1F5F9] truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[#8A94A6] truncate">
                            {item.defaultDc} · {item.defaultDetails}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Board Dimensions & Material Theme Controls */}
      <div className="p-3 border-t border-[#272F3F] bg-[#141821] space-y-2.5">
        <div>
          <label
            htmlFor="board-size-select"
            className="block text-[11px] font-medium text-[#8A94A6] mb-1"
          >
            Grid Dimensions (5 ft / square)
          </label>
          <select
            id="board-size-select"
            value={`${boardCols}x${boardRows}`}
            onChange={(e) => {
              const found = BOARD_SIZES.find((s) => s.id === e.target.value);
              if (found) onChangeSize(found.cols, found.rows);
            }}
            className="w-full bg-[#1C222E] border border-[#2D3648] rounded-md px-2.5 py-1.5 text-xs text-[#E6E9EF] focus:outline-none focus:border-amber-500"
          >
            {BOARD_SIZES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="block text-[11px] font-medium text-[#8A94A6] mb-1">
            Board Surface
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((tKey) => {
              const t = BOARD_THEMES[tKey];
              const active = boardTheme === tKey;
              return (
                <button
                  key={tKey}
                  type="button"
                  onClick={() => onChangeTheme(tKey)}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#242D3E] border-amber-500/70 text-white'
                      : 'bg-[#1A202C] border-[#2A3346] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <span className="flex w-3.5 h-3.5 rounded-sm overflow-hidden border border-black/40 shrink-0">
                    <span
                      className="w-1/2 h-full"
                      style={{ backgroundColor: t.lightSquare }}
                    />
                    <span
                      className="w-1/2 h-full"
                      style={{ backgroundColor: t.darkSquare }}
                    />
                  </span>
                  <span className="truncate">{t.name.split(' ')[1] || t.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
