// Přesné kreslení po pixelech. Souřadnice začínají vlevo nahoře bodem 0 0.
import { LAYER, line, ellipse } from './paint.js';
import { colorOfByte } from './palette.js';
import { nearestByte } from './convert.js';

export const PLOT_LIMIT = 500000;
const MAX_COORD = 8192;

function ink(token) {
  if (/^\d+$/.test(token) && colorOfByte(Number(token))) return Number(token);
  if (/^#[0-9a-f]{6}$/i.test(token)) {
    const rgb = parseInt(token.slice(1), 16);
    return nearestByte('all', rgb >> 16, (rgb >> 8) & 255, rgb & 255);
  }
  return null;
}

/** Jeden příkaz na řádek. Výsledkem je pole bajtů po řádcích, 0 nechá původní bod na pokoji. */
export function plotDrawing(text, width, height) {
  if (![width, height].every((v) => Number.isInteger(v) && v > 0 && v <= LAYER)) {
    throw new Error('Neplatná velikost plátna.');
  }
  if (typeof text !== 'string' || text.length > PLOT_LIMIT) {
    throw new Error('Kresba může mít nejvýš 500 000 znaků. Rozděl ji na menší části.');
  }
  const pixels = new Uint8Array(width * height);
  let number = 0;
  const fail = (message) => { throw new Error(`Řádek ${number} – ${message}`); };

  // Malý vstup může chtít vybarvit celé plátno tisíckrát. Počítáme i kroky
  // obrysů mimo plátno a práci při hledání a řazení průsečíků mnohoúhelníku.
  let budget = 32 * LAYER * LAYER;
  function spend(n) {
    budget -= n;
    if (budget < 0) fail('Kresba je příliš složitá. Rozděl ji na menší části.');
  }
  let color;
  function dot(x, y) {
    if (x >= 0 && x < width && y >= 0 && y < height) pixels[y * width + x] = color;
  }
  function span(y, left, right) {
    const start = Math.max(0, left), end = Math.min(width, right + 1);
    if (start >= end) return;
    spend(end - start + 1);
    pixels.fill(color, y * width + start, y * width + end);
  }
  function stroke(a, b) {
    spend(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) + 1);
    line(a, b, dot);
  }
  function polygon(points) {
    let top = height, bottom = -1;
    for (const p of points) {
      top = Math.min(top, p.y);
      bottom = Math.max(bottom, p.y);
    }
    // Dvojice průsečíků fungují i na nekonvexní tvary. Vrchol započítáme
    // jen na jednom konci hrany, vodorovné hrany vykreslí obrys.
    const rowCost = points.length * (1 + Math.ceil(Math.log2(points.length)));
    for (let y = Math.max(0, top); y < Math.min(height, bottom); y++) {
      spend(rowCost);
      const xs = [];
      let a = points.at(-1);
      for (const b of points) {
        if ((a.y > y) !== (b.y > y)) xs.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y));
        a = b;
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; i += 2) span(y, Math.ceil(xs[i]), Math.floor(xs[i + 1]));
    }
  }

  for (const row of text.split(/\r\n?|\n/)) {
    number++;
    const command = row.split('//', 1)[0].trim();
    if (!command) continue;
    const [name, token, ...args] = command.split(/\s+/);
    const kind = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (!['bod', 'cara', 'obdelnik', 'elipsa', 'plocha'].includes(kind)) {
      fail('Vyber příkaz bod, čára, obdélník, elipsa nebo plocha.');
    }
    color = ink(token);
    if (!color) fail('Za příkaz napiš číslo barvy 4 až 247 nebo barvu ve tvaru #RRGGBB.');
    const values = args.map((s) => {
      if (!/^[+-]?\d+$/.test(s) || Math.abs(Number(s)) > MAX_COORD) {
        fail(`Použij celá čísla od −${MAX_COORD} do ${MAX_COORD}.`);
      }
      return Number(s);
    });
    const [x, y, w, h] = values;
    if (kind === 'obdelnik') {
      if (values.length !== 4 || w <= 0 || h <= 0) fail('Obdélník potřebuje x, y, kladnou šířku a výšku.');
      for (let py = Math.max(0, y); py < Math.min(height, y + h); py++) span(py, x, x + w - 1);
    } else if (kind === 'elipsa') {
      if (values.length !== 4 || w < 0 || h < 0) fail('Elipsa potřebuje střed x, y a dva nezáporné poloměry.');
      // Stejný obrys jako ruční Kruh. Pro každý řádek stačí znát dosah od středu.
      spend(8 * (w + h + 1));
      const radii = new Int16Array(2 * h + 1);
      ellipse({ x: -w, y: -h }, { x: w, y: h }, (dx, dy) => {
        radii[h + dy] = Math.max(radii[h + dy], Math.abs(dx));
      });
      for (let py = Math.max(0, y - h); py <= Math.min(height - 1, y + h); py++) {
        const rx = radii[h + py - y];
        span(py, x - rx, x + rx);
      }
    } else {
      const required = { bod: 1, cara: 2, plocha: 3 }[kind];
      if (values.length < 2 * required || values.length % 2) {
        fail(`Napiš souřadnice ve dvojicích x y. Nejmenší počet dvojic je ${required}.`);
      }
      const points = [];
      for (let i = 0; i < values.length; i += 2) points.push({ x: values[i], y: values[i + 1] });
      if (kind === 'bod') {
        for (const p of points) dot(p.x, p.y);
      } else {
        for (let i = 1; i < points.length; i++) stroke(points[i - 1], points[i]);
        if (kind === 'plocha') {
          stroke(points.at(-1), points[0]);
          polygon(points);
        }
      }
    }
  }
  return pixels;
}
