// Ilustrace k šablonám. Motivy jsou stejné jako při kreslení nálepkami,
// jen s vlastními barvami pro lepší čitelnost na pozadí každé scény.
import { STICKER_DEFS } from './stickers.js';

const motifs = new Map(STICKER_DEFS.map(([id, , , rows]) => [id, rows]));
const W = 100, H = 60;

export function templateCover(id) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const box = (color, x, y, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const sky = (top, bottom) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    box(g, 0, 0, W, H);
  };
  // Souřadnice jsou v bodech plátna, velikost jednoho bodu nálepky je 1 až 3.
  const sprite = (name, x, y, scale, colors) => {
    motifs.get(name).forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== '.') box(colors[row[i]], x + i * scale, y + j * scale, scale, scale);
      }
    });
  };
  let seed = 41;
  const rand = (max) => {
    seed = seed * 16807 % 2147483647;
    return Math.floor(seed / 2147483647 * max);
  };
  const spark = (x, y, color = '#fff', r = 2) => {
    box(color, x - r, y, r * 2 + 1);
    box(color, x, y - r, 1, r * 2 + 1);
    if (r > 2) box(color, x - 1, y - 1, 3, 3);
  };
  const shadow = (x, y, w) => {
    box('#33204b30', x - w, y, w * 2, 3);
    box('#33204b30', x - w + 4, y - 1, w * 2 - 8);
  };
  const confetti = (palette) => {
    for (let i = 0; i < 50; i++) {
      const x = rand(W), y = rand(48);
      if (x > 26 && x < 72) continue;
      const color = palette[i % palette.length];
      box(color, x, y, 2, 2);
      if (i % 3) box(color, x + (i % 2 ? 1 : -1), y + 2, 2, 2);
    }
    for (const [x, y] of [[11, 24], [29, 12], [73, 23], [89, 39], [22, 38]]) spark(x, y);
  };
  const clouds = (color = '#fff') => {
    for (const [x, y] of [[-2, 13], [14, 23], [60, 7], [79, 19]]) {
      box(color, x, y, 24, 2);
      box(color, x + 4, y - 2, 16, 2);
      box(color, x + 10, y - 4, 7, 2);
    }
  };
  const pines = (color, y, size) => {
    for (let x = 0; x < W + 6; x += size + rand(6)) {
      const height = size + rand(size);
      for (let i = 0; i < height; i++) {
        const w = Math.floor(i / 3) + i % 4;
        box(color, x - w, y - (height - i) * 2, 2 * w + 1, 2);
      }
    }
  };
  const meadow = () => {
    sky('#83d7ff', '#fffcdc');
    clouds('#ffffffcb');
    pines('#8bc9af', 40, 6);
    box('#70ba74', 0, 38, W, 4);
    box('#b4e56b', 0, 42, W, 12);
    box('#89cf58', 0, 54, W, 6);
    for (let i = 0; i < 46; i++) box('#66b14d80', rand(W), 42 + rand(18), 1 + rand(6), 2);
    for (const [x, y] of [[6, 44], [11, 50], [24, 54], [81, 47], [93, 52]]) {
      box('#429554', x, y + 1, 1, 4);
      spark(x, y, '#fff', 1);
      box('#ffa93c', x, y);
    }
  };
  const heart = { k: '#982145', r: '#fb3758', h: '#ff8e97', s: '#d11a4b', w: '#fff9ee' };
  const party = ['#fc615f', '#23a7a4', '#ffaa15', '#ab6ae3', '#fff9d8'];

  switch (id) {
    case 'birthday':
      sky('#ffae92', '#fff1be');
      confetti(party);
      box('#fff0dd', 0, 46, W, 14);
      for (let x = 0; x < W; x += 12) box('#ff8c8566', x, 46, 6, 14);
      for (let y = 46; y < H; y += 6) box('#ff8c8566', 0, y, W, 3);
      shadow(52, 52, 27);
      spark(48, 10, '#fff1be', 8);
      sprite('cake', 26, 6, 3, { k: '#602d3c', b: '#ba613e', d: '#893433', f: '#ffef51', o: '#ff7017', c: '#fff7df', s: '#ffe6d6', p: '#ff87a2', q: '#e65273', r: '#c83547' });
      for (let x = 32; x < 67; x += 6) box('#fff7df', x, 27, 4, 2);
      box('#fff7df', 33, 31, 2, 3);
      break;
    case 'xmas':
      sky('#126175', '#8ceddf');
      pines('#399699', 41, 9);
      pines('#105663', 48, 10);
      box('#edffff', 0, 45, W, 15);
      for (let i = 0; i < 35; i++) box('#b6e4f6', rand(W), 47 + rand(13), 2 + rand(8), 2);
      for (let i = 0; i < 74; i++) box('#fff', rand(W), rand(43), 1 + i % 2, 1 + i % 2);
      shadow(51, 52, 19);
      spark(48, 9, '#fff7aa', 6);
      sprite('tree', 27, 5, 3, { k: '#073c3b', g: '#20af65', G: '#077950', r: '#ff4844', b: '#8bf3ff', y: '#ffde44', T: '#623436', t: '#ab6339' });
      spark(16, 14);
      spark(79, 26);
      break;
    case 'pf':
      sky('#191449', '#7150bc');
      for (let i = 0; i < 66; i++) box('#ffffffad', rand(W), rand(46));
      for (let x = 0; x < W; x += 5) {
        const top = 43 + rand(12);
        box('#171644', x, top, 5, 17);
        for (let i = 0; i < 3; i++) box('#ffce7e', x + 1 + rand(2) * 2, top + 2 + rand(5) * 3);
      }
      for (const [x, y, size, color] of [[19, 30, 14, '#fc65b7'], [79, 21, 14, '#58e5ff'], [48, 23, 21, '#ffb840']]) {
        for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8;
          for (let r = 3; r <= size - (i % 2 ? 4 : 0); r += 2) {
            if (r === size - 3 || r === size - 2) continue;
            box(r < size / 3 ? '#fffec9' : color, x + Math.round(r * Math.cos(a)), y + Math.round(r * Math.sin(a)), 2, 2);
          }
        }
        spark(x, y, '#fff', 3);
      }
      break;
    case 'valentine':
      sky('#ff8fb5', '#ffe8d9');
      clouds('#ffd1dc');
      for (const [x, y] of [[-8, 41], [13, 49], [68, 46], [86, 39]]) {
        box('#fff2ed', x, y, 22, 20);
        box('#fff2ed', x + 5, y - 4, 11, 4);
      }
      sprite('heart', 26, 6, 3, heart);
      for (const [x, y] of [[15, 19], [76, 35]]) {
        box('#f05380', x, y, 7, 2);
        box('#f05380', x + 1, y + 2, 5, 1);
        box('#f05380', x + 2, y + 3, 3, 1);
        box('#f05380', x + 3, y + 4);
        for (const dx of [1, 4]) box('#f05380', x + dx, y - 1, 2);
      }
      for (const [x, y] of [[11, 32], [26, 7], [83, 13], [71, 48], [34, 41]]) spark(x, y, '#fff', 3);
      break;
    case 'easter':
      meadow();
      shadow(50, 50, 22);
      sprite('bunny', 31, 7, 3, { k: '#75535d', w: '#fffdf1', e: '#3e263d', n: '#e27872', p: '#f5a1a7', s: '#eedcda' });
      box('#fffdf1', 46, 37, 9, 6);
      box('#603d4a', 47, 37, 8, 2);
      box('#dd7471', 49, 39, 4, 2);
      for (const [x, y] of [[19, 35], [64, 37]]) sprite('egg', x, y, 1, { k: '#804568', p: '#ffbce1', w: '#fff', y: '#fff681', b: '#43b7f5', g: '#76d796', r: '#fa6580' });
      break;
    case 'mother':
      sky('#ac91e5', '#ffe4f9');
      clouds('#eedaff9e');
      for (let i = 0; i < 38; i++) spark(rand(W), rand(H), '#fff4', 1 + rand(2));
      for (const [x, y, s, p, q] of [[13, 20, 2, '#fff0b0', '#ffaa62'], [55, 19, 2, '#ffaeec', '#ca63c6'], [26, 6, 3, '#ff7d9d', '#ed4268']]) {
        sprite('flower', x, y, s, { k: '#913a70', p, q, G: '#1e7657', g: '#279d65', l: '#8cde66', h: '#fff' });
      }
      spark(19, 9, '#fff', 3);
      spark(79, 41);
      break;
    case 'invite':
      sky('#54d1ca', '#e4f5c2');
      confetti(party);
      sprite('balloons', 26, 7, 3, { k: '#513456', l: '#fffce5', w: '#fff', r: '#ff6265', s: '#d8305c', b: '#5086ff', d: '#355cce' });
      break;
    case 'diploma':
      sky('#5a4fc4', '#a687f5');
      confetti(['#fff69e', '#e4e6ff', '#ffbc52']);
      shadow(51, 52, 20);
      sprite('trophy', 26, 6, 3, { k: '#883b1c', y: '#ffcc2b', o: '#f08014', h: '#fffabe', b: '#6e394a', B: '#482a47' });
      break;
    case 'name':
      sky('#5881d0', '#a7e7fa');
      clouds('#ffffff55');
      box('#473758', 47, 0, 6, 13);
      box('#473758', 19, 11, 62, 40);
      box('#fff6de', 22, 14, 56, 34);
      box('#473758', 43, 16, 14, 3);
      box('#43aba6', 28, 24, 12, 12);
      box('#43aba6', 25, 38, 18, 5);
      for (let i = 0; i < 3; i++) box('#674e6b', 48, 26 + 6 * i, 24 - i * 4, 3);
      break;
    case 'base':
      meadow();
      shadow(51, 51, 26);
      sprite('house', 26, 5, 3, { k: '#583539', w: '#fff3ce', s: '#88443a', b: '#80dfff', h: '#fff', r: '#df5c37', d: '#b67643', q: '#f4c18b', c: '#b49281', D: '#7d5642' });
      break;
    case 'shop':
      sky('#844056', '#ffa758');
      box('#703939', 0, 47, W, 13);
      box('#ffc277', 0, 47, W, 4);
      for (let i = 0; i < 9; i++) {
        const x = i * 12 - 4;
        box(i % 2 ? '#f13c53' : '#fff2c4', x, 0, 12, 10);
        box(i % 2 ? '#bc2a54' : '#ffd19b', x, 10, 12, 3);
        box(i % 2 ? '#bc2a54' : '#ffd19b', x + 2, 13, 8, 2);
      }
      sprite('gem', 26, 8, 3, { k: '#104461', w: '#fff', D: '#159cbf', d: '#7bffed', l: '#22dbda' });
      spark(16, 36, '#fff9af');
      spark(83, 24, '#fff9af', 3);
      break;
    case 'wanted':
      sky('#9b5933', '#68342b');
      for (let y = 4; y < H; y += 12) box('#512632', 0, y, W, 2);
      box('#e89853', 24, 4, 54, 53);
      box('#ffe3a5', 23, 3, 54, 51);
      for (let x = 30; x <= 70; x += 10) spark(x, 9, '#9f5128');
      sprite('cat', 34, 14, 2, { k: '#5e312a', d: '#dc7434', o: '#ffab3d', w: '#fffde6', e: '#462736', g: '#7ada97', p: '#e97061' });
      box('#9f5128', 33, 46, 34, 3);
      break;
    case 'warning':
      sky('#ffb23f', '#ffdd6c');
      for (let x = -24; x < W; x += 16) {
        for (let y = 0; y < 8; y++) {
          box('#493034', x + y, y, 8);
          box('#493034', x + y, y + 52, 8);
        }
      }
      for (let i = 0; i < 12; i++) box('#493034', 47 - i * 2, 12 + i * 3, 6 + i * 4, 3);
      box('#ffde45', 47, 22, 6, 13);
      box('#ffde45', 47, 38, 6, 5);
      break;
    case 'signpost':
      meadow();
      box('#643638', 46, 10, 8, 44);
      box('#ac602d', 48, 10, 3, 44);
      for (const [y, dir] of [[13, 1], [31, -1]]) {
        box('#643638', 28, y, 44, 14);
        box('#ffc36d', 30, y + 2, 40, 10);
        for (let i = 0; i < 5; i++) {
          box('#643638', 48 + dir * (24 + i * 2), y + i, 4, 14 - 2 * i);
          box('#ffc36d', 48 + dir * (22 + i * 2), y + 2 + i, 4, 10 - 2 * i);
        }
      }
      break;
  }
  return canvas;
}
