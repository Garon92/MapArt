// Cedule a pozvánky. Kresba obsahuje jen podklad, všechny nápisy se dají přepsat.
// Jednotka je jeden bod ve výsledné mapě, čísla barev jsou přímo bajty mapy.
import { COLORS } from './palette.js';
import { STICKERS, STICKER_SIZE } from './stickers.js';

const inks = new Map(COLORS.map(({ byte, rgb }) => [byte, 'rgb(' + rgb.join(',') + ')']));
const label = (text, y, size, color, shadow, x = 0.5) => ({
  text, y: y / 128, x, size, color,
  effect: shadow ? 'shadow' : 'none', effectColor: shadow, effectSize: size >= 3 ? 2 : 1,
});

function paint(ctx, id, width) {
  function box(color, x, y, w = 1, h = 1) {
    ctx.fillStyle = inks.get(color);
    ctx.fillRect(x, y, w, h);
  }
  let seed = 173;
  const rand = (max) => Math.floor(((seed = seed * 16807 % 2147483647) / 2147483647) * max);
  function bands(...colors) {
    colors.forEach((c, i) => box(c, 0, Math.floor(i * 128 / colors.length), width, Math.ceil(128 / colors.length)));
  }
  function line(color, x, y, x1, y1, size = 1) {
    const n = Math.max(1, Math.abs(x1 - x), Math.abs(y1 - y));
    for (let i = 0; i <= n; i++)
      box(color, x + Math.round((x1 - x) * i / n), y + Math.round((y1 - y) * i / n), size, size);
  }
  function oval(color, x, y, r, h = r) {
    for (let i = -h; i <= h; i++) {
      const w = Math.round(r * Math.sqrt(1 - (i / (h + 0.25)) ** 2));
      box(color, x - w, y + i, 2 * w + 1);
    }
  }
  function plate(color, x, y, w, h, cut = 2) {
    box(color, x + cut, y, w - cut * 2, h);
    box(color, x, y + cut, w, h - cut * 2);
    if (cut >= 4) box(color, x + 2, y + 2, w - 4, h - 4);
  }
  function sticker(id, x, y, scale) {
    const { px } = STICKERS.find((s) => s.id === id);
    px.forEach((c, i) => {
      if (c) box(c, x + i % STICKER_SIZE * scale, y + Math.floor(i / STICKER_SIZE) * scale, scale, scale);
    });
  }
  function spark(x, y, color = 34, n = 3) {
    box(color, x - n, y, 2 * n + 1);
    box(color, x, y - n, 1, 2 * n + 1);
    if (n > 2) box(color, x - 1, y - 1, 3, 3);
  }
  function stars(h) {
    for (let i = 0; i < width / 2; i++) {
      const x = rand(width), y = rand(h);
      if (i % 12) box(i % 2 ? 21 : 34, x, y);
      else spark(x, y, i % 3 ? 126 : 34, 1 + rand(2));
    }
  }
  function clouds(h) {
    for (let i = 0; i < width / 16; i++) {
      const x = rand(width + 20) - 30, y = 6 + rand(h);
      box(33, x, y, 20 + rand(24), 2);
      box(34, x + 4, y - 3, 16 + rand(9), 4);
      box(34, x + 8, y - 6, 8 + rand(5), 4);
    }
  }
  function hills(c, y, height, size = 5) {
    for (let x = 0; x < width; x += size) {
      const top = y + Math.round(height * (Math.cos(x / 17) + Math.sin(x / 11)) / 2);
      box(c, x, top, size, 128 - top);
    }
  }
  function grass(y) {
    hills(110, y, 8);
    hills(6, y + 7, 5);
    for (let i = 0; i < width; i++) {
      const x = rand(width), top = y + 10 + rand(118 - y);
      box(i % 2 ? 78 : 4, x, top, rand(6) + 1, 2);
      if (i % 10 === 0) spark(x, top, i % 20 ? 122 : 58, 1);
    }
  }
  function wood(x, y, w, h) {
    plate(205, x, y, w, h, 5);
    plate(138, x + 2, y + 2, w - 4, h - 5, 3);
    box(42, x + 4, y + 2, w - 8, 2);
    for (let i = 0; i < w; i++) box(i % 2 ? 137 : 42, x + 3 + rand(w - 18), y + 4 + rand(h - 9), 2 + rand(12));
    for (const left of [x + 6, x + w - 10]) {
      box(205, left, y + (h >> 1) - 1, 4, 4);
      box(162, left, y + (h >> 1) - 1, 3, 3);
      box(10, left, y + (h >> 1) - 1, 2);
    }
  }
  function awning(c, shade) {
    box(205, 0, 0, 128, 24);
    for (let x = -8; x < 128; x += 16) {
      const stripe = x % 32 === 8;
      box(stripe ? c : 58, x, 0, 16, 16);
      plate(stripe ? shade : 146, x, 14, 16, 9);
      plate(stripe ? c : 58, x, 13, 16, 7);
      box(stripe ? shade : 146, x, 12, 16, 1);
    }
  }
  switch (id) {
    case 'castle': {
      bands(129, 70, 126, 34);
      clouds(56);
      hills(94, 66, 22);
      grass(78);
      // Kamenné věže s prapory, okny a cimbuřím.
      for (const x of [26, 230]) {
        box(189, x - 14, 40, 28, 72);
        box(38, x - 12, 40, 24, 70);
        box(158, x + 4, 44, 8, 66);
        for (let y = 52; y < 102; y += 6)
          box(37, x - 10 + rand(9), y, 6, 4);
        for (const y of [55, 79]) {
          plate(189, x - 5, y, 8, 13);
          box(10, x - 3, y + 3, 3, 9);
          box(34, x - 6, y + 13, 10, 2);
        }
        box(189, x - 17, 40, 34, 9);
        box(33, x - 17, 40, 34, 5);
        for (let i = -17; i < 17; i += 9) box(58, x + i, 34, 7, 10);
        box(189, x - 1, 6, 2, 35);
        box(209, x, 9, 17, 11);
        box(114, x + 9, 12, 12, 11);
        box(122, x + 1, 10, 2, 9);
        spark(x, 6, 122);
      }
      plate(189, 40, 35, 176, 76, 8);
      plate(162, 42, 33, 172, 74, 8);
      plate(122, 42, 31, 172, 74, 8);
      plate(103, 45, 34, 166, 68, 6);
      box(102, 52, 39, 152, 40);
      sticker('crown', 104, -2, 3);
      for (const x of [52, 204]) spark(x, 91, 122);
      break;
    }
    case 'bakery': {
      bands(146, 10, 10, 146);
      for (let x = 0; x < 128; x += 8) box(9, x, 0, 2, 100);
      awning(209, 113);
      oval(8, 65, 68, 37, 5);
      // Bochník s kůrkou, zářezy a moukou.
      plate(192, 29, 42, 70, 26, 7);
      plate(192, 37, 35, 54, 29, 6);
      plate(150, 31, 43, 66, 22, 6);
      plate(150, 39, 37, 50, 20, 6);
      plate(62, 33, 43, 61, 17, 5);
      plate(62, 39, 37, 48, 21, 6);
      for (const x of [51, 65, 79]) {
        line(150, x, 37, x - 7, 48, 6);
        line(10, x - 1, 37, x - 7, 46, 5);
      }
      for (let i = 0; i < 14; i++) box(10, 36 + rand(51), 54 + rand(5), 2);
      for (const x of [18, 110]) {
        spark(x, 43, 58, 5);
        spark(x, 58, 62, 2);
      }
      wood(4, 74, 120, 50);
      plate(223, 9, 79, 110, 39);
      break;
    }
    case 'arcade': {
      bands(99, 97, 66, 82);
      stars(34);
      oval(82, 57, 55, 38);
      for (let y = 18; y < 84; y += 2) {
        const half = Math.floor(Math.sqrt(38 ** 2 - (y - 55) ** 2));
        if (y < 44 || y % 8) box(y < 32 ? 122 : y < 50 ? 62 : 212, 57 - half, y, half * 2 + 1, 2);
      }
      hills(190, 75, 12, 3);
      box(191, 0, 85, 256, 43);
      for (let x = -14; x < 19; x++) line(98, 56 + x * 12, 85, 56 + x * 41, 127);
      for (const y of [85, 90, 97, 107, 121]) box(66, 0, y, 256);
      plate(82, 97, 24, 151, 70, 7);
      plate(191, 99, 26, 147, 66, 5);
      box(126, 116, 64, 113, 1);
      // Retro ovladač
      for (const [c, p] of [[191, 0], [126, 2], [191, 4], [58, 7]]) {
        plate(c, 12 + p, 43 + p, 89 - 2 * p, 43 - 2 * p, 9);
        for (const x of [12, 74]) plate(c, x + p, 56 + p, 27 - 2 * p, 41 - 2 * p, 6);
      }
      box(191, 33, 55, 7, 21);
      box(191, 26, 62, 21, 7);
      oval(66, 74, 69, 5);
      oval(209, 84, 60, 5);
      box(190, 50, 70, 5, 3);
      box(190, 58, 70, 5, 3);
      break;
    }
    case 'potion': {
      bands(191);
      for (const [r, c] of [[59, 99], [49, 96], [39, 98], [30, 66]]) oval(c, 64, 44, r, r - 6);
      stars(72);
      oval(191, 64, 72, 32, 4);
      oval(191, 64, 50, 23);
      box(191, 53, 14, 23, 24);
      oval(126, 64, 50, 20);
      box(126, 56, 14, 17, 24);
      oval(191, 64, 50, 17);
      box(191, 59, 15, 11, 24);
      oval(64, 64, 51, 16);
      box(191, 50, 34, 29, 10);
      oval(82, 64, 46, 14, 5);
      line(212, 73, 52, 66, 63, 3);
      oval(82, 56, 56, 3);
      box(191, 54, 7, 21, 12);
      box(150, 56, 9, 17, 8);
      box(62, 56, 9, 11, 8);
      plate(191, 48, 16, 33, 10);
      box(126, 50, 18, 29, 5);
      box(34, 53, 18, 7, 4);
      box(34, 46, 45, 3, 9);
      spark(51, 39, 34, 4);
      for (const [x, y] of [[24, 30], [33, 57], [97, 21], [107, 48]]) spark(x, y, 122, 4);
      plate(96, 7, 102, 114, 20, 4);
      break;
    }
    case 'rail': {
      bands(70, 126, 10);
      clouds(38);
      grass(61);
      for (let i = 0; i < 5; i++) oval(58, 42 + i * 18, [37, 26, 18, 18, 10][i], 5 + i * 3);
      box(193, 0, 104, width, 9);
      for (let x = 3; x < width; x += 18) box(106, x, 110, 12, 6);
      box(33, 0, 104, width, 3);
      box(118, 34, 48, 14, 24);
      box(118, 29, 44, 24, 8);
      box(162, 34, 56, 14, 4);
      plate(118, 19, 61, 77, 29, 6);
      box(86, 24, 65, 68, 5);
      for (const x of [36, 57]) {
        box(86, x, 61, 5, 21);
        box(32, x, 62, 3, 10);
      }
      box(162, 16, 68, 9, 13);
      box(122, 16, 70, 6, 9);
      box(114, 74, 43, 44, 44);
      box(209, 77, 44, 34, 42);
      box(118, 68, 39, 56, 7);
      for (const x of [81, 98]) {
        box(118, x, 50, 14, 18);
        box(126, x + 2, 52, 10, 14);
        line(34, x + 2, 60, x + 9, 53, 2);
      }
      box(162, 17, 82, 101, 6);
      for (const x of [35, 67, 99]) {
        oval(118, x, 91, 13);
        oval(209, x, 91, 10);
        oval(113, x, 91, 6);
        oval(33, x, 91, 3);
      }
      box(32, 35, 90, 65, 3);
      box(118, 136, 65, 7, 39);
      box(118, 233, 65, 7, 39);
      plate(118, 124, 26, 126, 62, 4);
      plate(58, 126, 28, 122, 58);
      box(103, 129, 31, 116, 36);
      break;
    }
    case 'harvest': {
      bands(70, 126, 10);
      clouds(35);
      grass(52);
      // Větrný mlýn na kopci
      box(193, 14, 33, 25, 34);
      box(58, 16, 33, 21, 33);
      for (let i = 0; i < 10; i++) box(114, 24 - 2 * i, 17 + 2 * i, 4 + 4 * i, 2);
      box(106, 22, 53, 8, 13);
      for (const [a, b] of [[1, -2], [2, 1], [-1, 2], [-2, -1]]) {
        line(192, 26, 34, 26 + 11 * a, 34 + 11 * b, 2);
        line(106, 25 + 4 * a, 33 + 4 * b, 25 + 11 * a, 33 + 11 * b, 5);
        line(10, 26 + 4 * a, 34 + 4 * b, 26 + 11 * a, 34 + 11 * b, 3);
      }
      for (let x = 0; x < 128; x += 6) {
        const y = 44 + (x < 50 ? 22 : 0) + rand(12);
        box(162, x, y, 2, 32);
        for (let j = 0; j < 5; j++) box(j % 2 ? 121 : 122, x - 2 + j % 2 * 3, y + j * 2, 3, 4);
      }
      wood(3, 73, 122, 49);
      sticker('pumpkin', 39, 38, 3);
      sticker('pumpkin', 74, 54, 2);
      break;
    }
    case 'mine': {
      bands(118);
      for (let y = 0; y < 128; y += 14)
        for (let x = -(y % 28); x < 256; x += 27)
          plate([85, 84, 189, 87][rand(4)], x, y, 26, 13);
      for (const x of [16, 218]) wood(x, 4, 22, 130);
      wood(0, 9, 256, 21);
      plate(118, 79, 35, 136, 63, 5);
      sticker('gem', 9, 31, 5);
      spark(29, 48, 34, 5);
      spark(72, 83, 126);
      for (let i = 0; i < 38; i++) box(i % 2 ? 125 : 220, rand(256), 108 + rand(18), 4, 3);
      break;
    }
    case 'inn': {
      bands(128, 70, 126);
      clouds(67);
      hills(94, 72, 27);
      grass(98);
      for (const x of [17, 103]) {
        for (let y = -2; y < 48; y += 9) {
          plate(205, x, y, 9, 13);
          box(162, x + 2, y + 1, 5, 10);
          box(205, x + 3, y + 3, 3, 7);
        }
      }
      wood(2, 39, 124, 66);
      sticker('house', 40, 4, 3);
      box(9, 27, 73, 74);
      for (const x of [1, 95]) sticker('flower', x, 96, 2);
      break;
    }
    case 'port': {
      bands(102, 70, 21, 146, 10);
      oval(122, 41, 54, 22);
      clouds(23);
      box(94, 0, 62, 128, 66);
      for (let i = 0; i < 84; i++) box(i % 2 ? 126 : 93, rand(128), 62 + rand(30), 2 + rand(13));
      oval(189, 91, 77, 41, 17);
      for (let y = 0; y < 48; y += 4) {
        const w = 9 + Math.floor(y / 8);
        box(y % 24 < 12 ? 58 : 209, 89 - w, 26 + y, w * 2, 4);
        box(y % 24 < 12 ? 38 : 113, 89 + w - 7, 26 + y, 7, 4);
      }
      box(118, 73, 25, 32, 4);
      box(118, 80, 14, 18, 12);
      box(122, 82, 16, 14, 9);
      for (let i = 0; i < 10; i++) box(114, 87 - i, 5 + i, 4 + i * 2);
      spark(84, 21, 34, 5);
      for (const [x, y] of [[10, 40], [28, 27], [42, 42]]) {
        line(103, x, y, x + 5, y + 4, 2);
        line(103, x + 5, y + 4, x + 10, y, 2);
      }
      plate(103, 2, 80, 124, 44, 6);
      break;
    }
    case 'shop': {
      bands(223, 220, 223);
      box(126, 5, 0, 2, 128);
      box(126, 121, 0, 2, 128);
      awning(234, 221);
      sticker('apple', 40, 24, 3);
      for (const x of [23, 105]) {
        spark(x, 42, 122, 5);
        spark(x + 5, 62, 58, 2);
      }
      box(10, 0, 96, 128, 24);
      break;
    }
    case 'portal': {
      bands(191);
      for (let i = 0; i < 6; i++) {
        const p = i * 4;
        plate([189, 118, 96, 98, 66, 64][i], 26 + p, 5 + p, 76 - p * 2, 75 - p * 2, 5);
      }
      stars(80);
      for (let i = 0; i < 80; i++) box(i % 2 ? 82 : 97, 37 + rand(52), 18 + rand(54), 2, 1 + rand(4));
      for (let i = 0; i < 3; i++) {
        box(99, 18 - i * 10, 76 + i * 4, 92 + i * 20, 4);
        box(98, 18 - i * 10, 76 + i * 4, 92 + i * 20);
      }
      break;
    }
    case 'paths': {
      bands(70, 126, 10);
      clouds(32);
      hills(94, 61, 32);
      hills(221, 78, 20);
      grass(101);
      for (const x of [10, 231]) {
        box(193, x, 24, 16, 98);
        box(42, x + 2, 25, 11, 94);
      }
      for (const [y, right] of [[5, false], [45, true], [85, false]]) {
        wood(right ? 3 : 29, y, 224, 36);
        box(205, right ? 226 : 19, y + 11, 11, 15);
        box(122, right ? 225 : 18, y + 14, 12, 9);
        for (let i = 0; i < 17; i++) {
          const x = right ? 250 - i : 3 + i;
          box(205, x, y + 16 - i, 2, i * 2 + 4);
          if (i > 3) box(122, x, y + 20 - i, 2, i * 2 - 4);
        }
      }
      sticker('house', 36, 7, 2);
      sticker('gem', 183, 47, 2);
      sticker('pumpkin', 36, 87, 2);
      break;
    }
    case 'treasure': {
      bands(93);
      for (let i = 0; i < 134; i++) box(i % 2 ? 126 : 94, rand(128), rand(128), 4 + rand(9), 2);
      plate(194, 7, 6, 114, 118, 9);
      plate(9, 9, 6, 110, 115, 8);
      plate(10, 11, 8, 106, 109, 8);
      for (let i = 0; i < 16; i++) box(9, 13 + rand(94), 11 + rand(103), rand(6) + 2, 3);
      for (const x of [6, 110]) plate(240, x, 5, 12, 118, 3);
      for (const y of [2, 117]) {
        for (const x of [6, 110]) {
          plate(106, x - 2, y, 16, 9);
          box(162, x, y + 1, 12, 3);
        }
      }
      for (let i = 0; i < 20; i++) {
        const t = i * 0.25;
        box(106, 25 + Math.round(13 * t), 61 + Math.round(13 * Math.sin(t * 1.8)), 3, 3);
      }
      line(114, 79, 57, 98, 77, 5);
      line(114, 98, 57, 79, 77, 5);
      for (const x of [23, 97]) {
        line(110, x, 43, x + 5, 35, 2);
        line(110, x + 5, 35, x + 10, 43, 2);
      }
      break;
    }
    case 'fishing': {
      bands(126, 125, 94, 93, 92, 103);
      for (let x = 1; x < 128; x += 18) box(58, x, 4 + rand(7), 12, 2);
      for (const x of [0, 8, 119, 124]) for (let i = 0; i < 29; i++) box(i % 3 ? 221 : 234, x + Math.round(Math.sin(i / 3) * 3), 126 - i * 2, 5, 3);
      for (const [x, y, r] of [[18, 34, 6], [28, 19, 3], [98, 62, 3], [113, 26, 5]]) {
        oval(34, x, y, r);
        oval(126, x, y, r - 1);
      }
      for (let i = 0; i < 12; i++) box(62, 87 + i * 2, 39 - i, 2, 10 + i * 2);
      oval(150, 66, 44, 13, 23);
      oval(62, 62, 44, 28, 17);
      oval(10, 60, 53, 19, 8);
      for (const x of [54, 73]) {
        box(114, x, 28, 7, 31);
        box(58, x - 3, 28, 7, 31);
      }
      oval(118, 44, 40, 4);
      box(34, 42, 38, 3, 3);
      line(114, 35, 48, 41, 48, 2);
      box(114, 42, 46, 2, 3);
      oval(150, 64, 46, 8, 5);
      break;
    }
    case 'cinema': {
      bands(113);
      for (const y of [0, 104]) {
        box(118, 0, y, 256, 24);
        for (let x = 1; x < 256; x += 16) {
          box(58, x, y + 2, 8, 5);
          box(58, x, y + 17, 8, 5);
        }
      }
      plate(162, 85, 31, 164, 66, 5);
      plate(10, 87, 33, 160, 62, 4);
      for (let x = 93; x < 247; x += 12)
        for (const y of [36, 90]) box(62, x, y, 3, 3);
      for (let i = 0; i < 39; i++) {
        const x = 17 + rand(55), y = 39 + rand(14) - Math.floor((24 - Math.abs(44 - x)) / 3);
        oval(121, x, y, 8);
        oval(i % 2 ? 10 : 58, x, y - 2, 7);
      }
      for (let i = 0; i < 22; i++) {
        const p = Math.floor(i / 3);
        box(209, 10 + p, 52 + i * 2, 68 - p * 2, 2);
        for (let j = -1; j <= 1; j++) box(58, 40 + j * (20 - Math.floor(p / 2)), 52 + i * 2, 8, 2);
      }
      box(58, 8, 51, 72, 6);
      break;
    }
    case 'race': {
      bands(114, 209, 209, 114);
      for (const y of [0, 104]) for (let x = 0; x < 256; x += 12) {
        box(x % 24 ? 118 : 58, x, y, 12, 12);
        box(x % 24 ? 58 : 118, x, y + 12, 12, 12);
      }
      for (const y of [48, 60, 72]) box(122, 2 + rand(16), y, 64, 3);
      box(118, 9, 87, 92, 4);
      plate(118, 35, 42, 44, 31, 6);
      box(126, 40, 46, 14, 14);
      box(126, 59, 46, 15, 14);
      plate(118, 13, 58, 85, 22, 5);
      plate(122, 15, 61, 81, 14, 4);
      box(34, 87, 64, 9, 5);
      for (const x of [32, 79]) {
        oval(118, x, 77, 12);
        oval(38, x, 77, 7);
        oval(86, x, 77, 3);
      }
      break;
    }
    case 'balloon': {
      bands(129, 70, 126, 10);
      clouds(82);
      hills(94, 107, 22);
      hills(221, 122, 16);
      for (const [x, y, r] of [[18, 49, 11], [105, 26, 13], [62, 30, 25]]) {
        const base = y + r + 10;
        box(192, x - 5, base - 16, 2, 16);
        box(192, x + 3, base - 16, 2, 16);
        box(106, x - 6, base - 3, 12, 7);
        box(62, x - 6, base - 3, 12, 3);
        oval(209, x, y, r, r + 2);
        oval(58, x, y, Math.floor(r * 0.7), r + 2);
        oval(209, x, y, Math.floor(r * 0.3), r + 2);
      }
      plate(103, 5, 75, 118, 44, 5);
      break;
    }
    case 'camp': {
      bands(191, 99, 96, 98, 82);
      stars(73);
      oval(10, 225, 22, 16);
      oval(191, 218, 19, 15);
      hills(189, 95, 10);
      for (let x = 0; x < width; x += 13 + rand(9)) {
        const y = (x > 80 && x < 222 ? 76 : 33) + rand(24);
        for (let i = 0; i < 41; i++) {
          const r = Math.floor(i / 4) + i % 7;
          box(118, x - r, y + i * 2, r * 2 + 1, 2);
        }
      }
      box(118, 0, 101, width, 27);
      oval(113, 60, 105, 44, 10);
      oval(150, 60, 102, 32, 8);
      for (let i = 0; i < 38; i++) box([122, 62, 209][rand(3)], 38 + rand(43), 9 + rand(60), 2, 3);
      for (const [x, y, r, c] of [[61, 69, 23, 209], [52, 73, 15, 62], [65, 77, 15, 62], [61, 85, 13, 122], [61, 89, 8, 58]]) {
        oval(c, x, y, r);
        for (let i = 0; i < r; i++) {
          const left = x + Math.floor(Math.sin(i / 6) * 5) - Math.floor(i / 2);
          box(c, left, y - r * 2 + i * 2, 1 + i, 3);
        }
      }
      for (const [x, x1] of [[33, 78], [78, 33]]) {
        line(205, x, 90, x1, 101, 9);
        line(138, x + 1, 90, x1 + 1, 101, 6);
        oval(162, x + 4, 94, 4);
      }
      break;
    }
  }
}

function design(id, name, category, tags, columns, texts, focus = 0) {
  return { id, name, category, tags, columns, texts, focus, draw: (ctx) => paint(ctx, id, columns * 128) };
}

export const signs = [
  design('castle', 'Brána hradu', 'signs', 'vstup vítání hrad království věž základna', 2,
    [label('VÍTEJTE', 61, 3, 58, 103), label('na našem hradě', 89, 1, 122)], 1),
  design('bakery', 'Pekárna', 'signs', 'stánek obchod jídlo bochník pečivo', 1,
    [label('PEKÁRNA', 93, 2, 10, 118), label('Čerstvý chléb', 110, 1, 58)], 1),
  design('arcade', 'Herní večer', 'events', 'pozvánka hry retro neon ovladač turnaj', 2,
    [label('HERNA', 46, 3, 126, 97, 0.675), label('Pátek v 18:00', 77, 1, 58, 0, 0.675)], 1),
  design('potion', 'Lektvary', 'signs', 'kouzla alchymie prodej obchod cena lahvička', 1,
    [label('LEKTVARY', 89, 2, 58, 97), label('Za 1 diamant', 112, 1, 10)], 1),
  design('rail', 'Nádraží', 'signs', 'vlak cesta stanice doprava nástupiště', 2,
    [label('EXPRES', 49, 3, 58, 118, 0.73), label('Směr vesnice', 76, 1, 103, 0, 0.73)], 1),
  design('harvest', 'Farma', 'signs', 'mlýn obilí dýně zelenina jídlo', 1,
    [label('FARMA', 94, 3, 10, 205), label('U mlýna', 111, 1, 58, 205)], 1),
  design('mine', 'Diamantový důl', 'signs', 'drahokam diamant těžba doly cesta', 2,
    [label('DŮL', 57, 3, 126, 103, 0.57), label('Vchod →', 82, 2, 58, 103, 0.57)]),
  design('inn', 'Jmenovka na dům', 'signs', 'jméno domov základna dům chalupa', 1,
    [label('Tady bydlí', 61, 1, 10, 205), label('Jméno', 89, 2, 58, 205)], 1),
  design('port', 'Přístav', 'signs', 'moře voda pobřeží maják lodě', 1,
    [label('PŘÍSTAV', 99, 2, 58, 118), label('Kotviště č. 1', 115, 1, 10)], 1),
  design('shop', 'Stánek s ovocem', 'signs', 'obchod cena diamanty prodej jablko', 1,
    [label('JABLKA', 82, 2, 58, 118), label('5 za 1 diamant', 108, 1, 205)], 1),
  design('portal', 'Tajný portál', 'signs', 'souřadnice nether svět kouzla brána', 1,
    [label('PORTÁL', 99, 2, 58, 97), label('X: 120  Z: 80', 117, 1, 126)], 1),
  design('paths', 'Kam dál?', 'signs', 'rozcestník cesta směr navigace šipky', 2,
    [label('Vesnice', 22, 3, 58, 205, 0.605), label('Důl', 62, 3, 122, 205, 0.39), label('Farma', 102, 3, 58, 205, 0.605)]),
  design('treasure', 'Hon za pokladem', 'events', 'pozvánka hledání poklad mapa výprava', 1,
    [label('POKLAD', 27, 2, 114), label('Výprava', 91, 2, 193), label('Zítra v 15:00', 108, 1, 193)], 2),
  design('fishing', 'Rybářské závody', 'events', 'pozvánka ryby rybolov soutěž jezero moře', 1,
    [label('RYBOLOV', 81, 2, 58, 103), label('Neděle v 10:00', 106, 1, 10, 103)], 1),
  design('cinema', 'Lístek do kina', 'events', 'pozvánka vstupenka film popcorn', 2,
    [label('KINO', 55, 3, 114, 0, 0.65), label('Dnes ve 20:00', 78, 1, 193, 0, 0.65)], 1),
  design('race', 'Velká cena', 'events', 'pozvánka auto závody závodní motokára soutěž cíl', 2,
    [label('ZÁVODY', 52, 3, 58, 115, 0.69), label('V sobotu ve 14:00', 80, 1, 10, 115, 0.69)], 1),
  design('balloon', 'Slavnost balónů', 'events', 'pozvánka festival lety obloha výlet', 1,
    [label('BALÓNY', 92, 2, 58, 118), label('Start v 9:00', 109, 1, 122)], 1),
  design('camp', 'Večer u ohně', 'events', 'pozvánka les tábor oheň táboření noc', 2,
    [label('TÁBORÁK', 43, 3, 122, 118, 0.61), label('V pátek u jezera', 69, 1, 58, 118, 0.61)], 1),
];
