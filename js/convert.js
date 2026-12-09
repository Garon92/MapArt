// Převod obrázku na barvy mapy. Čisté funkce bez DOMu, takže je pouštějí i testy v Node.
import { PALETTE_MODES, COLORS, RGBA32, isValidByte } from './palette.js';

export const MAP = 128;

// ---------- Oklab: rozdíl barev tak, jak ho vnímá oko ----------
const LIN = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function oklab(r, g, b) {
  const lr = LIN[r], lg = LIN[g], lb = LIN[b];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

// ---------- nejbližší barva: přesná shoda + líná tabulka 128×128×128 ----------
const tables = new Map();

function tableFor(mode) {
  let t = tables.get(mode);
  if (t) return t;
  const shades = (PALETTE_MODES[mode] ?? PALETTE_MODES.all).shades;
  const list = COLORS.filter((c) => shades.includes(c.shade));
  const lab = new Float64Array(list.length * 3);
  list.forEach((c, i) => lab.set(oklab(...c.rgb), i * 3));
  const exact = new Map();
  for (const c of list) {
    const k = (c.rgb[0] << 16) | (c.rgb[1] << 8) | c.rgb[2];
    if (!exact.has(k)) exact.set(k, c.byte);
  }
  const lut = new Uint8Array(1 << 21).fill(255); // 255 = ještě nespočítáno (takový bajt mapa nemá)
  t = { list, lab, exact, lut };
  tables.set(mode, t);
  return t;
}

function nearestSlow(t, r, g, b) {
  const [L, A, B] = oklab(r, g, b);
  let best = 0, bestD = Infinity;
  for (let i = 0; i < t.list.length; i++) {
    const dl = t.lab[i * 3] - L, da = t.lab[i * 3 + 1] - A, db = t.lab[i * 3 + 2] - B;
    const d = dl * dl + da * da + db * db;
    if (d < bestD) { bestD = d; best = i; }
  }
  return t.list[best].byte;
}

/** Nejbližší barva mapy (bajt) pro RGB 0–255. Deterministické: nezávisí na pořadí volání. */
export function nearestByte(mode, r, g, b) {
  const t = tableFor(mode);
  const e = t.exact.get((r << 16) | (g << 8) | b);
  if (e !== undefined) return e;
  const k = ((r >> 1) << 14) | ((g >> 1) << 7) | (b >> 1);
  let v = t.lut[k];
  if (v === 255) {
    // zástupce buňky je vždy její lichá hodnota, ať výsledek nezávisí na tom, kdo buňku spočítal první
    v = nearestSlow(t, r | 1, g | 1, b | 1);
    t.lut[k] = v;
  }
  return v;
}

// ---------- úpravy obrázku (na místě, RGBA) ----------
export function adjust(rgba, { brightness = 0, contrast = 0, saturation = 0 } = {}) {
  if (!brightness && !contrast && !saturation) return rgba;
  const c = contrast * 2.55;
  const f = (259 * (c + 255)) / (255 * (259 - c));
  const add = brightness * 1.28;
  const sat = 1 + saturation / 100;
  for (let i = 0; i < rgba.length; i += 4) {
    let r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    if (saturation) {
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      r = y + (r - y) * sat; g = y + (g - y) * sat; b = y + (b - y) * sat;
    }
    if (contrast) { r = f * (r - 128) + 128; g = f * (g - 128) + 128; b = f * (b - 128) + 128; }
    if (brightness) { r += add; g += add; b += add; }
    rgba[i] = clamp(r); rgba[i + 1] = clamp(g); rgba[i + 2] = clamp(b);
  }
  return rgba;
}

function clamp(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

// ---------- převod na bajty mapy ----------
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

/**
 * RGBA (šířka × výška) -> bajty mapy.
 * @param {Uint8ClampedArray|Uint8Array} rgba
 * @param {{mode?: string, dither?: 'none'|'floyd'|'atkinson'|'bayer', strength?: number}} opts
 * Body s průhledností pod 50 % dostanou bajt 0 (průhledná mapa).
 */
export function quantize(rgba, width, height, { mode = 'all', dither = 'floyd', strength = 1 } = {}) {
  const n = width * height;
  const out = new Uint8Array(n);
  const s = Math.max(0, Math.min(1, strength));
  if (dither === 'floyd' || dither === 'atkinson') {
    const buf = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      buf[i * 3] = rgba[i * 4]; buf[i * 3 + 1] = rgba[i * 4 + 1]; buf[i * 3 + 2] = rgba[i * 4 + 2];
    }
    const solid = (x, y) => x >= 0 && x < width && y < height && rgba[(y * width + x) * 4 + 3] >= 128;
    for (let y = 0; y < height; y++) {
      const ltr = dither === 'atkinson' || y % 2 === 0; // Floyd–Steinberg střídá směr řádků (méně „šnůr“)
      for (let j = 0; j < width; j++) {
        const x = ltr ? j : width - 1 - j;
        const i = y * width + x;
        if (rgba[i * 4 + 3] < 128) { out[i] = 0; continue; }
        const r = clamp(buf[i * 3]), g = clamp(buf[i * 3 + 1]), b = clamp(buf[i * 3 + 2]);
        const byte = nearestByte(mode, r, g, b);
        out[i] = byte;
        const pc = RGBA32[byte];
        const er = (r - (pc & 255)) * s;
        const eg = (g - ((pc >>> 8) & 255)) * s;
        const eb = (b - ((pc >>> 16) & 255)) * s;
        const push = (dx, dy, w) => {
          const xx = x + (ltr ? dx : -dx), yy = y + dy;
          if (!solid(xx, yy)) return;
          const k = (yy * width + xx) * 3;
          buf[k] += er * w; buf[k + 1] += eg * w; buf[k + 2] += eb * w;
        };
        if (dither === 'floyd') {
          push(1, 0, 7 / 16); push(-1, 1, 3 / 16); push(0, 1, 5 / 16); push(1, 1, 1 / 16);
        } else {
          for (const [dx, dy] of [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]) push(dx, dy, 1 / 8);
        }
      }
    }
    return out;
  }
  const spread = dither === 'bayer' ? 48 * s : 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (rgba[i * 4 + 3] < 128) { out[i] = 0; continue; }
      const t = spread ? BAYER4[(y & 3) * 4 + (x & 3)] * spread : 0;
      out[i] = nearestByte(mode, clamp(rgba[i * 4] + t), clamp(rgba[i * 4 + 1] + t), clamp(rgba[i * 4 + 2] + t));
    }
  }
  return out;
}

/** Bajty mapy -> RGBA pro náhled (průhledné body mají alfu 0). */
export function bytesToRgba(bytes) {
  const out = new Uint8ClampedArray(bytes.length * 4);
  const u32 = new Uint32Array(out.buffer);
  for (let i = 0; i < bytes.length; i++) u32[i] = RGBA32[bytes[i]];
  return out;
}

// ---------- nápisy: maska z prohlížeče -> přesné barvy, bez rozptylu ----------
/** Maska rozšířená o `k` bodů do všech osmi směrů. */
export function dilate(mask, width, height, k = 1) {
  let cur = mask;
  for (let step = 0; step < k; step++) {
    const next = Uint8Array.from(cur);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (cur[y * width + x]) continue;
        let hit = 0;
        for (let dy = -1; dy <= 1 && !hit; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx >= 0 && xx < width && cur[yy * width + xx]) { hit = 1; break; }
          }
        }
        if (hit) next[y * width + x] = 1;
      }
    }
    cur = next;
  }
  return cur === mask ? Uint8Array.from(mask) : cur;
}

/** Maska posunutá o dx, dy (stín). */
export function shiftMask(mask, width, height, dx, dy) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) {
    const yy = y - dy;
    if (yy < 0 || yy >= height) continue;
    for (let x = 0; x < width; x++) {
      const xx = x - dx;
      if (xx >= 0 && xx < width && mask[yy * width + xx]) out[y * width + x] = 1;
    }
  }
  return out;
}

/**
 * Nápis do bajtů mapy: nejdřív okraj (obrys nebo stín), pak písmena.
 * effect: 'outline' | 'shadow' | 'none'; size = šířka obrysu nebo posun stínu v bodech.
 */
export function paintText(bytes, width, height, mask, textByte, effect = 'none', effectByte = -1, size = 1) {
  if (effect !== 'none' && effectByte >= 0 && size > 0) {
    const around = effect === 'shadow' ? shiftMask(mask, width, height, size, size) : dilate(mask, width, height, size);
    for (let i = 0; i < bytes.length; i++) if (around[i] && !mask[i]) bytes[i] = effectByte;
  }
  for (let i = 0; i < bytes.length; i++) if (mask[i]) bytes[i] = textByte;
  return bytes;
}

/** Starší zápis: obrys o šířce outlineWidth, outlineByte < 0 = bez obrysu. */
export function applyTextMask(bytes, width, height, mask, textByte, outlineByte = -1, outlineWidth = 1) {
  return paintText(bytes, width, height, mask, textByte, outlineByte >= 0 ? 'outline' : 'none', outlineByte, outlineWidth);
}

// ---------- rozdělení na mapy ----------
/** Bajty celého obrazu -> pole map po řádcích (zleva doprava, shora dolů), každá 128×128. */
export function splitTiles(bytes, columns, rows) {
  const width = columns * MAP;
  const tiles = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const t = new Uint8Array(MAP * MAP);
      for (let y = 0; y < MAP; y++) {
        const from = (row * MAP + y) * width + col * MAP;
        t.set(bytes.subarray(from, from + MAP), y * MAP);
      }
      tiles.push({ col, row, colors: t });
    }
  }
  return tiles;
}

/** Kolik bodů má jakou barvu (bez průhledných). */
export function colorCounts(bytes) {
  const counts = new Map();
  for (const b of bytes) if (b >= 4) counts.set(b, (counts.get(b) ?? 0) + 1);
  return counts;
}

export function allValid(bytes) {
  for (const b of bytes) if (!isValidByte(b)) return false;
  return true;
}
