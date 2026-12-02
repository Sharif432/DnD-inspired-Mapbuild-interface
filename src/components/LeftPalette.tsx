import React, { useState } from 'react';
import {
  BOARD_SIZES,
  BOARD_THEMES,
  CHECKER_CATALOG,
  CHESS_CATALOG,
  PARTY_COLOR_PALETTE,
  TERRAIN_CATALOG,
  derivePartyBadge,
} from '../data/presets';
import {
  BoardTheme,
  CheckerCategory,
  CheckerKind,
  ChessRank,
  CombatantToken,
  Faction,
  PartyMemberTemplate,
  TerrainType,
  ToolMode,
  formatCoord,
} from '../types/map';
import {
  CheckerGlyph,
  ChessSilhouetteGlyph,
  TerrainCellSvg,
} from './TopDownPieces';
import { Eye, EyeOff, Pencil, Plus, Sparkles, Trash2, Users } from 'lucide-react';

interface LeftPaletteProps {
  toolMode: ToolMode;
  selectedTerrain: TerrainType;
  selectedRank: ChessRank;
  selectedFaction: Faction;
  selectedPartyMemberId: string | null;
  partyRoster: PartyMemberTemplate[];
  activeCombatants: CombatantToken[];
  selectedCheckerKind: CheckerKind;
  placeCheckerHidden: boolean;
  boardTheme: BoardTheme;
  boardCols: number;
  boardRows: number;
  onSelectTerrain: (t: TerrainType) => void;
  onSelectCombatant: (rank: ChessRank, faction: Faction) => void;
  onSelectPartyMember: (memberId: string) => void;
  onSavePartyMember: (member: PartyMemberTemplate) => void;
  onDeletePartyMember: (memberId: string) => void;
  onQuickSpawnPartyMember: (memberId: string) => void;
  onDeployAllPartyMembers: () => void;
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

function makeEmptyPartyDraft(rosterLength: number): PartyMemberTemplate {
  const defaultMeta = CHESS_CATALOG[4]; // Knight
  const color =
    PARTY_COLOR_PALETTE[rosterLength % PARTY_COLOR_PALETTE.length].hex;
  return {
    id: `pm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: `Hero ${rosterLength + 1}`,
    roleNote: 'Adventurer',
    rank: defaultMeta.rank,
    accentColor: color,
    badge: `H${rosterLength + 1}`,
    hp: defaultMeta.defaultHp,
    ac: defaultMeta.defaultAc,
    auraFt: 0,
    visionFt: 30,
  };
}

export const LeftPalette: React.FC<LeftPaletteProps> = ({
  toolMode,
  selectedTerrain,
  selectedRank,
  selectedFaction,
  selectedPartyMemberId,
  partyRoster,
  activeCombatants,
  selectedCheckerKind,
  placeCheckerHidden,
  boardTheme,
  boardCols,
  boardRows,
  onSelectTerrain,
  onSelectCombatant,
  onSelectPartyMember,
  onSavePartyMember,
  onDeletePartyMember,
  onQuickSpawnPartyMember,
  onDeployAllPartyMembers,
  onSelectChecker,
  onTogglePlaceCheckerHidden,
  onChangeTheme,
  onChangeSize,
}) => {
  const [activeTab, setActiveTab] = useState<PaletteTab>('terrain');
  const [partyDraft, setPartyDraft] = useState<PartyMemberTemplate | null>(null);
  const currentTheme = BOARD_THEMES[boardTheme];

  const categories: CheckerCategory[] = ['loot', 'trap', 'mechanism', 'obstacle'];

  const findOnMap = (member: PartyMemberTemplate) =>
    activeCombatants.find(
      (c) =>
        c.faction === 'ally' &&
        (c.partyMemberId === member.id ||
          c.name.trim().toLowerCase() === member.name.trim().toLowerCase())
    );

  const unplacedCount = partyRoster.filter((m) => !findOnMap(m)).length;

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
              if (toolMode !== 'place_party_member') {
                onSelectCombatant(selectedRank, selectedFaction);
              }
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
          <div className="space-y-3.5">
            {/* Unique Campaign Party Pieces (reusable across all maps) */}
            <div className="p-2.5 rounded-lg bg-[#10141C] border border-[#252E3F] space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="text-xs font-semibold text-[#F1F5F9] truncate">
                    Party Pieces ({partyRoster.length})
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {unplacedCount > 0 && (
                    <button
                      type="button"
                      onClick={onDeployAllPartyMembers}
                      title="Spawn all unplaced party pieces onto open squares on this map"
                      className="flex items-center gap-1 px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-[10px] font-semibold text-sky-200 whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Deploy ({unplacedCount})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPartyDraft(makeEmptyPartyDraft(partyRoster.length))}
                    title="Create a unique party chess piece"
                    className="flex items-center gap-0.5 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-[10px] font-semibold text-amber-200 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                </div>
              </div>

              {partyDraft && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleanName = partyDraft.name.trim() || 'Hero';
                    const cleanBadge =
                      partyDraft.badge.trim().slice(0, 3).toUpperCase() ||
                      derivePartyBadge(cleanName);
                    onSavePartyMember({
                      ...partyDraft,
                      name: cleanName,
                      badge: cleanBadge,
                    });
                    onSelectPartyMember(partyDraft.id);
                    setPartyDraft(null);
                  }}
                  className="p-2.5 rounded-md bg-[#161C27] border border-amber-500/40 space-y-2"
                >
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      value={partyDraft.name}
                      onChange={(e) =>
                        setPartyDraft((d) =>
                          d ? { ...d, name: e.target.value } : d
                        )
                      }
                      placeholder="Hero name"
                      className="col-span-2 bg-[#0E1219] border border-[#2B3548] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                    <input
                      type="text"
                      maxLength={3}
                      value={partyDraft.badge}
                      onChange={(e) =>
                        setPartyDraft((d) =>
                          d
                            ? { ...d, badge: e.target.value.toUpperCase() }
                            : d
                        )
                      }
                      placeholder="Tag"
                      title="1-3 character crest displayed on piece"
                      className="bg-[#0E1219] border border-[#2B3548] rounded px-2 py-1 text-xs font-mono uppercase text-center text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={partyDraft.rank}
                      onChange={(e) =>
                        setPartyDraft((d) =>
                          d ? { ...d, rank: e.target.value as ChessRank } : d
                        )
                      }
                      className="bg-[#0E1219] border border-[#2B3548] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      {CHESS_CATALOG.map((c) => (
                        <option key={c.rank} value={c.rank}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={partyDraft.roleNote}
                      onChange={(e) =>
                        setPartyDraft((d) =>
                          d ? { ...d, roleNote: e.target.value } : d
                        )
                      }
                      placeholder="Class (e.g. Paladin)"
                      className="bg-[#0E1219] border border-[#2B3548] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    <span className="text-[10px] text-[#8A94A6]">Color</span>
                    <div className="flex items-center gap-1.5">
                      {PARTY_COLOR_PALETTE.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          onClick={() =>
                            setPartyDraft((d) =>
                              d ? { ...d, accentColor: c.hex } : d
                            )
                          }
                          className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${
                            partyDraft.accentColor === c.hex
                              ? 'ring-2 ring-white scale-110'
                              : 'opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <span className="block text-[10px] text-[#8A94A6]">HP</span>
                      <input
                        type="text"
                        value={partyDraft.hp}
                        onChange={(e) =>
                          setPartyDraft((d) =>
                            d ? { ...d, hp: e.target.value } : d
                          )
                        }
                        className="w-full bg-[#0E1219] border border-[#2B3548] rounded px-1.5 py-1 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-[#8A94A6]">AC</span>
                      <input
                        type="text"
                        value={partyDraft.ac}
                        onChange={(e) =>
                          setPartyDraft((d) =>
                            d ? { ...d, ac: e.target.value } : d
                          )
                        }
                        className="w-full bg-[#0E1219] border border-[#2B3548] rounded px-1.5 py-1 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-[#8A94A6]">Sight</span>
                      <select
                        value={partyDraft.visionFt}
                        onChange={(e) =>
                          setPartyDraft((d) =>
                            d ? { ...d, visionFt: Number(e.target.value) } : d
                          )
                        }
                        className="w-full bg-[#0E1219] border border-[#2B3548] rounded px-1 py-1 text-xs font-mono text-sky-200"
                      >
                        <option value={15}>15ft</option>
                        <option value={20}>20ft</option>
                        <option value={25}>25ft</option>
                        <option value={30}>30ft</option>
                        <option value={45}>45ft</option>
                        <option value={60}>60ft</option>
                        <option value={90}>90ft</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setPartyDraft(null)}
                      className="px-2 py-1 rounded text-[11px] text-[#94A3B8] hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-[#11151C] text-[11px] font-bold cursor-pointer"
                    >
                      Save Piece
                    </button>
                  </div>
                </form>
              )}

              {partyRoster.length === 0 ? (
                <p className="text-[11px] text-[#7D889B] leading-relaxed">
                  Create custom party chess pieces once to spawn them quickly on every map.
                </p>
              ) : (
                <div className="space-y-1">
                  {partyRoster.map((member) => {
                    const isPlacing =
                      toolMode === 'place_party_member' &&
                      selectedPartyMemberId === member.id;
                    const deployed = findOnMap(member);
                    return (
                      <div
                        key={member.id}
                        className={`group flex items-center gap-2 p-1.5 rounded-lg border transition-colors ${
                          isPlacing
                            ? 'bg-[#212A3B] border-amber-500/70'
                            : 'bg-[#161C27] border-transparent hover:border-[#2C364A]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectPartyMember(member.id)}
                          className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                          title={
                            deployed
                              ? `Click board to move ${member.name} (currently at ${formatCoord(
                                  deployed.col,
                                  deployed.row
                                )})`
                              : `Click board to spawn ${member.name}`
                          }
                        >
                          <svg
                            viewBox="0 0 100 100"
                            className="w-8 h-8 shrink-0 rounded bg-[#10141C] border border-[#283144]"
                          >
                            <ChessSilhouetteGlyph
                              rank={member.rank}
                              faction="ally"
                              customColor={member.accentColor}
                              badge={member.badge}
                            />
                          </svg>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-[#F1F5F9] truncate">
                                {member.name}
                              </span>
                              {deployed && (
                                <span className="font-mono text-[10px] text-sky-300 shrink-0">
                                  {formatCoord(deployed.col, deployed.row)}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#8A94A6] truncate">
                              {member.roleNote} · HP {member.hp} · AC {member.ac}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {!deployed && (
                            <button
                              type="button"
                              onClick={() => onQuickSpawnPartyMember(member.id)}
                              title={`Spawn ${member.name} onto map`}
                              className="p-1 rounded text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPartyDraft({ ...member })}
                            title={`Edit ${member.name}`}
                            className="p-1 rounded text-[#8A94A6] hover:text-white hover:bg-[#273145] opacity-70 group-hover:opacity-100 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePartyMember(member.id)}
                            title={`Delete ${member.name} from party roster`}
                            className="p-1 rounded text-[#8A94A6] hover:text-red-400 hover:bg-red-500/10 opacity-70 group-hover:opacity-100 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-1 border-t border-[#232B3B]">
              <div className="text-xs text-[#8A94A6] px-1 mb-1.5">
                Standard Combatant Faction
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
