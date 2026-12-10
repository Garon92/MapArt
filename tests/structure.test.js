import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { BASE_COLORS } from '../js/palette.js';
import { quantize } from '../js/convert.js';
import { buildPlan, structureNbt, gzip, mapCorner, HELPER, GLASS, SOLID_INSTEAD, STRUCTURE_DATA_VERSION } from '../js/structure.js';

const ID = new Map(BASE_COLORS.map(([id, , , block]) => [block, id]));
ID.set(HELPER, -1); // pomocný blok není barva z obrázku (v testech se ho mapa nesmí „dotknout“)
for (const [weak, solid] of Object.entries(SOLID_INSTEAD)) ID.set(solid, ID.get(weak)); // stejná barva na mapě

/** Čtení binárního NBT (jen značky, které šablona stavby používá). */
function readNbt(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const dec = new TextDecoder();
  let p = 0;
  const str = () => { const n = v.getUint16(p); p += 2; const s = dec.decode(buf.subarray(p, p + n)); p += n; return s; };
  const payload = (t) => {
    if (t === 3) { const x = v.getInt32(p); p += 4; return x; }
    if (t === 8) return str();
    if (t === 9) {
      const et = v.getUint8(p++), n = v.getInt32(p); p += 4;
      return Array.from({ length: n }, () => payload(et));
    }
    if (t === 10) {
      const o = {};
      for (;;) {
        const tt = v.getUint8(p++);
        if (tt === 0) return o;
        o[str()] = payload(tt);
      }
    }
    throw new Error(`neznámá značka ${t}`);
  };
  const t = v.getUint8(p++);
  assert.equal(t, 10);
  assert.equal(str(), '');
  const root = payload(t);
  assert.equal(p, buf.length, 'za kořenem nic nezbývá');
  return root;
}

/**
 * Co ze stavby nakreslí mapa (pravidla hry, MapItem.update, mapa bez zvětšení): nejvyšší blok mimo sklo,
 * odstín podle výšky proti severu, u vody podle hloubky. null = sloupec bez bloku nebo neznámý soused.
 */
function simulate(root, W, H) {
  const cols = new Map();
  for (const { pos: [x, y, z], state } of root.blocks) {
    const name = root.palette[state].Name.replace('minecraft:', '');
    const key = `${x},${z}`;
    if (!cols.has(key)) cols.set(key, new Map());
    assert.ok(!cols.get(key).has(y), `dva bloky na jednom místě ${x},${y},${z}`);
    cols.get(key).set(y, name);
  }
  const top = (x, z) => {
    const col = cols.get(`${x},${z}`);
    if (!col) return null;
    const ys = [...col.keys()].filter((y) => col.get(y) !== GLASS).sort((a, b) => b - a);
    return ys.length ? { y: ys[0], name: col.get(ys[0]), col } : null;
  };
  const out = new Array(W * H).fill(null);
  for (let pz = 0; pz < H; pz++) {
    for (let px = 0; px < W; px++) {
      const t = top(px + 1, pz + 1);
      if (!t) continue;
      const parity = (px + pz) & 1;
      if (t.name === 'water') {
        let depth = 0;
        while (t.col.get(t.y - depth) === 'water') depth++;
        const e = depth * 0.1 + parity * 0.2;
        out[pz * W + px] = 12 * 4 + (e < 0.5 ? 2 : e > 0.9 ? 0 : 1);
        continue;
      }
      const north = top(px + 1, pz);
      if (!north) continue;
      const f = (t.y - north.y) + (parity - 0.5) * 0.4;
      out[pz * W + px] = ID.get(t.name) * 4 + (f > 0.6 ? 2 : f < -0.6 ? 0 : 1);
    }
  }
  return out;
}

function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}
const BUILDABLE = BASE_COLORS.map((c) => c[0]).filter((id) => id !== 12);

function check(bytes, W, H, { skipLoose = false } = {}) {
  const plan = buildPlan(bytes, W, H);
  const root = readNbt(structureNbt(plan));
  assert.equal(root.DataVersion, STRUCTURE_DATA_VERSION);
  assert.deepEqual(root.size, plan.size);
  assert.deepEqual(root.entities, []);
  for (const { pos } of root.blocks) {
    pos.forEach((v, i) => assert.ok(v >= 0 && v < root.size[i], `blok ${pos} je uvnitř stavby ${root.size}`));
  }
  const sim = simulate(root, W, H);
  let wrong = 0;
  for (let i = 0; i < W * H; i++) {
    if (bytes[i] < 4) { assert.equal(sim[i], null, 'průhledné místo je bez bloku'); continue; }
    const x = i % W, z = (i / W) | 0;
    if (skipLoose && z > 0 && bytes[i - W] < 4 && bytes[i] >> 2 !== 12) continue; // pod průhledným místem: zem
    if (sim[i] !== bytes[i]) wrong++;
  }
  assert.equal(wrong, 0, 'každý bod postavené mapy má barvu a odstín jako v MapArtu');
  return { plan, root };
}

test('stavba ze schodů: mapa z bloků vyjde bod po bodu stejně, výška je co nejmenší', () => {
  const r = rng(5);
  const W = 128, H = 128;
  const bytes = new Uint8Array(W * H).map(() => BUILDABLE[Math.floor(r() * BUILDABLE.length)] * 4 + Math.floor(r() * 3));
  const { plan } = check(bytes, W, H);
  assert.deepEqual([plan.size[0], plan.size[2]], [130, 130]);
  assert.ok(plan.size[1] < 20, `náhodné schody jsou nízké (${plan.size[1]})`);
  assert.equal(plan.counts[HELPER], 128 + (plan.counts.sand ?? 0) + (plan.counts.glow_lichen ?? 0), 'pomocná řada + podpěry pod pískem a lišejníkem');
  assert.equal(plan.counts[GLASS], undefined, 'bez vody žádné sklo');
});

test('plochá stavba má jednu vrstvu, schody až 128 bloků jen u stálého stoupání', () => {
  const W = 128, H = 128;
  const flat = new Uint8Array(W * H).fill(28 * 4 + 1);
  assert.equal(check(flat, W, H).plan.size[1], 1);
  const rising = new Uint8Array(W * H).fill(28 * 4 + 2); // každý bod světlejší = každý o blok výš
  assert.equal(check(rising, W, H).plan.size[1], 129);
  const zigzag = new Uint8Array(W * H).map((_, i) => 28 * 4 + (((i / W) | 0) % 2 ? 0 : 2));
  assert.equal(check(zigzag, W, H).plan.size[1], 2, 'nahoru, dolů, nahoru… stačí dvě výšky');
});

test('voda: hloubka podle odstínu, kolem hráz ze skla, nic neteče ven', () => {
  const r = rng(9);
  const W = 64, H = 64;
  // jezírka vody všech odstínů mezi bloky, voda i na okrajích mapy
  const bytes = new Uint8Array(W * H).map((_, i) => {
    const x = i % W, z = (i / W) | 0;
    const pond = (x < 3 || x > 60 || z < 2 || z > 61 || ((x >> 3) + (z >> 3)) % 3 === 0);
    if (pond) return 12 * 4 + Math.floor(r() * 3);
    const id = r() < 0.4 ? [3, 61][Math.floor(r() * 2)] : BUILDABLE[Math.floor(r() * BUILDABLE.length)]; // hodně pavučin a lišejníku u vody
    return id * 4 + Math.floor(r() * 3);
  });
  const { root, plan } = check(bytes, W, H);
  assert.ok(plan.counts.water > 0 && plan.counts[GLASS] > 0);
  assert.ok(plan.notes.swapped > 0 && plan.counts.verdant_froglight > 0 && plan.counts.mushroom_stem > 0, 'u vody pevné bloky místo lišejníku a pavučiny');
  const at = new Map(root.blocks.map(({ pos, state }) => [pos.join(','), root.palette[state].Name]));
  for (const [key, name] of at) {
    if (name !== 'minecraft:water') continue;
    const [x, y, z] = key.split(',').map(Number);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = at.get(`${x + dx},${y},${z + dz}`);
      assert.ok(next, `voda ${key} má vedle sebe blok`);
      assert.ok(next !== 'minecraft:glow_lichen' && next !== 'minecraft:cobweb', `vedle vody ${key} není nic, co voda spláchne`);
    }
    assert.ok(at.has(`${x},${y - 1},${z}`), `voda ${key} má pod sebou blok`);
  }
});

test('průhledná místa zůstanou bez bloku, písek a lišejník mají podpěru, listí neopadá', () => {
  const W = 16, H = 16;
  const bytes = new Uint8Array(W * H).map((_, i) => (i % 5 === 0 ? 0 : [2, 61, 7][i % 3] * 4 + (i % 3)));
  const { root, plan } = check(bytes, W, H, { skipLoose: true });
  assert.ok(plan.notes.transparent > 0 && plan.notes.loose > 0);
  const props = Object.fromEntries(root.palette.map((p) => [p.Name, p.Properties]));
  assert.deepEqual(props['minecraft:oak_leaves'], { persistent: 'true' });
  assert.deepEqual(props['minecraft:glow_lichen'], { down: 'true' });
  const at = new Map(root.blocks.map(({ pos, state }) => [pos.join(','), root.palette[state].Name]));
  for (const [key, name] of at) {
    if (name !== 'minecraft:sand' && name !== 'minecraft:glow_lichen') continue;
    const [x, y, z] = key.split(',').map(Number);
    assert.equal(at.get(`${x},${y - 1},${z}`), `minecraft:${HELPER}`, `${name} na ${key} má podpěru`);
  }
});

test('víc map pod sebou: odstíny navazují přes hranici map, fotka ze schodů sedí', () => {
  const W = 128, H = 256;
  const rgba = new Uint8Array(W * H * 4);
  const r = rng(3);
  for (let i = 0; i < W * H; i++) {
    const x = i % W, z = (i / W) | 0;
    rgba[i * 4] = (x * 2 + r() * 40) & 255; rgba[i * 4 + 1] = (z + r() * 40) & 255; rgba[i * 4 + 2] = (200 - z / 2) & 255; rgba[i * 4 + 3] = 255;
  }
  for (const mode of ['staircase', 'flat']) {
    const bytes = quantize(rgba, W, H, { mode, dither: 'floyd', strength: 0.85 });
    const { plan } = check(bytes, W, H);
    assert.deepEqual([plan.size[0], plan.size[2]], [130, 258]);
    if (mode === 'flat' && !plan.counts.water) assert.ok(plan.size[1] <= 2);
  }
});

test('zabalení gzipem a roh mapy ve světě', async () => {
  const plan = buildPlan(new Uint8Array(128 * 128).fill(1 * 4 + 1), 128, 128);
  const raw = structureNbt(plan);
  assert.deepEqual(new Uint8Array(gunzipSync(await gzip(raw))), raw);
  assert.ok((await gzip(raw)).length < raw.length / 5, 'stejné bloky se zmenší');
  assert.deepEqual([-64, 63, 64, 191, 192, -65, -192].map(mapCorner), [-64, -64, 64, 64, 192, -192, -192]);
});
