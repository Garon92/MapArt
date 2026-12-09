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

/** Uloží mapu a posune ji v seznamu nahoru. Nejstarší nad limit vypadnou. */
export function save(meta, data) {
  return serial(async () => {
    await store.set(`p:${meta.id}`, data);
    const all = (await list()).filter((p) => p.id !== meta.id);
    all.unshift(meta);
    all.sort((a, b) => b.updated - a.updated);
    for (const old of all.splice(MAX)) await store.del(`p:${old.id}`);
    await store.set(LIST, all);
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
