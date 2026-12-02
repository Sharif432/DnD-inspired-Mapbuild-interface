import {
  BoardTheme,
  CheckerCategory,
  CheckerKind,
  ChessRank,
  EncounterState,
  TerrainType,
  squareKey,
} from '../types/map';
import { computeVisibleSquares } from '../utils/fogOfWar';

export interface ThemePalette {
  id: BoardTheme;
  name: string;
  lightSquare: string;
  darkSquare: string;
  boardFrame: string;
  boardMargin: string;
  gridLine: string;
  coordInk: string;
  wallFill: string;
  wallStroke: string;
  daisFill: string;
  daisStroke: string;
}

export const BOARD_THEMES: Record<BoardTheme, ThemePalette> = {
  marble: {
    id: 'marble',
    name: 'Classic Marble',
    lightSquare: '#E7E2D8',
    darkSquare: '#7C8594',
    boardFrame: '#2A303C',
    boardMargin: '#1B2029',
    gridLine: 'rgba(17, 21, 28, 0.28)',
    coordInk: '#A7B0C0',
    wallFill: '#2A303B',
    wallStroke: '#141820',
    daisFill: '#CFC7B8',
    daisStroke: '#8F8675',
  },
  flagstone: {
    id: 'flagstone',
    name: 'Dungeon Flagstone',
    lightSquare: '#A5A8AE',
    darkSquare: '#646A75',
    boardFrame: '#262A33',
    boardMargin: '#171A21',
    gridLine: 'rgba(15, 18, 24, 0.35)',
    coordInk: '#9CA3AF',
    wallFill: '#242830',
    wallStroke: '#0E1015',
    daisFill: '#BFC2C7',
    daisStroke: '#4B515C',
  },
  parchment: {
    id: 'parchment',
    name: 'Aged Parchment',
    lightSquare: '#EFE4CE',
    darkSquare: '#C8B48E',
    boardFrame: '#4C3D2B',
    boardMargin: '#2E2419',
    gridLine: 'rgba(65, 48, 28, 0.28)',
    coordInk: '#D5C3A3',
    wallFill: '#493B2A',
    wallStroke: '#292016',
    daisFill: '#E1D1B3',
    daisStroke: '#8A7352',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Crypt',
    lightSquare: '#474F61',
    darkSquare: '#2A303D',
    boardFrame: '#161A22',
    boardMargin: '#0D1016',
    gridLine: 'rgba(226, 232, 240, 0.16)',
    coordInk: '#8A94A6',
    wallFill: '#12151C',
    wallStroke: '#06080B',
    daisFill: '#5B6478',
    daisStroke: '#8D99AE',
  },
};

export const BOARD_SIZES = [
  { id: '8x8', cols: 8, rows: 8, label: '8×8 · 40×40 ft' },
  { id: '10x10', cols: 10, rows: 10, label: '10×10 · 50×50 ft' },
  { id: '12x12', cols: 12, rows: 12, label: '12×12 · 60×60 ft' },
  { id: '16x12', cols: 16, rows: 12, label: '16×12 · 80×60 ft' },
] as const;

export interface TerrainMeta {
  id: TerrainType;
  name: string;
  rule: string;
  description: string;
}

export const TERRAIN_CATALOG: TerrainMeta[] = [
  {
    id: 'clear',
    name: 'Clear Floor',
    rule: 'Normal · 5 ft',
    description: 'Standard chessboard tile with unobstructed movement and sightlines.',
  },
  {
    id: 'wall',
    name: 'Stone Pillar / Wall',
    rule: 'Impassable · Blocks LoS',
    description: 'Solid masonry barrier providing full cover and blocking line of sight.',
  },
  {
    id: 'rubble',
    name: 'Rubble / Debris',
    rule: 'Difficult · 2× Cost',
    description: 'Broken stonework requiring 10 ft of movement per square.',
  },
  {
    id: 'water',
    name: 'Shallow Moat',
    rule: 'Difficult · 2× Cost',
    description: 'Waist-deep water slowing movement and extinguishing open flames.',
  },
  {
    id: 'chasm',
    name: 'Abyssal Chasm',
    rule: 'Hazard · Pitfall',
    description: 'Bottomless drop requiring jumping, flying, or bridge traversal.',
  },
  {
    id: 'dais',
    name: 'Elevated Dais',
    rule: '+5 ft High Ground',
    description: 'Raised stone platform granting tactical elevation and step cover.',
  },
  {
    id: 'door',
    name: 'Archway / Gate',
    rule: 'Chokepoint · Threshold',
    description: 'Reinforced threshold or portal connecting adjacent combat zones.',
  },
  {
    id: 'foliage',
    name: 'Briar / Foliage',
    rule: 'Half Cover · Obscured',
    description: 'Dense brush providing +2 AC half cover and light obscurement.',
  },
];

export interface ChessMeta {
  rank: ChessRank;
  title: string;
  archetype: string;
  defaultHp: string;
  defaultAc: string;
  symbol: string;
}

export const CHESS_CATALOG: ChessMeta[] = [
  {
    rank: 'king',
    title: 'King',
    archetype: 'Commander / Boss',
    defaultHp: '85',
    defaultAc: '18',
    symbol: '♔',
  },
  {
    rank: 'queen',
    title: 'Queen',
    archetype: 'Archmage / Elite',
    defaultHp: '64',
    defaultAc: '15',
    symbol: '♕',
  },
  {
    rank: 'rook',
    title: 'Rook',
    archetype: 'Juggernaut / Tank',
    defaultHp: '72',
    defaultAc: '19',
    symbol: '♖',
  },
  {
    rank: 'bishop',
    title: 'Bishop',
    archetype: 'Cleric / Caster',
    defaultHp: '46',
    defaultAc: '14',
    symbol: '♗',
  },
  {
    rank: 'knight',
    title: 'Knight',
    archetype: 'Skirmisher / Flanker',
    defaultHp: '52',
    defaultAc: '16',
    symbol: '♘',
  },
  {
    rank: 'pawn',
    title: 'Pawn',
    archetype: 'Guard / Minion',
    defaultHp: '22',
    defaultAc: '13',
    symbol: '♙',
  },
];

export const PARTY_COLOR_PALETTE = [
  { id: 'cobalt', label: 'Cobalt', hex: '#2563EB' },
  { id: 'emerald', label: 'Emerald', hex: '#059669' },
  { id: 'violet', label: 'Violet', hex: '#7C3AED' },
  { id: 'crimson', label: 'Crimson', hex: '#DC2626' },
  { id: 'amber', label: 'Gold', hex: '#D97706' },
  { id: 'cyan', label: 'Cyan', hex: '#0891B2' },
  { id: 'rose', label: 'Rose', hex: '#DB2777' },
  { id: 'slate', label: 'Steel', hex: '#475569' },
] as const;

export function derivePartyBadge(name: string): string {
  const cleaned = name.trim().replace(/[^a-zA-Z0-9 ]+/g, '');
  if (!cleaned) return 'P';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export interface CheckerMeta {
  kind: CheckerKind;
  category: CheckerCategory;
  name: string;
  defaultDc: string;
  defaultDetails: string;
  defaultHidden: boolean;
}

export const CHECKER_CATALOG: CheckerMeta[] = [
  {
    kind: 'loot_crate',
    category: 'loot',
    name: 'Supply Crate',
    defaultDc: 'DC 12',
    defaultDetails: '2× Healing Potions, 45 gp, Alchemist Fire',
    defaultHidden: false,
  },
  {
    kind: 'treasure_chest',
    category: 'loot',
    name: 'Ironbound Chest',
    defaultDc: 'DC 15',
    defaultDetails: 'Locked · 180 gp, +1 Dagger, Scroll of Misty Step',
    defaultHidden: false,
  },
  {
    kind: 'relic',
    category: 'loot',
    name: 'Arcane Relic',
    defaultDc: 'DC 14',
    defaultDetails: 'Objective item · Radiates dim 10 ft light',
    defaultHidden: false,
  },
  {
    kind: 'pressure_plate',
    category: 'trap',
    name: 'Pressure Plate',
    defaultDc: 'DC 14',
    defaultDetails: 'DEX save or 2d8 piercing dart volley',
    defaultHidden: true,
  },
  {
    kind: 'bear_trap',
    category: 'trap',
    name: 'Snare / Spike Trap',
    defaultDc: 'DC 13',
    defaultDetails: 'Restrained on fail · 1d10 piercing damage',
    defaultHidden: true,
  },
  {
    kind: 'glyph',
    category: 'trap',
    name: 'Warding Glyph',
    defaultDc: 'DC 15',
    defaultDetails: '10 ft radius explosive rune · 3d8 force damage',
    defaultHidden: true,
  },
  {
    kind: 'brazier',
    category: 'trap',
    name: 'Fire Brazier',
    defaultDc: 'DC 12',
    defaultDetails: 'Can be toppled to ignite adjacent 5 ft squares',
    defaultHidden: false,
  },
  {
    kind: 'lever',
    category: 'mechanism',
    name: 'Gate Lever',
    defaultDc: 'Action',
    defaultDetails: 'Toggles linked portcullis or bridge lock',
    defaultHidden: false,
  },
  {
    kind: 'beacon',
    category: 'mechanism',
    name: 'Rune Beacon',
    defaultDc: 'DC 13',
    defaultDetails: 'Arcana check to dispel ward barrier',
    defaultHidden: false,
  },
  {
    kind: 'barrel',
    category: 'obstacle',
    name: 'Powder Keg',
    defaultDc: 'AC 11',
    defaultDetails: 'HP 10 · Explodes in 10 ft radius (3d6 fire)',
    defaultHidden: false,
  },
  {
    kind: 'barricade',
    category: 'obstacle',
    name: 'Spiked Barricade',
    defaultDc: 'Half Cover',
    defaultDetails: '+2 AC cover · Difficult terrain to vault',
    defaultHidden: false,
  },
];

function buildTerrainMap(entries: Array<[number, number, TerrainType]>): Record<string, TerrainType> {
  const out: Record<string, TerrainType> = {};
  for (const [c, r, t] of entries) {
    if (t !== 'clear') out[squareKey(c, r)] = t;
  }
  return out;
}

function withInitialFog(state: Omit<EncounterState, 'exploredSquares'>): EncounterState {
  const full: EncounterState = { ...state, exploredSquares: {} };
  const visible = computeVisibleSquares(full);
  const explored: Record<string, boolean> = {};
  visible.forEach((k) => {
    explored[k] = true;
  });
  return { ...full, exploredSquares: explored };
}

export interface EncounterPreset {
  id: string;
  label: string;
  state: EncounterState;
}

export const ENCOUNTER_PRESETS: EncounterPreset[] = [
  {
    id: 'sunken-vault',
    label: 'Sunken Vault',
    state: withInitialFog({
      id: 'sunken-vault',
      title: 'The Sunken Vault',
      cols: 10,
      rows: 10,
      theme: 'marble',
      fog: { enabled: true, wallsBlockSight: true, rememberExplored: true },
      terrain: buildTerrainMap([
        [0, 0, 'wall'], [1, 0, 'wall'], [8, 0, 'wall'], [9, 0, 'wall'],
        [0, 1, 'wall'], [9, 1, 'wall'],
        [2, 2, 'wall'], [7, 2, 'wall'],
        [4, 1, 'dais'], [5, 1, 'dais'], [4, 2, 'dais'], [5, 2, 'dais'],
        [1, 4, 'water'], [2, 4, 'water'], [3, 4, 'water'], [6, 4, 'water'], [7, 4, 'water'], [8, 4, 'water'],
        [1, 5, 'water'], [2, 5, 'water'], [7, 5, 'water'], [8, 5, 'water'],
        [4, 5, 'rubble'], [5, 5, 'rubble'],
        [2, 7, 'wall'], [7, 7, 'wall'],
        [4, 9, 'door'], [5, 9, 'door'],
      ]),
      combatants: [
        {
          id: 'sv-c1', col: 4, row: 1, rank: 'king', faction: 'enemy',
          name: 'Vault Warden', roleNote: 'Construct Boss', hp: '98', ac: '19',
          auraFt: 10, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'sv-c2', col: 3, row: 2, rank: 'rook', faction: 'enemy',
          name: 'Shield Golem', roleNote: 'Heavy Guardian', hp: '68', ac: '18',
          auraFt: 5, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'sv-c3', col: 6, row: 2, rank: 'bishop', faction: 'enemy',
          name: 'Dusk Arcanist', roleNote: 'Spellcaster', hp: '44', ac: '14',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'sv-c4', col: 1, row: 6, rank: 'pawn', faction: 'enemy',
          name: 'Sentry A', roleNote: 'Crossbowman', hp: '22', ac: '13',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'sv-c5', col: 8, row: 6, rank: 'pawn', faction: 'enemy',
          name: 'Sentry B', roleNote: 'Crossbowman', hp: '22', ac: '13',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'sv-p1', col: 4, row: 8, rank: 'rook', faction: 'ally',
          name: 'Bram', roleNote: 'Paladin', hp: '54', ac: '19',
          auraFt: 10, visionFt: 25, facingDeg: 0, bloodied: false,
        },
        {
          id: 'sv-p2', col: 5, row: 8, rank: 'knight', faction: 'ally',
          name: 'Lyra', roleNote: 'Rogue', hp: '38', ac: '16',
          auraFt: 0, visionFt: 30, facingDeg: 0, bloodied: false,
        },
        {
          id: 'sv-p3', col: 3, row: 9, rank: 'queen', faction: 'ally',
          name: 'Seraphina', roleNote: 'Wizard', hp: '32', ac: '14',
          auraFt: 0, visionFt: 25, facingDeg: 0, bloodied: false,
        },
        {
          id: 'sv-p4', col: 6, row: 9, rank: 'bishop', faction: 'ally',
          name: 'Oren', roleNote: 'Cleric', hp: '41', ac: '17',
          auraFt: 0, visionFt: 25, facingDeg: 0, bloodied: false,
        },
      ],
      objects: [
        {
          id: 'sv-o1', col: 5, row: 1, kind: 'treasure_chest', category: 'loot',
          name: 'Sunstone Coffer', dc: 'DC 15', details: '240 gp, +1 Shield, Vault Key',
          hiddenFromPlayers: false, state: 'active',
        },
        {
          id: 'sv-o2', col: 0, row: 3, kind: 'loot_crate', category: 'loot',
          name: 'Supply Crate', dc: 'DC 12', details: '2× Healing Potions, Rope',
          hiddenFromPlayers: false, state: 'active',
        },
        {
          id: 'sv-o3', col: 4, row: 4, kind: 'pressure_plate', category: 'trap',
          name: 'Bridge Plate', dc: 'DC 14', details: 'Dart volley · 2d8 piercing',
          hiddenFromPlayers: true, state: 'active',
        },
        {
          id: 'sv-o4', col: 5, row: 6, kind: 'glyph', category: 'trap',
          name: 'Frost Rune', dc: 'DC 15', details: '10 ft cold burst · 3d6 cold',
          hiddenFromPlayers: true, state: 'active',
        },
        {
          id: 'sv-o5', col: 9, row: 3, kind: 'lever', category: 'mechanism',
          name: 'Drain Valve', dc: 'Action', details: 'Drains the moat in 1 round',
          hiddenFromPlayers: false, state: 'active',
        },
      ],
    }),
  },
  {
    id: 'ambush-bridge',
    label: 'Ambush Bridge',
    state: withInitialFog({
      id: 'ambush-bridge',
      title: 'Gorge Ambush Crossing',
      cols: 12,
      rows: 12,
      theme: 'flagstone',
      fog: { enabled: true, wallsBlockSight: true, rememberExplored: true },
      terrain: buildTerrainMap([
        [0, 5, 'chasm'], [1, 5, 'chasm'], [2, 5, 'chasm'], [3, 5, 'chasm'],
        [8, 5, 'chasm'], [9, 5, 'chasm'], [10, 5, 'chasm'], [11, 5, 'chasm'],
        [0, 6, 'chasm'], [1, 6, 'chasm'], [2, 6, 'chasm'], [3, 6, 'chasm'],
        [8, 6, 'chasm'], [9, 6, 'chasm'], [10, 6, 'chasm'], [11, 6, 'chasm'],
        [4, 5, 'dais'], [5, 5, 'dais'], [6, 5, 'dais'], [7, 5, 'dais'],
        [4, 6, 'dais'], [5, 6, 'dais'], [6, 6, 'dais'], [7, 6, 'dais'],
        [2, 2, 'foliage'], [3, 2, 'foliage'], [8, 2, 'foliage'], [9, 2, 'foliage'],
        [1, 9, 'foliage'], [2, 9, 'foliage'], [9, 9, 'foliage'], [10, 9, 'foliage'],
        [5, 3, 'rubble'], [6, 8, 'rubble'],
        [3, 4, 'wall'], [8, 4, 'wall'], [3, 7, 'wall'], [8, 7, 'wall'],
      ]),
      combatants: [
        {
          id: 'ab-e1', col: 5, row: 2, rank: 'king', faction: 'enemy',
          name: 'Hobgoblin Captain', roleNote: 'Warlord', hp: '78', ac: '18',
          auraFt: 10, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'ab-e2', col: 2, row: 3, rank: 'knight', faction: 'enemy',
          name: 'Worg Rider W', roleNote: 'Flanker', hp: '45', ac: '15',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'ab-e3', col: 9, row: 3, rank: 'knight', faction: 'enemy',
          name: 'Worg Rider E', roleNote: 'Flanker', hp: '45', ac: '15',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'ab-e4', col: 4, row: 4, rank: 'pawn', faction: 'enemy',
          name: 'Pike Guard 1', roleNote: 'Phalanx', hp: '24', ac: '15',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'ab-e5', col: 7, row: 4, rank: 'pawn', faction: 'enemy',
          name: 'Pike Guard 2', roleNote: 'Phalanx', hp: '24', ac: '15',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'ab-p1', col: 5, row: 9, rank: 'rook', faction: 'ally',
          name: 'Thorin', roleNote: 'Fighter', hp: '58', ac: '18',
          auraFt: 5, visionFt: 30, facingDeg: 0, bloodied: false,
        },
        {
          id: 'ab-p2', col: 6, row: 9, rank: 'bishop', faction: 'ally',
          name: 'Kaelen', roleNote: 'Ranger', hp: '44', ac: '16',
          auraFt: 0, visionFt: 35, facingDeg: 0, bloodied: false,
        },
        {
          id: 'ab-p3', col: 4, row: 10, rank: 'queen', faction: 'ally',
          name: 'Vesper', roleNote: 'Sorcerer', hp: '34', ac: '14',
          auraFt: 0, visionFt: 30, facingDeg: 0, bloodied: false,
        },
        {
          id: 'ab-p4', col: 7, row: 10, rank: 'knight', faction: 'ally',
          name: 'Corvus', roleNote: 'Monk', hp: '42', ac: '17',
          auraFt: 0, visionFt: 30, facingDeg: 0, bloodied: false,
        },
      ],
      objects: [
        {
          id: 'ab-o1', col: 5, row: 5, kind: 'barricade', category: 'obstacle',
          name: 'Bridge Barricade', dc: 'Half Cover', details: '+2 AC · Costs extra 5 ft to climb',
          hiddenFromPlayers: false, state: 'active',
        },
        {
          id: 'ab-o2', col: 6, row: 5, kind: 'barrel', category: 'obstacle',
          name: 'Blasting Keg', dc: 'AC 11', details: '10 ft blast · 3d6 fire damage',
          hiddenFromPlayers: false, state: 'active',
        },
        {
          id: 'ab-o3', col: 4, row: 6, kind: 'bear_trap', category: 'trap',
          name: 'Concealed Snare', dc: 'DC 13', details: 'Restrains target on bridge edge',
          hiddenFromPlayers: true, state: 'active',
        },
        {
          id: 'ab-o4', col: 10, row: 2, kind: 'loot_crate', category: 'loot',
          name: 'Raider Supply Cart', dc: 'DC 11', details: '110 gp, Quiver of +1 Arrows',
          hiddenFromPlayers: false, state: 'active',
        },
      ],
    }),
  },
  {
    id: 'crypt-crossroads',
    label: 'Crypt Crossroads',
    state: withInitialFog({
      id: 'crypt-crossroads',
      title: 'Obsidian Crypt Crossroads',
      cols: 10,
      rows: 10,
      theme: 'obsidian',
      fog: { enabled: true, wallsBlockSight: true, rememberExplored: true },
      terrain: buildTerrainMap([
        [0, 0, 'wall'], [1, 0, 'wall'], [8, 0, 'wall'], [9, 0, 'wall'],
        [0, 1, 'wall'], [9, 1, 'wall'],
        [0, 8, 'wall'], [9, 8, 'wall'],
        [0, 9, 'wall'], [1, 9, 'wall'], [8, 9, 'wall'], [9, 9, 'wall'],
        [4, 4, 'dais'], [5, 4, 'dais'], [4, 5, 'dais'], [5, 5, 'dais'],
        [2, 2, 'wall'], [7, 2, 'wall'], [2, 7, 'wall'], [7, 7, 'wall'],
        [0, 4, 'door'], [0, 5, 'door'], [9, 4, 'door'], [9, 5, 'door'],
      ]),
      combatants: [
        {
          id: 'cc-e1', col: 4, row: 4, rank: 'queen', faction: 'enemy',
          name: 'Vaelis the Pale', roleNote: 'Necromancer', hp: '76', ac: '15',
          auraFt: 15, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'cc-e2', col: 5, row: 4, rank: 'rook', faction: 'enemy',
          name: 'Bone Colossus', roleNote: 'Brute', hp: '84', ac: '17',
          auraFt: 5, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'cc-e3', col: 1, row: 4, rank: 'pawn', faction: 'enemy',
          name: 'Crypt Thrall W', roleNote: 'Undead', hp: '18', ac: '12',
          auraFt: 0, visionFt: 0, facingDeg: 90, bloodied: false,
        },
        {
          id: 'cc-e4', col: 8, row: 5, rank: 'pawn', faction: 'enemy',
          name: 'Crypt Thrall E', roleNote: 'Undead', hp: '18', ac: '12',
          auraFt: 0, visionFt: 0, facingDeg: 270, bloodied: false,
        },
        {
          id: 'cc-p1', col: 4, row: 8, rank: 'king', faction: 'ally',
          name: 'Sir Aldric', roleNote: 'Paladin', hp: '62', ac: '20',
          auraFt: 10, visionFt: 25, facingDeg: 0, bloodied: false,
        },
        {
          id: 'cc-p2', col: 5, row: 8, rank: 'bishop', faction: 'ally',
          name: 'Miriel', roleNote: 'Light Cleric', hp: '46', ac: '17',
          auraFt: 0, visionFt: 30, facingDeg: 0, bloodied: false,
        },
        {
          id: 'cc-p3', col: 3, row: 8, rank: 'knight', faction: 'ally',
          name: 'Fenn', roleNote: 'Assassin', hp: '40', ac: '16',
          auraFt: 0, visionFt: 30, facingDeg: 0, bloodied: false,
        },
      ],
      objects: [
        {
          id: 'cc-o1', col: 3, row: 3, kind: 'brazier', category: 'trap',
          name: 'Soul Brazier NW', dc: 'DC 12', details: 'Dim purple flame · Can be extinguished',
          hiddenFromPlayers: false, state: 'active',
        },
        {
          id: 'cc-o2', col: 6, row: 6, kind: 'brazier', category: 'trap',
          name: 'Soul Brazier SE', dc: 'DC 12', details: 'Dim purple flame · Can be extinguished',
          hiddenFromPlayers: false, state: 'active',
        },
        {
          id: 'cc-o3', col: 5, row: 5, kind: 'relic', category: 'loot',
          name: 'Phylactery Urn', dc: 'DC 14', details: 'Destroying drops Necromancer concentration',
          hiddenFromPlayers: false, state: 'active',
        },
        {
          id: 'cc-o4', col: 4, row: 6, kind: 'glyph', category: 'trap',
          name: 'Necrotic Ward', dc: 'DC 15', details: 'CON save or 3d8 necrotic + no healing',
          hiddenFromPlayers: true, state: 'active',
        },
      ],
    }),
  },
  {
    id: 'throne-gauntlet',
    label: 'Throne Gauntlet',
    state: withInitialFog({
      id: 'throne-gauntlet',
      title: 'Royal Gauntlet 8×8',
      cols: 8,
      rows: 8,
      theme: 'parchment',
      fog: { enabled: false, wallsBlockSight: true, rememberExplored: true },
      terrain: buildTerrainMap([
        [3, 0, 'dais'], [4, 0, 'dais'], [3, 1, 'dais'], [4, 1, 'dais'],
        [1, 2, 'wall'], [6, 2, 'wall'],
        [1, 5, 'wall'], [6, 5, 'wall'],
        [3, 3, 'rubble'], [4, 4, 'rubble'],
      ]),
      combatants: [
        {
          id: 'tg-e1', col: 4, row: 0, rank: 'king', faction: 'enemy',
          name: 'Usurper King', roleNote: 'Boss', hp: '110', ac: '19',
          auraFt: 10, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'tg-e2', col: 3, row: 1, rank: 'queen', faction: 'enemy',
          name: 'Court Warlock', roleNote: 'Caster', hp: '58', ac: '15',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'tg-e3', col: 2, row: 2, rank: 'rook', faction: 'enemy',
          name: 'Royal Guard L', roleNote: 'Tank', hp: '48', ac: '18',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'tg-e4', col: 5, row: 2, rank: 'rook', faction: 'enemy',
          name: 'Royal Guard R', roleNote: 'Tank', hp: '48', ac: '18',
          auraFt: 0, visionFt: 0, facingDeg: 180, bloodied: false,
        },
        {
          id: 'tg-p1', col: 3, row: 7, rank: 'king', faction: 'ally',
          name: 'Vanguard', roleNote: 'Fighter', hp: '60', ac: '19',
          auraFt: 5, visionFt: 30, facingDeg: 0, bloodied: false,
        },
        {
          id: 'tg-p2', col: 4, row: 7, rank: 'queen', faction: 'ally',
          name: 'Archivist', roleNote: 'Wizard', hp: '38', ac: '14',
          auraFt: 0, visionFt: 30, facingDeg: 0, bloodied: false,
        },
        {
          id: 'tg-p3', col: 2, row: 6, rank: 'knight', faction: 'ally',
          name: 'Shadowstep', roleNote: 'Rogue', hp: '42', ac: '16',
          auraFt: 0, visionFt: 30, facingDeg: 0, bloodied: false,
        },
        {
          id: 'tg-p4', col: 5, row: 6, rank: 'bishop', faction: 'ally',
          name: 'Sunweaver', roleNote: 'Cleric', hp: '46', ac: '17',
          auraFt: 0, visionFt: 30, facingDeg: 0, bloodied: false,
        },
      ],
      objects: [
        {
          id: 'tg-o1', col: 3, row: 0, kind: 'relic', category: 'loot',
          name: 'Crown Scepter', dc: 'DC 14', details: 'Objective artifact on dais',
          hiddenFromPlayers: false, state: 'active',
        },
        {
          id: 'tg-o2', col: 3, row: 4, kind: 'pressure_plate', category: 'trap',
          name: 'Center Tripwire', dc: 'DC 13', details: 'Drops portcullis or fires darts',
          hiddenFromPlayers: true, state: 'active',
        },
        {
          id: 'tg-o3', col: 0, row: 3, kind: 'treasure_chest', category: 'loot',
          name: 'Armory Chest', dc: 'DC 14', details: 'Silvered Greatsword, 95 gp',
          hiddenFromPlayers: false, state: 'active',
        },
      ],
    }),
  },
  {
    id: 'blank-board',
    label: 'Blank Board',
    state: withInitialFog({
      id: 'blank-board',
      title: 'Custom Tactical Skirmish',
      cols: 8,
      rows: 8,
      theme: 'marble',
      fog: { enabled: true, wallsBlockSight: true, rememberExplored: true },
      terrain: {},
      combatants: [],
      objects: [],
    }),
  },
];
