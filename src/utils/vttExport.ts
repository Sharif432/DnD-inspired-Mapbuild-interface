import { EncounterState, ExportConfig } from '../types/map';

function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'encounter-map'
  );
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportSvgFromElement(
  svgEl: SVGSVGElement,
  encounter: EncounterState,
  config: ExportConfig
): void {
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgEl);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const suffix = config.mode === 'player' ? 'player-vtt' : 'gm-ref';
  triggerDownload(
    blob,
    `${sanitizeFilename(encounter.title)}-${encounter.cols}x${encounter.rows}-${suffix}.svg`
  );
}

export async function exportPngFromElement(
  svgEl: SVGSVGElement,
  encounter: EncounterState,
  config: ExportConfig
): Promise<void> {
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgEl);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const width = Number(svgEl.getAttribute('width')) || encounter.cols * config.pxPerSquare;
  const height = Number(svgEl.getAttribute('height')) || encounter.rows * config.pxPerSquare;

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Could not initialize 2D export canvas.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      canvas.toBlob(
        (pngBlob) => {
          if (!pngBlob) {
            reject(new Error('PNG encoding failed.'));
            return;
          }
          const suffix = config.mode === 'player' ? 'player-vtt' : 'gm-ref';
          triggerDownload(
            pngBlob,
            `${sanitizeFilename(encounter.title)}-${encounter.cols}x${encounter.rows}-${config.pxPerSquare}px-${suffix}.png`
          );
          resolve();
        },
        'image/png',
        1.0
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize SVG map.'));
    };
    img.src = url;
  });
}

export function exportEncounterJson(encounter: EncounterState): void {
  const json = JSON.stringify(encounter, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(encounter.title)}.json`);
}
