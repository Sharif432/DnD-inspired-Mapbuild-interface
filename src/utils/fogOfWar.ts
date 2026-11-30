import { EncounterState, squareKey } from '../types/map';

export function computeVisibleSquares(encounter: EncounterState): Set<string> {
  const visible = new Set<string>();

  if (!encounter.fog.enabled) {
    for (let r = 0; r < encounter.rows; r++) {
      for (let c = 0; c < encounter.cols; c++) {
        visible.add(squareKey(c, r));
      }
    }
    return visible;
  }

  const allies = encounter.combatants.filter(
    (c) => c.faction === 'ally' && (c.visionFt ?? 30) > 0
  );

  for (const ally of allies) {
    const rangeSq = Math.max(1, Math.floor((ally.visionFt ?? 30) / 5));
    const minC = Math.max(0, ally.col - rangeSq);
    const maxC = Math.min(encounter.cols - 1, ally.col + rangeSq);
    const minR = Math.max(0, ally.row - rangeSq);
    const maxR = Math.min(encounter.rows - 1, ally.row + rangeSq);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const dx = c - ally.col;
        const dy = r - ally.row;
        // Circular D&D 5e range check with generous half-square corner tolerance
        if (dx * dx + dy * dy > (rangeSq + 0.5) * (rangeSq + 0.5)) {
          continue;
        }
        if (!encounter.fog.wallsBlockSight) {
          visible.add(squareKey(c, r));
          continue;
        }
        if (hasLineOfSight(ally.col, ally.row, c, r, encounter.terrain)) {
          visible.add(squareKey(c, r));
        }
      }
    }
  }

  return visible;
}

/**
 * Supercover / Bresenham-style line of sight from (x0, y0) to (x1, y1).
 * Intermediate 'wall' squares block sight beyond them; the wall square itself remains visible.
 */
function hasLineOfSight(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  terrain: Record<string, string>
): boolean {
  if (x0 === x1 && y0 === y1) return true;

  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy)) * 3;

  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const cx = Math.round(x0 + dx * t);
    const cy = Math.round(y0 + dy * t);

    if (cx === x0 && cy === y0) continue;
    if (cx === x1 && cy === y1) return true;

    if (terrain[squareKey(cx, cy)] === 'wall') {
      return false;
    }
  }

  return true;
}

export function mergeExploredSquares(
  prevExplored: Record<string, boolean>,
  visible: Set<string>,
  rememberExplored: boolean
): Record<string, boolean> {
  if (!rememberExplored) {
    const next: Record<string, boolean> = {};
    visible.forEach((k) => {
      next[k] = true;
    });
    return next;
  }

  let changed = false;
  for (const k of visible) {
    if (!prevExplored[k]) {
      changed = true;
      break;
    }
  }
  if (!changed) return prevExplored;

  const next = { ...prevExplored };
  visible.forEach((k) => {
    next[k] = true;
  });
  return next;
}

export type SquareFogState = 'visible' | 'explored' | 'hidden';

export function getSquareFogState(
  col: number,
  row: number,
  encounter: EncounterState,
  visibleSet: Set<string>
): SquareFogState {
  if (!encounter.fog.enabled) return 'visible';
  const key = squareKey(col, row);
  if (visibleSet.has(key)) return 'visible';
  if (encounter.fog.rememberExplored && encounter.exploredSquares[key]) {
    return 'explored';
  }
  return 'hidden';
}
