// Pořadí v souboru je odspodu. První neprázdný bod shora má přednost,
// včetně hodnoty 1 (díra skrz všechny vrstvy i podklad).
import { LAYER, decodeLayer, encodeLayer } from './paint.js';
import { colorOfByte } from './palette.js';

export const MAX_LAYERS = 12;
export const blankLayer = (n = 1) => ({ name: `Vrstva ${n}`, hidden: false, runs: [] });

function safeRuns(raw) {
  if (!Array.isArray(raw) || raw.length % 4) return [];
  let left = LAYER * LAYER;
  const out = [];
  for (let i = 0; i < raw.length && left; i += 4) {
    const y = raw[i], x = raw[i + 1], len = raw[i + 2], v = raw[i + 3];
    if (![y, x, len, v].every(Number.isInteger)) continue;
    if (y < 0 || y >= LAYER || x < 0 || len < 1 || x + len > LAYER || len > left) continue;
    if (v !== 1 && !colorOfByte(v)) continue;
    out.push(y, x, len, v);
    left -= len;
  }
  return out;
}

export function readLayers({ layers, activeLayer, paint }) {
  const valid = Array.isArray(layers) && layers.length && layers.length <= MAX_LAYERS &&
    layers.every((layer) => Array.isArray(layer?.runs));
  if (!valid) return { layers: [{ ...blankLayer(), runs: safeRuns(paint) }], activeLayer: 0 };
  return {
    layers: layers.map((l, i) => ({
      name: String(l.name ?? '').trim().slice(0, 40) || blankLayer(i + 1).name,
      hidden: l.hidden === true,
      runs: safeRuns(l.runs),
    })),
    activeLayer: Number.isInteger(activeLayer) && activeLayer >= 0 && activeLayer < layers.length ? activeLayer : layers.length - 1,
  };
}

export function unpackLayers(layers) {
  const buffers = layers.map(({ runs }) => {
    const a = new Uint8Array(LAYER * LAYER);
    decodeLayer(a, runs);
    return a;
  });
  const visible = buffers.filter((_, i) => !layers[i].hidden).reverse();
  return { buffers, visible };
}

export function paintAt(visible, i) {
  for (let k = 0; k < visible.length; k++) if (visible[k][i]) return visible[k][i];
  return 0;
}

// Pro starší editory uložíme navíc jednu sloučenou kresbu.
export function flattenedPaint(visible) {
  if (!visible.length) return [];
  const buffer = new Uint8Array(LAYER * LAYER);
  for (let i = 0; i < buffer.length; i++) buffer[i] = paintAt(visible, i);
  return encodeLayer(buffer).runs;
}
