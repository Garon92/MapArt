// MapArt: obrázek na mapy do Minecraftu. Všechno běží v prohlížeči, obrázek nikam neodchází.
import { BASE_COLORS, PALETTE_MODES, TEXT_COLORS, TEXT_COLOR_NAMES, SHADE_NAMES, RGBA32, colorOfByte, blockChoices, BLOCK_NAMES, BLOCK_SETS, setAllows, setOffBytes } from './palette.js';
import { MAP, DITHERS, quantize, adjust, sharpen, cutBackground, nearestByte, gradientStops, bytesToRgba, paintText, colorCounts, topColorShare, splitTiles } from './convert.js';
import { FIRST_ID, mapDat, zipStored, giveCommand } from './mapdat.js';
import { buildPlan, structureNbt, gzip, mapCorner, needsSupport, solidInstead, HELPER, GLASS } from './structure.js';
import { buildFile, parseFile, joinTiles, MAX_SIDE } from './format.js';
import { pixelTextMask, missingChars, glyph, SYMBOL_GROUPS, LINE, CAP } from './pixelfont.js';
import { MAX_LAYERS, blankLayer, readLayers, unpackLayers, paintAt, flattenedPaint } from './layers.js';
import { plotDrawing, PLOT_LIMIT } from './plot.js';
import { LAYER, encodeLayer, line, region, ellipse, rectOutline, constrain } from './paint.js';
import { STICKERS, STICKER_SIZE } from './stickers.js';
import { frontView, looksSlim, findSkin } from './skin.js';
import { PRESETS, presetOf, TONES, TUNING, DITHER_HELP, styleOf } from './settings.js';
import { templates, matchesTemplate } from './templates.js';
import { sampleLandscape } from './sample.js';
import { qrEncode, QR_RECOVERY } from './qr.js';
import * as projects from './projects.js';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const FONTS = {
  pixel: { label: 'Pixelové', min: 1, max: 12, unit: '×' },
  sans: { label: 'Tučné', css: '800 {s}px Figtree, system-ui, sans-serif', min: 8, max: 240, unit: ' px' },
  serif: { label: 'Patkové', css: '700 {s}px Fraunces, Georgia, serif', min: 8, max: 240, unit: ' px' },
  qr: { label: 'QR kód', min: 1, max: 8, unit: '×' }, // velikost = bodů mapy na jeden čtvereček kódu
};
// Světlý okraj kolem QR kódu ve čtverečcích: podle normy 4, telefonům stačí 2 (na mapě je místa málo).
const QR_QUIET = 2;
const EFFECTS = { outline: 'Obrys', shadow: 'Stín', box: 'Podklad', none: 'Bez okraje' };
// Duhový nápis: každé písmeno jinou barvou, pořád dokola červená, oranžová, žlutá, zelená, modrá, fialová
// (oheň, oranžová vlna, žlutá vlna, smaragd, lapis, purpurová vlna; nejsvětlejší odstín, který paleta má).
const RAINBOW = 'rainbow';
const RAINBOW_IDS = [4, 15, 18, 33, 32, 16];
const rainbowBytes = (mode) => {
  const shade = PALETTE_MODES[mode].shades.includes(2) ? 2 : 1;
  return RAINBOW_IDS.map((id) => id * 4 + shade);
};
// Přechod v písmenech: shora jedna barva, dolů druhá, mezi nimi nejbližší barvy palety. Každý řádek nápisu
// má přechod zvlášť přes výšku verzálek, čárky nad písmeny mají horní barvu a ocásky (j, y) dolní.
const GRADIENT = 'gradient';
// Stupně jsou vybrané ručně z palety (bajty mapy, id × 4 + odstín), shora dolů, ať jsou to pěkné pásy
// jako v pixel artu. Vlastní přechod (jiné dvě barvy) dopočítá stupně gradientStops v convert.js.
const GRADIENTS = [
  ['Oheň', [18 * 4 + 2, 30 * 4 + 1, 15 * 4 + 2, 4 * 4 + 2]],                // žlutá, zlato, oranžová, oheň
  ['Zlato', [30 * 4 + 2, 30 * 4 + 1, 40 * 4 + 2, 37 * 4 + 2]],              // zlato, žlutá a oranžová terakota
  ['Led', [8 * 4 + 2, 5 * 4 + 2, 17 * 4 + 2, 32 * 4 + 2]],                  // sníh, led, světle modrá, lapis
  ['Moře', [31 * 4 + 2, 17 * 4 + 2, 32 * 4 + 2, 25 * 4 + 2]],               // diamant, světle modrá, lapis, modrá
  ['Tráva', [19 * 4 + 2, 1 * 4 + 2, 7 * 4 + 2, 7 * 4 + 1]],                 // limetková, tráva, listí
  ['Bonbon', [20 * 4 + 2, 20 * 4 + 1, 16 * 4 + 2, 16 * 4 + 1]],             // růžová, purpurová
  ['Nebe', [25 * 4 + 2, 32 * 4 + 2, 17 * 4 + 2, 5 * 4 + 2]],                // modrá, lapis, světle modrá, led
  ['Západ', [24 * 4 + 1, 16 * 4 + 2, 20 * 4 + 2, 15 * 4 + 2, 18 * 4 + 2]],  // fialová, purpurová, růžová, oranžová, žlutá
]
/** Hotový přechod podle krajních barev (uložené nápisy a pozadí mají jen ty), jinak undefined. */
const gradientPreset = (top, bottom) => GRADIENTS.find(([, s]) => s[0] === top && s.at(-1) === bottom);
const gradCache = new Map(); // barvy přechodů podle palety a krajních barev
/** Hodnota bodu v masce přechodu: 1 nahoře až 255 dole (f je poloha 0–1, mimo se ořízne). */
const gradLevel = (f) => 1 + Math.round(Math.min(1, Math.max(0, f)) * 254);
const ZOOM_STEPS = [0.125, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32];
const MAX_TEXTS = 20; // víc nápisů uložení nepřečte (a na mapy se stejně nevejdou)
const WHITE = 34;   // sníh, nejsvětlejší odstín
const BLACK = 118;  // černá vlna
const PAPER = 10;   // písek, světlý odstín
const SAVED_SOURCE_LIMIT = 6e6;
// prst místo myši (telefon, tablet)
const TOUCH = matchMedia('(pointer: coarse)').matches;
/** Plynulé posouvání, jen když si člověk nepřeje omezit pohyb na obrazovce. */
const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

function defaults() {
  return {
    columns: 1, rows: 1, background: -1, background2: -1, borderWidth: 0, borderColor: BLACK,
    fit: 'cover', zoom: 1, offsetX: 0, offsetY: 0, rotate: 0, flip: false, pixelArt: false,
    cutout: false, cutoutTol: 30,
    brightness: 0, contrast: 0, saturation: 0, sharpen: 0,
    mode: 'all', blockset: 'all', maxIds: 0, dither: 'floyd', strength: 85, exclude: [],
    recolor: [],   // nahrazené barvy obrázku: [[z, na], …], na = -1 průhledná
    texts: [],
    layers: [blankLayer()], activeLayer: 0,
    item: { name: '', nameColor: 'gold', lore: '' },
    player: '',
  };
}

let state = defaults();
let source = null;   // { id, url, name, img, w, h, mips }
let sourceIds = 0;
let fontsVersion = 0;
let dirty = null;    // tah tužkou nebo posun nápisu: body změněné od posledního snímku { x0, y0, x1, y1 }
let strokeQueued = false;
let img = null;      // převedený obrázek bez nápisů: { key, W, H, bytes, orig, fixed } (nápisy se kreslí zvlášť, převod je pomalý)
let base = null;     // výsledek bez ručních úprav: { key, W, H, bytes, orig, boxes } (+ from, texts, fonts pro patchTexts)
let composeLater = 0; // odložené složení po překreslení nápisu (patchTexts)
let peekOn = false;   // náhled v rohu je vidět (mobil, velký náhled odjel nahoru)
let peekQueued = false;
let planes = unpackLayers(state.layers);
let paintLayer = planes.buffers[state.activeLayer];
let paintCount = 0;
let tool = 'move';
let brush = 1;
let gridSnap = false; // štětec kreslí do mřížky po svých velikostech (velké body jako pixel art)
let mirror = 0; // zrcadlo při kreslení: 0 vypnuté, 1 zleva doprava, 2 shora dolů, 3 do čtyř (osa uprostřed obrázku)
const MIRROR_NAMES = ['vypnuté', 'zleva doprava', 'shora dolů', 'do čtyř'];
const SHAPE_TOOLS = ['line', 'rect', 'ellipse'];
const SHAPE_NAMES = { line: 'Čára', rect: 'Obdélník', ellipse: 'Kruh' };
const FILLED_NAMES = { rect: 'Plný obdélník', ellipse: 'Plný kruh' };
let shapeFilled = false; // obdélník a kruh rovnou vybarvené (přepíná druhé klepnutí na nástroj)
const MIRROR_TOOLS = ['pencil', 'eraser', 'fill', ...SHAPE_TOOLS, 'sticker'];
const BRUSH_TOOLS = ['pencil', 'eraser', ...SHAPE_TOOLS]; // kreslí štětcem: velikost a mřížka
const COLOR_TOOLS = ['pencil', 'fill', ...SHAPE_TOOLS];   // kreslí barvou tužky
const BRUSH_KEY = 'mapart-brush';
try { const b = JSON.parse(localStorage.getItem(BRUSH_KEY) || 'null'); if (b) { brush = Math.min(16, Math.max(1, b.size | 0)); gridSnap = Boolean(b.grid); shapeFilled = Boolean(b.filled); } } catch { /* soukromé okno */ }
const saveBrush = () => { try { localStorage.setItem(BRUSH_KEY, JSON.stringify({ size: brush, grid: gridSnap, filled: shapeFilled })); } catch { /* jen se nezapamatuje */ } };
// Nálepka: hotový obrázek 16 × 16 bodů zvětšený celým násobkem (2× = 32 × 32 bodů). Pamatuje se poslední.
const STICKER_KEY = 'mapart-sticker';
let sticker = STICKERS[0];
let stickerScale = 2;
let stickerChosen = false; // poprvé se při zvolení nástroje rovnou otevře výběr obrázku
let recentStickers = [];   // rychlé nálepky místo rychlých barev: naposledy použité, pak ostatní
try {
  const s = JSON.parse(localStorage.getItem(STICKER_KEY) || 'null');
  const found = s && STICKERS.find((k) => k.id === s.id);
  if (found) { sticker = found; stickerChosen = true; stickerScale = Math.min(16, Math.max(1, s.scale | 0 || 2)); }
  if (Array.isArray(s?.recent)) recentStickers = s.recent.filter((id) => STICKERS.some((k) => k.id === id)).slice(0, 7);
} catch { /* soukromé okno */ }
const saveSticker = () => { try { localStorage.setItem(STICKER_KEY, JSON.stringify({ id: sticker.id, scale: stickerScale, recent: recentStickers })); } catch { /* jen se nezapamatuje */ } };
let paintColor = BLACK; // -1 = průhledná
// Rychlé barvy vedle tlačítka Barva: naposledy použité (nejnovější první), doplněné základními.
// Bez otevírání palety se tak jedním klepnutím přepíná třeba mezi obrysem a výplní.
const QUICK_KEY = 'mapart-quick-colors';
const QUICK_N = 6;
// bílá (sníh), červená (oheň), žlutá, limetková, modrá (voda), hnědá, černá, oranžová, růžová, fialová
const QUICK_BASE = [34, 18, 74, 78, 50, 106, BLACK, 62, 82, 98];
let recentColors = [];
try {
  const saved = JSON.parse(localStorage.getItem(QUICK_KEY) || '[]');
  if (Array.isArray(saved)) recentColors = saved.filter((b) => b === -1 || (Number.isInteger(b) && b >= 4 && b < 256)).slice(0, QUICK_N + 1);
} catch { /* soukromé okno */ }
let result = null;   // { W, H, bytes, rgba, orig, boxes, counts }
let view = 'result';
let autoView = true;
let viewScale = 1;
let selected = -1;
let opened = false;     // uživatel už něco otevřel, uložená práce ho nesmí přepsat
let highlight = -1;     // barva zvýrazněná v náhledu (najetím na seznam barev)
let listOpen = -1;      // rozbalená barva v seznamu (je zvýrazněná, dokud se nezavře)
let listAll = false;    // na telefonu ukázané i málo použité barvy
const LIST_SHORT = 20;  // kolik nejpoužívanějších barev ukáže telefon hned
let finding = false;    // „Najít v obrázku“: klepnutí do náhledu otevře barvu v seznamu
let findTap = null;     // kde začalo klepnutí při hledání (posunutý prst se nepočítá)
let listMode = 'colors';
let blocksMap = -1; // seznam bloků jen pro jednu mapu (index po řádcích), -1 = všechny
let blocksOpen = -1; // rozbalený řádek v seznamu bloků (id barvy): výběr jiného bloku
let shownTile = -1; // mapa zvýrazněná v náhledu (seznam bloků jedné mapy je vidět)
// Odkaz na otevřenou mapu patří jen této kartě. Předlohu i úpravy čteme vždy spolu z p:<id>.
const TAB_KEY = 'mapart:open';
let project = { id: projects.newId(), saved: null }; // poslední verze známá této kartě

// ---------- kontrola uložených dat ----------
const num = (v, min, max, def) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const int = (v, min, max, def) => Math.round(num(v, min, max, def));
const oneOf = (v, list, def) => (list.includes(v) ? v : def);
const paletteByte = (v, def) => (Number.isInteger(v) && colorOfByte(v) ? v : def);

function sanitizeRecolor(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const r of raw) {
    if (!Array.isArray(r)) continue;
    const from = paletteByte(r[0], -1), to = r[1] === -1 ? -1 : paletteByte(r[1], -2);
    if (from < 0 || to === -2 || from === to || seen.has(from)) continue;
    seen.add(from);
    out.push([from, to]);
  }
  return out.slice(0, 64);
}

/** Nabídka omezení počtu druhů bloků (0 = bez omezení). */
const MAX_IDS = [0, 4, 6, 8, 10, 12, 16, 20, 24, 32];
function sanitize(raw) {
  if (!raw || typeof raw !== 'object') return defaults();
  return {
    columns: int(raw.columns, 1, MAX_SIDE, 1),
    rows: int(raw.rows, 1, MAX_SIDE, 1),
    background: raw.background === -1 ? -1 : paletteByte(raw.background, -1),
    background2: paletteByte(raw.background2, -1), // dolní barva přechodu pozadí, -1 = jedna barva
    borderWidth: int(raw.borderWidth, 0, 32, 0),
    borderColor: paletteByte(raw.borderColor, BLACK),
    fit: oneOf(raw.fit, ['cover', 'contain', 'stretch'], 'cover'),
    zoom: num(raw.zoom, 0.05, 20, 1),
    offsetX: num(raw.offsetX, -10, 10, 0),
    offsetY: num(raw.offsetY, -10, 10, 0),
    rotate: oneOf(raw.rotate, [0, 90, 180, 270], 0),
    flip: raw.flip === true,
    pixelArt: raw.pixelArt === true,
    cutout: raw.cutout === true,
    cutoutTol: int(raw.cutoutTol, 1, 100, 30),
    brightness: int(raw.brightness, -100, 100, 0),
    contrast: int(raw.contrast, -100, 100, 0),
    saturation: int(raw.saturation, -100, 100, 0),
    sharpen: int(raw.sharpen, 0, 100, 0),
    mode: oneOf(raw.mode, Object.keys(PALETTE_MODES), 'all'),
    blockset: oneOf(raw.blockset, Object.keys(BLOCK_SETS), 'all'),
    maxIds: MAX_IDS.includes(raw.maxIds) ? raw.maxIds : 0,
    dither: oneOf(raw.dither, DITHERS, 'floyd'),
    strength: int(raw.strength, 0, 100, 85),
    exclude: Array.isArray(raw.exclude) ? [...new Set(raw.exclude.filter((b) => paletteByte(b, -1) >= 0))].slice(0, 244) : [],
    recolor: sanitizeRecolor(raw.recolor),
    texts: Array.isArray(raw.texts) ? raw.texts.filter((t) => t && typeof t === 'object').slice(0, MAX_TEXTS).map(sanitizeText) : [],
    ...readLayers(raw),
    item: {
      name: String(raw.item?.name ?? '').slice(0, 50),
      nameColor: oneOf(raw.item?.nameColor, Object.keys(TEXT_COLORS), 'gold'),
      lore: String(raw.item?.lore ?? '').slice(0, 400),
    },
    player: String(raw.player ?? '').slice(0, 24),
  };
}

function sanitizeText(t) {
  const font = oneOf(t?.font, Object.keys(FONTS), 'pixel');
  const f = FONTS[font];
  return {
    text: String(t?.text ?? '').slice(0, 200),
    font,
    size: int(t?.size, f.min, f.max, font === 'pixel' ? 2 : font === 'qr' ? 3 : 24),
    x: num(t?.x, -1, 2, 0.5),
    y: num(t?.y, -1, 2, 0.5),
    color: paletteByte(t?.color, WHITE),
    fill: font === 'qr' ? 'color' : oneOf(t?.fill, ['color', RAINBOW, GRADIENT], 'color'),
    color2: paletteByte(t?.color2, BLACK), // dolní barva přechodu
    effect: oneOf(t?.effect, Object.keys(EFFECTS), 'outline'),
    effectColor: paletteByte(t?.effectColor, BLACK),
    effectSize: int(t?.effectSize, 1, 6, 1),
    align: oneOf(t?.align, ['left', 'center', 'right'], 'center'),
  };
}

/** Barva upravená na povolené odstíny podle palety. */
function inModeOf(mode, byte) {
  const c = colorOfByte(byte);
  if (!c) return byte;
  return PALETTE_MODES[mode].shades.includes(c.shade) ? byte : nearestByte(mode, ...c.rgb);
}

const inMode = (byte) => inModeOf(state.mode, byte);

const rgbCss = (byte) => {
  const c = colorOfByte(byte);
  return c ? `rgb(${c.rgb.join(' ')})` : 'transparent';
};

function plural(n, one, few, many) {
  return n === 1 ? one : n >= 2 && n <= 4 ? few : many;
}

// ---------- zdrojový obrázek ----------
function decodeImage(url) {
  const img = new Image();
  const loaded = new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
  });
  img.src = url;
  // decode() v kartě, která není vidět, umí čekat až do zobrazení; načtení stačí
  return Promise.race([loaded, img.decode()]).then(() => img, () => {
    throw new Error('Tenhle obrázek prohlížeč neumí otevřít. Ulož ho jako PNG nebo JPG a zkus to znovu.');
  });
}

/**
 * Na kolik bodů se předloha nakreslí. Mapy mají nejvýš 1024 bodů, delší strana 2048 tedy stačí
 * i na dvojnásobné přiblížení. Velmi protáhlý obrázek (pruh s nápisem, panorama) si ale nechá
 * aspoň 256 bodů na kratší straně, jinak by se na mapách rozmazal (10000 × 100 by zbylo 2048 × 20).
 */
function rasterScale(w, h) {
  return Math.min(Math.max(2048 / Math.max(w, h), 256 / Math.min(w, h)), 16384 / Math.max(w, h));
}
const keepScale = (w, h) => Math.min(1, rasterScale(w, h)); // zmenšuje se, nezvětšuje

/** Postupně zmenšované kopie: zmenšení v jednom kroku by bylo zubaté. */
function buildMips(img) {
  const levels = [img];
  let cur = img, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  while (Math.max(w, h) > 64) {
    w = Math.max(1, Math.round(w / 2));
    h = Math.max(1, Math.round(h / 2));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    // kopie v paměti počítače, ne v grafické kartě: tam zmenšení záviselo na tom, co stránka dělala předtím,
    // a stejný obrázek se stejným nastavením po znovunačtení stránky vycházel o pár bodů jinak
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, w, h);
    levels.push(c);
    cur = c;
  }
  return levels;
}

function pickLevel(mips, w, h) {
  let level = mips[0];
  for (const m of mips) {
    if (m.width >= w && m.height >= h) level = m;
    else break;
  }
  return level;
}

/**
 * Načte předlohu, ale ještě ji nepoužije (to dělá setSource). Vstup je data URL, nebo soubor:
 * velký soubor se dekóduje rovnou (bez převodu na dlouhý text) a do textu jde až zmenšená kopie.
 */
async function loadSource(input, name, size) {
  const file = typeof input === 'string' ? null : input;
  const objUrl = file ? URL.createObjectURL(file) : null;
  try {
    let url = file ? null : input;
    let img = await decodeImage(objUrl ?? url);
    let w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error('Obrázek je prázdný.');
    if ((size ?? (file ? file.size : url.length * 0.75)) > SAVED_SOURCE_LIMIT || keepScale(w, h) < 1) {
      // velkou fotku zmenšíme (rasterScale): víc bodů mapy nepotřebují
      // a stažený soubor (fotka je v něm kvůli dalším úpravám) se pak vejde i do zprávy na Discordu
      const opaque = file ? file.type === 'image/jpeg' : url.startsWith('data:image/jpeg');
      ({ url, w, h } = await shrinkImage(img, w, h, opaque));
      img = await decodeImage(url);
    } else if (file) {
      url = await readDataUrl(file);
      img = await decodeImage(url);
    }
    return { id: ++sourceIds, url, name: String(name || 'obrázek').slice(0, 120), img, w, h, mips: buildMips(img) };
  } finally {
    if (objUrl) URL.revokeObjectURL(objUrl);
  }
}

/** Zmenší obrázek (rasterScale) a vrátí ho jako data URL (JPEG, s průhledností PNG). */
async function shrinkImage(img, w, h, opaque) {
  const k = keepScale(w, h);
  const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
  let cur = img, cw = w, ch = h;
  const step = (nw, nh) => {
    const c = document.createElement('canvas');
    c.width = nw; c.height = nh;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, nw, nh);
    cur = c; cw = nw; ch = nh;
  };
  // iPhone nevytvoří plátno větší než asi 16,7 milionu bodů (místo obrázku by zůstalo prázdné):
  // obří fotka (108 Mpx) se proto nejdřív zmenší rovnou pod tuhle mez
  const MAX_AREA = 16e6;
  if ((cw / 2) * (ch / 2) > MAX_AREA) {
    const f = Math.sqrt(MAX_AREA / (cw * ch));
    step(Math.max(tw, Math.floor(cw * f)), Math.max(th, Math.floor(ch * f)));
  }
  // půlí se jen tolikrát, kolik je potřeba: zmenšení víc než na polovinu najednou by bylo zubaté
  while (Math.round(cw / 2) >= tw && Math.round(ch / 2) >= th && Math.max(cw, ch) > 64) {
    step(Math.max(1, Math.round(cw / 2)), Math.max(1, Math.round(ch / 2)));
  }
  const c = document.createElement('canvas');
  c.width = tw; c.height = th;
  const x = c.getContext('2d', { willReadFrequently: true }); // stejné plátno jako dřív, ať vyjdou stejné body
  x.imageSmoothingQuality = 'high';
  x.drawImage(cur, 0, 0, tw, th);
  let alpha = false; // JPEG průhlednost mít nemůže, u ostatních se zjistí
  if (!opaque) {
    const a = x.getImageData(0, 0, tw, th).data;
    for (let i = 3; i < a.length; i += 4) if (a[i] < 255) { alpha = true; break; }
  }
  const type = alpha ? 'image/png' : 'image/jpeg';
  // toBlob kóduje mimo hlavní vlákno, stránka se mezitím nezasekne
  const blob = await new Promise((resolve) => c.toBlob(resolve, type, 0.92));
  return { url: blob ? await readDataUrl(blob) : c.toDataURL(type, 0.92), w: tw, h: th };
}

async function setSource(input, name, size) {
  source = await loadSource(input, name, size);
}

function readDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Soubor nejde přečíst.'));
    r.readAsDataURL(file);
  });
}

// ---------- vykreslení ----------
const work = document.createElement('canvas');
const wctx = work.getContext('2d', { willReadFrequently: true });
const textCanvas = document.createElement('canvas');
const tctx = textCanvas.getContext('2d', { willReadFrequently: true });
const viewCanvas = $('#view');
const vctx = viewCanvas.getContext('2d');
const wrap = $('#canvas-wrap');
const fontsReady = new Set();

/**
 * Kopie zdroje s průhledným pozadím (velikost podle rasterScale, víc mapy nepotřebují).
 * Pamatuje si poslední citlivost, ať se při kreslení a posouvání nepočítá znovu.
 */
function cutSource(s, tol) {
  if (s.cut?.tol === tol) return s.cut;
  const k = keepScale(s.w, s.h);
  const w = Math.max(1, Math.round(s.w * k)), h = Math.max(1, Math.round(s.h * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(pickLevel(s.mips, w, h), 0, 0, w, h);
  const data = x.getImageData(0, 0, w, h);
  const info = cutBackground(data.data, w, h, tol);
  if (info.rgb) x.putImageData(data, 0, 0);
  s.cut = { tol, info, mips: info.rgb ? buildMips(c) : s.mips };
  return s.cut;
}

function drawSource(W, H, st, s) {
  const swap = st.rotate === 90 || st.rotate === 270;
  const iw = swap ? s.h : s.w, ih = swap ? s.w : s.h;
  let sx, sy;
  if (st.fit === 'stretch') {
    sx = W / iw; sy = H / ih;
  } else {
    sx = sy = st.fit === 'contain' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih);
  }
  sx *= st.zoom; sy *= st.zoom;
  const mips = st.cutout ? cutSource(s, st.cutoutTol).mips : s.mips;
  const level = st.pixelArt ? mips[0] : pickLevel(mips, s.w * (swap ? sy : sx), s.h * (swap ? sx : sy));
  wctx.save();
  wctx.imageSmoothingEnabled = !st.pixelArt;
  wctx.imageSmoothingQuality = 'high';
  wctx.translate(W / 2 + st.offsetX * W, H / 2 + st.offsetY * H);
  wctx.scale(st.flip ? -sx : sx, sy);
  wctx.rotate((st.rotate * Math.PI) / 180);
  wctx.drawImage(level, -s.w / 2, -s.h / 2, s.w, s.h);
  wctx.restore();
}

const qrCache = new Map();
/** QR kód textu nápisu (bez mezer na krajích); posledních pár se pamatuje, maska se počítá často. */
function qrOf(text) {
  const key = text.trim();
  let q = qrCache.get(key);
  if (q === undefined) {
    q = qrEncode(key);
    qrCache.set(key, q);
    if (qrCache.size > 30) qrCache.delete(qrCache.keys().next().value);
  }
  return q;
}

/**
 * Maska nápisu jen v okolí písmen, ať se u velkých obrázků nepracuje s celou plochou.
 * Vrací { box, ext, ox, oy, mw, mh, mask }: box je těsný obdélník bodů nápisu v mapě,
 * ext kam písmena sahají celá, i za okraj mapy, mask (mw × mh) začíná v mapě na ox, oy
 * a body mimo mapu v ní nejsou.
 */
function textMask(t, W, H) {
  if (!t.text.trim()) return null;
  const cx = Math.round(t.x * W), cy = Math.round(t.y * H);
  let ox, oy, mw, mh, on;
  let measured = null; // písmo z prohlížeče: kam sahá podle měření (maska se ořízne mapou)
  if (t.font === 'qr') {
    // čtverečky kódu po size × size bodech, střed kódu na místě nápisu
    const q = qrOf(t.text);
    if (!q) return null;
    const s = t.size, n = q.size;
    mw = mh = n * s;
    ox = cx - Math.floor(mw / 2);
    oy = cy - Math.floor(mh / 2);
    on = (i) => q.modules[Math.floor(Math.floor(i / mw) / s) * n + Math.floor((i % mw) / s)];
  } else if (t.font === 'pixel') {
    const m = pixelTextMask(t.text, t.size, t.align, t.fill === RAINBOW);
    ox = cx - Math.floor(m.w / 2);
    oy = cy - Math.floor(m.capBlock / 2) - m.capTop;
    mw = m.w; mh = m.h;
    on = (i) => m.mask[i];
    if (t.fill === GRADIENT) {
      const lineH = LINE * t.size, cap = CAP * t.size;
      on = (i) => m.mask[i] && gradLevel(((Math.floor(i / mw) % lineH) - m.capTop) / (cap - 1));
    }
  } else {
    const css = FONTS[t.font].css.replace('{s}', t.size);
    if (!fontsReady.has(css)) {
      fontsReady.add(css);
      document.fonts?.load(css, 'AÁČŽ').then(() => { fontsVersion++; requestRender(); }, () => {});
    }
    if (textCanvas.width !== W || textCanvas.height !== H) { textCanvas.width = W; textCanvas.height = H; }
    tctx.font = css;
    tctx.textAlign = t.align ?? 'center';
    tctx.textBaseline = 'alphabetic';
    tctx.fillStyle = '#000';
    const lines = t.text.split('\n');
    const cap = tctx.measureText('H').actualBoundingBoxAscent || t.size * 0.7;
    const lh = Math.round(t.size * 1.2);
    const first = Math.round(cy - ((lines.length - 1) * lh + cap) / 2 + cap);
    // zarovnání řádků uvnitř bloku, blok sám zůstane na svém místě
    const half = t.align === 'left' || t.align === 'right' ? Math.max(...lines.map((l) => tctx.measureText(l).width)) / 2 : 0;
    const ax = t.align === 'left' ? cx - half : t.align === 'right' ? cx + half : cx;
    // kam písmena sahají (s rezervou na vyhlazené okraje); jen tahle část plátna se čte zpátky
    let l = Infinity, r = -Infinity, top = Infinity, bottom = -Infinity;
    lines.forEach((line, i) => {
      const mt = tctx.measureText(line);
      const b = first + i * lh;
      l = Math.min(l, ax - mt.actualBoundingBoxLeft);
      r = Math.max(r, ax + mt.actualBoundingBoxRight);
      top = Math.min(top, b - mt.actualBoundingBoxAscent);
      bottom = Math.max(bottom, b + mt.actualBoundingBoxDescent);
    });
    measured = r > l && bottom > top ? { x0: Math.floor(l), y0: Math.floor(top), x1: Math.ceil(r), y1: Math.ceil(bottom) } : null;
    ox = Math.max(0, Math.floor(l) - 3);
    oy = Math.max(0, Math.floor(top) - 3);
    mw = Math.min(W, Math.ceil(r) + 3) - ox;
    mh = Math.min(H, Math.ceil(bottom) + 3) - oy;
    if (!(mw > 0 && mh > 0)) return { box: null, ext: measured };
    tctx.clearRect(ox, oy, mw, mh);
    lines.forEach((line, i) => tctx.fillText(line, ax, first + i * lh));
    const a = tctx.getImageData(ox, oy, mw, mh).data;
    on = (i) => a[i * 4 + 3] >= 128;
    if (t.fill === RAINBOW) {
      // duha: bod patří písmenu, do jehož šířky na svém řádku padne (mezery se nepočítají)
      let n = 0;
      const rows = lines.map((line) => {
        const width = tctx.measureText(line).width;
        const start = t.align === 'left' ? ax : t.align === 'right' ? ax - width : ax - width / 2;
        const edges = [], ids = [];
        let prefix = '';
        for (const ch of line) {
          prefix += ch;
          edges.push(start + tctx.measureText(prefix).width);
          if (ch.trim()) n++;
          ids.push(Math.max(1, Math.min(255, n)));
        }
        return { edges, ids };
      });
      on = (i) => {
        if (a[i * 4 + 3] < 128) return 0;
        const x = ox + (i % mw) + 0.5, y = oy + Math.floor(i / mw) + 0.5;
        const { edges, ids } = rows[Math.max(0, Math.min(lines.length - 1, Math.round((y - first + cap / 2) / lh)))];
        let k = 0;
        while (k < edges.length - 1 && x >= edges[k]) k++;
        return ids[k] ?? 1;
      };
    } else if (t.fill === GRADIENT) {
      // přechod přes výšku verzálek řádku, do kterého bod patří
      on = (i) => {
        if (a[i * 4 + 3] < 128) return 0;
        const y = oy + Math.floor(i / mw) + 0.5;
        const li = Math.max(0, Math.min(lines.length - 1, Math.round((y - first + cap / 2) / lh)));
        return gradLevel((y - 0.5 - (first + li * lh - cap)) / Math.max(1, cap - 1));
      };
    }
  }
  const mask = new Uint8Array(mw * mh);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < mh; y++) {
    const yy = oy + y;
    if (yy < 0 || yy >= H) continue;
    for (let x = 0; x < mw; x++) {
      const xx = ox + x;
      if (xx < 0 || xx >= W) continue;
      const v = on(y * mw + x);
      if (!v) continue;
      mask[y * mw + x] = v;
      if (xx < x0) x0 = xx;
      if (xx > x1) x1 = xx;
      if (yy < y0) y0 = yy;
      y1 = yy;
    }
  }
  const box = x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  let ext = box; // celý v mapě: kam sahá, je těsný obdélník v ní
  if (measured) {
    if (measured.x0 < 0 || measured.y0 < 0 || measured.x1 > W || measured.y1 > H) ext = measured;
  } else if (ox < 0 || oy < 0 || ox + mw > W || oy + mh > H) ext = maskExtent(on, mw, mh, ox, oy);
  return { ox, oy, mw, mh, mask, box, ext };
}

/** Těsný obdélník bodů celé masky (i těch mimo mapu), x1 a y1 už za ním. */
function maskExtent(on, mw, mh, ox, oy) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      if (!on(y * mw + x)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? null : { x0: ox + x0, y0: oy + y0, x1: ox + x1 + 1, y1: oy + y1 + 1 };
}

let renderQueued = false;
function requestRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; render(); });
}

/** Klíč převodu obrázku: všechno kromě nápisů, ručních úprav, názvu a hráče. */
function imageKey() {
  const { item, player, layers, activeLayer, texts, recolor, ...rest } = state;
  return `${source?.id ?? 0}|${JSON.stringify(rest)}`;
}

/** Klíč všeho, na čem závisí základ obrázku (bez ručních úprav, názvu a hráče). */
function baseKey() {
  return `${recolorKey(imageKey())}|${fontsVersion}|${JSON.stringify(state.texts)}`;
}

const recolorKey = (key) => (state.recolor.length ? `${key}|${JSON.stringify(state.recolor)}` : key);

/** Přemapování bajtů podle nahrazených barev (null = nic se nenahrazuje). */
function recolorMap(st) {
  if (!st.recolor.length) return null;
  const map = new Uint8Array(256);
  for (let i = 0; i < 256; i++) map[i] = i;
  for (const [from, to] of st.recolor) map[from] = to < 0 ? 0 : inModeOf(st.mode, to);
  return map;
}

let tinted = null; // obrázek po nahrazení barev (jen body obrázku, pozadí a ohraničení ne)
/** Převedený obrázek s nahrazenými barvami; bez nahrazení je to rovnou img. Počítá se jen přemapování bajtů. */
function shownImage() {
  if (!state.recolor.length) return img;
  const key = recolorKey(img.key);
  if (tinted?.key === key) return tinted;
  const map = recolorMap(state);
  const src = img.bytes, fixed = img.fixed;
  const bytes = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) bytes[i] = fixed?.[i] ? src[i] : map[src[i]];
  tinted = { key, W: img.W, H: img.H, bytes, orig: img.orig, fixed };
  return tinted;
}

// Převod barev je nejpomalejší krok. U velkých obrázků běží ve vlastním vlákně, ať se stránka nesekne,
// a vždy se počítá jen nejnovější stav (mezistavy při tažení posuvníku se přeskočí).
const ASYNC_FROM = 2 * MAP * MAP; // od 2 map (u 3 map na pomalém telefonu se posuvníky ve stránce sekaly)
let worker = null;
try {
  worker = new Worker(new URL('./worker.js?v=2', import.meta.url), { type: 'module' });
  worker.onerror = () => { worker = null; job = null; render(); };
  worker.onmessage = (e) => finishJob(e.data);
} catch {
  worker = null;
}
let job = null;      // { id, key, st, prep }
let jobSeq = 0;
let busyTimer = 0;
const waiters = [];

function render() {
  const key = baseKey();
  if (base && base.key === key) { compose(); return; }
  const ik = imageKey();
  // změnily se jen nápisy: obrázek pod nimi je hotový, převádět ho znovu není potřeba
  if (img && img.key === ik) {
    if (patchTexts(key)) return;
    base = withTexts(shownImage(), state);
    compose();
    return;
  }
  const W = state.columns * MAP, H = state.rows * MAP;
  if (!worker || W * H < ASYNC_FROM) {
    job = null;
    clearTimeout(busyTimer);
    $('#viewer').classList.remove('busy');
    img = { key: ik, ...computeImage(state, source) };
    base = withTexts(shownImage(), state);
    compose();
    return;
  }
  if (job) return; // až doběhne, spočítá se nejnovější stav
  const st = structuredClone(state);
  const prep = preparedFor(st, source);
  job = { id: ++jobSeq, key: ik, st, prep };
  // doostření a úpravy barev udělá vlákno a upravený obrázek vrátí
  const filters = { sharpen: st.sharpen, brightness: st.brightness, contrast: st.contrast, saturation: st.saturation };
  worker.postMessage({ id: job.id, rgba: prep.rgba, W, H, opts: quantizeOpts(st), filters }, [prep.rgba.buffer]);
  clearTimeout(busyTimer);
  busyTimer = setTimeout(() => $('#viewer').classList.add('busy'), 150);
}

function finishJob({ id, bytes, rgba }) {
  if (!job || id !== job.id) return;
  const j = job;
  job = null;
  clearTimeout(busyTimer);
  $('#viewer').classList.remove('busy');
  // mezitím se obrázek vrátil do stavu, který už je spočítaný: tenhle výsledek je navíc
  if (img && img.key === imageKey() && j.key !== img.key) { render(); return; }
  img = { key: j.key, ...finishImage(j.st, { ...j.prep, rgba }, bytes) };
  base = withTexts(shownImage(), state); // nápisy a nahrazené barvy vždy podle současného stavu, i na mezivýsledku
  compose();
  if (base.key !== baseKey()) render();
}

/** Je náhled hotový podle současného nastavení? */
const isFresh = () => Boolean(!renderQueued && !job && result && base && base.key === baseKey() && !composeLater);

/** Počká, až náhled odpovídá aktuálnímu stavu (před stažením). */
function fresh() {
  if (isFresh()) return Promise.resolve();
  return new Promise((resolve) => {
    waiters.push(resolve);
    render();
  });
}

const modeMaps = new Map();
/** Bajt -> bajt povolený zvolenou paletou (pro ruční úpravy). */
function modeMap() {
  let m = modeMaps.get(state.mode);
  if (!m) {
    m = new Uint8Array(256);
    for (let b = 4; b < 256; b++) m[b] = colorOfByte(b) ? inMode(b) : 0;
    modeMaps.set(state.mode, m);
  }
  return m;
}

function compose() {
  dirty = null;
  clearTimeout(composeLater);
  composeLater = 0;
  const { W, H } = base;
  const bytes = base.bytes.slice();
  paintCount = 0;
  if (state.layers.some((l) => !l.hidden && l.runs.length) || stroke || shape) {
    const mm = modeMap();
    for (let y = 0; y < H; y++) {
      const src = y * LAYER, dst = y * W;
      for (let x = 0; x < W; x++) {
        const v = paintAt(planes.visible, src + x);
        if (v) { bytes[dst + x] = v === 1 ? 0 : mm[v]; paintCount++; }
      }
    }
  }
  const sm = setMap(state); // sada bloků: nic, co vynechává, nezůstane ani v pozadí, nápisech a úpravách
  if (sm) for (let i = 0; i < bytes.length; i++) bytes[i] = sm[bytes[i]];
  result = { W, H, bytes, rgba: bytesToRgba(bytes), orig: base.orig, boxes: base.boxes, exts: base.exts ?? [], counts: colorCounts(bytes) };
  queuePresetPreviews();
  syncCutoutHint();
  syncFit();
  drawView();
  updateInfo();
  updateSizeHint();
  updateColorList();
  updateLimitHint();
  if (!job && base.key === baseKey()) waiters.splice(0).forEach((resolve) => resolve());
}

/** Kolik druhů bloků mapa opravdu má (u omezení počtu druhů). */
function updateLimitHint() {
  const hint = $('#maxblocks-hint');
  hint.hidden = !source || !state.maxIds || !result;
  if (hint.hidden) return;
  const ids = new Set();
  for (const b of result.counts.keys()) if (b >= 4) ids.add(b >> 2);
  const n = ids.size, druhu = (k) => `${k} ${plural(k, 'druh', 'druhy', 'druhů')}`;
  hint.textContent = n <= state.maxIds
    ? `Mapa teď má ${druhu(n)} bloků. Vybrané jsou ty, které obrázek vystihnou nejlépe. Míň druhů znamená míň sbírání, ale méně věrné barvy.`
    : `Obrázek má nejvýš ${druhu(state.maxIds)} bloků, celá mapa ${n}: barvy navíc přidávají nápisy, pozadí, ohraničení, nahrazené barvy nebo kreslení.`;
}

const quantizeOpts = (st) => ({ mode: st.mode, dither: st.dither, strength: st.strength / 100, exclude: st.blockset === 'all' ? st.exclude : [...st.exclude, ...setOffBytes(st.blockset)], maxIds: st.maxIds });

const setMaps = new Map();
/** Bajt -> bajt bez barev, které vynechává sada bloků (null = sada nic nevynechává). Pro pozadí, nápisy, ruční úpravy… */
function setMap(st) {
  if (st.blockset === 'all') return null;
  const key = `${st.mode}|${st.blockset}`;
  let m = setMaps.get(key);
  if (!m) {
    const off = setOffBytes(st.blockset);
    m = new Uint8Array(256);
    for (let b = 0; b < 256; b++) {
      const c = colorOfByte(b);
      m[b] = !c || setAllows(st.blockset, c.id) ? b : nearestByte(st.mode, ...c.rgb, off);
    }
    setMaps.set(key, m);
  }
  return m;
}

/**
 * Obrázek do pracovního plátna, smíchání s pozadím a úpravy barev (potřebuje plátno).
 * Bez filtrů jen nakreslí: doostření a úpravy barev pak udělá vlákno.
 */
/** Pozadí po řádcích: null = průhledné, jinak funkce řádek → bajt (přechod jde shora dolů přes celý obrázek). */
function backgroundRows(st) {
  if (st.background < 0) return null;
  const top = inModeOf(st.mode, st.background);
  if (st.background2 < 0) return () => top;
  const lut = gradientBytes(st.mode, st.background, st.background2);
  const H = st.rows * MAP;
  return (y) => lut[gradLevel(y / Math.max(1, H - 1)) - 1];
}

/** Obrázek na mapách před převodem barev. rect = jen výřez { x, y, w, h } (porovnání rozptylu). */
function prepareBase(st, src, filters = true, rect = null) {
  const W = st.columns * MAP, H = st.rows * MAP;
  if (work.width !== W || work.height !== H) { work.width = W; work.height = H; }
  wctx.setTransform(1, 0, 0, 1, 0, 0);
  wctx.clearRect(0, 0, W, H);
  if (src) drawSource(W, H, st, src);
  const { x = 0, y = 0, w = W, h = H } = rect ?? {};
  const rgba = wctx.getImageData(x, y, w, h).data;
  const bgOf = backgroundRows(st);
  if (bgOf) {
    // poloprůhledné okraje obrázku smíchat s pozadím (u přechodu s barvou jejich řádku), ať kolem nich není lem
    let row = -1, bgRgb = null;
    for (let i = 0; i < rgba.length; i += 4) {
      const a = rgba[i + 3];
      if (a === 0 || a === 255) continue;
      const yy = y + Math.floor(i / 4 / w);
      if (yy !== row) { row = yy; bgRgb = colorOfByte(bgOf(yy)).rgb; }
      const k = a / 255;
      rgba[i] = rgba[i] * k + bgRgb[0] * (1 - k);
      rgba[i + 1] = rgba[i + 1] * k + bgRgb[1] * (1 - k);
      rgba[i + 2] = rgba[i + 2] * k + bgRgb[2] * (1 - k);
      rgba[i + 3] = 255;
    }
  }
  const bg = bgOf ? bgOf(y + (h >> 1)) : -1; // výřez porovnání rozptylu: barva z jeho prostředka
  if (filters) {
    sharpen(rgba, w, h, st.sharpen);
    adjust(rgba, st);
  }
  return { W: w, H: h, rgba, bg };
}

// Nakreslený obrázek před převodem barev (pro vlákno) se pamatuje: při ladění jasu, kontrastu,
// sytosti, rozptylu nebo palety se obrázek na plátně nemění a čtení milionu bodů z plátna
// (u 8 × 8 map) je zbytečně drahé. Kopie je mnohem levnější.
let prepCache = null;
function preparedFor(st, src) {
  const key = JSON.stringify([st.columns, st.rows, st.fit, st.zoom, st.offsetX, st.offsetY, st.rotate, st.flip, st.pixelArt, st.cutout, st.cutoutTol, st.background, st.background2, st.mode]);
  if (prepCache?.src === src && prepCache.key === key) return { ...prepCache.prep, rgba: prepCache.prep.rgba.slice() };
  const prep = prepareBase(st, src, false);
  prepCache = { src, key, prep: { ...prep, rgba: prep.rgba.slice() } }; // originál odejde do vlákna
  return prep;
}

/** Po převodu barev: pozadí a ohraničení. Nápisy kreslí withTexts. */
function finishImage(st, { W, H, rgba }, bytes) {
  const orig = rgba;
  const bgOf = backgroundRows(st);
  // body pozadí a ohraničení: nahrazení barev se jich netýká (mají vlastní nastavení)
  const fixed = bgOf || st.borderWidth > 0 ? new Uint8Array(W * H) : null;
  for (let y = 0; y < H; y++) {
    const bg = bgOf ? bgOf(y) : -1;
    const bgRgb = bg >= 0 ? colorOfByte(bg).rgb : null;
    for (let i = y * W; i < (y + 1) * W; i++) {
      if (orig[i * 4 + 3] >= 128) { orig[i * 4 + 3] = 255; continue; }
      if (bgRgb) {
        bytes[i] = bg;
        fixed[i] = 1;
        orig[i * 4] = bgRgb[0]; orig[i * 4 + 1] = bgRgb[1]; orig[i * 4 + 2] = bgRgb[2]; orig[i * 4 + 3] = 255;
      } else {
        orig[i * 4 + 3] = 0;
      }
    }
  }
  if (st.borderWidth > 0) {
    const b = inModeOf(st.mode, st.borderColor);
    const [r, g, bl] = colorOfByte(b).rgb;
    const w = st.borderWidth;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (x >= w && y >= w && x < W - w && y < H - w) { x = W - w - 1; continue; }
        const i = y * W + x;
        bytes[i] = b;
        fixed[i] = 1;
        orig[i * 4] = r; orig[i * 4 + 1] = g; orig[i * 4 + 2] = bl; orig[i * 4 + 3] = 255;
      }
    }
  }
  return { W, H, bytes, orig, fixed };
}

/** Nápisy přes převedený obrázek. Obrázek zůstane, jak je, nápisy jdou do kopie. */
function withTexts(im, st) {
  const { W, H } = im;
  const key = `${im.key}|${fontsVersion}|${JSON.stringify(st.texts)}`;
  // from, texts a fonts potřebuje patchTexts: pozná podle nich, co se od složení změnilo
  const info = { key, W, H, from: im, texts: st.texts.map((t) => JSON.stringify(t)), fonts: fontsVersion };
  if (!st.texts.length) return { ...info, bytes: im.bytes, orig: im.orig, boxes: [], exts: [] };
  const bytes = im.bytes.slice();
  const orig = im.orig.slice();
  const boxes = [], exts = [];
  for (const t of st.texts) {
    const m = textMask(t, W, H);
    boxes.push(m?.box ?? null);
    exts.push(m?.ext ?? null);
    if (m?.box) stampText(t, m, st.mode, W, H, bytes, orig);
  }
  return { ...info, bytes, orig, boxes, exts };
}

// obrys, stín i podklad sahají nejvýš o šířku okraje a dva body dál než písmena
// u QR kódu světlý okraj (QR_QUIET čtverečků)
const textPad = (t) => (t.font === 'qr' ? QR_QUIET * t.size : t.effect === 'none' ? 0 : (t.effectSize ?? 1) + 2);

/** Nakreslí nápis (jeho masku m) do bajtů a barev předlohy; clip = jen tenhle obdélník. */
function stampText(t, m, mode, W, H, bytes, orig, clip) {
  const pad = textPad(t);
  const x0 = Math.max(0, m.box.x0 - pad), y0 = Math.max(0, m.box.y0 - pad);
  const w = Math.min(W, m.box.x1 + pad) - x0, h = Math.min(H, m.box.y1 + pad) - y0;
  const local = new Uint8Array(w * h);
  for (let y = m.box.y0; y < m.box.y1; y++) {
    for (let x = m.box.x0; x < m.box.x1; x++) {
      const v = m.mask[(y - m.oy) * m.mw + x - m.ox];
      if (v) local[(y - y0) * w + x - x0] = v; // u duhy číslo písmena
    }
  }
  const layer = new Uint8Array(w * h);
  if (t.font === 'qr') {
    // tmavé čtverečky na světlém podkladu, ten sahá o okraj dál (podklad má okraj o bod větší než jeho číslo)
    paintText(layer, w, h, local, inModeOf(mode, t.color), 'box', inModeOf(mode, t.effectColor), pad - 1);
  } else {
    const fill = t.fill === RAINBOW ? rainbowBytes(mode) : t.fill === GRADIENT ? gradientBytes(mode, t.color, t.color2) : inModeOf(mode, t.color);
    paintText(layer, w, h, local, fill, t.effect, inModeOf(mode, t.effectColor), t.effectSize);
  }
  const cx0 = Math.max(x0, clip ? clip.x0 : 0), cy0 = Math.max(y0, clip ? clip.y0 : 0);
  const cx1 = Math.min(x0 + w, clip ? clip.x1 : W), cy1 = Math.min(y0 + h, clip ? clip.y1 : H);
  for (let y = cy0; y < cy1; y++) {
    for (let x = cx0; x < cx1; x++) {
      const v = layer[(y - y0) * w + x - x0];
      if (!v) continue;
      const i = y * W + x;
      bytes[i] = v;
      const [r, g, b] = colorOfByte(v).rgb;
      orig[i * 4] = r; orig[i * 4 + 1] = g; orig[i * 4 + 2] = b; orig[i * 4 + 3] = 255;
    }
  }
}

/**
 * Změnily se jen nápisy (posun, přepsání, barva) a jejich počet zůstal: překreslí se jen místo,
 * kde byly a kde jsou teď, i na velké mapě je to hned. Počty barev, seznam barev a popisek
 * se dopočítají po chvilce klidu (nebo hned, když na výsledek někdo čeká). Vrací false, když to nejde.
 */
function patchTexts(key) {
  if (!base?.texts || base.from !== shownImage() || base.fonts !== fontsVersion || !result || result.W !== base.W || result.H !== base.H) return false;
  const from = base.from;
  const cur = state.texts;
  if (!cur.length || cur.length !== base.texts.length) return false;
  const { W, H, bytes, orig } = base;
  const texts = cur.map((t) => JSON.stringify(t));
  const boxes = base.boxes.slice();
  const exts = (base.exts ?? []).slice();
  const masks = [];
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  const grow = (b, pad) => {
    if (!b) return;
    x0 = Math.min(x0, b.x0 - pad); y0 = Math.min(y0, b.y0 - pad);
    x1 = Math.max(x1, b.x1 + pad); y1 = Math.max(y1, b.y1 + pad);
  };
  for (let j = 0; j < cur.length; j++) {
    if (texts[j] === base.texts[j]) continue;
    grow(boxes[j], textPad(JSON.parse(base.texts[j]))); // kde byl
    masks[j] = textMask(cur[j], W, H);
    boxes[j] = masks[j]?.box ?? null;
    exts[j] = masks[j]?.ext ?? null;
    grow(boxes[j], textPad(cur[j])); // kde je teď
  }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
  if (x0 < x1 && y0 < y1) {
    // to místo znovu z obrázku bez nápisů a do něj všechny nápisy, které tam sahají, ve stejném pořadí
    for (let y = y0; y < y1; y++) {
      bytes.set(from.bytes.subarray(y * W + x0, y * W + x1), y * W + x0);
      orig.set(from.orig.subarray((y * W + x0) * 4, (y * W + x1) * 4), (y * W + x0) * 4);
    }
    const clip = { x0, y0, x1, y1 };
    for (let j = 0; j < cur.length; j++) {
      const b = boxes[j];
      const pad = b ? textPad(cur[j]) : 0;
      if (!b || b.x1 + pad <= x0 || b.x0 - pad >= x1 || b.y1 + pad <= y0 || b.y0 - pad >= y1) continue;
      stampText(cur[j], masks[j] ?? textMask(cur[j], W, H), state.mode, W, H, bytes, orig, clip);
    }
    dirty = dirty ? { x0: Math.min(dirty.x0, x0), y0: Math.min(dirty.y0, y0), x1: Math.max(dirty.x1, x1), y1: Math.max(dirty.y1, y1) } : clip;
  }
  Object.assign(base, { key, texts, boxes, exts });
  result.boxes = boxes;
  result.exts = exts;
  drawStroke(); // přenese změněné místo do výsledku (i s ručními úpravami) a do náhledu
  moveSelection();
  syncFit();
  clearTimeout(composeLater);
  composeLater = setTimeout(() => { if (result) compose(); }, waiters.length ? 0 : 300); // result = null: mezitím nová mapa
  return true;
}

/** Rámeček vybraného nápisu na nové místo (bez překreslení celé vrstvy nad náhledem). */
function moveSelection() {
  if (view === 'frames' || view === 'compare') return; // tady se výběr neukazuje
  const box = selected >= 0 ? result.boxes[selected] : null;
  const rect = $('#overlay .sel');
  if (!box !== !rect) { layoutView(); return; } // rámeček má přibýt nebo zmizet
  if (!box) return;
  rect.classList.toggle('cut', Boolean(selectedCut()));
  const p = 2 / viewScale;
  rect.setAttribute('x', box.x0 - p);
  rect.setAttribute('y', box.y0 - p);
  rect.setAttribute('width', box.x1 - box.x0 + 2 * p);
  rect.setAttribute('height', box.y1 - box.y0 + 2 * p);
}

/** Celý základ najednou, bez vlákna (malé obrázky, náhledy šablon). */
function computeBase(st, src) {
  return withTexts({ key: '', ...computeImage(st, src) }, st);
}

function computeImage(st, src) {
  const prep = prepareBase(st, src);
  return finishImage(st, prep, quantize(prep.rgba, prep.W, prep.H, quantizeOpts(st)));
}

// ---------- ruční úpravy bodů ----------
const currentLayer = () => state.layers[state.activeLayer];
let lineFrom = null;
function decodePaint() {
  planes = unpackLayers(state.layers);
  paintLayer = planes.buffers[state.activeLayer];
  paintCount = 0;
  lineFrom = null;
}

/** Nastaví celý stav (i vrstvu kreslení). */
function setState(next) {
  state = next;
  decodePaint();
}

// ---------- náhled ----------
function fitScale(W, H) {
  const aw = wrap.clientWidth - 32, ah = wrap.clientHeight - 32;
  const dpr = window.devicePixelRatio || 1;
  let s = Math.min(aw / W, ah / H);
  if (s * dpr >= 1) s = Math.floor(s * dpr) / dpr;
  return Math.max(s, 0.05);
}

function fmtScale(s) {
  return s >= 1 ? `${Math.round(s * 100) / 100}×` : `${Math.round(s * 100)} %`;
}

/** Body k vykreslení. Při zvýraznění barvy jsou ostatní body vybledlé. */
// Rámeček s mapou ve hře: mapa zakryje celou stěnu kostky a průhlednými body prosvitne rámeček,
// po okraji březové dřevo (1/16 kostky = 8 bodů mapy), uprostřed hnědá kůže. Textura 16 × 16 jako ve hře.
const FRAME_TEX = (() => {
  const tex = new Uint8ClampedArray(16 * 16 * 3);
  let seed = 12345;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let ty = 0; ty < 16; ty++) {
    for (let tx = 0; tx < 16; tx++) {
      const edge = tx === 0 || ty === 0 || tx === 15 || ty === 15;
      const [r, g, b] = edge ? [196, 178, 124] : [126, 88, 58];
      const f = 0.9 + rnd() * 0.18;
      const i = (ty * 16 + tx) * 3;
      tex[i] = r * f; tex[i + 1] = g * f; tex[i + 2] = b * f;
    }
  }
  return tex;
})();

// Zeď za rámečky, jedna kostka = jedna mapa. Výchozí šedá bere barvu ze vzhledu stránky (jemný šum
// přes --wall a spáry), ostatní jsou vlastní kresba 16 × 16 bodů ve stálých barvách, ať jde vidět,
// jak mapa sedne na zeď z bloků, na kterou ji dáš.
const WALLS = { gray: 'Šedá', stonebrick: 'Kamenné cihly', brick: 'Cihly', oak: 'Dubová prkna', spruce: 'Smrková prkna', quartz: 'Křemen' };
const WALL_KEY = 'mapart-wall';

/** Dlaždice zdi 16 × 16 (šedá je jen šum, barvu jí dává podklad). */
function wallTile(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const x = c.getContext('2d');
  let seed = 99;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (kind === 'gray') {
    for (let ty = 0; ty < 16; ty++) {
      for (let tx = 0; tx < 16; tx++) {
        const v = rnd() - 0.5;
        x.fillStyle = v < 0 ? `rgb(0 0 0 / ${(-v * 0.24).toFixed(3)})` : `rgb(255 255 255 / ${(v * 0.12).toFixed(3)})`;
        x.fillRect(tx, ty, 1, 1);
      }
    }
    return c;
  }
  const px = new ImageData(16, 16);
  const put = (tx, ty, [r, g, b], f) => {
    const i = (ty * 16 + tx) * 4;
    px.data[i] = r * f; px.data[i + 1] = g * f; px.data[i + 2] = b * f; px.data[i + 3] = 255;
  };
  for (let ty = 0; ty < 16; ty++) {
    for (let tx = 0; tx < 16; tx++) {
      const f = 0.93 + rnd() * 0.14;
      if (kind === 'stonebrick') {
        // dvě řady cihel po 8 bodech, spáry střídavě
        const yy = ty & 7, joint = ty < 8 ? tx === 7 || tx === 15 : tx === 3 || tx === 11;
        put(tx, ty, yy === 7 || joint ? [84, 84, 84] : [124, 124, 124], yy === 0 && !joint ? f * 1.08 : f);
      } else if (kind === 'brick') {
        const row = ty >> 2, joint = row % 2 ? tx === 3 || tx === 11 : tx === 7 || tx === 15;
        put(tx, ty, (ty & 3) === 3 || joint ? [170, 162, 152] : [151, 82, 64], f);
      } else if (kind === 'oak' || kind === 'spruce') {
        // čtyři prkna po 4 bodech, konce prken pokaždé jinde, sem tam tmavší léto
        const [wood, seam] = kind === 'oak' ? [[162, 131, 79], [112, 88, 52]] : [[116, 86, 50], [78, 57, 32]];
        const joint = tx === [11, 3, 15, 7][ty >> 2];
        put(tx, ty, (ty & 3) === 3 || joint ? seam : wood, rnd() < 0.15 ? f * 0.9 : f);
      } else {
        const edge = tx === 0 || ty === 0 || tx === 15 || ty === 15;
        put(tx, ty, edge ? [214, 207, 199] : [236, 231, 224], 0.98 + (f - 0.93) * 0.3);
      }
    }
  }
  x.putImageData(px, 0, 0);
  return c;
}
const wallTexture = (kind) => `url(${wallTile(kind).toDataURL()})`;

let wallKind = 'gray';
try { wallKind = localStorage.getItem(WALL_KEY) || 'gray'; } catch { /* soukromé okno */ }
if (!WALLS[wallKind]) wallKind = 'gray';
function applyWall() {
  wrap.style.setProperty('--wall-tex', wallTexture(wallKind));
  wrap.classList.toggle('real-wall', wallKind !== 'gray');
  $('#wall-kind').value = wallKind;
}
$('#wall-kind').innerHTML = Object.entries(WALLS).map(([k, name]) => `<option value="${k}">${name}</option>`).join('');
applyWall();
$('#wall-kind').addEventListener('change', (e) => {
  wallKind = WALLS[e.target.value] ? e.target.value : 'gray';
  try { localStorage.setItem(WALL_KEY, wallKind); } catch { /* nevadí */ }
  applyWall();
});

const FRAMES_KEY = 'mapart-frames';
let invisibleFrames = false;
try { invisibleFrames = localStorage.getItem(FRAMES_KEY) === 'invisible'; } catch { /* soukromé okno */ }
$('#invisible-frames').checked = invisibleFrames;
$('#invisible-frames').addEventListener('change', (e) => {
  invisibleFrames = e.target.checked;
  try { localStorage.setItem(FRAMES_KEY, invisibleFrames ? 'invisible' : 'visible'); } catch { /* nevadí */ }
  drawView();
});

function withFrames(px, W, H) {
  const out = px === result.rgba ? px.slice() : px;
  for (let y = 0; y < H; y++) {
    const row = ((y % MAP) >> 3) * 16;
    for (let x = 0; x < W; x++) {
      const j = (y * W + x) * 4;
      if (out[j + 3]) continue;
      const t = (row + ((x % MAP) >> 3)) * 3;
      out[j] = FRAME_TEX[t]; out[j + 1] = FRAME_TEX[t + 1]; out[j + 2] = FRAME_TEX[t + 2]; out[j + 3] = 255;
    }
  }
  return out;
}

/** Na zdi je jedna kostka zdi přesně jedna mapa a spáry sedí na hranách map. */
function alignWall() {
  const b = MAP * viewScale;
  const box = viewCanvas.parentElement;
  wrap.style.setProperty('--block', `${b}px`);
  wrap.style.setProperty('--wall-x', `${box.offsetLeft % b}px`);
  wrap.style.setProperty('--wall-y', `${box.offsetTop % b}px`);
}

let split = 0.5; // porovnání: kde je dělicí čára (0 = vlevo, 1 = vpravo)
// porovnání vedle sebe (výchozí), nebo přes sebe s posuvnou čárou
let sideBySide = (() => { try { return localStorage.getItem('mapart:side') !== '0'; } catch { return true; } })();
let side = null; // { W, H, ox, oy }: rozměry obou obrázků vedle sebe a kde začíná mapa; null = jeden obrázek

// telefon na výšku: obrázky pod sebou, každý přes celou šířku (náhled se na to prodlouží, viz .stacked)
const portraitPhone = matchMedia('(max-width: 900px) and (orientation: portrait)');

/** Porovnání vedle sebe: předloha a mapa vedle sebe, nebo pod sebou, podle toho, co se do okna vejde větší. */
function sideLayout() {
  if (view !== 'compare' || !sideBySide || !result) return null;
  const { W, H } = result;
  const gap = Math.max(2, Math.round(Math.min(W, H) / 24));
  const across = !portraitPhone.matches && fitScale(2 * W + gap, H) >= fitScale(W, 2 * H + gap);
  return across ? { W: 2 * W + gap, H, ox: W + gap, oy: 0 } : { W, H: 2 * H + gap, ox: 0, oy: H + gap };
}

function viewPixels() {
  if (view === 'original') return result.orig;
  if (side) {
    const { W, H } = result;
    const out = new Uint8ClampedArray(side.W * side.H * 4); // mezera mezi obrázky zůstane průhledná
    for (let y = 0; y < H; y++) {
      out.set(result.orig.subarray(y * W * 4, (y + 1) * W * 4), y * side.W * 4);
      out.set(result.rgba.subarray(y * W * 4, (y + 1) * W * 4), ((y + side.oy) * side.W + side.ox) * 4);
    }
    return out;
  }
  if (view === 'compare') {
    const { W, H } = result;
    const out = result.rgba.slice();
    const cut = Math.round(split * W) * 4;
    for (let y = 0; y < H; y++) {
      const row = y * W * 4;
      out.set(result.orig.subarray(row, row + cut), row);
    }
    return out;
  }
  const px = highlight < 0 ? result.rgba : highlighted();
  return view === 'frames' && !invisibleFrames ? withFrames(px, result.W, result.H) : px;
}

function highlighted() {
  const src = result.rgba, bytes = result.bytes;
  // nahrazená barva: body, které ji měly (teď mají tu novou)
  const map = recolorOf(highlight) === undefined ? null : recolorMap(state);
  const was = map && img?.W === result.W && img?.H === result.H ? img.bytes : null;
  const target = was ? map[highlight] : highlight;
  const out = new Uint8ClampedArray(src.length);
  const [hr, hg, hb] = colorOfByte(target)?.rgb ?? [0, 0, 0];
  const to = 0.3 * hr + 0.59 * hg + 0.11 * hb > 128 ? 40 : 220; // ať zvýrazněná barva vynikne
  let hits = 0;
  for (let i = 0, j = 0; i < bytes.length; i++, j += 4) {
    if (bytes[i] === target && (!was || was[i] === highlight)) {
      hits++;
      out[j] = src[j]; out[j + 1] = src[j + 1]; out[j + 2] = src[j + 2]; out[j + 3] = src[j + 3];
    } else if (src[j + 3]) {
      const y = 0.3 * src[j] + 0.59 * src[j + 1] + 0.11 * src[j + 2];
      out[j] = out[j + 1] = out[j + 2] = to + (y - to) * 0.18;
      out[j + 3] = 255;
    }
  }
  return hits ? out : src; // barva v obrázku není (vyřazená): náhled zůstane, jak je
}

function drawView() {
  if (!result) return;
  side = sideLayout();
  const { W, H } = side ?? result;
  if (viewCanvas.width !== W || viewCanvas.height !== H) { viewCanvas.width = W; viewCanvas.height = H; }
  viewCanvas.classList.toggle('side', Boolean(side));
  wrap.classList.toggle('stacked', Boolean(side?.oy));
  vctx.putImageData(new ImageData(viewPixels(), W, H), 0, 0);
  layoutView();
  queuePeek();
}

// ---------- náhled v rohu ----------
// Na mobilu je panel pod náhledem: při ladění jasu nebo psaní nápisu velký náhled odjede nahoru.
// Malá kopie v rohu ukazuje výsledek dál, klepnutí vrátí stránku k velkému náhledu.
const peek = $('#peek');
const pctx = peek.querySelector('canvas').getContext('2d');
const PEEK = 92; // delší strana v bodech stránky
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => {
    // ukázat, až je z náhledu vidět jen kousek a odjel nahoru (dolů z něj stránka nevede)
    const was = peekOn;
    peekOn = !$('#viewer').hidden && e.intersectionRatio < 0.3 && e.boundingClientRect.top < 0;
    peek.hidden = !peekOn;
    if (peekOn) drawPeek();
    if (peekOn && !was) dodgePeek();
  }, { threshold: [0, 0.3], rootMargin: '-56px 0px 0px 0px' }).observe(wrap);
}
// tažením jde přesunout do jiného rohu (zapamatuje se), klepnutí vrátí k velkému náhledu
peek.dataset.corner = (() => { try { return localStorage.getItem('mapart:peek') || 'tr'; } catch { return 'tr'; } })();
let peekHome = peek.dataset.corner; // roh, který si člověk vybral; jinam náhled jen uhne
let peekDrag = null;
let peekDropped = 0;
peek.addEventListener('pointerdown', (e) => {
  peekDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  peek.setPointerCapture?.(e.pointerId);
});
peek.addEventListener('pointermove', (e) => {
  if (!peekDrag || e.pointerId !== peekDrag.id) return;
  const dx = e.clientX - peekDrag.x, dy = e.clientY - peekDrag.y;
  if (!peekDrag.moved && Math.hypot(dx, dy) < 8) return;
  peekDrag.moved = true;
  peek.classList.add('dragging');
  peek.style.transform = `translate(${dx}px, ${dy}px)`;
});
const dropPeek = (e) => {
  if (!peekDrag || e.pointerId !== peekDrag.id) return;
  const { moved } = peekDrag;
  peekDrag = null;
  if (!moved) return;
  const r = peek.getBoundingClientRect();
  peek.classList.remove('dragging');
  const vis = visibleBox();
  const corner = (r.top + r.height / 2 < (vis.top + vis.bottom) / 2 ? 't' : 'b') + (r.left + r.width / 2 < innerWidth / 2 ? 'l' : 'r');
  peek.style.transform = '';
  peek.dataset.corner = corner;
  fitPeek();
  peekHome = corner;
  peekDropped = performance.now(); // klepnutí, které po tažení případně přijde, nic nedělá
  try { localStorage.setItem('mapart:peek', corner); } catch { /* jen se nezapamatuje */ }
};
peek.addEventListener('pointerup', dropPeek);
peek.addEventListener('pointercancel', dropPeek);
peek.addEventListener('click', () => {
  if (performance.now() - peekDropped < 500) return;
  wrap.scrollIntoView({ behavior: smooth(), block: 'start' });
});

// Náhled v rohu nemá zakrývat tlačítka a pole. Když se stránka zastaví a náhled by nějaké zakryl
// tak, že nejde použít (skoro celé), uhne do rohu, kde takových zakryje míň (nejdřív na druhou
// stranu, pak dolů). Širokým polím nevadí, když z nich kus zakryje. Ve vybraném rohu je, kdykoli může.
const PEEK_AVOID = 'button, a[href], input, select, textarea, summary, [role="button"]';
const sideOf = (c) => c[0] + (c[1] === 'l' ? 'r' : 'l');
const flipOf = (c) => (c[0] === 't' ? 'b' : 't') + c[1];

// Klávesnice na telefonu zakryje spodek obrazovky: prohlížeč zmenší jen viditelnou část, takže
// náhled v dolním rohu by zůstal schovaný pod klávesnicí, právě když se píše nápis. Náhled se proto
// drží ve viditelné části (v dolním rohu nad klávesnicí). Při přiblížení prsty zůstává, jak je.
const vv = window.visualViewport;
function visibleBox() {
  if (!vv || Math.abs(vv.scale - 1) > 0.02) return { top: 0, bottom: innerHeight };
  return { top: vv.offsetTop, bottom: vv.offsetTop + vv.height };
}
function fitPeek() {
  peek.style.removeProperty('--peek-dy');
  if (!peekOn || peekDrag) return;
  const r = peek.getBoundingClientRect();
  const { top, bottom } = visibleBox();
  let dy = 0;
  if (r.bottom > bottom - 8) dy = bottom - 8 - r.bottom;
  if (r.top + dy < top + 8) dy = top + 8 - r.top;
  if (dy) peek.style.setProperty('--peek-dy', `${Math.round(dy)}px`);
}

// U posuvníku jde o jezdec: dráhu náhled zakrýt smí, jezdec ne.
// Posuvníku, kterým se zrovna táhne, nesmí zakrýt ani hodnotu (číslo vpravo nad ním).
function activeRects(el) {
  const rects = [avoidRect(el)];
  const out = el.type === 'range' && el.id ? document.querySelector(`output[data-for="${el.id}"]`) : null;
  if (out?.getClientRects().length) rects.push(out.getBoundingClientRect());
  return rects;
}
// Prvek pod prstem: posuvník na iPhonu po klepnutí zaměřený není, náhled by mu jinak neuhnul.
let peekTouched = null;
document.addEventListener('pointerdown', (e) => {
  const t = e.target.closest?.(PEEK_AVOID);
  peekTouched = t && !t.closest('#peek, .top, dialog') ? t : null;
  if (peekTouched) queueDodge();
}, true);
function avoidRect(el) {
  const r = el.getBoundingClientRect();
  if (el.type !== 'range' || r.width < 60) return r;
  const min = el.min === '' ? 0 : +el.min, max = el.max === '' ? 100 : +el.max;
  const k = max > min ? (+el.value - min) / (max - min) : 0.5;
  const x = r.left + 10 + k * (r.width - 20), y = r.top + r.height / 2;
  return { left: x - 12, right: x + 12, top: y - 12, bottom: y + 12, width: 24, height: 24 };
}

function dodgePeek() {
  if (!peekOn || peekDrag || peek.matches(':focus-visible')) return;
  const was = peek.dataset.corner;
  const { top, bottom } = visibleBox();
  // pole, do kterého se zrovna píše (nebo jezdec, kterým se táhne, i s hodnotou), nesmí zakrýt ani kouskem
  const focusedEl = document.activeElement;
  const active = focusedEl?.matches?.(PEEK_AVOID) && !focusedEl.closest('#peek, .top, dialog') ? focusedEl : peekTouched?.isConnected ? peekTouched : null;
  const focused = active ? activeRects(active) : [];
  const targets = [];
  for (const el of document.querySelectorAll(PEEK_AVOID)) {
    if (el.closest('#peek, .top, dialog')) continue;
    const r = avoidRect(el);
    if (r.width && r.height && r.bottom > top && r.top < bottom) targets.push(r);
  }
  const overlap = (a, b) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 2 && h > 2 ? w * h : 0;
  };
  const blocked = (corner) => {
    peek.dataset.corner = corner;
    fitPeek();
    const r = peek.getBoundingClientRect();
    let n = focused.some((f) => overlap(r, f)) ? 100 : 0;
    for (const t of targets) if (overlap(r, t) >= 0.4 * t.width * t.height) n++;
    return n;
  };
  let pick = peekHome, best = Infinity;
  for (const c of [peekHome, sideOf(peekHome), flipOf(peekHome), flipOf(sideOf(peekHome))]) {
    const n = blocked(c);
    if (n < best) { best = n; pick = c; }
    if (!n) break;
  }
  peek.dataset.corner = pick;
  fitPeek();
  if (pick !== was) {
    peek.style.animation = 'none'; // přeskočení do jiného rohu: znovu krátké objevení
    void peek.offsetWidth;
    peek.style.animation = '';
  }
}
let peekCheck = 0;
const queueDodge = () => {
  if (!peekOn) return;
  clearTimeout(peekCheck);
  peekCheck = setTimeout(dodgePeek, 160);
};
addEventListener('scroll', queueDodge, { passive: true });
addEventListener('resize', queueDodge);
// rozbalení části panelu nebo klepnutí můžou pod náhled posunout tlačítko i bez posunutí stránky
document.addEventListener('toggle', queueDodge, true);
document.addEventListener('click', queueDodge, true);
// klepnutí do pole otevře klávesnici: viditelná část se zmenší (a na iPhonu i posune)
document.addEventListener('focusin', queueDodge, true);
document.addEventListener('focusout', queueDodge, true);
document.addEventListener('change', queueDodge, true); // jezdec po tažení může skončit pod náhledem
if (vv) {
  const follow = () => { if (peekOn) { fitPeek(); queueDodge(); } };
  vv.addEventListener('resize', follow);
  vv.addEventListener('scroll', follow);
}

function queuePeek() {
  if (!peekOn || peekQueued) return;
  peekQueued = true;
  requestAnimationFrame(drawPeek);
}

function drawPeek() {
  peekQueued = false;
  const W = viewCanvas.width, H = viewCanvas.height;
  if (!peekOn || !W || !H) return;
  const k = PEEK / Math.max(W, H);
  const cw = Math.max(8, Math.round(W * k)), ch = Math.max(8, Math.round(H * k));
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const c = pctx.canvas;
  const bw = Math.round(cw * dpr), bh = Math.round(ch * dpr);
  if (c.width !== bw || c.height !== bh) {
    c.width = bw; c.height = bh;
    c.style.width = `${cw}px`; c.style.height = `${ch}px`;
  }
  // malá mapa se zvětší po bodech (ostře), velká zmenší s vyhlazením
  pctx.imageSmoothingEnabled = bw < W;
  pctx.imageSmoothingQuality = 'high';
  pctx.clearRect(0, 0, bw, bh);
  pctx.drawImage(viewCanvas, 0, 0, bw, bh);
}

function layoutView() {
  if (!result) return;
  const { W, H } = side ?? result; // vedle sebe: oba obrázky dohromady
  if (autoView) viewScale = fitScale(W, H);
  const cw = Math.round(W * viewScale), ch = Math.round(H * viewScale);
  viewCanvas.style.width = `${cw}px`;
  viewCanvas.style.height = `${ch}px`;
  viewCanvas.classList.toggle('smooth', viewScale < 1);
  wrap.classList.toggle('wall', view === 'frames');
  wrap.classList.toggle('bare', invisibleFrames); // neviditelný rámeček nevrhá stín
  if (view === 'frames') alignWall();
  let shown = 0;
  for (const n of result.counts.values()) shown += n;
  $('#frames-opt').hidden = view !== 'frames' || shown === result.W * result.H; // přepínač jen když má mapa průhledná místa
  $('#wall-opt').hidden = view !== 'frames';
  $('#chunks-opt').hidden = view !== 'result';
  $('#side-opt').hidden = view !== 'compare';
  $('#zoom-label').textContent = (autoView ? 'auto · ' : '') + fmtScale(viewScale);
  drawOverlay(cw, ch);
}

function drawOverlay(cw, ch) {
  const svg = $('#overlay');
  svg.setAttribute('width', cw);
  svg.setAttribute('height', ch);
  svg.setAttribute('viewBox', `0 0 ${(side ?? result).W} ${(side ?? result).H}`);
  const parts = [];
  const k = 1 / viewScale;
  const many = state.columns * state.rows > 1;
  if (showChunks && view === 'result') parts.push(chunkLines(k));
  if (view !== 'frames' && view !== 'compare' && many) {
    for (let c = 1; c < state.columns; c++) {
      parts.push(`<line class="grid-b" x1="${c * MAP}" y1="0" x2="${c * MAP}" y2="${result.H}"/><line class="grid-w" x1="${c * MAP}" y1="0" x2="${c * MAP}" y2="${result.H}"/>`);
    }
    for (let r = 1; r < state.rows; r++) {
      parts.push(`<line class="grid-b" x1="0" y1="${r * MAP}" x2="${result.W}" y2="${r * MAP}"/><line class="grid-w" x1="0" y1="${r * MAP}" x2="${result.W}" y2="${r * MAP}"/>`);
    }
    if (MAP / k >= 40) {
      let n = 1;
      for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.columns; c++, n++) {
          const w = String(n).length * 7 + 9;
          parts.push(`<g transform="translate(${c * MAP + 4 * k} ${r * MAP + 4 * k}) scale(${k})"><rect class="tag${n - 1 === shownTile ? ' on' : ''}" width="${w}" height="17" rx="5"/><text class="tag-text" x="${w / 2}" y="12.5">${n}</text></g>`);
        }
      }
    }
  }
  if (shownTile >= 0 && shownTile < state.columns * state.rows && view !== 'frames' && view !== 'compare') {
    const c = shownTile % state.columns, r = Math.floor(shownTile / state.columns), i = 3.5 * k;
    const rect = `x="${c * MAP + i}" y="${r * MAP + i}" width="${MAP - 2 * i}" height="${MAP - 2 * i}"`;
    parts.push(`<rect class="tile-on-b" ${rect}/><rect class="tile-on" ${rect}/>`);
  }
  if (side) {
    // vedle sebe: popisek v levém horním rohu každého obrázku
    const tag = (text, x, y) => {
      const w = text.length * 7 + 14;
      return `<g transform="translate(${x + 6 * k} ${y + 6 * k}) scale(${k})"><rect class="tag" width="${w}" height="19" rx="5"/><text class="tag-text" x="${w / 2}" y="13.5">${text}</text></g>`;
    };
    if (result.W * viewScale > 90) parts.push(tag('Předloha', 0, 0), tag('Mapa', side.ox, side.oy));
  } else if (view === 'compare') {
    const x = Math.round(split * result.W);
    parts.push(`<line class="split-b" x1="${x}" y1="0" x2="${x}" y2="${result.H}"/><line class="split-w" x1="${x}" y1="0" x2="${x}" y2="${result.H}"/>`);
    parts.push(`<g transform="translate(${x} ${result.H / 2}) scale(${k})"><circle class="split-knob" r="13"/><path class="split-arrows" d="M-4 -4.5-8.5 0-4 4.5M4 -4.5 8.5 0 4 4.5"/></g>`);
    const tag = (text, left) => {
      const w = text.length * 7 + 14;
      const tx = left ? 6 * k : result.W - (w + 6) * k;
      return `<g transform="translate(${tx} ${6 * k}) scale(${k})"><rect class="tag" width="${w}" height="19" rx="5"/><text class="tag-text" x="${w / 2}" y="13.5">${text}</text></g>`;
    };
    if (x * viewScale > 90) parts.push(tag('Předloha', true));
    if ((result.W - x) * viewScale > 70) parts.push(tag('Mapa', false));
  }
  parts.push('<g id="snap-guide" style="display:none"><line class="snap-b"/><line class="snap"/><line class="snap-b"/><line class="snap"/></g>');
  const box = selected >= 0 ? result.boxes[selected] : null;
  if (box && view !== 'frames' && view !== 'compare') {
    const p = 2 * k;
    parts.push(`<rect class="sel${selectedCut() ? ' cut' : ''}" x="${box.x0 - p}" y="${box.y0 - p}" width="${box.x1 - box.x0 + 2 * p}" height="${box.y1 - box.y0 + 2 * p}"/>`);
  }
  placeTextEdit(box && view !== 'frames' && view !== 'compare' && tool === 'move' && !drag ? box : null, cw / result.W, cw, ch);
  parts.push('<g id="line-preview" style="display:none"><line class="ruler-b"/><line class="ruler-w"/></g>');
  parts.push('<g id="mirror-guide" style="display:none"><line class="mirror-b"/><line class="mirror"/><line class="mirror-b"/><line class="mirror"/></g>');
  // nálepka pod myší nebo prstem (i převrácené kopie v zrcadle); obrázek se doplní až při ukázání
  parts.push(`<defs><g id="sticker-art" shape-rendering="crispEdges"></g></defs><g id="sticker-ghost" style="display:none">${'<use href="#sticker-art"/>'.repeat(4)}</g>`);
  parts.push('<g id="brush-twins" style="display:none"><rect class="brush twin"/><rect class="brush twin"/><rect class="brush twin"/></g>');
  parts.push('<rect id="brush" class="brush" x="0" y="0" width="1" height="1" style="display:none"/>');
  svg.innerHTML = parts.join('');
  drawSnap();
  updateBrush();
  updateGrid();
  updateMirror();
}

// ---------- chunky: mřížka 16 × 16 bloků přes náhled, čísla jako dílky v návodu na stavbu ----------
const CHUNKS_KEY = 'mapart-chunky';
let showChunks = false;
try { showChunks = localStorage.getItem(CHUNKS_KEY) === '1'; } catch { /* soukromé okno */ }
/** Čáry po 16 bodech (hranice map mají vlastní) a při přiblížení čísla dílků v levém dolním rohu. */
function chunkLines(k) {
  const { W, H } = result, cs = 16 / k; // chunk na obrazovce v bodech
  if (cs < 5) return ''; // moc husté, čáry by mapu jen zašedily
  let d = '';
  for (let x = 16; x < W; x += 16) if (x % MAP) d += `M${x} 0V${H}`;
  for (let y = 16; y < H; y += 16) if (y % MAP) d += `M0 ${y}H${W}`;
  let out = d ? `<path class="chunk-b" d="${d}"/><path class="chunk-w" d="${d}"/>` : '';
  if (cs >= 44) {
    const TX = W / 16;
    for (let tz = 0; tz < H / 16; tz++) {
      for (let tx = 0; tx < TX; tx++) {
        const n = String(tz * TX + tx + 1), w = n.length * 6 + 7;
        out += `<g transform="translate(${tx * 16 + 2 * k} ${(tz + 1) * 16 - 16 * k}) scale(${k})"><rect class="ctag" width="${w}" height="14" rx="4"/><text class="ctag-text" x="${w / 2}" y="10.5">${n}</text></g>`;
      }
    }
  }
  return out;
}
function setChunks(on) {
  showChunks = on;
  try { localStorage.setItem(CHUNKS_KEY, on ? '1' : '0'); } catch { /* jen teď */ }
  $('#show-chunks').checked = on;
  if (on && view !== 'result') setView('result');
  else layoutView();
}
$('#show-chunks').checked = showChunks;
$('#show-chunks').addEventListener('change', (e) => setChunks(e.target.checked));
$('#side-by-side').checked = sideBySide;
$('#side-by-side').addEventListener('change', (e) => {
  sideBySide = e.target.checked;
  try { localStorage.setItem('mapart:side', sideBySide ? '1' : '0'); } catch { /* bez úložiště jen do zavření */ }
  autoView = true; // jiný tvar náhledu: znovu přizpůsobit oknu
  drawView();
});

/** Tlačítko Zrcadlo a osa přes náhled, ať je vidět, podle čeho se kresba zrcadlí. */
function updateMirror() {
  const btn = $('#brush-mirror');
  btn.dataset.mirror = String(mirror);
  btn.setAttribute('aria-pressed', String(mirror > 0));
  $('#mirror-mode').textContent = mirror ? `: ${MIRROR_NAMES[mirror]}` : '';
  const g = document.getElementById('mirror-guide');
  if (!g || !result) return;
  const on = mirror > 0 && MIRROR_TOOLS.includes(tool) && view !== 'compare' && view !== 'original';
  g.style.display = on ? '' : 'none';
  if (!on) return;
  const [vb, vw, hb, hw] = g.children, W = result.W, H = result.H;
  for (const l of [vb, vw]) {
    l.style.display = mirror & 1 ? '' : 'none';
    for (const [a, v] of [['x1', W / 2], ['x2', W / 2], ['y1', 0], ['y2', H]]) l.setAttribute(a, v);
  }
  for (const l of [hb, hw]) {
    l.style.display = mirror & 2 ? '' : 'none';
    for (const [a, v] of [['x1', 0], ['x2', W], ['y1', H / 2], ['y2', H / 2]]) l.setAttribute(a, v);
  }
}

const MIRROR_TIPS = [
  'Zrcadlo vypnuté.',
  'Zrcadlo zleva doprava: co nakreslíš na jedné půlce, objeví se i na druhé. Dalším klepnutím přepneš na shora dolů.',
  'Zrcadlo shora dolů: co nakreslíš nahoře, objeví se i dole. Dalším klepnutím přepneš do čtyř.',
  'Zrcadlo do čtyř: kresba se objeví ve všech čtyřech čtvrtinách, jako vločka. Dalším klepnutím zrcadlo vypneš.',
];
function cycleMirror() {
  mirror = (mirror + 1) % 4;
  if (!MIRROR_TOOLS.includes(tool)) setTool(lastPaintTool); // osa a zrcadlení jsou jen u kreslení
  else updatePaintUi();
  toast(MIRROR_TIPS[mirror]);
}

/** Mřížka nad náhledem při kreslení: po bodech od zvětšení 6×, v režimu mřížky po políčkách štětce. */
function updateGrid() {
  const grid = $('#pixel-grid');
  const cell = (gridSnap && brush > 1 && BRUSH_TOOLS.includes(tool) ? brush : 1) * viewScale;
  const showGrid = Boolean(result) && tool !== 'move' && cell >= 6;
  grid.hidden = !showGrid;
  if (showGrid) grid.style.backgroundSize = `${cell}px ${cell}px`;
}

// Tlačítko Přepsat u vybraného nápisu: děti klepnou na nápis v náhledu a čekají, že ho přepíšou.
// Pole s textem je jinak až dole v části Nápisy. Tlačítko je pod nápisem (nebo nad ním, když dole
// není místo) a smí přesahovat do okraje kolem map, ne dál, ať náhled nezačne rolovat.
const textEdit = $('#text-edit');
function placeTextEdit(box, s, cw, ch) {
  textEdit.hidden = !box;
  if (!box) return;
  const bw = textEdit.offsetWidth, bh = textEdit.offsetHeight;
  const cx = Math.min(Math.max(((box.x0 + box.x1) / 2) * s, bw / 2 - 12), cw - bw / 2 + 12);
  let top = (box.y1 + 2) * s + 6;
  if (top + bh > ch + 12) top = (box.y0 - 2) * s - 6 - bh;
  if (top < -12) top = Math.min(ch + 12, box.y1 * s) - bh - 4; // velký nápis přes celou mapu: dovnitř dolů
  top = Math.min(Math.max(top, -12), ch + 12 - bh); // nápis vytažený mimo mapy: tlačítko zůstane u okraje
  textEdit.style.left = `${Math.round(cx)}px`;
  textEdit.style.top = `${Math.round(top)}px`;
}

/** Otevře pole s textem nápisu a označí text, ať se dá rovnou psát (na telefonu vyjede klávesnice). */
function editText(i) {
  const area = $(`.text-card[data-i="${i}"] textarea`);
  if (!area) return;
  if (selected !== i) select(i);
  $('#texts-section').open = true;
  area.focus({ preventScroll: true });
  area.setSelectionRange(0, area.value.length);
  area.closest('.text-card').scrollIntoView({ block: 'center', behavior: smooth() });
}
textEdit.addEventListener('click', () => { if (selected >= 0) editText(selected); });

function defaultInfo() {
  if (!result) return '';
  const n = state.columns * state.rows;
  const colors = result.counts.size;
  let text = `${n} ${plural(n, 'mapa', 'mapy', 'map')} · ${result.W} × ${result.H} bodů · ${colors} ${plural(colors, 'barva', 'barvy', 'barev')}`;
  if (paintCount) text += ` · ${fmtN(paintCount)} ${plural(paintCount, 'bod upravený', 'body upravené', 'bodů upravených')} ručně`;
  return text;
}

function updateInfo(text) {
  $('#info').textContent = text ?? defaultInfo();
}

function hoverInfo(e) {
  if (!result) return;
  const p = toPx(e);
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= result.W || y >= result.H) { updateInfo(); return; }
  const c = colorOfByte(result.bytes[y * result.W + x]);
  const n = Math.floor(y / MAP) * state.columns + Math.floor(x / MAP) + 1;
  const where = state.columns * state.rows > 1 ? `mapa ${n}, ` : '';
  const what = c ? `${c.name}, ${SHADE_NAMES[c.shade]} (blok ${blockOf(c.id)})` : 'průhledné';
  const chunk = showChunks && view === 'result' ? `, dílek ${Math.floor(y / 16) * (result.W / 16) + Math.floor(x / 16) + 1}` : '';
  updateInfo(`${where}bod ${x % MAP} × ${y % MAP}${chunk}: ${what}`);
}

// ---------- tažení, kolečko, šipky ----------
function toPx(e) {
  const r = viewCanvas.getBoundingClientRect();
  if (side) {
    // vedle sebe: bod předlohy i mapy patří ke stejnému bodu mapy
    const x = ((e.clientX - r.left) / r.width) * side.W, y = ((e.clientY - r.top) / r.height) * side.H;
    return x >= side.ox && y >= side.oy ? { x: x - side.ox, y: y - side.oy } : { x, y };
  }
  return { x: ((e.clientX - r.left) / r.width) * result.W, y: ((e.clientY - r.top) / r.height) * result.H };
}

function hitText(p) {
  const tol = 6 / viewScale;
  for (let i = result.boxes.length - 1; i >= 0; i--) {
    const b = result.boxes[i];
    if (b && p.x >= b.x0 - tol && p.x <= b.x1 + tol && p.y >= b.y0 - tol && p.y <= b.y1 + tol) return i;
  }
  return -1;
}

function zoomAround(p, factor) {
  const W = result.W, H = result.H;
  const z = Math.min(20, Math.max(0.05, state.zoom * factor));
  const f = z / state.zoom;
  const cx = W / 2 + state.offsetX * W, cy = H / 2 + state.offsetY * H;
  state.zoom = z;
  state.offsetX = (p.x + (cx - p.x) * f - W / 2) / W;
  state.offsetY = (p.y + (cy - p.y) * f - H / 2) / H;
  syncZoomControl();
  requestRender();
  changed();
}

const pointers = new Map();
let drag = null;
let pinch = null;
let stroke = null;   // tah tužkou nebo gumou
let shape = null;    // tažený tvar: čára, obdélník nebo kruh
let pan = null;      // posun pohledu (mezerník nebo prostřední tlačítko)
let spaceHeld = false;
let hoverPx = null;
let wheelAcc = 0;
let shiftDown = false;

const PAINT_TOOLS = ['pencil', 'eraser', 'fill', 'picker', ...SHAPE_TOOLS, 'sticker'];

function pixelAt(e) {
  const p = toPx(e);
  return { x: Math.floor(p.x), y: Math.floor(p.y) };
}

const inside = (q) => q.x >= 0 && q.y >= 0 && q.x < result.W && q.y < result.H;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const paintValue = () => (tool === 'eraser' ? 0 : paintColor < 0 ? 1 : paintColor);

/** Levý horní roh štětce: se středem v bodě, v mřížce celé políčko, ve kterém bod leží. */
function brushCorner(x, y, size) {
  if (gridSnap && size > 1) return { x: Math.floor(x / size) * size, y: Math.floor(y / size) * size };
  const o = Math.floor((size - 1) / 2);
  return { x: x - o, y: y - o };
}

/** Čtvercový štětec; se zapnutým zrcadlem i jeho souměrné kopie. */
function stamp(x, y, value) {
  const c = brushCorner(x, y, brush);
  for (const m of mirrored(c.x, c.y, brush)) paintSquare(m.x, m.y, brush, value);
}

/** Čtverec v bodech (levý horní roh, strana; u obdélníku i výška) a jeho obrazy v zrcadle podle středu obrázku. */
function mirrored(x, y, size, h = size) {
  const out = [{ x, y }];
  const mx = result.W - x - size, my = result.H - y - h;
  if (mirror & 1) out.push({ x: mx, y, fx: true });
  if (mirror & 2) out.push({ x, y: my, fy: true });
  if (mirror === 3) out.push({ x: mx, y: my, fx: true, fy: true });
  return out; // fx, fy: kopie je převrácená zleva doprava, shora dolů (pro nálepky)
}

function paintSquare(cx, cy, size, value, h = size) {
  const xs = Math.max(0, cx), ys = Math.max(0, cy);
  const y1 = Math.min(result.H, cy + h), x1 = Math.min(result.W, cx + size);
  if (x1 > xs) for (let yy = ys; yy < y1; yy++) paintLayer.fill(value, yy * LAYER + xs, yy * LAYER + x1);
  if (x1 > xs && y1 > ys) {
    if (!dirty) dirty = { x0: xs, y0: ys, x1, y1 };
    else {
      dirty.x0 = Math.min(dirty.x0, xs); dirty.y0 = Math.min(dirty.y0, ys);
      dirty.x1 = Math.max(dirty.x1, x1); dirty.y1 = Math.max(dirty.y1, y1);
    }
  }
}

// Během tahu se překreslí jen body, kterých se tah dotkl. Celý obraz (počty a seznam barev,
// informace pod náhledem) se přepočítá až po puštění, jinak by kreslení u velkých obrázků drhlo.
function requestStrokeDraw() {
  if (strokeQueued) return;
  strokeQueued = true;
  requestAnimationFrame(() => { strokeQueued = false; drawStroke(); });
}

function drawStroke() {
  if (!dirty || !result || !base || base.W !== result.W) return;
  const { x0, y0, x1, y1 } = dirty;
  dirty = null;
  const { W, H, bytes, rgba } = result;
  const u32 = new Uint32Array(rgba.buffer, rgba.byteOffset, W * H);
  const mm = modeMap(), sm = setMap(state);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const v = paintAt(planes.visible, y * LAYER + x);
      const i = y * W + x;
      let b = v ? (v === 1 ? 0 : mm[v]) : base.bytes[i];
      if (sm) b = sm[b];
      bytes[i] = b;
      u32[i] = RGBA32[b];
    }
  }
  if (highlight >= 0 || (view !== 'result' && view !== 'frames')) { drawView(); return; }
  if (view === 'result' || invisibleFrames) {
    vctx.putImageData(new ImageData(rgba, W, H), 0, 0, x0, y0, x1 - x0, y1 - y0);
    queuePeek();
    return;
  }
  // na zdi: průhledné body ukážou pozadí rámečku
  const w = x1 - x0, h = y1 - y0;
  const part = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) part.set(rgba.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + x1) * 4), y * w * 4);
  for (let y = 0; y < h; y++) {
    const row = (((y0 + y) % MAP) >> 3) * 16;
    for (let x = 0; x < w; x++) {
      const j = (y * w + x) * 4;
      if (part[j + 3]) continue;
      const t = (row + (((x0 + x) % MAP) >> 3)) * 3;
      part[j] = FRAME_TEX[t]; part[j + 1] = FRAME_TEX[t + 1]; part[j + 2] = FRAME_TEX[t + 2]; part[j + 3] = 255;
    }
  }
  vctx.putImageData(new ImageData(part, w, h), x0, y0);
  queuePeek();
}

/** Přebarví souvislou plochu stejné barvy. Vrací počet bodů. */
function floodFill(x, y, value) {
  const { W, bytes } = result;
  const want = value === 1 ? 0 : value === 0 ? -1 : modeMap()[value];
  if (bytes[y * W + x] === want) return 0;
  const idx = region(bytes, W, result.H, x, y);
  for (const i of idx) {
    const px = i % W;
    paintLayer[((i - px) / W) * LAYER + px] = value;
  }
  return idx.length;
}

function finishPaint() {
  currentLayer().runs = encodeLayer(paintLayer).runs;
  syncLayers();
  requestRender();
  changed();
  commit(); // každý tah, tvar, výplň i nálepka je vlastní krok Zpět, i když přijdou rychle po sobě
  updatePaintUi();
}

function endStroke() {
  if (!stroke) return;
  lineFrom = stroke.last;
  stroke = null;
  finishPaint();
}

// Tvar se při tažení kreslí rovnou do vrstvy, ať je vidět přesně, jak dopadne. Před další podobou
// se vrátí, co bylo pod tou předchozí (vrstva uložená ve chvíli, kdy tažení začalo).
function drawShape(to, square) {
  const pending = dirty;
  if (shape.box) restoreBox(shape.box);
  dirty = null;
  shape.to = to;
  shape.square = square;
  const info = plotShape(shape);
  const drawn = dirty;
  dirty = unionBox(unionBox(pending, shape.box), drawn);
  shape.box = drawn;
  requestStrokeDraw();
  updateInfo(info);
}

function restoreBox(b) {
  for (let y = b.y0; y < b.y1; y++) {
    const i = y * LAYER;
    paintLayer.set(shape.saved.subarray(i + b.x0, i + b.x1), i + b.x0);
  }
}

const unionBox = (a, b) => (!a ? b : !b ? a
  : { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });

/** Nakreslí tvar štětcem (se zrcadlem i jeho kopie) a vrátí popisek s rozměry pro řádek pod náhledem. */
function plotShape(s) {
  // v mřížce se tvar počítá po políčkách, ať jsou čáry a kruhy čisté jako pixel art
  const cell = gridSnap && brush > 1 ? brush : 1;
  const a = { x: Math.floor(s.from.x / cell), y: Math.floor(s.from.y / cell) };
  let b = { x: Math.floor(s.to.x / cell), y: Math.floor(s.to.y / cell) };
  if (s.square) b = constrain(s.kind, a, b);
  const put = (x, y) => stamp(x * cell, y * cell, s.value);
  if (s.kind === 'line') line(a, b, put);
  else if (s.kind === 'rect') rectOutline(a, b, put);
  else ellipse(a, b, put);
  if (s.filled && s.kind !== 'line') fillShape(s.kind, a, b, cell, s.value);
  const w = Math.abs(b.x - a.x) + 1, h = Math.abs(b.y - a.y) + 1;
  if (s.kind === 'line') {
    const n = Math.max(w, h);
    return `Čára: ${n} ${cell > 1 ? plural(n, 'políčko', 'políčka', 'políček') : plural(n, 'bod', 'body', 'bodů')}`;
  }
  return `${(s.filled ? FILLED_NAMES : SHAPE_NAMES)[s.kind]}: ${w} × ${h} ${cell > 1 ? 'políček' : 'bodů'}`;
}

/** Vnitřek plného obdélníku nebo kruhu po řádcích (v mřížce po políčkách), i s obrazy v zrcadle. Obrys kreslí štětec. */
function fillShape(kind, a, b, cell, value) {
  const spans = new Map(); // řádek → [nejlevější, nejpravější] bod obrysu
  const add = (x, y) => {
    const s = spans.get(y);
    if (!s) spans.set(y, [x, x]);
    else { if (x < s[0]) s[0] = x; if (x > s[1]) s[1] = x; }
  };
  if (kind === 'rect') rectOutline(a, b, add);
  else ellipse(a, b, add);
  for (const [y, [x0, x1]] of spans) {
    const w = (x1 - x0 + 1) * cell;
    for (const m of mirrored(x0 * cell, y * cell, w, cell)) paintSquare(m.x, m.y, w, value, cell);
  }
}

/** Obdélník a kruh: plné, nebo jen obrys. Přepíná druhé klepnutí na nástroj (nebo jeho klávesa znovu). */
function toggleFilled() {
  shapeFilled = !shapeFilled;
  saveBrush();
  updatePaintUi();
  const again = `${TOUCH ? 'Klepni' : 'Klikni'} na ${SHAPE_NAMES[tool]} znovu`;
  toast(shapeFilled
    ? `Plné tvary: obdélník a kruh se rovnou vybarví. ${again} a kreslí se zase jen obrys.`
    : `Tvary jen obrysem. ${again} a budou zase plné.`);
}

function shapeTool(t) {
  if (tool === t && FILLED_NAMES[t]) toggleFilled();
  else setTool(t);
}

function endShape() {
  if (!shape) return;
  lineFrom = shape.to;
  shape = null;
  finishPaint();
}

/** Zruší rozdělaný tvar (Esc, druhý prst): vrstva se vrátí, jak byla před tažením. */
function cancelShape() {
  if (!shape) return;
  if (shape.box) {
    restoreBox(shape.box);
    dirty = unionBox(dirty, shape.box);
    requestStrokeDraw();
  }
  paintCount = shape.count;
  shape = null;
  updateInfo();
}

function pickFrom(q) {
  const b = result.bytes[q.y * result.W + q.x];
  setPaintColor(b >= 4 ? b : -1);
  setTool(lastPaintTool);
  const c = colorOfByte(b);
  updateInfo(`Barva tužky: ${c ? `${c.name}, ${SHADE_NAMES[c.shade]}` : 'průhledná'}`);
}

// ---------- nálepky ----------
let placing = false; // nálepka držená myší nebo prstem: dopadne tam, kde se pustí

const stickerSide = () => STICKER_SIZE * stickerScale;
/** Levý horní roh nálepky se středem v bodě. */
function stickerCorner(q) {
  const half = Math.floor(stickerSide() / 2);
  return { x: q.x - half, y: q.y - half };
}

/** Otiskne nálepku do vrstvy kreslení; se zrcadlem i souměrné kopie, převrácené jako v zrcadle. */
function placeSticker(q) {
  const s = stickerScale, c = stickerCorner(q), N = STICKER_SIZE;
  for (const m of mirrored(c.x, c.y, stickerSide())) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const b = sticker.px[y * N + x];
        if (b) paintSquare(m.x + (m.fx ? N - 1 - x : x) * s, m.y + (m.fy ? N - 1 - y : y) * s, s, b);
      }
    }
  }
  paintCount = Math.max(paintCount, 1);
  finishPaint();
}

/** Nálepka jako SVG pro náhled pod myší: jedna cesta na barvu, bod 1 × 1, barvy zvolené palety. */
const stickerArts = new Map();
function stickerArt() {
  const key = `${sticker.id}/${state.mode}`;
  if (!stickerArts.has(key)) {
    const mm = modeMap(), paths = new Map();
    sticker.px.forEach((b, i) => {
      if (b) paths.set(mm[b], `${paths.get(mm[b]) ?? ''}M${i % STICKER_SIZE} ${Math.floor(i / STICKER_SIZE)}h1v1h-1z`);
    });
    stickerArts.set(key, [...paths].map(([c, d]) => `<path fill="${rgbCss(c)}" d="${d}"/>`).join(''));
  }
  return { key, art: stickerArts.get(key) };
}

/** Obrázek nálepky jako plátno 16 × 16 (pro výběr a tlačítko), v barvách zvolené palety. */
function stickerCanvas(s) {
  const c = document.createElement('canvas');
  c.width = c.height = STICKER_SIZE;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(STICKER_SIZE, STICKER_SIZE);
  const u32 = new Uint32Array(img.data.buffer);
  const mm = modeMap();
  s.px.forEach((b, i) => { if (b) u32[i] = RGBA32[mm[b]]; });
  ctx.putImageData(img, 0, 0);
  return c;
}
const stickerUrls = new Map();
function stickerUrl() {
  const key = `${sticker.id}/${state.mode}`;
  if (!stickerUrls.has(key)) stickerUrls.set(key, stickerCanvas(sticker).toDataURL());
  return stickerUrls.get(key);
}

let stickerTip = false;
function stickerHint() {
  if (stickerTip) return;
  stickerTip = true; // poprvé napoví, jak se nálepka dává
  toast(TOUCH
    ? 'Nálepka: klepni do mapy a je tam. Když prst před puštěním posuneš, nálepka jde s ním. Jinou vybereš tlačítkem Nálepka, velikost tlačítky − a +.'
    : 'Nálepka: klikni do mapy a je tam, se stisknutým tlačítkem ji ještě posuneš. Jinou vybereš tlačítkem Nálepka (klávesa N), velikost tlačítky − a + (klávesy [ a ]).');
}

/** Nová nálepka; ta dosavadní jde do rychlých nálepek, ať se k ní jde jedním klepnutím vrátit. */
function setSticker(s) {
  if (s !== sticker) recentStickers = [...new Set([s.id, sticker.id, ...recentStickers])].slice(0, QUICK_N + 1);
  sticker = s;
  stickerChosen = true;
  saveSticker();
}

/** Rychlé nálepky: naposledy použité (bez té zvolené), doplněné dalšími od začátku nabídky. */
function quickStickers() {
  const out = [];
  for (const id of [...recentStickers, ...STICKERS.map((k) => k.id)]) {
    const s = STICKERS.find((k) => k.id === id);
    if (!s || s === sticker || out.includes(s)) continue;
    out.push(s);
    if (out.length === QUICK_N) break;
  }
  return out;
}

/** Nástroj Nálepka: poprvé a po dalším klepnutí na už zvolený nástroj se otevře výběr obrázku. */
function stickerTool() {
  const choose = tool === 'sticker' || !stickerChosen;
  setTool('sticker');
  if (choose) chooseSticker();
  else stickerHint();
}

/** Výběr nálepky v okně s barvami: obrázky v mřížce, klepnutím se vybere a okno zavře. */
function chooseSticker() {
  const dlg = $('#picker');
  const grid = $('#picker-grid');
  const hover = $('#picker-hover');
  $('#picker-title').textContent = 'Vyber nálepku';
  grid.classList.add('stickers');
  grid.replaceChildren(...STICKERS.map((s) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = s === sticker ? 'sticker on' : 'sticker';
    b.setAttribute('aria-label', s.name);
    b.append(stickerCanvas(s));
    const show = () => { hover.textContent = s.name; };
    b.addEventListener('pointerenter', show);
    b.addEventListener('focus', show);
    b.addEventListener('click', () => {
      dlg.close();
      setSticker(s);
      if (tool !== 'sticker') setTool('sticker');
      else updatePaintUi();
      updateInfo(`Nálepka ${s.name}: ${stickerSide()} × ${stickerSide()} bodů`);
      stickerHint();
    });
    return b;
  }));
  dlg.addEventListener('close', () => grid.classList.remove('stickers'), { once: true });
  hover.textContent = ' ';
  dlg.showModal();
  (grid.querySelector('.on') ?? grid.firstElementChild)?.focus();
}

/** Velikost štětce, u nálepky její zvětšení (tlačítka − a +, klávesy [ a ]). */
function stepSize(d) {
  if (tool === 'sticker') {
    stickerScale = Math.min(16, Math.max(1, stickerScale + d));
    saveSticker();
    updatePaintUi();
    updateInfo(`Nálepka ${sticker.name}: ${stickerSide()} × ${stickerSide()} bodů`);
    return;
  }
  brush = Math.min(16, Math.max(1, brush + d));
  saveBrush();
  updatePaintUi();
}

viewCanvas.addEventListener('pointerdown', (e) => {
  if (!result || e.button > 1) return;
  viewCanvas.focus({ preventScroll: true });
  try { viewCanvas.setPointerCapture(e.pointerId); } catch { /* ukazatel už není aktivní */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (e.button === 1 || spaceHeld) {
    e.preventDefault();
    pan = { sx: e.clientX, sy: e.clientY, left: wrap.scrollLeft, top: wrap.scrollTop };
    viewCanvas.classList.add('dragging');
    return;
  }
  if (finding) {
    // barva se vezme až po puštění (klik), ať dva prsty nebo posunutí nic nevyberou
    e.preventDefault();
    findTap = pointers.size === 1 ? { x: e.clientX, y: e.clientY } : null;
    return;
  }
  if (side) {
    // vedle sebe: tažením se posouvá přiblížený pohled, obrázek ani nápisy se tu nehýbou
    pan = { sx: e.clientX, sy: e.clientY, left: wrap.scrollLeft, top: wrap.scrollTop };
    viewCanvas.classList.add('dragging');
    return;
  }
  if (view === 'compare') {
    drag = { kind: 'split' };
    moveSplit(e);
    return;
  }
  if (PAINT_TOOLS.includes(tool)) {
    if (pointers.size > 1) { cancelShape(); endStroke(); placing = false; updateBrush(); return; } // druhý prst: rozdělaný tvar i nálepku zahodit
    const q = pixelAt(e);
    if (!inside(q)) return;
    if (tool === 'picker') { pickFrom(q); return; }
    if (currentLayer().hidden) {
      const i = state.activeLayer;
      toast('Vybraná vrstva je skrytá.', { action: { label: 'Zobrazit', run: () => {
        if (state.layers[i]?.hidden) editLayers(() => { state.layers[i].hidden = false; });
      } } });
      return;
    }
    if (tool === 'sticker') {
      placing = true;
      hoverPx = q;
      updateBrush();
      return;
    }
    if (tool === 'fill') {
      let n = 0;
      for (const m of mirrored(q.x, q.y, 1)) n += floodFill(m.x, m.y, paintValue());
      if (n) { paintCount = Math.max(paintCount, 1); finishPaint(); }
      return;
    }
    if (SHAPE_TOOLS.includes(tool)) {
      shape = { kind: tool, from: q, to: q, value: paintValue(), saved: paintLayer.slice(), box: null, count: paintCount, square: e.shiftKey, filled: shapeFilled };
      paintCount = Math.max(paintCount, 1);
      drawShape(q, e.shiftKey);
      updateBrush();
      return;
    }
    stroke = { last: q, value: paintValue() };
    paintCount = Math.max(paintCount, 1);
    if (e.shiftKey && lineFrom) line(lineFrom, q, (x, y) => stamp(x, y, stroke.value)); // rovná čára od posledního bodu
    else stamp(q.x, q.y, stroke.value);
    updateBrush();
    requestStrokeDraw();
    return;
  }
  if (pointers.size === 2 && source) {
    drag = null;
    const [a, b] = [...pointers.values()];
    pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 } };
    return;
  }
  if (pointers.size > 1) return;
  const p = toPx(e);
  const hit = hitText(p);
  if (hit >= 0) {
    select(hit);
    const t = state.texts[hit];
    drag = { kind: 'text', i: hit, sx: e.clientX, sy: e.clientY, x: t.x, y: t.y };
  } else {
    if (selected >= 0) select(-1);
    if (source) drag = { kind: 'image', sx: e.clientX, sy: e.clientY, x: state.offsetX, y: state.offsetY };
  }
  if (drag) viewCanvas.classList.add('dragging');
});

viewCanvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pan) {
    wrap.scrollLeft = pan.left - (e.clientX - pan.sx);
    wrap.scrollTop = pan.top - (e.clientY - pan.sy);
    return;
  }
  if (shape) {
    const p = pixelAt(e);
    const q = { x: Math.min(result.W - 1, Math.max(0, p.x)), y: Math.min(result.H - 1, Math.max(0, p.y)) };
    if (q.x !== shape.to.x || q.y !== shape.to.y || e.shiftKey !== shape.square) drawShape(q, e.shiftKey);
    hoverPx = q;
    updateBrush();
    return;
  }
  if (placing) {
    // mimo obrázek nálepka zmizí: puštěním tam se nic nestane
    const q = pixelAt(e);
    hoverPx = inside(q) ? q : null;
    updateBrush();
    return;
  }
  if (stroke) {
    const q = pixelAt(e);
    line(stroke.last, q, (x, y) => stamp(x, y, stroke.value));
    stroke.last = q;
    hoverPx = q;
    updateBrush();
    requestStrokeDraw();
    return;
  }
  if (pinch && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const mid = { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 };
    state.offsetX += (mid.clientX - pinch.mid.clientX) / viewScale / result.W;
    state.offsetY += (mid.clientY - pinch.mid.clientY) / viewScale / result.H;
    if (pinch.dist > 0 && dist > 0) zoomAround(toPx(mid), dist / pinch.dist);
    pinch = { dist, mid };
    return;
  }
  if (drag?.kind === 'split') { moveSplit(e); return; }
  if (!drag) {
    hoverInfo(e);
    const q = result ? pixelAt(e) : null;
    hoverPx = q && inside(q) ? q : null;
    shiftDown = e.shiftKey;
    updateBrush();
    if (finding && e.pointerType === 'mouse') {
      const b = hoverPx ? result.bytes[hoverPx.y * result.W + hoverPx.x] : -1;
      setHighlight(b >= 4 ? b : listOpen);
    }
    return;
  }
  const dx = (e.clientX - drag.sx) / viewScale, dy = (e.clientY - drag.sy) / viewScale;
  if (drag.kind === 'text') {
    const t = state.texts[drag.i];
    // střed nápisu zůstane na mapě: celý odtažený nápis by nebyl vidět ani by na něj nešlo klepnout
    t.x = clamp01(drag.x + dx / result.W);
    t.y = clamp01(drag.y + dy / result.H);
    // přichytit na střed (celého obrázku nebo jedné mapy), s Altem ne; prst je méně přesný než myš
    const tol = e.pointerType === 'mouse' ? 6 : 10;
    const sx = e.altKey ? null : snapTo(t.x, state.columns, result.W, tol);
    const sy = e.altKey ? null : snapTo(t.y, state.rows, result.H, tol);
    if (sx !== null) t.x = sx;
    if (sy !== null) t.y = sy;
    snapGuide = sx !== null || sy !== null ? { x: sx, y: sy } : null;
    drawSnap();
  } else {
    state.offsetX = drag.x + dx / result.W;
    state.offsetY = drag.y + dy / result.H;
  }
  requestRender();
});

// Přichytávání nápisu: na střed obrázku a u víc map i na střed každé mapy. Vodicí čára ukáže, kam.
let snapGuide = null; // { x, y }: přichycená poloha (0–1) nebo null
function snapTo(v, n, size, tol) {
  let best = null, dist = Infinity;
  for (let i = -1; i < n; i++) {
    const at = i < 0 ? 0.5 : (i + 0.5) / n;
    const d = Math.abs(v - at) * size * viewScale;
    if (d < tol && d < dist) { dist = d; best = at; }
  }
  return best;
}

/** Vodicí čáry přichyceného nápisu; při tažení se mění hned, bez překreslení celé vrstvy nad náhledem. */
function drawSnap() {
  const g = document.getElementById('snap-guide');
  if (!g) return;
  const on = snapGuide && drag?.kind === 'text' && view !== 'frames' && view !== 'compare';
  g.style.display = on ? '' : 'none';
  if (!on) return;
  const { x, y } = snapGuide, [xb, xw, yb, yw] = g.children;
  for (const l of [xb, xw]) {
    l.style.display = x === null ? 'none' : '';
    if (x !== null) for (const [a, v] of [['x1', x * result.W], ['x2', x * result.W], ['y1', 0], ['y2', result.H]]) l.setAttribute(a, v);
  }
  for (const l of [yb, yw]) {
    l.style.display = y === null ? 'none' : '';
    if (y !== null) for (const [a, v] of [['x1', 0], ['x2', result.W], ['y1', y * result.H], ['y2', y * result.H]]) l.setAttribute(a, v);
  }
}

function endPointer(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size) return;
  if (pan) {
    pan = null;
    viewCanvas.classList.remove('dragging');
  }
  endStroke();
  endShape();
  if (placing) {
    placing = false;
    const q = e.type === 'pointerup' ? pixelAt(e) : null;
    if (q && inside(q)) placeSticker(q);
  }
  if (drag) {
    const moved = drag.kind !== 'split';
    drag = null;
    snapGuide = null;
    viewCanvas.classList.remove('dragging');
    if (moved) changed();
    if (result) layoutView(); // tlačítko Přepsat se při tažení schová
  }
}

function moveSplit(e) {
  const r = viewCanvas.getBoundingClientRect();
  split = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  drawView();
}
viewCanvas.addEventListener('pointerup', endPointer);
viewCanvas.addEventListener('pointercancel', endPointer);
viewCanvas.addEventListener('pointerleave', () => {
  hoverPx = null;
  updateBrush();
  if (finding) { setHighlight(listOpen); updateInfo(findHint()); return; }
  if (!drag) updateInfo();
});
viewCanvas.addEventListener('click', (e) => {
  if (!finding || !findTap || !result) return;
  const far = Math.hypot(e.clientX - findTap.x, e.clientY - findTap.y) > 10;
  findTap = null;
  if (far) return;
  const q = pixelAt(e);
  if (inside(q)) findColorAt(q);
});

viewCanvas.addEventListener('wheel', (e) => {
  if (!result || !(e.ctrlKey || e.metaKey)) return;
  e.preventDefault();
  if (tool !== 'move' || !source) {
    // při kreslení kolečko přibližuje pohled, obrázek zůstane na místě
    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) < 40) return;
    setViewZoom(wheelAcc < 0 ? 1 : -1);
    wheelAcc = 0;
    return;
  }
  zoomAround(toPx(e), Math.exp(-e.deltaY * 0.01));
}, { passive: false });

viewCanvas.addEventListener('dblclick', (e) => {
  if (tool !== 'move' || !result || view === 'compare') return;
  const hit = hitText(toPx(e));
  if (hit >= 0) { editText(hit); return; } // dvojklik na nápis: přepsat
  if (!source) return;
  Object.assign(state, { zoom: 1, offsetX: 0, offsetY: 0 });
  syncZoomControl();
  requestRender();
  changed();
});

// ---------- nástroje kreslení ----------
let lastPaintTool = 'pencil';
const toolTips = new Set();

/** Poprvé napoví, jak nástroj funguje; bez popisků v liště (telefon) i u nástrojů, které jinak mají titulek. */
function toolTip(t) {
  const tap = TOUCH ? 'klepni' : 'klikni';
  if (SHAPE_TOOLS.includes(t)) {
    const how = TOUCH ? 'táhni prstem' : 'táhni myší';
    const fill = shapeFilled ? `Kreslí se plný, ${TOUCH ? 'klepnutím' : 'kliknutím'} na nástroj znovu jen obrys.` : `${TOUCH ? 'Klepni' : 'Klikni'} na nástroj znovu a bude rovnou plný.`;
    return {
      line: `Čára: ${how} od začátku ke konci${TOUCH ? '' : ', se Shiftem vodorovně, svisle nebo šikmo'}.`,
      rect: `Obdélník: ${how} od rohu k rohu${TOUCH ? '' : ', se Shiftem čtverec'}. ${fill}`,
      ellipse: `Kruh: ${how} od rohu k rohu${TOUCH ? '' : ', se Shiftem přesný kruh'}. ${fill}`,
    }[t];
  }
  if ($('.tool-seg button span').offsetWidth) return ''; // popisky jsou vidět
  return {
    pencil: `Tužka: ${TOUCH ? 'kresli prstem po bodech' : 'kresli po bodech, se Shiftem rovné čáry'}. Barvu a velikost štětce vybereš v liště u nástrojů.`,
    eraser: `Guma: přejeď ${TOUCH ? 'prstem ' : ''}přes nakreslené body a odkryješ, co bylo pod nimi.`,
    fill: `Výplň: ${tap} do plochy a celá souvislá plocha té barvy dostane barvu tužky.`,
    picker: `Kapátko: ${tap} na barvu v náhledu a tužka ji převezme.`,
  }[t] ?? '';
}

function setTool(t) {
  if (t !== 'move') setFinding(false);
  placing = false; // držená nálepka se po přepnutí nástroje nedá
  tool = t;
  if (COLOR_TOOLS.includes(t)) lastPaintTool = t;
  if (!toolTips.has(t)) {
    const tip = toolTip(t);
    if (tip) { toolTips.add(t); toast(tip); }
  }
  if (t !== 'move' && (view === 'original' || view === 'compare')) setView('result');
  if (t !== 'move' && selected >= 0) select(-1);
  updatePaintUi();
  if (result) layoutView();
}

function updatePaintUi() {
  $$('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
  for (const b of $$('[data-tool="rect"], [data-tool="ellipse"]')) {
    const t = b.dataset.tool;
    b.classList.toggle('filled', shapeFilled); // vybarvená ikona
    b.setAttribute('aria-label', shapeFilled ? FILLED_NAMES[t] : SHAPE_NAMES[t]);
    b.title = `${shapeFilled ? FILLED_NAMES[t] : SHAPE_NAMES[t]}: táhni od rohu k rohu, se Shiftem ${t === 'rect' ? 'čtverec' : 'přesný kruh'} (${t === 'rect' ? 'O' : 'K'}). Dalším kliknutím ${shapeFilled ? 'jen obrys' : 'plný'}.`;
  }
  const painting = tool !== 'move';
  $('#paint-opts').hidden = !painting;
  // všechny nástroje kreslení mají stejnou lištu, co se k nástroji nehodí, je jen vypnuté: kdyby se tlačítka
  // schovávala, na telefonu by se měnil počet řádků lišty a náhled by při přepnutí nástroje poskočil
  // u nálepky je na místě barvy obrázek nálepky a velikost štětce je její zvětšení
  const stick = tool === 'sticker';
  const brushy = BRUSH_TOOLS.includes(tool);
  const [less, more] = $$('#brush-stepper button');
  for (const b of [less, more]) b.disabled = !brushy && !stick;
  $('#brush-stepper').classList.toggle('off', !brushy && !stick);
  $('#brush-stepper').title = stick ? `Velikost nálepky: ${stickerScale}× je ${stickerSide()} × ${stickerSide()} bodů (klávesy [ a ])` : 'Velikost štětce v bodech (klávesy [ a ])';
  less.setAttribute('aria-label', stick ? 'Menší nálepka' : 'Menší štětec');
  more.setAttribute('aria-label', stick ? 'Větší nálepka' : 'Větší štětec');
  $('#brush-grid').disabled = !brushy;
  $('#brush-grid').setAttribute('aria-pressed', String(gridSnap));
  const sw = $('#paint-swatch');
  sw.style.background = stick ? `center / contain no-repeat url(${stickerUrl()})` : paintColor < 0 ? '' : rgbCss(inMode(paintColor));
  sw.classList.toggle('none', !stick && paintColor < 0);
  sw.classList.toggle('sticker', stick);
  $('#paint-color').classList.toggle('as-sticker', stick);
  $('#paint-color').title = stick ? `Nálepka ${sticker.name}: vybrat jinou (N)` : 'Barva tužky a výplně';
  renderQuickColors();
  $('#brush-out').textContent = stick ? `${stickerScale}×` : String(brush);
  $('#paint-clear').hidden = !currentLayer().runs.length || currentLayer().hidden;
  $('#paint-clear').textContent = state.layers.length === 1 ? 'Smazat kreslení' : 'Vyčistit vrstvu';
  viewCanvas.dataset.tool = tool;
  updateBrush();
  updateGrid();
  updateMirror();
}

/** Rámeček štětce pod myší. */
function updateBrush() {
  const r = $('#brush');
  if (!r) return;
  const show = Boolean(hoverPx) && tool !== 'move' && !pan && view !== 'compare';
  r.style.display = show ? '' : 'none';
  const ruler = $('#line-preview');
  const straight = show && shiftDown && !stroke && lineFrom && (tool === 'pencil' || tool === 'eraser');
  ruler.style.display = straight ? '' : 'none';
  if (straight) {
    for (const l of ruler.children) {
      l.setAttribute('x1', lineFrom.x + 0.5); l.setAttribute('y1', lineFrom.y + 0.5);
      l.setAttribute('x2', hoverPx.x + 0.5); l.setAttribute('y2', hoverPx.y + 0.5);
    }
  }
  const stick = tool === 'sticker';
  const size = stick ? stickerSide() : BRUSH_TOOLS.includes(tool) ? brush : 1;
  const c = !show ? null : stick ? stickerCorner(hoverPx) : brushCorner(hoverPx.x, hoverPx.y, size);
  const ghost = $('#sticker-ghost');
  if (ghost) {
    ghost.style.display = show && stick ? '' : 'none';
    if (show && stick) {
      const art = $('#sticker-art');
      const { key, art: svg } = stickerArt();
      if (art.dataset.key !== key) { art.innerHTML = svg; art.dataset.key = key; }
      const all = mirrored(c.x, c.y, size), s = stickerScale;
      [...ghost.children].forEach((u, i) => {
        const m = all[i];
        u.style.display = m ? '' : 'none';
        if (m) u.setAttribute('transform', `translate(${m.x + (m.fx ? size : 0)} ${m.y + (m.fy ? size : 0)}) scale(${m.fx ? -s : s} ${m.fy ? -s : s})`);
      });
    }
  }
  // se zrcadlem ukáže, kam dopadnou i kopie
  const twins = $('#brush-twins');
  const copies = show && mirror && MIRROR_TOOLS.includes(tool) ? mirrored(c.x, c.y, size).slice(1) : [];
  twins.style.display = copies.length ? '' : 'none';
  [...twins.children].forEach((t, i) => {
    const m = copies[i];
    t.style.display = m ? '' : 'none';
    if (m) for (const [a, v] of [['x', m.x], ['y', m.y], ['width', size], ['height', size]]) t.setAttribute(a, v);
  });
  if (!show) return;
  r.setAttribute('x', c.x);
  r.setAttribute('y', c.y);
  r.setAttribute('width', size);
  r.setAttribute('height', size);
}

$$('[data-tool]').forEach((b) => b.addEventListener('click', () => (b.dataset.tool === 'sticker' ? stickerTool() : shapeTool(b.dataset.tool))));
$$('[data-brush]').forEach((b) => b.addEventListener('click', () => stepSize(Number(b.dataset.brush))));
function toggleGrid() {
  gridSnap = !gridSnap;
  saveBrush();
  updatePaintUi();
  if (gridSnap && brush < 2) toast(`Mřížka kreslí velké body vedle sebe, štětec zvětši tlačítkem +${TOUCH ? '' : ' (nebo klávesou ])'}. Velikost 8 dá 16 × 16 políček na mapu, jako textura v Minecraftu.`);
}
$('#brush-grid').addEventListener('click', toggleGrid);
$('#brush-mirror').addEventListener('click', cycleMirror);
$('#paint-color').addEventListener('click', () => {
  if (tool === 'sticker') { chooseSticker(); return; } // u nálepky je místo barvy obrázek
  pickColor('Barva tužky a výplně', paintColor, (b) => {
    setPaintColor(b);
    if (!COLOR_TOOLS.includes(tool)) setTool(lastPaintTool);
    updatePaintUi();
  }, { transparent: true });
});

/** Nová barva tužky; ta dosavadní jde do rychlých barev, ať se k ní jde jedním klepnutím vrátit. */
function setPaintColor(b) {
  if (b === paintColor) return;
  recentColors = [...new Set([b, paintColor, ...recentColors])].slice(0, QUICK_N + 1);
  paintColor = b;
  try { localStorage.setItem(QUICK_KEY, JSON.stringify(recentColors)); } catch { /* jen se nezapamatuje */ }
}

/** Rychlé barvy bez té právě vybrané; barvy, které v paletě vyjdou stejně, jen jednou. */
function quickColors() {
  const key = (b) => (b < 0 ? -1 : inMode(b));
  const seen = new Set([key(paintColor)]);
  const out = [];
  for (const b of [...recentColors, ...QUICK_BASE]) {
    if (seen.has(key(b))) continue;
    seen.add(key(b));
    out.push(b);
    if (out.length === QUICK_N) break;
  }
  return out;
}

function colorLabel(b) {
  const c = b < 0 ? null : colorOfByte(inMode(b));
  return c ? `${c.name}, ${SHADE_NAMES[c.shade]}` : 'průhledná';
}

function renderQuickColors() {
  const row = $('#quick-colors');
  const had = row.contains(document.activeElement);
  if (tool === 'sticker') {
    // u nálepky jsou na místě rychlých barev rychlé nálepky (stejná místa, lišta neposkočí)
    row.setAttribute('aria-label', 'Rychlé nálepky: naposledy použité a další');
    row.replaceChildren(...quickStickers().map((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-color quick-sticker';
      btn.dataset.sticker = s.id;
      btn.title = `Nálepka ${s.name}`;
      btn.setAttribute('aria-label', btn.title);
      btn.append(stickerCanvas(s));
      return btn;
    }));
    if (had) row.firstElementChild?.focus();
    return;
  }
  row.setAttribute('aria-label', 'Rychlé barvy: naposledy použité a základní');
  row.replaceChildren(...quickColors().map((b) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = b < 0 ? 'quick-color none' : 'quick-color';
    if (b >= 0) btn.style.background = rgbCss(inMode(b));
    btn.dataset.color = String(b);
    btn.title = `Barva tužky: ${colorLabel(b)}`;
    btn.setAttribute('aria-label', btn.title);
    return btn;
  }));
  if (had) row.firstElementChild?.focus(); // klávesnicí: Enter znovu vrátí předchozí barvu
}

$('#quick-colors').addEventListener('click', (e) => {
  const st = e.target.closest('[data-sticker]');
  if (st) {
    setSticker(STICKERS.find((k) => k.id === st.dataset.sticker) ?? sticker);
    updatePaintUi();
    updateInfo(`Nálepka ${sticker.name}: ${stickerSide()} × ${stickerSide()} bodů`);
    return;
  }
  const btn = e.target.closest('[data-color]');
  if (!btn) return;
  setPaintColor(Number(btn.dataset.color));
  if (!COLOR_TOOLS.includes(tool)) setTool(lastPaintTool); // i od gumy: barva znamená kreslit
  updatePaintUi();
  updateInfo(`Barva tužky: ${colorLabel(paintColor)}`);
});
$('#paint-clear').addEventListener('click', () => {
  paintLayer.fill(0);
  lineFrom = null;
  finishPaint();
  toast('Vrstva je vyčištěná. Vrátíš ji tlačítkem Zpět.');
});

// ---------- vrstvy kresby ----------
const layerList = $('#layer-list');
const layerName = $('#layer-name');
const layerThumbs = new WeakMap();

function layerThumb(layer) {
  const w = state.columns * MAP, h = state.rows * MAP;
  const cached = layerThumbs.get(layer.runs);
  if (cached?.w === w && cached.h === h) return cached.canvas;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const bytes = new Uint8Array(w * h);
  const a = layer.runs;
  for (let k = 0; k < a.length; k += 4) {
    const y = a[k], x = a[k + 1];
    if (y < h && x < w) bytes.fill(a[k + 3], y * w + x, y * w + Math.min(w, x + a[k + 2]));
  }
  ctx.putImageData(new ImageData(bytesToRgba(bytes), w, h), 0, 0);
  layerThumbs.set(layer.runs, { canvas, w, h });
  return canvas;
}

function syncLayers() {
  const layers = state.layers, i = state.activeLayer, n = layers.length;
  const active = layers[i];
  const scroll = layerList.scrollTop;
  $('#layers-state').textContent = `${n} / ${MAX_LAYERS}`;
  $('#layer-up').disabled = i === n - 1;
  $('#layer-down').disabled = i === 0;
  $('#layer-copy').disabled = $('#layer-add').disabled = n === MAX_LAYERS;
  $('#layer-remove').disabled = n === 1;
  $('#plot-open').disabled = active.hidden;
  $('#layer-hint').textContent = active.hidden ? 'Vybraná vrstva je skrytá. Zobraz ji okem, ať do ní můžeš kreslit.'
    : n === 1 ? 'Zkus nakreslit pozadí a postavy zvlášť. Guma vždy odkryje vrstvu pod nimi.'
      : 'Kreslíš do zvýrazněné vrstvy. Okem ji můžeš skrýt i pro export map.';
  layerName.value = active.name;
  const rows = [];
  for (let j = n - 1; j >= 0; j--) {
    const l = layers[j];
    const row = document.createElement('div');
    row.className = 'layer-row' + (i === j ? ' active' : '') + (l.hidden ? ' off' : '');
    row.dataset.index = j;
    const select = document.createElement('button');
    select.type = 'button';
    select.dataset.layerAction = 'select';
    select.setAttribute('aria-pressed', String(i === j));
    const label = document.createElement('span');
    label.textContent = l.name;
    select.append(layerThumb(l), label);
    const eye = document.createElement('button');
    eye.type = 'button';
    eye.dataset.layerAction = 'visibility';
    eye.title = (l.hidden ? 'Zobrazit ' : 'Skrýt ') + l.name;
    eye.setAttribute('aria-label', eye.title);
    eye.innerHTML = `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>${l.hidden ? '<path d="M3 3l18 18"/>' : ''}</svg>`;
    row.append(select, eye);
    rows.push(row);
  }
  layerList.replaceChildren(...rows);
  layerList.scrollTop = scroll;
}

function editLayers(change) {
  endStroke();
  cancelShape();
  commit();
  change();
  decodePaint();
  syncLayers();
  updatePaintUi();
  requestRender();
  changed();
  commit();
}

layerList.addEventListener('click', (e) => {
  const b = e.target.closest('[data-layer-action]');
  if (!b) return;
  const i = Number(b.closest('.layer-row').dataset.index);
  if (b.dataset.layerAction === 'visibility') {
    editLayers(() => { state.layers[i].hidden = !state.layers[i].hidden; });
  } else if (i !== state.activeLayer) {
    // Samotný výběr se dá uložit bez záznamu v historii tahů.
    endStroke();
    cancelShape();
    commit();
    state.activeLayer = i;
    paintLayer = planes.buffers[i];
    lineFrom = null;
    snap = snapshot();
    scheduleSave();
    syncLayers();
    updatePaintUi();
  }
  $(`[data-index="${i}"] [data-layer-action="${b.dataset.layerAction}"]`, layerList)?.focus({ preventScroll: true });
});

layerName.addEventListener('change', () => {
  const name = layerName.value.trim() || currentLayer().name;
  layerName.value = name;
  if (name !== currentLayer().name) editLayers(() => { currentLayer().name = name; });
});
layerName.addEventListener('keydown', (e) => { if (e.key === 'Enter') layerName.blur(); });

function showActiveRow() {
  const row = $('.active', layerList);
  const dy = row.getBoundingClientRect().top - layerList.getBoundingClientRect().top;
  if (dy < 0) layerList.scrollTop += dy;
  else if (dy + row.offsetHeight > layerList.clientHeight) layerList.scrollTop += dy + row.offsetHeight - layerList.clientHeight;
}

function addLayer(copy) {
  if (state.layers.length >= MAX_LAYERS) return;
  editLayers(() => {
    const base = currentLayer(), layer = blankLayer(state.layers.length + 1);
    if (copy) {
      layer.name = base.name.slice(0, 32) + ' – kopie';
      layer.runs = base.runs.slice();
    }
    state.layers.push(layer);
    state.activeLayer = state.layers.length - 1;
  });
  showActiveRow();
  if (tool === 'move') setTool('pencil');
}
$('#layer-add').addEventListener('click', () => addLayer(false));
$('#layer-copy').addEventListener('click', () => addLayer(true));
$('#layer-remove').addEventListener('click', () => {
  if (state.layers.length < 2) return;
  editLayers(() => {
    state.layers.splice(state.activeLayer, 1);
    state.activeLayer = Math.min(state.activeLayer, state.layers.length - 1);
  });
  showActiveRow();
  toast('Vrstva smazána.', { action: { label: 'Zpět', run: undo } });
});
function shiftLayer(d) {
  const i = state.activeLayer;
  if (!state.layers[i + d]) return;
  editLayers(() => {
    const [l] = state.layers.splice(i, 1);
    state.layers.splice(i + d, 0, l);
    state.activeLayer += d;
  });
  showActiveRow();
}
$('#layer-up').addEventListener('click', () => shiftLayer(1));
$('#layer-down').addEventListener('click', () => shiftLayer(-1));

// ---------- přesné kreslení podle souřadnic ----------
const plotDialog = $('#plot-dialog');
const plotInput = $('#plot-input');
const plotFile = $('#plot-file');
const plotPreview = $('#plot-preview');
const plotApply = $('#plot-apply');
let plotPixels = null;

function plotError(message) {
  plotApply.disabled = true;
  plotPixels = null;
  plotPreview.getContext('2d').clearRect(0, 0, plotPreview.width, plotPreview.height);
  $('#plot-status').textContent = message;
  $('#plot-status').classList.add('error');
}

function previewPlot() {
  const { width: w, height: h } = plotPreview;
  try {
    plotPixels = plotDrawing(plotInput.value, w, h);
    const count = plotPixels.reduce((n, v) => n + (v ? 1 : 0), 0);
    const mm = modeMap(), sm = setMap(state);
    const preview = plotPixels.map((v) => sm ? sm[mm[v]] : mm[v]);
    plotPreview.getContext('2d').putImageData(new ImageData(bytesToRgba(preview), w, h), 0, 0);
    plotApply.disabled = !count;
    $('#plot-status').classList.remove('error');
    $('#plot-status').textContent = count ? `Nakreslíš ${fmtN(count)} ${plural(count, 'bod', 'body', 'bodů')}. Celý tah můžeš vrátit najednou.`
      : plotInput.value.trim() ? 'Na plátně není žádný nový bod.' : 'Zadej tahy nebo vyzkoušej příklad.';
  } catch (e) { plotError(e.message); }
}

$('#plot-open').addEventListener('click', () => {
  hideToast();
  plotPreview.width = state.columns * MAP;
  plotPreview.height = state.rows * MAP;
  $('#plot-target').textContent = `${currentLayer().name} · ${plotPreview.width} × ${plotPreview.height} bodů`;
  plotInput.value = '';
  previewPlot();
  plotDialog.showModal();
});
$$('#plot-dialog [data-close]').forEach((b) => b.addEventListener('click', () => plotDialog.close()));
$('#plot-example').addEventListener('click', () => {
  plotInput.value = 'obdélník 62 35 50 58 45\nplocha 18 27 50 64 18 101 50\nobdélník 54 46 64 16 31\nobdélník 122 70 62 15 15\nčára 34 27 49 64 17 101 49';
  previewPlot();
});
plotInput.addEventListener('input', previewPlot);
$('#plot-load').addEventListener('click', () => { plotFile.value = ''; plotFile.click(); });
plotFile.addEventListener('change', async () => {
  const file = plotFile.files[0];
  if (!file) return;
  plotApply.disabled = true;
  try {
    if (file.size > 4 * PLOT_LIMIT) throw new Error();
    const text = await file.text();
    if (text.length > PLOT_LIMIT) throw new Error();
    plotInput.value = text;
    previewPlot();
  } catch { plotError(`Vyber textový soubor do ${fmtN(PLOT_LIMIT)} znaků.`); }
});
plotApply.addEventListener('click', () => {
  if (!plotPixels || currentLayer().hidden) return;
  const { width: w, height: h } = plotPreview;
  if (w !== state.columns * MAP || h !== state.rows * MAP) return;
  commit();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = plotPixels[y * w + x];
    if (v) paintLayer[y * LAYER + x] = v;
  }
  lineFrom = null;
  plotDialog.close();
  finishPaint();
  if (tool === 'move') setTool('pencil');
});


viewCanvas.addEventListener('keydown', (e) => {
  // vybraný nápis: Delete ho smaže (hláška ho umí vrátit), Esc výběr zruší
  if (selected >= 0 && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'Delete' || e.key === 'Backspace' || e.key === 'Escape')) {
    e.preventDefault();
    const i = selected;
    select(-1);
    if (e.key === 'Escape') return;
    const [gone] = state.texts.splice(i, 1);
    renderTextCards();
    requestRender();
    changed();
    toast(`Nápis „${gone.text.split('\n')[0].slice(0, 24) || 'bez textu'}“ je smazaný.`, { action: { label: 'Vrátit', run: () => {
      if (!roomForText()) return;
      state.texts.splice(Math.min(i, state.texts.length), 0, gone);
      selected = Math.min(i, state.texts.length - 1);
      renderTextCards();
      requestRender();
      changed();
    } } });
    return;
  }
  if (selected >= 0 && e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    editText(selected);
    return;
  }
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d || !result || side) return; // vedle sebe se nic neposouvá, šipky rolují pohled
  e.preventDefault();
  if (view === 'compare') {
    split = Math.min(1, Math.max(0, split + d[0] * (e.shiftKey ? 0.1 : 0.02)));
    drawView();
    return;
  }
  const step = e.shiftKey ? 8 : 1;
  if (selected >= 0) {
    const t = state.texts[selected];
    t.x = clamp01(t.x + (d[0] * step) / result.W);
    t.y = clamp01(t.y + (d[1] * step) / result.H);
  } else if (source) {
    state.offsetX += (d[0] * step) / result.W;
    state.offsetY += (d[1] * step) / result.H;
  } else return;
  requestRender();
  changed();
});

// ---------- přepínání náhledu ----------
function setView(v) {
  if (v === 'original' || v === 'compare') setFinding(false);
  view = v;
  viewCanvas.dataset.view = v;
  if (v === 'compare' && tool !== 'move') setTool('move');
  $$('[data-view]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.view === v)));
  drawView();
}
$$('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

function setViewZoom(dir) {
  if (!result) return;
  const cur = viewScale;
  const next = dir > 0 ? ZOOM_STEPS.find((s) => s > cur + 1e-6) : [...ZOOM_STEPS].reverse().find((s) => s < cur - 1e-6);
  if (!next) return;
  autoView = false;
  viewScale = next;
  layoutView();
}
$('#zoom-in').addEventListener('click', () => setViewZoom(1));
$('#zoom-out').addEventListener('click', () => setViewZoom(-1));
$('#zoom-label').addEventListener('click', () => { autoView = true; layoutView(); });
new ResizeObserver(() => {
  // vedle sebe: na úzkém okně se obrázky dají pod sebe, na širokém vedle sebe
  if (side && sideLayout()?.ox !== side.ox) drawView();
  else if (autoView) layoutView();
  else if (view === 'frames' && result) alignWall();
}).observe(wrap);

// ---------- historie (zpět / znovu) ----------
// Krok historie je stav jako text a obrázek, který k němu patří: Zpět vrátí i vyměněný obrázek.
let past = [];   // { s, src }
let future = []; // { s, src }
let fromStart = ''; // mapa je čerstvě ze šablony ('template') nebo z ukázky ('sample'), viz untouchedStart
const SAMPLE_NAME = 'Ukázková krajina.jpg'; // jméno obrázku z ukázky (openSample)
let snap = null;
let snapSrc = null; // obrázek ke stavu snap
let commitTimer = 0;
let saveTimer = 0;

function snapshot() {
  return JSON.stringify(state);
}

function resetHistory() {
  fromStart = '';
  past = [];
  future = [];
  snap = snapshot();
  snapSrc = source;
  updateUndo();
}

function commit() {
  clearTimeout(commitTimer);
  const s = snapshot();
  if (s === snap && source === snapSrc) return;
  if (snap !== null) {
    past.push({ s: snap, src: snapSrc });
    if (past.length > 100) { past.shift(); fromStart = ''; }
    let size = 0;
    for (let i = past.length - 1; i >= 0; i--) {
      size += past[i].s.length;
      if (size > 24000000 && i < past.length - 1) { past.splice(0, i + 1); fromStart = ''; break; }
    }
  }
  future = [];
  snap = s;
  snapSrc = source;
  trimImages();
  updateUndo();
}

// Každý obrázek v historii zabírá paměť (zmenšená fotka i s náhledy klidně desítky MB): kromě
// současného stačí tři předchozí, ke starším už Zpět nedojde.
const KEEP_IMAGES = 3;
function trimImages() {
  const seen = new Set([source]);
  for (let i = past.length - 1; i >= 0; i--) {
    if (seen.has(past[i].src)) continue;
    if (seen.size > KEEP_IMAGES) { past = past.slice(i + 1); fromStart = ''; return; }
    seen.add(past[i].src);
  }
}

/** Po každé změně: za chvíli uložit do historie a do prohlížeče. */
function changed() {
  clearTimeout(commitTimer);
  commitTimer = setTimeout(commit, 350);
  scheduleSave();
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}

function saveNow() {
  archiveNow().catch(saveFailed);
}

// Na pozadí může prohlížeč časovače i vykreslování zastavit.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && saveTimer) saveNow();
  if (!document.hidden && $('#viewer').hidden) renderProjects();
});

// Když prohlížeč mapu uložit nedokáže, ať se to dítě dozví dřív, než o ni přijde (jednou za návštěvu).
let saveWarned = false;
function saveFailed() {
  if (saveWarned || $('#viewer').hidden) return;
  saveWarned = true;
  toast('Mapu se nepodařilo uložit v prohlížeči (je plné úložiště, nebo tohle okno nic neukládá). Stáhni si ji jako soubor, ať o ni nepřijdeš.', { error: true, action: { label: 'Stáhnout', run: exportFile } });
}

// Trvalé úložiště: prohlížeč pak rozdělané mapy nesmaže, když mu dochází místo.
// Chrome a Safari rozhodnou potichu, Firefox by se ptal oknem, tam se o něj neprosí.
let persistAsked = false;
function askPersist() {
  if (persistAsked) return;
  persistAsked = true;
  if (/firefox/i.test(navigator.userAgent) || !navigator.storage?.persist) return;
  navigator.storage.persisted().then((yes) => yes || navigator.storage.persist()).catch(() => {});
}

// ---------- rozdělané mapy ----------
let writing = Promise.resolve();
// Mapa ze šablony nebo ukázka, na kterou se ještě nesáhlo, se do Rozdělaných neukládá: stejná jde
// jedním klepnutím otevřít znovu a seznam by se plnil nezměněnými přáními, prázdnými kresbami „Bez názvu“
// a ukázkovými krajinami.
const untouchedStart = () => (fromStart === 'sample' ? source?.name === SAMPLE_NAME : fromStart === 'template')
  && !past.length && snapshot() === snap && source === snapSrc;

function projectData() {
  return { state: snapshot(), source: source ? { url: source.url, name: source.name } : null };
}

/** V jedné kartě dokončit zápisy popořadě. Mezi kartami verzi kontroluje přímo IndexedDB. */
async function archiveNow() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  if ($('#viewer').hidden) return;
  const target = project;
  const write = async () => {
    if (target !== project || $('#viewer').hidden) return;
    if (untouchedStart()) {
      // Nezměněná šablona patří pouze do této karty, ne mezi rozdělané mapy.
      rememberTab({ start: fromStart, data: projectData() });
      if (target.saved && await projects.remove(target.id, target.saved)) target.saved = target.clean = null;
      return;
    }
    const data = projectData();
    if (projects.sameVersion(data, target.clean)) return true;
    rememberTab({ id: target.id });
    // Při přepínání karet na rozpracovaný náhled nečekáme, prohlížeč může vykreslování zastavit.
    const meta = {
      id: target.id, title: projectTitle(), updated: Date.now(), columns: state.columns, rows: state.rows,
      thumb: isFresh() ? makeThumb() : null,
    };
    const id = await projects.saveIfCurrent(meta, data, target.saved);
    if (!id) { saveFailed(); return false; }
    if (id !== target.id) {
      target.id = id;
      if (target === project) {
        rememberTab({ id });
        toast('Mapa se změnila v jiné kartě. Tvoje úpravy jsou uložené v kopii.');
      }
    }
    target.saved = target.clean = data;
    if (!meta.thumb) completeThumb(target, data).catch(() => {}); // uložená mapa funguje i bez náhledu
    askPersist();
    return true;
  };
  writing = writing.then(write, write);
  return writing;
}

async function completeThumb(target, data) {
  if (target !== project) return;
  await fresh();
  if (target === project && projects.sameVersion(data, projectData())) {
    await projects.fillThumb(target.id, data, makeThumb());
  }
}

function projectTitle() {
  const clean = (t) => t.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (state.item.name.trim()) return clean(state.item.name);
  const skin = /^skin-(.+)\.png$/.exec(source?.name ?? '')?.[1];
  if (skin) return `Postavička ${skin}`;
  const text = clean(state.texts.map((t) => clean(t.text)).filter((t) => /\p{L}{2}/u.test(t) && t !== 'Jméno').join(' · '));
  const file = source && !/^(vlozeny-obrazek|obrazek-z-webu|mapy ze souboru)\./.test(source.name) ? clean(source.name.replace(/\.[a-z0-9]+$/i, '')) : '';
  return file || text || (source ? 'Obrázek' : paintCount ? 'Kresba' : 'Bez názvu');
}

function makeThumb() {
  if (!result) return null;
  const { W, H, rgba } = result;
  const k = Math.min(1, 256 / Math.max(W, H));
  const full = document.createElement('canvas');
  full.width = W; full.height = H;
  full.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), W, H), 0, 0);
  if (k === 1) return full.toDataURL('image/png');
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(full, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

function rememberTab(value) {
  try {
    sessionStorage.setItem(TAB_KEY, JSON.stringify(value));
  } catch { /* i bez paměti karty se mapy ukládají do Rozdělaných */ }
}

function setProject(next = { id: projects.newId(), saved: null }) {
  clearTimeout(saveTimer);
  saveTimer = 0;
  project = next;
  rememberTab(next.saved ? { id: next.id } : {});
}

const whenFmt = new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit' });
function fmtWhen(ts) {
  const d = new Date(ts), now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 864e5);
  if (diff === 0) return `dnes ${whenFmt.format(d)}`;
  if (diff === 1) return `včera ${whenFmt.format(d)}`;
  return d.getFullYear() === now.getFullYear() ? `${d.getDate()}. ${d.getMonth() + 1}.` : `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}

/** Název v seznamu: kopie se pozná, dokud se nepřejmenuje. */
const projectName = (p) => (p.copyOf && p.copyOf === p.title ? `${p.title} (kopie)` : p.title);
const COPY_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 10.5V4a1.5 1.5 0 0 1 1.5-1.5H11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

/** Kopie uložené mapy; otevře se a dál se upravuje ona, původní zůstane v seznamu, jak je. */
async function copyArchived(id, open) {
  const copyId = projects.newId();
  const meta = await projects.duplicate(id, copyId);
  if (!meta) {
    toast('Kopii se nepodařilo udělat.', { error: true });
    renderProjects();
    return;
  }
  if (open) await openArchived(copyId);
  else setProject({ ...project, id: copyId });
  toast('Teď upravuješ kopii. Původní mapa zůstala, jak je, v Rozdělaných na úvodní stránce.', { action: { label: 'Zpět na původní', run: () => openArchived(id) } });
}

// Safari (a v iPhonu a iPadu každý prohlížeč, všechny jedou na jeho jádře) maže data stránek,
// které člověk asi týden neotevřel. Stažený soubor .mapart.json je proto jediná jistota.
const WEBKIT_CAP = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  || (/safari/i.test(navigator.userAgent) && !/chrome|chromium|android|edg\//i.test(navigator.userAgent));

let recentAll = false; // seznam rozdělaných map rozbalený celý
async function renderProjects() {
  const all = (await projects.list()).filter((p) => p.id !== project.id || $('#viewer').hidden);
  const box = $('#recent-list');
  box.replaceChildren(...all.map((p) => {
    const item = document.createElement('div');
    item.className = 'recent-item';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'recent-open';
    const thumb = document.createElement('span');
    thumb.className = 'recent-thumb';
    if (p.thumb) {
      const img = document.createElement('img');
      img.src = p.thumb;
      img.alt = '';
      thumb.append(img);
    }
    const name = projectName(p);
    const title = document.createElement('strong');
    title.textContent = p.title;
    const meta = document.createElement('small');
    const maps = p.columns * p.rows;
    // „kopie“ je v řádku s datem: u dlouhého názvu by se na konci názvu ořízla
    meta.textContent = `${name !== p.title ? 'kopie · ' : ''}${fmtWhen(p.updated)} · ${maps} ${maps === 1 ? 'mapa' : maps < 5 ? 'mapy' : 'map'}`;
    open.append(thumb, title, meta);
    open.addEventListener('click', () => openArchived(p.id));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'icon-btn recent-del';
    del.textContent = '✕';
    del.title = 'Smazat';
    del.setAttribute('aria-label', `Smazat ${name}`);
    del.addEventListener('click', async () => {
      const gone = await projects.remove(p.id);
      renderProjects();
      if (gone) toast(`Smazáno: ${name}`, { action: { label: 'Vrátit', run: () => projects.save(gone.meta, gone.data).then(renderProjects) } });
    });
    const dup = document.createElement('button');
    dup.type = 'button';
    dup.className = 'icon-btn recent-dup';
    dup.innerHTML = COPY_ICON;
    dup.title = 'Udělat kopii a upravit ji';
    dup.setAttribute('aria-label', `Udělat kopii: ${name}`);
    dup.addEventListener('click', () => copyArchived(p.id, true));
    item.append(open, dup, del);
    return item;
  }));
  $('#recent').hidden = !all.length;
  $('#recent-safari').hidden = !WEBKIT_CAP;
  limitProjects();
}

// Dva řádky i po otočení telefonu. Počet sloupců určí přímo mřížka v CSS.
function limitProjects() {
  const box = $('#recent-list');
  if (!box.clientWidth) return;
  const limit = 2 * getComputedStyle(box).gridTemplateColumns.split(' ').length;
  [...box.children].forEach((el, i) => { el.hidden = !recentAll && i >= limit; });
  const more = $('#recent-more');
  more.hidden = box.childElementCount <= limit;
  more.textContent = recentAll ? 'Zobrazit méně' : `Zobrazit všechny (${box.childElementCount})`;
  more.setAttribute('aria-expanded', String(recentAll));
}

new ResizeObserver(limitProjects).observe($('#recent-list'));

// ---------- záloha rozdělaných map ----------
// Všechny rozdělané mapy i s obrázky do jednoho souboru: prohlížeč je může smazat (mazání historie,
// Safari po týdnu) a na jiném telefonu nejsou. Zpátky se dostanou přes Otevřít soubor (openProject).
const BACKUP_FORMAT = 'mapart-zaloha';
const mapCount = (n) => `${n} ${plural(n, 'mapa', 'mapy', 'map')}`;
const fmtMB = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} kB` : `${(b / 1e6).toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} MB`);

async function saveBackup() {
  if (!$('#viewer').hidden) await archiveNow();
  const parts = [];
  let n = 0;
  for (const meta of await projects.list()) {
    const data = await projects.load(meta.id);
    if (!data) continue;
    parts.push(n ? ',' : '', JSON.stringify({ meta, data })); // po kusech: velké fotky nejdou do jednoho řetězce
    n++;
  }
  if (!n) { toast('V Rozdělaných teď žádná mapa není, není co zálohovat.'); return; }
  const day = new Date();
  const stamp = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  const blob = new Blob([`{"format":"${BACKUP_FORMAT}","version":1,"created":"${day.toISOString()}","projects":[`, ...parts, ']}'], { type: 'application/json' });
  const name = `mapart-zaloha-${stamp}.json`;
  download(blob, name);
  toast(`Záloha je stažená: ${name} (${mapCount(n)}, ${fmtMB(blob.size)}). Mapy z ní vrátíš tlačítkem Otevřít soubor, i na jiném zařízení.`);
}

/** Položka zálohy, jak ji uloží projects.importMany; co nesedí, se zahodí (null). */
function backupItem(it) {
  const m = it?.meta, d = it?.data;
  if (!m || typeof m !== 'object' || !d || typeof d.state !== 'string') return null;
  try { if (typeof JSON.parse(d.state) !== 'object') return null; } catch { return null; }
  const url = d.source?.url;
  const source = typeof url === 'string' && /^data:image\//.test(url) ? { url, name: String(d.source.name ?? 'obrázek').slice(0, 120) } : null;
  if (d.source && !source) return null; // obrázek mapy chybí nebo je poškozený: mapa by nešla otevřít
  const meta = {
    id: typeof m.id === 'string' && /^[a-z0-9]{4,24}$/.test(m.id) ? m.id : projects.newId(),
    title: String(m.title ?? 'Bez názvu').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Bez názvu',
    updated: Number.isFinite(m.updated) ? m.updated : Date.now(),
    columns: int(m.columns, 1, MAX_SIDE, 1),
    rows: int(m.rows, 1, MAX_SIDE, 1),
    thumb: typeof m.thumb === 'string' && m.thumb.startsWith('data:image/png;base64,') ? m.thumb : null,
  };
  if (typeof m.copyOf === 'string') meta.copyOf = m.copyOf.slice(0, 40);
  return { meta, data: { state: d.state, source } };
}

async function restoreBackup(data) {
  if (data.version !== 1 || !Array.isArray(data.projects)) {
    throw new Error(Number.isInteger(data.version) && data.version > 1
      ? 'Záloha je z novější verze MapArtu. Obnov stránku (F5), ať máš nejnovější, a zkus to znovu.'
      : 'Záloha je poškozená, nejde z ní nic vrátit.');
  }
  const items = data.projects.map(backupItem).filter(Boolean);
  const bad = data.projects.length - items.length;
  if (!items.length) throw new Error(data.projects.length ? 'Záloha je poškozená, nejde z ní nic vrátit.' : 'V záloze žádná mapa není.');
  if (!$('#viewer').hidden) await archiveNow(); // upravovaná mapa ať je v Rozdělaných dřív, než přibydou další
  const r = await projects.importMany(items);
  const parts = [];
  if (r.added) parts.push(`Ze zálohy ${r.added === 1 ? 'se vrátila 1 mapa' : r.added < 5 ? `se vrátily ${r.added} mapy` : `se vrátilo ${r.added} map`}.`);
  if (r.same) parts.push(r.added ? `${mapCount(r.same)} už ${plural(r.same, 'tu byla', 'tu byly', 'tu bylo')}.` : `Všechny mapy ze zálohy už v Rozdělaných jsou.`);
  if (r.full) parts.push(`${mapCount(r.full)} se ${plural(r.full, 'nevešla', 'nevešly', 'nevešlo')}, Rozdělaných může být nejvýš ${projects.LIMIT}. Smaž ty nepotřebné a otevři zálohu znovu.`);
  if (r.failed) parts.push(`Nepodařilo se uložit ${r.failed} ${plural(r.failed, 'mapu', 'mapy', 'map')}, prohlížeč nemá místo.`);
  if (bad) parts.push(`${mapCount(bad)} v záloze ${plural(bad, 'byla poškozená', 'byly poškozené', 'bylo poškozených')}.`);
  const onStart = $('#viewer').hidden;
  if (r.added) recentAll = true; // vrácené mapy mají své původní datum, můžou být v seznamu až dole
  if (onStart) {
    renderProjects();
    if (r.added) $('#recent').scrollIntoView({ block: 'start', behavior: smooth() });
  }
  const msg = parts.join(' ');
  toast(msg, { error: !r.added && !r.same, action: !onStart && r.added ? { label: 'Ukázat', run: () => $('#new-btn').click() } : null });
}

$('#backup-save').addEventListener('click', () => {
  saveBackup().catch(() => toast('Zálohu se nepodařilo udělat. Stáhni si aspoň nejdůležitější mapy jednotlivě (Stáhnout).', { error: true }));
});
$('#backup-load').addEventListener('click', () => $('#file-project').click());

// kopie právě upravované mapy: nejdřív ji uložit, jak je, pak pokračovat v kopii
$('#copy-project').addEventListener('click', async () => {
  if (!result) return;
  const target = project;
  const saved = await archiveNow();
  if (target !== project) return;
  if (!saved) { toast('Kopii se nepodařilo udělat.', { error: true }); return; }
  copyArchived(project.id, false);
});

$('#recent-more').addEventListener('click', () => {
  recentAll = !recentAll;
  limitProjects();
});

async function openArchived(id) {
  const data = await projects.load(id);
  if (!data) {
    toast('Tuhle mapu se nepodařilo načíst.', { error: true });
    renderProjects();
    return;
  }
  try {
    opened = true;
    const src = data.source?.url ? await loadSource(data.source.url, data.source.name) : null;
    setState(sanitize(JSON.parse(data.state)));
    source = src;
    setProject({ id, saved: data, clean: projectData() });
    selected = -1;
    autoView = true;
    showEditor();
    syncPanel();
    render();
    resetHistory();
  } catch {
    toast('Obrázek této mapy se nepodařilo načíst.', { error: true });
  }
}

function restore({ s, src }) {
  if (src !== source) {
    source = src;
    autoView = true;
  }
  setState(sanitize(JSON.parse(s)));
  if (selected >= state.texts.length) selected = -1;
  syncPanel();
  render();
  scheduleSave();
  // sanitize vrací klíče v pevném pořadí, uložený řetězec je mohl mít jinak (nový nápis, výchozí stav):
  // srovnává se s obnoveným stavem, jinak by další commit vzal obnovení za změnu a smazal Znovu
  snap = snapshot();
  snapSrc = source;
}

function undo() {
  if (shape) { cancelShape(); return; } // Zpět během tažení tvaru zruší jen ten tvar
  if (placing) { placing = false; return; } // a držená nálepka se nedá
  endStroke(); // rozdělaný tah se uloží a vrátí celý
  commit();
  if (!past.length) return;
  future.push({ s: snap, src: snapSrc });
  restore(past.pop());
  updateUndo();
}

function redo() {
  if (shape) cancelShape();
  endStroke();
  commit();
  if (!future.length) return;
  past.push({ s: snap, src: snapSrc });
  restore(future.pop());
  updateUndo();
}

function updateUndo() {
  $('#undo').disabled = !past.length && snapshot() === snap && source === snapSrc;
  $('#redo').disabled = !future.length;
}

$('#undo').addEventListener('click', undo);
$('#redo').addEventListener('click', redo);
document.addEventListener('keydown', (e) => {
  if (plotDialog.open || !(e.metaKey || e.ctrlKey)) return;
  const typing = e.target.closest?.('input, textarea, select');
  const k = e.key.toLowerCase();
  if (k === 's' && !$('#viewer').hidden) { e.preventDefault(); exportFile(); return; }
  if (typing || $('#viewer').hidden) return;
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
});

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || $('#viewer').hidden || document.querySelector('dialog[open]')) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const views = { 1: 'result', 2: 'frames', 3: 'original', 4: 'compare' };
  const tools = { v: 'move', b: 'pencil', e: 'eraser', g: 'fill', i: 'picker', l: 'line', o: 'rect', k: 'ellipse' };
  const key = e.key.toLowerCase();
  if (e.code === 'Space' && (e.target === viewCanvas || e.target === document.body)) {
    spaceHeld = true;
    viewCanvas.classList.add('pan');
  } else if (e.key === 'Escape' && shape) cancelShape();
  else if (e.key === 'Escape' && placing) placing = false; // držená nálepka se po puštění nedá
  else if (e.key === 'Escape' && finding) setFinding(false);
  else if (key === 'f') {
    if (listMode !== 'colors') { listMode = 'colors'; updateColorList(); }
    if (!$('#colors-section').open) $('#colors-section').open = true;
    setFinding(!finding);
  }
  else if (views[e.key]) setView(views[e.key]);
  else if (key === 'n') stickerTool();
  else if (tools[key]) shapeTool(tools[key]);
  else if (e.key === '[' || e.key === ']') stepSize(e.key === ']' ? 1 : -1);
  else if (key === 'm') toggleGrid();
  else if (key === 'c') setChunks(view !== 'result' || !showChunks); // z jiného pohledu rovnou ukázat mapu s chunky
  else if (key === 'z') cycleMirror();
  else if (e.key === '+' || e.key === '=') setViewZoom(1);
  else if (e.key === '-') setViewZoom(-1);
  else if (e.key === '0') { autoView = true; layoutView(); }
  else return;
  e.preventDefault();
});
// Shift ukazuje, kudy povede rovná čára, i když se myš nehne
function trackShift(e) {
  const down = e.type === 'keydown';
  if (e.key !== 'Shift' || down === shiftDown) return;
  shiftDown = down;
  if (shape) drawShape(shape.to, down); // čtverec nebo rovná čára hned, i bez pohnutí myší
  updateBrush();
}
document.addEventListener('keydown', trackShift);
document.addEventListener('keyup', trackShift);
window.addEventListener('blur', () => {
  if (!shiftDown) return;
  shiftDown = false;
  updateBrush();
});
document.addEventListener('keyup', (e) => {
  if (e.code !== 'Space') return;
  spaceHeld = false;
  viewCanvas.classList.remove('pan');
});

// ---------- panel ----------
function setOutput(id, text) {
  const o = $(`output[data-for="${id}"]`);
  if (o) o.textContent = text;
  $(`#${id}`)?.setAttribute('aria-valuetext', text);
}

/** Velikost písma u nápisu: číslo vedle posuvníku a totéž pro čtečku. */
function showSize(range, t) {
  range.closest('.field').querySelector('output').textContent = sizeLabel(t);
  range.setAttribute('aria-valuetext', sizeLabel(t));
}

const signed = (v) => (v > 0 ? `+${v}` : String(v));

function syncZoomControl() {
  $('#zoom').value = Math.round(Math.log2(state.zoom) * 100);
  $('#zoom-out-val').textContent = `${Math.round(state.zoom * 100)} %`;
  $('#zoom').setAttribute('aria-valuetext', `${Math.round(state.zoom * 100)} %`);
}

/** Rozměry předlohy po otočení. */
function sourceShape() {
  if (!source) return null;
  const swap = state.rotate === 90 || state.rotate === 270;
  return { w: swap ? source.h : source.w, h: swap ? source.w : source.h };
}

/** Mřížka map, která nejlíp sedí tvaru obrázku a počtem map je blízko `around`. */
function bestGrid(ratio, around) {
  let best = null;
  for (let c = 1; c <= MAX_SIDE; c++) {
    for (let r = 1; r <= MAX_SIDE; r++) {
      const fit = Math.abs(Math.log(c / r / ratio));
      const score = fit + 0.35 * Math.abs(Math.log((c * r) / around));
      if (!best || score < best.score - 1e-9) best = { c, r, score, fit };
    }
  }
  return best;
}

let suggestion = null;

/** Jak rámečky visí: vedle sebe, pod sebou, nebo v řadách. */
function frameLayout(c, r) {
  if (r === 1) return 'vedle sebe';
  if (c === 1) return 'pod sebou';
  return `${r <= 4 ? 've' : 'v'} ${r} řadách po ${c}`; // ve dvou, ve třech, ve čtyřech, v pěti…
}

function updateSizeHint() {
  $('#size-state').textContent = `${state.columns} × ${state.rows}`;
  const n = state.columns * state.rows;
  const W = state.columns * MAP, H = state.rows * MAP;
  $('#size-hint').textContent = n === 1
    ? `Jedna mapa, ${W} × ${H} bodů. Na zdi zabere jeden rámeček.`
    : `${n} ${plural(n, 'mapa', 'mapy', 'map')}, ${W} × ${H} bodů. Na zdi zaberou ${n} ${plural(n, 'rámeček', 'rámečky', 'rámečků')} ${frameLayout(state.columns, state.rows)}.`;
  const shape = sourceShape();
  suggestion = null;
  let text = '';
  let warn = '';
  if (shape && state.fit !== 'stretch') {
    const ratio = shape.w / shape.h, grid = state.columns / state.rows;
    const loss = 1 - Math.min(ratio / grid, grid / ratio);
    if (loss > 0.12) {
      const pct = `${Math.round(loss * 100)} %`;
      text = state.fit === 'cover' ? `Obrázek má jiný tvar než mapy, ${pct} z něj se ořízne.` : `Obrázek má jiný tvar než mapy, ${pct} map zůstane pozadí.`;
      const g = bestGrid(ratio, n);
      if ((g.c !== state.columns || g.r !== state.rows) && g.fit < Math.abs(Math.log(grid / ratio)) - 0.05) {
        suggestion = g;
        text += ` Tvaru obrázku sedí ${g.c} × ${g.r}.`;
      }
    }
    const k = state.fit === 'contain' ? Math.min(W / shape.w, H / shape.h) : Math.max(W / shape.w, H / shape.h);
    const up = k * state.zoom;
    if (!state.pixelArt && up > 1.6) {
      warn = `Obrázek má jen ${shape.w} × ${shape.h} bodů, na mapách se zvětší ${up.toFixed(1).replace('.', ',')}× a bude rozmazaný. Pomůže méně map, větší obrázek, nebo u kresby Ostré pixely.`;
    }
  }
  $('#size-suggest').hidden = !text;
  $('#size-suggest-text').textContent = text;
  $('#size-apply').hidden = !suggestion;
  if (suggestion) $('#size-apply').textContent = `Použít ${suggestion.c} × ${suggestion.r}`;
  $('#size-warn').hidden = !warn;
  $('#size-warn').textContent = warn;
}

function syncPanel() {
  $('#columns-out').value = state.columns;
  $('#rows-out').value = state.rows;
  $('#fit').value = state.fit;
  syncZoomControl();
  $('#pixel-art').checked = state.pixelArt;
  $('#cutout').checked = state.cutout;
  $('#cutout-opts').hidden = !state.cutout;
  $('#cutoutTol').value = state.cutoutTol;
  setOutput('cutoutTol', String(state.cutoutTol));
  $('#flip').setAttribute('aria-pressed', String(state.flip));
  syncSliders();
  showTuning();
  $('#adjust-label').textContent = source ? 'Styl a barvy' : 'Paleta a bloky';
  $('#jump-section option[value="adjust-section"]').textContent = $('#adjust-label').textContent;
  $('#maxblocks-field').hidden = !source;
  $('#mode').value = state.mode;
  $('#blockset').value = state.blockset;
  $('#maxblocks').value = String(state.maxIds);
  // počty barev v nabídce palety podle sady bloků
  const kept = BASE_COLORS.filter(([id]) => setAllows(state.blockset, id)).length;
  for (const o of $('#mode').options) {
    const n = kept * PALETTE_MODES[o.value].shades.length;
    o.textContent = `${MODE_LABELS[o.value]} · ${n} barev`;
  }
  $('#mode-hint').textContent = {
    all: 'Nejvěrnější barvy pro hotovou mapu. Nejtmavší odstín nejde postavit z bloků.',
    staircase: 'Tři odstíny z jednoho bloku díky rozdílům ve výšce. Hodí se pro detailní obrázky.',
    flat: 'Všechny bloky v jedné výšce. Nejsnazší stavba, každý blok má jediný odstín.',
  }[state.mode];
  const setHint = {
    common: 'Mapa vynechá barvy, které jdou postavit jen z bloků z devíti drahých surovin: železo, surové železo, zlato, diamant, smaragd, lapis a redstone.',
    wool: 'Mapa použije jen 16 barev vlny. Postavíš ji z vlny nebo z koberců (ze 2 vln jsou 3 koberce, vybereš je v seznamu Bloky na stavbu).',
  }[state.blockset];
  $('#blockset-hint').hidden = !setHint;
  $('#blockset-hint').textContent = setHint ?? '';
  const building = state.mode !== 'all' || state.blockset !== 'all' || state.maxIds > 0;
  $('[data-tuning="build-opts"]').classList.toggle('changed', building);
  $('#reset-build').disabled = !building;
  updateLimitHint();
  $('#dither').value = state.dither;
  syncPreset();
  $('#bg-none').setAttribute('aria-pressed', String(state.background < 0));
  $('#bg-color').setAttribute('aria-pressed', String(state.background >= 0));
  const bgGrad = state.background >= 0 && state.background2 >= 0;
  $('#bg-swatch').style.background = state.background < 0 ? '' : bgGrad ? gradientCss(state.background, state.background2) : rgbCss(inMode(state.background));
  $('#bg-color').title = bgGrad ? `Pozadí: přechod ${gradientName(state.background, state.background2) ?? 'vlastní'}` : '';
  $('#bg-swatch').classList.toggle('none', state.background < 0);
  $('#border-out').textContent = state.borderWidth ? String(state.borderWidth) : 'bez';
  $('#border-swatch').style.background = rgbCss(inMode(state.borderColor));
  $('#border-color').hidden = !state.borderWidth;
  $('#crop-controls').hidden = !source;
  $('#preset-field').hidden = !source; // druh obrázku mění jen převod obrázku, nápisy ne
  $('#dither-compare').hidden = !source; // bez obrázku rozptyl nemá na co působit
  $('#image-btn').textContent = source ? 'Vybrat jiný obrázek' : 'Přidat obrázek';
  $('#source-name').textContent = source ? source.name : 'Bez obrázku, jen pozadí a nápisy.';
  $('#item-name').value = state.item.name;
  $('#item-color').value = state.item.nameColor;
  $('#item-lore').value = state.item.lore;
  $('#player').value = state.player;
  updatePlayerWarn();
  updateSizeHint();
  renderTextCards();
  renderTooltip();
  updatePaintUi();
  syncLayers();
}

$$('[data-step]').forEach((b) => b.addEventListener('click', () => {
  const key = b.dataset.step;
  const v = Math.min(MAX_SIDE, Math.max(1, state[key] + Number(b.dataset.d)));
  if (v === state[key]) return;
  state[key] = v;
  syncPanel();
  autoView = true;
  requestRender();
  changed();
}));

$('#size-apply').addEventListener('click', () => {
  if (!suggestion) return;
  state.columns = suggestion.c;
  state.rows = suggestion.r;
  syncPanel();
  autoView = true;
  requestRender();
  changed();
});

$$('[data-bw]').forEach((b) => b.addEventListener('click', () => {
  const v = Math.min(32, Math.max(0, state.borderWidth + Number(b.dataset.bw)));
  if (v === state.borderWidth) return;
  state.borderWidth = v;
  syncPanel();
  requestRender();
  changed();
}));
$('#border-color').addEventListener('click', () => {
  const was = state.borderColor;
  pickColor('Barva ohraničení', was, (b) => {
    state.borderColor = b;
    syncPanel();
    requestRender();
    changed();
  }, { preview: state.borderWidth ? (b) => { state.borderColor = b ?? was; requestRender(); } : null });
});

$('#fit').addEventListener('change', (e) => { state.fit = e.target.value; requestRender(); changed(); });
$('#zoom').addEventListener('input', (e) => {
  state.zoom = 2 ** (Number(e.target.value) / 100);
  $('#zoom-out-val').textContent = `${Math.round(state.zoom * 100)} %`;
  $('#zoom').setAttribute('aria-valuetext', `${Math.round(state.zoom * 100)} %`);
  requestRender();
  changed();
});
$('#rotate').addEventListener('click', () => { state.rotate = (state.rotate + 90) % 360; requestRender(); changed(); });
$('#flip').addEventListener('click', () => {
  state.flip = !state.flip;
  $('#flip').setAttribute('aria-pressed', String(state.flip));
  requestRender();
  changed();
});
$('#center').addEventListener('click', () => {
  Object.assign(state, { zoom: 1, offsetX: 0, offsetY: 0 });
  syncZoomControl();
  requestRender();
  changed();
});
$('#pixel-art').addEventListener('change', (e) => applyAdjust({ pixelArt: e.target.checked }));
$('#cutout').addEventListener('change', (e) => {
  state.cutout = e.target.checked;
  $('#cutout-opts').hidden = !state.cutout;
  requestRender();
  changed();
});

/** Co odstranění pozadí udělalo: barva z okraje, nebo proč nejde. */
function syncCutoutHint() {
  const hint = $('#cutout-hint');
  const info = state.cutout && source?.cut?.tol === state.cutoutTol ? source.cut.info : null;
  if (!info) { hint.textContent = ''; return; }
  if (info.skip === 'transparent') { hint.textContent = 'Obrázek už průhledné pozadí má.'; return; }
  if (info.skip === 'busy') {
    hint.textContent = 'Okraj obrázku není jednobarevný, pozadí nejde poznat. Funguje na obrázky s pozadím v jedné barvě, třeba bílém.';
    return;
  }
  const sw = document.createElement('span');
  sw.className = 'swatch inline';
  sw.style.background = `rgb(${info.rgb.join(' ')})`;
  hint.replaceChildren('Barva pozadí z okraje obrázku: ', sw, '. Uzavřená místa uvnitř zůstanou. Když zmizí i kus obrázku, sniž citlivost.');
}

const SLIDER_DEFAULTS = { brightness: 0, contrast: 0, saturation: 0, sharpen: 0, strength: 85, cutoutTol: 30 };
const sliderText = (id, v) => (id === 'strength' || id === 'sharpen' ? `${v} %` : id === 'cutoutTol' ? String(v) : signed(v));

/**
 * Automatické doladění fotky: tmavé a světlé tóny roztáhne na celý rozsah (2. a 98. percentil jasu),
 * střed posune doprostřed, mdlé fotce přidá sytost a zmenšené fotce ostrost.
 */
function autoAdjust() {
  const st = { ...JSON.parse(snapshot()), brightness: 0, contrast: 0, saturation: 0, sharpen: 0 };
  const { W, H, rgba } = prepareBase(st, source);
  const hist = new Uint32Array(256);
  let n = 0, sat = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    hist[Math.round(0.299 * r + 0.587 * g + 0.114 * b)]++;
    const mx = Math.max(r, g, b);
    sat += mx ? (mx - Math.min(r, g, b)) / mx : 0;
    n++;
  }
  if (n < 16) return null;
  const pct = (p) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * p) return v; }
    return 255;
  };
  const lo = pct(0.02), hi = pct(0.98);
  // kontrast v aplikaci: f = 259 (c + 255) / (255 (259 − c)), c = kontrast × 2,55
  const want = Math.min(1.8, Math.max(1, 225 / Math.max(1, hi - lo)));
  const contrast = Math.round(Math.min(60, (255 * 259 * (want - 1)) / (259 + 255 * want) / 2.55));
  const c = contrast * 2.55;
  const f = (259 * (c + 255)) / (255 * (259 - c));
  const brightness = Math.round(Math.max(-40, Math.min(40, (-f * ((lo + hi) / 2 - 128)) / 1.28)));
  const mean = sat / n;
  const saturation = mean < 0.2 ? 25 : mean < 0.35 ? 15 : 0;
  const shrink = Math.max(source.w / W, source.h / H) / state.zoom;
  const sharpness = !state.pixelArt && shrink >= 2 ? 25 : 0;
  return { brightness, contrast, saturation, sharpen: sharpness };
}

function applyAdjust(values) {
  if (Object.entries(values).every(([k, v]) => state[k] === v)) return;
  commit(); // oddělit předchozí posouvání od volby stylu i při rychlém přepínání
  Object.assign(state, values);
  syncPanel();
  requestRender();
  commit();
  scheduleSave();
}

$('#auto-adjust').addEventListener('click', () => {
  if (!source) { toast('Automatické doladění je pro obrázky. Nejdřív nějaký přidej.'); return; }
  const v = autoAdjust();
  if (!v) { toast('Obrázek je skoro celý průhledný, není co doladit.'); return; }
  const same = Object.entries(v).every(([k, x]) => state[k] === x);
  applyAdjust(v);
  if (same) { toast('Obrázek už je doladěný.'); return; }
  const parts = [`jas ${signed(v.brightness)}`, `kontrast ${signed(v.contrast)}`, `sytost ${signed(v.saturation)}`];
  if (v.sharpen) parts.push(`ostrost ${v.sharpen} %`);
  toast(`Doladěno: ${parts.join(', ')}.`, { action: { label: 'Vrátit', run: undo } });
});
$('#reset-adjust').addEventListener('click', () => { applyAdjust(TONES.original); $('#tone-hint').textContent = toneHelp; });
$('#mode').addEventListener('change', (e) => applyAdjust({ mode: e.target.value }));
$('#blockset').addEventListener('change', (e) => applyAdjust({ blockset: e.target.value }));
$('#maxblocks').addEventListener('change', (e) => applyAdjust({ maxIds: Number(e.target.value) }));
$('#dither').addEventListener('change', (e) => applyAdjust({ dither: e.target.value }));

// ---------- styl a barvy ----------
const MODE_LABELS = { all: 'Do souboru', staircase: 'Stavba do schodů', flat: 'Plochá stavba' };
const DOTTED = (d) => d !== 'none' && d !== 'clean';
let tuningTab = 'tones';
function showTuning() {
  const tab = source ? tuningTab : 'build-opts';
  for (const b of $$('[data-tuning]')) {
    const active = b.dataset.tuning === tab;
    b.setAttribute('aria-pressed', String(active));
    document.getElementById(b.dataset.tuning).hidden = !active;
  }
}
for (const b of $$('[data-tuning]')) b.addEventListener('click', () => {
  tuningTab = b.dataset.tuning;
  showTuning();
});

const sliders = new Map();
for (const [id, [label, hint]] of Object.entries(TUNING)) {
  const row = document.createElement('div');
  row.className = 'tuner';
  const min = id === 'sharpen' || id === 'strength' ? 0 : -100;
  const desc = id === 'strength' ? 'dither-hint' : 'tone-hint';
  row.innerHTML = `
    <label for="${id}">${label}</label>
    <input type="range" id="${id}" min="${min}" max="100" step="1" aria-describedby="${desc}">
    <input type="number" min="${min}" max="100" step="1" aria-label="${label} číselně">
    <button class="icon-btn" type="button" aria-label="${label} – vrátit výchozí hodnotu" title="Vrátit na ${SLIDER_DEFAULTS[id]}">
      <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4v6h6M3 10a9 9 0 1 1 2.5 9"/></svg>
    </button>`;
  $(id === 'strength' ? '#strength-field' : '#sliders').append(row);
  const number = $('input[type=number]', row);
  const range = $('input[type=range]', row);
  const reset = $('button', row);
  sliders.set(id, { row, range, number, reset });
  const focusHint = () => { $('#' + desc).textContent = hint; };
  row.addEventListener('focusin', focusHint);
  row.addEventListener('pointerdown', focusHint);
  if (id === 'strength') row.addEventListener('focusout', () => { $('#dither-hint').textContent = DITHER_HELP[state.dither]; });
  function setValue(value) {
    range.value = value;
    range.dispatchEvent(new Event('input', { bubbles: true }));
  }
  reset.addEventListener('click', () => setValue(SLIDER_DEFAULTS[id]));
  number.addEventListener('input', () => {
    if (number.value && number.validity.valid) setValue(number.value);
  });
  number.addEventListener('change', () => {
    if (number.value) setValue(number.value);
    number.value = range.value;
  });
  number.addEventListener('keydown', (e) => { if (e.key === 'Enter') number.blur(); });
  number.addEventListener('blur', () => { number.value = range.value; });
}

for (const id of Object.keys(SLIDER_DEFAULTS)) {
  const input = $(`#${id}`);
  input.addEventListener('input', (e) => {
    state[id] = Number(e.target.value);
    if (id === 'cutoutTol') setOutput(id, sliderText(id, state[id]));
    else { syncSliders(); if (id === 'strength') syncPreset(); }
    requestRender();
    changed();
  });
  input.addEventListener('change', commit);
  // dvojklik vrátí výchozí hodnotu
  input.addEventListener('dblclick', () => {
    input.value = SLIDER_DEFAULTS[id];
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  input.title = 'Dvojklik vrátí výchozí hodnotu';
}

function syncSliders() {
  for (const [id, { row, range, number, reset }] of sliders) {
    const value = state[id];
    range.value = value;
    range.setAttribute('aria-valuetext', sliderText(id, value));
    if (number.valueAsNumber !== value) number.value = value;
    reset.disabled = value === SLIDER_DEFAULTS[id];
    row.classList.toggle('changed', !reset.disabled);
    const start = range.min === '0' ? 0 : 50;
    const end = range.min === '0' ? value : 50 + value / 2;
    range.style.setProperty('--start', Math.min(start, end) + '%');
    range.style.setProperty('--end', Math.max(start, end) + '%');
  }
  const matches = (tone) => Object.entries(TONES[tone]).every(([k, v]) => state[k] === v);
  for (const b of $$('[data-tone]')) b.setAttribute('aria-pressed', String(matches(b.dataset.tone)));
  $('#reset-adjust').disabled = matches('original');
  $('[data-tuning="tones"]').classList.toggle('changed', !matches('original'));
}

const toneHelp = 'Vyzkoušej vzhled nebo posuň jezdec. Šipka u hodnoty vrátí jen tuhle úpravu.';
for (const b of $$('[data-tone]')) b.addEventListener('click', () => {
  applyAdjust(TONES[b.dataset.tone]);
  $('#tone-hint').textContent = 'Tento vzhled můžeš dál doladit. Zpět vrátí předchozí hodnoty.';
});
$('#reset-build').addEventListener('click', () => applyAdjust({ mode: 'all', blockset: 'all', maxIds: 0 }));
for (const [id, { label, hint }] of Object.entries(PRESETS)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.preset = id;
  b.title = hint;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  c.setAttribute('aria-hidden', 'true');
  b.append(c, label);
  b.addEventListener('click', () => applyPreset(id));
  $('.preset-seg').append(b);
}

function syncPreset() {
  const cur = presetOf(state);
  for (const b of $$('[data-preset]')) b.setAttribute('aria-pressed', String(b.dataset.preset === cur));
  $('#style-state').textContent = source ? PRESETS[cur]?.label ?? 'Vlastní' : '';
  $('#preset-hint').textContent = cur ? PRESETS[cur].hint
    : `Vlastní rozptyl · ${ditherLabel($('#dither').selectedOptions[0].textContent)[0]}${state.pixelArt ? ' · ostré pixely' : ''}`;
  $('#dither-hint').textContent = $('#strength-field').contains(document.activeElement) ? TUNING.strength[1] : DITHER_HELP[state.dither];
  $('#strength-field').hidden = !DOTTED(state.dither);
  $('[data-tuning="pattern"]').classList.toggle('changed', !cur || (DOTTED(state.dither) && state.strength !== SLIDER_DEFAULTS.strength));
}

function applyPreset(k) {
  const { dither, pixelArt } = PRESETS[k];
  applyAdjust({ dither, pixelArt, strength: SLIDER_DEFAULTS.strength });
}

// Stejný detail ve všech čtyřech převodech. Aktualizuje se až po dokončení tahu,
// abychom kvůli malým náhledům nebrzdili posun fotky nebo ladění posuvníků.
let previewKey = '', previewTimer, detailCrop;
function queuePresetPreviews() {
  clearTimeout(previewTimer);
  if (!source || !$('#adjust-section').open || !img || $('#viewer').hidden) return;
  const key = recolorKey(img.key);
  if (key === previewKey) return;
  previewTimer = setTimeout(() => {
    if (!source || !$('#adjust-section').open || $('#viewer').hidden || !isFresh() || key !== recolorKey(img.key)) return;
    const s = 64;
    // Při přepínání stylů má v náhledech zůstat stejný kousek obrázku.
    const { columns, rows, fit, zoom, offsetX, offsetY, rotate, flip } = state;
    const frame = [source.id, columns, rows, fit, zoom, offsetX, offsetY, rotate, flip].join('/');
    if (frame !== detailCrop?.frame) detailCrop = { frame, ...ditherCrop(s) };
    const { x, y } = detailCrop;
    const samples = new Map();
    for (const c of $$('.preset-seg canvas')) {
      const { dither, pixelArt } = PRESETS[c.parentElement.dataset.preset];
      const st = { ...state, dither, pixelArt, strength: SLIDER_DEFAULTS.strength };
      if (!samples.has(pixelArt)) samples.set(pixelArt, ditherSample(st, x, y, s));
      drawDetail(c, st, samples.get(pixelArt), x, y, s);
    }
    previewKey = key;
  }, 100);
}
$('#adjust-section').addEventListener('toggle', queuePresetPreviews);

// Pojmenované styly zůstávají na tomto zařízení. Při čtení platí stejné meze jako u souboru mapy.
const STYLES_KEY = 'mapart:styles';
const stylesDialog = $('#styles-dialog');
const styleName = $('#style-name');
const styleMessage = $('#style-message');
const styles = new Map();
try {
  const entries = JSON.parse(localStorage.getItem(STYLES_KEY));
  if (Array.isArray(entries)) for (const row of entries) {
    if (typeof row?.name === 'string' && row.name.trim() && row.values) {
      styles.set(row.name.slice(0, 40), styleOf(sanitize(styleOf(row.values))));
    }
  }
} catch { /* soukromé okno */ }
function saveStyles() {
  try {
    localStorage.setItem(STYLES_KEY, JSON.stringify([...styles].map(([name, values]) => ({ name, values }))));
    return true;
  } catch {
    styleMessage.textContent = 'Prohlížeč nemůže styl uložit. Změny platí jen do zavření stránky.';
    return false;
  }
}
function listStyles() {
  const list = $('#saved-styles');
  list.replaceChildren();
  for (const [name, values] of styles) {
    const row = document.createElement('div');
    row.className = 'row style-row';
    const apply = document.createElement('button');
    apply.className = 'btn';
    apply.type = 'button';
    const description = document.createElement('small');
    const preset = PRESETS[presetOf(values)];
    const tuned = Object.keys(TONES.original).some((key) => values[key]);
    description.textContent = [preset?.label ?? ditherLabel($(`#dither option[value="${values.dither}"]`).textContent)[0],
      tuned && 'doladěno', MODE_LABELS[values.mode], values.maxIds && `max. ${values.maxIds} druhů`].filter(Boolean).join(' · ');
    apply.append(name, description);
    apply.title = 'Použít styl';
    apply.classList.toggle('current', Object.entries(values).every(([k, v]) => v === state[k]));
    apply.addEventListener('click', () => {
      stylesDialog.close();
      applyAdjust(values);
      toast(`Použit styl „${name}“.`);
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn small ghost';
    del.textContent = 'Smazat';
    del.setAttribute('aria-label', `Smazat styl ${name}`);
    del.addEventListener('click', () => {
      styles.delete(name);
      listStyles();
      if (saveStyles()) styleMessage.textContent = `Styl „${name}“ smazán. `;
      const undoDelete = document.createElement('button');
      undoDelete.type = 'button';
      undoDelete.className = 'link-btn';
      undoDelete.textContent = 'Vrátit';
      undoDelete.addEventListener('click', () => {
        styles.set(name, values);
        listStyles();
        if (saveStyles()) styleMessage.textContent = 'Styl obnoven.';
        styleName.focus();
      });
      styleMessage.append(undoDelete);
      undoDelete.focus();
    });
    row.append(apply, del);
    list.append(row);
  }
}
$('#my-styles').addEventListener('click', () => {
  styleMessage.textContent = styles.size ? 'Vyber uložený styl pro tuhle mapu.' : '';
  styleName.value = '';
  listStyles();
  stylesDialog.showModal();
  styleName.focus();
});
$('#styles-dialog [data-close]').addEventListener('click', () => stylesDialog.close());
$('#save-style').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = styleName.value.trim();
  if (!name || styles.has(name)) {
    styleMessage.textContent = name ? 'Tenhle název už jeden styl má. Zkus jiný.' : 'Napiš název stylu.';
    styleName.select();
    return;
  }
  styles.set(name, styleOf(state));
  styleName.value = '';
  listStyles();
  if (saveStyles()) styleMessage.textContent = `Styl „${name}“ uložen. Kliknutím na název ho použiješ.`;
});

$('#bg-none').addEventListener('click', () => { state.background = -1; state.background2 = -1; syncPanel(); requestRender(); changed(); });
$('#bg-color').addEventListener('click', () => {
  const was = state.background, was2 = state.background2;
  // pozadí jde i v přechodu shora dolů (stejné hotové přechody jako u písmen)
  const set = (b) => {
    if (b?.grad) [state.background, state.background2] = b.grad;
    else { state.background = b; state.background2 = -1; }
  };
  const now = was < 0 ? PAPER : was2 >= 0 ? { grad: [was, was2] } : was;
  pickColor('Barva pozadí', now, (b) => {
    set(b);
    syncPanel();
    requestRender();
    changed();
  }, { gradients: true, preview: (b) => { if (b === null) { state.background = was; state.background2 = was2; } else set(b); requestRender(); } });
});

// ---------- porovnání rozptylu ----------
// Stejný kousek obrázku se všemi druhy rozptylu vedle sebe, zvětšený 2×: vybírá se okem, ne podle názvu.
let ditherRun = 0;

/** „Jemný (Floyd–Steinberg)“ -> ['Jemný', 'Floyd–Steinberg'], „Žádný, ploché barvy“ -> ['Žádný', 'ploché barvy']. */
function ditherLabel(text) {
  const p = text.lastIndexOf(' (');
  if (p > 0 && text.endsWith(')')) return [text.slice(0, p), text.slice(p + 2, -1)];
  const c = text.indexOf(', ');
  return c > 0 ? [text.slice(0, c), text.slice(c + 2)] : [text, ''];
}

/** Čtverec s × s, kde má převedený obrázek nejvíc různých barev (tam je rozdíl nejlíp vidět), radši mimo nápisy. */
function ditherCrop(s) {
  const { W, H, bytes } = img;
  const step = Math.max(8, s >> 1);
  const xs = [], ys = [];
  for (let x = 0; x + s < W; x += step) xs.push(x);
  for (let y = 0; y + s < H; y += step) ys.push(y);
  xs.push(W - s); ys.push(H - s);
  const boxes = base?.boxes?.filter(Boolean) ?? [];
  const seen = new Uint8Array(256);
  let best = null;
  for (const y of ys) {
    for (const x of xs) {
      seen.fill(0);
      let n = 0;
      for (let yy = y; yy < y + s; yy += 2) {
        for (let xx = x; xx < x + s; xx += 2) {
          const b = bytes[yy * W + xx];
          if (b > 3 && !seen[b]) { seen[b] = 1; n++; }
        }
      }
      const clash = boxes.some((b) => b.x0 < x + s && b.x1 > x && b.y0 < y + s && b.y1 > y);
      const d = Math.abs(x + s / 2 - W / 2) + Math.abs(y + s / 2 - H / 2);
      const score = n - (clash ? 1000 : 0) - d / 1e4; // shoda: blíž ke středu
      if (!best || score > best.score) best = { x, y, score };
    }
  }
  return best;
}

/** Výřez obrázku před převodem barev (s bodem navíc kolem kvůli doostření). */
function ditherSample(st, x0, y0, s) {
  const W = st.columns * MAP, H = st.rows * MAP;
  const ax = Math.max(0, x0 - 1), ay = Math.max(0, y0 - 1);
  const w = Math.min(W, x0 + s + 1) - ax, h = Math.min(H, y0 + s + 1) - ay;
  const prep = prepareBase(st, source, true, { x: ax, y: ay, w, h });
  const rgba = new Uint8ClampedArray(s * s * 4);
  for (let y = 0; y < s; y++) {
    const from = ((y0 - ay + y) * w + (x0 - ax)) * 4;
    rgba.set(prep.rgba.subarray(from, from + s * 4), y * s * 4);
  }
  return { rgba, bg: prep.bg };
}

async function openDitherCompare() {
  const dlg = $('#dither-dialog');
  if (dlg.open || !source) return;
  const grid = $('#dither-grid');
  const run = ++ditherRun;
  grid.replaceChildren(...[...$('#dither').options].map((o) => {
    const [name, sub] = ditherLabel(o.textContent.trim());
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dither-tile';
    b.dataset.d = o.value;
    b.setAttribute('aria-pressed', String(o.value === state.dither));
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const label = document.createElement('span');
    label.textContent = name;
    b.append(c, label);
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      b.append(small);
    }
    b.addEventListener('click', () => {
      dlg.close();
      if (state.dither === o.value) return;
      $('#dither').value = o.value;
      $('#dither').dispatchEvent(new Event('change', { bubbles: true }));
    });
    return b;
  }));
  dlg.showModal();
  grid.querySelector('[aria-pressed="true"]')?.focus();
  await fresh();
  if (run !== ditherRun || !img) return;
  const first = grid.querySelector('canvas');
  const s = Math.max(16, Math.min(Math.floor(first.clientWidth / 2), img.W, img.H));
  const at = ditherCrop(s);
  const st = structuredClone(state);
  const sample = ditherSample(st, at.x, at.y, s);
  for (const c of grid.querySelectorAll('canvas')) {
    await new Promise((r) => setTimeout(r)); // dlaždice naskakují postupně, stránka zatím reaguje
    if (run !== ditherRun) return;
    drawDetail(c, { ...st, dither: c.parentElement.dataset.d }, sample, at.x, at.y, s);
    c.style.width = c.style.height = `${s * 2}px`;
  }
}

function drawDetail(c, st, sample, x0, y0, s) {
  const W = st.columns * MAP, H = st.rows * MAP, bw = st.borderWidth;
  const border = bw > 0 ? inModeOf(st.mode, st.borderColor) : -1;
  const map = recolorMap(st);
  const allowed = setMap(st);
  const bytes = quantize(sample.rgba, s, s, quantizeOpts(st));
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = y * s + x, gx = x0 + x, gy = y0 + y;
      if (border >= 0 && (gx < bw || gy < bw || gx >= W - bw || gy >= H - bw)) bytes[i] = border;
      else if (sample.rgba[i * 4 + 3] < 128 && sample.bg >= 0) bytes[i] = sample.bg;
      else if (map) bytes[i] = map[bytes[i]];
      if (allowed) bytes[i] = allowed[bytes[i]];
    }
  }
  c.width = c.height = s;
  c.getContext('2d').putImageData(new ImageData(bytesToRgba(bytes), s, s), 0, 0);
}

$('#dither-compare').addEventListener('click', openDitherCompare);
$('#dither-dialog [data-close]').addEventListener('click', () => $('#dither-dialog').close());
$('#dither-dialog').addEventListener('close', () => { ditherRun++; });

// ---------- nápisy ----------
function newText() {
  return {
    text: 'Nápis',
    font: 'pixel',
    size: Math.max(1, Math.min(12, Math.min(state.columns, state.rows) * 2)),
    x: 0.5,
    y: state.texts.length ? 0.5 : 0.82,
    color: WHITE,
    fill: 'color',
    effect: 'outline',
    effectColor: BLACK,
    effectSize: 1,
    align: 'center',
  };
}

/** Nový QR kód: černé čtverečky na bílém, uprostřed, čtverečky po 3 bodech (běžný odkaz se vejde na jednu mapu). */
function newQr() {
  return { ...newText(), text: '', font: 'qr', size: 3, x: 0.5, y: 0.5, color: BLACK, fill: 'color', effect: 'box', effectColor: WHITE };
}

/** 255 barev přechodu pro masku nápisu (index = hodnota bodu − 1), vždy jen z povolených odstínů palety. */
function gradientBytes(mode, top, bottom) {
  const key = `${mode} ${top} ${bottom}`;
  let lut = gradCache.get(key);
  if (lut) return lut;
  // stejně vysoké pásy stupňů přechodu
  const stops = gradStops(mode, top, bottom);
  lut = Array.from({ length: 255 }, (_, k) => stops[Math.min(stops.length - 1, Math.floor((k / 254) * stops.length))]);
  gradCache.set(key, lut);
  return lut;
}

/** Stupně přechodu shora dolů v paletě režimu: hotový přechod, nebo dopočítané z krajních barev. */
function gradStops(mode, top, bottom) {
  const preset = gradientPreset(top, bottom)?.[1];
  return preset ? preset.map((b) => inModeOf(mode, b)) : gradientStops(mode, inModeOf(mode, top), inModeOf(mode, bottom));
}

/** Barvy pásů přechodu shora dolů v současné paletě (stejné sousední sloučené). */
function gradientBands(top, bottom) {
  return gradStops(state.mode, top, bottom).filter((b, i, all) => b !== all[i - 1]);
}

/** Názvy barev přechodu shora dolů, třeba „oheň → oranžová → žlutá“. */
function bandNames(top, bottom) {
  const names = gradientBands(top, bottom).map((b) => colorOfByte(b).name);
  return names.filter((n, i) => n !== names[i - 1]).join(' → ');
}

/** Přechod jako pruhy (políčko s barvou, volba v nabídce barev); malý proužek ho ukazuje zleva doprava. */
function gradientCss(top, bottom, dir = 'to bottom') {
  const bands = gradientBands(top, bottom), n = bands.length;
  const stops = bands.map((b, r) => `${rgbCss(b)} ${((r * 100) / n).toFixed(1)}% ${(((r + 1) * 100) / n).toFixed(1)}%`);
  return `linear-gradient(${dir}, ${stops.join(', ')})`;
}

/** Název hotového přechodu s těmito krajními barvami, jinak null. */
function gradientName(top, bottom) {
  return gradientPreset(top, bottom)?.[0] ?? null;
}

/** Duha jako pruhy (pro políčko s barvou písmen a volbu v nabídce barev). */
function rainbowCss() {
  const cs = rainbowBytes(state.mode).map(rgbCss);
  const step = 100 / cs.length;
  return `linear-gradient(90deg, ${cs.map((c, i) => `${c} ${(i * step).toFixed(2)}% ${((i + 1) * step).toFixed(2)}%`).join(', ')})`;
}

function select(i) {
  selected = i;
  $$('.text-card').forEach((c) => c.classList.toggle('active', Number(c.dataset.i) === i));
  $$('#text-layers button').forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
  if (result) layoutView();
}

function sizeLabel(t) {
  return `${t.size}${FONTS[t.font].unit}`;
}

function textCard(t, i) {
  const el = document.createElement('div');
  el.className = `text-card${i === selected ? ' active' : ''}`;
  el.dataset.i = String(i);
  const f = FONTS[t.font];
  el.innerHTML = `
    <div class="field">
      <div class="field-head"><label for="tx-${i}">Text</label>
        <span class="sym-seg" role="group" aria-label="Vložit znak">${SYMBOLS.map(([ch, name]) => `<button type="button" data-sym="${ch}" aria-label="Vložit ${name}" title="Vložit ${name}">${ch}</button>`).join('')}<button type="button" data-act="symbols" aria-haspopup="dialog" aria-label="Další znaky" title="Další znaky: kytka, dort, dárek, diamant, meč, krumpáč, domek…">⋯</button></span>
      </div>
      <textarea id="tx-${i}" rows="2" maxlength="200" data-k="text" spellcheck="false" aria-describedby="txw-${i} txf-${i}"></textarea>
      <p class="hint warn text-warn" id="txw-${i}" hidden></p>
      <span class="sr-only fit-live" role="status"></span>
      <div class="text-fit" hidden>
        <p class="hint warn text-warn" id="txf-${i}"></p>
        <div class="row buttons">
          <button type="button" class="btn small" data-act="fit-size">Zmenšit, ať se vejde</button>
          <button type="button" class="btn small" data-act="fit-wrap">Na dva řádky</button>
          <button type="button" class="btn small" data-act="fit-move">Posunout na mapu</button>
        </div>
      </div>
    </div>
    <div class="row two">
      <label class="field">Písmo
        <select data-k="font">${Object.entries(FONTS).filter(([k]) => k !== 'qr').map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select>
      </label>
      <label class="field">Velikost <output aria-hidden="true"></output>
        <input type="range" data-k="size" min="${f.min}" max="${f.max}" step="1" aria-label="Velikost písma">
      </label>
    </div>
    <div class="row buttons">
      <button type="button" class="swatch-btn" data-pick="color"><span class="swatch"></span>Písmena</button>
      <select class="mini-select" data-k="effect" aria-label="Okraj písmen">${Object.entries(EFFECTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <button type="button" class="swatch-btn" data-pick="effectColor"><span class="swatch"></span><span class="effect-label">Obrys</span></button>
      <span class="fx-size"><span class="row-label fx-size-label">Šířka</span><span class="stepper mini"><button type="button" data-es="-1">−</button><output></output><button type="button" data-es="1">+</button></span></span>
    </div>
    <div class="row align-row">
      <span class="row-label">Řádky</span>
      <span class="seg mini-seg" role="group" aria-label="Zarovnání řádků">
        <button type="button" data-align="left" aria-label="Řádky vlevo" title="Řádky vlevo"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12M2 6.5h8M2 10h12M2 13.5h8"/></svg></button>
        <button type="button" data-align="center" aria-label="Řádky na střed" title="Řádky na střed"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12M4 6.5h8M2 10h12M4 13.5h8"/></svg></button>
        <button type="button" data-align="right" aria-label="Řádky vpravo" title="Řádky vpravo"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12M6 6.5h8M2 10h12M6 13.5h8"/></svg></button>
      </span>
    </div>
    <div class="row buttons">
      <button type="button" class="btn small" data-act="hcenter">↔ Na střed</button>
      <button type="button" class="btn small" data-act="vcenter">↕ Na střed</button>
      <button type="button" class="btn small" data-act="copy" title="Další nápis se stejným písmem, barvou a okrajem">Kopie</button>
      <button type="button" class="btn small danger" data-act="remove">Smazat</button>
    </div>`;
  if (t.font === 'qr') {
    // QR kód: místo písma a okraje jen velikost a dvě barvy
    el.classList.add('qr');
    $(`label[for="tx-${i}"]`, el).textContent = 'Odkaz nebo text';
    $('.sym-seg', el).remove();
    $('textarea', el).placeholder = 'https://…';
    $('[data-k="font"]', el).closest('label').hidden = true;
    $('[data-k="size"]', el).setAttribute('aria-label', 'Velikost QR kódu');
    $('[data-k="effect"]', el).hidden = true;
    $('[data-pick="color"]', el).lastChild.textContent = 'Tmavé';
    $('[data-act="copy"]', el).title = 'Další QR kód se stejnými barvami';
  }
  $('[data-k="text"]', el).value = t.text;
  $('[data-k="font"]', el).value = t.font;
  $('[data-k="size"]', el).value = t.size;
  showSize($('[data-k="size"]', el), t);
  $('[data-k="effect"]', el).value = t.effect;
  $('[data-pick="color"] .swatch', el).style.background = t.fill === RAINBOW ? rainbowCss() : t.fill === GRADIENT ? gradientCss(t.color, t.color2) : rgbCss(inMode(t.color));
  $('[data-pick="color"]', el).title = t.fill === RAINBOW ? 'Písmena: duha' : t.fill === GRADIENT ? `Písmena: přechod ${gradientName(t.color, t.color2) ?? 'vlastní'}` : '';
  $('[data-pick="effectColor"] .swatch', el).style.background = rgbCss(inMode(t.effectColor));
  syncEffect(el, t);
  syncAlign(el, t);
  syncMissing(el, t);
  $('.stepper.mini output', el).textContent = String(t.effectSize);
  return el;
}

/** Barva a šířka okraje jen tam, kde nějaký okraj je. U podkladu jde o barvu a okraj podkladu. */
// číslo u okraje znamená u každého druhu něco jiného: [popisek, nápověda, méně, víc]
const FX_SIZE = {
  outline: ['Šířka', 'Šířka obrysu v bodech', 'Užší obrys', 'Širší obrys'],
  shadow: ['Posun', 'Jak daleko od písmen je stín (v bodech)', 'Stín blíž', 'Stín dál'],
  box: ['Okraj', 'Okraj podkladu kolem písmen (v bodech)', 'Užší okraj podkladu', 'Širší okraj podkladu'],
};

function syncEffect(card, t) {
  if (t.font === 'qr') {
    $('.fx-size', card).hidden = true;
    $('.effect-label', card).textContent = 'Světlé';
    return;
  }
  const none = t.effect === 'none';
  $('[data-pick="effectColor"]', card).hidden = none;
  $('.fx-size', card).hidden = none;
  $('.effect-label', card).textContent = EFFECTS[t.effect] ?? 'Obrys';
  if (none) return;
  const [label, title, less, more] = FX_SIZE[t.effect];
  $('.fx-size-label', card).textContent = label;
  $('.fx-size', card).title = title;
  $('[data-es="-1"]', card).setAttribute('aria-label', less);
  $('[data-es="1"]', card).setAttribute('aria-label', more);
}

/** Zarovnání má smysl jen u nápisu na víc řádků. */
// Znaky, které jdou vložit tlačítkem (z klávesnice počítače se píšou špatně). Pixelové písmo je má
// a umí i emoji z mobilu: ❤️ nakreslí jako ♥, ⭐ jako ★, 🙂 jako ☺.
const SYMBOLS = [['♥', 'srdce'], ['★', 'hvězdu'], ['☺', 'smajlík'], ['♫', 'noty'], ['✓', 'fajfku'], ['→', 'šipku']];

/** Vloží znak tam, kde byl kurzor (nebo místo označeného textu), a vrátí kurzor za něj. */
function insertSymbol(area, sym) {
  if (!area?.isConnected) return;
  const { selectionStart: a, selectionEnd: b } = area;
  if (area.value.length - (b - a) + sym.length > area.maxLength) return;
  area.setRangeText(sym, a, b, 'end');
  area.focus();
  area.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Znak pixelového písma jako SVG v barvě textu: v nabídce je vidět přesně to, co bude na mapě. */
function glyphSvg(ch, size = 28) {
  const g = glyph(ch);
  const w = Math.max(7, g.w);
  const d = g.px.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('');
  return `<svg viewBox="0 0 ${w} 7" width="${Math.round((size * w) / 7)}" height="${size}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
}

// Další znaky: nabídka s náhledem v pixelovém písmu, vkládá se do nápisu, ze kterého se otevřela
let symbolArea = null;
function openSymbols(area) {
  const grid = $('#symbol-grid');
  if (!grid.childElementCount) {
    grid.innerHTML = SYMBOL_GROUPS.map(([title, list]) => `<h4 class="symbol-group">${title}</h4><div class="symbol-list">${
      list.map(([ch, name]) => `<button type="button" class="symbol-btn" data-ch="${ch}" title="Vložit: ${name}">${glyphSvg(ch)}<span>${name}</span></button>`).join('')
    }</div>`).join('');
  }
  symbolArea = area;
  $('#symbol-dialog').showModal();
}
$('#symbol-grid').addEventListener('click', (e) => {
  const ch = e.target.closest('[data-ch]')?.dataset.ch;
  if (!ch) return;
  $('#symbol-dialog').close();
  insertSymbol(symbolArea, ch);
});
$('#symbol-dialog [data-close]').addEventListener('click', () => $('#symbol-dialog').close());
$('#symbol-dialog').addEventListener('close', () => {
  // zavřeno bez výběru: zpátky do nápisu, ať jde psát dál
  if (symbolArea?.isConnected && document.activeElement !== symbolArea) symbolArea.focus({ preventScroll: true });
});

/** Relativní jas barvy (0–1) pro porovnání kontrastu. */
function luminance([r, g, b]) {
  const ch = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/** Co říct pod QR kódem: co do něj napsat, jestli ho telefon přečte, jak je velký. */
function qrHint(t) {
  if (!t.text.trim()) return ['Napiš odkaz (třeba na Discord nebo webovou mapu serveru) nebo krátký text. Telefon ho z mapy ve hře přečte fotoaparátem.', false];
  const q = qrOf(t.text);
  if (!q) return ['Tolik textu se do QR kódu nevejde, zkrať ho.', true];
  const dark = luminance(colorOfByte(inMode(t.color)).rgb), light = luminance(colorOfByte(inMode(t.effectColor)).rgb);
  if (dark >= light) return ['Tmavé čtverečky jsou světlejší než pozadí, takový kód některé telefony nepřečtou. Prohoď barvy.', true];
  if ((light + 0.05) / (dark + 0.05) < 3) return ['Barvy jsou si moc podobné, telefon kód nemusí přečíst. Vyber tmavší a světlejší.', true];
  const px = (q.size + 2 * QR_QUIET) * t.size;
  const small = t.size === 1 ? ' Čtverečky po bodu jsou drobné: telefon kód přečte, když bude mapa na obrazovce velká (třeba v ruce).' : '';
  return [`Na mapě zabere ${px} × ${px} bodů i se světlým okrajem (${q.size} × ${q.size} čtverečků), přečte se, i když bude až ${QR_RECOVERY[q.ecl]} % kódu zakryto.${small}`, Boolean(small)];
}

function syncMissing(card, t) {
  const p = $('.text-warn', card);
  if (t.font === 'qr') {
    const [msg, warn] = qrHint(t);
    p.hidden = false;
    p.textContent = msg;
    p.classList.toggle('warn', warn);
    return;
  }
  const miss = t.font === 'pixel' ? missingChars(t.text) : [];
  p.hidden = !miss.length;
  if (miss.length) {
    p.textContent = miss.length === 1
      ? `Pixelové písmo nemá znak ${miss[0]}, na mapě z něj bude otazník.`
      : `Pixelové písmo nemá znaky ${miss.slice(0, 8).join(' ')}${miss.length > 8 ? ' …' : ''}, na mapě z nich budou otazníky.`;
  }
}

function syncAlign(card, t) {
  $('.align-row', card).hidden = t.font === 'qr' || !t.text.includes('\n');
  $$('[data-align]', card).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.align === t.align)));
}

function syncLayer(i) {
  const b = $('#text-layers').children[i];
  if (!b) return;
  const t = state.texts[i];
  const text = t.text.trim().replace(/\s+/g, ' ');
  b.textContent = t.font === 'qr' ? `QR · ${text}` : text || 'Bez textu';
  b.title = b.textContent;
  b.setAttribute('aria-label', `Upravit nápis ${i + 1} – ${b.textContent}`);
}

function renderTextCards() {
  $('#texts').replaceChildren(...state.texts.map(textCard));
  $('#text-count').textContent = state.texts.length || '';
  const layers = $('#text-layers');
  layers.hidden = state.texts.length < 2;
  layers.replaceChildren();
  if (!layers.hidden) state.texts.forEach((t, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn small';
    b.setAttribute('aria-pressed', String(i === selected));
    b.addEventListener('click', () => editText(i));
    layers.append(b);
    syncLayer(i);
  });
  syncFit();
  // nad limit by se nápisy po uložení ztratily: přidat a kopírovat jde, jen dokud je místo
  const full = state.texts.length >= MAX_TEXTS;
  $('#add-text').disabled = full;
  $('#add-qr').disabled = full;
  $('#add-text').textContent = full ? `Víc nápisů se nevejde (nejvýš ${MAX_TEXTS})` : '+ Přidat nápis';
  for (const b of $$('#texts [data-act="copy"]')) b.disabled = full;
}

/** Je místo na další nápis? Když ne, řekne proč. */
function roomForText() {
  if (state.texts.length < MAX_TEXTS) return true;
  toast(`Víc než ${MAX_TEXTS} nápisů se nevejde. Nejdřív nějaký smaž.`, { error: true });
  return false;
}

// ---------- nápis, který se na mapu nevejde ----------
// Dlouhé jméno v šabloně uteče přes okraj a kus se uřízne. Pod textem se ukáže upozornění
// a oprava jedním klepnutím: menší písmo, dva řádky, nebo posun zpátky na mapu.

/** Kam nápis sahá i s obrysem, stínem nebo podkladem (x1, y1 už za ním). */
function reachOf(t, ext) {
  if (t.font === 'qr') {
    const q = textPad(t);
    return { x0: ext.x0 - q, y0: ext.y0 - q, x1: ext.x1 + q, y1: ext.y1 + q };
  }
  const s = t.effectSize ?? 1;
  const b = Math.max(1, s) + 1;
  const [l, r, u, d] = t.effect === 'outline' ? [s, s, s, s] : t.effect === 'shadow' ? [0, s, 0, s] : t.effect === 'box' ? [b, b, b, b] : [0, 0, 0, 0];
  return { x0: ext.x0 - l, y0: ext.y0 - u, x1: ext.x1 + r, y1: ext.y1 + d };
}

/** null = vejde se; jinak kind: wide (širší než mapy), tall (vyšší), out (vešel by se, ale je mimo). */
function fitIssue(t, ext, W, H) {
  if (!t || !ext) return null;
  const e = reachOf(t, ext);
  if (e.x1 - e.x0 > W) return { kind: 'wide', e };
  if (e.y1 - e.y0 > H) return { kind: 'tall', e };
  if (e.x0 < 0 || e.y0 < 0 || e.x1 > W || e.y1 > H) return { kind: 'out', e };
  return null;
}

function selectedCut() {
  return selected >= 0 && result ? fitIssue(state.texts[selected], result.exts?.[selected], result.W, result.H) : null;
}

/** Nejdelší řádek rozdělí v mezeře nejblíž půlce; bez mezery vrátí text, jak byl. */
function wrapMiddle(text) {
  const lines = text.split('\n');
  let li = 0;
  lines.forEach((l, i) => { if (l.trim().length > lines[li].trim().length) li = i; });
  const line = lines[li].trim();
  let best = -1;
  for (let i = 1; i < line.length - 1; i++) {
    if (line[i] === ' ' && line[i - 1] !== ' ' && (best < 0 || Math.abs(i - line.length / 2) < Math.abs(best - line.length / 2))) best = i;
  }
  if (best < 0) return text;
  lines.splice(li, 1, line.slice(0, best).trimEnd(), line.slice(best + 1).trimStart());
  return lines.join('\n');
}

/** Překrývá se obdélník e (i s okraji) s některým nápisem kromě nápisu skip? */
function clashes(e, skip) {
  return state.texts.some((o, j) => {
    const oe = j !== skip && result?.exts?.[j];
    if (!oe) return false;
    const r = reachOf(o, oe);
    return r.x0 < e.x1 && r.x1 > e.x0 && r.y0 < e.y1 && r.y1 > e.y0;
  });
}

/**
 * Kopie nápisu i: pod něj, nad něj, vpravo nebo vlevo, kam se celá vejde i s okrajem a nic nepřekryje
 * (QR kód přes jiný by oba pokazil). Když takové místo není, pod původní nebo nad něj jako dřív.
 */
function copySpot(t, i) {
  const ext = result?.exts?.[i];
  if (!ext) return { ...t, y: Math.min(0.95, t.y + 0.12) };
  const { W, H } = result;
  const e = reachOf(t, ext);
  const w = e.x1 - e.x0 + 2, h = e.y1 - e.y0 + 2;
  for (const [dx, dy] of [[0, h], [0, -h], [w, 0], [-w, 0]]) {
    const c = { x0: e.x0 + dx, y0: e.y0 + dy, x1: e.x1 + dx, y1: e.y1 + dy };
    if (c.x0 < 0 || c.y0 < 0 || c.x1 > W || c.y1 > H || clashes(c, -1)) continue;
    return { ...t, x: t.x + dx / W, y: t.y + dy / H };
  }
  const dy = h / H;
  return { ...t, y: t.y + dy <= 0.95 ? t.y + dy : Math.max(0.05, t.y - dy) };
}

/** Nápis i na dva řádky: kopie posunutá na mapu, jen když se tak vejde a nepřekryje jiný nápis. */
function wrapped(t, i, W, H) {
  const text = wrapMiddle(t.text);
  if (text === t.text) return null;
  const w = { ...t, text };
  moveInside(w, W, H);
  const ext = textMask(w, W, H)?.ext;
  if (!ext || fitIssue(w, ext, W, H)) return null;
  return clashes(reachOf(w, ext), i) ? null : w;
}

/** Posune nápis, ať je celý na mapě (když se tam rozměrem vejde). */
function moveInside(t, W, H) {
  const ext = textMask(t, W, H)?.ext;
  if (!ext) return;
  const e = reachOf(t, ext);
  if (e.x1 - e.x0 <= W) t.x += (e.x0 < 0 ? -e.x0 : e.x1 > W ? W - e.x1 : 0) / W;
  if (e.y1 - e.y0 <= H) t.y += (e.y0 < 0 ? -e.y0 : e.y1 > H ? H - e.y1 : 0) / H;
}

/** Největší menší písmo, se kterým se nápis na mapu vejde (nejvýš na nejmenší písmo). */
function fitSize(t, W, H) {
  const f = FONTS[t.font];
  const fits = (s) => {
    const ext = textMask({ ...t, size: s }, W, H)?.ext;
    if (!ext) return true;
    const e = reachOf({ ...t, size: s }, ext);
    return e.x1 - e.x0 <= W && e.y1 - e.y0 <= H;
  };
  const ext = textMask(t, W, H)?.ext;
  if (!ext) return;
  const e = reachOf(t, ext);
  const padX = (e.x1 - e.x0) - (ext.x1 - ext.x0), padY = (e.y1 - e.y0) - (ext.y1 - ext.y0);
  // písmena rostou s velikostí skoro přesně úměrně: odhad, pak po kroku dolů, dokud se nevejde
  const k = Math.min((W - padX) / Math.max(1, ext.x1 - ext.x0), (H - padY) / Math.max(1, ext.y1 - ext.y0));
  let s = Math.max(f.min, Math.min(t.size - 1, Math.floor(t.size * k)));
  while (s > f.min && !fits(s)) s--;
  t.size = s;
}

function syncFit() {
  if (!result?.exts) return;
  const many = state.columns * state.rows > 1;
  const map = many ? 'mapy' : 'mapa';
  $$('.text-card').forEach((card) => {
    const i = Number(card.dataset.i);
    const t = state.texts[i];
    const issue = fitIssue(t, result.exts[i], result.W, result.H);
    const box = $('.text-fit', card);
    const e = issue?.e;
    const gone = Boolean(e) && (e.x1 <= 0 || e.y1 <= 0 || e.x0 >= result.W || e.y0 >= result.H);
    const key = issue ? JSON.stringify([issue.kind, gone, t.size, t.font, t.text, map, result.exts]) : ''; // i ostatní nápisy (zalomení je nesmí překrýt)
    if (box.dataset.k === key) return;
    box.dataset.k = key;
    box.hidden = !issue;
    $('#text-layers').children[i]?.classList.toggle('cut', Boolean(issue));
    const live = $('.fit-live', card);
    if (!issue) { live.textContent = ''; return; }
    const canShrink = issue.kind !== 'out' && t.size > FONTS[t.font].min;
    const qr = t.font === 'qr';
    const canWrap = !qr && issue.kind === 'wide' && Boolean(wrapped(t, i, result.W, result.H));
    $('[data-act="fit-size"]', box).hidden = !canShrink;
    $('[data-act="fit-wrap"]', box).hidden = !canWrap;
    $('[data-act="fit-move"]', box).hidden = issue.kind !== 'out';
    // když už opravit nejde (nejmenší písmo, bez mezery), aspoň co s tím
    const stuck = issue.kind !== 'out' && !canShrink && !canWrap;
    const onto = many ? 'mapy' : 'mapu';
    const msg = qr ? (gone ? `QR kód je celý mimo ${onto}, nebude vidět.`
      : issue.kind === 'out' ? `Kus QR kódu je mimo ${onto} a uřízne se, telefon ho pak nepřečte.`
        : `QR kód se na ${onto} nevejde, kraje se uříznou a telefon ho nepřečte.${stuck ? ' Zkrať text, nebo přidej mapy v části Velikost.' : ''}`)
      : issue.kind === 'wide' ? `Nápis je širší než ${map}, kraje se uříznou.${stuck ? ' Zkrať ho, nebo přidej mapu na šířku v části Velikost.' : ''}`
      : issue.kind === 'tall' ? `Nápis je vyšší než ${map}, kus se uřízne.${stuck ? ' Zkrať ho, nebo přidej mapu na výšku v části Velikost.' : ''}`
        : gone ? `Nápis je celý mimo ${many ? 'mapy' : 'mapu'}, nebude vidět.` : `Kus nápisu je mimo ${many ? 'mapy' : 'mapu'} a uřízne se.`;
    $('p', box).textContent = msg;
    // čtečka obrazovky upozornění přečte z trvalé oblasti (ve skrytém bloku by ho minula), stejné ne při každém písmenu znovu
    if (live.textContent !== msg) live.textContent = msg;
  });
  const rect = $('#overlay .sel');
  if (rect) rect.classList.toggle('cut', Boolean(selectedCut()));
}

const cardIndex = (e) => Number(e.target.closest('.text-card')?.dataset.i ?? -1);

$('#texts').addEventListener('focusin', (e) => {
  const i = cardIndex(e);
  if (i >= 0 && i !== selected) select(i);
});

$('#texts').addEventListener('input', (e) => {
  const i = cardIndex(e);
  const t = state.texts[i];
  const k = e.target.dataset.k;
  if (!t || !k) return;
  if (k === 'text') {
    t.text = e.target.value;
    syncLayer(i);
    syncAlign(e.target.closest('.text-card'), t);
    syncMissing(e.target.closest('.text-card'), t);
  }
  if (k === 'size') {
    t.size = Number(e.target.value);
    showSize(e.target, t);
    if (t.font === 'qr') syncMissing(e.target.closest('.text-card'), t);
  }
  requestRender();
  changed();
});

$('#texts').addEventListener('change', (e) => {
  const i = cardIndex(e);
  const t = state.texts[i];
  const k = e.target.dataset.k;
  if (!t || !k) return;
  if (k === 'font') {
    const was = t.font;
    t.font = e.target.value;
    if ((was === 'pixel') !== (t.font === 'pixel')) {
      const f = FONTS[t.font];
      t.size = Math.min(f.max, Math.max(f.min, t.font === 'pixel' ? Math.round(t.size / 10) : t.size * 10));
    }
    const range = e.target.closest('.text-card').querySelector('[data-k="size"]');
    range.min = FONTS[t.font].min;
    range.max = FONTS[t.font].max;
    range.value = t.size;
    showSize(range, t);
    syncMissing(e.target.closest('.text-card'), t);
  }
  if (k === 'effect') {
    t.effect = e.target.value;
    syncEffect(e.target.closest('.text-card'), t);
  }
  requestRender();
  changed();
});

$('#texts').addEventListener('click', (e) => {
  const i = cardIndex(e);
  const t = state.texts[i];
  if (!t) return;
  const pick = e.target.closest('[data-pick]')?.dataset.pick;
  const act = e.target.closest('[data-act]')?.dataset.act;
  const es = e.target.closest('[data-es]')?.dataset.es;
  const align = e.target.closest('[data-align]')?.dataset.align;
  const sym = e.target.closest('[data-sym]')?.dataset.sym;
  if (sym) {
    insertSymbol($('textarea', e.target.closest('.text-card')), sym);
  } else if (act === 'symbols') {
    openSymbols($('textarea', e.target.closest('.text-card')));
  } else if (align) {
    t.align = align;
    syncAlign(e.target.closest('.text-card'), t);
    requestRender();
    changed();
  } else if (pick) {
    const was = t[pick];
    const wasFill = t.fill, wasColor2 = t.color2;
    const letters = pick === 'color';
    const qr = t.font === 'qr';
    const title = qr ? (letters ? 'Barva tmavých čtverečků' : 'Barva světlých čtverečků a okraje')
      : letters ? 'Barva písmen' : { box: 'Barva podkladu', shadow: 'Barva stínu' }[t.effect] ?? 'Barva obrysu';
    // písmena můžou být i duhová; barva zůstane schovaná pro návrat z duhy
    const set = (b) => {
      if (b === RAINBOW) { t[pick] = was; t.color2 = wasColor2; t.fill = RAINBOW; }
      else if (b?.grad) { [t.color, t.color2] = b.grad; t.fill = GRADIENT; }
      else { t[pick] = b; t.color2 = wasColor2; if (letters) t.fill = 'color'; }
    };
    const now = !letters ? was : t.fill === RAINBOW ? RAINBOW : t.fill === GRADIENT ? { grad: [t.color, t.color2] } : was;
    pickColor(title, now, (b) => {
      set(b);
      renderTextCards();
      requestRender();
      changed();
    }, { rainbow: letters && !qr, gradients: letters && !qr, preview: (b) => { if (b === null) { t[pick] = was; t.fill = wasFill; t.color2 = wasColor2; } else set(b); requestRender(); } });
  } else if (es) {
    t.effectSize = Math.min(6, Math.max(1, t.effectSize + Number(es)));
    e.target.closest('.stepper').querySelector('output').textContent = String(t.effectSize);
    requestRender();
    changed();
  } else if (act === 'hcenter' || act === 'vcenter') {
    t[act === 'hcenter' ? 'x' : 'y'] = 0.5;
    requestRender();
    changed();
  } else if (act === 'fit-size' || act === 'fit-wrap' || act === 'fit-move') {
    if (!result) return;
    const card = e.target.closest('.text-card');
    const { W, H } = result;
    if (act === 'fit-size') {
      fitSize(t, W, H);
      const range = $('[data-k="size"]', card);
      range.value = t.size;
      showSize(range, t);
    } else if (act === 'fit-wrap') {
      const w = wrapped(t, i, W, H);
      if (!w) return;
      Object.assign(t, { text: w.text, x: w.x, y: w.y });
      $('textarea', card).value = t.text;
      syncLayer(i);
      syncAlign(card, t);
    }
    moveInside(t, W, H); // menší nebo zalomený nápis se může vejít, jen když se posune
    select(i);
    requestRender();
    changed();
    // z klávesnice: tlačítko zmizí s upozorněním, fokus zpátky do textu (na telefonu ne, otevřela by se klávesnice)
    if (e.detail === 0) $('textarea', card)?.focus({ preventScroll: true });
  } else if (act === 'copy') {
    if (!roomForText()) return;
    state.texts.splice(i + 1, 0, copySpot(t, i));
    selected = i + 1;
    renderTextCards();
    requestRender();
    changed();
    const area = $(`.text-card[data-i="${selected}"] textarea`);
    area?.focus();
    area?.select();
  } else if (act === 'remove') {
    state.texts.splice(i, 1);
    selected = -1;
    renderTextCards();
    requestRender();
    changed();
  }
});

$('#add-qr').addEventListener('click', () => {
  if (!roomForText()) return;
  state.texts.push(newQr());
  selected = state.texts.length - 1;
  renderTextCards();
  requestRender();
  changed();
  $(`.text-card[data-i="${selected}"] textarea`)?.focus();
});

$('#add-text').addEventListener('click', () => {
  if (!roomForText()) return;
  state.texts.push(newText());
  selected = state.texts.length - 1;
  renderTextCards();
  requestRender();
  changed();
  const area = $(`.text-card[data-i="${selected}"] textarea`);
  area?.focus();
  area?.select();
});

// ---------- výběr barvy ----------
/**
 * Výběr barvy z mřížky. preview(byte) = barva jen na zkoušku (najetí myší, šipky), preview(null) = zpátky
 * na původní; v náhledu je tak hned vidět, jak barva vyjde, a bez kliknutí se nic nezmění.
 */
function pickColor(title, current, onPick, { transparent = false, rainbow = false, gradients = false, preview = null } = {}) {
  const dlg = $('#picker');
  const grid = $('#picker-grid');
  const hover = $('#picker-hover');
  let opening = true; // první zaměření při otevření není zkouška
  let tried = false;
  let picked = false;
  const tryOn = (byte) => {
    if (!preview || opening) return;
    tried = true;
    preview(byte);
  };
  const choose = (byte) => {
    picked = true;
    grid.onpointerleave = null; // zavřením mřížka zmizí zpod myši a odchod by barvu vrátil
    dlg.close();
    onPick(byte);
  };
  grid.onpointerleave = (e) => { if (tried && !picked && e.pointerType === 'mouse') { tried = false; preview(null); } };
  dlg.addEventListener('close', () => {
    grid.onpointerleave = null;
    if (tried && !picked) preview(null);
  }, { once: true });
  $('#picker-title').textContent = title;
  const shades = [3, 0, 1, 2].filter((s) => PALETTE_MODES[state.mode].shades.includes(s));
  const cur = current === RAINBOW || current?.grad ? current : current < 0 ? -1 : inMode(current);
  grid.replaceChildren();
  if (transparent) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'none';
    b.textContent = 'Průhledná';
    if (cur < 0) b.classList.add('on');
    const show = (test) => { hover.textContent = 'Průhledná: v rámečku prosvitne jeho hnědé pozadí, v neviditelném rámečku zeď.'; if (test) tryOn(-1); };
    b.addEventListener('pointerenter', (e) => show(e.pointerType === 'mouse'));
    b.addEventListener('focus', () => show(true));
    b.addEventListener('click', () => choose(-1));
    grid.append(b);
  }
  if (rainbow) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'none rainbow';
    const strip = document.createElement('span');
    strip.className = 'rainbow-strip';
    strip.setAttribute('aria-hidden', 'true');
    strip.style.background = rainbowCss();
    b.append(strip, 'Duha: každé písmeno jinou barvou');
    if (cur === RAINBOW) b.classList.add('on');
    const show = (test) => { hover.textContent = 'Duha: písmena se střídají v barvách červená, oranžová, žlutá, zelená, modrá a fialová.'; if (test) tryOn(RAINBOW); };
    b.addEventListener('pointerenter', (e) => show(e.pointerType === 'mouse'));
    b.addEventListener('focus', () => show(true));
    b.addEventListener('click', () => choose(RAINBOW));
    grid.append(b);
  }
  if (gradients) {
    for (const [name, stops] of GRADIENTS) {
      const top = stops[0], bottom = stops.at(-1);
      const g = document.createElement('button');
      g.type = 'button';
      g.className = 'grad';
      g.setAttribute('aria-label', `Přechod ${name}`);
      const sw = document.createElement('span');
      sw.className = 'grad-strip';
      sw.setAttribute('aria-hidden', 'true');
      sw.style.background = gradientCss(top, bottom);
      g.append(sw, name);
      if (cur?.grad && gradientName(...cur.grad) === name) g.classList.add('on');
      const value = { grad: [top, bottom] };
      const show = (test) => {
        hover.textContent = `Přechod ${name} shora dolů: ${bandNames(top, bottom)}`;
        if (test) tryOn(value);
      };
      g.addEventListener('pointerenter', (e) => show(e.pointerType === 'mouse'));
      g.addEventListener('focus', () => show(true));
      g.addEventListener('click', () => choose(value));
      grid.append(g);
    }
    // vlastní přechod: barvu nahoře a dole vybere dítě samo, mezistupně se doplní z palety
    const own = cur?.grad && !gradientName(...cur.grad) ? cur.grad : null;
    const o = document.createElement('button');
    o.type = 'button';
    o.className = 'none own-grad';
    if (own) {
      const strip = document.createElement('span');
      strip.className = 'rainbow-strip';
      strip.setAttribute('aria-hidden', 'true');
      strip.style.background = gradientCss(...own, '90deg');
      o.append(strip);
      o.classList.add('on');
    }
    o.append(own ? 'Vlastní přechod: jiné barvy…' : 'Vlastní přechod ze dvou barev…');
    const show = () => {
      hover.textContent = own ? `Vlastní přechod shora dolů: ${bandNames(...own)}. ${TOUCH ? 'Klepnutím' : 'Kliknutím'} vybereš jiné barvy.` : 'Vybereš barvu nahoře, pak dole a mezi ně se doplní barvy palety.';
    };
    o.addEventListener('pointerenter', show);
    o.addEventListener('focus', show);
    o.addEventListener('click', () => {
      // začne z barev současného přechodu, nebo z vybrané barvy
      const start = cur?.grad ?? (typeof cur === 'number' && cur >= 0 ? [cur, cur] : null);
      dlg.addEventListener('close', () => ownGradient(start, onPick, preview), { once: true });
      dlg.close();
    });
    grid.append(o);
  }
  for (const [id] of BASE_COLORS) {
    if (!setAllows(state.blockset, id)) continue; // sada bloků tuhle barvu vynechává
    for (const sh of shades) {
      const c = colorOfByte(id * 4 + sh);
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = `rgb(${c.rgb.join(' ')})`;
      const label = `${c.name}, ${SHADE_NAMES[sh]}`;
      b.setAttribute('aria-label', label);
      if (c.byte === cur) b.classList.add('on');
      // zkouší se myší a šipkami; prstem by se barvy střídaly už při posouvání mřížky
      const show = (test) => { hover.textContent = `${label} · blok ${blockOf(c.id)}`; if (test) tryOn(c.byte); };
      b.addEventListener('pointerenter', (e) => show(e.pointerType === 'mouse'));
      b.addEventListener('focus', () => show(true));
      b.addEventListener('click', () => choose(c.byte));
      grid.append(b);
    }
  }
  hover.textContent = ' ';
  dlg.showModal();
  (grid.querySelector('.on') ?? grid.firstElementChild)?.focus();
  opening = false;
}

/**
 * Vlastní přechod ve dvou krocích: barva nahoře, pak dole. Myší se přechod zkouší rovnou v náhledu
 * (v prvním kroku se zbytkem původního přechodu), zavření bez výběru vrátí původní stav.
 */
function ownGradient(start, onPick, preview) {
  const [top0, bottom0] = start ?? [];
  let dirty = false, done = false;
  const pv = preview && ((v) => { dirty = v !== null; preview(v); });
  pickColor('Vlastní přechod 1/2: barva nahoře', top0 ?? -1, (top) => {
    $('#picker').addEventListener('close', () => {
      pickColor('Vlastní přechod 2/2: barva dole', bottom0 ?? top, (bottom) => {
        done = true;
        onPick({ grad: [top, bottom] });
      }, { preview: pv && ((b) => pv(b === null ? null : { grad: [top, b] })) });
      $('#picker').addEventListener('close', () => { if (!done && dirty) pv(null); }, { once: true });
    }, { once: true });
  }, { preview: pv && ((b) => pv(b === null ? null : { grad: [b, bottom0 ?? b] })) });
}

// šipky v mřížce barev: vlevo a vpravo o políčko, nahoru a dolů na nejbližší políčko v sousední řadě
$('#picker-grid').addEventListener('keydown', (e) => {
  const dir = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2, Home: -3, End: 3 }[e.key];
  if (!dir) return;
  const items = [...e.currentTarget.children];
  const i = items.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  let next;
  if (dir === -1 || dir === 1) next = items[i + dir];
  else if (dir === -3 || dir === 3) next = dir < 0 ? items[0] : items[items.length - 1];
  else {
    const cur = items[i].getBoundingClientRect();
    const cx = cur.left + cur.width / 2;
    const rows = items.filter((b) => {
      const r = b.getBoundingClientRect();
      return dir > 0 ? r.top > cur.top + cur.height / 2 : r.bottom < cur.bottom - cur.height / 2;
    });
    if (rows.length) {
      const tops = rows.map((b) => b.getBoundingClientRect().top);
      const rowTop = dir > 0 ? Math.min(...tops) : Math.max(...tops);
      const mid = (b) => { const r = b.getBoundingClientRect(); return r.left + r.width / 2; };
      next = rows
        .filter((b) => Math.abs(b.getBoundingClientRect().top - rowTop) < 2)
        .sort((a, b) => Math.abs(mid(a) - cx) - Math.abs(mid(b) - cx))[0];
    }
  }
  next?.focus();
  next?.scrollIntoView({ block: 'nearest' });
});

// ---------- předmět ve hře ----------
function loreLines() {
  return state.item.lore.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 6).map((l) => l.slice(0, 60));
}

function renderTooltip() {
  const el = $('#tooltip-preview');
  const line = (text, color, cls) => {
    const d = document.createElement('div');
    d.textContent = text;
    d.style.color = color;
    if (cls) d.className = cls;
    return d;
  };
  const n = state.columns * state.rows;
  // bez vlastního názvu nástroj jméno nenastaví, ve hře zůstane obyčejná bílá „Mapa“
  const name = state.item.name.trim();
  const parts = [line(name || 'Mapa', name ? TEXT_COLORS[state.item.nameColor] : TEXT_COLORS.white, 'name')];
  for (const l of loreLines()) parts.push(line(l, TEXT_COLORS.gray));
  if (n > 1) parts.push(line(`Díl 1/${n} · řádek 1, sloupec 1`, TEXT_COLORS.dark_gray));
  el.replaceChildren(...parts);
}

$('#item-name').addEventListener('input', (e) => { state.item.name = e.target.value; renderTooltip(); changed(); });
$('#item-color').addEventListener('change', (e) => { state.item.nameColor = e.target.value; renderTooltip(); changed(); });
$('#item-lore').addEventListener('input', (e) => { state.item.lore = e.target.value; renderTooltip(); changed(); });
$('#player').addEventListener('input', (e) => { state.player = e.target.value.trim(); changed(); updatePlayerWarn(); });

/** Jméno, které ve hře být nemůže: správce by mapy nedal nikomu. Jen upozornění, opravit jde i později. */
function playerWarn(name) {
  if (!name) return '';
  if (/[^\x20-\x7e]/.test(name)) return 'Jméno ve hře nemá háčky ani čárky. Zkontroluj ho, třeba Tomas místo Tomáš.';
  if (/\s/.test(name)) return 'Jméno ve hře nemá mezery. Hráč z Bedrocku je má na serveru nahrazené podtržítkem (Tom_123).';
  const bare = name.replace(/^\./, ''); // hráči z Bedrocku mívají na serveru tečku na začátku
  if (/[^A-Za-z0-9_]/.test(bare)) return 'Jméno ve hře má jen písmena bez háčků, číslice a podtržítko.';
  if (bare.length < 3 || bare.length > 16) return 'Jméno ve hře má 3 až 16 znaků.';
  return '';
}
function updatePlayerWarn() {
  const msg = playerWarn(state.player);
  $('#player-warn').textContent = msg;
  $('#player-warn').hidden = !msg;
}

// ---------- použité barvy ----------
const fmtN = (n) => n.toLocaleString('cs-CZ');

/** 1234 -> „19 × 64 + 18“ */
function stacks(n) {
  const full = Math.floor(n / 64), rest = n % 64;
  if (!full) return `${rest} ks`;
  return rest ? `${fmtN(full)} × 64 + ${rest}` : `${fmtN(full)} × 64`;
}

function setHighlight(byte) {
  if (highlight === byte) return;
  highlight = byte;
  drawView();
}

// ---------- bloky pro barvy: hráč si může vybrat jiný blok se stejnou barvou na mapě (platí pro všechny mapy) ----------
const PICK_KEY = 'mapart-bloky';
const blockPick = (() => {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(PICK_KEY)); } catch { /* soukromé okno */ }
  const out = new Map();
  if (v && typeof v === 'object') for (const [id, b] of Object.entries(v)) if (blockChoices(Number(id)).includes(b)) out.set(Number(id), b);
  return out;
})();
// výchozí blok barvy; u sady Jen vlna a koberce se bílá staví z vlny, ne ze sněhu
const defaultBlock = (id) => (state.blockset === 'wool' && id === 8 ? 'white_wool' : blockChoices(id)[0]);
const blockOf = (id) => blockPick.get(id) ?? defaultBlock(id);
const blockCs = (name) => BLOCK_NAMES[name] ?? name;
function setBlock(id, name) {
  if (name === defaultBlock(id)) blockPick.delete(id);
  else blockPick.set(id, name);
  try { localStorage.setItem(PICK_KEY, JSON.stringify(Object.fromEntries(blockPick))); } catch { /* jen teď */ }
}
/** Na co si dát pozor u bloku (soubor stavby to vyřeší sám, při stavbě ručně je to potřeba vědět). */
function blockNote(name) {
  const lower = (n) => blockCs(n).toLowerCase();
  const solid = solidInstead(name);
  if (name.endsWith('_carpet')) return `Koberec potřebuje pod sebou blok (soubor stavby ho tam dá) a vedle vody ho nahradí ${lower(solid)}, voda by koberec spláchla.`;
  if (name === 'glow_lichen') return `Lišejník potřebuje pod sebou blok (soubor stavby ho tam dá) a vedle vody ho nahradí ${lower(solid)}, voda by lišejník spláchla.`;
  if (name === 'cobweb') return `Vedle vody bude místo pavučiny ${lower(solid)}, voda by pavučinu spláchla. Pavučinu dostaneš nůžkami nebo mečem s Něžným dotekem.`;
  if (needsSupport(name)) return `${blockCs(name)} padá: soubor stavby pod něj dá podpěru, při stavbě ručně pod něj nejdřív něco polož.`;
  if (name === 'grass_block' || name === 'crimson_nylium' || name === 'warped_nylium' || name === 'podzol' || name === 'mycelium') return 'Vytěžíš ho jen nástrojem s Něžným dotekem.';
  return '';
}

const recolorOf = (byte) => state.recolor.find(([from]) => from === byte)?.[1];
const colorName = (byte) => { const c = colorOfByte(byte); return `${c.name}, ${SHADE_NAMES[c.shade]}`; };

/** Tlačítko pod zkráceným seznamem barev. */
function moreRow(n) {
  const li = document.createElement('li');
  li.className = 'list-more';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn small';
  b.dataset.listMore = '';
  b.textContent = `${n === 1 ? 'Ukázat ještě 1 barvu' : n < 5 ? `Ukázat další ${n} barvy` : `Ukázat dalších ${n} barev`} (méně použité)`;
  li.append(b);
  return li;
}

function colorRow(byte, n, left = n) {
  const c = colorOfByte(byte);
  const off = state.exclude.includes(byte);
  const to = recolorOf(byte);
  const open = listOpen === byte;
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'color-row';
  b.classList.toggle('gone', off || (to !== undefined && !left)); // část bodů může zůstat (pozadí, nápisy…)
  b.dataset.byte = String(byte);
  b.setAttribute('aria-expanded', String(open));
  b.title = open ? 'Zavřít' : 'Ukázat v obrázku, vyřadit nebo nahradit jinou';
  const sw = document.createElement('span');
  sw.className = 'swatch';
  sw.style.background = rgbCss(byte);
  b.append(sw);
  if (to !== undefined) {
    const arrow = document.createElement('span');
    arrow.className = 'to';
    arrow.textContent = '→';
    const sw2 = document.createElement('span');
    sw2.className = to < 0 ? 'swatch none' : 'swatch';
    if (to >= 0) sw2.style.background = rgbCss(inMode(to));
    b.append(arrow, sw2);
  }
  const what = document.createElement('span');
  what.className = 'what';
  what.textContent = `${colorName(byte)} `;
  const small = document.createElement('small');
  small.textContent = blockOf(c.id);
  what.append(small);
  const count = document.createElement('span');
  count.className = 'n';
  count.textContent = n ? fmtN(n) : off ? 'vyřazená' : to !== undefined ? 'nahrazená' : '0';
  b.append(what, count);
  // čtečka by jinak spojila blok a počet do jednoho slova
  let fate = off ? 'vyřazená' : to === undefined ? '' : to < 0 ? 'nahrazená průhlednou' : `nahrazená barvou ${colorName(to)}`;
  if (to !== undefined && left) fate += `, ${fmtN(left)} ${plural(left, 'bod zůstal', 'body zůstaly', 'bodů zůstalo')} (pozadí, ohraničení, nápisy nebo ruční úpravy)`;
  const amount = `${fmtN(n)} ${plural(n, 'bod', 'body', 'bodů')}`;
  b.setAttribute('aria-label', `${colorName(byte)}, blok ${blockOf(c.id)}, ${fate && !n ? fate : fate ? `${amount}, ${fate}` : amount}`);
  li.append(b);
  if (open) {
    const bar = document.createElement('div');
    bar.className = 'row-actions';
    const act = (label, name, title) => {
      const a = document.createElement('button');
      a.type = 'button';
      a.className = 'btn small';
      a.dataset.colorAct = name;
      a.textContent = label;
      if (title) a.title = title;
      return a;
    };
    if (off) bar.append(act('Vrátit do obrázku', 'restore'));
    else if (to !== undefined) bar.append(act('Vrátit původní', 'restore'), act('Jiná barva…', 'replace'));
    else bar.append(act('Vyřadit', 'exclude', 'Obrázek si místo ní najde nejbližší jinou barvu'), act('Nahradit…', 'replace', 'Všechny body téhle barvy v obrázku dostanou barvu, kterou vybereš'));
    li.append(bar);
  }
  return li;
}

function colorAction(act, byte) {
  if (act === 'replace') {
    const was = state.recolor.map((r) => r.slice());
    const others = was.filter(([from]) => from !== byte);
    pickColor(`Nahradit: ${colorName(byte)}`, recolorOf(byte) ?? byte, (to) => {
      state.recolor = to === byte ? others : [...others, [byte, to]];
      requestRender();
      changed();
    }, { transparent: true, preview: (to) => { state.recolor = to === null || to === byte ? (to === null ? was : others) : [...others, [byte, to]]; requestRender(); } });
    return;
  }
  if (act === 'exclude') {
    state.exclude.push(byte);
    listOpen = -1;
  } else if (act === 'restore') {
    state.exclude = state.exclude.filter((b) => b !== byte);
    state.recolor = state.recolor.filter(([from]) => from !== byte);
  }
  setHighlight(listOpen);
  requestRender();
  changed();
}

/** Kolik bodů obrázku dostalo místo své barvy jinou (podle nahrazení), po barvách; null = nic. */
function replacedCounts() {
  const map = recolorMap(state);
  if (!map || !img || img.W !== result.W || img.H !== result.H) return null;
  const was = img.bytes, now = result.bytes, fixed = img.fixed;
  const out = new Int32Array(256);
  for (let i = 0; i < was.length; i++) {
    const f = was[i];
    if (map[f] !== f && now[i] === map[f] && !fixed?.[i]) out[f]++;
  }
  return out;
}

/** Bloky za všechny mapy od nejčastějšího ({ c, n }), kolik jich je celkem a kolik bodů má nejtmavší odstín. */
function blockData() {
  const byId = new Map();
  let total = 0, darkest = 0;
  for (const [byte, n] of blocksMap >= 0 ? tileCounts(blocksMap) : result.counts) {
    const c = colorOfByte(byte);
    byId.set(c.id, (byId.get(c.id) ?? 0) + n);
    total += n;
    if (c.shade === 3) darkest += n;
  }
  const items = [...byId].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ c: colorOfByte(id * 4 + 2), n }));
  return { items, total, darkest };
}

/** Kolik bodů má která barva na jedné mapě (index po řádcích, zleva nahoře). */
function tileCounts(i) {
  const cols = result.W / MAP;
  const x0 = (i % cols) * MAP, y0 = Math.floor(i / cols) * MAP;
  const counts = new Map();
  for (let y = y0; y < y0 + MAP; y++) {
    const off = y * result.W + x0;
    for (let x = 0; x < MAP; x++) {
      const b = result.bytes[off + x];
      if (b >= 4) counts.set(b, (counts.get(b) ?? 0) + 1);
    }
  }
  return counts;
}

/** Předložka před číslem podle výslovnosti: ze dvou, ze čtyř, ze šesti, z pěti, z osmi, ze dvaceti. */
const zNum = (n) => ([2, 3, 4, 6, 7, 12, 13, 14, 16, 17].includes(n) || (n >= 20 && n < 50) || (n >= 60 && n < 80) ? 'ze' : 'z');

/** „ (řada 1, sloupec 2)“, u jedné řady „ (2. zleva)“, u jednoho sloupce „ (2. shora)“. */
function mapWhere(i, cols, rows) {
  const c = i % cols, r = Math.floor(i / cols);
  if (rows === 1) return ` (${c + 1}. zleva)`;
  if (cols === 1) return ` (${r + 1}. shora)`;
  return ` (řada ${r + 1}, sloupec ${c + 1})`;
}

/** Výběr mapy u seznamu bloků: jen u víc map, po změně počtu map znovu. */
function syncBlocksMap() {
  const cols = result.W / MAP, rows = result.H / MAP, n = cols * rows;
  const sel = $('#blocks-map');
  sel.hidden = n < 2;
  if (sel.dataset.size !== `${cols}x${rows}`) {
    // jiný počet map: „mapa 2“ by mohla být jinde, výběr se vrátí na všechny
    sel.dataset.size = `${cols}x${rows}`;
    blocksMap = -1;
    const opts = [new Option(`Všechny mapy (${n})`, '-1')];
    for (let i = 0; i < n; i++) opts.push(new Option(`Mapa ${i + 1}${mapWhere(i, cols, rows)}`, String(i)));
    sel.replaceChildren(...opts);
  }
  sel.value = String(blocksMap);
}

/** Řada nad mapou: nad horními mapami se staví navíc, u ostatních je to spodní řada mapy nad nimi. */
function northNote(one, cols) {
  if (one && blocksMap >= cols) return `Odstín její první řady hra počítá podle spodní řady mapy ${blocksMap + 1 - cols} nad ní.`;
  return `Navíc jedna řada ${fmtN(MAP * (one ? 1 : cols))} bloků nad horním okrajem (na severu), podle ní hra počítá odstín první řady.`;
}

/** 34 560 -> „20 shulkerů“, 4 320 -> „2,5 shulkeru“; pod půl shulkeru prázdné. */
function shulkersText(n) {
  const s = Math.round((n / 1728) * 10) / 10;
  if (s < 0.5) return '';
  return Number.isInteger(s) ? `${s} ${plural(s, 'shulker', 'shulkery', 'shulkerů')}` : `${String(s).replace('.', ',')} shulkeru`;
}

function blockRows() {
  const { items, total, darkest } = blockData();
  if (blocksOpen >= 0 && !items.some(({ c }) => c.id === blocksOpen)) blocksOpen = -1;
  const rows = items.map(({ c, n }) => {
    const li = document.createElement('li');
    const choices = blockChoices(c.id), block = blockOf(c.id), open = blocksOpen === c.id;
    const row = document.createElement(choices.length > 1 ? 'button' : 'div');
    row.className = 'block-row';
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = rgbCss(c.byte);
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = `${block} `;
    const small = document.createElement('small');
    small.textContent = blockCs(block);
    what.append(small);
    const count = document.createElement('span');
    count.className = 'n';
    count.textContent = fmtN(n);
    const st = document.createElement('small');
    st.textContent = stacks(n);
    count.append(st);
    row.append(sw, what, count);
    if (choices.length > 1) {
      row.type = 'button';
      row.dataset.blockId = String(c.id);
      row.setAttribute('aria-expanded', String(open));
      row.title = open ? 'Zavřít' : `Vybrat jiný blok se stejnou barvou (${choices.length - 1} ${plural(choices.length - 1, 'další', 'další', 'dalších')})`;
      row.setAttribute('aria-label', `${block}, ${blockCs(block)}, ${fmtN(n)} ${plural(n, 'blok', 'bloky', 'bloků')}. Jde vybrat jiný blok se stejnou barvou.`);
      const more = document.createElement('span');
      more.className = 'more';
      more.setAttribute('aria-hidden', 'true');
      more.textContent = '⇄';
      row.append(more);
    }
    li.append(row);
    if (open) {
      const bar = document.createElement('div');
      bar.className = 'row-actions block-choices';
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', `Blok pro barvu ${c.name}`);
      for (const name of choices) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'block-choice';
        b.dataset.blockPick = name;
        b.setAttribute('aria-pressed', String(name === block));
        const t = document.createElement('span');
        t.textContent = blockCs(name);
        const id = document.createElement('small');
        id.textContent = name;
        b.append(t, id);
        bar.append(b);
      }
      const note = blockNote(block);
      if (note) {
        const p = document.createElement('p');
        p.className = 'hint';
        p.textContent = note;
        bar.append(p);
      }
      li.append(bar);
    }
    return li;
  });
  const cols = result.W / MAP, maps = cols * (result.H / MAP), one = blocksMap >= 0;
  const sh = shulkersText(total);
  let hint = `${one ? `Mapa ${blocksMap + 1}: ` : 'Celkem '}${fmtN(total)} bloků, to je ${stacks(total)}${sh ? ` (${sh})` : ''}. ${northNote(one, cols)}`;
  if (darkest) hint += ` ${fmtN(darkest)} ${plural(darkest, 'bod má', 'body mají', 'bodů má')} nejtmavší odstín, ten postavit nejde. V nabídce Jak postavit vyber Tři odstíny (schody).`;
  else if (state.mode !== 'flat') hint += ' Odstín dělá výška: blok výš než soused na severu je světlejší, níž tmavší.';
  if (maps > 1 && !one) hint += ` Seznam je za všech ${maps} map dohromady, jednu mapu vybereš nahoře.`;
  if (items.some(({ c }) => blockChoices(c.id).length > 1)) hint += ` Bloky se značkou ⇄ jdou vyměnit za jiné se stejnou barvou, ${TOUCH ? 'klepni' : 'klikni'} na ně.`;
  return { rows, hint };
}

/** Seznam bloků jako text do zprávy: kolik čeho, ve stacích a shulkerech, a co je potřeba navíc. */
function blocksText() {
  const { items, total, darkest } = blockData();
  const cols = result.W / MAP, rows = result.H / MAP, maps = cols * rows, one = blocksMap >= 0;
  const amount = (n) => {
    if (n < 64) return `${n} ks`;
    const sh = shulkersText(n);
    return `${fmtN(n)} = ${stacks(n)}${sh ? ` (${sh})` : ''}`;
  };
  const what = one ? `, mapa ${blocksMap + 1} ${zNum(maps)} ${maps}${mapWhere(blocksMap, cols, rows)}` : ` (${cols} × ${rows} ${plural(maps, 'mapa', 'mapy', 'map')})`;
  const lines = [`Bloky na stavbu: ${projectTitle()}${what}`, ''];
  for (const { c, n } of items) lines.push(`${blockOf(c.id)} (${blockCs(blockOf(c.id))}): ${amount(n)}`);
  lines.push('', `Celkem ${amount(total)}.`);
  lines.push(one && blocksMap >= cols ? northNote(true, cols) : `Navíc ${fmtN(MAP * (one ? 1 : cols))} libovolných bloků na řadu nad horním okrajem (na severu), podle ní hra počítá odstín první řady.`);
  if (darkest) lines.push(`Pozor: ${fmtN(darkest)} ${plural(darkest, 'bod má', 'body mají', 'bodů má')} nejtmavší odstín, ten postavit nejde (paleta Tři odstíny to spraví).`);
  return lines.join('\n');
}

$('#blocks-map').addEventListener('change', (e) => {
  blocksMap = Number(e.target.value);
  updateColorList();
});

$('#blocks-copy').addEventListener('click', async () => {
  if (!result) return;
  if (!isFresh()) await fresh();
  const text = blocksText();
  try {
    await navigator.clipboard.writeText(text);
    toast(`Seznam bloků je ve schránce. Vlož ho třeba do zprávy${TOUCH ? '' : ` (${MAC ? '⌘V' : 'Ctrl+V'})`}.`);
  } catch {
    download(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${baseName()}-bloky.txt`);
    toast('Do schránky to nešlo, seznam jsem stáhl jako textový soubor.');
  }
});

function updateColorList() {
  if (!result) return;
  syncBlocksMap();
  const tile = blocksMap >= 0 && listMode === 'blocks' && $('#colors-section').open ? blocksMap : -1;
  if (tile !== shownTile) { shownTile = tile; layoutView(); }
  $('#colors-count').textContent = `(${result.counts.size})`;
  // během výběru barvy (náhled nahrazení) se seznam nepřekresluje: tlačítko, ze kterého se výběr otevřel,
  // musí zůstat, ať se na něj po zavření vrátí klávesnice; po zavření se seznam překreslí
  if (!$('#colors-section').open || $('#picker').open) return;
  const ex = state.exclude, rc = state.recolor;
  $('#exclude-reset').hidden = !(ex.length + rc.length) || listMode !== 'colors';
  const which = ex.length && rc.length ? 'vyřazené a nahrazené' : ex.length ? 'vyřazené' : 'nahrazené';
  $('#exclude-reset').textContent = `Vrátit ${which} barvy (${ex.length + rc.length})`;
  $$('[data-list]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.list === listMode)));
  $('#color-find').hidden = listMode !== 'colors';
  $('#blocks-tools').hidden = listMode !== 'blocks';
  const list = $('#color-list');
  if (listMode === 'blocks') {
    const active = list.contains(document.activeElement) ? document.activeElement : null;
    const focusedId = active?.closest('li')?.querySelector('[data-block-id]')?.dataset.blockId ?? null;
    const focusedPick = active?.dataset.blockPick ?? null;
    const { rows, hint } = blockRows();
    $('#colors-hint').textContent = hint;
    list.replaceChildren(...rows);
    if (focusedId) {
      const li = $(`[data-block-id="${focusedId}"]`, list)?.closest('li');
      if (li) ((focusedPick && $(`[data-block-pick="${focusedPick}"]`, li)) || $('[data-block-id]', li)).focus();
    }
    return;
  }
  $('#colors-hint').textContent = `${TOUCH ? 'Klepni na barvu: ukáže se, kde v obrázku je, a půjde ji' : 'Najetím ukážeš, kde barva v obrázku je. Po kliknutí ji jde'} vyřadit (obrázek si najde nejbližší jinou), nebo nahradit barvou, kterou vybereš. Nápisy, pozadí, ohraničení a ruční úpravy zůstanou, jak jsou.`;
  // po překreslení seznamu zůstane klávesnice na stejné barvě (a na stejném tlačítku, pokud ještě je)
  const active = list.contains(document.activeElement) ? document.activeElement : null;
  const focused = active?.closest('li')?.querySelector('[data-byte]')?.dataset.byte ?? null;
  const focusedAct = active?.matches(':focus-visible') ? active.dataset.colorAct : null;
  // nahrazená barva počítá i body, které teď mají novou barvu, ať v seznamu neuskočí na konec
  const moved = replacedCounts();
  const rows = [...result.counts].map(([b, n]) => [b, n + (moved ? moved[b] : 0)]);
  for (const [b] of rc) if (!result.counts.has(b) && !ex.includes(b)) rows.push([b, moved ? moved[b] : 0]);
  rows.sort((a, b) => b[1] - a[1]);
  for (const b of ex) if (!rows.some(([x]) => x === b)) rows.push([b, 0]);
  if (listOpen >= 0 && !rows.some(([b]) => b === listOpen)) listOpen = -1;
  // telefon nemá u seznamu vlastní posuvník a stovka barev by stránku natáhla na metry: nejdřív jen ty
  // nejpoužívanější, otevřená, vyřazené a nahrazené barvy jsou vidět vždy
  let shown = rows;
  if (TOUCH && !listAll && rows.length > LIST_SHORT + 10) {
    const keep = new Set([listOpen, Number(focused ?? -1), ...ex, ...rc.map(([b]) => b)]);
    shown = rows.filter(([b], i) => i < LIST_SHORT || keep.has(b));
  }
  const moreFocused = active?.hasAttribute('data-list-more');
  list.replaceChildren(...shown.map(([byte, n]) => colorRow(byte, n, result.counts.get(byte) ?? 0)));
  if (shown.length < rows.length) list.append(moreRow(rows.length - shown.length));
  if (moreFocused) $('[data-list-more]', list)?.focus();
  if (focused && (active.dataset.byte || focusedAct)) {
    const li = $(`[data-byte="${focused}"]`, list)?.closest('li');
    if (li) ((focusedAct && $(`[data-color-act="${focusedAct}"]`, li)) || $('[data-byte]', li)).focus();
  }
}

// Rychlý skok z horní lišty funguje i pro sbalené části a pro ovládání klávesnicí.
$('#jump-section').addEventListener('change', (e) => {
  const section = document.getElementById(e.target.value);
  e.target.selectedIndex = 0;
  if (section === $('#viewer')) {
    viewCanvas.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: smooth() });
  } else if (section) {
    section.open = true;
    $('summary', section).focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start', behavior: smooth() });
  }
});

// Po rozbalení u spodního okraje ukaž i ovládání pod nadpisem.
for (const summary of $$('#panel > details > summary')) {
  summary.addEventListener('click', () => {
    const section = summary.parentElement;
    if (section.open) return;
    requestAnimationFrame(() => {
      if (!section.open || section.getBoundingClientRect().bottom <= innerHeight) return;
      const fits = section.offsetHeight < innerHeight - $('.top').offsetHeight - 16;
      section.scrollIntoView({ block: fits ? 'nearest' : 'start', behavior: smooth() });
    });
  });
}

// sbalené a rozbalené části panelu si prohlížeč pamatuje
const SECTIONS_KEY = 'mapart-sections';
const sectionMemory = () => { try { return JSON.parse(localStorage.getItem(SECTIONS_KEY) || '{}'); } catch { return {}; } };
for (const d of $$('#panel > details[id]')) {
  if (d.id === 'adjust-section') continue; // při otevření se řídí tím, zda mapa obsahuje obrázek
  const open = sectionMemory()[d.id];
  if (typeof open === 'boolean') d.open = open;
  d.addEventListener('toggle', () => {
    try { localStorage.setItem(SECTIONS_KEY, JSON.stringify({ ...sectionMemory(), [d.id]: d.open })); } catch { /* bez paměti */ }
  });
}

$('#colors-section').addEventListener('toggle', () => {
  if (!$('#colors-section').open) { setFinding(false); listOpen = -1; setHighlight(-1); }
  updateColorList();
});
$$('[data-list]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.list !== 'colors') setFinding(false);
  listMode = b.dataset.list;
  listOpen = -1;
  setHighlight(-1);
  updateColorList();
}));
$('#color-list').addEventListener('click', (e) => {
  if (e.target.closest('[data-list-more]')) {
    listAll = true;
    updateColorList();
    $$('#color-list [data-byte]')[LIST_SHORT]?.focus({ preventScroll: true }); // první z nově ukázaných
    return;
  }
  const pick = e.target.closest('[data-block-pick]');
  if (pick) {
    setBlock(blocksOpen, pick.dataset.blockPick);
    updateColorList();
    return;
  }
  const blockRow = e.target.closest('[data-block-id]');
  if (blockRow) {
    const id = Number(blockRow.dataset.blockId);
    blocksOpen = blocksOpen === id ? -1 : id;
    updateColorList();
    return;
  }
  const act = e.target.closest('[data-color-act]')?.dataset.colorAct;
  if (act) { colorAction(act, listOpen); return; }
  const row = e.target.closest('[data-byte]');
  if (!row) return;
  // klepnutí barvu rozbalí: zůstane zvýrazněná v náhledu a nabídne vyřazení nebo nahrazení
  const byte = Number(row.dataset.byte);
  listOpen = listOpen === byte ? -1 : byte;
  setHighlight(listOpen);
  updateColorList();
});
const hoverRow = (e) => {
  const row = e.target.closest?.('[data-byte]');
  setHighlight(row ? Number(row.dataset.byte) : listOpen);
};
const findHint = () => `${TOUCH ? 'Klepni' : 'Klikni'} do obrázku na barvu, kterou chceš najít v seznamu.`;

function setFinding(on) {
  if (finding === on) return;
  finding = on;
  findTap = null;
  $('#color-find').setAttribute('aria-pressed', String(on));
  viewCanvas.classList.toggle('finding', on);
  if (!on) {
    setHighlight(listOpen);
    updateInfo();
    return;
  }
  if (tool !== 'move') setTool('move');
  if (view === 'original' || view === 'compare') setView('result');
  if (selected >= 0) select(-1);
  updateInfo(findHint());
  toast(findHint());
  // na telefonu je náhled daleko nad seznamem
  const r = viewCanvas.getBoundingClientRect();
  if (r.bottom < 60 || r.top > innerHeight - 60) wrap.scrollIntoView({ block: 'center', behavior: smooth() });
}

/** Barva bodu q: otevře ji v seznamu (zvýrazněnou, s nabídkou vyřadit nebo nahradit). */
function findColorAt(q) {
  const b = result.bytes[q.y * result.W + q.x];
  setFinding(false);
  if (b < 4) {
    toast('Tady je průhledné místo, žádná barva tu není.');
    return;
  }
  hideToast();
  listMode = 'colors';
  $('#colors-section').open = true;
  listOpen = b;
  setHighlight(b);
  updateColorList();
  // seznam má vlastní posuvník; na telefonu se stránka posune k seznamu
  $(`#color-list [data-byte="${b}"]`)?.scrollIntoView({ block: TOUCH ? 'center' : 'nearest', behavior: smooth() });
}

$('#color-find').addEventListener('click', () => setFinding(!finding));

function closeColor() {
  const byte = listOpen;
  listOpen = -1;
  setHighlight(-1);
  updateColorList();
  return byte;
}
$('#color-list').addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || listOpen < 0) return;
  e.preventDefault();
  const byte = closeColor();
  if (!$('#color-list').contains(document.activeElement)) $(`#color-list [data-byte="${byte}"]`)?.focus();
});
// klepnutí nebo změna jinde rozbalenou barvu zavře, ať náhled nezůstane zbytečně šedý
// (posouvání stránky klepnutí není, náhled v rohu a okna s nabídkami ji nechají otevřenou)
const closeColorOutside = (e) => {
  if (listOpen >= 0 && !$('#color-list').contains(e.target) && !e.target.closest?.('dialog, #peek')) closeColor();
};
for (const type of ['click', 'input', 'change']) document.addEventListener(type, closeColorOutside, true);
$('#color-list').addEventListener('pointerover', hoverRow);
$('#color-list').addEventListener('focusin', hoverRow);
$('#color-list').addEventListener('pointerleave', () => setHighlight(listOpen));
$('#color-list').addEventListener('focusout', (e) => {
  if (!$('#color-list').contains(e.relatedTarget)) setHighlight(listOpen);
});
$('#exclude-reset').addEventListener('click', () => {
  state.exclude = [];
  state.recolor = [];
  listOpen = -1;
  setHighlight(-1);
  requestRender();
  changed();
});

// ---------- stažení ----------
function slug(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'mapart';
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Název souboru podle mapy (název předmětu, jméno obrázku, jinak nápisy): ze šablony tak místo
// mapart.mapart.json vyjde třeba vsechno-nejlepsi-kuba.mapart.json a správce soubory od dětí rozliší.
const GENERIC_TITLES = ['Bez názvu', 'Obrázek'];
function fileTitle() {
  const t = projectTitle();
  return GENERIC_TITLES.includes(t) ? '' : t;
}
function baseName() {
  return slug(fileTitle() || 'mapart');
}

/** Hotový soubor s mapami a s projektem, ať jde zase otevřít. */
async function exportBlob() {
  await fresh();
  commit();
  const file = buildFile({
    title: fileTitle() || source?.name || 'MapArt',
    item: { name: state.item.name.trim(), nameColor: state.item.nameColor, lore: loreLines() },
    player: state.player,
    columns: state.columns,
    rows: state.rows,
    bytes: result.bytes,
    project: { settings: { ...state, paint: flattenedPaint(planes.visible) }, source: source ? { name: source.name, url: source.url } : null },
    app: 'MapArt https://garon92.github.io/MapArt/',
  });
  return new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' });
}

async function exportFile() {
  if (!result) return;
  const blob = await exportBlob(), name = `${baseName()}.mapart.json`;
  download(blob, name);
  const n = state.columns * state.rows;
  const what = `Staženo: ${name} (${n} ${plural(n, 'mapa', 'mapy', 'map')}).`;
  // v telefonu soubor zmizí ve stažených souborech a děti pak neví, kde ho hledat: rovnou ho jde poslat
  if (TOUCH && canShareFiles) toast(`${what} Je ve stažených souborech. Správci ho pošleš i rovnou, třeba do Discordu.`, { action: { label: 'Poslat…', run: () => shareBlob(blob, name, true) } });
  else toast(`${what} ${TOUCH ? 'Najdeš ho ve stažených souborech, pošli ho správci serveru.' : 'Teď ho pošli správci serveru.'}`);
}
$('#export').addEventListener('click', exportFile);

// Poslat soubor rovnou do jiné aplikace (Discord, zprávy…) přes sdílení v systému.
// Jen tam, kde prohlížeč umí sdílet soubory .json, jinak tlačítko zůstane skryté.
const shareProbe = () => new File(['{}'], 'mapa.mapart.json', { type: 'application/json' });
let canShareFiles = false;
try { canShareFiles = !!navigator.share && !!navigator.canShare?.({ files: [shareProbe()] }); } catch { canShareFiles = false; }
$('#share').hidden = !canShareFiles;
/** Soubor do jiné aplikace přes sdílení v systému; když to nejde, stáhne se (pokud už stažený není). */
async function shareBlob(blob, name, downloaded = false) {
  const file = new File([blob], name, { type: 'application/json' });
  try {
    await navigator.share({ files: [file], title: state.item.name.trim() || 'Mapy do Minecraftu' });
  } catch (err) {
    if (err?.name === 'AbortError') return;
    if (downloaded) { toast('Poslat se nepovedlo. Soubor máš ve stažených souborech, pošli ho odtamtud.', { error: true }); return; }
    download(file, name);
    toast('Poslat se nepovedlo, soubor jsem místo toho stáhl.');
  }
}
$('#share').addEventListener('click', async () => {
  if (!result) return;
  shareBlob(await exportBlob(), `${baseName()}.mapart.json`);
});
$('#download-top').addEventListener('click', exportFile);

// ---------- mapy do vlastního světa (Java, hra jednoho hráče) ----------
// Čísla map: každá mapa (projekt) dostane svůj úsek od FIRST_ID dál a pamatuje si ho, takže znovu
// stažená mapa přepíše své staré soubory (mapy ve světě se změní), ale jiná mapa nepřepíše tuhle.
const DAT_KEY = 'mapart-dat';
function datFirstId(count) {
  let st = null;
  try { st = JSON.parse(localStorage.getItem(DAT_KEY)); } catch { /* soukromé okno */ }
  if (!st || !Number.isInteger(st.next) || !st.projects || typeof st.projects !== 'object') {
    // začátek náhodně po tisících, ať se mapy z dvou počítačů ve stejném světě skoro jistě nepotkají
    st = { next: FIRST_ID + 1000 * Math.floor(Math.random() * 800), projects: {} };
  }
  const key = project.id || 'bez-mapy';
  const mine = st.projects[key];
  if (mine && Number.isInteger(mine.first) && mine.count >= count) mine.at = Date.now();
  else {
    st.projects[key] = { first: st.next, count, at: Date.now() };
    st.next += count;
  }
  st.projects = Object.fromEntries(Object.entries(st.projects).sort((a, b) => b[1].at - a[1].at).slice(0, 60));
  try { localStorage.setItem(DAT_KEY, JSON.stringify(st)); } catch { /* čísla platí aspoň teď */ }
  return st.projects[key].first;
}

let datPlan = null; // { first, items: [{ id, label, command, colors }], cut }
function datLabel(t, n) {
  return n > 1 ? `Mapa ${t.row * state.columns + t.col + 1} · řádek ${t.row + 1}, sloupec ${t.col + 1}` : 'Mapa';
}
async function openDat() {
  if (!result || document.querySelector('dialog[open]')) return;
  await fresh();
  const tiles = splitTiles(result.bytes, state.columns, state.rows);
  const n = tiles.length, first = datFirstId(n);
  const name = state.item.name.trim(), lore = loreLines();
  const items = tiles.map((t, i) => {
    const parts = n > 1 ? [`Díl ${i + 1}/${n} · řádek ${t.row + 1}, sloupec ${t.col + 1}`, `Díl ${i + 1}/${n}`] : [];
    const { command, cut } = giveCommand(first + i, { name, color: state.item.nameColor, lore, parts });
    return { id: first + i, label: datLabel(t, n), command, cut, colors: t.colors };
  });
  datPlan = { first, items, cut: items.some((it) => it.cut) };
  const last = first + n - 1;
  $('#dat-files').textContent = n > 1 ? `soubory ${first}.dat až ${last}.dat` : `soubor ${first}.dat`;
  $('#dat-each').textContent = n > 1 ? 'příkaz pro každou mapu' : 'tenhle příkaz';
  $('#dat-commands').replaceChildren(...items.map((it, i) => {
    const li = document.createElement('li');
    const label = document.createElement('strong');
    label.textContent = it.label;
    const code = document.createElement('code');
    code.textContent = it.command;
    code.title = it.command;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn small';
    b.dataset.copy = String(i);
    b.textContent = 'Kopírovat';
    b.setAttribute('aria-label', `Kopírovat příkaz: ${it.label}`);
    li.append(label, code, b);
    return li;
  }));
  const range = n > 1 ? `čísla ${first}–${last}` : `číslo ${first}`;
  $('#dat-note').textContent = `Mapy mají ${range}, takže nepřepíšou mapy, které ve světě už máš. Když tuhle mapu upravíš a stáhneš znovu, dostane stejná čísla: nové soubory přepiš přes staré a mapy ve světě se změní.`
    + (datPlan.cut ? ' Popisek se do příkazu celý nevešel (chat unese jen 256 znaků), ve hře bude kratší.' : '');
  $('#dat-dialog').showModal();
  $('#dat-download').focus();
}

function datGuide() {
  const { first, items } = datPlan;
  const n = items.length, last = first + n - 1;
  return [
    'Mapy do vlastního světa (Minecraft Java 26.1 a novější, hra jednoho hráče)',
    '',
    '1. Svět zavři. U něj v Minecraftu klikni na Upravit → Otevřít složku světa (Edit → Open World Folder).',
    '2. Ve složce světa otevři data → minecraft → maps (když tam složka maps není, vytvoř ji).',
    `3. Zkopíruj do ní ${n > 1 ? `soubory ${first}.dat až ${last}.dat` : `soubor ${first}.dat`} z tohohle ZIPu.`,
    `4. Otevři svět a napiš do chatu (klávesa T) ${n > 1 ? 'tyhle příkazy, každý zvlášť' : 'tenhle příkaz'}:`,
    '',
    ...items.flatMap((it) => [it.label, it.command, '']),
    'Příkazy jdou jen se zapnutými cheaty. Když je svět nemá: Esc → Otevřít v síti LAN → Povolit cheaty → Spustit svět v síti LAN.',
    `Mapy mají ${n > 1 ? `čísla ${first}–${last}` : `číslo ${first}`}, takže nepřepíšou mapy, které ve světě už máš.`,
    '',
    'Vyrobeno v MapArtu: https://garon92.github.io/MapArt/',
  ].join('\r\n');
}

$('#dat-open').addEventListener('click', openDat);
$('#dat-download').addEventListener('click', () => {
  if (!datPlan) return;
  const files = datPlan.items.map((it) => ({ name: `${it.id}.dat`, data: mapDat(it.colors) }));
  files.push({ name: 'navod.txt', data: new TextEncoder().encode(`\ufeff${datGuide()}\r\n`) });
  const name = `${baseName()}-do-sveta.zip`;
  download(new Blob([zipStored(files)], { type: 'application/zip' }), name);
  toast(`Staženo: ${name}. V něm jsou soubory map a návod s příkazy.`);
});
$('#dat-commands').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  const it = b && datPlan?.items[Number(b.dataset.copy)];
  if (!it) return;
  try {
    await navigator.clipboard.writeText(it.command);
    b.textContent = 'Zkopírováno';
    setTimeout(() => { b.textContent = 'Kopírovat'; }, 1600);
  } catch {
    // bez schránky aspoň označit text, ať jde zkopírovat ručně
    const sel = getSelection(), range = document.createRange();
    range.selectNodeContents(b.previousElementSibling);
    sel.removeAllRanges();
    sel.addRange(range);
    toast('Do schránky to nešlo, příkaz je označený, zkopíruj ho ručně. Je i v návodu v ZIPu.');
  }
});
$('#dat-dialog [data-close]').addEventListener('click', () => $('#dat-dialog').close());

// ---------- stavba z bloků (soubor .nbt pro Litematicu a /place, viz structure.js) ----------
const BUILD_KEY = 'mapart-stavba'; // naposledy zadané souřadnice
let buildNow = null; // plán stavby právě otevřené mapy
function buildSpot() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(BUILD_KEY)); } catch { /* soukromé okno */ }
  const int = (x, d) => (Number.isInteger(x) ? x : d);
  return { x: int(v?.x, 0), y: int(v?.y, 100), z: int(v?.z, 0) };
}
async function openBuild() {
  if (!result || document.querySelector('dialog[open]')) return;
  await fresh();
  const darkest = result.bytes.some((b) => b >= 4 && (b & 3) === 3);
  $('#build-mode').hidden = !darkest;
  $('#build-ready').hidden = darkest;
  buildNow = darkest ? null : buildPlan(result.bytes, result.W, result.H, blockOf);
  if (buildNow) fillBuild();
  $('#build-dialog').showModal();
  (darkest ? $('#build-mode button') : $('#guide-open')).focus({ preventScroll: true });
}

function fillBuild() {
  const { size, blocks, counts, notes } = buildNow;
  $('#build-info').textContent = `Stavba má ${size[0]} × ${size[1]} × ${size[2]} bloků (šířka × výška × délka), celkem ${fmtN(blocks.length)} bloků.`;
  const lines = [];
  const weak = [...new Set(Object.keys(notes.supported).map((n) => (n.endsWith('_carpet') ? 'koberce' : blockCs(n).toLowerCase())))];
  lines.push(`Navíc je v ní ${fmtN(counts[HELPER] ?? 0)}× ${HELPER}: řada nad horním okrajem mapy${weak.length ? ` a podpěry pod bloky, které samy nedrží (${weak.join(', ')})` : ''}. Na mapě nebude vidět.`);
  if (notes.water) lines.push(`Voda (${fmtN(notes.water)} bodů) dostane hráz z ${fmtN(counts[GLASS] ?? 0)}× ${GLASS}, aby neutekla, a sklo mapa nevidí. Odstín vody dělá hloubka: 1, 5 nebo 10 bloků.`);
  if (notes.swapped) lines.push(`Co by voda spláchla (lišejník, pavučina, koberec), je vedle vody vyměněné za pevný blok se stejnou barvou na mapě (${fmtN(notes.swapped)}×).`);
  if (notes.transparent) lines.push(`Průhledná místa (${fmtN(notes.transparent)} bodů) zůstanou bez bloků. Na mapě v nich bude vidět, co je pod stavbou, a bod hned pod nimi může mít jiný odstín.`);
  $('#build-notes').replaceChildren(...lines.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  const spot = buildSpot();
  $('#build-x').value = spot.x; $('#build-y').value = spot.y; $('#build-z').value = spot.z;
  buildWhere();
}

const minus = (v) => String(v).replace('-', '−'); // v textu typografické minus, v příkazu zůstává obyčejné
/** Souřadnice z políček: čtverec mapy, roh stavby a příkaz /place. */
function buildWhere() {
  if (!buildNow) return;
  const read = (id) => { const v = $(id).value.trim().replace(/[−–]/g, '-'); return /^-?\d{1,8}$/.test(v) ? Number(v) : NaN; };
  const x = read('#build-x'), y = read('#build-y'), z = read('#build-z');
  const ok = [x, y, z].every(Number.isFinite);
  const high = buildNow.size[1];
  const ax = ok ? mapCorner(x) : 0, az = ok ? mapCorner(z) : 0;
  const corner = `${ax - 1} ${y} ${az - 1}`;
  let where;
  if (!ok) where = 'Napiš celá čísla, třeba 120, 64 a −300.';
  else if (y < -64 || y + high - 1 > 319) where = `Stavba je vysoká ${high} ${plural(high, 'blok', 'bloky', 'bloků')}, svět má místo od výšky −64 do 319. Zadej Y od −64 do ${minus(319 - high + 1)}.`;
  else {
    const w = state.columns * MAP, h = state.rows * MAP;
    const span = `X od ${minus(ax)} do ${minus(ax + w - 1)} a Z od ${minus(az)} do ${minus(az + h - 1)}`;
    where = (w === MAP && h === MAP ? `Mapa pokryje ${span}.` : `Mapy pokryjí ${span}, zadané místo je v levé horní (severozápadní) mapě.`)
      + ` Nejvyšší blok bude ve výšce ${minus(y + high - 1)}.`;
    try { localStorage.setItem(BUILD_KEY, JSON.stringify({ x, y, z })); } catch { /* jen teď */ }
  }
  $('#build-where').textContent = where;
  const good = ok && !(y < -64 || y + high - 1 > 319);
  $('#build-corner').textContent = good ? corner : '…';
  $('#build-command').textContent = good ? `/place template mapart:${baseName()} ${corner}` : '…';
  $('#build-copy').disabled = !good;
  const n = state.columns * state.rows;
  $('#build-maps').textContent = n > 1
    ? `Stavba zabere ${n} ${plural(n, 'čtverec', 'čtverce', 'čtverců')}. V každém se postav doprostřed a použij prázdnou mapu, dostaneš ${n} ${plural(n, 'mapu', 'mapy', 'map')}.`
    : 'Postav se doprostřed stavby a použij prázdnou mapu.';
}
['#build-x', '#build-y', '#build-z'].forEach((id) => $(id).addEventListener('input', buildWhere));

$$('[data-build]').forEach((b) => b.addEventListener('click', openBuild));
$$('[data-build-mode]').forEach((b) => b.addEventListener('click', async () => {
  state.mode = b.dataset.buildMode;
  syncPanel();
  requestRender();
  changed();
  await fresh();
  buildNow = buildPlan(result.bytes, result.W, result.H, blockOf);
  $('#build-mode').hidden = true;
  $('#build-ready').hidden = false;
  fillBuild();
  $('#guide-open').focus({ preventScroll: true });
}));
$('#build-download').addEventListener('click', async (e) => {
  if (!buildNow) return;
  const btn = e.currentTarget;
  btn.setAttribute('aria-busy', 'true');
  try {
    const name = `${baseName()}.nbt`;
    download(new Blob([await gzip(structureNbt(buildNow))], { type: 'application/octet-stream' }), name);
    toast(`Staženo: ${name}. Kam ho dát, je popsané v okně Stavba z bloků.`);
  } finally {
    btn.removeAttribute('aria-busy');
  }
});
$('#build-copy').addEventListener('click', async (e) => {
  const b = e.currentTarget, text = $('#build-command').textContent;
  try {
    await navigator.clipboard.writeText(text);
    b.textContent = 'Zkopírováno';
    setTimeout(() => { b.textContent = 'Kopírovat'; }, 1600);
  } catch {
    const sel = getSelection(), range = document.createRange();
    range.selectNodeContents($('#build-command'));
    sel.removeAllRanges();
    sel.addRange(range);
    toast('Do schránky to nešlo, příkaz je označený, zkopíruj ho ručně.');
  }
});
$('#build-dialog [data-close]').addEventListener('click', () => $('#build-dialog').close());

// ---------- postup po dílcích: ruční stavba bez modů, dílek = chunk 16 × 16 bloků ----------
// Čtverec mapy začíná na násobku 16 (−64 + 128 × n), takže dílky jsou přesně chunky.
const GUIDE_KEY = 'mapart-postup'; // projekt -> { cur: dílek, done: { dílek: otisk obsahu }, t: kdy }
const TILE = 16;
let guide = null;
const BLOCK_ID = new Map([['water', 12]]); // blok -> barva mapy (pro políčko v seznamu)
for (const [id] of BASE_COLORS) for (const b of blockChoices(id)) if (!BLOCK_ID.has(b)) BLOCK_ID.set(b, id);
function guideStore() {
  try { const v = JSON.parse(localStorage.getItem(GUIDE_KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
function guideSave() {
  const all = guideStore();
  all[project.id] = { cur: guide.cur, done: guide.done, t: Date.now() };
  for (const k of Object.keys(all).sort((a, b) => (all[b].t ?? 0) - (all[a].t ?? 0)).slice(30)) delete all[k];
  try { localStorage.setItem(GUIDE_KEY, JSON.stringify(all)); } catch { /* platí aspoň teď */ }
}

function openGuide() {
  if (!buildNow || !result) return;
  const plan = buildNow, { W, H } = result;
  const TX = Math.ceil(W / TILE), TZ = Math.ceil(H / TILE), n = TX * TZ;
  const cols = new Map(); // sloupec stavby (x + z × (W + 2)) -> [[y, blok]] shora dolů
  const hash = new Uint32Array(n).fill(0x811c9dc5), count = new Uint32Array(n);
  const clampT = (v, max) => Math.min(max - 1, Math.max(0, v));
  for (const [x, y, z, name] of plan.blocks) {
    const k = x + z * (W + 2);
    let col = cols.get(k);
    if (!col) cols.set(k, (col = []));
    col.push([y, name]);
    // okraj stavby (pomocná řada, sklo kolem) patří k nejbližšímu dílku
    const t = clampT(Math.floor((z - 1) / TILE), TZ) * TX + clampT(Math.floor((x - 1) / TILE), TX);
    let h = hash[t];
    h = Math.imul(h ^ x, 16777619); h = Math.imul(h ^ y, 16777619); h = Math.imul(h ^ z, 16777619);
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
    hash[t] = h >>> 0;
    count[t]++;
  }
  for (const col of cols.values()) col.sort((a, b) => b[0] - a[0]);
  // náhled celé mapy bod po bodu (průhledné šedě)
  const img = document.createElement('canvas');
  img.width = W; img.height = H;
  const id = new ImageData(W, H), u32 = new Uint32Array(id.data.buffer);
  result.bytes.forEach((b, i) => { u32[i] = b >= 4 ? RGBA32[b] : 0xffb4b4b4; });
  img.getContext('2d').putImageData(id, 0, 0);
  const saved = guideStore()[project.id];
  const done = {};
  if (saved?.done && typeof saved.done === 'object') for (const [t, v] of Object.entries(saved.done)) if (Number(t) < n && Number.isInteger(v)) done[t] = v;
  guide = {
    W, H, TX, TZ, n, cols, hash, count, img, done,
    bytes: result.bytes.slice(), base: buildSpot(), corner: null,
    cur: Number.isInteger(saved?.cur) ? clampT(saved.cur, n) : 0, mark: null, sel: null,
  };
  if (!Number.isInteger(saved?.cur)) guide.cur = Math.max(0, [...count].findIndex((k) => k > 0)); // poprvé od prvního dílku, kde něco je
  guide.corner = { x: mapCorner(guide.base.x), z: mapCorner(guide.base.z) };
  $('#guide-dialog').showModal();
  guideShow();
  $('#guide-map').focus();
}

const guideStatus = (t) => (guide.done[t] === undefined ? '' : guide.done[t] === guide.hash[t] ? 'done' : 'stale');
const guideCol = (px, pz) => guide.cols.get(px + 1 + (pz + 1) * (guide.W + 2)) ?? [];
/** Horní blok sloupce, který mapa uvidí (sklo je pro ni průhledné). */
const guideTop = (col) => col.find(([, name]) => name !== GLASS) ?? null;

/** Sloupec jako text shora dolů, stejné bloky za sebou sloučené: „Y 95–104 voda, Y 94 sklo“. */
function guideColText(col) {
  const runs = [];
  for (const [y, name] of col) {
    const last = runs.at(-1);
    if (last && last.name === name && last.lo === y + 1) last.lo = y;
    else runs.push({ name, hi: y, lo: y });
  }
  const Y = (y) => minus(guide.base.y + y);
  return runs.map((r) => `${r.hi === r.lo ? `Y ${Y(r.hi)}` : `Y ${Y(r.lo)} až ${Y(r.hi)}`} ${blockCs(r.name).toLowerCase()}`).join(', ');
}

/** Dílek t: kde ve světě leží, rozsah výšek a kolik čeho (i okraj stavby, který k němu patří). */
function guideTile(t) {
  const g = guide, tx = t % g.TX, tz = Math.floor(t / g.TX);
  const x0 = g.corner.x + tx * TILE, z0 = g.corner.z + tz * TILE;
  const x1 = Math.min(x0 + TILE, g.corner.x + g.W) - 1, z1 = Math.min(z0 + TILE, g.corner.z + g.H) - 1;
  let lo = Infinity, hi = -Infinity;
  const counts = new Map();
  const sx0 = tx === 0 ? 0 : tx * TILE + 1, sx1 = tx === g.TX - 1 ? g.W + 1 : tx * TILE + TILE;
  const sz0 = tz === 0 ? 0 : tz * TILE + 1, sz1 = tz === g.TZ - 1 ? g.H + 1 : tz * TILE + TILE;
  for (let sz = sz0; sz <= sz1; sz++) {
    for (let sx = sx0; sx <= sx1; sx++) {
      for (const [y, name] of g.cols.get(sx + sz * (g.W + 2)) ?? []) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
        if (y < lo) lo = y;
        if (y > hi) hi = y;
      }
    }
  }
  return { tx, tz, x0, x1, z0, z1, lo, hi, counts };
}
/** Pořadí mapy (od 0), ve které dílek leží. */
const guideMapOf = (t) => Math.floor(Math.floor(t / guide.TX) / (MAP / TILE)) * (guide.W / MAP) + Math.floor((t % guide.TX) / (MAP / TILE));

function guideShow() {
  const g = guide, t = g.cur, tx = t % g.TX, tz = Math.floor(t / g.TX);
  const status = guideStatus(t);
  const maps = state.columns * state.rows;
  const mapNo = Math.floor(tz / 8) * state.columns + Math.floor(tx / 8) + 1;
  $('#guide-pos').textContent = `Dílek ${t + 1} z ${g.n}${maps > 1 ? ` (mapa ${mapNo})` : ''}${status === 'done' ? ' · postavený ✓' : ''}`;
  const { x0, x1, z0, z1, lo, hi, counts } = guideTile(t);
  const Y = (y) => minus(g.base.y + y);
  $('#guide-where').textContent = `X ${minus(x0)} až ${minus(x1)}, Z ${minus(z0)} až ${minus(z1)}`
    + (counts.size ? `, výška Y ${Y(lo)} až ${Y(hi)}.` : '. Celý dílek je průhledný, nic se v něm nestaví.')
    + (tz === 0 && counts.size ? ` Nad dílkem je ještě pomocná řada (Z ${minus(g.corner.z - 1)}).` : '');
  if (status === 'stale') $('#guide-where').textContent += ' Od označení se dílek změnil (upravená mapa nebo jiné bloky), zkontroluj ho.';
  const done = $('#guide-done');
  done.setAttribute('aria-pressed', String(status === 'done'));
  done.textContent = status === 'done' ? '✓ Postaveno' : 'Označit postavený';
  done.disabled = !counts.size;
  $('#guide-prev').disabled = t === 0;
  $('#guide-next').disabled = t === g.n - 1;
  // postup celé stavby
  // celé průhledné dílky se nestaví, do postupu se nepočítají
  let built = 0, left = 0, all = 0;
  for (let i = 0; i < g.n; i++) {
    if (!g.count[i]) continue;
    all++;
    if (guideStatus(i) === 'done') built++; else left += g.count[i];
  }
  $('#guide-progress').textContent = built
    ? `Postaveno ${built} z ${all} ${plural(all, 'dílku', 'dílků', 'dílků')}${left ? `, zbývá ${fmtN(left)} ${plural(left, 'blok', 'bloky', 'bloků')}.` : '. Celá stavba je hotová!'}`
    : `Celkem ${fmtN(left)} ${plural(left, 'blok', 'bloky', 'bloků')} v ${all} ${plural(all, 'dílku', 'dílcích', 'dílcích')}.`;
  // seznam bloků dílku
  if (g.mark && !counts.has(g.mark)) g.mark = null;
  const role = { [GLASS]: 'hráz a dno vody, mapa sklo nevidí', water: 'hloubka 1, 5 nebo 10 bloků dává odstín' };
  $('#guide-legend').replaceChildren(...[...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, k]) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.dataset.mark = name;
    b.setAttribute('aria-pressed', String(g.mark === name));
    b.title = 'Zvýraznit, kam blok patří';
    const sw = document.createElement('span');
    sw.className = name === GLASS ? 'swatch glass' : 'swatch';
    const cid = BLOCK_ID.get(name);
    if (name !== GLASS && cid !== undefined) sw.style.background = `rgb(${colorOfByte(cid * 4 + 1).rgb.join(' ')})`;
    const what = document.createElement('span');
    what.className = 'what';
    what.textContent = blockCs(name);
    const small = document.createElement('small');
    const extra = name === HELPER && !blockPickUses(HELPER) ? 'pomocné, mapa je nevidí' : role[name];
    small.textContent = [name, k >= 64 ? stacks(k) : '', extra].filter(Boolean).join(' · ');
    what.append(small);
    const num = document.createElement('span');
    num.className = 'n';
    num.textContent = fmtN(k);
    b.append(sw, what, num);
    li.append(b);
    return li;
  }));
  $('#guide-help').textContent = 'Sever je nahoře, stejně jako na mapě. Číslo v políčku je výška (Y), ve které má blok ležet. '
    + `${TOUCH ? 'Klepnutím' : 'Kliknutím'} na políčko ukážeš celý sloupec i s tím, co patří pod blok, ${TOUCH ? 'klepnutím' : 'kliknutím'} na blok v seznamu zvýrazníš, kam ho položit. `
    + 'V přehledu jsou postavené dílky zelené, oranžové se od označení změnily. '
    + `Souřadnice ve hře ukáže F3 (na Bedrocku Zobrazit souřadnice), hranice chunků F3 + G. Platí pro místo zadané v okně Jak postavit (X ${minus(g.base.x)}, Y ${minus(g.base.y)}, Z ${minus(g.base.z)}).`;
  guideCell();
  guideDraw();
  guideOverview();
}

/** Je pomocný blok (kamení) zároveň vybraný blok některé barvy na mapě? */
function blockPickUses(name) {
  for (const [id] of BASE_COLORS) if (blockOf(id) === name && guide.bytes.some((b) => b >> 2 === id && b >= 4)) return true;
  return false;
}

function guideCell() {
  const g = guide, out = $('#guide-cell');
  if (!g.sel) { out.textContent = ''; return; }
  const tx = g.cur % g.TX, tz = Math.floor(g.cur / g.TX);
  const px = tx * TILE + g.sel.c, pz = tz * TILE + g.sel.r;
  const at = `X ${minus(g.corner.x + px)}, Z ${minus(g.corner.z + pz)}: `;
  const col = guideCol(px, pz), list = guideColText(col);
  const glass = col.some(([, name]) => name === GLASS) ? ' Sklo mapa nevidí.' : '';
  const onlyGlass = col.length && col.every(([, name]) => name === GLASS);
  if (pz < 0) {
    out.textContent = !col.length ? `${at}nad mapou, tady nic není.`
      : onlyGlass ? `${at}nad mapou jen sklo kolem vody: ${list}.${glass}`
        : `${at}pomocná řada nad mapou: ${list}. Mapa ji nevidí, dává jen odstín prvnímu řádku.`;
    return;
  }
  const b = g.bytes[pz * g.W + px];
  if (b < 4) { out.textContent = `${at}průhledné místo, ${col.length ? `jen sklo kolem vody: ${list}.${glass}` : 'nic nestav.'}`; return; }
  out.textContent = `${at}${list}.${glass}`;
}

/** Velikost políčka: na širokém displeji podle výšky okna (dílek je vedle seznamu), na úzkém podle šířky okna. */
function guideCellSize() {
  const fit = matchMedia('(min-width: 860px)').matches
    ? (Math.min(innerHeight * 0.84, 820) - 120) / (TILE + 1)
    : ($('#guide-dialog').clientWidth - 64) / TILE; // šířka okna bez okrajů a místa pro posuvník, ať se nerozkmitá
  return Math.max(16, Math.min(30, Math.floor(fit)));
}

function guideDraw() {
  const g = guide, cv = $('#guide-grid');
  const tx = g.cur % g.TX, tz = Math.floor(g.cur / g.TX);
  const top = tz === 0 ? 1 : 0; // horní dílky mají navíc pomocnou řadu
  const cw = Math.min(TILE, g.W - tx * TILE), rows = Math.min(TILE, g.H - tz * TILE) + top;
  const cell = guideCellSize();
  const dpr = window.devicePixelRatio || 1;
  cv.style.width = `${cell * cw}px`;
  cv.style.height = `${cell * rows}px`;
  cv.width = Math.round(cell * cw * dpr);
  cv.height = Math.round(cell * rows * dpr);
  cv.dataset.cell = cell;
  cv.dataset.top = top;
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = `650 ${Math.max(8, Math.round(cell * 0.36))}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const css = getComputedStyle(document.documentElement);
  const surface = css.getPropertyValue('--surface').trim() || '#fff';
  const accent = css.getPropertyValue('--accent').trim() || '#3f7a1f';
  const stone = colorOfByte(11 * 4 + 1).rgb;
  for (let r = 0; r < rows; r++) {
    const pz = tz * TILE + r - top;
    for (let c = 0; c < cw; c++) {
      const px = tx * TILE + c, x = c * cell, y = r * cell;
      const col = guideCol(px, pz), topBlock = guideTop(col);
      const b = pz < 0 ? (topBlock ? -1 : 0) : g.bytes[pz * g.W + px];
      let rgb = null;
      if (b === -1) rgb = stone;
      else if (b >= 4) rgb = colorOfByte(b).rgb;
      if (rgb) {
        ctx.fillStyle = `rgb(${rgb.join(' ')})`;
        ctx.fillRect(x, y, cell, cell);
      } else {
        // průhledné: šachovnice
        ctx.fillStyle = '#d7d7d0'; ctx.fillRect(x, y, cell, cell);
        ctx.fillStyle = '#ecece6'; ctx.fillRect(x, y, cell / 2, cell / 2); ctx.fillRect(x + cell / 2, y + cell / 2, cell / 2, cell / 2);
      }
      if (b === -1) { // pomocná řada šrafovaně
        ctx.strokeStyle = 'rgb(255 255 255 / .28)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y); ctx.stroke();
      }
      const dim = g.mark && !col.some(([, name]) => name === g.mark);
      if (dim) { ctx.fillStyle = surface; ctx.globalAlpha = 0.8; ctx.fillRect(x, y, cell, cell); ctx.globalAlpha = 1; }
      if (topBlock && rgb) {
        const light = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 140;
        ctx.fillStyle = dim ? 'rgb(128 128 128 / .7)' : light ? '#16180f' : '#fff';
        ctx.fillText(String(g.base.y + topBlock[0]), x + cell / 2, y + cell / 2 + 0.5);
        // podpěra pod blokem: trojúhelníček v rohu
        if (!dim && needsSupport(topBlock[1]) && col.some(([yy, name]) => name === HELPER && yy === topBlock[0] - 1)) {
          ctx.beginPath(); ctx.moveTo(x + 1, y + cell - 1); ctx.lineTo(x + 1 + cell * 0.28, y + cell - 1); ctx.lineTo(x + 1, y + cell - 1 - cell * 0.28); ctx.closePath(); ctx.fill();
        }
      }
    }
  }
  // mřížka: každé políčko tence, po 4 výrazněji (snáz se počítá)
  for (let i = 0; i <= cw; i++) {
    ctx.fillStyle = i % 4 ? 'rgb(0 0 0 / .16)' : 'rgb(0 0 0 / .42)';
    ctx.fillRect(Math.min(i * cell, cell * cw - 1) - (i % 4 ? 0 : 0.5), 0, i % 4 ? 1 : 1.5, cell * rows);
  }
  for (let j = 0; j <= rows; j++) {
    const k = j - top;
    ctx.fillStyle = k % 4 || k < 0 ? 'rgb(0 0 0 / .16)' : 'rgb(0 0 0 / .42)';
    ctx.fillRect(0, Math.min(j * cell, cell * rows - 1) - (k % 4 ? 0 : 0.5), cell * cw, k % 4 ? 1 : 1.5);
  }
  if (g.sel && g.sel.c < cw && g.sel.r + top < rows) {
    const x = g.sel.c * cell, y = (g.sel.r + top) * cell;
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
    ctx.lineWidth = 2; ctx.strokeStyle = accent; ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
  }
}

function guideOverview() {
  const g = guide, cv = $('#guide-map');
  const scale = Math.min(2, 176 / Math.max(g.W, g.H));
  const w = Math.round(g.W * scale), h = Math.round(g.H * scale), dpr = window.devicePixelRatio || 1;
  cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.dataset.scale = scale;
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(g.img, 0, 0, w, h);
  const s = TILE * scale;
  for (let t = 0; t < g.n; t++) {
    const st = guideStatus(t);
    if (!st) continue;
    const x = (t % g.TX) * s, y = Math.floor(t / g.TX) * s;
    ctx.fillStyle = st === 'done' ? 'rgb(40 120 30 / .62)' : 'rgb(214 140 0 / .55)';
    ctx.fillRect(x, y, s, s);
    if (st === 'done' && s >= 12) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, s / 9);
      ctx.beginPath(); ctx.moveTo(x + s * 0.25, y + s * 0.52); ctx.lineTo(x + s * 0.43, y + s * 0.7); ctx.lineTo(x + s * 0.76, y + s * 0.32); ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgb(0 0 0 / .3)';
  for (let i = 1; i < g.TX; i++) ctx.fillRect(Math.round(i * s), 0, 1, h);
  for (let j = 1; j < g.TZ; j++) ctx.fillRect(0, Math.round(j * s), w, 1);
  const x = (g.cur % g.TX) * s, y = Math.floor(g.cur / g.TX) * s;
  ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
}

function guideGo(t) {
  if (!guide || t < 0 || t >= guide.n || t === guide.cur) return;
  guide.cur = t;
  guide.sel = null;
  guideSave();
  guideShow();
}

$('#guide-open').addEventListener('click', openGuide);
$('#guide-prev').addEventListener('click', () => guide && guideGo(guide.cur - 1));
$('#guide-next').addEventListener('click', () => guide && guideGo(guide.cur + 1));
$('#guide-done').addEventListener('click', () => {
  if (!guide) return;
  const g = guide, t = g.cur;
  if (guideStatus(t) === 'done') delete g.done[t];
  else g.done[t] = g.hash[t];
  guideSave();
  guideShow();
});
$('#guide-map').addEventListener('click', (e) => {
  const s = TILE * Number($('#guide-map').dataset.scale);
  const tx = Math.floor(e.offsetX / s), tz = Math.floor(e.offsetY / s);
  if (tx >= 0 && tx < guide.TX && tz >= 0 && tz < guide.TZ) guideGo(tz * guide.TX + tx);
});
$('#guide-map').addEventListener('keydown', (e) => {
  const g = guide, tx = g.cur % g.TX, tz = Math.floor(g.cur / g.TX);
  const to = { ArrowLeft: [tx - 1, tz], ArrowRight: [tx + 1, tz], ArrowUp: [tx, tz - 1], ArrowDown: [tx, tz + 1] }[e.key];
  if (!to) return;
  e.preventDefault();
  if (to[0] >= 0 && to[0] < g.TX && to[1] >= 0 && to[1] < g.TZ) guideGo(to[1] * g.TX + to[0]);
});
function guideSelect(c, r) {
  guide.sel = { c, r };
  guideCell();
  guideDraw();
}
$('#guide-grid').addEventListener('click', (e) => {
  const cv = $('#guide-grid'), cell = Number(cv.dataset.cell), top = Number(cv.dataset.top);
  const c = Math.floor(e.offsetX / cell), r = Math.floor(e.offsetY / cell) - top;
  guideSelect(c, r);
});
$('#guide-grid').tabIndex = 0;
$('#guide-grid').addEventListener('keydown', (e) => {
  const g = guide, tx = g.cur % g.TX, tz = Math.floor(g.cur / g.TX);
  const cw = Math.min(TILE, g.W - tx * TILE), ch = Math.min(TILE, g.H - tz * TILE), top = tz === 0 ? 1 : 0;
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  const s = g.sel ?? { c: 0, r: 0 };
  guideSelect(Math.min(cw - 1, Math.max(0, s.c + (g.sel ? d[0] : 0))), Math.min(ch - 1, Math.max(-top, s.r + (g.sel ? d[1] : 0))));
});
$('#guide-legend').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mark]');
  if (!b) return;
  guide.mark = guide.mark === b.dataset.mark ? null : b.dataset.mark;
  $$('#guide-legend [data-mark]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mark === guide.mark)));
  guideDraw();
});
$('#guide-dialog [data-close]').addEventListener('click', () => $('#guide-dialog').close());
$('#guide-dialog').addEventListener('close', () => {
  printClear();
  if ($('#build-dialog').open) $('#guide-open').focus();
});

// ---------- tisk postupu ----------
// Dílky na papír pro stavbu bez počítače vedle: barva a výška každého bloku, souřadnice u okraje,
// bloky dílku a políčko na odškrtnutí. Dva dílky na stranu A4, na první straně přehled a seznam bloků.
// Stránka se tiskne celá, styl pro tisk (třída printing) z ní nechá jen #print-area.
function printTiles(what = $('#print-dialog input[name="print-what"]:checked')?.value) {
  const g = guide, m = guideMapOf(g.cur);
  if (what === 'tile') return g.count[g.cur] ? [g.cur] : [];
  const out = [];
  for (let t = 0; t < g.n; t++) {
    if (g.count[t] && guideMapOf(t) === m && (what === 'all' || guideStatus(t) !== 'done')) out.push(t);
  }
  return out;
}
const printPageCount = () => Math.ceil(printTiles().length / 2) + ($('#print-overview').checked ? 1 : 0);
function printPages() {
  const tiles = printTiles().length, pages = printPageCount();
  $('#print-pages').textContent = tiles
    ? `${pages} ${plural(pages, 'strana', 'strany', 'stran')} A4, ${tiles === 1 ? 'jeden dílek' : 'dva dílky na stranu'}. Kolik stran opravdu vytisknout, jde vybrat ještě v okně tisku.`
    : 'Tady se nic nestaví, není co tisknout.';
  $('#print-go').disabled = !tiles;
}
function openPrint() {
  const g = guide;
  if (!g) return;
  const maps = (g.W / MAP) * (g.H / MAP), m = guideMapOf(g.cur);
  const where = maps > 1 ? ` mapy ${m + 1}` : '';
  const all = printTiles('all').length, left = printTiles('left').length;
  const tile = $('#print-dialog input[value="tile"]');
  tile.disabled = !g.count[g.cur];
  $('#print-tile').textContent = `Jen tento dílek (${g.cur + 1})${g.count[g.cur] ? '' : ', nic se v něm nestaví'}`;
  $('#print-left').textContent = `Jen nepostavené dílky${where} (${left})`;
  $('#print-all').textContent = `Všechny dílky${where} (${all})`;
  $('#print-left-row').hidden = left === all || !left;
  $(`#print-dialog input[value="${left && left < all ? 'left' : 'all'}"]`).checked = true;
  printPages();
  $('#print-dialog').showModal();
}
$('#guide-print').addEventListener('click', openPrint);
$('#print-dialog').addEventListener('change', printPages);
$$('#print-dialog [data-close]').forEach((b) => b.addEventListener('click', () => $('#print-dialog').close()));

function printClear() {
  $('#print-area').replaceChildren();
  document.documentElement.classList.remove('printing');
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const printSwatch = (name) => {
  const sw = el('span', name === GLASS ? 'pp-sw glass' : 'pp-sw');
  const id = BLOCK_ID.get(name);
  if (name !== GLASS && id !== undefined) sw.style.background = `rgb(${colorOfByte(id * 4 + 1).rgb.join(' ')})`;
  return sw;
};
const sortedCounts = (counts) => [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

/** Mřížka dílku: osy se souřadnicemi, políčka s barvou a výškou, šrafovaná pomocná řada. */
function printGrid(t, seen) {
  const g = guide, tx = t % g.TX, tz = Math.floor(t / g.TX);
  const top = tz === 0 ? 1 : 0;
  const cw = Math.min(TILE, g.W - tx * TILE), rows = Math.min(TILE, g.H - tz * TILE) + top;
  const stone = colorOfByte(11 * 4 + 1).rgb;
  const board = el('div', 'pp-board');
  board.style.setProperty('--cols', cw);
  board.style.setProperty('--rows', rows);
  const xs = el('div', 'pp-x'), zs = el('div', 'pp-z'), cells = el('div', 'pp-cells');
  for (let c = 0; c < cw; c++) xs.append(el('span', '', c % 4 ? '' : minus(g.corner.x + tx * TILE + c)));
  for (let r = 0; r < rows; r++) {
    const k = r - top, pz = tz * TILE + k;
    zs.append(el('span', '', k < 0 || k % 4 === 0 ? minus(g.corner.z + pz) : ''));
    for (let c = 0; c < cw; c++) {
      const px = tx * TILE + c;
      const col = guideCol(px, pz), topBlock = guideTop(col);
      const b = pz < 0 ? (topBlock ? -1 : 0) : g.bytes[pz * g.W + px];
      const rgb = b === -1 ? stone : b >= 4 ? colorOfByte(b).rgb : null;
      const i = el('i');
      const cls = [];
      if (c % 4 === 3 || c === cw - 1) cls.push('v4');
      if (k === -1 || k % 4 === 3 || r === rows - 1) cls.push('h4');
      if (rgb) {
        i.style.backgroundColor = `rgb(${rgb.join(' ')})`; // jen barva: šrafování pomocné řady je obrázek pozadí ze stylu
        if (topBlock) {
          i.textContent = minus(g.base.y + topBlock[0]);
          if (rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 <= 140) cls.push('d');
          if (needsSupport(topBlock[1]) && col.some(([yy, name]) => name === HELPER && yy === topBlock[0] - 1)) { cls.push('s'); seen.support = true; }
        }
      } else cls.push('e');
      if (b === -1) { cls.push('h'); seen.helper = true; }
      i.className = cls.join(' ');
      cells.append(i);
    }
  }
  board.append(el('span', 'pp-corner'), xs, zs, cells);
  return board;
}

function printTile(t) {
  const g = guide, { x0, x1, z0, z1, lo, hi, counts } = guideTile(t);
  const maps = (g.W / MAP) * (g.H / MAP);
  const Y = (y) => minus(g.base.y + y);
  const sec = el('section', 'pp-tile');
  const head = el('header');
  head.append(el('strong', '', `Dílek ${t + 1}`), el('span', '', [
    maps > 1 ? `mapa ${guideMapOf(t) + 1}` : '',
    `X ${minus(x0)} až ${minus(x1)}`, `Z ${minus(z0)} až ${minus(z1)}`, `Y ${Y(lo)} až ${Y(hi)}`,
  ].filter(Boolean).join(' · ')), el('span', 'pp-check', guideStatus(t) === 'done' ? '☑ postaveno' : '☐ postaveno'));
  const seen = {};
  const body = el('div', 'pp-body');
  const legend = el('ul', 'pp-legend');
  for (const [name, k] of sortedCounts(counts)) {
    const li = el('li');
    const what = el('span', 'pp-what', blockCs(name));
    what.append(el('small', '', [name, k >= 64 ? stacks(k) : ''].filter(Boolean).join(' · ')));
    li.append(printSwatch(name), what, el('b', '', fmtN(k)));
    legend.append(li);
  }
  body.append(printGrid(t, seen), legend);
  sec.append(head, body);
  return { sec, seen };
}

/** Přehled mapy: obrázek se sítí dílků a jejich čísly, postavené zeleně. */
function printOverviewImage(m, tiles) {
  const g = guide, mcols = g.W / MAP, mx = m % mcols, my = Math.floor(m / mcols);
  const K = 8, S = MAP * K, T = TILE * K, per = MAP / TILE;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(g.img, mx * MAP, my * MAP, MAP, MAP, 0, 0, S, S);
  x.font = '800 36px Figtree, system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  for (let ty = 0; ty < per; ty++) {
    for (let tx = 0; tx < per; tx++) {
      const t = (my * per + ty) * g.TX + mx * per + tx;
      if (!g.count[t]) continue;
      const px = tx * T, py = ty * T;
      if (guideStatus(t) === 'done') { x.fillStyle = 'rgb(40 120 30 / .62)'; x.fillRect(px, py, T, T); }
      if (!tiles.has(t)) continue;
      x.lineWidth = 7; x.strokeStyle = 'rgb(0 0 0 / .8)'; x.strokeText(String(t + 1), px + T / 2, py + T / 2 + 2);
      x.fillStyle = '#fff'; x.fillText(String(t + 1), px + T / 2, py + T / 2 + 2);
    }
  }
  x.fillStyle = 'rgb(0 0 0 / .6)';
  for (let i = 0; i <= per; i++) {
    const p = Math.min(S - 3, i * T - 1.5);
    x.fillRect(p, 0, 3, S);
    x.fillRect(0, p, S, 3);
  }
  const img = el('img', 'pp-map');
  img.alt = '';
  img.src = c.toDataURL('image/png');
  return img;
}

async function printGuide() {
  const g = guide;
  const list = printTiles();
  if (!g || !list.length) return;
  const overview = $('#print-overview').checked;
  const maps = (g.W / MAP) * (g.H / MAP), m = guideMapOf(list[0]);
  const area = $('#print-area');
  const parts = [], seen = {};
  const tiles = list.map((t) => { const r = printTile(t); Object.assign(seen, r.seen); return r.sec; });
  if (overview) {
    const cover = el('section', 'pp-cover');
    const total = new Map();
    for (const t of list) for (const [name, k] of guideTile(t).counts) total.set(name, (total.get(name) ?? 0) + k);
    const sum = [...total.values()].reduce((a, b) => a + b, 0);
    const mx = m % (g.W / MAP), my = Math.floor(m / (g.W / MAP));
    const ax = g.corner.x + mx * MAP, az = g.corner.z + my * MAP;
    cover.append(
      el('h1', '', `Postup stavby: ${projectTitle()}`),
      el('p', 'pp-sub', [
        maps > 1 ? `Mapa ${m + 1} z ${maps}` : '',
        `${list.length} ${plural(list.length, 'dílek', 'dílky', 'dílků')} po 16 × 16 blocích`,
        `${fmtN(sum)} ${plural(sum, 'blok', 'bloky', 'bloků')}`,
      ].filter(Boolean).join(' · ')),
    );
    const img = printOverviewImage(m, new Set(list));
    const notes = el('ul', 'pp-notes');
    for (const t of [
      `Mapa pokryje X ${minus(ax)} až ${minus(ax + MAP - 1)} a Z ${minus(az)} až ${minus(az + MAP - 1)}. Výšky platí pro místo stavby X ${minus(g.base.x)}, Y ${minus(g.base.y)}, Z ${minus(g.base.z)} zadané v okně Stavba z bloků.`,
      'Sever je nahoře, stejně jako na mapě. Číslo v políčku je výška Y, ve které má blok ležet. Prázdné políčko zůstane bez bloku.',
      'Tlustší čáry jsou po 4 blocích, souřadnice X a Z jsou u okraje dílku.',
      seen.helper ? 'Šrafovaná řada nad prvním řádkem je pomocná: mapa ji nevidí, dává jen odstín prvnímu řádku.' : '',
      seen.support ? 'Trojúhelníček v rohu políčka: blok padá, nejdřív pod něj polož kamení.' : '',
      list.length < printTiles('all').length && [...Array(g.n).keys()].some((t) => guideMapOf(t) === m && guideStatus(t) === 'done')
        ? 'Zelené dílky jsou už postavené, ty se netisknou. Postavený dílek si odškrtni.' : 'Postavený dílek si odškrtni.',
    ].filter(Boolean)) notes.append(el('li', '', t));
    const side = el('div', 'pp-side');
    side.append(notes);
    const top = el('div', 'pp-top');
    top.append(img, side);
    const table = el('table', 'pp-table');
    const head = el('tr');
    head.append(el('th', '', 'Blok'), el('th', 'n', 'Kusů'), el('th', 'n', 'Stacků po 64'), el('th', 'n', 'Shulkerů'));
    table.append(head);
    for (const [name, k] of sortedCounts(total)) {
      const tr = el('tr'), what = el('td');
      what.append(printSwatch(name), blockCs(name), el('small', '', ` ${name}`));
      tr.append(what, el('td', 'n', fmtN(k)), el('td', 'n', k >= 64 ? stacks(k) : ''), el('td', 'n', shulkersText(k)));
      table.append(tr);
    }
    const foot = el('tr', 'pp-sum');
    foot.append(el('td', '', 'Celkem'), el('td', 'n', fmtN(sum)), el('td', 'n', sum >= 64 ? stacks(sum) : ''), el('td', 'n', shulkersText(sum)));
    table.append(foot);
    cover.append(top, table);
    parts.push(cover);
    await img.decode().catch(() => {});
  }
  area.replaceChildren(...parts, ...tiles);
  document.documentElement.classList.add('printing');
  $('#print-dialog').close();
  window.print();
}
$('#print-go').addEventListener('click', () => {
  printGuide().catch((err) => { console.error(err); toast('Tisk se nepodařilo připravit.', { error: true }); });
});
new ResizeObserver(() => {
  if ($('#guide-dialog').open && guide && guideCellSize() !== Number($('#guide-grid').dataset.cell)) guideDraw();
}).observe($('#guide-dialog'));

/** Obrázek map zvětšený celými násobky (ostré body) na nejvýš 2048 bodů. */
async function pngBlob() {
  await fresh();
  const c = pngCanvas();
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG se nepovedl.'))), 'image/png'));
}

let pngKind = 'maps'; // obrázek ke stažení: 'maps' jen mapy, 'wall' mapy na zdi
try { if (localStorage.getItem('mapart-png') === 'wall') pngKind = 'wall'; } catch { /* soukromé okno */ }
function syncPngKind() {
  $$('[data-png]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.png === pngKind)));
}
syncPngKind();
$$('[data-png]').forEach((b) => b.addEventListener('click', () => {
  pngKind = b.dataset.png;
  try { localStorage.setItem('mapart-png', pngKind); } catch { /* nevadí */ }
  syncPngKind();
}));
const pngName = () => `${baseName()}${pngKind === 'wall' ? '-na-zdi' : ''}.png`;

function pngCanvas() {
  return pngKind === 'wall' ? wallCanvas() : mapsCanvas();
}

/**
 * Mapy na zdi jako v pohledu Na zdi: kolem půl kostky vybrané zdi, rámečky (nebo neviditelné)
 * podle náhledu. Kostky sedí na hrany map, zvětšení je celým násobkem, ať jsou body ostré.
 */
function wallCanvas() {
  const { W, H } = result;
  const cols = W / MAP, rows = H / MAP;
  const k = Math.max(1, Math.floor(1536 / ((Math.max(cols, rows) + 1) * MAP)));
  const B = MAP * k, m = B / 2; // kostka a okraj v bodech obrázku
  const c = document.createElement('canvas');
  c.width = W * k + 2 * m; c.height = H * k + 2 * m;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const tile = wallTile(wallKind);
  const gray = wallKind === 'gray';
  if (gray) { x.fillStyle = '#6e6a64'; x.fillRect(0, 0, c.width, c.height); }
  for (let by = -1; by <= rows; by++) for (let bx = -1; bx <= cols; bx++) x.drawImage(tile, m + bx * B, m + by * B, B, B);
  if (gray) {
    // spáry mezi kostkami jako v náhledu
    const t = Math.max(2, Math.round(B / 64));
    x.fillStyle = '#625e58';
    for (let i = 0; i <= cols; i++) x.fillRect(m + i * B - t / 2, 0, t, c.height);
    for (let i = 0; i <= rows; i++) x.fillRect(0, m + i * B - t / 2, c.width, t);
  }
  const src = document.createElement('canvas');
  src.width = W; src.height = H;
  src.getContext('2d').putImageData(new ImageData(invisibleFrames ? result.rgba : withFrames(result.rgba, W, H), W, H), 0, 0);
  if (!invisibleFrames) {
    x.save();
    x.shadowColor = 'rgb(0 0 0 / .42)';
    x.shadowBlur = B * 0.08;
    x.shadowOffsetY = B * 0.03;
    x.fillStyle = '#000';
    x.fillRect(m, m, W * k, H * k);
    x.restore();
  }
  x.drawImage(src, m, m, W * k, H * k);
  return c;
}

function mapsCanvas() {
  const { W, H } = result;
  const k = Math.max(1, Math.floor(2048 / Math.max(W, H)));
  const src = document.createElement('canvas');
  src.width = W; src.height = H;
  src.getContext('2d').putImageData(new ImageData(result.rgba, W, H), 0, 0);
  const c = document.createElement('canvas');
  c.width = W * k; c.height = H * k;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, 0, W * k, H * k);
  return c;
}

/** Totéž hned, bez čekání: Safari dovolí sdílet jen v tu chvíli, kdy se klikne. */
function pngFileNow(name) {
  const url = pngCanvas().toDataURL('image/png');
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, { type: 'image/png' });
}

$('#export-png').addEventListener('click', async () => {
  if (!result) return;
  download(await pngBlob(), pngName());
});

// Kopírování do schránky, ať jde obrázek rovnou vložit do zprávy. Safari chce položku hned při kliknutí,
// proto dostane slib obrázku, ne hotový obrázek.
const canCopy = Boolean(navigator.clipboard?.write && 'ClipboardItem' in window);
$('#copy-png').hidden = !canCopy;
// některé vestavěné prohlížeče schránku zakazují úplně, tam tlačítko nemá smysl (Safari dotaz nezná, to nevadí)
if (canCopy) navigator.permissions?.query({ name: 'clipboard-write' }).then((p) => { if (p.state === 'denied') $('#copy-png').hidden = true; }, () => {});
$('#copy-png').addEventListener('click', async () => {
  if (!result) return;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]);
    toast(`Obrázek je ve schránce. Vlož ho třeba do zprávy${TOUCH ? '' : ` (${MAC ? '⌘V' : 'Ctrl+V'})`}.`);
  } catch {
    toast('Do schránky to nešlo. Stáhni obrázek jako PNG.', { error: true });
  }
});

// Na telefonu a tabletu je u obrázku nejužitečnější sdílení: odtud jde uložit do fotek nebo poslat
// do zprávy. Stažený obrázek skončí ve stažených souborech, kde ho skoro nikdo nehledá.
let canSharePng = false;
try { canSharePng = TOUCH && !!navigator.share && !!navigator.canShare?.({ files: [new File([''], 'mapa.png', { type: 'image/png' })] }); } catch { canSharePng = false; }
if (canSharePng) {
  $('#share-png').hidden = false;
  $('#copy-png').hidden = true;
}
$('#share-png').addEventListener('click', async () => {
  if (!result) return;
  const name = pngName();
  const file = isFresh() ? pngFileNow(name) : new File([await pngBlob()], name, { type: 'image/png' });
  try {
    await navigator.share({ files: [file], title: state.item.name.trim() || 'Mapy do Minecraftu' });
  } catch (err) {
    if (err?.name === 'AbortError') return;
    download(file, name);
    toast('Poslat se nepovedlo, obrázek jsem místo toho stáhl.');
  }
});

// ---------- otevření ----------
/** Co je rozdělané, ať jde otevření jiného souboru vrátit. */
function stash() {
  commit();
  return $('#viewer').hidden ? null : { state: snapshot(), source, project, fromStart: untouchedStart() ? fromStart : '' };
}

function unstash(prev) {
  const other = prev.project !== project; // otevřený soubor je jiná mapa
  if (other) setProject(prev.project);
  source = prev.source;
  setState(sanitize(JSON.parse(prev.state)));
  selected = -1;
  autoView = true;
  showEditor();
  syncPanel();
  render();
  if (other) {
    resetHistory();
    fromStart = prev.fromStart || '';
  } else commit();
  saveNow();
}

// Vrátit z hlášky: když se od výměny nic dalšího nezměnilo, je to obyčejné Zpět (Znovu ji zase vrátí)
function undoSwap(prev) {
  commit();
  const last = past.at(-1);
  if (!shape && !placing && prev.project === project && last?.s === prev.state && last.src === prev.source) undo();
  else unstash(prev);
}
const undoAction = (prev) => (prev ? { action: { label: 'Vrátit', run: () => undoSwap(prev) } } : {});

async function openProject(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('Soubor není MapArt (.mapart.json).');
  }
  if (data?.format === BACKUP_FORMAT) { await restoreBackup(data); return; }
  const parsed = parseFile(data);
  let settings = parsed.project?.settings;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) settings = null;
  const src = parsed.project?.source;
  // obrázek se načte dřív, než se cokoli změní: když se otevření nepovede, rozdělaná mapa zůstane, jak byla
  let loaded = null, broken = false;
  if (settings && src?.url) {
    try { loaded = await loadSource(String(src.url), src.name); } catch { broken = true; settings = null; }
  }
  if (!settings) {
    // jen hotové mapy (bez projektu, nebo je obrázek v něm poškozený): ukázat je jako ostrý obrázek, vyjdou bod po bodu stejně
    const bytes = joinTiles(parsed.maps, parsed.columns, parsed.rows);
    const c = document.createElement('canvas');
    c.width = parsed.columns * MAP; c.height = parsed.rows * MAP;
    c.getContext('2d').putImageData(new ImageData(bytesToRgba(bytes), c.width, c.height), 0, 0);
    loaded = await loadSource(c.toDataURL('image/png'), 'mapy ze souboru.png');
  }
  const prev = stash();
  if (prev) {
    if (await archiveNow() === false || prev.project !== project) return;
    if (prev.source !== source || prev.state !== snapshot()) {
      toast('Mapa se mezitím změnila. Otevři soubor ještě jednou.');
      return;
    }
    setProject();
  }
  source = loaded;
  setState(settings ? sanitize(settings) : { ...defaults(), columns: parsed.columns, rows: parsed.rows, fit: 'stretch', pixelArt: true, dither: 'none' });
  state.item = { name: parsed.item.name, nameColor: oneOf(parsed.item.nameColor, Object.keys(TEXT_COLORS), 'gold'), lore: parsed.item.lore.join('\n') };
  state.player = parsed.player ?? '';
  selected = -1;
  autoView = true;
  showEditor();
  syncPanel();
  render();
  resetHistory();
  saveNow();
  const title = parsed.title || file.name;
  toast(broken ? `Otevřeno: ${title}. Obrázek v souboru je poškozený, ukazuju hotové mapy (nápisy v nich už nejdou upravit).` : `Otevřeno: ${title}`, undoAction(prev));
}

/**
 * SVG bez pevné velikosti prohlížeč vykreslí jen 300 × 150 bodů. Dostane velikost podle viewBoxu
 * (rasterScale: delší strana 2048, u pruhu aspoň 256 na kratší), takže zůstane ostré i na víc mapách.
 */
async function svgDataUrl(file) {
  const doc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('Soubor SVG je poškozený, nejde přečíst.');
  const vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const abs = (v) => (v && !/%/.test(v) ? parseFloat(v) : NaN);
  let w = abs(svg.getAttribute('width')), h = abs(svg.getAttribute('height'));
  if (!(w > 0 && h > 0)) {
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { w = vb[2]; h = vb[3]; } else { w = 300; h = 150; }
  }
  if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const k = rasterScale(w, h);
  svg.setAttribute('width', String(Math.max(1, Math.round(w * k))));
  svg.setAttribute('height', String(Math.max(1, Math.round(h * k))));
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
}

/**
 * Jak obrázek vypadá, podle zmenšené kopie do 256 bodů: flat = kresba, logo nebo nápis (pár čistých
 * barev), ne fotka; empty = (skoro) celý průhledný, na mapách by z něj nic nebylo.
 */
function imageLook(src) {
  const lvl = src.mips.find((m) => Math.max(m.naturalWidth || m.width, m.naturalHeight || m.height) <= 256) ?? src.mips[src.mips.length - 1];
  const w = lvl.naturalWidth || lvl.width, h = lvl.naturalHeight || lvl.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(lvl, 0, 0, w, h);
  const data = x.getImageData(0, 0, w, h).data;
  let seen = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] >= 128) seen++;
  return { flat: topColorShare(data) >= 0.85, empty: seen < Math.max(1, (w * h) / 5000) };
}

async function openImage(file, { grid = null, message = '' } = {}) {
  const svg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  // velkou fotku čte loadSource rovnou ze souboru, malou je rychlejší přečíst najednou
  const input = svg ? await svgDataUrl(file) : file.size > 1.5e6 ? file : await readDataUrl(file);
  const prev = stash();
  await setSource(input, file.name, svg ? input.length : file.size);
  Object.assign(state, { zoom: 1, offsetX: 0, offsetY: 0, rotate: 0, flip: false, cutout: false, layers: [blankLayer()], activeLayer: 0 });
  if (grid) Object.assign(state, { columns: grid[0], rows: grid[1], fit: 'cover' }); // koláž: fotky přesně na mapy
  decodePaint();
  const small = Math.max(source.w, source.h) <= 160;
  const look = imageLook(source);
  const flat = !small && look.flat;
  // druh obrázku: malý = pixel art, málo barev = kresba (logu zůstane logo), jinak fotka.
  // Fotku od barevné kresby s přechody spolehlivě poznat nejde, proto hláška nabídne Kresbu.
  // Vlastní rozptyl (třeba Atkinson) zůstane, když se k obrázku hodí.
  const was = presetOf(state);
  const custom = !was && DOTTED(state.dither) && state.dither !== 'smart'; // vybraný rozptyl s tečkami mimo druhy
  const kind = small ? 'pixel' : flat ? (was === 'logo' ? 'logo' : 'drawing') : custom ? '' : 'photo';
  if (kind) { state.dither = PRESETS[kind].dither; state.pixelArt = PRESETS[kind].pixelArt; }
  else state.pixelArt = false;
  autoView = true;
  showEditor();
  syncPanel();
  render();
  if (prev && !prev.source) $('#adjust-section').open = true;
  // v rozdělané mapě je výměna obrázku krok v historii: Zpět vrátí předchozí obrázek i s kresbou
  if (prev) commit(); else resetHistory();
  saveNow();
  // hláška vždy řekne, jaký druh se vybral: když nesedí, dítě ví, co přepnout
  const note = look.empty ? 'je celý průhledný, na mapách z něj nic nebude'
    : kind === 'pixel' ? 'je malý, vybral jsem druh Pixel art (ostré pixely, bez teček)'
    : kind === 'photo' ? 'vypadá jako fotka, vybral jsem druh Fotka'
    : kind ? `vypadá jako kresba nebo logo, vybral jsem druh ${PRESETS[kind].label}` : '';
  // kresbu s přechody od fotky poznat nejde: bez rozdělané mapy hláška nabídne Kresbu jedním klepnutím
  const tryDrawing = {
    action: {
      label: 'Zkusit Kresbu',
      run: () => {
        applyPreset('drawing');
        toast('Druh Kresba: plochy čisté, tečky jen v přechodech.', { action: { label: 'Vrátit Fotku', run: () => applyPreset('photo') } });
      },
    },
  };
  if (message) toast(message, undoAction(prev));
  else if (prev) toast(`Nový obrázek: ${source.name}. ${note.charAt(0).toUpperCase()}${note.slice(1)}${note ? '.' : ''}`.trim(), undoAction(prev));
  else if (note) toast(`Obrázek ${note}.`, kind === 'photo' && !look.empty ? tryDrawing : {});
}

async function openFile(file) {
  if (!file) return;
  opened = true;
  const heic = /\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type);
  // velká fotka se na pomalejším telefonu otevírá i pár sekund a stránka mezitím stojí:
  // hláška se proto ukáže hned a vykreslí se dřív, než začne počítání
  const waiting = `Otevírám ${file.name}…`;
  if (file.size > 1.5e6) {
    toast(waiting);
    await nextPaint();
  }
  const json = /\.json$/i.test(file.name) || file.type === 'application/json';
  try {
    if (!file.size) throw new Error(`Soubor ${file.name} je prázdný, nic v něm není.`);
    if (json) await openProject(file);
    else if (file.type && !file.type.startsWith('image/') && !heic) {
      throw new Error('Tohle není obrázek. MapArt otevře obrázek (PNG, JPG, GIF, WebP, SVG) nebo uložený soubor .mapart.json.');
    } else await openImage(file);
  } catch (err) {
    const msg = heic
      ? 'Fotku ve formátu HEIC z iPhonu tenhle prohlížeč neumí otevřít. Ulož ji jako JPG, nebo ji vyber přímo v iPhonu, ten ji převede sám.'
      : openError(err, json);
    toast(msg, { error: true });
  } finally {
    if ($('#toast').textContent === waiting) hideToast();
  }
}

/**
 * Hláška pro chybu při otevírání: vlastní hlášky aplikace (česky) projdou, technické chyby
 * prohlížeče (anglicky, třeba „The operation is insecure.“) se nahradí srozumitelnou radou.
 */
function openError(err, json = false) {
  if (err?.name === 'SecurityError') return 'Tenhle obrázek prohlížeč nedovolí přečíst (bývá to SVG s vloženým textem nebo stránkou). Ulož ho jako PNG a zkus to znovu.';
  if (err instanceof RangeError || err?.name === 'QuotaExceededError' || /memory|allocat/i.test(err?.message ?? '')) {
    return 'Obrázek je na tohle zařízení moc velký, došla paměť. Zmenši ho a zkus to znovu.';
  }
  if (err instanceof DOMException || err instanceof TypeError || !err?.message) {
    console.error(err);
    return json ? 'Soubor .mapart.json je poškozený, nejde otevřít.' : 'Soubor nejde otevřít. Ulož obrázek jako PNG nebo JPG a zkus to znovu.';
  }
  return err.message;
}

/** Počká na vykreslení stránky (ve skryté kartě nejvýš 100 ms, tam se nevykresluje). */
const nextPaint = () => Promise.race([
  new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))),
  new Promise((r) => setTimeout(r, 100)),
]);

$('#pick-btn').addEventListener('click', () => $('#file-image').click());

// Ukázka z úvodní stránky. Pokud se ilustrace ještě nenačetla, je k dispozici i kreslená krajina.
async function openSample() {
  opened = true;
  const landscape = $('.landscape');
  const ready = landscape.complete && landscape.naturalWidth > 0;
  const sample = sampleLandscape(768, ready ? landscape : null);
  const url = sample.toDataURL('image/jpeg', 0.9);
  await setSource(url, SAMPLE_NAME, url.length);
  const columns = ready ? 3 : 2;
  setState({ ...defaults(), columns, rows: 2, dither: ready ? 'smart' : 'floyd' });
  selected = -1;
  autoView = true;
  showEditor();
  syncPanel();
  render();
  resetHistory();
  fromStart = 'sample';
  saveNow();
  toast(`Ukázka na ${columns} × 2 mapách. Vyzkoušej vyladění barev v části Styl a barvy.`);
}
$('#sample-btn').addEventListener('click', () => {
  openSample().catch((err) => toast(openError(err), { error: true }));
});
$('#image-btn').addEventListener('click', () => $('#file-image').click());
$('#open-btn').addEventListener('click', () => $('#file-project').click());
for (const id of ['#file-image', '#file-project']) {
  $(id).addEventListener('change', (e) => {
    const files = [...e.target.files];
    if (id === '#file-image' && files.length > 1) openCollage(files);
    else openFile(files[0]);
    e.target.value = '';
  });
}
$('#file-collage').addEventListener('change', (e) => {
  if (e.target.files.length) openCollage([...e.target.files]);
  e.target.value = '';
});
$('#collage-btn').addEventListener('click', () => $('#file-collage').click());

// ---------- koláž z více fotek ----------
// Fotky se poskládají do mřížky, každá na své mapy (čtverec na střed, u fotky na výšku o kus výš,
// kde bývají obličeje). Výsledek je jeden obrázek, dál se upravuje jako každý jiný.
const COLLAGE_MAX = 16;
const COLLAGE_THUMB = 160;
const collage = { photos: [], order: [], c: 1, r: 1, k: 1, pick: -1, busy: false };
const fotek = (n) => `${n} ${plural(n, 'fotka', 'fotky', 'fotek')}`;

/** Rozložení pro n fotek: c × r map bez prázdného řádku i sloupce, nejdřív nejčtvercovější s nejméně prázdnými místy. */
function collageLayouts(n) {
  const out = [];
  for (let r = 1; r <= 8; r++) {
    for (let c = 1; c <= 8; c++) {
      if (c * r < n || (c - 1) * r >= n || c * (r - 1) >= n) continue;
      out.push({ c, r, score: Math.abs(Math.log(c / r)) + (c * r - n) * 1.2 });
    }
  }
  return out.sort((a, b) => a.score - b.score || b.c - a.c).slice(0, 6);
}

/** Čtverec z fotky zmenšený na size bodů: na střed, u fotky na výšku o kus výš; zmenšuje se půlením po krocích. */
function squareCrop(img, size) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  let cs = Math.min(w, h), sx = (w - cs) / 2, sy = (h - cs) * (h > w ? 0.4 : 0.5), cur = img;
  const smooth = Math.max(w, h) > 160; // malý pixel art zůstane ostrý
  while (smooth && cs / 2 >= size) {
    const n = Math.max(1, Math.round(cs / 2));
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, sx, sy, cs, cs, 0, 0, n, n);
    cur = c; sx = 0; sy = 0; cs = n;
  }
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const x = out.getContext('2d');
  x.imageSmoothingEnabled = smooth;
  x.imageSmoothingQuality = 'high';
  x.drawImage(cur, sx, sy, cs, cs, 0, 0, size, size);
  return out;
}

/** Fotka ze souboru jako čtverec size × size (vždy jen jedna rozbalená naráz, na telefonu by jinak došla paměť). */
async function photoSquare(file, size) {
  const svg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  const url = svg ? await svgDataUrl(file) : URL.createObjectURL(file);
  try {
    return squareCrop(await decodeImage(url), size);
  } finally {
    if (!svg) URL.revokeObjectURL(url);
  }
}

/** Po změně počtu fotek: rozložení zůstane, když se do něj vejdou bez prázdného řádku, jinak to nejlepší. Pořadí zůstane. */
function relayoutCollage() {
  const seq = collage.order.filter(Boolean);
  for (const p of collage.photos) if (!seq.includes(p)) seq.push(p);
  const n = seq.length;
  const fits = (l) => l.c * l.r >= n && (l.c - 1) * l.r < n && l.c * (l.r - 1) < n;
  if (!n) Object.assign(collage, { c: 1, r: 1 });
  else if (!fits(collage)) Object.assign(collage, collageLayouts(n)[0]);
  if (collage.c * collage.k > 8 || collage.r * collage.k > 8) collage.k = 1;
  collage.order = Array.from({ length: collage.c * collage.r }, (_, i) => seq[i] ?? null);
  collage.pick = -1;
}

function renderCollage() {
  const { c, r, k, order, photos } = collage;
  const n = photos.length;
  const grid = $('#collage-grid');
  grid.style.setProperty('--c', String(c));
  grid.replaceChildren(...order.map((p, i) => {
    const cell = document.createElement('div');
    cell.className = `collage-cell${p ? '' : ' empty'}`;
    cell.setAttribute('role', 'listitem');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'collage-photo';
    b.dataset.i = String(i);
    b.setAttribute('aria-pressed', String(collage.pick === i));
    cell.append(b);
    if (!p) {
      b.textContent = 'prázdné';
      b.setAttribute('aria-label', `${i + 1}. prázdné místo`);
      return cell;
    }
    b.setAttribute('aria-label', `${i + 1}. ${p.name}`);
    b.title = p.name;
    if (p.thumb) b.append(p.thumb);
    else b.textContent = 'Načítám…';
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'collage-remove';
    x.dataset.remove = String(i);
    x.setAttribute('aria-label', `Odebrat ${p.name}`);
    x.title = 'Odebrat z koláže';
    x.textContent = '✕';
    cell.append(x);
    return cell;
  }));
  $('#collage-layouts').replaceChildren(...(n ? collageLayouts(n) : []).map((l) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.c = String(l.c);
    b.dataset.r = String(l.r);
    b.textContent = l.r === 1 && l.c > 1 ? `${l.c} vedle sebe` : l.c === 1 && l.r > 1 ? `${l.r} pod sebou` : `${l.c} × ${l.r}`;
    b.setAttribute('aria-pressed', String(l.c === c && l.r === r));
    return b;
  }));
  $('#collage-size-field').hidden = !n || c * 2 > 8 || r * 2 > 8;
  $$('#collage-size [data-k]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.k) === k)));
  const cols = c * k, rows = r * k, maps = cols * rows, empty = order.filter((p) => !p).length;
  $('#collage-info').textContent = !n ? 'Přidej fotky tlačítkem + Přidat fotky.'
    : `${fotek(n)} na ${maps === 1 ? 'jedné mapě' : `${cols} × ${rows} mapách (${maps} ${plural(maps, 'mapa', 'mapy', 'map')})`}${n > 1 ? `, každá fotka na ${k === 1 ? 'jedné mapě' : '2 × 2 mapách'}` : ''}.`
      + (empty ? ` ${empty === 1 ? 'Jedno místo zůstane bílé' : `${empty} místa zůstanou bílá`}, můžeš tam dát nápis.` : '');
  $('#collage-make').disabled = !n || collage.busy || photos.some((p) => !p.thumb);
  $('#collage-make').textContent = collage.busy ? 'Skládám…' : 'Udělat koláž';
  $('#collage-add').disabled = n >= COLLAGE_MAX || collage.busy;
}

/** Fotky do koláže (otevře okno, když není otevřené). Náhledy se dělají po jedné, okno je ukazuje postupně. */
async function openCollage(files) {
  const dlg = $('#collage-dialog');
  if (!dlg.open) {
    if (document.querySelector('dialog[open]')) return;
    Object.assign(collage, { photos: [], order: [], c: 1, r: 1, k: 1, pick: -1, busy: false });
  }
  const isImage = (f) => (f.type ? f.type.startsWith('image/') : /\.(png|jpe?g|gif|webp|avif|bmp|svg|hei[cf])$/i.test(f.name));
  const images = files.filter(isImage);
  const room = COLLAGE_MAX - collage.photos.length;
  const added = images.slice(0, Math.max(0, room)).map((file) => ({ file, name: file.name, thumb: null }));
  collage.photos.push(...added);
  relayoutCollage();
  renderCollage();
  if (!dlg.open) dlg.showModal();
  if (images.length > room) toast(`Koláž má nejvýš ${COLLAGE_MAX} fotek, ${images.length - room === 1 ? 'jednu jsem vynechal' : `${images.length - room} jsem vynechal`}.`);
  else if (images.length < files.length) toast('Do koláže jdou jen obrázky, ostatní soubory jsem vynechal.');
  const failed = [];
  for (const p of added) {
    try {
      p.thumb = await photoSquare(p.file, COLLAGE_THUMB);
    } catch {
      failed.push(p);
    }
    if (dlg.open) renderCollage();
  }
  if (failed.length) {
    collage.photos = collage.photos.filter((p) => !failed.includes(p));
    collage.order = collage.order.map((p) => (failed.includes(p) ? null : p));
    relayoutCollage();
    renderCollage();
    const heic = failed.some((p) => /\.(heic|heif)$/i.test(p.name) || /hei[cf]/i.test(p.file.type));
    toast(`${failed.length === 1 ? `Fotku ${failed[0].name} nejde otevřít` : `${fotek(failed.length)} nejde otevřít`}, v koláži nebude${failed.length === 1 ? '' : 'ou'}.${heic ? ' Fotky HEIC z iPhonu ulož jako JPG, nebo je vyber přímo v iPhonu.' : ''}`, { error: true });
  }
}

/** Složí koláž do jednoho obrázku: na mapu aspoň 2 body fotky na bod mapy, celkem nejvýš 2048 bodů na delší straně. */
async function composeCollage() {
  const { c, r, k, order } = collage;
  const cell = Math.min(512 * k, Math.floor(2048 / Math.max(c, r)));
  const canvas = document.createElement('canvas');
  canvas.width = cell * c;
  canvas.height = cell * r;
  const x = canvas.getContext('2d');
  x.fillStyle = '#fff'; // prázdné místo a průhledné kusy fotek
  x.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < order.length; i++) {
    if (order[i]) x.drawImage(await photoSquare(order[i].file, cell), (i % c) * cell, Math.floor(i / c) * cell);
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Koláž se nepovedlo složit, zkus méně fotek.');
  const n = order.filter(Boolean).length;
  return new File([blob], `Koláž (${fotek(n)})`, { type: 'image/jpeg' });
}

$('#collage-grid').addEventListener('click', (e) => {
  const rm = e.target.closest('[data-remove]');
  if (rm) {
    const i = Number(rm.dataset.remove);
    const p = collage.order[i];
    collage.photos.splice(collage.photos.indexOf(p), 1);
    collage.order[i] = null;
    relayoutCollage();
    renderCollage();
    // fokus na místo, kde fotka byla (nebo na poslední), ať se z klávesnice nedostane pryč z okna
    ($(`#collage-grid .collage-photo[data-i="${Math.min(i, collage.order.length - 1)}"]`) ?? $('#collage-add')).focus();
    return;
  }
  const b = e.target.closest('.collage-photo');
  if (!b) return;
  const i = Number(b.dataset.i);
  if (collage.pick < 0) {
    if (collage.order[i]) collage.pick = i;
  } else if (collage.pick === i) collage.pick = -1;
  else {
    const o = collage.order;
    [o[collage.pick], o[i]] = [o[i], o[collage.pick]];
    collage.pick = -1;
  }
  renderCollage();
  $(`#collage-grid .collage-photo[data-i="${i}"]`)?.focus();
});
$('#collage-layouts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-c]');
  if (!b) return;
  collage.c = Number(b.dataset.c);
  collage.r = Number(b.dataset.r);
  relayoutCollage();
  renderCollage();
  $(`#collage-layouts [data-c="${collage.c}"][data-r="${collage.r}"]`)?.focus();
});
$('#collage-size').addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]');
  if (!b) return;
  collage.k = Number(b.dataset.k);
  renderCollage();
});
$('#collage-add').addEventListener('click', () => $('#file-collage').click());
for (const b of $$('#collage-dialog [data-close]')) b.addEventListener('click', () => $('#collage-dialog').close());
$('#collage-dialog').addEventListener('close', () => {
  if (!collage.busy) Object.assign(collage, { photos: [], order: [], pick: -1 }); // fotky z paměti pryč
});
$('#collage-make').addEventListener('click', async () => {
  if (collage.busy) return;
  collage.busy = true;
  renderCollage();
  const n = collage.photos.length;
  try {
    const file = await composeCollage();
    const cols = collage.c * collage.k, rows = collage.r * collage.k;
    collage.busy = false;
    $('#collage-dialog').close();
    opened = true;
    await openImage(file, {
      grid: [cols, rows],
      message: `Koláž: ${fotek(n)} na ${cols * rows === 1 ? 'jedné mapě' : `${cols} × ${rows} mapách`}. Nápis přidáš v části Nápisy a QR kódy.`,
    });
  } catch (err) {
    collage.busy = false;
    if ($('#collage-dialog').open) renderCollage();
    toast(openError(err), { error: true });
  }
});

// Obrázek přetažený z jiné stránky často nepřinese soubor, jen svou adresu (nebo kousek stránky s ním).
// Bez obsluhy by prohlížeč odešel z aplikace a obrázek otevřel sám.
let innerDrag = false; // táhne se něco z téhle stránky (náhled, text): to se jako obrázek neotevírá
document.addEventListener('dragstart', () => { innerDrag = true; });
document.addEventListener('dragend', () => { innerDrag = false; });

function dragKind(dt, target) {
  const types = [...(dt?.types ?? [])];
  if (types.includes('Files')) return 'file';
  if (innerDrag || target?.closest?.('input, textarea')) return null;
  return types.includes('text/uri-list') || types.includes('text/html') ? 'url' : null;
}

/** Adresa přetaženého obrázku: z kousku stránky (obrázek bývá v odkazu na jinou stránku), jinak odkaz sám. */
function droppedImageUrl(dt) {
  const html = dt.getData('text/html');
  if (html) {
    const src = new DOMParser().parseFromString(html, 'text/html').querySelector('img[src]')?.getAttribute('src');
    if (src) return src.trim();
  }
  return (dt.getData('text/uri-list') || '').split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#')) || null;
}

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const IMAGE_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp' };

/** Obrázek z adresy (přetažený nebo vložený odkaz). Jde jen tam, kde to stránka s obrázkem dovolí. */
async function openImageUrl(url) {
  let file;
  try {
    const r = await fetch(url, { credentials: 'omit' });
    if (!r.ok) throw new Error(String(r.status));
    const blob = await r.blob();
    const path = /^data:/i.test(url) ? '' : safeDecode(new URL(url).pathname.split('/').pop() || '');
    const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase();
    // obrázek bez typu (nebo jako obecná data) pozná prohlížeč i tak, typ stačí odhadnout z přípony
    const type = blob.type.startsWith('image/') ? blob.type : IMAGE_EXT[ext] ?? blob.type;
    const name = IMAGE_EXT[ext] ? path : `obrazek-z-webu.${(type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('+xml', '')}`;
    file = new File([blob], name, { type });
  } catch {
    if (!navigator.onLine) {
      toast('Jsi bez internetu, obrázek z adresy teď nejde načíst. Vyber obrázek uložený v zařízení, nebo to zkus, až budeš online.', { error: true });
      return;
    }
    toast(TOUCH
      ? 'Obrázek z té stránky nejde načíst, stránka to nedovolí. Ulož si ho (podrž na něm prst) a pak ho tady vyber.'
      : `Obrázek z té stránky nejde načíst, stránka to nedovolí. Klikni na něj pravým tlačítkem, dej Kopírovat obrázek a vlož ho sem (${MAC ? '⌘V' : 'Ctrl+V'}), nebo si ho ulož a vyber.`, { error: true });
    return;
  }
  openFile(file);
}

document.addEventListener('dragover', (e) => {
  if (!dragKind(e.dataTransfer, e.target)) return;
  e.preventDefault();
  document.body.classList.add('file-over');
});
document.addEventListener('dragleave', (e) => {
  if (e.relatedTarget === null) document.body.classList.remove('file-over');
});
document.addEventListener('drop', (e) => {
  document.body.classList.remove('file-over');
  const kind = dragKind(e.dataTransfer, e.target);
  innerDrag = false;
  if (kind === 'file') {
    const files = [...e.dataTransfer.files];
    if (!files.length) return;
    e.preventDefault();
    const pictures = files.filter((f) => !/\.json$/i.test(f.name) && f.type !== 'application/json');
    // víc fotek najednou (nebo do otevřeného okna koláže) = koláž
    if (pictures.length > 1 || (pictures.length && $('#collage-dialog').open)) openCollage(pictures);
    else openFile(files[0]);
  } else if (kind === 'url') {
    e.preventDefault(); // jinak prohlížeč odejde na přetaženou stránku
    const url = droppedImageUrl(e.dataTransfer);
    if (url && /^(https?:|data:image\/)/i.test(url)) openImageUrl(url);
  }
});
document.addEventListener('paste', (e) => {
  if (e.target.closest?.('input, textarea')) return;
  const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
  if (item) {
    e.preventDefault();
    const blob = item.getAsFile();
    openFile(new File([blob], `vlozeny-obrazek.${(blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: blob.type }));
    return;
  }
  // zkopírovaná adresa obrázku
  const text = (e.clipboardData?.getData('text/plain') || '').trim();
  if (/^https?:\/\/\S+$/i.test(text) || /^data:image\/[a-z+.-]+;base64,/i.test(text)) {
    e.preventDefault();
    openImageUrl(text);
  }
});

// ---------- postavička ze skinu ----------
const skinChoice = { edition: 'java', part: 'head' };

function syncSkinDialog() {
  $$('[data-edition]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.edition === skinChoice.edition)));
  $$('[data-part]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.part === skinChoice.part)));
}

function openSkin() {
  if (document.querySelector('dialog[open]')) return;
  $('#skin-error').hidden = true;
  syncSkinDialog();
  $('#skin-dialog').showModal();
  $('#skin-name').focus();
  $('#skin-name').select();
}
$$('[data-skin]').forEach((b) => b.addEventListener('click', openSkin));
$$('[data-edition]').forEach((b) => b.addEventListener('click', () => { skinChoice.edition = b.dataset.edition; syncSkinDialog(); }));
$$('[data-part]').forEach((b) => b.addEventListener('click', () => { skinChoice.part = b.dataset.part; syncSkinDialog(); }));
$('#skin-name').addEventListener('input', (e) => {
  // jména z Bedrocku mají na serveru s Floodgate tečku na začátku
  if (e.target.value.startsWith('.') && skinChoice.edition !== 'bedrock') { skinChoice.edition = 'bedrock'; syncSkinDialog(); }
});

$$('#skin-dialog [data-close]').forEach((b) => b.addEventListener('click', () => $('#skin-dialog').close()));

// ---------- nápověda ----------
const MAC = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform || '');
if (MAC) {
  $$('[data-mod]').forEach((k) => { k.textContent = '⌘'; });
  $$('[title*="Ctrl+"]').forEach((el) => { el.title = el.title.replaceAll('Ctrl+Shift+', '⇧⌘').replaceAll('Ctrl+', '⌘'); });
}
if (MAC) $$('kbd[data-del]').forEach((k) => { k.textContent = '⌫'; k.title = 'Delete'; });
if (MAC) $$('kbd[data-alt]').forEach((k) => { k.textContent = '⌥'; k.title = 'Option'; });
function openHelp() {
  if (document.querySelector('dialog[open]')) return;
  $('#help-dialog').showModal();
}
$('#help-btn').addEventListener('click', openHelp);
// skok na skupinu tipů; fokus jde na nadpis, aby Tab pokračoval od něj a čtečka ho přečetla
$$('[data-jump]').forEach((b) => b.addEventListener('click', () => {
  const h = document.getElementById(b.dataset.jump);
  if (!h) return;
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
  h.scrollIntoView({ block: 'start', behavior: smooth() });
}));
$('#help-dialog [data-close]').addEventListener('click', () => $('#help-dialog').close());
// klik na ztmavené pozadí dialog zavře (jen když tam i začal, ne po označování textu)
$$('dialog.dialog').forEach((d) => {
  let down = null;
  d.addEventListener('pointerdown', (e) => { down = e.target; });
  d.addEventListener('click', (e) => { if (e.target === d && down === d) d.close(); });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  e.preventDefault();
  openHelp();
});
$('#skin-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const go = $('#skin-go');
  if (go.getAttribute('aria-busy') === 'true') return;
  go.setAttribute('aria-busy', 'true');
  go.textContent = 'Hledám skin…';
  $('#skin-error').hidden = true;
  try {
    await useSkin($('#skin-name').value, skinChoice.edition === 'bedrock', skinChoice.part, $('#skin-label').checked);
    $('#skin-dialog').close();
  } catch (err) {
    $('#skin-error').textContent = err instanceof TypeError ? 'Služba se skiny teď neodpovídá. Zkus to za chvíli.' : err.message;
    $('#skin-error').hidden = false;
  } finally {
    go.removeAttribute('aria-busy');
    go.textContent = 'Načíst skin';
  }
});

async function useSkin(rawName, bedrock, part, label) {
  const name = rawName.trim().replace(/^\./, '');
  const { url, slim } = await findSkin(name, bedrock);
  const res = await fetch(url);
  if (!res.ok) throw new Error('Skin se nepodařilo stáhnout. Zkus to za chvíli.');
  const bmp = await createImageBitmap(await res.blob());
  if (bmp.width !== 64 || (bmp.height !== 64 && bmp.height !== 32)) throw new Error('Skin má neobvyklou velikost, tenhle neumím.');
  const c = document.createElement('canvas');
  c.width = 64; c.height = bmp.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0);
  const skin = { width: 64, height: bmp.height, data: x.getImageData(0, 0, 64, bmp.height).data };

  // rozvržení se chystá na kopii, stav se změní až nakonec najednou
  const prev = stash();
  const st = prev ? sanitize(JSON.parse(prev.state)) : defaults();
  const before = prev && /^skin-(.+)\.png$/.exec(source?.name ?? '')?.[1];
  Object.assign(st, { fit: 'contain', rotate: 0, flip: false, pixelArt: true, dither: 'none', layers: [blankLayer()], activeLayer: 0 });
  if (st.background < 0) st.background = 70; // světle modrá
  if (label) {
    // jméno nahradí to ze šablony nebo z minulé postavičky, jinak přibude dole
    const W = st.columns * MAP;
    const fit = (size) => { while (size > 1 && (6 * name.length - 1) * size > W * 0.92) size--; return size; };
    const named = st.texts.find((t) => t.text === 'Jméno' || (before && t.text === before));
    if (named) {
      named.text = name;
      if (named.font === 'pixel') named.size = fit(named.size);
    } else {
      const size = fit(Math.max(1, Math.min(12, Math.min(st.columns, st.rows) * 2)));
      st.texts.push({ ...newText(), text: name, size, x: 0.5, y: 0.9, color: WHITE, effect: 'outline', effectColor: BLACK });
    }
  }
  let view = frontView(skin, { part, slim: slim ?? looksSlim(skin) });
  let note = '';
  if (!stackFigure(st, view.width, view.height)) {
    if (part === 'body' && stackFigure(st, 8, 8)) {
      view = frontView(skin, { part: 'head' });
      note = ' Celá postava se mezi nápisy nevešla, je tu jen hlava.';
    } else {
      Object.assign(st, { zoom: 0.75, offsetX: 0, offsetY: 0 });
      note = ' Mezi nápisy není místo, postavička je pod nimi. Pomůže větší mapa nebo méně nápisů.';
    }
  }
  const out = document.createElement('canvas');
  out.width = view.width; out.height = view.height;
  out.getContext('2d').putImageData(new ImageData(view.data, view.width, view.height), 0, 0);
  const dataUrl = out.toDataURL('image/png');
  const src = await loadSource(dataUrl, `skin-${name}.png`);

  opened = true;
  setState(st);
  source = src;
  selected = -1;
  autoView = true;
  showEditor();
  syncPanel();
  render();
  if (prev) commit(); else resetHistory();
  saveNow();
  toast(`Postavička hráče ${name} je načtená.${note}`, undoAction(prev));
}

/**
 * Postavička a nápisy pod sebou, ať se nepřekrývají: postavička co největší v celých násobcích bodů
 * skinu, nápisy v původním pořadí. Postavička jde tam, kde byla mezi nápisy největší mezera (u Hledá se
 * mezi nadpis a jméno, u Přání nad jméno), bez nápisů nebo s nápisem uprostřed nahoru. Celek je uprostřed.
 */
function stackFigure(st, fw, fh) {
  const W = st.columns * MAP, H = st.rows * MAP;
  const m = Math.max(3, Math.round(Math.min(W, H) * 0.03));
  const top = st.borderWidth + m, bottom = H - st.borderWidth - m;
  const gap = Math.max(3, Math.round(H * 0.025));
  const items = st.texts
    .map((t) => ({ t, box: textMask(t, W, H)?.box }))
    .filter((it) => it.box)
    .sort((a, b) => a.box.y0 - b.box.y0)
    .map((it) => {
      const es = it.t.effect === 'none' ? 0 : (it.t.effectSize ?? 1) + (it.t.effect === 'box' ? 1 : 0);
      const padTop = it.t.effect === 'outline' || it.t.effect === 'box' ? es : 0;
      return { ...it, padTop, h: it.box.y1 - it.box.y0 + padTop + es };
    });
  const textH = items.reduce((sum, it) => sum + it.h + gap, 0);
  const k = Math.floor(Math.min((bottom - top - textH) / fh, (W - 2 * (st.borderWidth + m)) / fw));
  const c = Math.min(W / fw, H / fh);
  if (k < 1 || k / c < 0.05) return false;
  let split = 0, most = -Infinity; // kolik nápisů bude nad postavičkou
  for (let i = 0; i <= items.length; i++) {
    const space = (i < items.length ? items[i].box.y0 : bottom) - (i ? items[i - 1].box.y1 : top);
    if (space > most) { most = space; split = i; }
  }
  let y = top + Math.floor((bottom - top - k * fh - textH) / 2);
  const place = (it) => {
    const cy = Math.round(it.t.y * H);
    it.t.y = (y + it.padTop - (it.box.y0 - cy)) / H;
    y += it.h + gap;
  };
  items.slice(0, split).forEach(place);
  st.zoom = k / c;
  st.offsetX = 0;
  st.offsetY = (y + (k * fh) / 2 - H / 2) / H;
  y += k * fh + gap;
  items.slice(split).forEach(place);
  return true;
}

// ---------- šablony ----------
const templateSearch = $('#template-search');
const artOnly = $('#art-only');
const categoryButtons = $$('.filters button');
const favorites = new Set();
const FAVORITES_KEY = 'mapart:favorite-templates';
try {
  const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY));
  if (Array.isArray(saved)) for (const t of templates) if (saved.includes(t.id)) favorites.add(t.id);
} catch { /* i bez úložiště fungují srdíčka po dobu návštěvy */ }

let category = 'all';
let lastTemplate = null;
const templateTiles = new Map();
const illustrations = new Map();

function illustration(tpl) {
  if (!illustrations.has(tpl)) {
    const canvas = document.createElement('canvas');
    canvas.width = tpl.columns * MAP;
    canvas.height = MAP;
    tpl.art(canvas.getContext('2d'));
    illustrations.set(tpl, canvas);
  }
  return illustrations.get(tpl);
}

function templateState(tpl) {
  const st = sanitize({ ...defaults(), ...tpl.make() });
  if (tpl.art && artOnly.checked) st.texts = [];
  return st;
}

function drawTemplate(tpl) {
  const { preview } = templateTiles.get(tpl);
  const c = tpl.art ? illustration(tpl) : null;
  const src = c && { w: c.width, h: c.height, mips: [c] };
  const { W, H, bytes } = computeBase(templateState(tpl), src);
  preview.getContext('2d').putImageData(new ImageData(bytesToRgba(bytes), W, H), 0, 0);
  preview.dataset.artOnly = String(artOnly.checked);
}

function renderTemplates() {
  if (!templateTiles.size) {
    for (const tpl of templates) {
      const tile = $('#template-tile').content.firstElementChild.cloneNode(true);
      const open = $('.template', tile);
      const heart = $('.favorite', tile);
      const preview = $('canvas', open);
      tile.classList.toggle('wide', tpl.columns > 1);
      open.dataset.template = tpl.id;
      $('span', open).textContent = tpl.name;
      open.title = `${tpl.name} · ${tpl.columns} × 1`;
      preview.width = tpl.columns * MAP;
      preview.height = MAP;
      open.addEventListener('click', () => {
        lastTemplate = open;
        startTemplate(tpl);
      });
      const syncHeart = () => {
        const saved = favorites.has(tpl.id);
        heart.setAttribute('aria-pressed', String(saved));
        heart.setAttribute('aria-label', `Oblíbené – ${tpl.name}`);
        heart.title = saved ? 'Odebrat z oblíbených' : 'Přidat do oblíbených';
      };
      syncHeart();
      heart.addEventListener('click', () => {
        if (favorites.has(tpl.id)) favorites.delete(tpl.id);
        else favorites.add(tpl.id);
        try { localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites])); } catch {
          toast('Oblíbené šablony si pamatuji jen do zavření stránky.');
        }
        syncHeart();
        if (category === 'favorites') {
          const hearts = $$('.tile:not([hidden]) .favorite');
          const i = hearts.indexOf(heart);
          filterTemplates();
          (hearts[i + 1] ?? hearts[i - 1] ?? $('#clear-filters')).focus();
        }
      });
      templateTiles.set(tpl, { tile, preview });
      $('#templates').append(tile);
    }
  }
  filterTemplates();
}

// Nejprve spočítáme první řadu. Zbytek po malých dávkách, aby šlo hned vybírat a psát.
let templateFrame = 0;
function filterTemplates() {
  cancelAnimationFrame(templateFrame);
  const filters = { category, query: templateSearch.value, artOnly: artOnly.checked, favorites };
  const pending = [];
  let count = 0;
  for (const [tpl, { tile, preview }] of templateTiles) {
    tile.hidden = !matchesTemplate(tpl, filters);
    if (tile.hidden) continue;
    count++;
    if (preview.dataset.artOnly !== String(filters.artOnly)) pending.push(tpl);
  }
  $('#template-count').textContent = count;
  $('#template-status').textContent = `Počet šablon: ${count}`;
  $('.gallery-empty').hidden = count > 0;
  if (!count) {
    $('.gallery-empty p').textContent = category === 'favorites' && !favorites.size
      ? 'Oblíbené šablony si sem přidáš srdíčkem u názvu.'
      : 'Tady nic neodpovídá výběru. Zkus jiné slovo nebo kategorii.';
  }
  function batch() {
    if (!$('#viewer').hidden) return;
    const until = performance.now() + 8;
    while (pending.length && performance.now() < until) drawTemplate(pending.shift());
    if (pending.length) templateFrame = requestAnimationFrame(batch);
  }
  batch();
}

function setCategory(next) {
  category = next;
  if (category === 'classic') artOnly.checked = false;
  for (const b of categoryButtons) b.setAttribute('aria-pressed', String(b.dataset.category === category));
  filterTemplates();
}
for (const filter of categoryButtons) {
  if (filter.dataset.icon) filter.prepend(stickerCanvas(STICKERS.find((s) => s.id === filter.dataset.icon)));
  filter.addEventListener('click', () => {
    const scrolled = $('.gallery-top').getBoundingClientRect().bottom < $('.top').offsetHeight;
    setCategory(filter.dataset.category);
    toggleCategories(false);
    if (scrolled) $('.gallery').scrollIntoView({ block: 'start' });
  });
}
const moreCategories = $('#more-categories');
function toggleCategories(open) {
  moreCategories.setAttribute('aria-expanded', String(open));
  if (!open && moreCategories.offsetWidth) {
    const list = $('#categories');
    const active = $('[aria-pressed=true]', list);
    list.scrollLeft += active.getBoundingClientRect().left - list.getBoundingClientRect().left - (list.clientWidth - active.clientWidth) / 2;
  }
}
moreCategories.addEventListener('click', () => toggleCategories(moreCategories.getAttribute('aria-expanded') !== 'true'));
templateSearch.addEventListener('input', filterTemplates);
artOnly.addEventListener('change', () => {
  setCategory(category === 'classic' ? 'all' : category);
  toggleCategories(false);
});
$('#clear-filters').addEventListener('click', () => {
  templateSearch.value = '';
  artOnly.checked = false;
  setCategory('all');
  toggleCategories(false);
  templateSearch.focus();
});
$('#browse-templates').addEventListener('click', () => {
  $('#gallery-title').focus({ preventScroll: true });
  $('.gallery').scrollIntoView({ block: 'start', behavior: smooth() });
});

$('[data-template="collage"]').addEventListener('click', () => $('#file-collage').click());
$('[data-template="blank"]').addEventListener('click', () => startTemplate({
  name: 'Vlastní nápis', focus: 0,
  make: () => ({ background: PAPER, texts: [{ text: 'Ahoj!', y: 0.5, size: 3, color: BLACK, effect: 'none' }] }),
}));
$('[data-template="draw"]').addEventListener('click', () => startTemplate({
  name: 'Kreslení', draw: true, make: () => ({ background: WHITE, texts: [] }),
}));

function startTemplate(tpl) {
  opened = true;
  const prev = stash();
  setState(templateState(tpl));
  source = null;
  if (tpl.art) {
    const img = illustration(tpl);
    const url = img.toDataURL();
    const name = `${tpl.name}.png`;
    source = { id: ++sourceIds, url, name, img, w: img.width, h: img.height, mips: buildMips(img) };
  }
  const nameIndex = state.texts.findIndex((t) => t.text === 'Jméno');
  selected = state.texts.length ? (tpl.focus ?? Math.max(0, nameIndex)) : -1;
  autoView = true;
  showEditor();
  syncPanel();
  render();
  resetHistory();
  fromStart = 'template';
  saveNow();
  if (tpl.draw) {
    $('#layers-section').open = true;
    // velké body 8 × 8: na jednu mapu 16 × 16 políček a na telefonu se dobře trefují prstem
    brush = 8;
    gridSnap = true;
    saveBrush();
    setTool('pencil');
    toast(`Kresli ${TOUCH ? 'prstem' : 'myší'} po velkých bodech. Barvu vybereš tlačítkem Barva, menší body tlačítkem −. Hotové obrázky (srdce, zvířátka…) dá do mapy nástroj Nálepka.`, undoAction(prev));
    return;
  }
  if (tpl.figure) {
    toast(`Šablona ${tpl.name}: doprostřed přidej postavičku hledaného hráče (jméno se napíše samo), nebo fotku v části Obrázek.`, { action: { label: 'Postavička hráče', run: openSkin } });
  } else if (selected < 0) {
    toast(`${tpl.name} · Barvy můžeš doladit nebo přidat vlastní nápis.`, {
      action: { label: 'Přidat nápis', run: () => { $('#texts-section').open = true; $('#add-text').click(); } },
    });
  } else toast(TOUCH
    ? 'Klepni na nápis a pak na Přepsat.'
    : 'Vybraný nápis můžeš rovnou přepsat. Další vybereš dvojklikem na mapě.', undoAction(prev));
  if (selected >= 0) {
    $('#adjust-section').open = false;
    $('#texts-section').open = true;
  }
  if (selected >= 0 && matchMedia('(min-width: 901px)').matches) {
    // jméno (v obchodu zboží) je to první, co se v šabloně mění
    const area = $(`.text-card[data-i="${selected}"] textarea`);
    area?.focus({ preventScroll: true });
    area?.select();
    area?.closest('.text-card').scrollIntoView({ block: 'nearest' });
  }
}

$('.brand').addEventListener('click', (e) => {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (!$('#viewer').hidden) $('#new-btn').click();
  else {
    window.scrollTo({ top: 0, behavior: smooth() });
    $('#pick-btn').focus({ preventScroll: true });
  }
});

$('#new-btn').addEventListener('click', async () => {
  if ($('#viewer').hidden) return;
  const prev = stash();
  const saved = await archiveNow();
  if (prev.project !== project) return;
  if (saved === false) {
    toast('Mapu se nepodařilo uložit. Než odejdeš, stáhni si ji tlačítkem Stáhnout nahoře.', {
      error: true, action: { label: 'Odejít bez uložení', run: () => leaveEditor(prev, false) },
    });
    return;
  }
  leaveEditor(prev, saved);
});

function leaveEditor(prev, saved) {
  // Během ukládání nebo čekání na odpověď mohl uživatel pokračovat v úpravách.
  if (prev.project !== project) return;
  if (prev.source !== source || prev.state !== snapshot()) {
    toast('Mapa se mezitím změnila. Pro návrat na začátek znovu klepni na logo.');
    return;
  }
  setFinding(false);
  setProject();
  setState(defaults());
  source = null;
  result = null;
  selected = -1;
  // Další mapa má začít v náhledu s posunem, i když se předchozí kreslila nebo porovnávala.
  listOpen = -1;
  setHighlight(-1);
  setTool('move');
  setView('result');
  showStart();
  if (lastTemplate) {
    lastTemplate.focus({ preventScroll: true });
    lastTemplate.scrollIntoView({ block: 'center' });
    lastTemplate = null;
    if (saved === undefined && prev.fromStart === 'template') { hideToast(); return; }
  } else $('#pick-btn').focus({ preventScroll: true });
  if (saved === false) toast('Předchozí mapa se neuložila.', { error: true, ...undoAction(prev) });
  else toast(saved ? 'Začínáš novou mapu. Ta předchozí je v Rozdělaných.' : 'Začínáš novou mapu.', undoAction(prev));
}

function showEditor() {
  if (!$('#drop').hidden) {
    window.scrollTo(0, 0);
    tuningTab = 'tones';
    $('#tone-hint').textContent = toneHelp;
    for (const c of $$('.preset-seg canvas')) c.getContext('2d').clearRect(0, 0, c.width, c.height);
    previewKey = '';
    $('#adjust-section').open = Boolean(source);
    if (!source && !state.texts.length) $('#size-section').open = true;
  }
  $('#drop').hidden = true;
  $('#viewer').hidden = false;
  $('#panel').hidden = false;
  $('#jump').hidden = false;
  $('#browse-templates').hidden = true;
  $('#new-btn').hidden = false;
  $('#download-top').hidden = false;
  $('#main').classList.remove('empty');
}

function showStart() {
  renderProjects();
  peekOn = false; // náhled v rohu patří k úpravám (pozorovatel o skrytí náhledu nedá vědět)
  peek.hidden = true;
  window.scrollTo(0, 0);
  $('#drop').hidden = false;
  $('#viewer').hidden = true;
  $('#panel').hidden = true;
  $('#jump').hidden = true;
  $('#browse-templates').hidden = false;
  $('#new-btn').hidden = true;
  $('#download-top').hidden = true;
  $('#main').classList.add('empty');
  renderTemplates();
}

// ---------- hláška ----------
let toastTimer = 0;
function hideToast() {
  const el = $('#toast');
  el.classList.remove('show');
  const button = $('.toast-btn', el);
  if (button) button.disabled = true; // neviditelné tlačítko nesmí zůstat v pořadí klávesy Tab
  clearTimeout(toastTimer);
}

function toast(message, { error = false, action = null } = {}) {
  const el = $('#toast');
  el.replaceChildren(document.createTextNode(message));
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-btn';
    b.textContent = action.label;
    b.addEventListener('focus', () => clearTimeout(toastTimer));
    b.addEventListener('blur', () => { if (el.classList.contains('show')) toastTimer = setTimeout(hideToast, 3000); });
    b.addEventListener('click', () => { hideToast(); action.run(); });
    el.append(b);
  }
  el.classList.toggle('error', error);
  el.classList.toggle('has-action', Boolean(action));
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 8000 : error ? 6000 : 3500);
}

// ---------- vzhled ----------
// Bez vlastní volby vzhled sleduje systém, i za běhu (telefon večer sám přepne na tmavý).
// Přepnutí na stejný vzhled, jaký má systém, volbu zase zruší. Na začátku ho nastaví index.html.
const darkScheme = matchMedia('(prefers-color-scheme: dark)');
const systemTheme = () => (darkScheme.matches ? 'dark' : 'light');
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('meta[name=theme-color]').content = theme === 'dark' ? '#11171c' : '#f6f8f7';
  if ($('#guide-dialog').open && guide) guideDraw(); // mřížka postupu má barvy vzhledu nakreslené
}
$('#theme-toggle').addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(theme);
  try {
    if (theme === systemTheme()) localStorage.removeItem('mapart:theme');
    else localStorage.setItem('mapart:theme', theme);
  } catch { /* bez úložiště */ }
});
darkScheme.addEventListener('change', () => {
  let saved = null;
  try { saved = localStorage.getItem('mapart:theme'); } catch { /* bez úložiště */ }
  if (saved !== 'dark' && saved !== 'light') applyTheme(systemTheme());
});

// ---------- start ----------
function fillSelects() {
  $('#mode').replaceChildren(...Object.entries(PALETTE_MODES).map(([k, v]) => new Option(v.label, k)));
  $('#blockset').replaceChildren(...Object.entries(BLOCK_SETS).map(([k, v]) => new Option(v.label, k)));
  $('#maxblocks').replaceChildren(...MAX_IDS.map((n) => new Option(n ? `Nejvýš ${n}` : 'Bez omezení', String(n))));
  $('#item-color').replaceChildren(...Object.keys(TEXT_COLORS).map((k) => new Option(TEXT_COLOR_NAMES[k], k)));
}

async function init() {
  fillSelects();
  let tab;
  try { tab = JSON.parse(sessionStorage.getItem(TAB_KEY)); } catch { /* nová karta */ }
  if (!tab) tab = await projects.legacyTab();
  if (opened) return;
  const data = tab?.id ? await projects.load(tab.id) : tab?.data;
  if (opened) return;
  if (data) {
    try {
      const restored = data.source?.url ? await loadSource(data.source.url, data.source.name) : null;
      if (opened) return;
      source = restored;
      setState(sanitize(JSON.parse(data.state)));
      if (tab.id) setProject({ id: tab.id, saved: data, clean: projectData() });
      if (state.layers.length > 1) $('#layers-section').open = true;
      showEditor();
      syncPanel();
      render();
      resetHistory();
      fromStart = tab.start || '';
      return;
    } catch {
      if (opened) return;
      source = null;
      setState(defaults());
    }
  }
  rememberTab({});
  if (!opened) showStart();
}

init();

// ---------- bez internetu ----------
// sw.js si pamatuje soubory aplikace: jednou otevřená stránka se příště načte i bez sítě.
// Rozdělané mapy jsou v prohlížeči a stahování souboru síť nepotřebuje, takže jde dělat všechno
// kromě obrázku z adresy (a poslat soubor správci jde, až bude internet).
function registerOffline() {
  navigator.serviceWorker.register('sw.js').catch(() => {}); // anonymní okno, starý prohlížeč: jen bez offline
}
if ('serviceWorker' in navigator && isSecureContext) {
  if (document.readyState === 'complete') registerOffline();
  else addEventListener('load', registerOffline, { once: true });
}
addEventListener('offline', () => toast('Jsi bez internetu. MapArt funguje dál a soubor jde i stáhnout, jen obrázek z adresy teď nepůjde.'));
