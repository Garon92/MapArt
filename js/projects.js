// Rozdělané mapy: každá má v prohlížeči svůj záznam, na úvodní stránce je jejich seznam.
// Seznam drží jen popis a náhled, celé nastavení i s obrázkem leží zvlášť pod klíčem p:<id>.
import * as store from './store.js';

const LIST = 'projects';
const MAX = 20;

let chain = Promise.resolve();
/** Zápisy jdou po sobě, ať si dva souběžné nepřepíšou seznam. */
const serial = (fn) => (chain = chain.then(fn, fn));

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function list() {
  const all = await store.get(LIST);
  return Array.isArray(all) ? all : [];
}

export const load = (id) => store.get(`p:${id}`);

async function put(meta, data, all) {
  await store.set(`p:${meta.id}`, data);
  const rest = all.filter((p) => p.id !== meta.id);
  rest.unshift(meta);
  rest.sort((a, b) => b.updated - a.updated);
  for (const old of rest.splice(MAX)) await store.del(`p:${old.id}`);
  await store.set(LIST, rest);
}

/** Uloží mapu a posune ji v seznamu nahoru. Nejstarší nad limit vypadnou. */
export function save(meta, data) {
  return serial(async () => {
    const all = await list();
    // kopie si nese název mapy, ze které vznikla (podle něj se jí v seznamu ukáže „kopie“)
    const old = all.find((p) => p.id === meta.id);
    await put(old?.copyOf && !('copyOf' in meta) ? { ...meta, copyOf: old.copyOf } : meta, data, all);
  });
}

/** Kopie uložené mapy pod novým id, nahoře v seznamu. Vrátí její popis (null = mapa už není). */
export function duplicate(id, copyId) {
  return serial(async () => {
    const all = await list();
    const meta = all.find((p) => p.id === id);
    const data = await load(id);
    if (!meta || !data) return null;
    const copy = { ...meta, id: copyId, updated: Date.now(), copyOf: meta.title };
    await put(copy, data, all);
    return copy;
  });
}

/** Smaže mapu a vrátí ji, ať jde smazání vrátit přes save(). */
export function remove(id) {
  return serial(async () => {
    const all = await list();
    const meta = all.find((p) => p.id === id);
    const data = await load(id);
    await store.set(LIST, all.filter((p) => p.id !== id));
    await store.del(`p:${id}`);
    return meta && data ? { meta, data } : null;
  });
}
