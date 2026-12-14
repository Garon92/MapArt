import { cards } from './covers.js';
import { landscapes } from './landscapes.js';
import { signs } from './signs.js';

// Barvy jsou bajty mapy (id × 4 + odstín, viz js/palette.js).
const C = { snow: 34, black: 118, sand: 10, parchment: 9, quartz: 58, pink: 82, red: 114, gold: 122, leaves: 28, brown: 106, blue: 102, sky: 70, purple: 98, oak: 54, yellow: 74, diamond: 126, night: 100 };
const T = (text, y, size, color, more = {}) => ({ text, y, size, color, effect: 'none', ...more });
// PF (pour féliciter) na příští rok, v listopadu a prosinci už na ten nový
const pfYear = () => { const d = new Date(); return d.getFullYear() + (d.getMonth() >= 10 ? 1 : 0); };
const classic = [
  {
    id: 'birthday', name: 'Narozeniny', category: 'greetings',
    make: () => ({
      background: C.quartz, borderWidth: 3, borderColor: C.pink,
      texts: [T('♥', 0.2, 2, C.red), T('Všechno\nnejlepší!', 0.48, 2, C.red, { fill: 'rainbow', effect: 'outline', effectColor: C.black }), T('Jméno', 0.8, 2, C.black)],
    }),
  },
  {
    id: 'xmas', name: 'Vánoce', category: 'greetings',
    make: () => ({
      background: C.leaves, borderWidth: 3, borderColor: C.gold,
      texts: [T('★ ★ ★', 0.18, 2, C.gold), T('Veselé\nVánoce', 0.5, 2, C.snow, { effect: 'shadow', effectColor: C.black }), T('Jméno', 0.83, 2, C.gold)],
    }),
  },
  {
    id: 'pf', name: 'Nový rok', category: 'greetings',
    make: () => ({
      background: C.night, borderWidth: 2, borderColor: C.snow,
      texts: [T('❄ ❄ ❄', 0.18, 2, C.snow), T(`PF ${pfYear()}`, 0.5, 3, C.gold, { fill: 'gradient', color2: 150, effect: 'shadow', effectColor: C.black }), T('Jméno', 0.82, 2, C.snow)],
    }),
  },
  {
    id: 'valentine', name: 'Valentýn', category: 'greetings',
    make: () => ({
      background: C.pink, borderWidth: 3, borderColor: C.red,
      texts: [T('♥ ♥ ♥', 0.2, 2, C.red), T('Pro tebe', 0.5, 2, C.snow, { effect: 'outline', effectColor: C.red }), T('Jméno', 0.8, 2, C.red)],
    }),
  },
  {
    id: 'easter', name: 'Velikonoce', category: 'greetings',
    make: () => ({
      background: C.sky, borderWidth: 3, borderColor: C.yellow,
      texts: [T('🥚 🐰 🥚', 0.18, 2, C.red, { fill: 'rainbow' }), T('Veselé\nVelikonoce', 0.5, 2, C.snow, { effect: 'outline', effectColor: C.blue }), T('Jméno', 0.83, 2, C.blue)],
    }),
  },
  {
    id: 'mother', name: 'Den matek', category: 'greetings',
    make: () => ({
      background: C.quartz, borderWidth: 3, borderColor: C.purple,
      texts: [T('✿ ♥ ✿', 0.18, 2, C.pink), T('Pro\nmaminku', 0.5, 2, C.purple, { effect: 'shadow', effectColor: C.pink }), T('Jméno', 0.83, 2, C.black)],
    }),
  },
  {
    id: 'invite', name: 'Pozvánka', category: 'other', focus: 2,
    make: () => ({
      background: C.purple, borderWidth: 3, borderColor: C.gold,
      texts: [T('🎁 🎂 🎁', 0.14, 2, C.red, { fill: 'rainbow' }), T('POZVÁNKA', 0.35, 2, C.gold, { fill: 'gradient', color2: 150, effect: 'shadow', effectColor: C.black }),
        T('na oslavu', 0.52, 1, C.snow), T('Kde: na základně', 0.7, 1, C.snow), T('Kdy: v sobotu', 0.82, 1, C.snow)],
    }),
  },
  {
    id: 'diploma', name: 'Diplom', category: 'other',
    make: () => ({
      background: C.sand, borderWidth: 2, borderColor: C.brown,
      texts: [T('DIPLOM', 0.17, 2, C.red), T('pro', 0.36, 1, C.black), T('Jméno', 0.52, 2, C.black), T('za skvělou\nstavbu', 0.78, 1, C.brown)],
    }),
  },
  {
    id: 'name', name: 'Jmenovka', category: 'signs',
    make: () => ({
      columns: 2, background: C.blue, borderWidth: 2, borderColor: C.snow,
      texts: [T('Jméno', 0.5, 6, C.snow, { effect: 'outline', effectColor: C.black })],
    }),
  },
  {
    id: 'base', name: 'Základna', category: 'signs',
    make: () => ({
      columns: 2, background: C.oak, borderWidth: 3, borderColor: C.brown,
      texts: [T('⌂ ZÁKLADNA ⌂', 0.26, 1, C.gold, { fill: 'gradient', color2: 150, effect: 'outline', effectColor: C.black }), T('Jméno', 0.62, 4, C.snow, { effect: 'outline', effectColor: C.black })],
    }),
  },
  {
    // focus = nápis, který se po otevření šablony vybere k přepsání (jinak „Jméno“)
    id: 'shop', name: 'Obchod', category: 'signs', focus: 1,
    make: () => ({
      background: C.oak, borderWidth: 3, borderColor: C.brown,
      texts: [T('PRODÁM', 0.18, 2, C.gold, { effect: 'outline', effectColor: C.black }), T('Mrkev', 0.49, 2, C.snow, { effect: 'outline', effectColor: C.black }), T('za 1 diamant', 0.8, 1, C.diamond, { effect: 'shadow', effectColor: C.black })],
    }),
  },
  {
    // figure = uprostřed je místo pro postavičku hráče ze skinu
    id: 'wanted', name: 'Hledá se', category: 'other', figure: true,
    make: () => ({
      background: C.parchment, borderWidth: 3, borderColor: C.brown,
      texts: [T('HLEDÁ SE', 0.14, 2, C.red), T('Jméno', 0.72, 2, C.black), T('Odměna: 5 diamantů', 0.87, 1, C.brown)],
    }),
  },
  {
    id: 'warning', name: 'Pozor', category: 'signs', focus: 1,
    make: () => ({
      background: C.yellow, borderWidth: 4, borderColor: C.black,
      texts: [T('POZOR!', 0.28, 3, C.black), T('Soukromý\npozemek', 0.68, 2, C.black)],
    }),
  },
  {
    id: 'signpost', name: 'Rozcestník', category: 'signs', focus: 0,
    make: () => ({
      background: C.brown, borderWidth: 3, borderColor: C.oak,
      texts: [T('← Vesnice', 0.24, 2, C.snow, { effect: 'shadow', effectColor: C.black }), T('↑ Důl', 0.5, 2, C.gold, { effect: 'shadow', effectColor: C.black }),
        T('Farma →', 0.76, 2, C.snow, { effect: 'shadow', effectColor: C.black })],
    }),
  },
];

// Jediný zdroj pro galerii i editor. Ilustrace je běžný obrázek, nápisy mají vlastní vrstvy.
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const topics = {
  wishes: 'přání přáníčko', holidays: 'svátky přání', animals: 'zvíře zvířata',
  landscapes: 'krajina krajiny příroda', signs: 'cedule cedulka', events: 'akce pozvánka',
  awards: 'ocenění výhra', classic: 'klasika jednoduché',
};
function illustrated(items, prefix) {
  return items.map(({ id, name, category = 'landscapes', columns = 1, tags, draw, texts = [], focus }) => ({
    id: prefix + id, name, category, tags, art: draw, focus,
    make: () => ({ columns, pixelArt: true, dither: 'none', texts }),
  }));
}

// V prvních řadách ukázka různých stylů, pak tematické série a původní jednoduché šablony.
const featured = [
  'card-birthday', 'scene-sakura', 'card-fox', 'sign-potion', 'scene-aurora', 'card-xmas',
  'sign-castle', 'card-diploma', 'scene-waterfall', 'card-cat', 'sign-bakery',
  'scene-skylands', 'card-mother', 'card-pf', 'scene-lagoon', 'sign-arcade',
];
const rank = (t) => featured.includes(t.id) ? featured.indexOf(t.id) : featured.length;

export const templates = [
  ...illustrated(cards, 'card-'), ...illustrated(landscapes, 'scene-'), ...illustrated(signs, 'sign-'),
  ...classic.map((t) => ({ ...t, category: 'classic', tags: t.category === 'greetings' ? topics.wishes : topics[t.category] })),
].sort((a, b) => rank(a) - rank(b)).map((t) => {
  const { columns = 1, texts } = t.make();
  const search = fold([t.name, topics[t.category], t.tags, ...texts.map((x) => x.text)].join(' '));
  return { ...t, columns, search };
});

export function matchesTemplate(t, { category, query, artOnly, favorites }) {
  if (artOnly && !t.art) return false;
  if (category === 'favorites' ? !favorites.has(t.id) : category !== 'all' && t.category !== category) return false;
  return fold(query).trim().split(/\s+/).every((word) => t.search.includes(word));
}
