// Ilustrované šablony. Předloha má přesně 128 × 128 bodů v barvách map.
// Texty zůstávají samostatné, aby je šlo přepsat i přesunout.
import { COLORS } from './palette.js';
import { STICKER_DEFS } from './stickers.js';

const palette = new Map(COLORS.map(({ byte, rgb }) => [byte, `rgb(${rgb})`]));
const motifs = new Map(STICKER_DEFS.map(([id, , legend, rows]) => [id, { legend, rows }]));

motifs.set('fox', {
  legend: { k: 172, r: 62, d: 150, w: 58, p: 82, e: 116, g: 234 },
  rows: [
    '.kk..........kk.',
    '.krk........krk.',
    '.kprk......krpk.',
    '.kpprkkkkkkrppk.',
    '.kdrrrrrrrrrrdk.',
    '.krrrrrrrrrrrrk.',
    'krrrrrrrrrrrrrrk',
    'krrkeerrrreekrrk',
    'kwrgewrddrwegrwk',
    '.kwwwwrddrwwwwk.',
    '..kwwwwrrwwwwk..',
    '...kwwkeekwwk...',
    '....kkwwwwkk....',
    '......kkkk......',
  ],
});
motifs.set('panda', {
  legend: { k: 118, s: 38, w: 34, p: 82 },
  rows: [
    '..kkk......kkk..',
    '.kkkkk....kkkkk.',
    'kkkkkkkkkkkkkkkk',
    'kkkkwwwwwwwwkkkk',
    '.kkwwwwwwwwwwkk.',
    '.kwwwwwwwwwwwwk.',
    'kwwwkkwwwwkkwwwk',
    'kwwkkkwwwwkkkwwk',
    'kwkkwkkwwkkwkkwk',
    'kwkkkkkwwkkkkkwk',
    'kwpkkwwkkwwkkpwk',
    'kswwwwwkkwwwwwsk',
    '.kswwkwwwwkwwsk.',
    '..ksswkkkkwssk..',
    '...kksssssskk...',
    '.....kkkkkk.....',
  ],
});
motifs.set('whale', {
  legend: { k: 103, b: 70, d: 129, w: 34, p: 82, c: 126 },
  rows: [
    '..........kkkkk.....',
    '........kkccbbbk....',
    '.......kccbbbbbbk...',
    '.kk...kcbbbbbbbbbk..',
    '.kbkk.kbbbbbbbbbbbk.',
    '..kbkkbbbbbbbbbbbbk.',
    'kkkbkdbbbbbbbbkbbbk.',
    'kbbddbbbbddbbbkbkwk.',
    '.kkkddddddbdbppwwwk.',
    '....kkddwdkkwwwwwk..',
    '......kkwwwwwwwwk...',
    '........kkkkkkkk....',
  ],
});

function scene(ctx) {
  // Každé vykreslení začíná stejným semínkem. Hvězdy a květiny proto
  // zůstanou v náhledu i otevřeném obrázku přesně na stejném místě.
  let seed = 41;
  const rand = (max) => {
    seed = seed * 16807 % 2147483647;
    return Math.floor(seed / 2147483647 * max);
  };
  const rect = (byte, x, y, w = 1, h = 1) => {
    ctx.fillStyle = palette.get(byte);
    ctx.fillRect(x, y, w, h);
  };
  const bands = (...colors) => {
    colors.forEach((byte, i) => rect(byte, 0, Math.round(128 * i / colors.length), 128, Math.ceil(128 / colors.length)));
  };
  const sprite = (id, x, y, scale, overrides) => {
    const { legend, rows } = motifs.get(id);
    const colors = { ...legend, ...overrides };
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== '.') rect(colors[row[i]], x + i * scale, y + j * scale, scale, scale);
      }
    });
  };
  const spark = (x, y, byte = 34, r = 2) => {
    rect(byte, x - r, y, r * 2 + 1);
    rect(byte, x, y - r, 1, r * 2 + 1);
    if (r > 2) rect(byte, x - 1, y - 1, 3, 3);
  };
  const stars = (n, color = 34) => {
    for (let i = 0; i < n; i++) spark(rand(128), rand(95), color, i % 8 ? 0 : 1 + rand(3));
  };
  const confetti = (colors = [210, 126, 62, 66, 34]) => {
    for (let i = 0; i < 80; i++) {
      const x = rand(128), y = rand(90);
      if (x > 28 && x < 97) continue;
      const color = colors[i % colors.length];
      rect(color, x, y, 2, 2);
      if (i % 3) rect(color, x + (i % 2 ? 1 : -1), y + 2, 2, 2);
    }
    for (const [x, y] of [[11, 42], [31, 26], [90, 43], [109, 72], [24, 65]]) spark(x, y, 34, 3);
  };
  const clouds = (color = 34) => {
    for (const [x, y] of [[-6, 32], [18, 53], [78, 28], [99, 47]]) {
      rect(color, x, y, 36, 3);
      rect(color, x + 5, y - 3, 25, 3);
      rect(color, x + 14, y - 6, 11, 3);
    }
  };
  const pines = (color, y, size) => {
    for (let x = 0; x < 140; x += size + rand(5)) {
      const height = size + rand(size);
      for (let i = 0; i < height; i++) {
        const w = Math.floor(i / 3) + i % 5;
        rect(color, x - w, y - (height - i) * 2, 2 * w + 1, 2);
      }
    }
  };
  const field = (base, shade, flower) => {
    rect(base, 0, 80, 128, 48);
    for (let i = 0; i < 96; i++) rect(shade, rand(128), 82 + rand(46), 2 + rand(6), 2);
    for (const [x, y] of [[6, 89], [14, 96], [27, 105], [97, 91], [111, 85], [121, 94], [102, 102]]) {
      rect(shade, x, y, 1, 6);
      spark(x, y, flower, 2);
      rect(122, x, y);
    }
  };
  const meadow = () => {
    bands(70, 126, 10);
    clouds();
    pines(234, 80, 8);
    pines(76, 80, 5);
    field(78, 6, 34);
  };
  const winter = () => {
    bands(220, 222, 125);
    pines(124, 80, 11);
    pines(223, 87, 12);
    rect(34, 0, 84, 128, 44);
    for (let i = 0; i < 48; i++) rect(33, rand(128), 86 + rand(42), 2 + rand(12), 2);
    stars(140);
    rect(38, 40, 94, 51, 4);
  };
  const city = () => {
    bands(103, 100, 20, 21);
    stars(95);
    for (let x = 0; x < 128; x += 8) {
      const y = 81 + rand(19);
      rect(191, x, y, 8, 48);
      for (let i = 0; i < 6; i++) rect(10, x + 1 + rand(2) * 4, y + 2 + rand(5) * 4, 2, 2);
    }
    rect(191, 0, 103, 128, 25);
  };
  const fireworks = (x, y, size, color) => {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      for (let r = 3; r <= size - (i % 2 ? 4 : 0); r += 2) {
        if (r === size - 3 || r === size - 2) continue;
        rect(r < size / 3 ? 34 : color, x + Math.round(r * Math.cos(a)), y + Math.round(r * Math.sin(a)), 2, 2);
      }
    }
    spark(x, y, 34, 3);
  };
  const moon = (x, y) => {
    rect(10, x - 8, y - 12, 9, 4);
    rect(10, x - 12, y - 8, 8, 16);
    rect(10, x - 4, y + 3, 15, 5);
    rect(10, x - 8, y + 8, 16, 4);
  };
  const podium = () => {
    rect(172, 14, 96, 100, 32);
    rect(62, 14, 96, 100, 5);
    rect(122, 18, 96, 92, 3);
    rect(155, 19, 102, 90, 26);
  };
  return { rect, bands, rand, sprite, spark, stars, confetti, clouds, pines, meadow, field, winter, city, fireworks, moon, podium };
}

const caption = (text, y, size = 2, color = 34, effectColor = 191) =>
  ({ text, x: 0.5, y: y / 128, size, color, effect: 'outline', effectColor });
const title = (text, color, outline) => caption(text, 16, 2, color, outline);
const name = (color, outline) => caption('Jméno', 112, 2, color, outline);
const date = new Date();
const year = date.getFullYear() + (date.getMonth() >= 10 ? 1 : 0);

function card(id, name, category, tags, texts, draw, focus = texts.length - 1) {
  return { id, name, category, tags, texts, focus, draw: (ctx) => draw(scene(ctx)) };
}

export const cards = [
  card('birthday', 'Narozeninový dort', 'wishes', 'přání oslava narozeniny svíčka', [
    caption('Všechno\nnejlepší!', 25, 2, 34, 215), name(34, 215),
  ], ({ bands, confetti, rect, spark, sprite }) => {
    bands(242, 10);
    confetti();
    rect(58, 0, 88, 128, 40);
    for (let x = 0; x < 128; x += 16) rect(146, x, 88, 8, 40);
    for (let y = 88; y < 128; y += 12) {
      rect(242, 0, y, 128, 6);
      for (let x = 0; x < 128; x += 16) rect(82, x, y, 8, 6);
    }
    rect(80, 39, 95, 55, 4);
    spark(62, 54, 34, 6);
    sprite('cake', 40, 50, 3, { k: 155, b: 150, d: 112, c: 58, s: 34, q: 81, r: 210 });
    for (const x of [22, 90]) sprite('gift', x, 80, 1, { r: 125, s: 124, k: 95 });
    for (let x = 46; x < 81; x += 6) rect(58, x, 71, 4, 2);
    rect(58, 47, 75, 2, 3);
  }),
  card('xmas', 'Vánoční stromek', 'holidays', 'přání vánoce zima sníh', [
    title('Veselé', 122, 223), caption('Vánoce!', 112, 2, 34, 223),
  ], ({ winter, sprite, spark, rect }) => {
    winter();
    spark(62, 38, 10, 9);
    sprite('tree', 34, 32, 4, { k: 223, g: 133, G: 135, b: 126, T: 155, t: 150 });
    for (const [x, y] of [[63, 54], [57, 63], [70, 67], [48, 73], [76, 80]]) rect(10, x, y, 3, 3);
    sprite('gift', 19, 80, 1);
    sprite('gift', 94, 82, 1, { r: 66, k: 99, s: 96 });
  }, 0),
  card('pf', 'Novoroční ohňostroj', 'holidays', 'silvestr šťastný nový rok přání', [
    caption(`PF ${year}`, 17, 3, 122, 191), name(),
  ], ({ city, fireworks }) => {
    city();
    fireworks(20, 66, 17, 82);
    fireworks(105, 50, 16, 126);
    fireworks(61, 58, 26, 122);
  }),
  card('valentine', 'Valentýn', 'holidays', 'srdce láska přání zamilovaní', [
    title('Pro tebe', 34, 212), name(34, 212),
  ], ({ bands, clouds, rect, spark, sprite }) => {
    bands(81, 82);
    clouds(146);
    for (const [x, y] of [[-8, 85], [18, 92], [41, 93], [76, 90], [103, 78]]) {
      rect(58, x, y, 39, 50);
      rect(58, x + 9, y - 5, 18, 5);
    }
    sprite('heart', 32, 30, 4, { k: 215, r: 18, s: 210 });
    for (const [x, y] of [[12, 47], [99, 57]]) sprite('heart', x, y, 1, { k: 214, r: 81, s: 80 });
    for (const [x, y] of [[11, 67], [26, 32], [97, 40], [84, 83], [40, 85]]) spark(x, y, 34, 4);
  }),
  card('easter', 'Velikonoční zajíček', 'holidays', 'přání jaro kraslice vajíčka králík', [
    title('Veselé'), caption('Velikonoce', 112),
  ], ({ meadow, rect, sprite }) => {
    meadow();
    rect(5, 26, 93, 79, 4);
    sprite('bunny', 36, 34, 4, { k: 155, s: 33 });
    rect(34, 56, 74, 16, 8);
    rect(155, 59, 74, 10, 3);
    rect(81, 61, 77, 6, 3);
    for (const x of [13, 83]) sprite('egg', x, 65, 2, { k: 99, g: 234, r: 210, b: 129 });
  }, 0),
  card('mother', 'Tulipány pro maminku', 'holidays', 'den matek květiny kytice přání jaro', [
    title('Mamince', 34, 99), caption('Děkuju!', 112, 2, 34, 99),
  ], ({ bands, clouds, stars, spark, sprite }) => {
    bands(21, 22, 82);
    clouds(33);
    stars(58);
    for (const [x, y, s, p, q] of [[6, 47, 3, 10, 62], [76, 45, 3, 82, 80], [32, 32, 4, 82, 214]]) {
      sprite('flower', x, y, s, { k: 215, p, q, G: 235, g: 233, l: 78 });
    }
    spark(20, 35, 34, 4);
    spark(109, 75, 34, 3);
  }, 0),
  card('invite', 'Pozvánka na oslavu', 'wishes', 'párty balónky narozeniny', [
    title('Pozvánka'), caption('V sobotu', 104), caption('v 15:00 u mě', 120, 1),
  ], ({ bands, confetti, sprite }) => {
    bands(125, 126, 10);
    confetti();
    sprite('balloons', 32, 29, 4, { k: 191, l: 191, r: 210, b: 129, d: 128 });
  }, 1),
  card('gift', 'Překvapení', 'wishes', 'dárek balíček narozeniny přání', [
    title('Dárek pro', 10), name(),
  ], ({ bands, confetti, sprite, rect }) => {
    bands(96, 98, 66);
    confetti([10, 126, 82, 122]);
    rect(99, 31, 94, 68, 4);
    sprite('gift', 32, 33, 4, { k: 143, r: 210, s: 208, o: 162 });
    for (const x of [40, 84]) rect(82, x, 70, 2, 13);
  }),
  card('rainbow', 'Duha pro radost', 'wishes', 'nebe mraky přání slunce', [
    title('Krásný den'), name(),
  ], ({ bands, clouds, spark, sprite }) => {
    bands(69, 70, 126);
    clouds();
    sprite('sun', 87, 30, 2);
    sprite('rainbow', 24, 19, 5, { k: 71 });
    for (const [x, y] of [[24, 47], [15, 75], [57, 84], [114, 62]]) spark(x, y, 34, 3);
  }),
  card('icecream', 'Léto u moře', 'wishes', 'prázdniny zmrzlina dovolená pláž', [
    title('Prázdniny'), caption('jsou tady!', 111),
  ], ({ bands, clouds, rand, rect, sprite }) => {
    bands(70, 126, 124, 10);
    clouds();
    sprite('sun', 7, 33, 2);
    for (let i = 0; i < 50; i++) rect(i % 3 ? 126 : 34, rand(128), 66 + rand(30), 2 + rand(12), 2);
    for (let x = 0; x < 128; x += 8) rect(34, x, 94 + rand(4), 8, 4);
    sprite('icecream', 32, 32, 4, { k: 212, r: 210 });
  }, 0),
  card('rocket', 'Raketa ke hvězdám', 'wishes', 'vesmír podpora odvaha přání', [
    title('Máš na to!', 10), name(),
  ], ({ bands, stars, moon, rect, sprite }) => {
    bands(103, 100, 21);
    stars(92);
    moon(104, 49);
    rect(66, 10, 73, 20, 14);
    rect(66, 13, 69, 14, 22);
    rect(82, 4, 79, 32, 3);
    sprite('rocket', 32, 31, 4, { r: 210, R: 112, k: 191 });
  }),
  card('pumpkin', 'Strašidelná dýně', 'holidays', 'halloween podzim duch noc', [
    title('Halloween', 10), caption('Bububu!', 112, 2, 122),
  ], ({ bands, stars, moon, pines, rect, sprite }) => {
    bands(99, 96, 98);
    stars(75);
    moon(27, 38);
    pines(191, 95, 10);
    rect(191, 0, 94, 128, 34);
    sprite('pumpkin', 32, 33, 4, { k: 172, y: 122 });
    sprite('ghost', 100, 36, 1);
  }),
  card('snowman', 'Veselý sněhulák', 'holidays', 'sníh zima vánoce', [
    title('Zima je tu'), name(),
  ], ({ winter, sprite }) => {
    winter();
    sprite('snowman', 34, 32, 4, { k: 191, h: 23, r: 210 });
    sprite('snowflake', 8, 32, 1, { l: 34 });
    sprite('snowflake', 103, 53, 1, { l: 34 });
  }),

  // Zvířátka lze použít i jako samostatné obrázky bez nápisů.
  card('fox', 'Liška v lese', 'animals', 'liška les podzim', [],
    ({ bands, pines, field, rect, sprite, rand }) => {
      bands(10, 242, 62);
      pines(162, 74, 16);
      pines(60, 85, 10);
      field(150, 151, 10);
      for (let i = 0; i < 50; i++) rect(i % 2 ? 62 : 210, rand(128), rand(128), 4, 2);
      rect(104, 18, 103, 92, 6);
      sprite('fox', 16, 20, 6);
      for (const x of [41, 79]) rect(34, x, 65, 3, 3);
    }),
  card('cat', 'Koťátko', 'animals', 'kočka kocour mourek miláček srdce', [],
    ({ bands, stars, sprite, spark, rect }) => {
      bands(21, 22, 82);
      stars(90);
      for (const [x, y] of [[12, 14], [96, 8], [5, 85], [106, 95]]) sprite('heart', x, y, 1, { r: 82, s: 81, k: 215 });
      rect(214, 26, 105, 78, 4);
      sprite('cat', 22, 24, 6, { k: 187, g: 126, d: 150 });
      for (const x of [40, 81]) rect(34, x, 61, 4, 4);
      rect(34, 52, 84, 24, 12);
      rect(187, 61, 84, 6, 4);
      for (const x of [54, 65]) rect(187, x, 88, 9, 4);
      for (const x of [34, 84]) rect(82, x, 74, 10, 4);
      for (const x of [14, 96]) {
        rect(187, x, 78, 18, 2);
        rect(187, x, 84, 18, 2);
      }
      spark(111, 71, 34, 4);
    }),
  card('dog', 'Štěňátko', 'animals', 'pes pejsek kamarád', [
    caption('Rex', 112, 3),
  ], ({ meadow, sprite }) => {
    meadow();
    sprite('dog', 29, 25, 5, { k: 192, b: 62, d: 150, t: 10 });
    sprite('butterfly', 10, 39, 1);
  }),
  card('panda', 'Panda v bambusu', 'animals', 'medvídek bambus les', [],
    ({ bands, pines, rect, sprite, rand }) => {
      bands(125, 234, 232);
      pines(235, 119, 18);
      for (const x of [3, 14, 26, 94, 106, 117]) {
        rect(76, x, 0, 8, 128);
        rect(78, x + 1, 0, 2, 128);
        for (let y = rand(15); y < 128; y += 22) {
          rect(7, x - 1, y, 10, 3);
          for (let i = 0; i < 6; i++) rect(6, x - i * 2, y - i, 6, 3);
        }
      }
      sprite('panda', 16, 16, 6, { k: 191 });
    }),
  card('butterfly', 'Motýlí louka', 'animals', 'motýl květiny jaro zahrada', [],
    ({ meadow, sprite, spark }) => {
      meadow();
      sprite('butterfly', 24, 14, 5, { k: 99, p: 82, b: 66 });
      for (let x = 0; x < 128; x += 32) sprite('flower', x, 91 + (x % 64 ? 5 : 0), 2, { p: x % 64 ? 82 : 10, q: x % 64 ? 81 : 62 });
      spark(15, 50, 34, 3);
      spark(104, 24, 34, 4);
    }),
  card('whale', 'Velryba', 'animals', 'oceán voda moře velrybka', [],
    ({ bands, clouds, rect, sprite, rand }) => {
      bands(70, 126, 129);
      clouds();
      for (let i = 0; i < 90; i++) rect(i % 4 ? 70 : 126, rand(128), 87 + rand(41), 3 + rand(12), 2);
      sprite('whale', 14, 42, 5);
      for (let i = 0; i < 8; i++) {
        const y = 39 - 4 * i + Math.floor(i * i / 2.5);
        for (const d of [-1, 1]) rect(34, 69 + d * i * 2, y, 4, 4);
      }
      for (const [x, y] of [[48, 41], [84, 37], [62, 16], [72, 22]]) rect(34, x, y, 3, 4);
    }),

  card('diploma', 'Zlatý pohár', 'awards', 'ocenění vítěz diplom soutěž turnaj', [
    title('Pro vítěze', 122), name(),
  ], ({ bands, confetti, podium, sprite, spark }) => {
    bands(96, 98, 21);
    confetti([10, 34, 62, 122]);
    podium();
    sprite('trophy', 32, 32, 4, { k: 151, o: 162 });
    spark(49, 43, 34, 5);
  }),
  card('gem', 'Diamant', 'awards', 'odměna drahokam krystal poděkování', [
    title('Velký dík', 126), name(),
  ], ({ bands, stars, sprite, spark, rect }) => {
    bands(103, 131, 71);
    stars(75);
    for (const x of [7, 109]) {
      rect(124, x, 78, 10, 50);
      rect(126, x + 2, 72, 6, 56);
      rect(34, x + 4, 69, 2, 59);
    }
    sprite('gem', 24, 23, 5, { k: 95 });
    spark(47, 42, 34, 6);
    spark(95, 69, 34, 3);
  }),
  card('crown', 'Královská koruna', 'awards', 'král královna království hrad', [
    title('Šampion', 10), name(122),
  ], ({ bands, stars, podium, rect, sprite }) => {
    bands(215, 213, 214);
    for (let x = 0; x < 128; x += 16) rect(212, x, 0, 6, 128);
    stars(40, 10);
    podium();
    sprite('crown', 24, 20, 5, { k: 151, o: 162 });
  }),
  card('star', 'Hvězda večera', 'awards', 'uznání ocenění koncert představení', [
    title('Jsi hvězda'), name(122),
  ], ({ city, stars, sprite, spark }) => {
    city();
    stars(64, 10);
    sprite('star', 32, 32, 4, { k: 150, o: 162 });
    spark(45, 54, 34, 5);
  }),
  card('medal', 'Zlatá medaile', 'awards', 'sport vítězství turnaj soutěž odměna', [
    title('1. místo', 10), name(),
  ], ({ bands, rect, confetti, spark, sprite }) => {
    bands(220, 222, 125);
    confetti([34, 10, 122, 126]);
    for (let i = 0; i < 36; i++) {
      for (const x of [28 + i, 84 - i]) {
        rect(103, x, 29 + i, 16);
        rect(34, x + 2, 29 + i, 6);
        rect(210, x + 8, 29 + i, 6);
      }
    }
    for (const [r, byte] of [[26, 151], [23, 162], [20, 122], [17, 61], [15, 121]]) {
      for (let i = -r; i < r; i++) {
        const w = Math.min(r, r + Math.floor(r / 2) - Math.abs(i));
        rect(byte, 64 - w, 74 + i, 2 * w);
      }
    }
    sprite('star', 56, 66, 1);
    spark(49, 55, 34, 4);
  }),
];
