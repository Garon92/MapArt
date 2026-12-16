import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYER, encodeLayer } from '../js/paint.js';
import { MAX_LAYERS, blankLayer, readLayers, unpackLayers, paintAt, flattenedPaint } from '../js/layers.js';

test('nové vrstvy jsou nezávislé a starší kresba se otevře v první vrstvě', () => {
  const first = blankLayer(), second = blankLayer(2);
  first.runs.push(0, 0, 2, 34);
  assert.deepEqual(second, { name: 'Vrstva 2', hidden: false, runs: [] });
  assert.deepEqual(readLayers({}), { layers: [blankLayer()], activeLayer: 0 });
  const saved = { paint: first.runs, activeLayer: 5 };
  for (const layers of [undefined, [], [null], [{ runs: 'chyba' }], Array(MAX_LAYERS + 1).fill(second)]) {
    const restored = readLayers({ ...saved, layers });
    assert.deepEqual(restored, { layers: [first], activeLayer: 0 });
    assert.notEqual(restored.layers[0].runs, first.runs);
  }
});

test('při načtení se ověří názvy, viditelnost a výběr vrstvy, přednost mají vrstvy před sloučenou kresbou', () => {
  const layers = Array.from({ length: MAX_LAYERS }, (_, i) => blankLayer(i + 1));
  layers[0] = { name: '  Les  ', hidden: true, runs: [1, 2, 3, 4] };
  layers[1] = { name: '  ', hidden: 'false', runs: [] };
  layers[2].name = 'a'.repeat(60);
  const saved = { layers, activeLayer: 0, paint: [2, 1, 3, 40] };
  const result = readLayers(saved);
  assert.equal(result.layers.length, MAX_LAYERS);
  assert.equal(result.activeLayer, 0);
  assert.deepEqual(result.layers[0], { name: 'Les', hidden: true, runs: [1, 2, 3, 4] });
  assert.deepEqual(result.layers[1], blankLayer(2));
  assert.equal(result.layers[2].name, 'a'.repeat(40));
  for (const activeLayer of [undefined, -1, 1.5, '2', MAX_LAYERS]) {
    assert.equal(readLayers({ layers, activeLayer }).activeLayer, MAX_LAYERS - 1);
  }
});

test('poškozené úseky nepřetečou na další řádek a neplatné barvy se ignorují', () => {
  const valid = [0, 0, LAYER, 4, 1, 0, 1, 1, LAYER - 1, LAYER - 1, 1, 247];
  const runs = [
    -1, 0, 1, 34, LAYER, 0, 1, 34, 1, -1, 2, 34, 1, LAYER - 1, 2, 34,
    2, 0, 0, 34, 2, 0, -1, 34, 2, 0.5, 1, 34, 2, '0', 1, 34,
    3, 0, 1, 0, 3, 0, 1, 2, 3, 0, 1, 3, 3, 0, 1, 248, ...valid,
  ];
  assert.deepEqual(readLayers({ layers: [{ runs }] }).layers[0].runs, valid);
  assert.deepEqual(readLayers({ paint: runs }).layers[0].runs, valid);
  assert.deepEqual(readLayers({ paint: [0, 0, 1] }).layers[0].runs, []);
});

test('prázdný bod odkryje spodní vrstvu, průhledná barva prorazí i podklad a skrytá vrstva zůstane uložená', () => {
  const bottom = { ...blankLayer(), runs: [0, 0, 4, 34] };
  const top = { ...blankLayer(2), runs: [0, 1, 1, 1, 0, 2, 1, 18] };
  const hidden = { ...blankLayer(3), hidden: true, runs: [0, 0, 5, 40] };
  const { buffers, visible } = unpackLayers([bottom, top, hidden]);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => paintAt(visible, i)), [34, 1, 18, 34, 0]);
  assert.equal(buffers[2][4], 40);
  buffers[1][2] = 0;
  assert.equal(paintAt(visible, 2), 34);
  assert.equal(paintAt(unpackLayers([top, bottom]).visible, 1), 34);
  const off = unpackLayers([hidden]).visible;
  assert.equal(paintAt(off, 0), 0);
  assert.deepEqual(flattenedPaint(off), []);
});

test('snímek zachová skryté vrstvy i body mimo výřez, sloučená kresba pro starší editor jen viditelné', () => {
  const edge = LAYER - 1;
  const state = {
    activeLayer: 1,
    layers: [
      { name: 'Sníh', hidden: false, runs: [3, 0, 5, 34, edge, edge, 1, 4] },
      { name: 'Ozdoby', hidden: false, runs: [3, 1, 1, 18, 3, 3, 1, 1] },
      { name: 'Skica', hidden: true, runs: [3, 0, 6, 40] },
    ],
  };
  const snapshot = JSON.stringify(state);
  const { buffers, visible } = unpackLayers(state.layers);
  const paint = flattenedPaint(visible);
  assert.deepEqual(paint, [3, 0, 1, 34, 3, 1, 1, 18, 3, 2, 1, 34, 3, 3, 1, 1, 3, 4, 1, 34, edge, edge, 1, 4]);
  assert.deepEqual(readLayers({ ...JSON.parse(snapshot), paint }), state);
  buffers[1][3 * LAYER + 1] = 34;
  state.layers[1].runs = encodeLayer(buffers[1]).runs;
  assert.deepEqual(flattenedPaint(visible), [3, 0, 3, 34, 3, 3, 1, 1, 3, 4, 1, 34, edge, edge, 1, 4]);
  const restored = readLayers(JSON.parse(snapshot));
  assert.deepEqual(flattenedPaint(unpackLayers(restored.layers).visible), paint);
});
