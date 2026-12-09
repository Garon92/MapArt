// Ruční úpravy bodů: vrstva nad hotovým obrázkem. Čisté funkce bez DOMu, takže je pouštějí i testy v Node.
// Vrstva má vždy 1024 × 1024 bodů (8 × 8 map), ať úpravy přežijí změnu počtu map.
// Hodnota bodu: 0 = bez úpravy, 1 = průhledný, jinak bajt barvy mapy.

export const LAYER = 1024;

/** Vrstva -> běhy [y, x, délka, hodnota, …] po řádcích. Vrací i počet upravených bodů. */
export function encodeLayer(layer, size = LAYER) {
  const runs = [];
  let count = 0;
  for (let y = 0; y < size; y++) {
    const row = y * size;
    for (let x = 0; x < size;) {
      const v = layer[row + x];
      if (!v) { x++; continue; }
      let e = x + 1;
      while (e < size && layer[row + e] === v) e++;
      runs.push(y, x, e - x, v);
      count += e - x;
      x = e;
    }
  }
  return { runs, count };
}

/** Běhy -> vrstva (předchozí obsah smaže). Vrací počet upravených bodů. */
export function decodeLayer(layer, runs, size = LAYER) {
  layer.fill(0);
  let count = 0;
  for (let i = 0; i + 3 < runs.length; i += 4) {
    const start = runs[i] * size + runs[i + 1];
    layer.fill(runs[i + 3], start, start + runs[i + 2]);
    count += runs[i + 2];
  }
  return count;
}

/** Body úsečky z a do b včetně konců (Bresenham), ať rychlý tah nenechá mezery. */
export function line(a, b, plot) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - x), dy = -Math.abs(b.y - y);
  const sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    plot(x, y);
    if (x === b.x && y === b.y) return;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/**
 * Souvislá plocha stejné barvy kolem bodu x, y (sousedé nahoře, dole, vlevo, vpravo).
 * @returns {Int32Array} indexy bodů v obrázku šířky W
 */
export function region(bytes, W, H, x, y) {
  const target = bytes[y * W + x];
  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  const out = new Int32Array(W * H);
  let sp = 0, n = 0;
  stack[sp++] = y * W + x;
  seen[y * W + x] = 1;
  while (sp) {
    const i = stack[--sp];
    out[n++] = i;
    const px = i % W;
    if (px > 0 && !seen[i - 1] && bytes[i - 1] === target) { seen[i - 1] = 1; stack[sp++] = i - 1; }
    if (px < W - 1 && !seen[i + 1] && bytes[i + 1] === target) { seen[i + 1] = 1; stack[sp++] = i + 1; }
    if (i >= W && !seen[i - W] && bytes[i - W] === target) { seen[i - W] = 1; stack[sp++] = i - W; }
    if (i + W < W * H && !seen[i + W] && bytes[i + W] === target) { seen[i + W] = 1; stack[sp++] = i + W; }
  }
  return out.subarray(0, n);
}
