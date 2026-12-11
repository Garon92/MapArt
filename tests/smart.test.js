// Převod kresby (smart) a loga (clean): plochy bez teček, tečky jen proti pruhům v plynulých přechodech.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, colorOfByte } from '../js/palette.js';
import { quantize, oklab } from '../js/convert.js';

/** Obrázek w × h z funkce (x, y) -> [r, g, b] nebo [r, g, b, a]. */
function picture(w, h, f) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = f(x, y);
      rgba.set([r, g, b, a], (y * w + x) * 4);
    }
  }
  return rgba;
}
const okDist = (p, q) => {
  const a = oklab(...p.map(Math.round)), b = oklab(...q.map(Math.round));
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};
const colorsIn = (out, w, x0, y0, x1, y1) => {
  const s = new Set();
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s.add(out[y * w + x]);
  return s;
};
const FIRE = (b) => b >> 2 === 4;

test('kresba a logo: plocha barvy, kterou mapa nemá, je jednou barvou bez teček (Floyd by tečkoval)', () => {
  const W = 96, H = 96;
  // oranžovožlutý obdélník s tmavým obrysem na modrém pozadí, obě barvy mimo paletu
  const rgba = picture(W, H, (x, y) => {
    if (x < 20 || x > 75 || y < 30 || y > 69) return [30, 90, 200];
    return x === 20 || x === 75 || y === 30 || y === 69 ? [20, 20, 40] : [250, 170, 60];
  });
  for (const dither of ['smart', 'clean']) {
    const out = quantize(rgba, W, H, { dither, strength: 0.85 });
    assert.equal(colorsIn(out, W, 23, 33, 73, 67).size, 1, `${dither}: oranžovožlutá plocha`);
    assert.equal(colorsIn(out, W, 0, 0, W, 20).size, 1, `${dither}: modré pozadí`);
  }
  const floyd = quantize(rgba, W, H, { dither: 'floyd', strength: 0.85 });
  assert.ok(colorsIn(floyd, W, 23, 33, 73, 67).size > 1, 'Floyd–Steinberg ji skládá z teček');
});

test('kresba: plynulé nebe bez pruhů špatné barvy, logo po sloupcích jednou barvou', () => {
  const W = 128, H = 64;
  const c0 = [90, 160, 235], c1 = [190, 225, 250]; // světle modrá, kterou paleta nemá
  const at = (x) => c0.map((v, k) => v + ((c1[k] - v) * x) / (W - 1));
  const rgba = picture(W, H, (x) => at(x));
  /** Jak moc se průměrná barva sloupce liší od předlohy (průměr přes sloupce, Oklab). */
  const error = (out) => {
    let sum = 0;
    for (let x = 0; x < W; x++) {
      const avg = [0, 0, 0];
      for (let y = 0; y < H; y++) colorOfByte(out[y * W + x]).rgb.forEach((v, k) => { avg[k] += v / H; });
      sum += okDist(avg, at(x));
    }
    return sum / W;
  };
  const smart = quantize(rgba, W, H, { dither: 'smart', strength: 0.85 });
  const clean = quantize(rgba, W, H, { dither: 'clean' });
  const floyd = quantize(rgba, W, H, { dither: 'floyd', strength: 0.85 });
  for (let x = 0; x < W; x++) assert.equal(colorsIn(clean, W, x, 0, x + 1, H).size, 1, `logo: sloupec ${x}`);
  const [es, ec, ef] = [error(smart), error(clean), error(floyd)];
  assert.ok(es < ec * 0.6, `kresba ${es.toFixed(4)}, logo ${ec.toFixed(4)}`);
  // velký plynulý přechod dostane tečky jako fotka: z dálky sedí aspoň tak dobře jako Floyd–Steinberg
  assert.ok(es <= ef * 1.1, `kresba ${es.toFixed(4)}, Floyd ${ef.toFixed(4)}`);
});

test('kresba: malé místo se stínováním zůstane bez teček, velký přechod tečky dostane', () => {
  const W = 128, H = 128;
  // bílé pozadí (barva palety), malá růžová koule se stínováním (jako tvář) a dole velký přechod
  const rgba = picture(W, H, (x, y) => {
    const d = Math.hypot(x - 30, y - 30);
    if (d < 7) { const t = d / 7; return [255 - 30 * t, 200 - 40 * t, 180 - 40 * t]; }
    if (y >= 64) { const t = x / (W - 1); return [90 + 100 * t, 160 + 65 * t, 235 + 15 * t]; }
    return [255, 255, 255];
  });
  const out = quantize(rgba, W, H, { dither: 'smart', strength: 0.85 });
  // v kouli: každý bod má souseda stejné barvy (žádné osamocené tečky)
  for (let y = 25; y <= 35; y++) {
    for (let x = 25; x <= 35; x++) {
      if (Math.hypot(x - 30, y - 30) >= 6) continue;
      const v = out[y * W + x];
      const same = [-1, 1, -W, W].some((o) => out[y * W + x + o] === v);
      assert.ok(same, `koule ${x},${y}`);
    }
  }
  assert.equal(colorsIn(out, W, 60, 2, 126, 50).size, 1, 'bílé pozadí');
  // přechod: v jednom řádku se střídá víc barev (tečky skládají odstín)
  let switches = 0;
  for (let x = 1; x < W; x++) if (out[100 * W + x] !== out[100 * W + x - 1]) switches++;
  assert.ok(switches > 10, `přechod: ${switches} změn barvy v řádku`);
});

test('kresba: čistá červená jen pro syté tmavší červené, ne pro pleť a růžovou', () => {
  const W = 64, H = 32;
  const rgba = picture(W, H, (x) => (x < 32 ? [225, 10, 10] : [240, 160, 150]));
  for (const dither of ['smart', 'clean']) {
    const out = quantize(rgba, W, H, { dither, strength: 0.85 });
    assert.ok(FIRE(out[16 * W + 10]), `${dither}: sytá červená zůstane červená`);
    for (let y = 0; y < H; y++) for (let x = 36; x < W; x++) assert.ok(!FIRE(out[y * W + x]), `${dither}: pleť ${x},${y}`);
  }
});

test('kresba a logo: vyřazené barvy, omezení druhů bloků a průhlednost', () => {
  const W = 64, H = 48;
  const rgba = picture(W, H, (x, y) => [(x * 4) & 255, (y * 5) & 255, ((x + y) * 3) & 255, (x + y) % 11 === 0 ? 0 : 255]);
  const plain = quantize(rgba, W, H, { dither: 'smart' });
  const used = [...new Set(plain)].filter((b) => b >= 4).slice(0, 6);
  for (const dither of ['smart', 'clean']) {
    const out = quantize(rgba, W, H, { dither, exclude: used });
    for (let i = 0; i < out.length; i++) {
      const transparent = (i % W + Math.floor(i / W)) % 11 === 0;
      if (transparent) { assert.equal(out[i], 0); continue; }
      assert.ok(!used.includes(out[i]), `${dither}: vyřazená ${out[i]}`);
    }
    const few = quantize(rgba, W, H, { dither, maxIds: 5 });
    assert.ok(new Set([...few].filter((b) => b >= 4).map((b) => b >> 2)).size <= 5, `${dither}: nejvýš 5 druhů`);
  }
  // paleta jen z červené: pravidlo pro červenou nesmí nechat bod bez barvy
  const onlyFire = COLORS.filter((c) => c.id !== 4).map((c) => c.byte);
  const red = quantize(rgba, W, H, { dither: 'smart', exclude: onlyFire });
  for (let i = 0; i < red.length; i++) if (red[i]) assert.ok(FIRE(red[i]), `jen červená: ${red[i]}`);
  // celý průhledný obrázek
  assert.deepEqual(quantize(new Uint8ClampedArray(32 * 32 * 4), 32, 32, { dither: 'smart' }), new Uint8Array(32 * 32));
});
