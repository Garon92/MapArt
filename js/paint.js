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
 * Body elipsy vepsané do obdélníku s rohy a a b (A. Zingl: A Rasterizing Algorithm for Drawing Curves).
 * Vyjde souměrná a souvislá a dotkne se všech čtyř stran obdélníku, i u sudých rozměrů a tenkých tvarů.
 */
export function ellipse(a, b, plot) {
  let x0 = a.x, y0 = a.y, x1 = b.x, y1 = b.y;
  let rx = Math.abs(x1 - x0), ry = Math.abs(y1 - y0), odd = ry & 1;
  let dx = 4 * (1 - rx) * ry * ry, dy = 4 * (odd + 1) * rx * rx;
  let err = dx + dy + odd * rx * rx;
  if (x0 > x1) { x0 = x1; x1 += rx; }
  if (y0 > y1) y0 = y1;
  y0 += (ry + 1) >> 1;
  y1 = y0 - odd;
  const ax = 8 * rx * rx, by = 8 * ry * ry;
  do {
    plot(x1, y0); plot(x0, y0); plot(x0, y1); plot(x1, y1);
    const e2 = 2 * err;
    if (e2 <= dy) { y0++; y1--; err += dy += ax; }
    if (e2 >= dx || 2 * err > dy) { x0++; x1--; err += dx += by; }
  } while (x0 <= x1);
  while (y0 - y1 <= ry) { // úzká elipsa skončí dřív: dokreslit špičky
    plot(x0 - 1, y0); plot(x1 + 1, y0++);
    plot(x0 - 1, y1); plot(x1 + 1, y1--);
  }
}

/** Obvod obdélníku s rohy a a b, každý bod jednou. */
export function rectOutline(a, b, plot) {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  for (let x = x0; x <= x1; x++) { plot(x, y0); if (y1 > y0) plot(x, y1); }
  for (let y = y0 + 1; y < y1; y++) { plot(x0, y); if (x1 > x0) plot(x1, y); }
}

/** Shift u tvaru: čára vodorovně, svisle nebo úhlopříčně, obdélník a kruh do čtverce. Vrací nový konec. */
export function constrain(kind, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (kind === 'line') {
    if (Math.abs(dx) > 2 * Math.abs(dy)) return { x: b.x, y: a.y };
    if (Math.abs(dy) > 2 * Math.abs(dx)) return { x: a.x, y: b.y };
  }
  const s = Math.max(Math.abs(dx), Math.abs(dy));
  return { x: a.x + (dx < 0 ? -s : s), y: a.y + (dy < 0 ? -s : s) };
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
