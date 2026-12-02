export type BoardTheme = 'marble' | 'flagstone' | 'parchment' | 'obsidian';

export type TerrainType =
  | 'clear'
  | 'wall'
  | 'rubble'
  | 'water'
  | 'chasm'
  | 'dais'
  | 'door'
  | 'foliage';

export type ChessRank = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';

export type Faction = 'ally' | 'enemy' | 'neutral';

export type CheckerCategory = 'loot' | 'trap' | 'mechanism' | 'obstacle';

export type CheckerKind =
  | 'loot_crate'
  | 'treasure_chest'
  | 'relic'
  | 'pressure_plate'
  | 'bear_trap'
  | 'glyph'
  | 'brazier'
  | 'lever'
  | 'beacon'
  | 'barrel'
  | 'barricade';

export interface CombatantToken {
  id: string;
  col: number;
  row: number;
  rank: ChessRank;
  faction: Faction;
  name: string;
  roleNote: string;
  hp: string;
  ac: string;
  auraFt: 0 | 5 | 10 | 15 | 20;
  visionFt: number;
  facingDeg: number;
  bloodied: boolean;
  partyMemberId?: string;
  customColor?: string;
  badge?: string;
}

export interface PartyMemberTemplate {
  id: string;
  name: string;
  roleNote: string;
  rank: ChessRank;
  accentColor: string;
  badge: string;
  hp: string;
  ac: string;
  auraFt: 0 | 5 | 10 | 15 | 20;
  visionFt: number;
}

export interface CheckerObject {
  id: string;
  col: number;
  row: number;
  kind: CheckerKind;
  category: CheckerCategory;
  name: string;
  dc: string;
  details: string;
  hiddenFromPlayers: boolean;
  state: 'active' | 'triggered' | 'looted';
}

export interface FogSettings {
  enabled: boolean;
  wallsBlockSight: boolean;
  rememberExplored: boolean;
}

export interface EncounterState {
  id: string;
  title: string;
  cols: number;
  rows: number;
  theme: BoardTheme;
  terrain: Record<string, TerrainType>;
  combatants: CombatantToken[];
  objects: CheckerObject[];
  fog: FogSettings;
  exploredSquares: Record<string, boolean>;
}

export interface CampaignData {
  id: string;
  name: string;
  updatedAt: string;
  activeMapId: string;
  maps: EncounterState[];
  partyRoster?: PartyMemberTemplate[];
}

export interface CampaignSummary {
  id: string;
  name: string;
  updatedAt: string;
  mapCount: number;
}

export type StorageBackendMode = 'upstash-redis' | 'local-storage';

export interface WorkspaceInfo {
  id: string;
  label: string;
  hasPasscode: boolean;
  activeCampaignId?: string | null;
  activeMapId?: string | null;
  updatedAt: string;
}

export interface PlayerSnapshot {
  workspaceId?: string;
  campaignId?: string;
  campaignName: string;
  updatedAt: string;
  revision?: number;
  map: EncounterState;
  visibleSquares: string[];
}

export type ViewRole = 'dm' | 'player';

export type ToolMode =
  | 'select'
  | 'paint_terrain'
  | 'place_combatant'
  | 'place_party_member'
  | 'place_object'
  | 'measure'
  | 'fog_reveal'
  | 'fog_hide'
  | 'erase';

export type ExportMode = 'player' | 'gm';
export type GridStyle = 'crisp' | 'subtle' | 'gridless';

export interface ExportConfig {
  pxPerSquare: 70 | 140;
  mode: ExportMode;
  gridStyle: GridStyle;
  includeCoordinates: boolean;
  includeLabels: boolean;
  applyFogOfWar: boolean;
}

export function squareKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function formatCoord(col: number, row: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const colLabel = letters[col] ?? `${col + 1}`;
  return `${colLabel}${row + 1}`;
}
