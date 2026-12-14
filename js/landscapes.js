// Jedna ilustrace = jedna celá mapa. Čísla barev jsou přímo bajty mapy,
// aby se detaily při převodu do herní palety neslily.
import { COLORS } from './palette.js';

const inks = [];
for (const { byte, rgb } of COLORS) inks[byte] = '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join('');

function brushes(ctx) {
  let seed = 47;
  const rand = n => Math.floor((seed = seed * 16807 % 2147483647) / 2147483647 * n);
  const pick = colors => colors[rand(colors.length)];
  const box = (c, x, y, w = 1, h = 1) => {
    ctx.fillStyle = inks[c];
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const oval = (c, x, y, rx, ry = rx) => {
    for (let i = -ry; i <= ry; i++) {
      const dx = Math.round(rx * Math.sqrt(1 - (i / (ry + 0.25)) ** 2));
      box(c, x - dx, y + i, 2 * dx + 1);
    }
  };
  const line = (c, x, y, u, v, size = 1) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x - u), Math.abs(y - v))));
    for (let i = 0; i <= n; i++) box(c, x + (u - x) * i / n, y + (v - y) * i / n, size, size);
  };
  // Vodorovné řezy, i pro nekonvexní tvary (hory, větve a břehy).
  const poly = (c, ...p) => {
    for (let y = 0.5; y < 128; y++) {
      const cuts = [];
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        if ((p[i + 1] > y) !== (p[j + 1] > y)) {
          cuts.push(Math.round(p[i] + (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1])));
        }
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i < cuts.length; i += 2) box(c, cuts[i], y - 0.5, cuts[i + 1] - cuts[i]);
    }
  };
  const bands = (...pairs) => {
    for (let i = 0; i < pairs.length; i += 2) box(pairs[i + 1], 0, pairs[i], 128, 128 - pairs[i]);
  };
  const flecks = (colors, count, x, y, w, h, length = 1) => {
    for (let i = 0; i < count; i++) box(pick(colors), x + rand(w), y + rand(h), 1 + rand(length));
  };
  const spark = (x, y, r = 2, c = 58) => {
    box(c, x - r, y, 2 * r + 1);
    box(c, x, y - r, 1, 2 * r + 1);
    if (r >= 3) box(c, x - 1, y - 1, 3, 3);
  };
  const stars = h => {
    flecks([20, 21, 22, 126, 58], h, 0, 0, 128, h);
    for (let i = 0; i < 7; i++) spark(rand(128), rand(h), 1 + rand(2));
  };
  const birds = (c, x, y) => {
    for (const [dx, dy, s] of [[0, 0, 3], [10, -5, 2], [-8, 6, 2]]) {
      line(c, x + dx - s, y + dy, x + dx, y + dy + 1);
      line(c, x + dx, y + dy + 1, x + dx + s, y + dy - 1);
    }
  };
  const cloud = (x, y, r, light, shade) => {
    const heights = Array.from({ length: 9 }, (_, i) => 2 + rand(r) + Math.floor((4 - Math.abs(i - 4)) * r / 5));
    for (const [j, c] of [shade, light].entries()) {
      heights.forEach((b, i) => oval(c, x + (i - 4) * r / 2, y - b / 2 - j * 2, r, Math.floor(b / 2)));
    }
    box(light, x - r * 3 - 3, y - 2, r * 6 + 7);
    box(shade, x - r * 3, y, r * 6);
  };
  const pine = (x, y, h, c, light = c) => {
    box(c, x, y - h, h > 24 ? 2 : 1, h);
    for (let i = 2; i < h * 0.9; i += 2) {
      const w = Math.ceil(i / 5 + rand(2));
      const b = y - h + i;
      line(c, x, b - 2, x + w, b);
      line(light, x, b - 2, x - w, b);
      box(c, x - w + 1, b, 2 * w);
    }
  };
  const reflection = (colors, x, y, w, h) => {
    for (let i = 0; i < h; i++) {
      const r = Math.round((1 - i / h) * w);
      if (rand(5)) box(pick(colors), x - r + rand(9) - 5, y + i, r * 2 + rand(5) + 1);
    }
  };
  return { rand, pick, box, oval, line, poly, bands, flecks, spark, stars, birds, cloud, pine, reflection };
}

function sakura(ctx) {
  const { rand, box, oval, line, poly, bands, flecks, cloud, birds, reflection } = brushes(ctx);
  bands(0, 20, 14, 21, 32, 22, 47, 242, 64, 10);
  oval(58, 84, 37, 15);
  cloud(109, 46, 6, 242, 82);
  cloud(45, 37, 4, 58, 242);
  birds(190, 64, 23);
  poly(20, 0, 69, 23, 57, 41, 63, 54, 57, 68, 43, 76, 43, 89, 56, 122, 67, 128, 64, 128, 80, 0, 80);
  poly(23, 38, 73, 56, 61, 70, 45, 75, 43, 67, 55, 69, 53, 61, 64, 72, 58, 62, 69);
  poly(58, 52, 59, 68, 43, 76, 43, 92, 57, 79, 51, 82, 56, 74, 49, 74, 54, 70, 49, 62, 57, 65, 51);
  poly(190, 0, 54, 41, 70, 87, 74, 128, 49, 128, 82, 0, 82);
  bands(78, 82, 82, 21, 90, 20, 104, 23);
  reflection([82, 242, 58], 84, 79, 14, 34);
  flecks([22, 82, 21], 100, 0, 79, 128, 36, 7);
  // Brána torii na protějším břehu.
  for (const x of [70, 97]) {
    box(211, x, 63, 4, 23);
    box(210, x + 1, 63, 3, 19);
    box(191, x - 1, 83, 6, 3);
    box(188, x - 3, 85, 10, 2);
    reflection([190, 212], x + 1, 87, 3, 9);
  }
  box(210, 65, 69, 41, 2);
  box(210, 84, 63, 3, 7);
  box(211, 65, 62, 41, 3);
  poly(191, 60, 57, 72, 59, 99, 59, 111, 57, 107, 62, 64, 62);
  poly(191, 0, 92, 26, 98, 68, 108, 91, 128, 0, 128);
  poly(189, 128, 85, 104, 97, 88, 100, 128, 104);
  poly(228, 0, 113, 15, 85, 24, 70, 21, 45, 1, 29, 0, 18, 30, 44, 58, 31, 39, 45, 28, 53, 35, 74, 23, 96, 46, 105);
  line(153, 33, 75, 21, 91, 2);
  line(228, 27, 46, 46, 13, 3);
  line(228, 28, 65, 55, 48, 2);
  for (const [cx, cy, w] of [[118, 55, 15], [2, 60, 16], [54, 41, 10], [4, 24, 23], [38, 23, 17], [56, 9, 15], [25, 4, 25], [7, 120, 21], [45, 125, 19], [125, 114, 19]]) {
    for (const [i, c] of [213, 80, 81, 82].entries()) {
      for (let j = 0; j < 11; j++) oval(c, cx - w + rand(2 * w), cy - i * 4 + rand(6), 4 + rand(6), 3 + rand(4));
    }
    flecks([242, 58, 81], 25, cx - w, cy - 15, w * 2, 10, 3);
  }
  flecks([82, 82, 242], 56, 2, 20, 125, 105, 2);
}

function waterfall(ctx) {
  const { rand, pick, box, oval, line, poly, bands, flecks, cloud, pine } = brushes(ctx);
  bands(0, 69, 19, 70, 37, 126);
  cloud(19, 24, 9, 58, 38);
  cloud(108, 29, 7, 58, 38);
  poly(68, 0, 63, 59, 12, 72, 27, 80, 22, 128, 66, 128, 105, 0, 105);
  poly(94, 59, 12, 49, 34, 52, 32, 42, 55, 15, 61);
  poly(58, 42, 27, 59, 12, 72, 27, 64, 23, 65, 28, 58, 20, 51, 30, 53, 24);
  for (let i = 0; i < 42; i++) pine(rand(128), 62, rand(21) + 12, 224, 225);
  for (let x = 0; x < 128; x += 5) {
    const y = x < 57 ? 65 : x > 105 ? 40 + rand(6) : 49;
    box(pick([92, 95, 159]), x, y, 5, 60);
    box(156, x, y, 4, 5 + rand(38));
    box(227, x, y, 6, 6 + rand(12));
    box(4, x, y, 5, 4 + rand(6));
    box(6, x, y - 1, 5, 3);
  }
  for (let i = 0; i < 30; i++) pine(rand(59), 81, 15 + rand(45), 227, 232);
  for (let x = 108; x < 135; x += 6) pine(x, 48, 15 + rand(30), 227, 232);
  bands(98, 124, 102, 222, 113, 220);
  flecks([126, 125, 222], 110, 0, 100, 128, 28, 8);
  for (let x = 76; x < 100; x++) {
    const y = 49 - rand(2);
    box(pick([125, 126, 94]), x, y, 1, 52);
    box(58, x, y, 1, 2 + rand(8));
    box(126, x, 64 + rand(22), 1, rand(13));
    if (rand(3)) box(58, x, 54 + rand(26), 1, 3 + rand(14));
  }
  for (let i = 0; i < 18; i++) oval(pick([58, 126]), 73 + rand(32), 98, 4, 2 + rand(5));
  flecks([58], 35, 64, 94, 44, 11, 6);
  poly(227, 0, 77, 54, 77, 72, 92, 48, 102, 59, 114, 0, 128);
  poly(5, 0, 77, 57, 77, 69, 91, 37, 99, 53, 111, 0, 122);
  oval(6, 30, 86, 35, 7);
  box(11, 24, 69, 32, 14);
  box(61, 25, 69, 17, 14);
  poly(62, 23, 69, 33, 54, 44, 69);
  box(191, 46, 53, 4, 11);
  for (let i = 0; i < 4; i++) oval(58, 48 + i * 2, 50 - i * 4, i + 1, 1);
  poly(211, 32, 53, 51, 53, 62, 69, 43, 69);
  for (let i = 0; i < 5; i++) box(210, 34 + i * 2, 54 + i * 3, 18, 2);
  line(191, 20, 68, 32, 52, 3);
  line(191, 32, 52, 44, 68, 3);
  box(191, 44, 68, 18, 3);
  box(191, 30, 74, 6, 9);
  for (const [x, y] of [[32, 64], [26, 74], [38, 74], [48, 74]]) {
    box(191, x - 1, y - 1, 5, 6);
    box(122, x, y, 3, 4);
  }
  flecks([4, 6, 58, 122, 82], 80, 0, 84, 52, 22, 2);
  for (const x of [4, 15, 121, 112, 130]) pine(x, 119, rand(26) + 40, 223, 235);
  for (let x = 0; x < 128; x += 3) {
    const y = 131 - Math.abs(x - 70) * 0.3 - rand(5);
    oval(111, x, y + 8, 7, 8);
    line(5, x, y + 5, x - 2, y - 2);
    box(pick([122, 82, 58]), x - 3, y - 4, 3, 2);
  }
}

function moonrise(ctx) {
  const { rand, box, oval, bands, stars, poly, line, pine, flecks, reflection } = brushes(ctx);
  bands(0, 103, 13, 100, 25, 101, 34, 128, 46, 129, 58, 130, 67, 22);
  stars(51);
  line(21, 13, 23, 30, 11);
  box(58, 13, 22, 2, 2);
  oval(130, 75, 43, 30);
  oval(22, 75, 43, 26);
  oval(58, 75, 43, 23);
  for (const [x, y, r] of [[61, 43, 5], [62, 33, 2], [69, 38, 4], [85, 29, 3], [87, 47, 6], [80, 52, 4]]) oval(33, x, y, r);
  flecks([22, 21], 12, 31, 47, 66, 14, 23);
  poly(101, 0, 51, 26, 33, 52, 58, 59, 49, 74, 62, 95, 43, 122, 64, 128, 60, 128, 87, 0, 87);
  poly(21, 26, 33, 52, 58, 41, 52, 46, 62, 30, 45, 28, 54);
  poly(22, 68, 68, 95, 43, 86, 59, 88, 55, 85, 65, 81, 60);
  for (let x = 0; x < 128; x += 2) {
    const y = 81 - Math.abs(68 - x) * 0.4 - rand(5);
    box(103, x, y, 2, 32);
    pine(x, y + 2, rand(10) + 4, 103);
  }
  bands(81, 128, 89, 131, 98, 100, 112, 103);
  flecks([129, 21, 100], 112, 0, 81, 128, 44, 9);
  reflection([22, 58, 126], 75, 81, 14, 45);
  for (const [x, y, h] of [[3, 104, 76], [15, 103, 62], [22, 104, 43], [33, 100, 30], [124, 95, 62], [116, 95, 40], [106, 92, 24]]) {
    pine(x, y, h, 191);
  }
  poly(191, 0, 88, 50, 103, 34, 108, 61, 128, 0, 128);
  poly(191, 128, 86, 94, 96, 116, 101, 90, 128, 128, 128);
  for (const x of [3, 10, 119, 124]) pine(x, 129, 25 + rand(17), 118);
}

function skylands(ctx) {
  const { rand, pick, box, oval, line, bands, flecks, cloud, birds } = brushes(ctx);
  bands(0, 128, 14, 129, 33, 70, 63, 125, 82, 126);
  oval(10, 98, 24, 13);
  cloud(116, 33, 6, 58, 22);
  cloud(15, 38, 7, 58, 22);
  cloud(13, 85, 10, 58, 22);
  cloud(125, 65, 8, 58, 22);
  birds(103, 66, 14);
  const island = (x, y, r) => {
    for (let i = -r; i <= r; i += 3) {
      const t = r - Math.abs(i);
      const h = Math.round(r / 3 + t + rand(r / 3));
      box(pick(i < 0 ? [189, 190, 156] : [157, 36, 158]), x + i, y, 3, h);
      box(247, x + i, y, 3, 5 + rand(h / 2));
      box(4, x + i, y, 2, 3 + rand(7));
    }
    oval(6, x, y, r + 2, Math.ceil(r / 4));
    oval(78, x + 1, y - 2, r, Math.ceil(r / 5));
  };
  island(12, 55, 11);
  island(119, 49, 8);
  island(112, 89, 18);
  island(56, 64, 33);
  for (const x of [36, 37, 38, 40, 41, 43]) box(pick([58, 126, 125]), x, 63 + rand(3), 1, 54);
  for (const [x, y, r] of [[55, 60, 14], [9, 53, 5], [112, 86, 7]]) {
    box(187, x - 1, y - r * 2, r / 3, 2 * r);
    line(187, x - r, y - r * 2, x, y - r, 2);
    line(187, x + r, y - r * 2, x, y - r / 2, 2);
    for (const [i, c] of [235, 232, 233, 234].entries()) {
      for (let j = 0; j < 8; j++) oval(c, x - r + rand(r * 2), y - r * (1.3 + i / 3) - rand(r / 2), Math.ceil(r * 0.65), Math.ceil(r / 2));
    }
  }
  flecks([78, 6, 58, 122, 82], 36, 52, 58, 30, 7, 2);
  flecks([235, 233, 78], 24, 43, 30, 22, 10, 2);
  for (const x of [27, 46, 51, 74, 81]) {
    const h = rand(12) + 10;
    box(235, x, 67, 1, h);
    for (let i = 0; i < h; i += 4) box(232, x + rand(3) - 1, 67 + i, 2, 2);
  }
  for (let x = 0; x < 160; x += 43) cloud(x, 129 - rand(6), 13, 58, 22);
  bands(117, 58);
}

function mushrooms(ctx) {
  const { rand, pick, box, oval, bands, poly, spark, flecks } = brushes(ctx);
  bands(0, 191, 12, 95, 32, 220, 49, 221);
  for (const [base, c] of [[82, 220], [98, 223], [115, 191]]) {
    for (let i = 0; i < 6; i++) {
      const x = rand(134) - 6, w = 3 + rand(8);
      poly(c, x, 0, x + w, 0, x + w - 3, base - 22, x + 2 * w, base, x - w, base, x, base - 15);
      oval(c, x, 0, w * 3, 3 + rand(30));
    }
    bands(base, c);
  }
  flecks([122, 126, 234], 68, 0, 17, 128, 92);
  const cap = (x, y, r) => {
    const h = Math.floor(r * 0.75), s = Math.ceil(r / 3);
    oval(67, x, y + r, r, s);
    oval(82, x, y + r, r * 0.65, s / 2);
    oval(242, x, y + r / 2, s, r / 2);
    oval(10, x - 1, y + r / 2, Math.ceil(s / 2), r / 2);
    oval(215, x, y - 3, r, h);
    oval(213, x, y - 5, r - 1, h);
    oval(210, x, y - 6, r - 2, h);
    oval(82, x - 2, y - 8, r - 4, h - 2);
    box(215, x - r, y - 1, r * 2 + 1, 4);
    oval(242, x, y + 1, r - 1, Math.ceil(r / 5));
    oval(10, x, y, r - 3, Math.ceil(r / 7));
    for (const [dx, dy, size] of [[-0.65, -0.5, 0.14], [0.6, -0.4, 0.16], [0.37, -0.88, 0.11], [-0.19, -0.72, 0.22], [-0.11, -0.28, 0.07]]) {
      oval(58, x + dx * r, y + dy * h - 5, Math.ceil(r * size), Math.ceil(r * size * 0.8));
    }
  };
  cap(94, 62, 18);
  cap(47, 55, 33);
  cap(78, 92, 16);
  cap(105, 99, 10);
  for (let x = -4; x < 132; x += 4) {
    const y = 118 + rand(13) - Math.abs(x - 64) / 4;
    oval(pick([235, 232, 233]), x, y, 4, 7);
    oval(223, x, y + 6, 7, 9);
    box(223, x - 4, y + 6, 11, 35);
  }
  for (const [x, y] of [[12, 74], [26, 93], [44, 107], [91, 24], [119, 81], [72, 16]]) spark(x, y, 2, 122);
}

function dunes(ctx) {
  const { box, oval, bands, poly, birds, flecks, line } = brushes(ctx);
  bands(0, 67, 12, 214, 25, 81, 36, 82, 48, 62, 60, 242);
  oval(122, 79, 56, 32);
  oval(10, 79, 56, 26);
  flecks([62, 82], 12, 5, 40, 100, 19, 26);
  for (const [x, y, w] of [[2, 45, 28], [35, 57, 8], [91, 56, 10], [108, 38, 22]]) {
    poly(213, x - 16, 86, x, y + 15, x + 1, y, x + w, y, x + w + 2, y + 23, x + w + 17, 86);
    poly(210, x + w, y, x + w + 3, y + 26, x + w - 5, y + 12, x + w - 6, y + 21, x + w - 6, y);
    box(213, x + 2, y - 2, w / 3, 5);
  }
  birds(191, 43, 26);
  poly(153, 0, 69, 50, 77, 78, 70, 128, 74, 128, 128, 0, 128);
  poly(62, 0, 85, 72, 81, 112, 73, 128, 81, 128, 98, 0, 98);
  poly(214, 45, 105, 98, 84, 112, 73, 128, 80, 128, 110);
  poly(61, 0, 77, 22, 79, 59, 92, 81, 98, 0, 117);
  poly(212, 0, 77, 22, 79, 39, 93, 88, 98, 0, 120);
  poly(215, 0, 120, 47, 105, 105, 94, 128, 87, 128, 128, 0, 128);
  poly(191, 0, 101, 42, 105, 86, 122, 128, 117, 128, 128, 0, 128);
  for (const [x, y, s] of [[27, 105, 5], [109, 102, 3], [11, 96, 2]]) {
    for (const [dx, dy, h] of [[0, 10, 11], [-2, 7, 4], [2, 6, 4]]) {
      const a = x + s * dx, b = y - dy * s;
      box(191, a, b, s, h * s);
      oval(191, a + s / 2, b, Math.floor(s / 2));
      if (dx) line(191, a, b + (h - 1) * s, x, b + h * s, s);
    }
  }
  flecks([215, 191], 35, 2, 110, 125, 18, 4);
}

function aurora(ctx) {
  const { rand, box, poly, bands, stars, pine, flecks, oval } = brushes(ctx);
  bands(0, 191, 16, 103, 37, 100, 55, 131, 77, 70);
  for (let x = 0; x < 128; x++) {
    const y = Math.round(32 + 11 * Math.sin(x / 18) + 6 * Math.sin(x / 8));
    for (const [i, c] of [95, 220, 221, 232, 233, 234, 126].entries()) {
      const h = Math.round((7 - i) ** 1.65 + rand(7 - i));
      box(c, x, y - h, 1, h);
    }
    const b = Math.round(47 + 12 * Math.cos(x / 28));
    box(98, x, b - 9 - rand(5), 1, 10);
    box(66, x, b - 5 - rand(3), 1, 6);
    box(82, x, b - 1, 1, 2);
  }
  stars(64);
  oval(58, 84, 52, 8);
  oval(100, 87, 49, 7);
  for (const [x, y, r] of [[65, 64, 34], [27, 48, 49], [106, 57, 46]]) {
    poly(103, x - r, y + r, x, y, x + r, y + r);
    poly(68, x - r, y + r, x, y, x - 4, y + 14, x - 2, y + 12, x - 8, y + 32, x, y + 27, x + 4, y + r);
    poly(58, x - 17, y + 17, x, y, x + 14, y + 14, x + 5, y + 10, x, y + 7, x - 4, y + 15, x - 5, y + 11);
  }
  for (let x = 0; x < 128; x += 2) pine(x, 97, 6 + rand(17), 191);
  bands(94, 22, 99, 69, 110, 68);
  flecks([126, 22], 74, 0, 95, 118, 33, 6);
  poly(58, 0, 86, 73, 103, 43, 108, 0, 121);
  poly(21, 128, 92, 69, 110, 90, 110, 22, 128, 128, 128);
  for (const [x, y, h] of [[1, 109, 69], [18, 112, 53], [30, 104, 32], [107, 118, 42], [126, 117, 65]]) pine(x, y, h, 191, 68);
  for (const [x, y, w] of [[18, 112, 7], [30, 105, 5], [107, 119, 9], [125, 116, 11]]) {
    oval(68, x, y, w, 2);
    oval(58, x - 2, y - 1, w - 2, 1);
  }
}

function lanterns(ctx) {
  const { rand, box, bands, poly, stars, reflection, flecks, line } = brushes(ctx);
  bands(0, 191, 18, 99, 32, 96, 50, 98, 60, 65, 70, 81, 77, 82);
  stars(49);
  poly(67, 0, 58, 28, 73, 64, 82, 80, 73, 89, 74, 128, 53, 128, 87, 0, 87);
  bands(81, 191);
  for (let x = 0; x < 128; x += 4) box(191, x, 77 + rand(8), 5, 16);
  for (const [x, y, floors] of [[111, 77, 1], [91, 81, 2], [40, 79, 1], [20, 84, 4]]) {
    for (let i = 0; i < floors; i++) {
      const b = y - i * 10, w = 13 - i * 2;
      box(191, x - w + 3, b - 8, w * 2 - 6, 12);
      for (let j = 5 - w; j < w - 4; j += 3) box(62, x + j, b - 5, 1, 4);
      poly(191, x - w - 3, b - 11, x - w + 2, b - 10, x, b - 16, x + w - 2, b - 10, x + w + 3, b - 11, x + w, b - 6, x - w, b - 6);
    }
    box(191, x, y - floors * 10 - 13, 1, 10);
  }
  flecks([62, 122], 45, 0, 84, 128, 3, 2);
  bands(88, 96, 93, 99, 104, 191);
  flecks([67, 96, 213], 90, 0, 89, 128, 39, 8);
  for (const x of [10, 32, 55, 66, 87, 112]) reflection([62, 210, 82, 122], x, 88, 4, rand(23) + 14);
  const lantern = (x, y, r) => {
    for (const [i, c] of [211, 210, 62, 122].entries()) {
      const w = r - Math.floor(i * r / 4);
      box(c, x - w, y - w, w * 2 + 1, w + r);
    }
    box(10, x - 1, y + r - 3, 3, 3);
    box(215, x - r + 1, y + r, r * 2 - 1, 2);
  };
  for (let i = 0; i < 29; i++) box(122, rand(117), rand(70), 2, 3);
  for (const p of [[13, 16, 6], [36, 38, 4], [65, 13, 3], [81, 31, 10], [97, 9, 4], [116, 44, 5], [57, 55, 5], [68, 73, 3]]) lantern(...p);
  poly(118, 32, 102, 45, 104, 74, 104, 86, 101, 77, 109, 43, 109);
  line(118, 48, 105, 48, 88);
  line(118, 74, 105, 74, 88);
  line(118, 45, 88, 77, 88, 2);
  lantern(60, 96, 4);
}

function orbit(ctx) {
  const { rand, box, bands, stars, oval, spark, line } = brushes(ctx);
  bands(0, 191);
  for (const [i, c] of [103, 100, 96, 98, 65].entries()) {
    for (let x = 0; x <= 128; x += 2) {
      const r = 28 - 5 * i;
      oval(c, x, 96 - 0.6 * x + rand(12), rand(r) + 3);
    }
  }
  stars(128);
  const ring = half => {
    for (let t = 0; t < 180; t++) {
      const a = (t + half) * Math.PI / 180;
      for (const [r, c, size] of [[62, 82, 1], [57, 242, 3], [55, 10, 3], [51, 58, 2], [48, 82, 1]]) {
        const x = r * Math.cos(a), y = r * Math.sin(a) / 4;
        box(c, 64 + x + y / 2, 63 + y - x / 2, size, size);
      }
    }
  };
  ring(180);
  oval(82, 63, 63, 38);
  oval(213, 63, 63, 37);
  // Pásy oblačnosti se stáčejí podle zakřivení planety.
  for (let x = -37; x <= 37; x++) {
    const h = Math.sqrt(37 * 37 - x * x);
    for (let y = -Math.floor(h); y <= h; y++) {
      const v = Math.round(y + 0.35 * x - h / 5 + Math.sin(x / 4));
      const c = v < -24 ? 10 : v < -18 ? 242 : v < -16 ? 10 : v < -11 ? 62 : v < -6 ? 82 : v < -1 ? 242 : v < 5 ? 82 : v < 12 ? 81 : v < 15 ? 66 : 65;
      if ((x + 12) ** 2 + (y + 13) ** 2 < 43 ** 2) box(c, 63 + x, 63 + y);
    }
  }
  ring(0);
  oval(126, 19, 28, 10);
  oval(128, 22, 30, 8);
  oval(100, 23, 31, 7);
  oval(22, 105, 98, 14);
  oval(98, 108, 100, 12);
  oval(96, 110, 102, 9);
  line(126, 44, 13, 61, 3);
  spark(44, 13, 2);
  spark(82, 107, 3);
}

function lagoon(ctx) {
  const { rand, pick, box, bands, oval, poly, cloud, birds, flecks, line } = brushes(ctx);
  bands(0, 129, 18, 70, 39, 126);
  oval(10, 94, 31, 13);
  cloud(51, 49, 8, 58, 38);
  cloud(119, 41, 5, 58, 38);
  birds(95, 69, 26);
  poly(222, 29, 68, 51, 56, 68, 61, 86, 56, 107, 62, 128, 39, 128, 74);
  poly(235, 0, 37, 18, 54, 29, 54, 47, 68, 128, 68, 128, 53, 98, 69, 0, 74);
  bands(68, 69, 72, 94, 78, 124, 85, 125, 94, 126);
  flecks([126, 222, 58, 125], 118, 0, 70, 128, 31, 8);
  poly(191, 81, 76, 100, 76, 97, 79, 84, 79);
  box(191, 91, 56, 1, 21);
  poly(58, 90, 56, 90, 75, 79, 75);
  poly(210, 93, 60, 101, 75, 93, 75);
  for (let x = 0; x < 128; x++) {
    const y = Math.round(86 + x / 5 + 2 * Math.sin(x / 5) + rand(2));
    box(58, x, y, 1, 42);
    box(242, x, y + rand(3) + 2, 1, 42);
    box(10, x, y + rand(3) + 5, 1, 42);
  }
  flecks([9, 242, 58], 50, 0, 112, 121, 16, 5);
  const x = 31, y = 29, r = 42;
  poly(187, x - 34, 128, x - 11, y + 23, x, y, x + 5, y, x - 5, y + 26, x - 18, 128);
  line(60, x + 4, y, x - 6, y + 26, 2);
  line(60, x - 6, y + 26, x - 20, 118, 2);
  for (const [dx, dy] of [[-1, -0.5], [-1, 0.3], [0.2, -0.7], [1, -0.12], [0.8, 0.55], [0.13, 0.85]]) {
    for (let i = 0; i < r; i++) {
      const a = x + dx * i, b = y + dy * i - Math.sin(Math.PI * i / r) * 9;
      const h = Math.sin(i / r * Math.PI) * 8 + rand(4);
      line(pick([227, 235, 232]), a, b, a - 3, b + h, 2);
      box(233, a, b - 1, 2, 2);
    }
  }
  oval(187, x, y + 3, 4);
  oval(63, x + 6, y + 5, 3);
  for (let x = 0; x < 128; x += 2) {
    if (x > 44 && x < 98) continue;
    const y = 115 + Math.min(x, 128 - x) / 3 - rand(5);
    line(pick([227, 232, 235]), x, 128, x - 5, y, 4);
    if (!rand(3)) oval(pick([82, 210, 62]), x, y, 2);
  }
}

export const landscapes = [
  { id: 'sakura', name: 'Sakury pod Fudži', tags: 'japonsko třešně růžová jaro brána torii hora fuji', draw: sakura },
  { id: 'waterfall', name: 'Chata u vodopádu', tags: 'chalupa dům srub hory les řeka voda louka', draw: waterfall },
  { id: 'moonrise', name: 'Měsíční údolí', tags: 'úplněk měsíc noc hory hvězdy jezero les modrá', draw: moonrise },
  { id: 'skylands', name: 'Ostrovy v oblacích', tags: 'létající vzdušné ostrovy nebe mraky skyblock strom fantasy', draw: skylands },
  { id: 'mushrooms', name: 'Les světlušek', tags: 'kouzelný les houby muchomůrky světla fantasy', draw: mushrooms },
  { id: 'dunes', name: 'Rudý kaňon', tags: 'poušť písek západ slunce mesa kaktus skály', draw: dunes },
  { id: 'aurora', name: 'Polární záře', tags: 'aurora sníh sever zima led hory obloha noc', draw: aurora },
  { id: 'lanterns', name: 'Slavnost lampionů', tags: 'lampiony světla večer pagoda asie město jezero loď', draw: lanterns },
  { id: 'orbit', name: 'Za prstenci Saturnu', tags: 'vesmír planeta galaxie hvězdy obloha saturn kosmos', draw: orbit },
  { id: 'lagoon', name: 'Tyrkysová laguna', tags: 'pláž palmy loď moře oceán tropy léto ostrov', draw: lagoon },
];
