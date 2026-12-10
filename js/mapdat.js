// Mapy do vlastního světa v Minecraft Java 26.1 a novějším (hra jednoho hráče).
// Hra ukládá mapu do <svět>/data/minecraft/maps/<číslo>.dat jako gzip NBT; hráč ji pak dostane
// příkazem /give s map_id. Stejný zápis jako nástroj, kterým správce dává mapy na server.
import { MAP } from './convert.js';
import { crc32 } from './format.js';

export const DATA_VERSION = 5023; // Minecraft 26.3; jiná 26.x soubor načte stejně (novější ho jen převede)
export const FIRST_ID = 100000; // na taková čísla hra sama nedojde, mapy ve světě se nepřepíšou
export const CENTER = 29_999_936; // střed mapy skoro na okraji světa, do zamčené mapy se nic nepřikreslí
export const CHAT_LIMIT = 256; // delší příkaz do chatu nejde napsat

const enc = new TextEncoder();
const crcOf = (bytes) => parseInt(crc32(bytes), 16);

function concat(parts) {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Obsah souboru mapy před zabalením (NBT): DataVersion a data s barvami, zamčená, bez značek. */
export function mapNbt(colors, dataVersion = DATA_VERSION) {
  if (colors.length !== MAP * MAP) throw new Error('Mapa musí mít 16384 bodů.');
  const parts = [];
  const u8 = (v) => parts.push(Uint8Array.of(v));
  const i32 = (v) => { const b = new Uint8Array(4); new DataView(b.buffer).setInt32(0, v); parts.push(b); };
  const str = (s) => { const b = enc.encode(s); parts.push(Uint8Array.of(b.length >> 8, b.length & 255), b); };
  const tag = (type, name) => { u8(type); str(name); };
  tag(10, '');
  tag(3, 'DataVersion'); i32(dataVersion);
  tag(10, 'data');
  tag(8, 'dimension'); str('minecraft:overworld');
  tag(3, 'xCenter'); i32(CENTER);
  tag(3, 'zCenter'); i32(CENTER);
  tag(1, 'scale'); u8(0);
  tag(1, 'trackingPosition'); u8(0);
  tag(1, 'unlimitedTracking'); u8(0);
  tag(1, 'locked'); u8(1);
  tag(7, 'colors'); i32(colors.length); parts.push(Uint8Array.from(colors));
  u8(0); // konec data
  u8(0); // konec kořene
  return concat(parts);
}

/** gzip bez komprese (deflate po blocích nejvýš 65535 B): hra ho přečte a nepotřebuje to nic z prohlížeče. */
export function gzipStored(data) {
  const parts = [Uint8Array.of(0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255)];
  for (let i = 0; i === 0 || i < data.length; i += 65535) {
    const chunk = data.subarray(i, i + 65535);
    const last = i + 65535 >= data.length ? 1 : 0;
    const n = chunk.length, nn = 0xffff ^ n;
    parts.push(Uint8Array.of(last, n & 255, n >> 8, nn & 255, nn >> 8), chunk);
  }
  const tail = new Uint8Array(8);
  const v = new DataView(tail.buffer);
  v.setUint32(0, crcOf(data), true);
  v.setUint32(4, data.length >>> 0, true);
  parts.push(tail);
  return concat(parts);
}

/** Soubor <číslo>.dat. */
export function mapDat(colors, dataVersion = DATA_VERSION) {
  return gzipStored(mapNbt(colors, dataVersion));
}

/** ZIP bez komprese: [{ name, data }] → bajty souboru. */
export function zipStored(files, when = new Date()) {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = (Math.max(0, when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const local = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crcOf(f.data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(6, 0x0800, true); // jména v UTF-8
    h.setUint16(10, time, true);
    h.setUint16(12, date, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, f.data.length, true);
    h.setUint32(22, f.data.length, true);
    h.setUint16(26, name.length, true);
    local.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(12, time, true);
    c.setUint16(14, date, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, f.data.length, true);
    c.setUint32(24, f.data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + f.data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, size, true);
  e.setUint32(16, offset, true);
  return concat([...local, ...central, new Uint8Array(e.buffer)]);
}

/** Řetězec pro SNBT v uvozovkách; § chat nepustí, tak ho vynechá. */
export function snbtString(text) {
  return `"${text.replace(/§/g, '').replace(/[\\"]/g, (c) => `\\${c}`)}"`;
}

/**
 * Příkaz /give pro jednu mapu s názvem a popiskem jako na serveru. Do chatu se vejde jen 256 znaků:
 * když je delší, zkrátí se nejdřív řádek s dílem (parts: od nejdelší podoby), pak ubývají řádky
 * popisku odspodu, pak řádek s dílem zmizí, nakonec i název.
 * @returns {{ command: string, cut: boolean }}
 */
export function giveCommand(id, { name = '', color = 'gold', lore = [], parts = [] } = {}) {
  const t = (text, c) => `{text:${snbtString(text)},color:${c},italic:false}`;
  const build = (n, own, part) => {
    const lines = [...own.map((s) => t(s, 'gray')), ...(part ? [t(part, 'dark_gray')] : [])];
    const bits = [`map_id=${id}`];
    if (n) bits.push(`custom_name=${t(n, color)}`);
    if (lines.length) bits.push(`lore=[${lines.join(',')}]`);
    return `/give @s filled_map[${bits.join(',')}]`;
  };
  const full = build(name, lore, parts[0]);
  const fits = (c) => c.length <= CHAT_LIMIT;
  const tries = [
    ...parts.map((p) => () => build(name, lore, p)),
    ...lore.map((_, i) => () => build(name, lore.slice(0, lore.length - 1 - i), parts.at(-1))),
    () => build(name, [], ''),
    () => build('', [], ''),
  ];
  let command = full;
  for (const next of tries) {
    if (fits(command)) break;
    command = next();
  }
  return { command, cut: command !== full };
}
