// Soubor stavby z bloků (.nbt, šablona stavby z Minecraftu Java) pro mod Litematica i pro příkaz /place.
//
// Mapa kreslí z každého sloupce bloků ten nejvyšší, sklo pro ni neexistuje (vidí skrz). Odstín bodu dává
// výška bloku proti sousedovi na sever: výš = světlejší, stejně = střední, níž = tmavší. U vody rozhoduje
// hloubka: 1 blok vody je světlá, 5 střední, 10 tmavá.
// Nad horní řadou mapy proto stojí ještě jedna řada pomocných bloků (už mimo mapu). Stavba má kolem dokola
// okraj jednoho bloku, kam přijde sklo, aby voda neutekla do sousedních sloupců.
import { BASE_COLORS } from './palette.js';
import { gzipStored } from './mapdat.js';

// Šablona se zapisuje ve formátu z Minecraftu 1.21 (číslo dat 3953). Ten načte 1.21 i Litematica a novější
// hra ho sama převede. Minecraft 26.3 má vlastní novější formát: starý zápis s jeho číslem (5023) by načetl
// bez chyby, ale postavil by jen vzduch (vyzkoušeno na serveru 26.3, převod funguje až do čísla 5000).
export const STRUCTURE_DATA_VERSION = 3953;

const BLOCKS = new Map(BASE_COLORS.map(([id, , , block]) => [id, block]));
const WATER = 12;
const WATER_DEPTH = [10, 5, 1]; // hloubka vody pro odstín 0 (tmavá), 1 (střední), 2 (světlá)
export const HELPER = 'cobblestone'; // horní řada a podpěry: mapa je nevidí (jsou mimo ni nebo pod jiným blokem)
export const GLASS = 'glass';         // hráz kolem vody a dno pod ní: pro mapu průhledné
// listí neopadá, lišejník drží na bloku pod sebou
const propsOf = (name) => (name.endsWith('_leaves') ? { persistent: 'true' } : name === 'glow_lichen' ? { down: 'true' } : null);
/** Bez bloku pod sebou spadne (písek, štěrk) nebo se neudrží (koberec, lišejník). */
export const needsSupport = (name) => name === 'sand' || name === 'red_sand' || name === 'gravel' || name === 'glow_lichen' || name.endsWith('_carpet');
/** Co voda spláchne (lišejník, pavučina, koberec): vedle vody místo toho pevný blok se stejnou barvou na mapě. */
export const solidInstead = (name) => (name === 'glow_lichen' ? 'verdant_froglight' : name === 'cobweb' ? 'mushroom_stem'
  : name.endsWith('_carpet') ? name.replace(/_carpet$/, '_wool') : null);

/**
 * Plán stavby z bajtů mapy (šířka W, výška H, bajt = id × 4 + odstín, 0 průhledné).
 * Bloky mají souřadnice uvnitř stavby: x 1..W a z 1..H jsou body mapy, z = 0 je pomocná řada na severu,
 * x = 0, x = W + 1 a z = H + 1 jsou okraj jen pro sklo kolem vody. Výška začíná od 0.
 * blockOf(id) vybere blok pro barvu (jinak výchozí z palety).
 */
export function buildPlan(bytes, W, H, blockOf = (id) => BLOCKS.get(id)) {
  const cells = new Map(); // "x,y,z" -> název bloku
  const put = (x, y, z, name) => cells.set(`${x},${y},${z}`, name);
  const water = [];
  const notes = { water: 0, transparent: 0, loose: 0, darkest: 0, swapped: 0, supported: {} }; // supported: blok -> počet podpěr
  const n = H + 1; // uzel 0 = pomocná řada, uzel k = bod mapy z = k - 1
  const rel = new Int8Array(n); // vztah uzlu k k předchozímu: 1 výš, 0 stejně, -1 níž, 2 bez vztahu
  const has = new Uint8Array(n);
  const up = new Int32Array(n), down = new Int32Array(n);
  const NONE = -0x7fffffff;
  const tops = new Int32Array(W * H).fill(NONE), north = new Int32Array(W).fill(NONE); // výška bodu a pomocného bloku
  for (let x = 0; x < W; x++) {
    for (let k = 1; k < n; k++) {
      const b = bytes[(k - 1) * W + x];
      has[k] = b >= 4 ? 1 : 0;
      if (!has[k]) { rel[k] = 2; notes.transparent++; continue; }
      let shade = b & 3;
      if (shade === 3) { notes.darkest++; shade = 0; } // z bloků nejde, plán s ním počítá jako s tmavou
      if (b >> 2 === WATER) { rel[k] = 2; notes.water++; continue; } // voda má odstín podle hloubky
      if (k > 1 && !has[k - 1]) { rel[k] = 2; notes.loose++; continue; } // pod průhledným místem je vidět zem
      rel[k] = shade === 2 ? 1 : shade === 1 ? 0 : -1;
    }
    has[0] = rel[1] === 2 ? 0 : 1; // pomocný blok jen tam, kde ho první bod potřebuje
    // co nejnižší stavba: každý stoupající úsek začne od nuly, každý klesající skončí na nule
    up[0] = 0;
    for (let k = 1; k < n; k++) up[k] = rel[k] === 1 ? up[k - 1] + 1 : rel[k] === 0 ? up[k - 1] : 0;
    down[n - 1] = 0;
    for (let k = n - 2; k >= 0; k--) down[k] = rel[k + 1] === -1 ? down[k + 1] + 1 : rel[k + 1] === 0 ? down[k + 1] : 0;
    for (let k = 0; k < n; k++) {
      if (!has[k]) continue;
      const y = Math.max(up[k], down[k]);
      if (k === 0) { put(x + 1, y, 0, HELPER); north[x] = y; continue; }
      const b = bytes[(k - 1) * W + x];
      tops[(k - 1) * W + x] = y;
      if (b >> 2 === WATER) {
        const depth = WATER_DEPTH[(b & 3) === 3 ? 0 : b & 3];
        for (let d = 0; d < depth; d++) { put(x + 1, y - d, k, 'water'); water.push([x + 1, y - d, k]); }
        put(x + 1, y - depth, k, GLASS);
        continue;
      }
      const name = blockOf(b >> 2);
      put(x + 1, y, k, name);
      if (needsSupport(name)) { put(x + 1, y - 1, k, HELPER); notes.supported[name] = (notes.supported[name] ?? 0) + 1; }
    }
  }
  // hráz: vedle každé vody, kde nic není, sklo (jinak by voda tekla do volného místa)
  for (const [x, y, z] of water) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const key = `${x + dx},${y},${z + dz}`;
      const name = cells.get(key);
      const solid = name === undefined ? GLASS : solidInstead(name);
      if (!solid) continue;
      cells.set(key, solid);
      if (name !== undefined) notes.swapped++;
    }
  }
  let minY = Infinity, maxY = -Infinity;
  for (const key of cells.keys()) {
    const y = Number(key.split(',')[1]);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (!cells.size) minY = maxY = 0;
  const blocks = [];
  const counts = {};
  for (const [key, name] of cells) {
    const [x, y, z] = key.split(',').map(Number);
    blocks.push([x, y - minY, z, name]);
    counts[name] = (counts[name] ?? 0) + 1;
  }
  blocks.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]); // po vrstvách odspodu, jak se staví
  // výška horního bloku každého bodu (u vody hladina) a pomocné řady od spodku stavby, -1 = nic
  const heights = Int16Array.from(tops, (y) => (y === NONE ? -1 : y - minY));
  const northHeights = Int16Array.from(north, (y) => (y === NONE ? -1 : y - minY));
  return { size: [W + 2, maxY - minY + 1, H + 2], blocks, counts, notes, heights, north: northHeights };
}

/** Binární NBT (velké indiány), jen to, co šablona stavby potřebuje. */
function nbtWriter() {
  let buf = new Uint8Array(1 << 16), view = new DataView(buf.buffer), n = 0;
  const enc = new TextEncoder();
  const need = (k) => {
    if (n + k <= buf.length) return;
    let size = buf.length * 2;
    while (size < n + k) size *= 2;
    const next = new Uint8Array(size);
    next.set(buf.subarray(0, n));
    buf = next;
    view = new DataView(buf.buffer);
  };
  const w = {
    u8(v) { need(1); buf[n++] = v; },
    i32(v) { need(4); view.setInt32(n, v); n += 4; },
    str(s) { const b = enc.encode(s); need(2 + b.length); view.setUint16(n, b.length); n += 2; buf.set(b, n); n += b.length; },
    tag(type, name) { w.u8(type); w.str(name); },
    ints(name, values) { w.tag(9, name); w.u8(3); w.i32(values.length); for (const v of values) w.i32(v); },
    bytes: () => buf.slice(0, n),
  };
  return w;
}

/** Šablona stavby (nezabalené NBT) z plánu. */
export function structureNbt(plan, dataVersion = STRUCTURE_DATA_VERSION) {
  const states = new Map(); // název -> číslo v paletě
  for (const [, , , name] of plan.blocks) if (!states.has(name)) states.set(name, states.size);
  const w = nbtWriter();
  w.tag(10, '');
  w.tag(3, 'DataVersion'); w.i32(dataVersion);
  w.ints('size', plan.size);
  w.tag(9, 'palette'); w.u8(10); w.i32(states.size);
  for (const name of states.keys()) {
    w.tag(8, 'Name'); w.str(`minecraft:${name}`);
    const props = propsOf(name);
    if (props) {
      w.tag(10, 'Properties');
      for (const [k, v] of Object.entries(props)) { w.tag(8, k); w.str(v); }
      w.u8(0);
    }
    w.u8(0);
  }
  w.tag(9, 'blocks'); w.u8(10); w.i32(plan.blocks.length);
  for (const [x, y, z, name] of plan.blocks) {
    w.ints('pos', [x, y, z]);
    w.tag(3, 'state'); w.i32(states.get(name));
    w.u8(0);
  }
  w.tag(9, 'entities'); w.u8(0); w.i32(0);
  w.u8(0);
  return w.bytes();
}

/** Gzip, jak ho čte Minecraft. Prohlížeč ho umí zmenšit (CompressionStream), starší uloží bez zmenšení. */
export async function gzip(data) {
  if (typeof CompressionStream === 'function') {
    try {
      const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch { /* starší prohlížeč: níž bez zmenšení */ }
  }
  return gzipStored(data);
}

/** Levý horní roh čtverce mapy (128 × 128 bloků, mapa bez zvětšení), ve kterém leží souřadnice. */
export const mapCorner = (v) => Math.floor((v + 64) / 128) * 128 - 64;
