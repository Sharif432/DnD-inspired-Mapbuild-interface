import zlib from 'node:zlib';

export const TERRAIN_CODE_TABLE = [
  'clear',
  'wall',
  'rubble',
  'water',
  'chasm',
  'dais',
  'door',
  'foliage',
] as const;

const TERRAIN_TO_CODE = new Map<string, number>(
  TERRAIN_CODE_TABLE.map((t, idx) => [t, idx])
);

const PACKED_FORMAT_VERSION = 5;
const GZIP_PREFIX = 'bg5:';

export function encodeRedisPayload(value: unknown): string {
  const json = JSON.stringify(value);
  if (json.length < 96) {
    return json;
  }
  const gz = zlib.gzipSync(Buffer.from(json, 'utf8'), { level: 6 });
  const encoded = `${GZIP_PREFIX}${gz.toString('base64')}`;
  return encoded.length < json.length ? encoded : json;
}

export function decodeRedisPayload<T>(raw: unknown): T | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') {
    return raw as T;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith(GZIP_PREFIX) || trimmed.startsWith('gz:')) {
    const b64 = trimmed.startsWith(GZIP_PREFIX)
      ? trimmed.slice(GZIP_PREFIX.length)
      : trimmed.slice(3);
    const inflated = zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8');
    return JSON.parse(inflated) as T;
  }

  return JSON.parse(trimmed) as T;
}

function clampGridSize(n: unknown, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  const int = Math.floor(n);
  return int >= 1 && int <= 64 ? int : fallback;
}

function parseCoordKey(key: string): [number, number] | null {
  const comma = key.indexOf(',');
  if (comma <= 0) return null;
  const col = Number(key.slice(0, comma));
  const row = Number(key.slice(comma + 1));
  if (!Number.isInteger(col) || !Number.isInteger(row)) return null;
  return [col, row];
}

export function packCoordBitset(
  keys: Iterable<string>,
  cols: number,
  rows: number
): { bits: string; extra?: string[] } {
  const total = cols * rows;
  const bytes = new Uint8Array(Math.ceil(total / 8));
  let anySet = false;
  const extra: string[] = [];

  for (const key of keys) {
    const parsed = parseCoordKey(key);
    if (!parsed) {
      extra.push(key);
      continue;
    }
    const [col, row] = parsed;
    if (col < 0 || col >= cols || row < 0 || row >= rows) {
      extra.push(key);
      continue;
    }
    const idx = row * cols + col;
    bytes[idx >> 3] |= 1 << (idx & 7);
    anySet = true;
  }

  return {
    bits: anySet ? Buffer.from(bytes).toString('base64url') : '',
    ...(extra.length > 0 ? { extra } : {}),
  };
}

export function unpackCoordBitset(
  bits: string | undefined,
  cols: number,
  rows: number,
  extra?: string[]
): string[] {
  const out: string[] = [];
  if (bits) {
    const bytes = Buffer.from(bits, 'base64url');
    const total = cols * rows;
    for (let idx = 0; idx < total; idx += 1) {
      const byteIdx = idx >> 3;
      if (byteIdx >= bytes.length) break;
      if ((bytes[byteIdx] & (1 << (idx & 7))) !== 0) {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        out.push(`${col},${row}`);
      }
    }
  }
  if (Array.isArray(extra)) {
    for (const k of extra) out.push(k);
  }
  return out;
}

export function packTerrainNibbles(
  terrain: Record<string, unknown> | undefined,
  cols: number,
  rows: number
): { nib: string; extra?: Record<string, string> } {
  if (!terrain || typeof terrain !== 'object') {
    return { nib: '' };
  }
  const total = cols * rows;
  const bytes = new Uint8Array(Math.ceil(total / 2));
  let anyNonClear = false;
  const extra: Record<string, string> = {};

  for (const [key, val] of Object.entries(terrain)) {
    if (typeof val !== 'string' || val === 'clear') continue;
    const code = TERRAIN_TO_CODE.get(val);
    const parsed = parseCoordKey(key);
    if (
      code === undefined ||
      !parsed ||
      parsed[0] < 0 ||
      parsed[0] >= cols ||
      parsed[1] < 0 ||
      parsed[1] >= rows
    ) {
      extra[key] = val;
      continue;
    }
    const idx = parsed[1] * cols + parsed[0];
    const byteIdx = idx >> 1;
    if ((idx & 1) === 0) {
      bytes[byteIdx] = (bytes[byteIdx] & 0xf0) | (code & 0x0f);
    } else {
      bytes[byteIdx] = (bytes[byteIdx] & 0x0f) | ((code & 0x0f) << 4);
    }
    anyNonClear = true;
  }

  return {
    nib: anyNonClear ? Buffer.from(bytes).toString('base64url') : '',
    ...(Object.keys(extra).length > 0 ? { extra } : {}),
  };
}

export function unpackTerrainNibbles(
  nib: string | undefined,
  cols: number,
  rows: number,
  extra?: Record<string, string>
): Record<string, string> {
  const out: Record<string, string> = {};
  if (nib) {
    const bytes = Buffer.from(nib, 'base64url');
    const total = cols * rows;
    for (let idx = 0; idx < total; idx += 1) {
      const byteIdx = idx >> 1;
      if (byteIdx >= bytes.length) break;
      const code =
        (idx & 1) === 0 ? bytes[byteIdx] & 0x0f : (bytes[byteIdx] >> 4) & 0x0f;
      if (code > 0 && code < TERRAIN_CODE_TABLE.length) {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        out[`${col},${row}`] = TERRAIN_CODE_TABLE[code];
      }
    }
  }
  if (extra && typeof extra === 'object') {
    for (const [k, v] of Object.entries(extra)) {
      out[k] = v;
    }
  }
  return out;
}

export function packEncounterRecord(
  encounter: Record<string, unknown>
): Record<string, unknown> {
  if (encounter._p === PACKED_FORMAT_VERSION) {
    return encounter;
  }
  const cols = clampGridSize(encounter.cols, 12);
  const rows = clampGridSize(encounter.rows, 10);

  const terrain = packTerrainNibbles(
    encounter.terrain as Record<string, unknown> | undefined,
    cols,
    rows
  );

  const exploredObj =
    (encounter.exploredSquares as Record<string, unknown> | undefined) ?? {};
  const trueKeys = Object.entries(exploredObj)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k);
  const explored = packCoordBitset(trueKeys, cols, rows);

  const packed: Record<string, unknown> = {
    _p: PACKED_FORMAT_VERSION,
    id: encounter.id,
    title: encounter.title,
    cols,
    rows,
    theme: encounter.theme,
    combatants: Array.isArray(encounter.combatants) ? encounter.combatants : [],
    objects: Array.isArray(encounter.objects) ? encounter.objects : [],
    fog: encounter.fog,
  };

  if (terrain.nib) packed.terNib = terrain.nib;
  if (terrain.extra) packed.terExtra = terrain.extra;
  if (explored.bits) packed.expBits = explored.bits;
  if (explored.extra) packed.expExtra = explored.extra;

  return packed;
}

export function unpackEncounterRecord(
  stored: Record<string, unknown>
): Record<string, unknown> {
  if (stored._p !== PACKED_FORMAT_VERSION) {
    return stored;
  }
  const cols = clampGridSize(stored.cols, 12);
  const rows = clampGridSize(stored.rows, 10);

  const terrain = unpackTerrainNibbles(
    typeof stored.terNib === 'string' ? stored.terNib : undefined,
    cols,
    rows,
    stored.terExtra as Record<string, string> | undefined
  );

  const expList = unpackCoordBitset(
    typeof stored.expBits === 'string' ? stored.expBits : undefined,
    cols,
    rows,
    stored.expExtra as string[] | undefined
  );
  const exploredSquares: Record<string, true> = {};
  for (const key of expList) {
    exploredSquares[key] = true;
  }

  return {
    id: stored.id,
    title: stored.title,
    cols,
    rows,
    theme: stored.theme,
    terrain,
    combatants: Array.isArray(stored.combatants) ? stored.combatants : [],
    objects: Array.isArray(stored.objects) ? stored.objects : [],
    fog: stored.fog,
    exploredSquares,
  };
}

export function packPlayerSnapshotRecord(
  snapshot: Record<string, unknown>
): Record<string, unknown> {
  if (snapshot._p === PACKED_FORMAT_VERSION) {
    return snapshot;
  }
  const rawMap = (snapshot.map as Record<string, unknown>) ?? {};
  const cols = clampGridSize(rawMap.cols, 12);
  const rows = clampGridSize(rawMap.rows, 10);
  const visibleList = Array.isArray(snapshot.visibleSquares)
    ? snapshot.visibleSquares.filter((x): x is string => typeof x === 'string')
    : [];
  const vis = packCoordBitset(visibleList, cols, rows);

  const packed: Record<string, unknown> = {
    _p: PACKED_FORMAT_VERSION,
    workspaceId: snapshot.workspaceId,
    campaignId: snapshot.campaignId,
    campaignName: snapshot.campaignName,
    updatedAt: snapshot.updatedAt,
    revision: snapshot.revision,
    map: packEncounterRecord(rawMap),
  };
  if (vis.bits) packed.visBits = vis.bits;
  if (vis.extra) packed.visExtra = vis.extra;

  return packed;
}

export function unpackPlayerSnapshotRecord(
  stored: Record<string, unknown>
): Record<string, unknown> {
  if (stored._p !== PACKED_FORMAT_VERSION) {
    return stored;
  }
  const rawMap = (stored.map as Record<string, unknown>) ?? {};
  const cols = clampGridSize(rawMap.cols, 12);
  const rows = clampGridSize(rawMap.rows, 10);
  const visibleSquares = unpackCoordBitset(
    typeof stored.visBits === 'string' ? stored.visBits : undefined,
    cols,
    rows,
    stored.visExtra as string[] | undefined
  );

  return {
    workspaceId: stored.workspaceId,
    campaignId: stored.campaignId,
    campaignName: stored.campaignName,
    updatedAt: stored.updatedAt,
    revision: stored.revision,
    map: unpackEncounterRecord(rawMap),
    visibleSquares,
  };
}
