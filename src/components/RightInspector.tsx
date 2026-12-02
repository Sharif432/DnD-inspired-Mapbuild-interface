import React, { useRef, useState } from 'react';
import {
  CHECKER_CATALOG,
  CHESS_CATALOG,
  ENCOUNTER_PRESETS,
  PARTY_COLOR_PALETTE,
  TERRAIN_CATALOG,
  derivePartyBadge,
} from '../data/presets';
import {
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
  GridStyle,
  PartyMemberTemplate,
  StorageBackendMode,
  WorkspaceInfo,
  formatCoord,
  squareKey,
} from '../types/map';
import {
  BookmarkPlus,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FileJson,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';

export type InspectorTab = 'inspector' | 'campaign' | 'export';

interface RightInspectorProps {
  activeTab: InspectorTab;
  campaign: CampaignData;
  campaignIndex: CampaignSummary[];
  storageBackend: StorageBackendMode;
  storageName: string;
  missingEnvVars?: string[];
  storageStatusError?: string | null;
  workspace: WorkspaceInfo | null;
  encounter: EncounterState;
  selectedId: string | null;
  selectedSquare: { col: number; row: number } | null;
  exportConfig: ExportConfig;
  isExporting: boolean;
  autoSyncPlayer: boolean;
  storageReport: string | null;
  dmPasswordSet: boolean;
  onChangeTab: (tab: InspectorTab) => void;
  onOpenWorkspaceModal: () => void;
  onRecheckUpstash: () => Promise<boolean>;
  onLogoutWorkspace: () => void;
  onUploadLocalCampaignsToWorkspace: () => void;
  onSelectCampaign: (campaignId: string) => void;
  onCreateNewCampaign: () => void;
  onDeleteCampaign: (campaignId: string) => void;
  onUpdateCampaignName: (name: string) => void;
  onSelectCampaignMap: (mapId: string) => void;
  onAddCampaignMap: () => void;
  onAddExampleMap: (presetId: string) => void;
  onDuplicateCampaignMap: () => void;
  onDeleteCampaignMap: (mapId: string) => void;
  onExportCampaignJson: () => void;
  onImportCampaignJson: (file: File) => void;
  onToggleAutoSyncPlayer: () => void;
  onPushPlayerSync: () => void;
  onCopyPlayerLink: () => void;
  onVerifyStorage: () => void;
  onSetDmPassword: (password: string) => void;
  onLockDmView: () => void;
  onRemoveDmPassword: () => void;
  onUpdateTitle: (title: string) => void;
  onUpdateFogSettings: (patch: Partial<FogSettings>) => void;
  onResetFog: () => void;
  onRevealAllFog: () => void;
  onUpdateCombatant: (id: string, patch: Partial<CombatantToken>) => void;
  onDeleteCombatant: (id: string) => void;
  onUpdateObject: (id: string, patch: Partial<CheckerObject>) => void;
  onDeleteObject: (id: string) => void;
  onSelectEntity: (id: string, col: number, row: number) => void;
  onRenameEntity: (id: string, newName: string) => void;
  partyRoster: PartyMemberTemplate[];
  onSaveCombatantToPartyRoster: (combatant: CombatantToken) => void;
  onDeployAllPartyMembers: () => void;
  onChangeExportConfig: (patch: Partial<ExportConfig>) => void;
  onDownloadPng: () => void;
  onDownloadSvg: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  activeTab,
  campaign,
  campaignIndex,
  storageBackend,
  storageName,
  missingEnvVars = [],
  storageStatusError = null,
  workspace,
  encounter,
  selectedId,
  selectedSquare,
  exportConfig,
  isExporting,
  autoSyncPlayer,
  storageReport,
  dmPasswordSet,
  onChangeTab,
  onOpenWorkspaceModal,
  onRecheckUpstash,
  onLogoutWorkspace,
  onUploadLocalCampaignsToWorkspace,
  onSelectCampaign,
  onCreateNewCampaign,
  onDeleteCampaign,
  onUpdateCampaignName,
  onSelectCampaignMap,
  onAddCampaignMap,
  onAddExampleMap,
  onDuplicateCampaignMap,
  onDeleteCampaignMap,
  onExportCampaignJson,
  onImportCampaignJson,
  onToggleAutoSyncPlayer,
  onPushPlayerSync,
  onCopyPlayerLink,
  onVerifyStorage,
  onSetDmPassword,
  onLockDmView,
  onRemoveDmPassword,
  onUpdateTitle,
  onUpdateFogSettings,
  onResetFog,
  onRevealAllFog,
  onUpdateCombatant,
  onDeleteCombatant,
  onUpdateObject,
  onDeleteObject,
  onSelectEntity,
  onRenameEntity,
  partyRoster,
  onSaveCombatantToPartyRoster,
  onDeployAllPartyMembers,
  onChangeExportConfig,
  onDownloadPng,
  onDownloadSvg,
  onExportJson,
  onImportJson,
}) => {
  const mapFileInputRef = useRef<HTMLInputElement | null>(null);
  const campaignFileInputRef = useRef<HTMLInputElement | null>(null);
  const [rosterEditingId, setRosterEditingId] = useState<string | null>(null);
  const [rosterDraft, setRosterDraft] = useState<string>('');
  const [dmPasswordDraft, setDmPasswordDraft] = useState<string>('');
  const [recheckingUpstash, setRecheckingUpstash] = useState<boolean>(false);

  const selectedCombatant = encounter.combatants.find((c) => c.id === selectedId) ?? null;
  const selectedObject = encounter.objects.find((o) => o.id === selectedId) ?? null;

  const selectedTerrain = selectedSquare
    ? TERRAIN_CATALOG.find(
        (t) =>
          t.id ===
          (encounter.terrain[squareKey(selectedSquare.col, selectedSquare.row)] ??
            'clear')
      )
    : null;

  const marginPx = exportConfig.includeCoordinates
    ? Math.round(exportConfig.pxPerSquare * 0.42)
    : 0;
  const outWidth = encounter.cols * exportConfig.pxPerSquare + marginPx * 2;
  const outHeight = encounter.rows * exportConfig.pxPerSquare + marginPx * 2;

  const startRosterRename = (id: string, currentName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRosterEditingId(id);
    setRosterDraft(currentName);
  };

  const commitRosterRename = (id: string) => {
    onRenameEntity(id, rosterDraft.trim() || 'Unnamed');
    setRosterEditingId(null);
  };

  return (
    <aside className="w-80 shrink-0 bg-[#171C26] border-l border-[#272F3F] flex flex-col h-full overflow-hidden">
      {/* Top Segmented Switch */}
      <div className="p-3 border-b border-[#272F3F]">
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#10141C] rounded-lg border border-[#232A38]">
          <button
            type="button"
            onClick={() => onChangeTab('inspector')}
            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'inspector'
                ? 'bg-[#263042] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Inspector
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('campaign')}
            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'campaign'
                ? 'bg-[#263042] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Campaign
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('export')}
            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'export'
                ? 'bg-[#263042] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            VTT Export
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {activeTab === 'inspector' && (
          <>
            {/* Encounter Title */}
            <div>
              <label
                htmlFor="encounter-title"
                className="block text-[11px] font-medium text-[#8A94A6] mb-1"
              >
                Map Title
              </label>
              <input
                id="encounter-title"
                type="text"
                value={encounter.title}
                onChange={(e) => onUpdateTitle(e.target.value)}
                className="w-full bg-[#10141C] border border-[#293245] rounded-md px-2.5 py-1.5 text-sm font-medium text-[#F1F5F9] focus:outline-none focus:border-amber-500"
                placeholder="Untitled Encounter"
              />
            </div>

            {/* Selected Combatant Editor */}
            {selectedCombatant && (
              <div className="space-y-3 pt-3 border-t border-[#262E3E]">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-[#F8FAFC]">
                    Chess Combatant ·{' '}
                    <span className="font-mono text-amber-300">
                      {formatCoord(selectedCombatant.col, selectedCombatant.row)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCombatant(selectedCombatant.id)}
                    className="p-1 rounded text-[#94A3B8] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                    title="Remove combatant"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#8A94A6] mb-1">
                      Piece Name
                    </label>
                    <input
                      type="text"
                      value={selectedCombatant.name}
                      onChange={(e) =>
                        onUpdateCombatant(selectedCombatant.id, {
                          name: e.target.value,
                        })
                      }
                      className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8A94A6] mb-1">
                      Archetype / Class
                    </label>
                    <input
                      type="text"
                      value={selectedCombatant.roleNote}
                      onChange={(e) =>
                        onUpdateCombatant(selectedCombatant.id, {
                          roleNote: e.target.value,
                        })
                      }
                      className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#8A94A6] mb-1">
                      Chess Piece
                    </label>
                    <select
                      value={selectedCombatant.rank}
                      onChange={(e) =>
                        onUpdateCombatant(selectedCombatant.id, {
                          rank: e.target.value as ChessRank,
                        })
                      }
                      className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      {CHESS_CATALOG.map((c) => (
                        <option key={c.rank} value={c.rank}>
                          {c.title} ({c.archetype.split('/')[0].trim()})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8A94A6] mb-1">
                      Faction
                    </label>
                    <select
                      value={selectedCombatant.faction}
                      onChange={(e) => {
                        const nextFaction = e.target.value as Faction;
                        onUpdateCombatant(selectedCombatant.id, {
                          faction: nextFaction,
                          visionFt:
                            nextFaction === 'ally'
                              ? selectedCombatant.visionFt || 30
                              : 0,
                        });
                      }}
                      className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value="ally">Party / Ally</option>
                      <option value="enemy">Hostile / Enemy</option>
                      <option value="neutral">Neutral / NPC</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#8A94A6] mb-1">
                      HP
                    </label>
                    <input
                      type="text"
                      value={selectedCombatant.hp}
                      onChange={(e) =>
                        onUpdateCombatant(selectedCombatant.id, {
                          hp: e.target.value,
                        })
                      }
                      className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8A94A6] mb-1">
                      AC
                    </label>
                    <input
                      type="text"
                      value={selectedCombatant.ac}
                      onChange={(e) =>
                        onUpdateCombatant(selectedCombatant.id, {
                          ac: e.target.value,
                        })
                      }
                      className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8A94A6] mb-1">
                      Aura
                    </label>
                    <select
                      value={selectedCombatant.auraFt}
                      onChange={(e) =>
                        onUpdateCombatant(selectedCombatant.id, {
                          auraFt: Number(e.target.value) as 0 | 5 | 10 | 15 | 20,
                        })
                      }
                      className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value={0}>None</option>
                      <option value={5}>5 ft</option>
                      <option value={10}>10 ft</option>
                      <option value={15}>15 ft</option>
                      <option value={20}>20 ft</option>
                    </select>
                  </div>
                </div>

                {selectedCombatant.faction === 'ally' && (
                  <>
                    <div>
                      <label className="block text-[11px] text-[#8A94A6] mb-1">
                        Fog Reveal View Range
                      </label>
                      <select
                        value={selectedCombatant.visionFt ?? 30}
                        onChange={(e) =>
                          onUpdateCombatant(selectedCombatant.id, {
                            visionFt: Number(e.target.value),
                          })
                        }
                        className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1.5 text-xs font-mono text-sky-200 focus:outline-none focus:border-sky-500"
                      >
                        <option value={15}>15 ft (3 sq · Dim Torch)</option>
                        <option value={20}>20 ft (4 sq · Torch)</option>
                        <option value={25}>25 ft (5 sq · Standard)</option>
                        <option value={30}>30 ft (6 sq · Lantern)</option>
                        <option value={45}>45 ft (9 sq · Keen Sight)</option>
                        <option value={60}>60 ft (12 sq · Darkvision)</option>
                        <option value={90}>90 ft (18 sq · Superior)</option>
                      </select>
                    </div>

                    <div className="p-2.5 rounded-md bg-[#10141C] border border-[#252E3F] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#CBD5E1]">
                          Unique Piece Identity
                        </span>
                        <input
                          type="text"
                          maxLength={3}
                          value={
                            selectedCombatant.badge ??
                            derivePartyBadge(selectedCombatant.name)
                          }
                          onChange={(e) =>
                            onUpdateCombatant(selectedCombatant.id, {
                              badge: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="Tag"
                          title="1-3 character crest on piece"
                          className="w-14 bg-[#171C26] border border-[#293245] rounded px-1.5 py-0.5 text-[11px] font-mono uppercase text-center text-white focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] text-[#8A94A6]">Color</span>
                        <div className="flex items-center gap-1.5">
                          {PARTY_COLOR_PALETTE.map((c) => {
                            const active =
                              (selectedCombatant.customColor || '#2563EB') ===
                              c.hex;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                title={c.label}
                                onClick={() =>
                                  onUpdateCombatant(selectedCombatant.id, {
                                    customColor: c.hex,
                                  })
                                }
                                className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${
                                  active
                                    ? 'ring-2 ring-white scale-110'
                                    : 'opacity-80 hover:opacity-100'
                                }`}
                                style={{ backgroundColor: c.hex }}
                              />
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onSaveCombatantToPartyRoster(selectedCombatant)
                        }
                        className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-[11px] font-medium text-sky-200 transition-colors cursor-pointer"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>
                          {selectedCombatant.partyMemberId &&
                          partyRoster.some(
                            (p) => p.id === selectedCombatant.partyMemberId
                          )
                            ? 'Update Party Piece Template'
                            : 'Save as Unique Party Piece'}
                        </span>
                      </button>
                    </div>
                  </>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCombatant(selectedCombatant.id, {
                        facingDeg: (selectedCombatant.facingDeg + 90) % 360,
                      })
                    }
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#222A3A] hover:bg-[#2C364B] text-xs text-[#E2E8F0] transition-colors cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums">
                      Rotate ({selectedCombatant.facingDeg}°)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCombatant(selectedCombatant.id, {
                        bloodied: !selectedCombatant.bloodied,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                      selectedCombatant.bloodied
                        ? 'bg-red-500/20 border-red-500/50 text-red-200'
                        : 'bg-[#10141C] border-[#293245] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {selectedCombatant.bloodied ? 'Bloodied' : 'Mark Bloodied'}
                  </button>
                </div>
              </div>
            )}

            {/* Selected Checker Object Editor */}
            {selectedObject && (
              <div className="space-y-3 pt-3 border-t border-[#262E3E]">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-[#F8FAFC]">
                    Checker Object ·{' '}
                    <span className="font-mono text-amber-300">
                      {formatCoord(selectedObject.col, selectedObject.row)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteObject(selectedObject.id)}
                    className="p-1 rounded text-[#94A3B8] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                    title="Remove object"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-[#8A94A6] mb-1">
                    Checker Name
                  </label>
                  <input
                    type="text"
                    value={selectedObject.name}
                    onChange={(e) =>
                      onUpdateObject(selectedObject.id, { name: e.target.value })
                    }
                    className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#8A94A6] mb-1">
                      Checker Type
                    </label>
                    <select
                      value={selectedObject.kind}
                      onChange={(e) => {
                        const meta = CHECKER_CATALOG.find(
                          (m) => m.kind === e.target.value
                        );
                        if (meta) {
                          onUpdateObject(selectedObject.id, {
                            kind: meta.kind as CheckerKind,
                            category: meta.category,
                          });
                        }
                      }}
                      className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      {CHECKER_CATALOG.map((c) => (
                        <option key={c.kind} value={c.kind}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#8A94A6] mb-1">
                      Check DC / AC
                    </label>
                    <input
                      type="text"
                      value={selectedObject.dc}
                      onChange={(e) =>
                        onUpdateObject(selectedObject.id, { dc: e.target.value })
                      }
                      className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[#8A94A6] mb-1">
                    Trigger Effect / Loot Contents
                  </label>
                  <textarea
                    rows={2}
                    value={selectedObject.details}
                    onChange={(e) =>
                      onUpdateObject(selectedObject.id, {
                        details: e.target.value,
                      })
                    }
                    className="w-full bg-[#10141C] border border-[#293245] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-amber-500 resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateObject(selectedObject.id, {
                        hiddenFromPlayers: !selectedObject.hiddenFromPlayers,
                      })
                    }
                    className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                      selectedObject.hiddenFromPlayers
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                        : 'bg-[#10141C] border-[#293245] text-[#CBD5E1]'
                    }`}
                  >
                    {selectedObject.hiddenFromPlayers ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {selectedObject.hiddenFromPlayers ? 'GM Secret' : 'Public'}
                    </span>
                  </button>

                  <select
                    value={selectedObject.state}
                    onChange={(e) =>
                      onUpdateObject(selectedObject.id, {
                        state: e.target.value as 'active' | 'triggered' | 'looted',
                      })
                    }
                    className="bg-[#10141C] border border-[#293245] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="active">Active</option>
                    <option value="triggered">Triggered</option>
                    <option value="looted">Looted / Spent</option>
                  </select>
                </div>
              </div>
            )}

            {/* Selected Empty Square Info */}
            {!selectedCombatant && !selectedObject && selectedSquare && selectedTerrain && (
              <div className="pt-3 border-t border-[#262E3E] space-y-1">
                <div className="text-xs font-semibold text-[#F8FAFC]">
                  Square{' '}
                  <span className="font-mono text-amber-300">
                    {formatCoord(selectedSquare.col, selectedSquare.row)}
                  </span>{' '}
                  · {selectedTerrain.name}
                </div>
                <div className="text-xs text-[#94A3B8]">
                  {selectedTerrain.rule}
                </div>
                <p className="text-xs text-[#6E7A91] leading-relaxed">
                  {selectedTerrain.description}
                </p>
              </div>
            )}

            {/* Fog of War Settings Block */}
            <div className="pt-3 border-t border-[#262E3E] space-y-2.5">
              <div className="text-xs font-semibold text-[#CBD5E1]">
                Fog of War
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                  <span>Reveal Within Ally Range</span>
                  <input
                    type="checkbox"
                    checked={encounter.fog.enabled}
                    onChange={(e) =>
                      onUpdateFogSettings({ enabled: e.target.checked })
                    }
                    className="accent-sky-500 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                  <span>Stone Walls Block Sight</span>
                  <input
                    type="checkbox"
                    checked={encounter.fog.wallsBlockSight}
                    onChange={(e) =>
                      onUpdateFogSettings({ wallsBlockSight: e.target.checked })
                    }
                    className="accent-sky-500 w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                  <span>Remember Explored Areas</span>
                  <input
                    type="checkbox"
                    checked={encounter.fog.rememberExplored}
                    onChange={(e) =>
                      onUpdateFogSettings({ rememberExplored: e.target.checked })
                    }
                    className="accent-sky-500 w-4 h-4"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onResetFog}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#10141C] border border-[#293245] hover:border-[#3B4863] text-xs text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset Fog</span>
                </button>
                <button
                  type="button"
                  onClick={onRevealAllFog}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#10141C] border border-[#293245] hover:border-[#3B4863] text-xs text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Reveal All</span>
                </button>
              </div>
            </div>

            {/* Encounter Roster Table with Inline Rename */}
            <div className="pt-3 border-t border-[#262E3E] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#CBD5E1]">
                <span>Encounter Roster</span>
                <div className="flex items-center gap-2">
                  {partyRoster.some(
                    (m) =>
                      !encounter.combatants.some(
                        (c) =>
                          c.faction === 'ally' &&
                          (c.partyMemberId === m.id ||
                            c.name.trim().toLowerCase() ===
                              m.name.trim().toLowerCase())
                      )
                  ) && (
                    <button
                      type="button"
                      onClick={onDeployAllPartyMembers}
                      className="flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-[10px] font-semibold text-sky-200 whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>Spawn Party</span>
                    </button>
                  )}
                  <span className="font-mono text-[11px] text-[#8A94A6] tabular-nums">
                    {encounter.combatants.length} / {encounter.objects.length}
                  </span>
                </div>
              </div>

              {encounter.combatants.length === 0 && encounter.objects.length === 0 ? (
                <p className="text-xs text-[#6E7A91] leading-relaxed">
                  Select a Chess Piece or Checker Object from the left palette and click the grid to populate this encounter.
                </p>
              ) : (
                <div className="space-y-1">
                  {encounter.combatants.map((c) => {
                    const isSelected = c.id === selectedId;
                    const isEditing = rosterEditingId === c.id;
                    const meta = CHESS_CATALOG.find((m) => m.rank === c.rank);

                    if (isEditing) {
                      return (
                        <form
                          key={c.id}
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRosterRename(c.id);
                          }}
                          className="flex items-center gap-1.5 px-2 py-1 bg-[#10141C] border border-amber-500/60 rounded"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={rosterDraft}
                            onChange={(e) => setRosterDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setRosterEditingId(null);
                            }}
                            className="flex-1 min-w-0 bg-transparent text-xs text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="p-1 text-amber-400 hover:text-amber-300 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      );
                    }

                    return (
                      <div
                        key={c.id}
                        onClick={() => onSelectEntity(c.id, c.col, c.row)}
                        className={`group w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#263042] text-white'
                            : 'hover:bg-[#1E2533] text-[#CBD5E1]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] text-amber-300/90 w-6 shrink-0 tabular-nums">
                            {formatCoord(c.col, c.row)}
                          </span>
                          {c.customColor && (
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: c.customColor }}
                            />
                          )}
                          <span className="text-sm leading-none shrink-0">
                            {meta?.symbol}
                          </span>
                          <span className="truncate font-medium">{c.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono text-[11px] text-[#8A94A6] tabular-nums">
                            {c.faction === 'ally'
                              ? `${c.visionFt ?? 30}ft`
                              : `AC ${c.ac}`}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => startRosterRename(c.id, c.name, e)}
                            title="Rename piece"
                            className="p-1 rounded opacity-60 group-hover:opacity-100 hover:bg-[#2F3A50] text-[#94A3B8] hover:text-white cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {encounter.objects.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-[#222938] space-y-1">
                      {encounter.objects.map((o) => {
                        const isSelected = o.id === selectedId;
                        const isEditing = rosterEditingId === o.id;

                        if (isEditing) {
                          return (
                            <form
                              key={o.id}
                              onSubmit={(e) => {
                                e.preventDefault();
                                commitRosterRename(o.id);
                              }}
                              className="flex items-center gap-1.5 px-2 py-1 bg-[#10141C] border border-amber-500/60 rounded"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={rosterDraft}
                                onChange={(e) => setRosterDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') setRosterEditingId(null);
                                }}
                                className="flex-1 min-w-0 bg-transparent text-xs text-white focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="p-1 text-amber-400 hover:text-amber-300 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </form>
                          );
                        }

                        return (
                          <div
                            key={o.id}
                            onClick={() => onSelectEntity(o.id, o.col, o.row)}
                            className={`group w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#263042] text-white'
                                : 'hover:bg-[#1E2533] text-[#CBD5E1]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-[11px] text-amber-300/90 w-6 shrink-0 tabular-nums">
                                {formatCoord(o.col, o.row)}
                              </span>
                              <span className="truncate">{o.name}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-mono text-[11px] text-[#8A94A6]">
                                {o.hiddenFromPlayers ? 'GM' : o.dc}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => startRosterRename(o.id, o.name, e)}
                                title="Rename checker"
                                className="p-1 rounded opacity-60 group-hover:opacity-100 hover:bg-[#2F3A50] text-[#94A3B8] hover:text-white cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'campaign' && (
          <div className="space-y-4">
            {/* Option 2: DM Workspace Session across devices */}
            <div className="p-3 rounded-lg bg-[#10141C] border border-[#262E3E] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-amber-400" />
                  <span>DM Workspace Session</span>
                </span>
                <span className="font-mono text-[11px] text-[#8A94A6] truncate">
                  {storageBackend === 'upstash-redis'
                    ? workspace
                      ? 'Synced'
                      : 'Not Signed In'
                    : 'Local Browser Only'}
                </span>
              </div>

              {storageBackend === 'upstash-redis' ? (
                workspace ? (
                  <div className="space-y-2">
                    <div className="text-xs text-[#CBD5E1] flex items-center justify-between gap-2">
                      <span className="text-[#8A94A6]">Code:</span>
                      <span className="font-mono font-semibold text-amber-300 truncate">
                        {workspace.id}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={onOpenWorkspaceModal}
                        className="px-2.5 py-1.5 rounded bg-[#222A3A] hover:bg-[#2C364B] text-[11px] font-medium text-[#E2E8F0] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Switch Code
                      </button>
                      <button
                        type="button"
                        onClick={onLogoutWorkspace}
                        className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-[#171C26] border border-[#293245] hover:border-red-500/40 text-[11px] text-[#94A3B8] hover:text-red-300 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <LogOut className="w-3 h-3" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={onUploadLocalCampaignsToWorkspace}
                      className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#151B26] border border-[#283244] hover:border-amber-500/50 text-[11px] font-medium text-[#CBD5E1] transition-colors cursor-pointer"
                    >
                      <Upload className="w-3 h-3 text-amber-400" />
                      <span>Upload Local Browser Maps</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[#8A94A6] leading-relaxed">
                      Enter your DM Workspace Code to save and resume campaigns across any computer.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenWorkspaceModal}
                      className="w-full px-3 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-[#11151C] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Connect DM Workspace
                    </button>
                  </div>
                )
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                    {storageStatusError ? (
                      <>
                        Upstash health check error: <code>{storageStatusError}</code>.
                      </>
                    ) : (
                      <>
                        Missing in this runtime:{' '}
                        <code>
                          {missingEnvVars.length > 0
                            ? missingEnvVars.join(', ')
                            : 'KV_REST_API_URL / KV_REST_API_TOKEN'}
                        </code>
                        . Saving to this browser until connected.
                      </>
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={recheckingUpstash}
                    onClick={async () => {
                      setRecheckingUpstash(true);
                      await onRecheckUpstash();
                      setRecheckingUpstash(false);
                    }}
                    className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#171C26] border border-[#293245] hover:border-amber-500/50 text-[11px] font-medium text-[#CBD5E1] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 text-amber-400 ${
                        recheckingUpstash ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {recheckingUpstash
                        ? 'Checking Upstash…'
                        : 'Check Upstash Connection'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Method 1: Keyed Namespace per Campaign */}
            <div className="p-3 rounded-lg bg-[#10141C] border border-[#262E3E] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  Unique Campaigns
                </span>
                <span className="font-mono text-[11px] text-[#8A94A6] truncate">
                  {storageBackend === 'upstash-redis' && workspace
                    ? 'Redis Hash · Gzip'
                    : 'Local Keyed · Method 1'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Active campaign"
                  value={campaign.id}
                  onChange={(e) => onSelectCampaign(e.target.value)}
                  className="flex-1 min-w-0 bg-[#171C26] border border-[#293245] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {campaignIndex.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.mapCount} {c.mapCount === 1 ? 'map' : 'maps'})
                    </option>
                  ))}
                  {!campaignIndex.some((c) => c.id === campaign.id) && (
                    <option value={campaign.id}>
                      {campaign.name} ({campaign.maps.length} maps)
                    </option>
                  )}
                </select>
                <button
                  type="button"
                  onClick={onCreateNewCampaign}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-xs font-medium text-amber-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  title="Create a separate blank campaign"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
                {campaignIndex.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteCampaign(campaign.id)}
                    className="p-1.5 rounded bg-[#171C26] border border-[#293245] hover:border-red-500/50 text-[#94A3B8] hover:text-red-300 transition-colors shrink-0 cursor-pointer"
                    title="Delete current campaign"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="font-mono text-[10px] text-[#6E7A91] truncate">
                {workspace
                  ? `Hash: ${storageName}:ws:${workspace.id}:campaign:${campaign.id}`
                  : `Key: ${storageName}:campaign:${campaign.id}:dm`}
              </div>
            </div>

            <div>
              <label
                htmlFor="campaign-name"
                className="block text-[11px] font-medium text-[#8A94A6] mb-1"
              >
                Campaign Name
              </label>
              <input
                id="campaign-name"
                type="text"
                value={campaign.name}
                onChange={(e) => onUpdateCampaignName(e.target.value)}
                className="w-full bg-[#10141C] border border-[#293245] rounded-md px-2.5 py-1.5 text-sm font-medium text-[#F1F5F9] focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Player View Sync & Share */}
            <div className="p-3 rounded-lg bg-[#10141C] border border-[#262E3E] space-y-2.5">
              <div className="text-xs font-semibold text-[#F8FAFC]">
                DM & Player Storage Sync
              </div>
              <p className="text-[11px] text-[#8A94A6] leading-relaxed">
                Sanitizes traps, enemy stats, and Fog of War for your Player View storage and remote Upstash player links.
              </p>

              <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                <span>Live Auto-Sync Player Tab</span>
                <input
                  type="checkbox"
                  checked={autoSyncPlayer}
                  onChange={onToggleAutoSyncPlayer}
                  className="accent-amber-500 w-4 h-4"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onPushPlayerSync}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-[#11151C] text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Push Sync</span>
                </button>
                <a
                  href={
                    workspace
                      ? `?mode=player&w=${encodeURIComponent(workspace.id)}&c=${encodeURIComponent(campaign.id)}`
                      : `?mode=player&c=${encodeURIComponent(campaign.id)}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md bg-[#222A3A] hover:bg-[#2C364B] text-[#E2E8F0] text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Player Tab</span>
                </a>
              </div>

              <button
                type="button"
                onClick={onCopyPlayerLink}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#171D29] border border-[#2C364B] hover:border-amber-500/60 text-xs font-medium text-[#E2E8F0] transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-amber-400" />
                <span>Copy Shareable Player Link</span>
              </button>

              <div className="pt-2 border-t border-[#1F2736] space-y-1.5">
                <button
                  type="button"
                  onClick={onVerifyStorage}
                  className="w-full px-3 py-1.5 rounded bg-[#151B26] border border-[#283244] hover:border-[#3D4B66] text-[11px] font-medium text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  Verify DM & Player Storage
                </button>
                {storageReport && (
                  <p className="font-mono text-[11px] text-emerald-300 tabular-nums">
                    {storageReport}
                  </p>
                )}
              </div>
            </div>

            {/* DM Access Password Lock */}
            <div className="p-3 rounded-lg bg-[#10141C] border border-[#262E3E] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>DM Access Password</span>
                </span>
                <span className="font-mono text-[11px] text-[#8A94A6]">
                  {dmPasswordSet ? 'Active' : 'Unprotected'}
                </span>
              </div>
              <p className="text-[11px] text-[#8A94A6] leading-relaxed">
                Require a password before anyone can unlock or switch into DM View on this browser.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = dmPasswordDraft.trim();
                  if (!trimmed) return;
                  onSetDmPassword(trimmed);
                  setDmPasswordDraft('');
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="password"
                  value={dmPasswordDraft}
                  onChange={(e) => setDmPasswordDraft(e.target.value)}
                  placeholder={dmPasswordSet ? 'New DM password…' : 'Set DM password…'}
                  className="flex-1 min-w-0 bg-[#171C26] border border-[#293245] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-[#11151C] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {dmPasswordSet ? 'Update' : 'Set'}
                </button>
              </form>

              {dmPasswordSet && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onLockDmView}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#222A3A] hover:bg-[#2C364B] text-xs font-medium text-amber-200 transition-colors cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Lock DM Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRemoveDmPassword}
                    className="px-2.5 py-1.5 rounded bg-[#171C26] border border-[#293245] hover:border-red-500/50 text-xs text-[#94A3B8] hover:text-red-300 transition-colors cursor-pointer"
                  >
                    Remove Lock
                  </button>
                </div>
              )}
            </div>

            {/* DM Stored Maps List */}
            <div className="space-y-2 pt-2 border-t border-[#262E3E]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#CBD5E1]">
                  DM Campaign Maps ({campaign.maps.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onDuplicateCampaignMap}
                    className="px-2 py-1 rounded bg-[#222A3A] hover:bg-[#2C364B] text-[11px] text-[#E2E8F0] transition-colors cursor-pointer"
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={onAddCampaignMap}
                    className="flex items-center gap-1 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-medium text-amber-200 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Map</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {campaign.maps.map((m) => {
                  const isActive = m.id === campaign.activeMapId;
                  return (
                    <div
                      key={m.id}
                      onClick={() => onSelectCampaignMap(m.id)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border text-xs transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#232B3B] border-amber-500/70 text-white'
                          : 'bg-[#10141C] border-[#242C3D] text-[#CBD5E1] hover:border-[#3A4660]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">{m.title}</div>
                        <div className="font-mono text-[11px] text-[#8A94A6] tabular-nums">
                          {m.cols}×{m.rows} · {m.combatants.length} pcs ·{' '}
                          {m.objects.length} obj
                        </div>
                      </div>
                      {campaign.maps.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCampaignMap(m.id);
                          }}
                          title="Delete map from campaign"
                          className="p-1 rounded text-[#64748B] hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Non-destructive Example Templates */}
            <div className="space-y-2 pt-2 border-t border-[#262E3E]">
              <div>
                <div className="text-xs font-semibold text-[#CBD5E1]">
                  Example Encounters
                </div>
                <p className="text-[11px] text-[#8A94A6]">
                  Adds a new map to your campaign without overwriting your current map.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ENCOUNTER_PRESETS.filter((p) => p.id !== 'blank-board').map(
                  (preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onAddExampleMap(preset.id)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#10141C] border border-[#242C3D] hover:border-amber-500/60 text-xs text-[#CBD5E1] hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-amber-400 shrink-0" />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Full Campaign JSON Backup */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#262E3E]">
              <button
                type="button"
                onClick={onExportCampaignJson}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#10141C] border border-[#293245] hover:border-[#3B4863] text-xs text-[#CBD5E1] transition-colors cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>Backup All</span>
              </button>
              <button
                type="button"
                onClick={() => campaignFileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#10141C] border border-[#293245] hover:border-[#3B4863] text-xs text-[#CBD5E1] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Restore All</span>
              </button>
              <input
                ref={campaignFileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportCampaignJson(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-4">
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Generate pixel-aligned top-down maps sized to standard Virtual Tabletop grids (Roll20, Foundry VTT, Owlbear Rodeo).
            </p>

            <div>
              <span className="block text-[11px] font-medium text-[#8A94A6] mb-1.5">
                VTT Grid Resolution
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {([70, 140] as const).map((px) => (
                  <button
                    key={px}
                    type="button"
                    onClick={() => onChangeExportConfig({ pxPerSquare: px })}
                    className={`px-2.5 py-2 rounded-md text-xs font-medium border text-left transition-colors cursor-pointer ${
                      exportConfig.pxPerSquare === px
                        ? 'bg-[#242D3E] border-amber-500/70 text-white'
                        : 'bg-[#10141C] border-[#293245] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <div className="font-mono tabular-nums">{px} px/sq</div>
                    <div className="text-[11px] text-[#8A94A6]">
                      {px === 70 ? 'Roll20 Standard' : 'Foundry HD'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[#8A94A6] mb-1.5">
                Export Layer Visibility
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeExportConfig({ mode: 'player' })}
                  className={`px-2.5 py-2 rounded-md text-xs font-medium border text-left transition-colors cursor-pointer ${
                    exportConfig.mode === 'player'
                      ? 'bg-[#242D3E] border-amber-500/70 text-white'
                      : 'bg-[#10141C] border-[#293245] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <div>Player Map</div>
                  <div className="text-[11px] text-[#8A94A6]">Hides GM traps</div>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeExportConfig({ mode: 'gm' })}
                  className={`px-2.5 py-2 rounded-md text-xs font-medium border text-left transition-colors cursor-pointer ${
                    exportConfig.mode === 'gm'
                      ? 'bg-[#242D3E] border-amber-500/70 text-white'
                      : 'bg-[#10141C] border-[#293245] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <div>GM Reference</div>
                  <div className="text-[11px] text-[#8A94A6]">All traps & auras</div>
                </button>
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[#8A94A6] mb-1.5">
                Grid Line Weight
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#10141C] rounded-lg border border-[#232A38]">
                {(['crisp', 'subtle', 'gridless'] as GridStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => onChangeExportConfig({ gridStyle: style })}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                      exportConfig.gridStyle === style
                        ? 'bg-[#263042] text-white'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                <span>Include Coordinate Rim (A1–Z)</span>
                <input
                  type="checkbox"
                  checked={exportConfig.includeCoordinates}
                  onChange={(e) =>
                    onChangeExportConfig({ includeCoordinates: e.target.checked })
                  }
                  className="accent-amber-500 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                <span>Include Token Nameplates</span>
                <input
                  type="checkbox"
                  checked={exportConfig.includeLabels}
                  onChange={(e) =>
                    onChangeExportConfig({ includeLabels: e.target.checked })
                  }
                  className="accent-amber-500 w-4 h-4"
                />
              </label>

              {exportConfig.mode === 'player' && (
                <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                  <span>Bake Active Fog of War</span>
                  <input
                    type="checkbox"
                    checked={exportConfig.applyFogOfWar}
                    onChange={(e) =>
                      onChangeExportConfig({ applyFogOfWar: e.target.checked })
                    }
                    className="accent-sky-500 w-4 h-4"
                  />
                </label>
              )}
            </div>

            <div className="p-3 rounded-lg bg-[#10141C] border border-[#242C3D] flex items-center justify-between text-xs">
              <span className="text-[#8A94A6]">Output Dimensions</span>
              <span className="font-mono font-semibold text-[#F1F5F9] tabular-nums">
                {outWidth} × {outHeight} px
              </span>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={isExporting}
                onClick={onDownloadPng}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11151C] text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isExporting ? 'Rendering PNG…' : 'Download VTT PNG'}</span>
              </button>

              <button
                type="button"
                onClick={onDownloadSvg}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#222A3A] hover:bg-[#2C364B] text-[#E2E8F0] text-xs font-medium transition-colors cursor-pointer"
              >
                <FileCode2 className="w-4 h-4" />
                <span>Download Vector SVG</span>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#262E3E]">
                <button
                  type="button"
                  onClick={onExportJson}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#10141C] border border-[#293245] hover:border-[#3B4863] text-xs text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  <span>Save Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => mapFileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#10141C] border border-[#293245] hover:border-[#3B4863] text-xs text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load Map</span>
                </button>
                <input
                  ref={mapFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportJson(file);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
