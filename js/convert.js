// Převod obrázku na barvy mapy. Čisté funkce bez DOMu, takže je pouštějí i testy v Node.
import { PALETTE_MODES, COLORS, RGBA32, colorOfByte } from './palette.js';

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
// Jedna tabulka na paletu (režim + vyřazené barvy). Drží se jen pár posledních, každá má 2 MB.
const tables = new Map();
const TABLE_LIMIT = 6;

/**
 * Paleta pro převod: barvy povolené režimem bez vyřazených. Kdyby nezbyla žádná, vyřazení se nepoužije.
 * @param {string} mode
 * @param {number[]} [exclude] bajty barev, které obrázek nemá použít
 */
export function paletteTable(mode, exclude = []) {
  const key = exclude.length ? `${mode}|${[...exclude].sort((a, b) => a - b).join(',')}` : mode;
  let t = tables.get(key);
  if (t) {
    tables.delete(key);
    tables.set(key, t);
    return t;
  }
  const shades = (PALETTE_MODES[mode] ?? PALETTE_MODES.all).shades;
  const banned = new Set(exclude);
  let list = COLORS.filter((c) => shades.includes(c.shade) && !banned.has(c.byte));
  if (!list.length) list = COLORS.filter((c) => shades.includes(c.shade));
  const lab = new Float64Array(list.length * 3);
  list.forEach((c, i) => lab.set(oklab(...c.rgb), i * 3));
  const exact = new Map();
  for (const c of list) {
    const k = (c.rgb[0] << 16) | (c.rgb[1] << 8) | c.rgb[2];
    if (!exact.has(k)) exact.set(k, c.byte);
  }
  const lut = new Uint8Array(1 << 21).fill(255); // 255 = ještě nespočítáno (takový bajt mapa nemá)
  t = { list, lab, exact, lut };
  tables.set(key, t);
  if (tables.size > TABLE_LIMIT) tables.delete(tables.keys().next().value);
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

function nearestIn(t, r, g, b) {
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

/** Nejbližší barva mapy (bajt) pro RGB 0–255. Deterministické: nezávisí na pořadí volání. */
export function nearestByte(mode, r, g, b, exclude = []) {
  return nearestIn(paletteTable(mode, exclude), r, g, b);
}

// ---------- vlastní přechod ze dvou barev ----------
/**
 * Stupně přechodu shora dolů: krajní barvy (bajty, obě už v paletě režimu) a mezi nimi až tři barvy palety
 * nejblíž cestě v OkLCh (jas, sytost a odstín: doplňkové barvy tak jdou přes duhu, ne přes šedou). Jas jde
 * jedním směrem, ať pásy neskáčou světlá, tmavá, světlá; když blízko cesty nic není, mezistupeň se vynechá.
 * Obyčejné míchání RGB by z palety vybíralo barvy, které přeskakují sem a tam (sníh, pavučina, sníh…).
 */
export function gradientStops(mode, top, bottom) {
  if (top === bottom) return [top];
  const { list, lab } = paletteTable(mode);
  const A = oklab(...colorOfByte(top).rgb), Z = oklab(...colorOfByte(bottom).rgb);
  const dist = Math.hypot(A[0] - Z[0], A[1] - Z[1], A[2] - Z[2]);
  const n = Math.min(3, Math.round(dist / 0.1)); // blízké barvy mezistupně nepotřebují
  const lch = ([l, a, b]) => [l, Math.hypot(a, b), Math.atan2(b, a)];
  const P = lch(A), Q = lch(Z);
  if (P[1] < 0.03) P[2] = Q[2]; // šedá nemá odstín, vezme si ho od druhé barvy
  if (Q[1] < 0.03) Q[2] = P[2];
  let dh = Q[2] - P[2];
  if (dh > Math.PI) dh -= 2 * Math.PI;
  else if (dh < -Math.PI) dh += 2 * Math.PI;
  const stops = [top];
  let prevL = A[0];
  for (let k = 1; k <= n; k++) {
    const f = k / (n + 1);
    const l = P[0] + (Q[0] - P[0]) * f, c = P[1] + (Q[1] - P[1]) * f, h = P[2] + dh * f;
    const T = [l, c * Math.cos(h), c * Math.sin(h)];
    const lo = Math.min(prevL, Z[0]) - 0.03, hi = Math.max(prevL, Z[0]) + 0.03;
    let best = -1, bestD = Infinity;
    for (let i = 0; i < list.length; i++) {
      const b = list[i].byte, li = lab[i * 3];
      if (b === bottom || stops.includes(b) || li < lo || li > hi) continue;
      const d = (li - T[0]) ** 2 + (lab[i * 3 + 1] - T[1]) ** 2 + (lab[i * 3 + 2] - T[2]) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0 || Math.sqrt(bestD) > Math.max(0.06, dist / (n + 1))) continue;
    stops.push(list[best].byte);
    prevL = lab[best * 3];
  }
  stops.push(bottom);
  return stops;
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

/**
 * Doostření neostrou maskou: bod + síla × (bod − vážený průměr okolí 3 × 3).
 * Průhledné body se do průměru nepočítají a samy zůstanou, jak jsou.
 * @param {number} amount 0 až 100 (100 = rozdíl od okolí dvakrát zesílený)
 */
export function sharpen(rgba, width, height, amount) {
  if (!amount) return rgba;
  const k = amount / 50;
  const src = rgba.slice();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!src[i + 3]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          const j = (yy * width + xx) * 4;
          if (!src[j + 3]) continue;
          const w = (dx ? 1 : 2) * (dy ? 1 : 2);
          r += src[j] * w; g += src[j + 1] * w; b += src[j + 2] * w; n += w;
        }
      }
      rgba[i] = clamp(src[i] + k * (src[i] - r / n));
      rgba[i + 1] = clamp(src[i + 1] + k * (src[i + 1] - g / n));
      rgba[i + 2] = clamp(src[i + 2] + k * (src[i + 2] - b / n));
    }
  }
  return rgba;
}

/**
 * Zprůhlední jednobarevné pozadí kolem obrázku (na místě). Barvu pozadí vezme z okraje obrázku
 * a od okrajů vyplní všechno souvislé, co se od ní liší nejvýš o `tolerance` v každé složce RGB.
 * Uzavřená místa uvnitř (třeba bělmo očí) zůstanou. Bodům na hraně se ubere průhlednost podle
 * podobnosti s pozadím a odečte se z nich jeho barva, ať kolem obrázku nezůstane světlý lem.
 * @returns {{ rgb: number[], removed: number } | { skip: 'transparent' | 'busy' }}
 */
export function cutBackground(rgba, width, height, tolerance) {
  // 1) nejčastější barva okraje (po skupinách 16 × 16 × 16 odstínů, sečtených i se sousedními)
  const border = [];
  for (let x = 0; x < width; x++) { border.push(x); if (height > 1) border.push((height - 1) * width + x); }
  for (let y = 1; y < height - 1; y++) { border.push(y * width); if (width > 1) border.push(y * width + width - 1); }
  const groups = new Map();
  let opaque = 0;
  for (const p of border) {
    const i = p * 4;
    if (rgba[i + 3] < 128) continue;
    opaque++;
    const key = ((rgba[i] >> 4) << 8) | ((rgba[i + 1] >> 4) << 4) | (rgba[i + 2] >> 4);
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  if (opaque < border.length / 2) return { skip: 'transparent' };
  const near = (key, fn) => {
    const r = key >> 8, g = (key >> 4) & 15, b = key & 15;
    for (let dr = -1; dr <= 1; dr++) for (let dg = -1; dg <= 1; dg++) for (let db = -1; db <= 1; db++) {
      const rr = r + dr, gg = g + dg, bb = b + db;
      if (rr >= 0 && rr < 16 && gg >= 0 && gg < 16 && bb >= 0 && bb < 16) fn((rr << 8) | (gg << 4) | bb);
    }
  };
  let best = -1, bestN = 0;
  for (const key of groups.keys()) {
    let n = 0;
    near(key, (k) => { n += groups.get(k) ?? 0; });
    if (n > bestN) { best = key; bestN = n; }
  }
  if (bestN < opaque * 0.4) return { skip: 'busy' }; // okraj je pestrý, jednobarevné pozadí tam není
  const inBest = new Set();
  near(best, (k) => inBest.add(k));
  let sr = 0, sg = 0, sb = 0, sn = 0;
  for (const p of border) {
    const i = p * 4;
    if (rgba[i + 3] < 128) continue;
    if (!inBest.has(((rgba[i] >> 4) << 8) | ((rgba[i + 1] >> 4) << 4) | (rgba[i + 2] >> 4))) continue;
    sr += rgba[i]; sg += rgba[i + 1]; sb += rgba[i + 2]; sn++;
  }
  const br = Math.round(sr / sn), bgc = Math.round(sg / sn), bb = Math.round(sb / sn);

  // 2) výplň od okrajů
  const t = Math.max(1, tolerance);
  const dist = (i) => Math.max(Math.abs(rgba[i] - br), Math.abs(rgba[i + 1] - bgc), Math.abs(rgba[i + 2] - bb));
  const isBg = (p) => rgba[p * 4 + 3] < 128 || dist(p * 4) <= t;
  const mark = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  let top = 0;
  for (const p of border) if (!mark[p] && isBg(p)) { mark[p] = 1; stack[top++] = p; }
  while (top) {
    const p = stack[--top];
    const x = p % width;
    if (x > 0 && !mark[p - 1] && isBg(p - 1)) { mark[p - 1] = 1; stack[top++] = p - 1; }
    if (x < width - 1 && !mark[p + 1] && isBg(p + 1)) { mark[p + 1] = 1; stack[top++] = p + 1; }
    if (p >= width && !mark[p - width] && isBg(p - width)) { mark[p - width] = 1; stack[top++] = p - width; }
    if (p + width < mark.length && !mark[p + width] && isBg(p + width)) { mark[p + width] = 1; stack[top++] = p + width; }
  }

  // 3) pozadí pryč, hrana změkčit
  let removed = 0;
  for (let p = 0; p < mark.length; p++) {
    const i = p * 4;
    if (mark[p]) { rgba[i + 3] = 0; removed++; continue; }
    const x = p % width;
    const edge = (x > 0 && mark[p - 1]) || (x < width - 1 && mark[p + 1]) || (p >= width && mark[p - width]) || (p + width < mark.length && mark[p + width]);
    if (!edge) continue;
    const a = Math.min(1, (dist(i) - t) / t);
    if (a >= 1) continue;
    rgba[i] = clamp(br + (rgba[i] - br) / a);
    rgba[i + 1] = clamp(bgc + (rgba[i + 1] - bgc) / a);
    rgba[i + 2] = clamp(bb + (rgba[i + 2] - bb) / a);
    rgba[i + 3] = Math.round(rgba[i + 3] * a);
  }
  return { rgb: [br, bgc, bb], removed };
}

// ---------- převod na bajty mapy ----------
/** Rozptyl chyby: komu se pošle kolik chyby (dx, dy, váha / div). */
export const KERNELS = {
  floyd: { div: 16, serpentine: true, taps: [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]] },
  jjn: {
    div: 48, serpentine: true,
    taps: [[1, 0, 7], [2, 0, 5], [-2, 1, 3], [-1, 1, 5], [0, 1, 7], [1, 1, 5], [2, 1, 3], [-2, 2, 1], [-1, 2, 3], [0, 2, 5], [1, 2, 3], [2, 2, 1]],
  },
  stucki: {
    div: 42, serpentine: true,
    taps: [[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2], [-2, 2, 1], [-1, 2, 2], [0, 2, 4], [1, 2, 2], [2, 2, 1]],
  },
  burkes: { div: 32, serpentine: true, taps: [[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2]] },
  sierra: { div: 4, serpentine: true, taps: [[1, 0, 2], [-1, 1, 1], [0, 1, 1]] },
  // Atkinson rozdá jen 6/8 chyby: světla a stíny zůstanou čistší, kontrastnější
  atkinson: { div: 8, serpentine: false, taps: [[1, 0, 1], [2, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1]] },
};

/** Bayerova matice n×n jako prahy -0,5 až 0,5. */
function bayer(n) {
  let m = [[0]];
  while (m.length < n) {
    const k = m.length;
    const next = Array.from({ length: k * 2 }, () => new Array(k * 2));
    for (let y = 0; y < k; y++) {
      for (let x = 0; x < k; x++) {
        const v = m[y][x] * 4;
        next[y][x] = v;
        next[y][x + k] = v + 2;
        next[y + k][x] = v + 3;
        next[y + k][x + k] = v + 1;
      }
    }
    m = next;
  }
  return { n, mask: n - 1, t: m.flat().map((v) => (v + 0.5) / (n * n) - 0.5) };
}

/** Pravidelná mřížka (Bayer). Klíč „bayer“ je 4×4, jak ho znají starší projekty. */
export const ORDERED = { bayer2: bayer(2), bayer: bayer(4), bayer8: bayer(8) };

/**
 * smart = kresba: plochy čisté, tečky jen tam, kde by bez nich vznikl pruh. clean = logo: žádné tečky,
 * plochy vyhlazené a uklizené. none = každý bod zvlášť nejbližší barvou (pixel art).
 */
export const DITHERS = ['smart', 'clean', 'floyd', 'jjn', 'stucki', 'burkes', 'sierra', 'atkinson', 'bayer2', 'bayer', 'bayer8', 'none'];

// ---------- kresba a logo: čisté plochy, tečky jen proti pruhům ----------
const FIRE_ID = 4; // čistá červená (redstone): v plochách pleti a růžové dělá rudé fleky
const SMART = {
  cmin: 0.19, hueWin: 20, dl: 0.25,                // moc syté barvy stáhnout na sytost, kterou paleta v odstínu umí
  radius: 2, sigmaS: 1.5, sigmaR: 0.05, rounds: 2, // vyhlazení stínování uvnitř ploch, hrany zůstanou
  fireC: 0.21, fireL: 0.66,                        // čistá červená jen pro opravdu syté tmavší červené
  eps: 0.025,                                      // sousední body bez skutečné hrany se liší méně
  area: 0.02, minStd: 0.015, band: 0.05,           // přechod: velké místo, barva se v něm mění a udělala by 2+ pruhy
  levels: [0.25, 0.5, 0.75, 1], tile: 8,          // síly teček na zkoušku, po dlaždicích tile × tile bodů
  sigma: 1.5, tol: 0.01, maxErr: 0.08,             // rozmazaná chyba (pohled z dálky), kterou už oko nevidí jako pruh
  prune: 0.0015, keep: 8, speck: 0.05,             // úklid ploch: vzácné barvy a osamocené tečky
};

/** Oklab bodu do pole na místo off (bez vytváření pole pro každý bod). */
function oklabInto(r, g, b, out, off) {
  const lr = LIN[r], lg = LIN[g], lb = LIN[b];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  out[off] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  out[off + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  out[off + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
}

/** Sytost bodů nad cmin stáhne na nejvyšší sytost palety v podobném odstínu a jasu (jinak by přeskočila na jiný odstín). */
function compressGamut(lab, mask, pal) {
  const P = pal.list.length, pl = pal.lab;
  const pC = new Float64Array(P), pH = new Float64Array(P);
  for (let k = 0; k < P; k++) {
    pC[k] = Math.hypot(pl[k * 3 + 1], pl[k * 3 + 2]);
    pH[k] = ((Math.atan2(pl[k * 3 + 2], pl[k * 3 + 1]) * 180) / Math.PI + 360) % 360;
  }
  const cache = new Float64Array(101 * 360).fill(-1); // [jas po 0,01][odstín po stupni] -> největší sytost
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const a = lab[i * 3 + 1], b = lab[i * 3 + 2], C = Math.hypot(a, b);
    if (C < SMART.cmin) continue;
    const lq = Math.max(0, Math.min(100, Math.round(lab[i * 3] * 100)));
    const hq = Math.round(((Math.atan2(b, a) * 180) / Math.PI + 360) % 360) % 360;
    const key = lq * 360 + hq;
    let cmax = cache[key];
    if (cmax < 0) {
      let best = -1;
      for (let k = 0; k < P; k++) {
        const dh = Math.abs(((pH[k] - hq + 540) % 360) - 180);
        if (dh < SMART.hueWin && Math.abs(pl[k * 3] - lq / 100) < SMART.dl && pC[k] > 0.02 && pC[k] > best) best = pC[k];
      }
      cmax = cache[key] = best > 0 ? best : Infinity;
    }
    if (C > cmax) { lab[i * 3 + 1] = (a * cmax) / C; lab[i * 3 + 2] = (b * cmax) / C; }
  }
}

/** Vyhlazení zachovávající hrany (bilaterální filtr v Oklab): stínování uvnitř ploch srovná, obrysy nechá. */
function bilateral(lab, mask, width, height) {
  const R = SMART.radius;
  const taps = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) taps.push(dx, dy, Math.exp(-(dx * dx + dy * dy) / (2 * SMART.sigmaS ** 2)));
  // váha podle rozdílu barev z tabulky: exp(-d² / 2σ²), od d² ≈ 0,046 je prakticky nula
  const k2 = 1 / (2 * SMART.sigmaR ** 2), D2 = 9.2 / k2, N = 2048, step = N / D2;
  const range = new Float64Array(N);
  for (let j = 0; j < N; j++) range[j] = Math.exp(-(j / step) * k2);
  const T = taps.length / 3;
  const off = new Int32Array(T), tw = new Float64Array(T);
  for (let t = 0; t < T; t++) { off[t] = taps[t * 3 + 1] * width + taps[t * 3]; tw[t] = taps[t * 3 + 2]; }
  let src = lab;
  for (let round = 0; round < SMART.rounds; round++) {
    const dst = src.slice();
    for (let y = 0; y < height; y++) {
      const inner = y >= R && y < height - R;
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!mask[i]) continue;
        const L = src[i * 3], A = src[i * 3 + 1], B = src[i * 3 + 2];
        let sl = 0, sa = 0, sb = 0, ws = 0;
        const fast = inner && x >= R && x < width - R; // uvnitř obrázku bez hlídání okrajů
        for (let t = 0; t < T; t++) {
          let j;
          if (fast) j = i + off[t];
          else {
            const xx = x + taps[t * 3], yy = y + taps[t * 3 + 1];
            if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
            j = yy * width + xx;
          }
          if (!mask[j]) continue;
          const l2 = src[j * 3], a2 = src[j * 3 + 1], b2 = src[j * 3 + 2];
          const d = (l2 - L) * (l2 - L) + (a2 - A) * (a2 - A) + (b2 - B) * (b2 - B);
          if (d >= D2) continue;
          const w = tw[t] * range[(d * step) | 0];
          sl += l2 * w; sa += a2 * w; sb += b2 * w; ws += w;
        }
        dst[i * 3] = sl / ws; dst[i * 3 + 1] = sa / ws; dst[i * 3 + 2] = sb / ws;
      }
    }
    src = dst;
  }
  return src;
}

/**
 * Kresba (dots) nebo logo (bez teček) z RGBA do bajtů mapy:
 * 1. moc syté barvy na to, co paleta umí, a vyhlazení stínování uvnitř ploch,
 * 2. každý bod nejbližší barvou (čistá červená jen pro syté tmavší červené),
 * 3. velká místa bez hran, kde se barva plynule mění a udělala by pruhy (nebe, kopec): po dlaždicích
 *    nejslabší tečky, se kterými mapa z dálky sedí na předlohu (pruh ještě není vidět),
 * 4. v plochách bez teček pryč vzácné barvy a osamocené body podobné okolí.
 * @param {number} strength síla teček 0–1 (u loga se nepoužije)
 */
export function smartQuantize(rgba, width, height, pal, { dots = true, strength = 0.85 } = {}) {
  const n = width * height;
  const out = new Uint8Array(n);
  const mask = new Uint8Array(n);
  let lab = new Float32Array(n * 3);
  let fg = 0;
  for (let i = 0; i < n; i++) {
    if (rgba[i * 4 + 3] < 128) continue;
    mask[i] = 1;
    fg++;
    oklabInto(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], lab, i * 3);
  }
  if (!fg) return out;
  const P = pal.list.length, pl = pal.lab;
  const fire = new Uint8Array(P);
  for (let k = 0; k < P; k++) fire[k] = pal.list[k].id === FIRE_ID ? 1 : 0;
  if (fire.every(Boolean)) fire.fill(0); // paleta bez jiných barev: zákaz by nic nenechal
  compressGamut(lab, mask, pal);
  lab = bilateral(lab, mask, width, height);

  const fireOk = (i) => Math.hypot(lab[i * 3 + 1], lab[i * 3 + 2]) > SMART.fireC && lab[i * 3] < SMART.fireL;
  /** Nejbližší barva palety (index v pal.list), allowed = jen tyhle indexy. */
  const nearestExact = (L, A, B, okFire, allowed) => {
    let best = -1, bestD = Infinity;
    for (let pass = 0; pass < 2 && best < 0; pass++) {
      for (let k = 0; k < P; k++) {
        if (allowed && !allowed[k]) continue;
        if (fire[k] && !okFire && pass === 0) continue;
        const dl = pl[k * 3] - L;
        let d = dl * dl;
        if (d >= bestD) continue;
        const da = pl[k * 3 + 1] - A, db = pl[k * 3 + 2] - B;
        d += da * da + db * db;
        if (d < bestD) { bestD = d; best = k; }
      }
    }
    return best;
  };
  // rychlá nejbližší barva: Oklab po 1/255, spočítaná ze středu buňky (nezávisí na pořadí bodů)
  const SLOTS = 1 << 18, keys = new Int32Array(SLOTS).fill(-1), vals = new Int16Array(SLOTS);
  const nearest = (L, A, B, okFire) => {
    const lq = Math.max(0, Math.min(255, Math.round(L * 255)));
    const aq = Math.max(0, Math.min(255, Math.round((A + 0.5) * 255)));
    const bq = Math.max(0, Math.min(255, Math.round((B + 0.5) * 255)));
    const key = (okFire ? 1 << 24 : 0) | (lq << 16) | (aq << 8) | bq;
    const slot = Math.imul(key, 0x9e3779b1) >>> 14;
    if (keys[slot] === key) return vals[slot];
    const v = nearestExact(lq / 255, aq / 255 - 0.5, bq / 255 - 0.5, okFire, null);
    keys[slot] = key;
    vals[slot] = v;
    return v;
  };
  const dist = (i, k) => Math.hypot(pl[k * 3] - lab[i * 3], pl[k * 3 + 1] - lab[i * 3 + 1], pl[k * 3 + 2] - lab[i * 3 + 2]);

  // 2) ploché přiřazení
  const idx = new Int16Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (mask[i]) idx[i] = nearest(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2], fireOk(i));

  // 3) místa bez skutečných hran (sousedé s malým rozdílem patří k sobě) a která z nich by udělala pruhy
  const strengthAt = new Float32Array(n);
  const live = new Uint8Array(n);
  const region = new Int32Array(n).fill(-1);
  if (dots && strength > 0) {
    const par = new Int32Array(n);
    for (let i = 0; i < n; i++) par[i] = i;
    const find = (i) => {
      while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; }
      return i;
    };
    const join = (i, j) => {
      const a = find(i), b = find(j);
      if (a !== b) par[Math.max(a, b)] = Math.min(a, b);
    };
    const eps2 = SMART.eps ** 2;
    const near = (i, j) => (lab[i * 3] - lab[j * 3]) ** 2 + (lab[i * 3 + 1] - lab[j * 3 + 1]) ** 2 + (lab[i * 3 + 2] - lab[j * 3 + 2]) ** 2 < eps2;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!mask[i]) continue;
        if (x + 1 < width && mask[i + 1] && near(i, i + 1)) join(i, i + 1);
        if (y + 1 < height && mask[i + width] && near(i, i + width)) join(i, i + width);
      }
    }
    const idOf = new Int32Array(n).fill(-1);
    let R = 0;
    for (let i = 0; i < n; i++) {
      if (!mask[i]) continue;
      const r = find(i);
      if (idOf[r] < 0) idOf[r] = R++;
      region[i] = idOf[r];
    }
    const cnt = new Float64Array(R), sum = new Float64Array(R * 4);
    for (let i = 0; i < n; i++) {
      if (!mask[i]) continue;
      const r = region[i], L = lab[i * 3], A = lab[i * 3 + 1], B = lab[i * 3 + 2];
      cnt[r]++;
      sum[r * 4] += L; sum[r * 4 + 1] += A; sum[r * 4 + 2] += B; sum[r * 4 + 3] += L * L + A * A + B * B;
    }
    const minArea = Math.max(64, SMART.area * fg);
    const big = new Int32Array(R).fill(-1);
    let nb = 0;
    for (let r = 0; r < R; r++) if (cnt[r] >= minArea) big[r] = nb++;
    const hist = new Int32Array(nb * P);
    for (let i = 0; i < n; i++) if (mask[i] && big[region[i]] >= 0) hist[big[region[i]] * P + idx[i]]++;
    const grad = new Uint8Array(R);
    for (let r = 0; r < R; r++) {
      if (big[r] < 0) continue;
      const c = cnt[r], mL = sum[r * 4] / c, mA = sum[r * 4 + 1] / c, mB = sum[r * 4 + 2] / c;
      const sd = Math.sqrt(Math.max(0, sum[r * 4 + 3] / c - mL * mL - mA * mA - mB * mB));
      let bands = 0;
      for (let k = 0; k < P; k++) if (hist[big[r] * P + k] >= SMART.band * c) bands++;
      if (sd >= SMART.minStd && bands >= 2) grad[r] = 1;
    }
    for (let i = 0; i < n; i++) if (mask[i] && grad[region[i]]) live[i] = 1;

    // rozptyl s místní silou (sila = jedno číslo, nebo síla pro každý bod), chyba nepřeteče přes skutečnou hranu
    const TAPS = [1, 0, 7 / 16, -1, 1, 3 / 16, 0, 1, 5 / 16, 1, 1, 1 / 16];
    const diffuse = (sila) => {
      const ix = idx.slice();
      const buf = lab.slice();
      for (let y = 0; y < height; y++) {
        const ltr = y % 2 === 0;
        for (let j = 0; j < width; j++) {
          const x = ltr ? j : width - 1 - j, i = y * width + x;
          if (!live[i]) continue;
          const L = buf[i * 3], A = buf[i * 3 + 1], B = buf[i * 3 + 2];
          const k = nearest(L, A, B, fireOk(i));
          ix[i] = k;
          const s = typeof sila === 'number' ? sila : sila[i];
          if (s <= 0) continue;
          let eL = (L - pl[k * 3]) * s, eA = (A - pl[k * 3 + 1]) * s, eB = (B - pl[k * 3 + 2]) * s;
          const e = Math.hypot(eL, eA, eB);
          if (e > SMART.maxErr) { const f = SMART.maxErr / e; eL *= f; eA *= f; eB *= f; }
          for (let t = 0; t < TAPS.length; t += 3) {
            const xx = x + (ltr ? TAPS[t] : -TAPS[t]), yy = y + TAPS[t + 1];
            if (xx < 0 || xx >= width || yy >= height) continue;
            const q = yy * width + xx;
            if (!live[q] || region[q] !== region[i]) continue;
            const w = TAPS[t + 2];
            buf[q * 3] += eL * w; buf[q * 3 + 1] += eA * w; buf[q * 3 + 2] += eB * w;
          }
        }
      }
      return ix;
    };

    // Chyba mapy proti předloze rozmazaná, jak ji oko vidí z dálky (pruh = rozmazaná chyba, tečky se slijí),
    // průměrně po dlaždicích. Gauss je oddělitelný: vodorovně do tmp, svisle rovnou do součtu dlaždice.
    const RAD = Math.ceil(SMART.sigma * 2);
    const gw = new Float64Array(2 * RAD + 1);
    let gsum = 0;
    for (let d = -RAD; d <= RAD; d++) gsum += gw[d + RAD] = Math.exp(-(d * d) / (2 * SMART.sigma ** 2));
    for (let d = 0; d < gw.length; d++) gw[d] /= gsum;
    const TS = SMART.tile, tw = Math.ceil(width / TS), th = Math.ceil(height / TS), NT = tw * th;
    const err = new Float32Array(n * 3), tmp = new Float32Array(n * 3);
    const tileErr = (ix) => {
      err.fill(0);
      for (let i = 0; i < n; i++) {
        if (!live[i]) continue;
        const k = ix[i];
        err[i * 3] = pl[k * 3] - lab[i * 3]; err[i * 3 + 1] = pl[k * 3 + 1] - lab[i * 3 + 1]; err[i * 3 + 2] = pl[k * 3 + 2] - lab[i * 3 + 2];
      }
      for (let y = 0; y < height; y++) {
        const row = y * width;
        for (let x = 0; x < width; x++) {
          let l = 0, aa = 0, bb = 0;
          const lo = Math.max(-RAD, -x), hi = Math.min(RAD, width - 1 - x);
          for (let d = lo; d <= hi; d++) {
            const j = (row + x + d) * 3, w = gw[d + RAD];
            l += err[j] * w; aa += err[j + 1] * w; bb += err[j + 2] * w;
          }
          const o = (row + x) * 3;
          tmp[o] = l; tmp[o + 1] = aa; tmp[o + 2] = bb;
        }
      }
      const sum = new Float64Array(NT), cntT = new Float64Array(NT);
      for (let y = 0; y < height; y++) {
        const lo = Math.max(-RAD, -y), hi = Math.min(RAD, height - 1 - y);
        const trow = Math.floor(y / TS) * tw;
        for (let x = 0; x < width; x++) {
          const i = y * width + x;
          if (!live[i]) continue;
          let l = 0, aa = 0, bb = 0;
          for (let d = lo; d <= hi; d++) {
            const j = (i + d * width) * 3, w = gw[d + RAD];
            l += tmp[j] * w; aa += tmp[j + 1] * w; bb += tmp[j + 2] * w;
          }
          const t = trow + Math.floor(x / TS);
          sum[t] += Math.sqrt(l * l + aa * aa + bb * bb);
          cntT[t]++;
        }
      }
      for (let t = 0; t < NT; t++) sum[t] = cntT[t] ? sum[t] / cntT[t] : -1;
      return sum;
    };

    // každá dlaždice dostane nejslabší zkoušenou sílu, se kterou chyba nepřekročí tol (jinak tu nejlepší)
    const levels = [0, ...SMART.levels];
    const errs = [tileErr(idx)];
    for (const k of SMART.levels) errs.push(tileErr(diffuse(k * strength)));
    const pick = new Float32Array(NT);
    for (let t = 0; t < NT; t++) {
      if (errs[0][t] < 0) continue;
      let c = levels.findIndex((_, j) => errs[j][t] <= SMART.tol);
      if (c < 0) { c = 0; for (let j = 1; j < levels.length; j++) if (errs[j][t] < errs[c][t]) c = j; }
      pick[t] = levels[c];
    }
    // síla plynule mezi středy dlaždic, ať na hranici dlaždic nevznikne schod v hustotě teček
    for (let y = 0; y < height; y++) {
      const fy = Math.min(th - 1, Math.max(0, (y + 0.5) / TS - 0.5));
      const y0 = Math.floor(fy), y1 = Math.min(th - 1, y0 + 1), wy = fy - y0;
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!live[i]) continue;
        const fx = Math.min(tw - 1, Math.max(0, (x + 0.5) / TS - 0.5));
        const x0 = Math.floor(fx), x1 = Math.min(tw - 1, x0 + 1), wx = fx - x0;
        const top = pick[y0 * tw + x0] * (1 - wx) + pick[y0 * tw + x1] * wx;
        const bottom = pick[y1 * tw + x0] * (1 - wx) + pick[y1 * tw + x1] * wx;
        strengthAt[i] = (top * (1 - wy) + bottom * wy) * strength;
      }
    }
    idx.set(diffuse(strengthAt));
  }

  // 4) úklid tam, kde nejsou tečky
  const quiet = (i) => mask[i] && strengthAt[i] < 0.05;
  const minimum = Math.max(3, Math.floor(SMART.prune * fg));
  // body bez teček v seznamech podle barvy (vyřazená barva předá své body nejbližší zbylé)
  const count = new Int32Array(P), head = new Int32Array(P).fill(-1), link = new Int32Array(n);
  for (let i = n - 1; i >= 0; i--) {
    if (!quiet(i)) continue;
    const k = idx[i];
    count[k]++;
    link[i] = head[k];
    head[k] = i;
  }
  const alive = new Uint8Array(P);
  for (let k = 0; k < P; k++) alive[k] = count[k] > 0 ? 1 : 0;
  for (;;) {
    let used = 0, rare = -1;
    for (let k = 0; k < P; k++) if (alive[k]) { used++; if (rare < 0 || count[k] < count[rare]) rare = k; }
    if (used <= SMART.keep || rare < 0 || count[rare] >= minimum) break;
    alive[rare] = 0;
    for (let i = head[rare]; i >= 0;) {
      const after = link[i];
      const t = nearestExact(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2], fireOk(i), alive);
      idx[i] = t;
      count[t]++;
      link[i] = head[t];
      head[t] = i;
      i = after;
    }
    head[rare] = -1;
    count[rare] = 0;
  }
  const around = new Int16Array(8), aroundN = new Uint8Array(8);
  for (let round = 0; round < 2; round++) {
    const was = idx.slice();
    let changed = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!quiet(i)) continue;
        let m = 0, own = false;
        for (let dy = -1; dy <= 1 && !own; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if ((!dx && !dy) || xx < 0 || xx >= width) continue;
            const j = yy * width + xx;
            if (!mask[j]) continue;
            const v = was[j];
            if (v === was[i]) { own = true; break; }
            let f = 0;
            while (f < m && around[f] !== v) f++;
            if (f === m) { around[m] = v; aroundN[m] = 0; m++; }
            aroundN[f]++;
          }
        }
        if (own || !m) continue;
        let best = 0;
        for (let f = 1; f < m; f++) if (aroundN[f] > aroundN[best] || (aroundN[f] === aroundN[best] && around[f] < around[best])) best = f;
        if (aroundN[best] >= 4 && dist(i, around[best]) <= SMART.speck) { idx[i] = around[best]; changed++; }
      }
    }
    if (!changed) break;
  }
  for (let i = 0; i < n; i++) if (mask[i]) out[i] = pal.list[idx[i]].byte;
  return out;
}

/**
 * Které barvy vynechat, aby obrázek měl nejvýš maxIds druhů bloků (barva mapy = jeden druh bloku, odstíny
 * dělá výška). Body obrázku se seskupí podle nejbližšího odstínu a pak se chamtivě vyřazuje barva, jejíž
 * skupiny se nejlevněji přesunou k nejbližšímu zbylému odstínu (vzdálenost v Oklab, váženo počtem bodů).
 * Barvy, které obrázek vůbec nepotřebuje, jdou pryč první.
 * @returns {number[]} bajty (všechny odstíny) vyřazených barev, prázdné = omezení nic nemění
 */
export function limitColors(rgba, width, height, { mode = 'all', exclude = [], maxIds = 0 } = {}) {
  if (!(maxIds > 0)) return [];
  const pal = paletteTable(mode, exclude);
  const idOf = pal.list.map((c) => c.id);
  const ids = [...new Set(idOf)];
  if (ids.length <= maxIds) return [];
  const index = new Map(pal.list.map((c, i) => [c.byte, i]));
  const cnt = new Float64Array(pal.list.length), sum = new Float64Array(pal.list.length * 3);
  for (let i = 0, n = width * height; i < n; i++) {
    if (rgba[i * 4 + 3] < 128) continue;
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const k = index.get(nearestIn(pal, r, g, b));
    cnt[k]++;
    sum[k * 3] += r; sum[k * 3 + 1] += g; sum[k * 3 + 2] += b;
  }
  // skupina = body s nejbližším odstínem k, místo = Oklab jejich průměrné barvy, owner = odstín, kam teď patří
  const groups = [];
  for (let k = 0; k < pal.list.length; k++) {
    if (!cnt[k]) continue;
    const mean = (c) => Math.round(sum[k * 3 + c] / cnt[k]); // oklab bere celá čísla 0–255
    groups.push({ n: cnt[k], lab: oklab(mean(0), mean(1), mean(2)), owner: k });
  }
  const d2 = (lab, k) => (lab[0] - pal.lab[k * 3]) ** 2 + (lab[1] - pal.lab[k * 3 + 1]) ** 2 + (lab[2] - pal.lab[k * 3 + 2]) ** 2;
  const kept = new Set(ids);
  /** Nejbližší odstín skupiny mezi barvami, které zůstávají, kromě barvy skip. */
  const nearestKept = (lab, skip) => {
    let best = -1, bestD = Infinity;
    for (let k = 0; k < pal.list.length; k++) {
      if (idOf[k] === skip || !kept.has(idOf[k])) continue;
      const d = d2(lab, k);
      if (d < bestD) { bestD = d; best = k; }
    }
    return [best, bestD];
  };
  while (kept.size > maxIds) {
    let pick = -1, pickCost = Infinity;
    for (const id of kept) {
      let cost = 0;
      for (const g of groups) {
        if (idOf[g.owner] !== id) continue;
        cost += g.n * (nearestKept(g.lab, id)[1] - d2(g.lab, g.owner));
        if (cost >= pickCost) break;
      }
      if (cost < pickCost || (cost === pickCost && id < pick)) { pickCost = cost; pick = id; }
    }
    if (pick < 0) break; // pojistka: nic se nedá vybrat (nemá nastat)
    kept.delete(pick);
    for (const g of groups) if (idOf[g.owner] === pick) g.owner = nearestKept(g.lab, pick)[0];
  }
  return pal.list.filter((c) => !kept.has(c.id)).map((c) => c.byte);
}

/**
 * RGBA (šířka × výška) -> bajty mapy.
 * @param {Uint8ClampedArray|Uint8Array} rgba
 * @param {{mode?: string, dither?: string, strength?: number, exclude?: number[], maxIds?: number}} opts
 * maxIds: nejvýš tolik druhů bloků (barev mapy), 0 = bez omezení.
 * Body s průhledností pod 50 % dostanou bajt 0 (průhledná mapa).
 */
export function quantize(rgba, width, height, { mode = 'all', dither = 'floyd', strength = 1, exclude = [], maxIds = 0 } = {}) {
  if (maxIds > 0) {
    const off = limitColors(rgba, width, height, { mode, exclude, maxIds });
    if (off.length) exclude = [...exclude, ...off];
  }
  const n = width * height;
  const out = new Uint8Array(n);
  const s = Math.max(0, Math.min(1, strength));
  const pal = paletteTable(mode, exclude);
  if (dither === 'smart' || dither === 'clean') return smartQuantize(rgba, width, height, pal, { dots: dither === 'smart', strength: s });
  const kernel = KERNELS[dither];
  if (kernel) {
    const taps = kernel.taps.map(([dx, dy, w]) => [dx, dy, w / kernel.div]);
    const buf = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      buf[i * 3] = rgba[i * 4]; buf[i * 3 + 1] = rgba[i * 4 + 1]; buf[i * 3 + 2] = rgba[i * 4 + 2];
    }
    for (let y = 0; y < height; y++) {
      const ltr = !kernel.serpentine || y % 2 === 0; // střídání směru řádků brání „šnůrám“ teček
      for (let j = 0; j < width; j++) {
        const x = ltr ? j : width - 1 - j;
        const i = y * width + x;
        if (rgba[i * 4 + 3] < 128) { out[i] = 0; continue; }
        const r = clamp(buf[i * 3]), g = clamp(buf[i * 3 + 1]), b = clamp(buf[i * 3 + 2]);
        const byte = nearestIn(pal, r, g, b);
        out[i] = byte;
        const pc = RGBA32[byte];
        const er = (r - (pc & 255)) * s;
        const eg = (g - ((pc >>> 8) & 255)) * s;
        const eb = (b - ((pc >>> 16) & 255)) * s;
        for (const [dx, dy, w] of taps) {
          const xx = x + (ltr ? dx : -dx), yy = y + dy;
          if (xx < 0 || xx >= width || yy >= height) continue;
          const k = yy * width + xx;
          if (rgba[k * 4 + 3] < 128) continue; // do průhledných bodů chyba nejde
          buf[k * 3] += er * w; buf[k * 3 + 1] += eg * w; buf[k * 3 + 2] += eb * w;
        }
      }
    }
    return out;
  }
  const ord = ORDERED[dither];
  const spread = ord ? 48 * s : 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (rgba[i * 4 + 3] < 128) { out[i] = 0; continue; }
      const t = spread ? ord.t[(y & ord.mask) * ord.n + (x & ord.mask)] * spread : 0;
      out[i] = nearestIn(pal, clamp(rgba[i * 4] + t), clamp(rgba[i * 4 + 1] + t), clamp(rgba[i * 4 + 2] + t));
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
 * textByte: jedna barva, nebo pole barev, které se střídají po písmenech (maska pak nese číslo písmena od 1).
 */
export function paintText(bytes, width, height, mask, textByte, effect = 'none', effectByte = -1, size = 1) {
  if (effect === 'box' && effectByte >= 0) {
    // podklad: obdélník kolem celého nápisu, okraj size + 1 bodů, rohy seříznuté o bod
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!mask[y * width + x]) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
    if (x1 >= 0) {
      const pad = Math.max(1, size) + 1;
      const l = x0 - pad, r = x1 + pad, t = y0 - pad, b = y1 + pad;
      for (let y = Math.max(0, t); y <= Math.min(height - 1, b); y++) {
        for (let x = Math.max(0, l); x <= Math.min(width - 1, r); x++) {
          if ((x === l || x === r) && (y === t || y === b)) continue;
          bytes[y * width + x] = effectByte;
        }
      }
    }
  } else if (effect !== 'none' && effectByte >= 0 && size > 0) {
    const around = effect === 'shadow' ? shiftMask(mask, width, height, size, size) : dilate(mask, width, height, size);
    for (let i = 0; i < bytes.length; i++) if (around[i] && !mask[i]) bytes[i] = effectByte;
  }
  if (Array.isArray(textByte)) {
    const n = textByte.length;
    for (let i = 0; i < bytes.length; i++) if (mask[i]) bytes[i] = textByte[(mask[i] - 1) % n];
  } else {
    for (let i = 0; i < bytes.length; i++) if (mask[i]) bytes[i] = textByte;
  }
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

/**
 * Jakou část neprůhledných bodů pokryje `top` nejčastějších barev (po 5 bitech na kanál).
 * Kresba, logo nebo nápis má přes 90 %, fotka nebo barevný přechod kolem poloviny.
 * Při méně než 256 neprůhledných bodech vrací 0 (nedá se poznat).
 */
export function topColorShare(rgba, top = 24) {
  const hist = new Uint32Array(32768);
  let n = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 200) continue;
    hist[((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3)]++;
    n++;
  }
  if (n < 256) return 0;
  const sorted = hist.sort();
  let sum = 0;
  for (let i = sorted.length - 1; i >= Math.max(0, sorted.length - top); i--) sum += sorted[i];
  return sum / n;
}

/** Kolik bodů má jakou barvu (bez průhledných), od nejnižšího bajtu. */
export function colorCounts(bytes) {
  // počítadlo pro každý bajt: na velké mapě (milion bodů) mnohem rychlejší než Map bod po bodu
  const hist = new Uint32Array(256);
  for (let i = 0; i < bytes.length; i++) hist[bytes[i]]++;
  const counts = new Map();
  for (let b = 4; b < 256; b++) if (hist[b]) counts.set(b, hist[b]);
  return counts;
}
