import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_COLORS, COLORS, PALETTE_MODES, RGBA32, colorOfByte, isValidByte, shadeRgb, colorsForMode } from '../js/palette.js';
import { quantize, nearestByte, gradientStops, oklab, adjust, applyTextMask, splitTiles, bytesToRgba, colorCounts, topColorShare, MAP, DITHERS, KERNELS, ORDERED } from '../js/convert.js';
import { crc32, toBase64, fromBase64, buildFile, parseFile, joinTiles } from '../js/format.js';
import { STICKERS, STICKER_DEFS, STICKER_SIZE } from '../js/stickers.js';
import { gunzipSync } from 'node:zlib';
import { mapNbt, mapDat, gzipStored, zipStored, giveCommand, snbtString, CHAT_LIMIT, DATA_VERSION, CENTER } from '../js/mapdat.js';

test('paleta má 61 barev × 4 odstíny a odpovídá hře', () => {
  assert.equal(BASE_COLORS.length, 61);
  assert.deepEqual(BASE_COLORS.map((c) => c[0]), Array.from({ length: 61 }, (_, i) => i + 1));
  assert.equal(COLORS.length, 244);
  // GRASS 0x7FB238: odstín 0 = ×180/255 celočíselně, jako MapColor.calculateRGBColor
  assert.deepEqual(shadeRgb(127, 178, 56, 0), [89, 125, 39]);
  assert.deepEqual(colorOfByte(1 * 4 + 2).rgb, [127, 178, 56]);
  assert.deepEqual(colorOfByte(61 * 4 + 3).rgb, [67, 88, 79]);
  assert.equal(colorsForMode('all').length, 244);
  assert.equal(colorsForMode('staircase').length, 183);
  assert.equal(colorsForMode('flat').length, 61);
});

test('platné bajty: 0–3 průhledné, 4–247 barvy, víc ne', () => {
  for (const b of [0, 1, 2, 3, 4, 247]) assert.ok(isValidByte(b), String(b));
  for (const b of [248, 255, -1, 1.5, 256]) assert.ok(!isValidByte(b), String(b));
});

test('barva z palety se převede sama na sebe (ve všech režimech, kde je povolená)', () => {
  for (const [mode, { shades }] of Object.entries(PALETTE_MODES)) {
    for (const c of COLORS) {
      if (!shades.includes(c.shade)) continue;
      const got = nearestByte(mode, ...c.rgb);
      // dvě barvy palety se můžou trefit do stejného RGB, pak stačí stejná barva
      assert.deepEqual(colorOfByte(got).rgb, c.rgb, `${mode} ${c.key} ${c.shade}`);
    }
  }
});

test('převod vrací jen povolené odstíny a průhlednost', () => {
  const w = 64, h = 32;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = (i * 37) & 255; rgba[i * 4 + 1] = (i * 91) & 255; rgba[i * 4 + 2] = (i * 13) & 255;
    rgba[i * 4 + 3] = i % 17 === 0 ? 0 : 255;
  }
  for (const mode of Object.keys(PALETTE_MODES)) {
    for (const dither of DITHERS) {
      const out = quantize(rgba, w, h, { mode, dither, strength: 0.8 });
      for (let i = 0; i < out.length; i++) {
        if (i % 17 === 0) { assert.equal(out[i], 0); continue; }
        const c = colorOfByte(out[i]);
        assert.ok(c, `${mode}/${dither}: bajt ${out[i]}`);
        assert.ok(PALETTE_MODES[mode].shades.includes(c.shade), `${mode}/${dither}: odstín ${c.shade}`);
      }
      // stejný vstup = stejný výsledek
      assert.deepEqual(quantize(rgba, w, h, { mode, dither, strength: 0.8 }), out);
    }
  }
});

test('úpravy s nulami obrázek nemění', () => {
  const a = Uint8ClampedArray.from([10, 200, 30, 255, 0, 0, 0, 255]);
  assert.deepEqual(adjust(Uint8ClampedArray.from(a), {}), a);
  const b = adjust(Uint8ClampedArray.from(a), { saturation: -100 });
  assert.equal(b[0], b[1]);
  assert.equal(b[1], b[2]);
});

test('nápis: písmena v barvě textu, kolem nich obrys', () => {
  const w = 5, h = 5;
  const bytes = new Uint8Array(w * h).fill(8);
  const mask = new Uint8Array(w * h);
  mask[12] = 1; // střed
  applyTextMask(bytes, w, h, mask, 116, 32, 1);
  assert.equal(bytes[12], 116);
  for (const i of [6, 7, 8, 11, 13, 16, 17, 18]) assert.equal(bytes[i], 32);
  for (const i of [0, 4, 20, 24, 2, 10]) assert.equal(bytes[i], 8);
});

test('rozdělení na mapy jde po řádcích a sedí body', () => {
  const columns = 2, rows = 2, width = columns * MAP;
  const bytes = new Uint8Array(width * rows * MAP);
  for (let y = 0; y < rows * MAP; y++) for (let x = 0; x < width; x++) bytes[y * width + x] = 4 + ((x >= MAP) + 2 * (y >= MAP)) * 4;
  const tiles = splitTiles(bytes, columns, rows);
  assert.deepEqual(tiles.map((t) => [t.col, t.row, t.colors[0]]), [[0, 0, 4], [1, 0, 8], [0, 1, 12], [1, 1, 16]]);
  assert.deepEqual(joinTiles(tiles, columns, rows), bytes);
});

test('crc32 a base64', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 'cbf43926');
  const b = Uint8Array.from({ length: 300 }, (_, i) => i & 255);
  assert.deepEqual(fromBase64(toBase64(b)), b);
});

test('soubor jde uložit, přečíst a odhalí poškození', () => {
  const columns = 2, rows = 1;
  const bytes = new Uint8Array(columns * rows * MAP * MAP).map((_, i) => 4 + (i % 240));
  const file = buildFile({
    title: 'Test', item: { name: 'Vánoce 2026', nameColor: 'gold', lore: ['Pro: Někdo', ''] },
    player: ' Hrac_1 ', columns, rows, bytes, project: { settings: { a: 1 } }, createdAt: '2026-12-09T00:00:00Z',
  });
  assert.equal(file.maps.length, 2);
  assert.deepEqual(file.item.lore, ['Pro: Někdo']);
  assert.equal(file.player, 'Hrac_1');
  const back = parseFile(JSON.parse(JSON.stringify(file)));
  assert.deepEqual(joinTiles(back.maps, columns, rows), bytes);
  assert.deepEqual(back.project, { settings: { a: 1 } });

  const broken = JSON.parse(JSON.stringify(file));
  const raw = fromBase64(broken.maps[1].colors); raw[5] ^= 4; broken.maps[1].colors = toBase64(raw);
  assert.throws(() => parseFile(broken), /kontrolní součet/);
  const short = JSON.parse(JSON.stringify(file)); short.maps.pop();
  assert.throws(() => parseFile(short), /Počet map/);
  const bad = JSON.parse(JSON.stringify(file));
  const r2 = fromBase64(bad.maps[0].colors); r2[0] = 255; bad.maps[0].colors = toBase64(r2); bad.maps[0].crc32 = crc32(r2);
  assert.throws(() => parseFile(bad), /barvu, kterou mapa nemá/);
  assert.throws(() => parseFile({ format: 'jiny' }), /není MapArt/);
  assert.throws(() => parseFile({ format: 'mapart' }), /poškozený nebo z jiné verze/);
  assert.throws(() => parseFile({ ...file, version: 99 }), /novější verze/);
  assert.throws(() => parseFile({ ...file, maps: [null, file.maps[1]] }), /Mapa 1: v souboru chybí/);
  const bad64 = JSON.parse(JSON.stringify(file)); bad64.maps[0].colors = '!!!***';
  assert.throws(() => parseFile(bad64), /Mapa 1: (barvy jsou poškozené|má \d+ bodů)/); // Node base64 nevyhazuje, prohlížeč ano
});

test('náhled: bajt -> RGBA, průhledné body bez alfy', () => {
  const rgba = bytesToRgba(Uint8Array.from([0, 6]));
  assert.deepEqual([...rgba.slice(0, 4)], [0, 0, 0, 0]);
  assert.deepEqual([...rgba.slice(4, 8)], [127, 178, 56, 255]);
  assert.equal(RGBA32[6] >>> 24, 255);
  assert.deepEqual([...colorCounts(Uint8Array.from([0, 6, 6, 9]))], [[6, 2], [9, 1]]);
});

test('pixelové písmo: česká písmena mají vlastní tvar a text sedí do masky', async () => {
  const { glyph, pixelTextMask } = await import('../js/pixelfont.js');
  for (const ch of 'áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ') {
    const g = glyph(ch);
    const base = glyph(ch.normalize('NFD')[0]);
    assert.ok(g.px.length > base.px.length, `${ch} má mít značku navíc`);
    assert.ok(g.px.every(([x]) => x >= 0 && x < g.w), `${ch} nesmí přečnívat`);
  }
  // neznámý znak se ukáže jako otazník, znak s jinou diakritikou jako písmeno bez ní
  assert.deepEqual(glyph('€'), glyph('?'));
  assert.deepEqual(glyph('ä'), glyph('a'));
  for (const text of ['Ahoj!', 'Šťastné\nVánoce', 'jj ♥ 2026', 'Ůj']) {
    for (const scale of [1, 3]) {
      const m = pixelTextMask(text, scale);
      assert.equal(m.mask.length, m.w * m.h);
      assert.ok(m.mask.some(Boolean));
      // nic se neořízlo: počet bodů = součet bodů glyfů × scale²
      const glyphs = [...text.replace(/\n/g, '')].reduce((n, ch) => n + glyph(ch).px.length, 0);
      assert.equal(m.mask.reduce((a, b) => a + b, 0), glyphs * scale * scale, `${text} ×${scale}`);
    }
  }
});

test('pixelové písmo: emoji z mobilu, uvozovky z telefonu a symboly', async () => {
  const { glyph, missingChars, cleanText, pixelTextMask } = await import('../js/pixelfont.js');
  assert.deepEqual(glyph('❤'), glyph('♥'));
  assert.deepEqual(glyph('⭐'), glyph('★'));
  assert.deepEqual(glyph('🙂'), glyph('☺'));
  assert.deepEqual(glyph('’'), glyph("'"));
  assert.deepEqual(glyph('ł'), glyph('l'));
  // barevná varianta a barva kůže se zahodí, vlajka se rozepíše na písmena
  assert.equal(cleanText('❤️👍🏻🇨🇿…'), '❤👍CZ...');
  assert.equal(pixelTextMask('❤️', 1).w, pixelTextMask('♥', 1).w);
  assert.deepEqual(missingChars('Pro mámu ❤️ ⭐ 👍🏻\n😎 👍'), ['👍']);
  assert.deepEqual(missingChars('[VIP] $5 \\ | ^ {x} ♫ ✓ → ← ↑ ↓ · „Ahoj“'), []);
  for (const ch of '[]{}\\|^$☺♫✓→←↑↓') assert.notDeepEqual(glyph(ch), glyph('?'), ch);
});

test('pixelové písmo: všechny znaky z nabídky a jejich emoji', async () => {
  const { glyph, missingChars, SYMBOL_GROUPS } = await import('../js/pixelfont.js');
  const all = SYMBOL_GROUPS.flatMap(([, list]) => list.map(([ch]) => ch));
  assert.equal(new Set(all).size, all.length, 'znak dvakrát');
  assert.deepEqual(missingChars(all.join('')), []);
  for (const ch of all) {
    const g = glyph(ch);
    assert.ok(g.w <= 7 && g.px.every(([, y]) => y >= 0 && y < 7), ch); // vejde se do výšky verzálek
  }
  assert.deepEqual(glyph('💎'), glyph('♦'));
  assert.deepEqual(glyph('🍰'), glyph('🎂'));
  assert.deepEqual(glyph('🏠'), glyph('⌂'));
  assert.deepEqual(glyph('❌'), glyph('✖'));
  assert.deepEqual(missingChars('☀️ ⚠️ ✉️ 🗡 🌸 🎁 ❄️ 🎄'), []);
  assert.deepEqual(glyph('❆'), glyph('❄'));
  assert.deepEqual(glyph('🌲'), glyph('🎄'));
});

test('obrys a stín kolem písmen', async () => {
  const { paintText, dilate, shiftMask } = await import('../js/convert.js');
  const w = 6, h = 6;
  const mask = new Uint8Array(w * h);
  mask[2 * w + 2] = 1;
  assert.equal(dilate(mask, w, h, 2).reduce((a, b) => a + b, 0), 25);
  assert.equal(shiftMask(mask, w, h, 1, 1)[3 * w + 3], 1);
  const bytes = new Uint8Array(w * h).fill(8);
  paintText(bytes, w, h, mask, 34, 'shadow', 118, 1);
  assert.equal(bytes[2 * w + 2], 34);
  assert.equal(bytes[3 * w + 3], 118);
  assert.equal(bytes[1 * w + 1], 8);
});

test('rozptyl: váhy sedí a mřížky jsou permutace prahů', () => {
  for (const [name, k] of Object.entries(KERNELS)) {
    const sum = k.taps.reduce((a, t) => a + t[2], 0);
    assert.equal(sum, name === 'atkinson' ? 6 : k.div, name);
    for (const [dx, dy] of k.taps) assert.ok(dy > 0 || (dy === 0 && dx > 0), `${name}: chyba jen dopředu`);
  }
  for (const [name, o] of Object.entries(ORDERED)) {
    const ranks = o.t.map((v) => Math.round((v + 0.5) * o.n * o.n - 0.5)).sort((a, b) => a - b);
    assert.deepEqual(ranks, Array.from({ length: o.n * o.n }, (_, i) => i), name);
  }
  // 4×4 je klasická Bayerova matice, kterou znají starší projekty
  assert.deepEqual(ORDERED.bayer.t.map((v) => Math.round((v + 0.5) * 16 - 0.5)), [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);
});

test('vyřazené barvy obrázek nepoužije, a když by nezbyla žádná, vyřazení se nepoužije', () => {
  const w = 48, h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = (i * 53) & 255; rgba[i * 4 + 1] = (i * 29) & 255; rgba[i * 4 + 2] = (i * 7) & 255; rgba[i * 4 + 3] = 255;
  }
  const plain = quantize(rgba, w, h, { mode: 'all', dither: 'none' });
  const used = [...new Set(plain)].slice(0, 5);
  for (const dither of ['none', 'floyd', 'bayer8']) {
    const out = quantize(rgba, w, h, { mode: 'all', dither, exclude: used });
    for (const b of out) assert.ok(!used.includes(b), `${dither}: ${b}`);
  }
  const everything = COLORS.map((c) => c.byte);
  assert.deepEqual(quantize(rgba, w, h, { mode: 'all', dither: 'none', exclude: everything }), plain);
  // barva palety se převede sama na sebe, jen když není vyřazená
  const grass = 1 * 4 + 2;
  assert.equal(nearestByte('all', ...colorOfByte(grass).rgb), grass);
  assert.notEqual(nearestByte('all', ...colorOfByte(grass).rgb, [grass]), grass);
});

test('kreslení: vrstva jde uložit do běhů a zpět beze ztráty', async () => {
  const { LAYER, encodeLayer, decodeLayer } = await import('../js/paint.js');
  const layer = new Uint8Array(LAYER * LAYER);
  layer.fill(118, 5 * LAYER + 10, 5 * LAYER + 20);   // černý běh
  layer[5 * LAYER + 20] = 1;                          // průhledný bod hned za ním
  layer[1023 * LAYER + 1023] = 34;                    // poslední bod vrstvy
  const { runs, count } = encodeLayer(layer);
  assert.deepEqual(runs, [5, 10, 10, 118, 5, 20, 1, 1, 1023, 1023, 1, 34]);
  assert.equal(count, 12);
  const back = new Uint8Array(LAYER * LAYER).fill(7);
  assert.equal(decodeLayer(back, runs), 12);
  assert.deepEqual(back, layer);
});

test('tvary: elipsa je souměrná, souvislá a dotkne se stran, obdélník má obvod bez zdvojení', async () => {
  const { ellipse, rectOutline, constrain } = await import('../js/paint.js');
  for (let w = 1; w <= 20; w++) {
    for (let h = 1; h <= 20; h++) {
      const S = new Set();
      // rohy v obráceném pořadí: tažení zprava doleva nahoru musí dát stejný tvar
      ellipse({ x: w + 2, y: h + 2 }, { x: 3, y: 3 }, (x, y) => S.add(`${x - 3},${y - 3}`));
      const pts = [...S].map((k) => k.split(',').map(Number));
      const has = (x, y) => S.has(`${x},${y}`);
      assert.ok(pts.every(([x, y]) => x >= 0 && y >= 0 && x < w && y < h), `${w}×${h} uvnitř obdélníku`);
      assert.ok(pts.every(([x, y]) => has(w - 1 - x, y) && has(x, h - 1 - y)), `${w}×${h} souměrná`);
      assert.ok(has(0, Math.floor((h - 1) / 2)) && has(w - 1, Math.floor((h - 1) / 2)) && has(Math.floor((w - 1) / 2), 0) && has(Math.floor((w - 1) / 2), h - 1), `${w}×${h} dotkne se stran`);
      const seen = new Set([pts[0].join(',')]), stack = [pts[0]];
      while (stack.length) {
        const [x, y] = stack.pop();
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          const k = `${x + i},${y + j}`;
          if (S.has(k) && !seen.has(k)) { seen.add(k); stack.push([x + i, y + j]); }
        }
      }
      assert.equal(seen.size, S.size, `${w}×${h} souvislá`);
    }
  }
  const pts = [];
  rectOutline({ x: 5, y: 1 }, { x: 1, y: 4 }, (x, y) => pts.push(`${x},${y}`));
  assert.equal(pts.length, 2 * 5 + 2 * 4 - 4);
  assert.equal(new Set(pts).size, pts.length);
  const one = [];
  rectOutline({ x: 2, y: 2 }, { x: 2, y: 2 }, (x, y) => one.push(`${x},${y}`));
  assert.deepEqual(one, ['2,2']);
  assert.deepEqual(constrain('line', { x: 0, y: 0 }, { x: 9, y: 2 }), { x: 9, y: 0 });
  assert.deepEqual(constrain('line', { x: 0, y: 0 }, { x: -1, y: 7 }), { x: 0, y: 7 });
  assert.deepEqual(constrain('line', { x: 0, y: 0 }, { x: 5, y: -4 }), { x: 5, y: -5 });
  assert.deepEqual(constrain('ellipse', { x: 4, y: 4 }, { x: 1, y: 10 }), { x: -2, y: 10 });
});

test('kreslení: čára nemá mezery a výplň zůstane uvnitř své barvy', async () => {
  const { line, region } = await import('../js/paint.js');
  const pts = [];
  line({ x: 0, y: 0 }, { x: 7, y: 3 }, (x, y) => pts.push([x, y]));
  assert.deepEqual(pts[0], [0, 0]);
  assert.deepEqual(pts.at(-1), [7, 3]);
  for (let i = 1; i < pts.length; i++) {
    assert.ok(Math.abs(pts[i][0] - pts[i - 1][0]) <= 1 && Math.abs(pts[i][1] - pts[i - 1][1]) <= 1, 'sousední body');
  }
  // 5 × 4: levá horní plocha barvy 8 je oddělená devítkami, úhlopříčně se nepřelévá
  const W = 5, H = 4;
  const bytes = Uint8Array.from([
    8, 8, 9, 8, 8,
    8, 8, 9, 8, 8,
    8, 9, 8, 9, 9,
    9, 8, 8, 8, 8,
  ]);
  const got = [...region(bytes, W, H, 0, 0)].sort((a, b) => a - b);
  assert.deepEqual(got, [0, 1, 5, 6, 10]);
  assert.equal(region(bytes, W, H, 4, 3).length, 5);   // spodní plocha: 16, 17, 18, 19 a 12
});

test('skin: hlava i postava se skládají jako ve hře', async () => {
  const { frontView, looksSlim } = await import('../js/skin.js');
  // skin, kde každý bod nese svou polohu: R = x, G = y, B = 1 (spodní vrstva), A podle masky
  const make = (h, alpha = () => 255) => {
    const data = new Uint8ClampedArray(64 * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 4;
      data.set([x, y, 1, alpha(x, y)], i);
    }
    return { width: 64, height: h, data };
  };
  const at = (v, x, y) => [...v.data.slice((y * v.width + x) * 4, (y * v.width + x) * 4 + 4)];

  // nový skin bez průhlednosti: klobouk (40, 8) překryje obličej (8, 8)
  const full = make(64);
  const head = frontView(full, { part: 'head' });
  assert.deepEqual([head.width, head.height], [8, 8]);
  assert.deepEqual(at(head, 0, 0), [40, 8, 1, 255]);
  assert.equal(looksSlim(full), false);

  // průhledná vrchní vrstva: zůstane spodní, a spodní je vždy neprůhledná
  const clear = make(64, (x, y) => (x >= 32 && y < 16) || y >= 32 && !(y >= 48 && x >= 16 && x < 48) ? 0 : 255);
  const face = frontView(clear, { part: 'head' });
  assert.deepEqual(at(face, 3, 5), [11, 13, 1, 255]);
  const body = frontView(clear, { part: 'body' });
  assert.deepEqual([body.width, body.height], [16, 32]);
  assert.deepEqual(at(body, 4, 0), [8, 8, 1, 255]);      // hlava
  assert.deepEqual(at(body, 4, 8), [20, 20, 1, 255]);    // tělo
  assert.deepEqual(at(body, 0, 8), [44, 20, 1, 255]);    // pravá ruka
  assert.deepEqual(at(body, 12, 8), [36, 52, 1, 255]);   // levá ruka z nové části skinu
  assert.deepEqual(at(body, 8, 20), [20, 52, 1, 255]);   // levá noha

  // tenké ruce: 3 body, krajní sloupce zůstanou průhledné
  const slim = make(64, (x, y) => (x === 54 && y === 20) || (x >= 32 && y < 16) || (y >= 32 && !(y >= 48 && x >= 16 && x < 48)) ? 0 : 255);
  assert.equal(looksSlim(slim), true);
  const thin = frontView(slim, { part: 'body', slim: true });
  assert.equal(at(thin, 0, 8)[3], 0);
  assert.deepEqual(at(thin, 1, 8), [44, 20, 1, 255]);
  assert.deepEqual(at(thin, 14, 8), [38, 52, 1, 255]);
  assert.equal(at(thin, 15, 8)[3], 0);

  // starý skin 64 × 32: levá ruka a noha jsou zrcadlově z pravých, plný klobouk hra ignoruje
  const old = frontView(make(32), { part: 'body' });
  assert.deepEqual(at(old, 4, 0), [8, 8, 1, 255]);
  assert.deepEqual(at(old, 12, 8), [47, 20, 1, 255]);
  assert.deepEqual(at(old, 8, 20), [7, 20, 1, 255]);
});

test('podklad pod nápisem: obdélník s okrajem a seříznutými rohy, písmena navrch', async () => {
  const { paintText } = await import('../js/convert.js');
  const W = 12, H = 9;
  const mask = new Uint8Array(W * H);
  mask[4 * W + 5] = mask[4 * W + 6] = 1;               // dvě písmena na řádku 4
  const bytes = new Uint8Array(W * H);
  paintText(bytes, W, H, mask, 118, 'box', 34, 1);      // okraj 1 + 1 = 2 body
  const at = (x, y) => bytes[y * W + x];
  assert.equal(at(5, 4), 118);
  assert.equal(at(6, 4), 118);
  assert.equal(at(3, 2), 0);                            // roh je seříznutý
  assert.equal(at(4, 2), 34);
  assert.equal(at(8, 6), 0);
  assert.equal(at(8, 5), 34);
  assert.equal(at(2, 4), 0);                            // mimo podklad
  assert.equal(at(9, 4), 0);
  let plate = 0;
  for (const b of bytes) if (b === 34) plate++;
  assert.equal(plate, 6 * 5 - 4 - 2);                   // 6 × 5 bodů bez rohů a bez písmen
});

test('odstranění pozadí: bílé pozadí pryč i se šumem, uzavřené bílé místo uvnitř zůstane', async () => {
  const { cutBackground } = await import('../js/convert.js');
  const W = 20, H = 20;
  const make = (fill) => {
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const [r, g, b, a] = fill(x, y);
      rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = a;
    }
    return rgba;
  };
  // červený čtverec 10 × 10 s bílým okénkem 4 × 4 uprostřed, okolo bílá se šumem jako z JPEG
  const ring = (x, y) => x >= 5 && x <= 14 && y >= 5 && y <= 14 && !(x >= 8 && x <= 11 && y >= 8 && y <= 11);
  const rgba = make((x, y) => {
    const n = (x * 7 + y * 13) % 6;
    return ring(x, y) ? [200, 20, 20, 255] : [255 - n, 255 - n, 255 - n, 255];
  });
  const info = cutBackground(rgba, W, H, 30);
  assert.ok(info.rgb.every((v) => v >= 249));             // poznal bílou
  const alpha = (x, y) => rgba[(y * W + x) * 4 + 3];
  assert.equal(alpha(0, 0), 0);
  assert.equal(alpha(2, 10), 0);
  assert.equal(alpha(10, 10), 255);                        // okénko uvnitř zůstalo
  assert.equal(alpha(5, 5), 255);                          // červená zůstala
  assert.equal(info.removed, W * H - 100);

  // pestrý okraj: pozadí nejde poznat a obrázek zůstane, jak byl
  const busy = make((x, y) => [(x * 53 + y * 101) % 256, (x * 197 + y * 29) % 256, (x * 11 + y * 223) % 256, 255]);
  const copy = busy.slice();
  assert.equal(cutBackground(busy, W, H, 30).skip, 'busy');
  assert.deepEqual(busy, copy);
  // už průhledné pozadí
  const clear = make((x, y) => (ring(x, y) ? [200, 20, 20, 255] : [0, 0, 0, 0]));
  assert.equal(cutBackground(clear, W, H, 30).skip, 'transparent');
});

test('duhový nápis: maska nese čísla písmen bez mezer a barvy se po písmenech střídají', async () => {
  const { pixelTextMask } = await import('../js/pixelfont.js');
  const { paintText } = await import('../js/convert.js');
  const ids = pixelTextMask('AB C\nD', 2, 'center', true);
  assert.deepEqual([...new Set(ids.mask)].sort(), [0, 1, 2, 3, 4]);        // mezera se nepočítá, řádek pokračuje
  assert.deepEqual([...new Set(pixelTextMask('AB C', 2).mask)].sort(), [0, 1]); // bez duhy jedničky jako dřív
  const bytes = new Uint8Array(5);
  paintText(bytes, 5, 1, Uint8Array.from([1, 2, 3, 0, 4]), [10, 20, 30]);
  assert.deepEqual([...bytes], [10, 20, 30, 0, 10]);
  // obrys kolem duhy funguje jako u jedné barvy
  const out = new Uint8Array(9);
  paintText(out, 3, 3, Uint8Array.from([0, 0, 0, 0, 2, 0, 0, 0, 0]), [10, 20], 'outline', 99, 1);
  assert.deepEqual([...out], [99, 99, 99, 99, 20, 99, 99, 99, 99]);
});

test('zarovnání řádků pixelového písma: vlevo začínají, vpravo končí na stejném sloupci', async () => {
  const { pixelTextMask } = await import('../js/pixelfont.js');
  const edges = (m) => {
    // první a poslední sloupec s inkoustem pro horní a dolní polovinu (dva řádky)
    const band = (y0, y1) => {
      let lo = m.w, hi = -1;
      for (let y = y0; y < y1; y++) for (let x = 0; x < m.w; x++) if (m.mask[y * m.w + x]) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
      return [lo, hi];
    };
    return [band(0, Math.floor(m.h / 2)), band(Math.floor(m.h / 2), m.h)];
  };
  const [l1, l2] = edges(pixelTextMask('HI\nHHHH', 1, 'left'));
  assert.equal(l1[0], l2[0]);
  const [r1, r2] = edges(pixelTextMask('HI\nHHHH', 1, 'right'));
  assert.equal(r1[1], r2[1]);
  const [c1, c2] = edges(pixelTextMask('HI\nHHHH', 1));
  assert.ok(c1[0] > c2[0] && c1[1] < c2[1]);           // na střed: kratší řádek uvnitř delšího
});

test('ostrost: rovná plocha zůstane, hrana zesílí, průhledné body se nepočítají', async () => {
  const { sharpen } = await import('../js/convert.js');
  const W = 4, H = 1;
  const img = (vals, alpha = [255, 255, 255, 255]) => new Uint8ClampedArray(vals.flatMap((v, i) => [v, v, v, alpha[i]]));
  assert.deepEqual([...sharpen(img([90, 90, 90, 90]), W, H, 100)], [...img([90, 90, 90, 90])]);
  const edge = sharpen(img([50, 50, 150, 150]), W, H, 100);
  assert.ok(edge[4] < 50 && edge[8] > 150, `hrana ${edge[4]} / ${edge[8]}`);
  assert.equal(edge[0], 50);                            // krajní bod má okolí stejné
  // průhledný soused se do průměru nepočítá: bod vedle něj zůstane
  const holes = sharpen(img([0, 120, 120, 120], [0, 255, 255, 255]), W, H, 100);
  assert.equal(holes[4], 120);
  assert.equal(holes[3], 0);
  assert.deepEqual([...sharpen(img([50, 50, 150, 150]), W, H, 0)], [...img([50, 50, 150, 150])]);
});

test('kresba má pár barev, fotka s přechodem a šumem stovky', () => {
  const W = 128, H = 96;
  const flat = new Uint8ClampedArray(W * H * 4);
  const photo = new Uint8ClampedArray(W * H * 4);
  let seed = 7;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      // kresba: tři plochy a obrys
      const edge = x === 40 || y === 50;
      const c = edge ? [20, 20, 20] : x < 40 ? [230, 57, 70] : y < 50 ? [69, 123, 157] : [241, 250, 238];
      flat.set([...c, 255], i);
      // fotka: přechod přes celý obrázek a šum
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = (seed >> 8) % 21 - 10;
      photo.set([x * 2 + n, 60 + y + n, 200 - x + n, 255], i);
    }
  }
  assert.ok(topColorShare(flat) > 0.95);
  assert.ok(topColorShare(photo) < 0.5);
  // skoro celé průhledné se poznat nedá
  assert.equal(topColorShare(new Uint8ClampedArray(64 * 4)), 0);
});

test('stránka přednačítá všechny moduly, které app.js potřebuje', async () => {
  const { readFile } = await import('node:fs/promises');
  const root = new URL('../', import.meta.url);
  const html = await readFile(new URL('index.html', root), 'utf8');
  const preloaded = new Set([...html.matchAll(/<link rel="modulepreload" href="js\/([\w-]+\.js)">/g)].map((m) => m[1]));
  const needed = new Set();
  const walk = async (name) => {
    if (needed.has(name)) return;
    needed.add(name);
    const code = await readFile(new URL(`js/${name}`, root), 'utf8');
    for (const m of code.matchAll(/^import [^;]*? from '\.\/([\w-]+\.js)';/gm)) await walk(m[1]);
  };
  await walk('app.js');
  assert.ok(needed.size > 5);
  assert.deepEqual([...preloaded].sort(), [...needed].sort());
});

test('offline (sw.js) má uložené všechno, co stránka načítá: moduly, vlákno, styly, písma, ikony', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const root = new URL('../', import.meta.url);
  const sw = await readFile(new URL('sw.js', root), 'utf8');
  const core = new Set(JSON.parse(sw.match(/const CORE = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']')));
  const html = await readFile(new URL('index.html', root), 'utf8');
  const css = await readFile(new URL('css/app.css', root), 'utf8');
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', root), 'utf8'));
  const want = new Set(['./', 'manifest.webmanifest']);
  for (const f of await readdir(new URL('js/', root))) if (f.endsWith('.js')) want.add(`js/${f}`);
  for (const m of html.matchAll(/<(?:link|script|img)[^>]+(?:href|src)="((?:css|js|fonts|assets)\/[^"]+)"/g)) want.add(m[1]);
  for (const m of css.matchAll(/url\('\.\.\/(fonts\/[^']+)'\)/g)) want.add(m[1]);
  for (const i of manifest.icons) want.add(i.src);
  const missing = [...want].filter((f) => !core.has(f));
  assert.deepEqual(missing, [], `sw.js nemá v CORE: ${missing.join(', ')}`);
  const extra = [...core].filter((f) => !want.has(f));
  assert.deepEqual(extra, [], `sw.js má v CORE navíc (soubor už stránka nenačítá): ${extra.join(', ')}`);
});

test('galerie: 14 původních a 52 ilustrovaných šablon má vlastní ID a dostupnou kategorii', async () => {
  const { templates } = await import('../js/templates.js');
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const groups = {
    classic: 'birthday xmas pf valentine easter mother invite diploma name base shop wanted warning signpost',
    wishes: 'card-birthday card-invite card-gift card-rainbow card-icecream card-rocket',
    holidays: 'card-xmas card-pf card-valentine card-easter card-mother card-pumpkin card-snowman',
    animals: 'card-fox card-cat card-dog card-panda card-butterfly card-whale',
    awards: 'card-diploma card-gem card-crown card-star card-medal',
    landscapes: 'scene-sakura scene-waterfall scene-moonrise scene-skylands scene-mushrooms scene-dunes scene-aurora scene-lanterns scene-orbit scene-lagoon',
    signs: 'sign-castle sign-bakery sign-potion sign-rail sign-harvest sign-mine sign-inn sign-port sign-shop sign-portal sign-paths',
    events: 'sign-arcade sign-treasure sign-fishing sign-cinema sign-race sign-balloon sign-camp',
  };
  assert.equal(templates.length, 66);
  assert.equal(new Set(templates.map((t) => t.id)).size, templates.length, 'ID se opakuje');
  for (const [category, ids] of Object.entries(groups)) {
    const actual = templates.filter((t) => t.category === category).map((t) => t.id);
    assert.deepEqual(actual.sort(), ids.split(' ').sort(), category);
  }
  const categories = [...html.matchAll(/data-category="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(categories.sort(), ['all', 'favorites', ...Object.keys(groups)].sort());
  for (const [, icon] of html.matchAll(/data-icon="([^"]+)"/g)) {
    assert.ok(STICKERS.some((s) => s.id === icon), 'Neznámá ikona kategorie ' + icon);
  }
  for (const id of ['templates', 'template-tile', 'template-search', 'art-only', 'clear-filters']) {
    assert.ok(html.includes('id="' + id + '"'), 'Chybí prvek galerie ' + id);
  }
});

test('galerie: nápisy lze upravit a celé se vejdou na mapu včetně diakritiky a efektů', async () => {
  const { templates } = await import('../js/templates.js');
  const { missingChars, pixelTextMask } = await import('../js/pixelfont.js');
  for (const tpl of templates) {
    const { id, columns, category, focus } = tpl;
    const st = tpl.make();
    assert.ok(tpl.name.trim() && [1, 2].includes(columns), id);
    assert.equal(st.columns ?? 1, columns, id);
    assert.equal(st.rows ?? 1, 1, id);
    const plain = category === 'landscapes' || (category === 'animals' && id !== 'card-dog');
    assert.equal(st.texts.length === 0, plain, id);
    if (focus != null && !plain) assert.ok(st.texts[focus], id + ' vybírá neexistující nápis');
    const width = columns * MAP;
    for (const t of st.texts) {
      const label = id + ' – ' + t.text;
      assert.ok(t.text.trim() && t.text.length <= 200 && colorOfByte(t.color), label);
      assert.deepEqual(missingChars(t.text), [], label);
      const m = pixelTextMask(t.text, t.size, t.align);
      const left = Math.round((t.x ?? 0.5) * width) - Math.floor(m.w / 2);
      const top = Math.round(t.y * MAP) - Math.floor(m.capBlock / 2) - m.capTop;
      const after = t.effect === 'none' ? 0 : (t.effectSize ?? 1);
      const before = t.effect === 'shadow' ? 0 : after;
      assert.ok(m.mask.some(Boolean), label);
      assert.ok(m.mask.every((on, i) => {
        if (!on) return true;
        const x = left + i % m.w, y = top + Math.floor(i / m.w);
        return x >= before && x + after < width && y >= before && y + after < MAP;
      }), label + ' přesahuje okraj mapy');
    }
  }
});

test('galerie: každá ilustrace vykreslí celý podklad v barvách map i bez nápisů', async () => {
  const { templates } = await import('../js/templates.js');
  const inks = new Map();
  for (const { byte, rgb } of COLORS) {
    inks.set('rgb(' + rgb.join(',') + ')', byte);
    inks.set('#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join(''), byte);
  }
  for (const tpl of templates.filter((t) => t.category !== 'classic')) {
    const st = tpl.make();
    assert.ok(st.pixelArt && st.dither === 'none', tpl.id);
    const width = tpl.columns * MAP;
    const pixels = new Uint8Array(width * MAP);
    // Ilustrace používají jen fillRect. Stejně jako plátno ořízneme přesahy na okrajích.
    tpl.art({
      fillRect(x, y, w, h) {
        const byte = inks.get(this.fillStyle);
        assert.ok(byte && [x, y, w, h].every(Number.isFinite), tpl.id);
        const left = Math.max(0, x), right = Math.min(width, x + w);
        if (left >= right) return;
        for (let row = Math.max(0, y); row < Math.min(MAP, y + h); row++) {
          pixels.fill(byte, row * width + left, row * width + right);
        }
      },
    });
    assert.ok(!pixels.includes(0), tpl.id + ' má průhledná místa');
    assert.ok(new Set(pixels).size > 1, tpl.id + ' má jen jednobarevné pozadí');
  }
});

test('galerie: hledání v názvu, štítcích, kategorii i nápisech funguje bez diakritiky a bez ohledu na pořadí slov', async () => {
  const { templates, matchesTemplate } = await import('../js/templates.js');
  const find = (query, category = 'all') => templates.filter((t) => matchesTemplate(t, { query, category })).map((t) => t.id);
  assert.equal(find('  ').length, templates.length);
  assert.deepEqual(find('Polární záře'), ['scene-aurora']);
  assert.deepEqual(find('  ZARE   polaRni '), ['scene-aurora']);
  assert.deepEqual(find('tresne JAPONSKO krajina'), ['scene-sakura']);
  assert.deepEqual(find('chleb CERSTVY'), ['sign-bakery']);
  assert.deepEqual(find('zare chleb'), []);
  assert.deepEqual(find('třešně', 'animals'), []);
  assert.deepEqual(find('třešně', 'landscapes'), ['scene-sakura']);
  assert.deepEqual(find('Vanoce', 'classic'), ['xmas']);
});

test('galerie: oblíbené, dotaz a volba Bez nápisů se navzájem omezují', async () => {
  const { templates, matchesTemplate } = await import('../js/templates.js');
  const favorites = new Set();
  const find = (category, artOnly, query = '') => templates
    .filter((t) => matchesTemplate(t, { category, query, artOnly, favorites })).map((t) => t.id).sort();
  assert.deepEqual(find('favorites', false), []);
  assert.equal(find('all', true).length, 52);
  assert.deepEqual(find('classic', true), []);
  for (const id of ['birthday', 'card-birthday', 'scene-sakura']) favorites.add(id);
  assert.deepEqual(find('favorites', false), ['birthday', 'card-birthday', 'scene-sakura']);
  assert.deepEqual(find('favorites', true), ['card-birthday', 'scene-sakura']);
  assert.deepEqual(find('favorites', true, 'narozeniny'), ['card-birthday']);
  favorites.delete('card-birthday');
  assert.deepEqual(find('favorites', true, 'narozeniny'), []);
  assert.deepEqual(find('favorites', false, 'narozeniny'), ['birthday']);
});

test('nabídka Úpravy odkazuje na náhled a všechny hlavní části panelu', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const menu = html.match(/<select id="jump-section"[\s\S]*?<\/select>/)[0];
  const targets = [...menu.matchAll(/<option value="([\w-]+)"/g)].map((m) => m[1]);
  const sections = [...html.matchAll(/<details[^>]+id="([\w-]+-section)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, ['viewer', ...sections]);
});

test('nálepky: 16 × 16 bodů, každý znak má v legendě platnou barvu a nic v legendě nepřebývá', () => {
  assert.ok(STICKERS.length >= 20);
  assert.equal(new Set(STICKERS.map((s) => s.id)).size, STICKERS.length, 'id se opakuje');
  assert.equal(new Set(STICKERS.map((s) => s.name)).size, STICKERS.length, 'název se opakuje');
  for (const [id, name, legend, rows] of STICKER_DEFS) {
    assert.ok(/^[a-z]+$/.test(id) && name.trim(), id);
    assert.equal(rows.length, STICKER_SIZE, `${id}: počet řádků`);
    const used = new Set();
    rows.forEach((row, y) => {
      assert.equal(row.length, STICKER_SIZE, `${id}: řádek ${y + 1}`);
      for (const ch of row) if (ch !== '.') used.add(ch);
    });
    for (const ch of used) {
      assert.ok(ch in legend, `${id}: znak ${ch} chybí v legendě`);
      assert.ok(isValidByte(legend[ch]) && legend[ch] >= 4 && colorOfByte(legend[ch]), `${id}: ${ch} není barva mapy`);
    }
    assert.deepEqual(Object.keys(legend).filter((ch) => !used.has(ch)), [], `${id}: v legendě přebývá`);
  }
  for (const s of STICKERS) {
    const filled = s.px.filter(Boolean).length;
    assert.ok(filled > 40 && filled < 256, `${s.id}: ${filled} bodů`);
  }
});

test('vlastní přechod: krajní barvy, mezi nimi jiné barvy palety a jas jedním směrem', () => {
  const L = (b) => oklab(...colorOfByte(b).rgb)[0];
  // oheň → žlutá, sníh → modrá, černá → oheň, sníh → černá, žlutá → modrá, modrá → listí, limetková → růžová
  const pairs = [[4, 18], [8, 25], [29, 4], [8, 29], [18, 25], [25, 7], [19, 20]];
  for (const mode of Object.keys(PALETTE_MODES)) {
    const ok = new Set(colorsForMode(mode).map((c) => c.byte));
    const shade = PALETTE_MODES[mode].shades.includes(2) ? 2 : 1;
    for (const [a, z] of pairs) {
      const top = a * 4 + shade, bottom = z * 4 + shade;
      const s = gradientStops(mode, top, bottom);
      const name = `${mode} ${colorOfByte(top).name} → ${colorOfByte(bottom).name}: ${s.map((b) => colorOfByte(b).name).join(', ')}`;
      assert.equal(s[0], top, name);
      assert.equal(s.at(-1), bottom, name);
      assert.ok(s.length >= 2 && s.length <= 5, name);
      assert.equal(new Set(s).size, s.length, name);
      assert.ok(s.every((b) => ok.has(b)), name);
      const dir = Math.sign(L(bottom) - L(top));
      for (let i = 1; i < s.length; i++) assert.ok((L(s[i]) - L(s[i - 1])) * dir > -0.031, `${name}: jas skáče`);
    }
    const one = 8 * 4 + shade;
    assert.deepEqual(gradientStops(mode, one, one), [one]);
  }
  // vzdálené barvy dostanou mezistupně, blízké ne
  assert.ok(gradientStops('all', 8 * 4 + 2, 29 * 4 + 2).length >= 4);
  assert.equal(gradientStops('all', 20 * 4 + 2, 20 * 4 + 1).length, 2);
});

test('mapa do vlastního světa: soubor .dat, ZIP a příkaz /give', () => {
  const colors = Uint8Array.from({ length: MAP * MAP }, (_, i) => (i % 7 ? 4 + (i % 240) : 0));
  const nbt = mapNbt(colors);
  // gzip bez komprese přečte i zlib a vrátí přesně NBT
  assert.deepEqual(new Uint8Array(gunzipSync(mapDat(colors))), nbt);
  assert.deepEqual(new Uint8Array(gunzipSync(gzipStored(new Uint8Array(0)))), new Uint8Array(0));
  const big = Uint8Array.from({ length: 140000 }, (_, i) => i * 13);
  assert.deepEqual(new Uint8Array(gunzipSync(gzipStored(big))), big);
  // NBT: kořen, DataVersion, data { …, locked 1, colors }
  const dv = new DataView(nbt.buffer);
  assert.equal(nbt[0], 10);
  assert.equal(dv.getInt32(3 + 1 + 2 + 'DataVersion'.length), DATA_VERSION);
  const text = new TextDecoder('latin1').decode(nbt);
  for (const key of ['dimension', 'minecraft:overworld', 'xCenter', 'zCenter', 'scale', 'trackingPosition', 'unlimitedTracking', 'locked', 'colors']) assert.ok(text.includes(key), key);
  const at = text.indexOf('locked') + 'locked'.length;
  assert.equal(nbt[at], 1);
  const c = text.indexOf('colors') + 'colors'.length;
  assert.equal(dv.getInt32(c), MAP * MAP);
  assert.deepEqual(nbt.subarray(c + 4, c + 4 + MAP * MAP), colors);
  assert.deepEqual([...nbt.subarray(-2)], [0, 0]);
  assert.equal(dv.getInt32(text.indexOf('xCenter') + 7), CENTER);
  assert.throws(() => mapNbt(new Uint8Array(10)));
  // ZIP: dva soubory, správné hlavičky a konec adresáře
  const zip = zipStored([{ name: '100000.dat', data: mapDat(colors) }, { name: 'navod.txt', data: new TextEncoder().encode('Ahoj') }], new Date(2026, 11, 10, 12, 30));
  const zv = new DataView(zip.buffer);
  assert.equal(zv.getUint32(0, true), 0x04034b50);
  const end = zip.length - 22;
  assert.equal(zv.getUint32(end, true), 0x06054b50);
  assert.equal(zv.getUint16(end + 10, true), 2);
  const cd = zv.getUint32(end + 16, true);
  assert.equal(zv.getUint32(cd, true), 0x02014b50);
  assert.equal(new TextDecoder().decode(zip.subarray(30, 40)), '100000.dat');
  // příkaz: název, popisek, díl; uvozovky a zpětné lomítko escapované, § pryč
  assert.equal(snbtString('a"b\\c§d'), '"a\\"b\\\\cd"');
  const g = giveCommand(100003, { name: 'Vánoce', color: 'gold', lore: ['Pro: babi'], parts: ['Díl 4/4 · řádek 2, sloupec 2', 'Díl 4/4'] });
  assert.equal(g.cut, false);
  assert.equal(g.command, '/give @s filled_map[map_id=100003,custom_name={text:"Vánoce",color:gold,italic:false},lore=[{text:"Pro: babi",color:gray,italic:false},{text:"Díl 4/4 · řádek 2, sloupec 2",color:dark_gray,italic:false}]]');
  assert.equal(giveCommand(5).command, '/give @s filled_map[map_id=5]');
  // dlouhý popisek: nejdřív kratší díl, pak ubývá popisek odspodu, název zůstane
  const long = giveCommand(100000, { name: 'Název', lore: ['A'.repeat(60), 'B'.repeat(60), 'C'.repeat(60)], parts: ['Díl 1/2 · řádek 1, sloupec 1', 'Díl 1/2'] });
  assert.ok(long.cut && long.command.length <= CHAT_LIMIT);
  assert.ok(long.command.includes('A'.repeat(60)) && !long.command.includes('C'.repeat(60)) && long.command.includes('"Díl 1/2"') && long.command.includes('Název'));
  const huge = giveCommand(100000, { name: 'Ž'.repeat(300) });
  assert.equal(huge.command, '/give @s filled_map[map_id=100000]');
  assert.ok(huge.cut);
});

test('předvolby převodu zachovají doladění a rozpoznají vlastní rozptyl', async () => {
  const { PRESETS, presetOf, TONES, DITHER_HELP } = await import('../js/settings.js');
  assert.deepEqual(Object.keys(PRESETS), ['photo', 'drawing', 'logo', 'pixel']);
  for (const [k, preset] of Object.entries(PRESETS)) {
    assert.ok(DITHERS.includes(preset.dither));
    assert.equal(presetOf({ ...preset, ...TONES.vivid, strength: 30 }), k);
    assert.equal(presetOf({ ...preset, pixelArt: !preset.pixelArt }), '');
  }
  assert.equal(presetOf({ dither: 'jjn', pixelArt: false }), '');
  assert.deepEqual(Object.keys(DITHER_HELP).sort(), [...DITHERS].sort());
  const rgba = new Uint8ClampedArray([80, 120, 241, 255]);
  assert.deepEqual(adjust(rgba.slice(), TONES.original), rgba);
  const mono = adjust(rgba.slice(), TONES.mono);
  assert.equal(mono[0], mono[1]);
  assert.equal(mono[1], mono[2]);
});

test('vlastní styl přenáší doladění, rozptyl a stavbu, obsah ani výřez mapy nemění', async () => {
  const { styleOf, TONES } = await import('../js/settings.js');
  const settings = { ...TONES.light, strength: 64, pixelArt: false, dither: 'jjn', mode: 'flat', blockset: 'wool', maxIds: 8 };
  const map = { columns: 3, rows: 2, zoom: 2, offsetX: 0.1, rotate: 90, texts: [{ text: 'Pozdrav' }], background: 34, paint: [[0, 10, 10]], player: '', exclude: [9], recolor: [[10, 14]] };
  const saved = styleOf({ ...settings, ...map });
  assert.deepEqual(saved, settings);
  assert.deepEqual(styleOf(saved), saved);
  assert.deepEqual({ ...map, ...styleOf({ ...settings, columns: 1, texts: [] }) }, { ...map, ...settings });
});
