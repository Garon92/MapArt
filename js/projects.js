// Rozdělané mapy: každá má v prohlížeči svůj záznam, na úvodní stránce je jejich seznam.
// Seznam drží jen popis a náhled, celé nastavení i s obrázkem leží zvlášť pod klíčem p:<id>.
import * as store from './store.js';

const LIST = 'projects';
const MAX = 40;

let chain = Promise.resolve();
/** Zápisy jdou po sobě, ať si dva souběžné nepřepíšou seznam. */
const serial = (fn) => (chain = chain.then(fn, fn));

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function list() {
  const all = await store.get(LIST);
  return Array.isArray(all) ? all : [];
}

export const load = (id) => store.get(`p:${id}`);

/** Zapíše mapu i seznam; false = úložiště zápis nevzalo (plné, anonymní okno) a seznam zůstal, jak byl. */
async function put(meta, data, all) {
  if (!(await store.set(`p:${meta.id}`, data))) return false;
  const rest = all.filter((p) => p.id !== meta.id);
  rest.unshift(meta);
  rest.sort((a, b) => b.updated - a.updated);
  for (const old of rest.splice(MAX)) await store.del(`p:${old.id}`);
  return store.set(LIST, rest);
}

/** Uloží mapu a posune ji v seznamu nahoru. Nejstarší nad limit vypadnou. Vrátí, jestli se zápis povedl. */
export function save(meta, data) {
  return serial(async () => {
    const all = await list();
    // kopie si nese název mapy, ze které vznikla (podle něj se jí v seznamu ukáže „kopie“)
    const old = all.find((p) => p.id === meta.id);
    return put(old?.copyOf && !('copyOf' in meta) ? { ...meta, copyOf: old.copyOf } : meta, data, all);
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
    return (await put(copy, data, all)) ? copy : null;
  });
}

const sameData = (a, b) => a.state === b.state && (a.source?.url ?? null) === (b.source?.url ?? null);

/**
 * Obnova ze zálohy: mapy, které v seznamu ještě nejsou, nejnovější první a jen do volných míst,
 * ať obnova nevytlačí žádnou mapu, co tu už je. Mapa se stejným obsahem (i kopie) se přeskočí,
 * jiná verze mapy, která tu je, přibude jako kopie. Vrátí počty { added, same, full, failed }.
 */
export function importMany(items) {
  return serial(async () => {
    let all = await list();
    const out = { added: 0, same: 0, full: 0, failed: 0 };
    for (const it of [...items].sort((a, b) => b.meta.updated - a.meta.updated)) {
      // porovnává se obsah, ne čas uložení: otevřená a zavřená mapa se uloží znovu, i když se nezměnila
      let same = false;
      for (const p of all.filter((p) => p.id === it.meta.id || p.title === it.meta.title)) {
        const d = await load(p.id);
        if (d && sameData(d, it.data)) { same = true; break; }
      }
      if (same) { out.same++; continue; }
      if (all.length >= MAX) { out.full++; continue; }
      const meta = all.some((p) => p.id === it.meta.id) ? { ...it.meta, id: newId(), copyOf: it.meta.title } : it.meta;
      if (await put(meta, it.data, all)) { out.added++; all = await list(); } else out.failed++;
    }
    return out;
  });
}

export const LIMIT = MAX;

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
