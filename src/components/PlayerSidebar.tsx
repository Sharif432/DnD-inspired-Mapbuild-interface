import React from 'react';
import { CHESS_CATALOG } from '../data/presets';
import { EncounterState, formatCoord } from '../types/map';
import { getSquareFogState } from '../utils/fogOfWar';
import { Eye, Shield } from 'lucide-react';

interface PlayerSidebarProps {
  campaignName: string;
  encounter: EncounterState;
  visibleSquares: Set<string>;
  selectedId: string | null;
  isRemoteShare: boolean;
  lastSyncedAt: string | null;
  onSelectEntity: (id: string, col: number, row: number) => void;
  onSwitchToDm?: () => void;
}

export const PlayerSidebar: React.FC<PlayerSidebarProps> = ({
  campaignName,
  encounter,
  visibleSquares,
  selectedId,
  isRemoteShare,
  lastSyncedAt,
  onSelectEntity,
  onSwitchToDm,
}) => {
  const allies = encounter.combatants.filter((c) => c.faction === 'ally');
  const spottedEnemies = encounter.combatants.filter((c) => {
    if (c.faction === 'ally') return false;
    const fog = getSquareFogState(c.col, c.row, encounter, visibleSquares);
    return fog === 'visible';
  });

  const visibleObjects = encounter.objects.filter((o) => {
    if (o.hiddenFromPlayers) return false;
    const fog = getSquareFogState(o.col, o.row, encounter, visibleSquares);
    return fog !== 'hidden';
  });

  const selectedEntity =
    [...allies, ...spottedEnemies].find((c) => c.id === selectedId) ??
    visibleObjects.find((o) => o.id === selectedId) ??
    null;

  return (
    <aside className="w-72 shrink-0 bg-[#171C26] border-l border-[#272F3F] flex flex-col h-full overflow-hidden">
      <div className="p-4 border-b border-[#272F3F] space-y-1">
        <div className="text-xs font-medium text-[#8A94A6] truncate">
          {campaignName}
        </div>
        <h2 className="text-sm font-semibold text-[#F8FAFC] truncate">
          {encounter.title}
        </h2>
        <div className="flex items-center gap-2 text-[11px] text-[#8A94A6] tabular-nums">
          <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>
            {isRemoteShare
              ? 'Shared Player Map'
              : lastSyncedAt
              ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : 'Live Player View'}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {/* Party Chess Pieces */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#CBD5E1]">
            Party Combatants ({allies.length})
          </div>
          {allies.length === 0 ? (
            <p className="text-xs text-[#6E7A91]">
              No party pieces deployed on the board yet.
            </p>
          ) : (
            <div className="space-y-1">
              {allies.map((c) => {
                const meta = CHESS_CATALOG.find((m) => m.rank === c.rank);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectEntity(c.id, c.col, c.row)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded text-left text-xs transition-colors cursor-pointer ${
                      selectedId === c.id
                        ? 'bg-[#263042] text-white'
                        : 'bg-[#12161F] hover:bg-[#1E2533] text-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] text-amber-300 w-6 shrink-0 tabular-nums">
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
                      <div className="min-w-0">
                        <div className="font-medium truncate">{c.name}</div>
                        {c.roleNote && (
                          <div className="text-[11px] text-[#8A94A6] truncate">
                            {c.roleNote}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-sky-300 shrink-0 tabular-nums">
                      {c.visionFt ?? 30}ft
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Spotted Hostiles / Neutrals */}
        <div className="space-y-2 pt-3 border-t border-[#262E3E]">
          <div className="text-xs font-semibold text-[#CBD5E1]">
            In Line of Sight ({spottedEnemies.length})
          </div>
          {spottedEnemies.length === 0 ? (
            <p className="text-xs text-[#6E7A91]">
              No other combatants currently visible in player sight range.
            </p>
          ) : (
            <div className="space-y-1">
              {spottedEnemies.map((c) => {
                const meta = CHESS_CATALOG.find((m) => m.rank === c.rank);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectEntity(c.id, c.col, c.row)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                      selectedId === c.id
                        ? 'bg-[#263042] text-white'
                        : 'hover:bg-[#1E2533] text-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] text-amber-300 w-6 shrink-0 tabular-nums">
                        {formatCoord(c.col, c.row)}
                      </span>
                      <span className="text-sm leading-none shrink-0">
                        {meta?.symbol}
                      </span>
                      <span className="truncate font-medium">{c.name}</span>
                    </div>
                    {c.bloodied && (
                      <span className="text-[11px] text-red-400 shrink-0">
                        Bloodied
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Discovered Checker Objects */}
        {visibleObjects.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-[#262E3E]">
            <div className="text-xs font-semibold text-[#CBD5E1]">
              Discovered Objects ({visibleObjects.length})
            </div>
            <div className="space-y-1">
              {visibleObjects.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectEntity(o.id, o.col, o.row)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                    selectedId === o.id
                      ? 'bg-[#263042] text-white'
                      : 'hover:bg-[#1E2533] text-[#CBD5E1]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] text-amber-300 w-6 shrink-0 tabular-nums">
                      {formatCoord(o.col, o.row)}
                    </span>
                    <span className="truncate">{o.name}</span>
                  </div>
                  <span className="text-[11px] text-[#8A94A6] capitalize shrink-0">
                    {o.state}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {selectedEntity && 'faction' in selectedEntity && selectedEntity.faction === 'ally' && (
          <div className="p-3 rounded-lg bg-[#10141C] border border-[#262E3E] space-y-1">
            <div className="text-xs font-semibold text-white">
              {selectedEntity.name}
            </div>
            <div className="text-[11px] text-[#94A3B8] font-mono tabular-nums">
              HP {selectedEntity.hp} · AC {selectedEntity.ac} · Sight{' '}
              {selectedEntity.visionFt ?? 30} ft
            </div>
          </div>
        )}
      </div>

      {!isRemoteShare && onSwitchToDm && (
        <div className="p-3 border-t border-[#272F3F] bg-[#141821]">
          <button
            type="button"
            onClick={onSwitchToDm}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-[#222A3A] hover:bg-[#2C364B] text-xs font-medium text-[#E2E8F0] transition-colors cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span>Return to DM Studio</span>
          </button>
        </div>
      )}
    </aside>
  );
};
