import React from 'react';
import { BOARD_THEMES } from '../data/presets';
import {
  EncounterState,
  ExportConfig,
  squareKey,
} from '../types/map';
import { computeVisibleSquares, getSquareFogState } from '../utils/fogOfWar';
import {
  CheckerTokenSvg,
  ChessTokenSvg,
  TerrainCellSvg,
} from './TopDownPieces';

interface ExportBoardSvgProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
  encounter: EncounterState;
  config: ExportConfig;
}

export const ExportBoardSvg: React.FC<ExportBoardSvgProps> = React.memo(({
  svgRef,
  encounter,
  config,
}) => {
  const theme = BOARD_THEMES[encounter.theme];
  const sq = config.pxPerSquare;
  const margin = config.includeCoordinates ? Math.round(sq * 0.42) : 0;
  const boardW = encounter.cols * sq;
  const boardH = encounter.rows * sq;
  const totalW = boardW + margin * 2;
  const totalH = boardH + margin * 2;
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  const useFog = config.mode === 'player' && config.applyFogOfWar && encounter.fog.enabled;
  const visibleSet = computeVisibleSquares(encounter);

  const visibleObjects = encounter.objects.filter((o) => {
    if (config.mode === 'player' && o.hiddenFromPlayers) return false;
    if (!useFog) return true;
    const state = getSquareFogState(o.col, o.row, encounter, visibleSet);
    return state !== 'hidden';
  });

  const visibleCombatants = encounter.combatants.filter((c) => {
    if (!useFog) return true;
    const state = getSquareFogState(c.col, c.row, encounter, visibleSet);
    if (c.faction === 'ally') return state !== 'hidden';
    return state === 'visible';
  });

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      width={totalW}
      height={totalH}
      viewBox={`0 0 ${totalW} ${totalH}`}
    >
      {/* Background Margin */}
      <rect x="0" y="0" width={totalW} height={totalH} fill={theme.boardMargin} />

      {/* Coordinate Frame */}
      {config.includeCoordinates && (
        <g>
          {Array.from({ length: encounter.cols }).map((_, c) => (
            <React.Fragment key={`col-${c}`}>
              <text
                x={margin + c * sq + sq / 2}
                y={margin * 0.65}
                textAnchor="middle"
                fill={theme.coordInk}
                fontSize={Math.max(11, Math.round(sq * 0.18))}
                fontWeight="600"
                fontFamily="monospace"
              >
                {letters[c] ?? c + 1}
              </text>
              <text
                x={margin + c * sq + sq / 2}
                y={margin + boardH + margin * 0.68}
                textAnchor="middle"
                fill={theme.coordInk}
                fontSize={Math.max(11, Math.round(sq * 0.18))}
                fontWeight="600"
                fontFamily="monospace"
              >
                {letters[c] ?? c + 1}
              </text>
            </React.Fragment>
          ))}
          {Array.from({ length: encounter.rows }).map((_, r) => (
            <React.Fragment key={`row-${r}`}>
              <text
                x={margin * 0.5}
                y={margin + r * sq + sq / 2 + Math.round(sq * 0.06)}
                textAnchor="middle"
                fill={theme.coordInk}
                fontSize={Math.max(11, Math.round(sq * 0.18))}
                fontWeight="600"
                fontFamily="monospace"
              >
                {r + 1}
              </text>
              <text
                x={margin + boardW + margin * 0.5}
                y={margin + r * sq + sq / 2 + Math.round(sq * 0.06)}
                textAnchor="middle"
                fill={theme.coordInk}
                fontSize={Math.max(11, Math.round(sq * 0.18))}
                fontWeight="600"
                fontFamily="monospace"
              >
                {r + 1}
              </text>
            </React.Fragment>
          ))}
        </g>
      )}

      {/* Main Board Surface */}
      <g transform={`translate(${margin}, ${margin})`}>
        {Array.from({ length: encounter.rows }).map((_, r) =>
          Array.from({ length: encounter.cols }).map((__, c) => {
            const isLight = (c + r) % 2 === 0;
            const terrain = encounter.terrain[squareKey(c, r)] ?? 'clear';
            const fogState = useFog
              ? getSquareFogState(c, r, encounter, visibleSet)
              : 'visible';

            if (fogState === 'hidden') {
              return (
                <rect
                  key={`sq-${c}-${r}`}
                  x={c * sq}
                  y={r * sq}
                  width={sq}
                  height={sq}
                  fill="#080B10"
                />
              );
            }

            return (
              <g key={`sq-${c}-${r}`}>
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
              </g>
            );
          })
        )}

        {/* Grid Lines */}
        {config.gridStyle !== 'gridless' && (
          <g
            stroke={theme.gridLine}
            strokeWidth={config.gridStyle === 'crisp' ? 1.5 : 0.8}
            opacity={config.gridStyle === 'crisp' ? 1 : 0.5}
            pointerEvents="none"
          >
            {Array.from({ length: encounter.cols + 1 }).map((_, c) => (
              <line key={`vg-${c}`} x1={c * sq} y1={0} x2={c * sq} y2={boardH} />
            ))}
            {Array.from({ length: encounter.rows + 1 }).map((_, r) => (
              <line key={`hg-${r}`} x1={0} y1={r * sq} x2={boardW} y2={r * sq} />
            ))}
          </g>
        )}

        {/* Checker Objects */}
        {visibleObjects.map((obj) => (
          <CheckerTokenSvg
            key={obj.id}
            obj={obj}
            x={obj.col * sq}
            y={obj.row * sq}
            size={sq}
            showLabel={config.includeLabels}
          />
        ))}

        {/* Explored-only Shroud */}
        {useFog &&
          Array.from({ length: encounter.rows }).map((_, r) =>
            Array.from({ length: encounter.cols }).map((__, c) => {
              const fogState = getSquareFogState(c, r, encounter, visibleSet);
              if (fogState !== 'explored') return null;
              return (
                <rect
                  key={`shroud-${c}-${r}`}
                  x={c * sq}
                  y={r * sq}
                  width={sq}
                  height={sq}
                  fill="rgba(8, 11, 16, 0.58)"
                />
              );
            })
          )}

        {/* Chess Combatants */}
        {visibleCombatants.map((token) => (
          <ChessTokenSvg
            key={token.id}
            token={token}
            x={token.col * sq}
            y={token.row * sq}
            size={sq}
            showLabel={config.includeLabels}
            showAura={config.mode === 'gm'}
          />
        ))}

        {/* Outer board border */}
        <rect
          x={0}
          y={0}
          width={boardW}
          height={boardH}
          fill="none"
          stroke={theme.boardFrame}
          strokeWidth={2}
        />
      </g>
    </svg>
  );
});
