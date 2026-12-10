// Vlastní pixelové písmo 5×7 s českou diakritikou. Na mapě je ostré i v nejmenší velikosti.
// Řádky glyfu odshora: 0–6 výška verzálek, 7–8 dotažnice (g, j, p, q, y). Čárky a háčky jdou nad řádek 0.

const GLYPHS = {
  A: '.###.|#...#|#...#|#####|#...#|#...#|#...#',
  B: '####.|#...#|#...#|####.|#...#|#...#|####.',
  C: '.###.|#...#|#....|#....|#....|#...#|.###.',
  D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
  E: '#####|#....|#....|####.|#....|#....|#####',
  F: '#####|#....|#....|####.|#....|#....|#....',
  G: '.###.|#...#|#....|#.###|#...#|#...#|.####',
  H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
  I: '###|.#.|.#.|.#.|.#.|.#.|###',
  J: '..###|...#.|...#.|...#.|#..#.|#..#.|.##..',
  K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#',
  L: '#....|#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#',
  N: '#...#|#...#|##..#|#.#.#|#..##|#...#|#...#',
  O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
  P: '####.|#...#|#...#|####.|#....|#....|#....',
  Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#',
  R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  S: '.####|#....|#....|.###.|....#|....#|####.',
  T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
  U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.',
  V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
  W: '#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.',
  X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..',
  Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  a: '.....|.....|.###.|....#|.####|#...#|.####',
  b: '#....|#....|####.|#...#|#...#|#...#|####.',
  c: '.....|.....|.####|#....|#....|#....|.####',
  d: '....#|....#|.####|#...#|#...#|#...#|.####',
  e: '.....|.....|.###.|#...#|#####|#....|.####',
  f: '..##|.#..|####|.#..|.#..|.#..|.#..',
  g: '.....|.....|.####|#...#|#...#|#...#|.####|....#|####.',
  h: '#....|#....|####.|#...#|#...#|#...#|#...#',
  i: '#|.|#|#|#|#|#',
  ı: '.|.|#|#|#|#|#',
  j: '.#|..|.#|.#|.#|.#|.#|.#|#.',
  ȷ: '..|..|.#|.#|.#|.#|.#|.#|#.',
  k: '#...|#...|#..#|#.#.|##..|#.#.|#..#',
  l: '#.|#.|#.|#.|#.|#.|.#',
  m: '.....|.....|##.#.|#.#.#|#.#.#|#.#.#|#.#.#',
  n: '.....|.....|####.|#...#|#...#|#...#|#...#',
  o: '.....|.....|.###.|#...#|#...#|#...#|.###.',
  p: '.....|.....|####.|#...#|#...#|#...#|####.|#....|#....',
  q: '.....|.....|.####|#...#|#...#|#...#|.####|....#|....#',
  r: '....|....|#.##|##..|#...|#...|#...',
  s: '.....|.....|.####|#....|.###.|....#|####.',
  t: '.#..|.#..|####|.#..|.#..|.#..|..##',
  u: '.....|.....|#...#|#...#|#...#|#...#|.####',
  v: '.....|.....|#...#|#...#|#...#|.#.#.|..#..',
  w: '.....|.....|#...#|#...#|#.#.#|#.#.#|.#.#.',
  x: '.....|.....|#...#|.#.#.|..#..|.#.#.|#...#',
  y: '.....|.....|#...#|#...#|#...#|#...#|.####|....#|####.',
  z: '.....|.....|#####|...#.|..#..|.#...|#####',
  0: '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.',
  1: '.#.|##.|.#.|.#.|.#.|.#.|###',
  2: '.###.|#...#|....#|...#.|..#..|.#...|#####',
  3: '####.|....#|....#|.###.|....#|....#|####.',
  4: '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.',
  5: '#####|#....|####.|....#|....#|#...#|.###.',
  6: '.###.|#....|#....|####.|#...#|#...#|.###.',
  7: '#####|....#|...#.|..#..|.#...|.#...|.#...',
  8: '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
  9: '.###.|#...#|#...#|.####|....#|....#|.###.',
  ' ': '...',
  '.': '.|.|.|.|.|.|#',
  ',': '..|..|..|..|..|..|.#|#.',
  '!': '#|#|#|#|#|.|#',
  '?': '.###.|#...#|....#|...#.|..#..|.....|..#..',
  ':': '.|.|#|.|.|.|#',
  ';': '..|..|.#|..|..|..|.#|#.',
  '-': '....|....|....|####',
  '–': '.....|.....|.....|#####',
  '_': '.....|.....|.....|.....|.....|.....|.....|.....|#####',
  '+': '.....|..#..|..#..|#####|..#..|..#..',
  '=': '....|....|####|....|####',
  '/': '....#|....#|...#.|..#..|.#...|#....|#....',
  '(': '.#|#.|#.|#.|#.|#.|.#',
  ')': '#.|.#|.#|.#|.#|.#|#.',
  "'": '#|#',
  '"': '#.#|#.#',
  '„': '...|...|...|...|...|...|#.#|#.#',
  '“': '#.#|#.#',
  '*': '.....|#.#.#|.###.|#####|.###.|#.#.#',
  '#': '.#.#.|.#.#.|#####|.#.#.|#####|.#.#.|.#.#.',
  '%': '##...|##..#|...#.|..#..|.#...|#..##|...##',
  '&': '.##..|#..#.|#.#..|.#...|#.#.#|#..#.|.##.#',
  '@': '.###.|#...#|#.###|#.#.#|#.###|#....|.###.',
  '<': '...#|..#.|.#..|#...|.#..|..#.|...#',
  '>': '#...|.#..|..#.|...#|..#.|.#..|#...',
  '~': '.....|.....|.#..#|#.##.',
  '°': '.#.|#.#|.#.',
  '[': '##|#.|#.|#.|#.|#.|##',
  ']': '##|.#|.#|.#|.#|.#|##',
  '{': '.##|.#.|.#.|#..|.#.|.#.|.##',
  '}': '##.|.#.|.#.|..#|.#.|.#.|##.',
  '\\': '#....|#....|.#...|..#..|...#.|....#|....#',
  '|': '#|#|#|#|#|#|#',
  '^': '.#.|#.#',
  '$': '..#..|.####|#.#..|.###.|..#.#|####.|..#..',
  '·': '.|.|.|#',
  '♥': '.##.##.|#######|#######|#######|.#####.|..###..|...#...',
  '★': '...#...|..###..|#######|.#####.|..###..|.##.##.|.#...#.',
  '☺': '.#####.|#######|##.#.##|#######|#.###.#|##...##|.#####.',
  '♫': '..#####|..#...#|..#...#|..#...#|###.###|###.###',
  '✓': '.......|......#|.....##|#...##.|##.##..|.###...|..#....',
  '→': '.......|....#..|.....#.|#######|.....#.|....#..',
  '←': '.......|..#....|.#.....|#######|.#.....|..#....',
  '↑': '..#..|.###.|#.#.#|..#..|..#..|..#..|..#..',
  '↓': '..#..|..#..|..#..|..#..|#.#.#|.###.|..#..',
  // ozdoby a značky na cedule (vlastní kresba 7 × 7)
  '☀': '...#...|.#...#.|..###..|#.###.#|..###..|.#...#.|...#...',
  '✿': '.##.##.|##.#.##|.#####.|##.#.##|.##.##.|...#...|..###..',
  '🎂': '...#...|..#.#..|...#...|.#####.|#.#.#.#|#######|#######',
  '🎁': '##...##|.##.##.|#######|###.###|###.###|###.###|#######',
  '♦': '...#...|..###..|.#####.|#######|.#####.|..###..|...#...',
  '⚔': '.....##|....###|#..###.|.####..|..##...|.#.#...|#......',
  '⛏': '.#####.|#..#..#|...#...|...#...|...#...|...#...|...#...',
  '⌂': '...#...|..###..|.#####.|#######|.#####.|.##.##.|.##.##.',
  '✉': '.......|#######|##...##|#.#.#.#|#..#..#|#.....#|#######',
  '⚠': '...#...|..###..|..#.#..|.##.##.|.#####.|###.###|#######',
  '✖': '##...##|###.###|.#####.|..###..|.#####.|###.###|##...##',
  '❄': '#..#..#|.#.#.#.|..###..|###.###|..###..|.#.#.#.|#..#..#',
  '🎄': '...#...|..###..|.#####.|..###..|.#####.|#######|...#...',
  '🥚': '.###.|#####|#####|#####|#####|#####|.###.',
  '🐰': '.#.#.|.#.#.|.#.#.|#####|#.#.#|#####|.###.',
};

/** Znaky nad rámec písmen, jak je nabízí aplikace: skupiny [název, [[znak, název], …]]. */
export const SYMBOL_GROUPS = [
  ['Ozdoby', [['♥', 'srdce'], ['★', 'hvězda'], ['☺', 'smajlík'], ['♫', 'noty'], ['✿', 'kytka'], ['☀', 'slunce'], ['🎂', 'dort'], ['🎁', 'dárek'], ['❄', 'vločka'], ['🎄', 'stromeček'], ['🥚', 'vajíčko'], ['🐰', 'zajíček']]],
  ['Na cedule', [['♦', 'diamant'], ['⚔', 'meč'], ['⛏', 'krumpáč'], ['⌂', 'domek'], ['✉', 'dopis'], ['⚠', 'pozor'], ['✓', 'fajfka'], ['✖', 'křížek']]],
  ['Šipky', [['→', 'doprava'], ['←', 'doleva'], ['↑', 'nahoru'], ['↓', 'dolů']]],
];

// Znaky, které písmo kreslí jako jiný svůj znak: emoji z mobilu, uvozovky a pomlčky,
// které telefon píše sám, a písmena, která se bez diakritiky rozložit nedají.
const ALIASES = {};
const alias = (to, from) => { for (const ch of from) ALIASES[ch] = to; };
alias('♥', '❤♡❣💖💗💓💕💞💘💝💙💚💛🧡💜🖤🤍🤎🩷🩵🩶😍🥰');
alias('★', '⭐🌟✨☆✩✪✫✬✭✮✯✰🌠⋆');
alias('☺', '☻🙂😀😃😄😁😊😆😉🤗😋😎');
alias('♫', '♪♬🎵🎶');
alias('✓', '✔✅☑');
alias('→', '➡➜➔⇒');
alias('←', '⬅⇐');
alias('↑', '⬆');
alias('↓', '⬇');
alias('☀', '☼🌞🔆');
alias('✿', '❀✾❁🌸🌼🌺🌷🌻💐🏵');
alias('🎂', '🍰🧁');
alias('♦', '◆◇♢💎🔷🔶');
alias('⚔', '🗡🔪');
alias('⛏', '⚒');
alias('⌂', '🏠🏡🏘');
alias('✉', '📧📨📩📪📫📬📭📮💌');
alias('✖', '✗✘❌❎⨯');
alias('❄', '❅❆');
alias('🎄', '🌲');
alias('🐰', '🐇');
alias("'", '’‘´′`');
alias(',', '‚');
alias('"', '”″');
alias('<', '«‹');
alias('>', '»›');
alias('–', '—―');
alias('-', '−‐‑');
alias('·', '•∙');
alias('x', '×');
alias(' ', '\u00a0\u2002\u2003\u2009\u202f\t');
Object.assign(ALIASES, { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ø: 'o', Ø: 'O' });

// neviditelné doplňky emoji (barevná varianta, spojovač, barva kůže) se zahodí,
// vlajky se rozepíšou na písmena (🇨🇿 → CZ), pár znaků se rozloží na víc písmen
const DROP = /[\u200b-\u200d\u2060\ufe0e\ufe0f\u20e3\u{1f3fb}-\u{1f3ff}]/gu;
const FLAG = /[\u{1f1e6}-\u{1f1ff}]/gu;
const SPLIT = { '…': '...', ß: 'ss', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE' };

/** Text tak, jak ho písmo kreslí. */
export function cleanText(text) {
  return String(text)
    .replace(DROP, '')
    .replace(FLAG, (c) => String.fromCharCode(65 + c.codePointAt(0) - 0x1f1e6))
    .replace(/[…ßæÆœŒ]/g, (c) => SPLIT[c]);
}

// Značky nad písmeny. Malá písmena: řádky -2 až 0 (mezera 1 řádek nad x-výškou), verzálky -3 až -1.
const MARKS = {
  acute: { small: ['.#', '#.'], big: ['.#', '#.'] },
  caron: { small: ['#.#', '.#.'], big: ['#.#', '.#.'] },
  ring: { small: ['.#.', '#.#', '.#.'], big: ['.#.', '#.#', '.#.'] },
};

const ACCENTED = {
  á: ['a', 'acute'], é: ['e', 'acute'], í: ['ı', 'acute'], ó: ['o', 'acute'], ú: ['u', 'acute'], ý: ['y', 'acute'],
  č: ['c', 'caron'], ě: ['e', 'caron'], ň: ['n', 'caron'], ř: ['r', 'caron'], š: ['s', 'caron'], ž: ['z', 'caron'],
  ů: ['u', 'ring'],
  Á: ['A', 'acute'], É: ['E', 'acute'], Í: ['I', 'acute'], Ó: ['O', 'acute'], Ú: ['U', 'acute'], Ý: ['Y', 'acute'],
  Č: ['C', 'caron'], Ď: ['D', 'caron'], Ě: ['E', 'caron'], Ň: ['N', 'caron'], Ř: ['R', 'caron'], Š: ['S', 'caron'],
  Ť: ['T', 'caron'], Ž: ['Z', 'caron'], Ů: ['U', 'ring'],
};

export const CAP = 7;          // výška verzálek
export const LINE = 13;        // řádek textu včetně místa na čárky a dotažnice
const TOP = 3;                 // kolik řádků je nad verzálkami (čárky nad Á)

/** Glyf jako { w, px: [[x, y], …] }, y od horní hrany verzálek (může být záporné). */
function parse(spec) {
  const rows = spec.split('|');
  const w = Math.max(...rows.map((r) => r.length));
  const px = [];
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') px.push([x, y]); }));
  return { w, px };
}

const cache = new Map(); // znak → glyf, null = písmo ho nemá

function lookup(ch) {
  if (!cache.has(ch)) cache.set(ch, build(ch));
  return cache.get(ch);
}

/** Glyf znaku; znak, který písmo nemá, se ukáže jako otazník. */
export function glyph(ch) {
  return lookup(ch) ?? lookup('?');
}

/** Znaky textu, které písmo nemá (na mapě z nich bude otazník), každý jednou. */
export function missingChars(text) {
  return [...new Set([...cleanText(text)].filter((ch) => ch !== '\n' && !lookup(ch)))];
}

function build(ch) {
  let g = null;
  if (GLYPHS[ch] !== undefined) g = parse(GLYPHS[ch]);
  else if (ALIASES[ch] !== undefined) g = lookup(ALIASES[ch]);
  else if (ch === 'ď' || ch === 'ť') {
    const base = parse(GLYPHS[ch === 'ď' ? 'd' : 't']);
    const x = ch === 'ď' ? base.w + 1 : base.w - 1;
    g = { w: Math.max(base.w, x + 1), px: [...base.px, [x, 0], [x, 1]] };
  } else if (ACCENTED[ch]) {
    const [baseCh, markName] = ACCENTED[ch];
    const base = parse(GLYPHS[baseCh]);
    const big = baseCh === baseCh.toUpperCase();
    const mark = MARKS[markName][big ? 'big' : 'small'];
    const mw = mark[0].length;
    const bottom = big ? (mark.length === 3 ? -1 : -2) : 0; // řádek, kde značka končí
    let dx = Math.floor((base.w - mw) / 2);
    const px = base.px.map(([x, y]) => [x, y]);
    const mpx = [];
    mark.forEach((r, i) => [...r].forEach((c, x) => { if (c === '#') mpx.push([x + dx, bottom - (mark.length - 1) + i]); }));
    let w = base.w;
    if (dx < 0) { for (const p of px) p[0] -= dx; for (const p of mpx) p[0] -= dx; w -= dx; dx = 0; }
    w = Math.max(w, mw + dx);
    g = { w, px: [...px, ...mpx] };
  } else {
    const plain = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
    g = plain && plain !== ch ? lookup(plain[0]) : null;
  }
  return g;
}

/**
 * Maska textu pixelovým písmem.
 * Řádky jsou zarovnané na střed. Vrací { w, h, mask, capTop } – capTop je řádek masky,
 * kde začínají verzálky prvního řádku (podle něj se text svisle centruje).
 */
const DESCENDERS = new Set(['g', 'j', 'p', 'q', 'y', 'ȷ', ',', ';', '_', '„']);

/** O kolik sloupců se znak přisune k předchozímu: háček j se vejde pod písmeno před ním. */
function kern(prev, ch) {
  return prev && prev !== ' ' && (ch === 'j' || ch === 'ȷ') && !DESCENDERS.has(prev) ? 1 : 0;
}

/** ids = true: místo jedniček nese maska číslo písmena (1, 2, 3…, mezery se nepočítají, nejvýš 255), pro duhový nápis. */
export function pixelTextMask(text, scale = 1, align = 'center', ids = false) {
  const lines = cleanText(text).split('\n');
  const widths = lines.map((line) => {
    const chars = [...line];
    return chars.reduce((sum, ch, i) => sum + glyph(ch).w + (i ? 1 - kern(chars[i - 1], ch) : 0), 0);
  });
  const w0 = Math.max(1, ...widths);
  const h0 = lines.length * LINE - (LINE - (TOP + CAP + 2));
  const w = w0 * scale, h = h0 * scale;
  const mask = new Uint8Array(w * h);
  let n = 0;
  lines.forEach((line, li) => {
    let x = align === 'left' ? 0 : align === 'right' ? w0 - widths[li] : Math.floor((w0 - widths[li]) / 2);
    const top = li * LINE + TOP;
    let prev = '';
    for (const ch of line) {
      const g = glyph(ch);
      x -= kern(prev, ch);
      prev = ch;
      if (ch.trim()) n++;
      const v = ids ? Math.max(1, Math.min(255, n)) : 1;
      for (const [gx, gy] of g.px) {
        const px = x + gx, py = top + gy;
        if (px < 0 || py < 0 || px >= w0 || py >= h0) continue;
        for (let sy = 0; sy < scale; sy++) {
          const row = (py * scale + sy) * w;
          for (let sx = 0; sx < scale; sx++) mask[row + px * scale + sx] = v;
        }
      }
      x += g.w + 1;
    }
  });
  // výška bloku verzálek od prvního do posledního řádku (pro svislé centrování)
  const capBlock = ((lines.length - 1) * LINE + CAP) * scale;
  return { w, h, mask, capTop: TOP * scale, capBlock };
}
