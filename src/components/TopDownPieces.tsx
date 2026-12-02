import React from 'react';
import {
  CheckerKind,
  CheckerObject,
  ChessRank,
  CombatantToken,
  Faction,
  TerrainType,
} from '../types/map';
import { ThemePalette } from '../data/presets';

interface TerrainCellProps {
  type: TerrainType;
  theme: ThemePalette;
  x?: number;
  y?: number;
  size?: number;
}

export const TerrainCellSvg: React.FC<TerrainCellProps> = ({
  type,
  theme,
  x = 0,
  y = 0,
  size = 100,
}) => {
  if (type === 'clear') return null;

  const s = size / 100;

  return (
    <g transform={`translate(${x}, ${y}) scale(${s})`}>
      {type === 'wall' && (
        <g>
          <rect
            x="4"
            y="4"
            width="92"
            height="92"
            rx="4"
            fill={theme.wallFill}
            stroke={theme.wallStroke}
            strokeWidth="3"
          />
          <rect
            x="12"
            y="12"
            width="76"
            height="76"
            rx="2"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="2"
          />
          <path
            d="M12 50 H88 M50 12 V50 M30 50 V88 M70 50 V88"
            stroke={theme.wallStroke}
            strokeWidth="2"
            opacity="0.55"
          />
          <path
            d="M18 18 L82 82 M82 18 L18 82"
            stroke="rgba(255,255,255,0.07)"
            strokeWidth="2"
          />
        </g>
      )}

      {type === 'rubble' && (
        <g>
          <path
            d="M10 90 L90 10 M35 90 L90 35 M10 65 L65 10"
            stroke="rgba(17,21,28,0.22)"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <polygon points="18,28 32,20 38,34 22,40" fill="#5B6270" stroke="#1E232D" strokeWidth="2" />
          <polygon points="58,18 76,22 72,38 54,32" fill="#6F7787" stroke="#1E232D" strokeWidth="2" />
          <polygon points="36,54 54,48 60,64 42,70" fill="#525866" stroke="#1E232D" strokeWidth="2" />
          <polygon points="68,62 84,66 78,82 62,76" fill="#687080" stroke="#1E232D" strokeWidth="2" />
          <polygon points="18,68 30,66 32,80 16,82" fill="#737B8C" stroke="#1E232D" strokeWidth="2" />
        </g>
      )}

      {type === 'water' && (
        <g>
          <rect x="0" y="0" width="100" height="100" fill="#1D5C82" fillOpacity="0.62" />
          <path
            d="M14 28 Q 28 20, 42 28 T 70 28 T 88 28"
            fill="none"
            stroke="#93C5FD"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d="M12 54 Q 26 46, 40 54 T 68 54 T 86 54"
            fill="none"
            stroke="#BAE6FD"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.45"
          />
          <path
            d="M18 78 Q 34 71, 48 78 T 78 78"
            fill="none"
            stroke="#93C5FD"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.5"
          />
        </g>
      )}

      {type === 'chasm' && (
        <g>
          <rect x="0" y="0" width="100" height="100" fill="#090B10" />
          <path
            d="M4 4 L96 4 L96 96 L4 96 Z"
            fill="none"
            stroke="#2B3242"
            strokeWidth="3"
          />
          <path
            d="M12 12 L24 22 L18 34 L28 46 M88 14 L76 26 L82 40 M14 86 L28 74 L42 82 M84 86 L70 72 L58 80"
            fill="none"
            stroke="#364054"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="50" cy="50" r="18" fill="none" stroke="#181D27" strokeWidth="2" strokeDasharray="3 4" />
        </g>
      )}

      {type === 'dais' && (
        <g>
          <rect
            x="4"
            y="4"
            width="92"
            height="92"
            fill={theme.daisFill}
            stroke={theme.daisStroke}
            strokeWidth="3"
          />
          <rect
            x="12"
            y="12"
            width="76"
            height="76"
            fill="none"
            stroke="rgba(255,255,255,0.32)"
            strokeWidth="2"
          />
          <rect
            x="14"
            y="14"
            width="72"
            height="72"
            fill="none"
            stroke="rgba(0,0,0,0.2)"
            strokeWidth="1.5"
          />
          <circle cx="16" cy="16" r="2.5" fill={theme.daisStroke} />
          <circle cx="84" cy="16" r="2.5" fill={theme.daisStroke} />
          <circle cx="16" cy="84" r="2.5" fill={theme.daisStroke} />
          <circle cx="84" cy="84" r="2.5" fill={theme.daisStroke} />
        </g>
      )}

      {type === 'door' && (
        <g>
          <rect x="0" y="18" width="16" height="64" fill={theme.wallFill} stroke={theme.wallStroke} strokeWidth="2.5" />
          <rect x="84" y="18" width="16" height="64" fill={theme.wallFill} stroke={theme.wallStroke} strokeWidth="2.5" />
          <rect x="16" y="42" width="68" height="16" fill="#7C5329" stroke="#2D1B09" strokeWidth="2.5" />
          <line x1="50" y1="42" x2="50" y2="58" stroke="#2D1B09" strokeWidth="2" />
          <circle cx="44" cy="50" r="2.5" fill="#F59E0B" />
          <circle cx="56" cy="50" r="2.5" fill="#F59E0B" />
        </g>
      )}

      {type === 'foliage' && (
        <g>
          <circle cx="34" cy="36" r="21" fill="#2A5739" stroke="#142B1C" strokeWidth="2.5" />
          <circle cx="64" cy="34" r="20" fill="#326643" stroke="#142B1C" strokeWidth="2.5" />
          <circle cx="52" cy="64" r="22" fill="#2E5F3E" stroke="#142B1C" strokeWidth="2.5" />
          <circle cx="30" cy="64" r="16" fill="#3A754D" stroke="#142B1C" strokeWidth="2" />
          <circle cx="70" cy="62" r="15" fill="#3A754D" stroke="#142B1C" strokeWidth="2" />
          <circle cx="48" cy="46" r="14" fill="#46895B" opacity="0.85" />
        </g>
      )}
    </g>
  );
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getFactionStyle(faction: Faction, customColor?: string) {
  if (faction === 'ally') {
    const rim = customColor?.trim() ? customColor.trim() : '#3B82F6';
    return {
      base: '#F5F0E4',
      inner: customColor?.trim() ? '#EAE3D2' : '#DFD7C5',
      ink: '#1C222E',
      rim,
      accent: customColor?.trim() ? rim : '#1C222E',
      aura: hexToRgba(rim, 0.35),
      hasCustom: Boolean(customColor?.trim()),
    };
  }
  if (faction === 'enemy') {
    return {
      base: '#1C212B',
      inner: '#2B3242',
      ink: '#F3F4F6',
      rim: '#DC2626',
      accent: '#EF4444',
      aura: 'rgba(220, 38, 38, 0.35)',
      hasCustom: false,
    };
  }
  return {
    base: '#D99B38',
    inner: '#B57B20',
    ink: '#1F1607',
    rim: '#F59E0B',
    accent: '#1F1607',
    aura: 'rgba(245, 158, 11, 0.35)',
    hasCustom: false,
  };
}

export const ChessSilhouetteGlyph: React.FC<{
  rank: ChessRank;
  faction: Faction;
  customColor?: string;
  badge?: string;
}> = ({ rank, faction, customColor, badge }) => {
  const f = getFactionStyle(faction, customColor);
  const accent = f.accent;

  return (
    <g>
      {/* Turned pedestal collar */}
      <circle cx="50" cy="50" r="37" fill={f.base} stroke={f.ink} strokeWidth="2.5" />
      <circle
        cx="50"
        cy="50"
        r="31"
        fill={f.inner}
        stroke={f.rim}
        strokeWidth={f.hasCustom ? 3.8 : 2.2}
      />

      {rank === 'king' && (
        <g>
          {/* Scalloped royal crown + central cross finial */}
          <circle cx="50" cy="50" r="22" fill={f.base} stroke={f.ink} strokeWidth="2" />
          <path
            d="M46 31 H54 V46 H69 V54 H54 V69 H46 V54 H31 V46 H46 Z"
            fill={accent}
            stroke={f.base}
            strokeWidth="1.5"
          />
          <circle cx="50" cy="50" r="4" fill={f.base} />
        </g>
      )}

      {rank === 'queen' && (
        <g>
          {/* 8-point coronet star + jewel center */}
          <polygon
            points="50,25 56,39 71,32 62,46 75,50 62,54 71,68 56,61 50,75 44,61 29,68 38,54 25,50 38,46 29,32 44,39"
            fill={f.base}
            stroke={f.ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="50" r="8" fill={accent} />
          <circle cx="50" cy="50" r="3" fill={f.base} />
        </g>
      )}

      {rank === 'rook' && (
        <g>
          {/* Top-down crenellated tower battlements */}
          <path
            d="M32 28 H44 V34 H56 V28 H68 V38 H72 V44 H66 V56 H72 V62 H68 V72 H56 V66 H44 V72 H32 V62 H28 V56 H34 V44 H28 V38 H32 Z"
            fill={f.base}
            stroke={f.ink}
            strokeWidth="2.2"
            strokeLinejoin="miter"
          />
          <rect x="41" y="41" width="18" height="18" fill={accent} rx="1.5" />
        </g>
      )}

      {rank === 'bishop' && (
        <g>
          {/* Sculpted mitre dome with unmistakable diagonal cleft */}
          <circle cx="50" cy="50" r="21" fill={f.base} stroke={f.ink} strokeWidth="2.2" />
          <path
            d="M35 35 L65 65"
            stroke={accent}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="50" cy="50" r="5" fill={f.base} stroke={f.ink} strokeWidth="1.5" />
        </g>
      )}

      {rank === 'knight' && (
        <g>
          {/* Top-down sculpted warhorse head & mane ridge facing 12 o'clock */}
          <path
            d="M50 25 L62 39 L59 54 L64 68 L50 63 L36 68 L41 54 L38 39 Z"
            fill={f.base}
            stroke={f.ink}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="50" y1="28" x2="50" y2="62" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="43" cy="40" r="2.2" fill={accent} />
          <circle cx="57" cy="40" r="2.2" fill={accent} />
        </g>
      )}

      {rank === 'pawn' && (
        <g>
          {/* Turned pawn dome */}
          <circle cx="50" cy="50" r="18" fill={f.base} stroke={f.ink} strokeWidth="2.2" />
          <circle cx="50" cy="50" r="8" fill={accent} />
        </g>
      )}

      {badge?.trim() && (
        <g transform="translate(8, 8)" pointerEvents="none">
          <circle cx="11" cy="11" r="11" fill={f.rim} stroke="#11151C" strokeWidth="2" />
          <text
            x="11"
            y="14.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={badge.trim().length >= 3 ? '7.5' : '9'}
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            {badge.trim().slice(0, 3).toUpperCase()}
          </text>
        </g>
      )}
    </g>
  );
};

interface ChessTokenSvgProps {
  token: CombatantToken;
  x?: number;
  y?: number;
  size?: number;
  selected?: boolean;
  showLabel?: boolean;
  showAura?: boolean;
}

export const ChessTokenSvg: React.FC<ChessTokenSvgProps> = ({
  token,
  x = 0,
  y = 0,
  size = 100,
  selected = false,
  showLabel = true,
  showAura = true,
}) => {
  const s = size / 100;
  const f = getFactionStyle(token.faction, token.customColor);
  const auraRadius = token.auraFt > 0 ? (token.auraFt / 5 + 0.5) * 100 : 0;

  return (
    <g transform={`translate(${x}, ${y}) scale(${s})`}>
      {/* Tactical Threat / Aura Ring */}
      {showAura && auraRadius > 0 && (
        <circle
          cx="50"
          cy="50"
          r={auraRadius}
          fill={f.aura}
          fillOpacity="0.16"
          stroke={f.rim}
          strokeWidth="2.5"
          strokeDasharray="8 6"
          pointerEvents="none"
        />
      )}

      {/* Drop shadow */}
      <circle cx="52" cy="54" r="38" fill="rgba(0,0,0,0.42)" />

      {/* Selection ring */}
      {selected && (
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="#F59E0B"
          strokeWidth="3.5"
        />
      )}

      {/* Rotatable piece body with directional facing notch */}
      <g transform={`rotate(${token.facingDeg}, 50, 50)`}>
        <polygon points="50,4 43,14 57,14" fill={f.rim} stroke="#0F172A" strokeWidth="1.5" />
        <ChessSilhouetteGlyph
          rank={token.rank}
          faction={token.faction}
          customColor={token.customColor}
        />
      </g>

      {/* Unique Party Crest / Initials Medallion (stays upright regardless of facing) */}
      {token.badge?.trim() && (
        <g transform="translate(8, 8)" pointerEvents="none">
          <circle
            cx="11"
            cy="11"
            r="11"
            fill={f.rim}
            stroke="#11151C"
            strokeWidth="2"
          />
          <text
            x="11"
            y="14.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={token.badge.trim().length >= 3 ? '7.5' : '9'}
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
          >
            {token.badge.trim().slice(0, 3).toUpperCase()}
          </text>
        </g>
      )}

      {/* Bloodied indicator corner badge */}
      {token.bloodied && (
        <g transform="translate(76, 12)">
          <circle cx="10" cy="10" r="10" fill="#DC2626" stroke="#11151C" strokeWidth="2" />
          <path d="M6 6 L14 14 M14 6 L6 14" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}

      {/* Compact legible VTT nameplate */}
      {showLabel && token.name.trim() && (
        <g transform="translate(50, 94)" pointerEvents="none">
          <rect
            x="-42"
            y="-10"
            width="84"
            height="17"
            rx="3"
            fill="rgba(15, 20, 28, 0.88)"
            stroke={f.rim}
            strokeWidth="1.2"
          />
          <text
            x="0"
            y="2.5"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="10.5"
            fontWeight="600"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            {token.name.length > 12 ? `${token.name.slice(0, 11)}…` : token.name}
          </text>
        </g>
      )}
    </g>
  );
};

function getCheckerStyle(kind: CheckerKind) {
  switch (kind) {
    case 'loot_crate':
    case 'treasure_chest':
    case 'relic':
      return {
        disc: '#D97706',
        groove: '#92400E',
        face: '#F59E0B',
        ink: '#1F1303',
      };
    case 'pressure_plate':
    case 'bear_trap':
    case 'glyph':
    case 'brazier':
      return {
        disc: '#B91C1C',
        groove: '#7F1D1D',
        face: '#EF4444',
        ink: '#FFF5F5',
      };
    case 'lever':
    case 'beacon':
      return {
        disc: '#0F766E',
        groove: '#134E4A',
        face: '#14B8A6',
        ink: '#042F2E',
      };
    case 'barrel':
    case 'barricade':
    default:
      return {
        disc: '#475569',
        groove: '#1E293B',
        face: '#64748B',
        ink: '#F8FAFC',
      };
  }
}

export const CheckerGlyph: React.FC<{ kind: CheckerKind }> = ({ kind }) => {
  const c = getCheckerStyle(kind);

  return (
    <g>
      {/* Classic ridged checker disc */}
      <circle cx="50" cy="50" r="35" fill={c.disc} stroke="#0F172A" strokeWidth="2.5" />
      <circle cx="50" cy="50" r="29" fill="none" stroke={c.groove} strokeWidth="2.5" />
      <circle cx="50" cy="50" r="23" fill={c.face} stroke={c.groove} strokeWidth="2" />

      {kind === 'loot_crate' && (
        <g stroke={c.ink} strokeWidth="2.2" fill="none">
          <rect x="37" y="37" width="26" height="26" rx="2" fill="rgba(255,255,255,0.22)" />
          <line x1="37" y1="37" x2="63" y2="63" />
          <line x1="63" y1="37" x2="37" y2="63" />
        </g>
      )}

      {kind === 'treasure_chest' && (
        <g stroke={c.ink} strokeWidth="2.2" fill="none">
          <rect x="34" y="39" width="32" height="22" rx="3" fill="rgba(255,255,255,0.2)" />
          <line x1="34" y1="49" x2="66" y2="49" />
          <rect x="46" y="46" width="8" height="7" fill={c.ink} rx="1" />
        </g>
      )}

      {kind === 'relic' && (
        <polygon
          points="50,31 64,50 50,69 36,50"
          fill="#FEF3C7"
          stroke={c.ink}
          strokeWidth="2.2"
        />
      )}

      {kind === 'pressure_plate' && (
        <g stroke={c.ink} strokeWidth="2.2" fill="none">
          <rect x="36" y="36" width="28" height="28" rx="2" />
          <rect x="42" y="42" width="16" height="16" fill={c.ink} fillOpacity="0.28" />
        </g>
      )}

      {kind === 'bear_trap' && (
        <g stroke={c.ink} strokeWidth="2.2" fill="none">
          <circle cx="50" cy="50" r="14" />
          <path d="M38 44 L44 50 L38 56 M62 44 L56 50 L62 56 M44 38 L50 44 L56 38 M44 62 L50 56 L56 62" />
        </g>
      )}

      {kind === 'glyph' && (
        <g stroke={c.ink} strokeWidth="2" fill="none">
          <polygon points="50,33 65,58 35,58" />
          <polygon points="50,67 65,42 35,42" />
        </g>
      )}

      {kind === 'brazier' && (
        <g>
          <circle cx="50" cy="50" r="13" fill="#450A0A" stroke={c.ink} strokeWidth="2" />
          <path
            d="M50 36 C56 44, 59 50, 54 58 C52 61, 48 61, 46 58 C41 50, 44 44, 50 36 Z"
            fill="#FBBF24"
          />
        </g>
      )}

      {kind === 'lever' && (
        <g stroke={c.ink} strokeWidth="2.5" strokeLinecap="round">
          <rect x="44" y="36" width="12" height="28" rx="3" fill="rgba(255,255,255,0.22)" />
          <line x1="50" y1="50" x2="62" y2="36" strokeWidth="3.5" />
          <circle cx="62" cy="36" r="4" fill="#F8FAFC" />
        </g>
      )}

      {kind === 'beacon' && (
        <g stroke={c.ink} strokeWidth="2.2" fill="none">
          <circle cx="50" cy="50" r="13" />
          <circle cx="50" cy="50" r="5" fill="#F8FAFC" />
          <path d="M50 31 V36 M50 64 V69 M31 50 H36 M64 50 H69" />
        </g>
      )}

      {kind === 'barrel' && (
        <g stroke={c.ink} strokeWidth="2.2" fill="none">
          <circle cx="50" cy="50" r="14" fill="rgba(255,255,255,0.16)" />
          <circle cx="50" cy="50" r="6" />
          <circle cx="56" cy="44" r="2" fill={c.ink} />
        </g>
      )}

      {kind === 'barricade' && (
        <g stroke={c.ink} strokeWidth="3" strokeLinecap="round">
          <line x1="35" y1="58" x2="65" y2="42" />
          <line x1="35" y1="42" x2="65" y2="58" />
          <line x1="50" y1="34" x2="50" y2="66" />
        </g>
      )}
    </g>
  );
};

interface CheckerTokenSvgProps {
  obj: CheckerObject;
  x?: number;
  y?: number;
  size?: number;
  selected?: boolean;
  showLabel?: boolean;
}

export const CheckerTokenSvg: React.FC<CheckerTokenSvgProps> = ({
  obj,
  x = 0,
  y = 0,
  size = 100,
  selected = false,
  showLabel = true,
}) => {
  const s = size / 100;
  const isSpent = obj.state !== 'active';

  return (
    <g
      transform={`translate(${x}, ${y}) scale(${s})`}
      opacity={obj.hiddenFromPlayers ? 0.78 : isSpent ? 0.52 : 1}
    >
      <circle cx="52" cy="54" r="35" fill="rgba(0,0,0,0.38)" />

      {selected && (
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke="#F59E0B"
          strokeWidth="3.5"
        />
      )}

      {/* Dashed amber warning halo for GM-hidden traps/objects */}
      {obj.hiddenFromPlayers && (
        <circle
          cx="50"
          cy="50"
          r="39"
          fill="none"
          stroke="#FBBF24"
          strokeWidth="2.5"
          strokeDasharray="6 4"
        />
      )}

      <CheckerGlyph kind={obj.kind} />

      {obj.hiddenFromPlayers && (
        <g transform="translate(74, 12)">
          <rect x="0" y="0" width="22" height="16" rx="3" fill="#11151C" stroke="#FBBF24" strokeWidth="1.5" />
          <text
            x="11"
            y="11.5"
            textAnchor="middle"
            fill="#FBBF24"
            fontSize="9"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            GM
          </text>
        </g>
      )}

      {showLabel && obj.name.trim() && (
        <g transform="translate(50, 94)" pointerEvents="none">
          <rect
            x="-40"
            y="-10"
            width="80"
            height="16"
            rx="3"
            fill="rgba(15, 20, 28, 0.85)"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1"
          />
          <text
            x="0"
            y="1.5"
            textAnchor="middle"
            fill="#E2E8F0"
            fontSize="9.8"
            fontWeight="500"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            {obj.name.length > 12 ? `${obj.name.slice(0, 11)}…` : obj.name}
          </text>
        </g>
      )}
    </g>
  );
};
