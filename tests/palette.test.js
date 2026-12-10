import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_COLORS, BLOCK_SETS, setAllows, setOffBytes, blockChoices } from '../js/palette.js';
import * as convert from '../js/convert.js';

const { quantize } = convert;

const IDS = BASE_COLORS.map(([id]) => id);

test('sady bloků: bez drahých vynechá 7 barev z drahých surovin, vlna nechá 16 barev vlny', () => {
  assert.deepEqual(BLOCK_SETS.all.off, []);
  assert.deepEqual([...BLOCK_SETS.common.off].sort((a, b) => a - b), [4, 6, 30, 31, 32, 33, 60]);
  for (const id of BLOCK_SETS.common.off) {
    // každý blok té barvy je drahý: blok z 9 surovin nebo z mořského chrámu
    for (const b of blockChoices(id)) assert.match(b, /^(redstone|iron|raw_iron|gold|raw_gold|diamond|lapis|emerald)_block$|^prismarine_bricks$/, `${b} je drahý`);
  }
  const wool = IDS.filter((id) => setAllows('wool', id));
  assert.equal(wool.length, 16);
  for (const id of wool) assert.ok(blockChoices(id).some((b) => b.endsWith('_wool')), `barva ${id} jde postavit z vlny`);
  assert.ok(!setAllows('wool', 12), 'voda není vlna');
  for (const set of Object.keys(BLOCK_SETS)) {
    assert.ok(BLOCK_SETS[set].off.every((id) => IDS.includes(id)));
    assert.equal(setOffBytes(set).length, BLOCK_SETS[set].off.length * 4);
  }
});

test('převod se sadou bloků nepoužije žádnou vynechanou barvu', () => {
  const W = 64, H = 64;
  const rgba = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0;
    rgba.set([(x * 4) & 255, (y * 4) & 255, ((x + y) * 2) & 255, 255], i * 4);
  }
  for (const set of ['common', 'wool']) {
    for (const mode of ['all', 'staircase', 'flat']) {
      const bytes = quantize(rgba, W, H, { mode, exclude: setOffBytes(set) });
      const used = new Set([...bytes].map((b) => b >> 2));
      for (const id of used) assert.ok(setAllows(set, id), `${set}/${mode}: barva ${id} je povolená`);
      if (set === 'wool') assert.ok(used.size > 8, 'vlny je dost barev na přechody');
    }
  }
});

test('nejvýš N druhů bloků: převod použije nejvýš N barev, ty nejpotřebnější', () => {
  const { limitColors } = convert;
  const W = 96, H = 64;
  const photo = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0;
    photo.set([(x * 255) / W, (y * 255) / H, ((x + y) * 127) / (W + H), 255], i * 4);
  }
  for (const mode of ['all', 'staircase', 'flat']) {
    for (const dither of ['floyd', 'bayer', 'none']) {
      for (const maxIds of [4, 10, 16]) {
        const bytes = quantize(photo, W, H, { mode, dither, maxIds });
        const ids = new Set([...bytes].map((b) => b >> 2));
        assert.ok(ids.size <= maxIds, `${mode}/${dither}/${maxIds}: ${ids.size} druhů`);
        assert.ok(ids.size >= Math.min(maxIds, 4), `${mode}/${dither}/${maxIds}: využije dost druhů (${ids.size})`);
      }
    }
  }
  // sada bloků platí dál: vynechané barvy nevybere ani omezení
  const bytes = quantize(photo, W, H, { mode: 'all', maxIds: 8, exclude: setOffBytes('common') });
  for (const b of bytes) assert.ok(setAllows('common', b >> 2), `barva ${b >> 2} je v sadě`);
  // obrázek ze tří čistých barev: omezení na 3 druhy nic nezmění, víc druhů taky ne
  const flat = new Uint8Array(W * H * 4);
  const pick = [[200, 30, 30], [30, 160, 40], [40, 60, 200]];
  for (let i = 0; i < W * H; i++) flat.set([...pick[Math.floor((i % W) / 32)], 255], i * 4);
  const free = quantize(flat, W, H, { mode: 'all', dither: 'none' });
  assert.deepEqual(quantize(flat, W, H, { mode: 'all', dither: 'none', maxIds: 4 }), free);
  assert.equal(new Set(free).size, 3);
  assert.deepEqual(limitColors(flat, W, H, { mode: 'all', maxIds: 61 }), [], 'víc druhů, než paleta má: nic se nevyřadí');
  // stejný vstup, stejný výsledek
  assert.deepEqual(quantize(photo, W, H, { mode: 'staircase', maxIds: 8 }), quantize(photo, W, H, { mode: 'staircase', maxIds: 8 }));
  // průhledné body zůstanou průhledné
  const holes = photo.slice();
  for (let i = 0; i < W * H; i += 3) holes[i * 4 + 3] = 0;
  const hb = quantize(holes, W, H, { mode: 'all', maxIds: 6 });
  for (let i = 0; i < W * H; i++) assert.equal(hb[i] === 0, i % 3 === 0);
});
