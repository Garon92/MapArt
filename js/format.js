// Soubor .mapart.json: jednoznačný zápis hotových map + projekt, ze kterého jde pokračovat.
import { MAP, splitTiles } from './convert.js';
import { isValidByte } from './palette.js';

export const FORMAT = 'mapart';
export const VERSION = 1;
export const MAX_SIDE = 8;
export const ENCODING =
  'Každá mapa: 16384 bajtů (128×128 bodů, po řádcích zleva doprava a shora dolů) v base64. ' +
  'Bajt = id barvy * 4 + odstín (0 = ×180/255, 1 = ×220/255, 2 = ×255/255, 3 = ×135/255), ' +
  'stejně jako pole "colors" v souboru mapy Minecraftu (data/minecraft/maps/<číslo>.dat). ' +
  'Bajty 0–3 jsou průhledné. Mapy jdou po řádcích: řádek 0 sloupce 0, 1, …, pak řádek 1.';

// ---------- CRC32 (IEEE), kontrola, že se mapa cestou nepoškodila ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

// ---------- base64 (prohlížeč i Node) ----------
export function toBase64(bytes) {
  if (globalThis.Buffer) return globalThis.Buffer.from(bytes).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(text) {
  if (globalThis.Buffer) return new Uint8Array(globalThis.Buffer.from(text, 'base64'));
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/**
 * Sestaví obsah souboru.
 * @param {{title: string, item: {name: string, nameColor: string, lore: string[]}, player?: string,
 *          columns: number, rows: number, bytes: Uint8Array, project?: object, app?: string, createdAt?: string}} p
 */
export function buildFile({ title, item, player, columns, rows, bytes, project, app, createdAt }) {
  if (bytes.length !== columns * rows * MAP * MAP) throw new Error('Velikost obrázku nesedí s počtem map.');
  return {
    format: FORMAT,
    version: VERSION,
    title: title || '',
    item: {
      name: item?.name ?? '',
      nameColor: item?.nameColor ?? 'gold',
      lore: (item?.lore ?? []).filter((line) => line.trim() !== ''),
    },
    player: player?.trim() || null,
    columns,
    rows,
    mapSize: MAP,
    encoding: ENCODING,
    maps: splitTiles(bytes, columns, rows).map((t) => ({
      col: t.col,
      row: t.row,
      colors: toBase64(t.colors),
      crc32: crc32(t.colors),
    })),
    createdAt: createdAt ?? new Date().toISOString(),
    app: app ?? 'MapArt',
    project: project ?? null,
  };
}

/** Přečte a zkontroluje soubor. Při chybě vyhodí Error s českou zprávou. */
export function parseFile(data) {
  const fail = (msg) => { throw new Error(msg); };
  if (!data || typeof data !== 'object') fail('Soubor není MapArt (.mapart.json).');
  if (data.format !== FORMAT) fail('Soubor není MapArt (.mapart.json).');
  if (data.version !== VERSION) {
    fail(Number.isInteger(data.version) && data.version > VERSION
      ? 'Soubor je z novější verze MapArtu. Obnov stránku (F5), ať máš nejnovější, a zkus to znovu.'
      : 'Soubor je poškozený nebo z jiné verze MapArtu.');
  }
  const { columns, rows } = data;
  for (const v of [columns, rows]) {
    if (!Number.isInteger(v) || v < 1 || v > MAX_SIDE) fail(`Počet map musí být 1 až ${MAX_SIDE} na šířku i na výšku.`);
  }
  if (data.mapSize !== MAP) fail('Mapa musí mít 128 × 128 bodů.');
  if (!Array.isArray(data.maps) || data.maps.length !== columns * rows) fail('Počet map v souboru nesedí.');
  const seen = new Set();
  const maps = data.maps.map((m, i) => {
    const where = `Mapa ${i + 1}`;
    if (!m || typeof m !== 'object') fail(`${where}: v souboru chybí.`);
    if (!Number.isInteger(m.col) || !Number.isInteger(m.row) || m.col < 0 || m.row < 0 || m.col >= columns || m.row >= rows) {
      fail(`${where}: špatná pozice.`);
    }
    const key = `${m.col},${m.row}`;
    if (seen.has(key)) fail(`${where}: pozice je v souboru dvakrát.`);
    seen.add(key);
    if (typeof m.colors !== 'string') fail(`${where}: chybí barvy.`);
    let colors;
    try { colors = fromBase64(m.colors); } catch { fail(`${where}: barvy jsou poškozené.`); }
    if (colors.length !== MAP * MAP) fail(`${where}: má ${colors.length} bodů místo ${MAP * MAP}.`);
    if (crc32(colors) !== m.crc32) fail(`${where}: kontrolní součet nesedí, soubor je poškozený.`);
    for (const b of colors) if (!isValidByte(b)) fail(`${where}: obsahuje barvu, kterou mapa nemá (${b}).`);
    return { col: m.col, row: m.row, colors };
  });
  maps.sort((a, b) => a.row - b.row || a.col - b.col);
  return {
    title: String(data.title ?? ''),
    item: {
      name: String(data.item?.name ?? ''),
      nameColor: String(data.item?.nameColor ?? 'gold'),
      lore: Array.isArray(data.item?.lore) ? data.item.lore.map(String) : [],
    },
    player: data.player ? String(data.player) : null,
    columns,
    rows,
    maps,
    project: data.project ?? null,
    createdAt: data.createdAt ?? null,
  };
}

/** Bajty celého obrazu složené zpět z map (pro náhled souboru bez projektu). */
export function joinTiles(maps, columns, rows) {
  const width = columns * MAP;
  const out = new Uint8Array(width * rows * MAP);
  for (const m of maps) {
    for (let y = 0; y < MAP; y++) out.set(m.colors.subarray(y * MAP, (y + 1) * MAP), (m.row * MAP + y) * width + m.col * MAP);
  }
  return out;
}
