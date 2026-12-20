// Rozdělané mapy: každá má v prohlížeči svůj záznam, na úvodní stránce je jejich seznam.
// Seznam drží jen popis a náhled, celé nastavení i s obrázkem leží zvlášť pod klíčem p:<id>.
import * as store from './store.js';

const LIST = 'projects';
const MAX = 40;
const key = (id) => `p:${id}`;

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function list() {
  const all = await store.get(LIST);
  return Array.isArray(all) ? all : [];
}

export const load = (id) => store.get(key(id));

// IndexedDB řadí zápisy i mezi kartami. Seznam se musí načíst v téže transakci jako zápis mapy.
function edit(fn) {
  return store.update(async (tx) => {
    const all = await tx.get(LIST);
    return fn(tx, Array.isArray(all) ? all : []);
  });
}

function put(tx, meta, data, all) {
  // Kopie si nese původní název, podle něj se jí v seznamu ukáže „kopie“.
  const old = all.find((p) => p.id === meta.id);
  if (old?.copyOf && !('copyOf' in meta)) meta = { ...meta, copyOf: old.copyOf };
  const rest = all.filter((p) => p.id !== meta.id);
  rest.unshift(meta);
  rest.sort((a, b) => b.updated - a.updated);
  tx.set(key(meta.id), data);
  for (const p of rest.splice(MAX)) tx.del(key(p.id));
  tx.set(LIST, rest);
  return true;
}

/** Uloží mapu a posune ji v seznamu nahoru. Nejstarší nad limit vypadnou. Vrátí, jestli se zápis povedl. */
export function save(meta, data) {
  return edit((tx, all) => put(tx, meta, data, all)).catch(() => false);
}

const sameData = (a, b) => a.state === b.state && (a.source?.url ?? null) === (b.source?.url ?? null);
export const sameVersion = (a, b) => a && b ? sameData(a, b) && a.source?.name === b.source?.name : !a && !b;

/** Jednorázový přechod ze společného konceptu všech karet. Nikdy jím nepřepisujeme p:<id>. */
export function legacyTab() {
  return store.update(async (tx) => {
    const state = await tx.get('state');
    if (!state || typeof state !== 'object') return null;
    const source = await tx.get('source') ?? null;
    const id = await tx.get('projectId');
    const data = { state: JSON.stringify(state), source };
    const archived = typeof id === 'string' ? await tx.get(key(id)) : null;
    let resume = id;
    if (!sameVersion(archived, data)) {
      // I před ukončením staré verze mohl být archiv o krok pozadu. Odlišný obsah zachovat zvlášť.
      const all = await tx.get(LIST) ?? [];
      if (all.length >= MAX) return archived ? { id } : null;
      resume = newId();
      const title = String(state.item?.name || source?.name || 'Rozpracovaná mapa').slice(0, 40);
      put(tx, { id: resume, title, columns: state.columns, rows: state.rows, updated: Date.now(), thumb: null }, data, all);
    }
    tx.del('state');
    tx.del('source');
    tx.del('projectId');
    // Pokud se staré klíče rozcházejí, otevřít přednostně celý záznam z archivu.
    return { id: archived ? id : resume };
  }).catch(() => null);
}

/** Vrátí ID uložené verze, při chybě false. Při souběhu vznikne ve stejné transakci kopie. */
export function saveIfCurrent(meta, data, expected) {
  return edit(async (tx, all) => {
    const current = await tx.get(key(meta.id));
    if (sameVersion(current, data)) return meta.id;
    if (!sameVersion(current, expected)) {
      // V jiné kartě ji změnili nebo smazali. Automatická kopie nesmí vytlačit jinou mapu.
      if (all.length >= MAX) return false;
      meta = { ...meta, id: newId(), copyOf: meta.title };
    }
    put(tx, meta, data, all);
    return meta.id;
  }).catch(() => false);
}

/** Pomalý převod obrázku může doběhnout až po uložení. Doplní jen chybějící náhled téže verze. */
export function fillThumb(id, data, thumb) {
  return edit(async (tx, all) => {
    const meta = all.find((p) => p.id === id);
    if (!meta || meta.thumb || !sameVersion(await tx.get(key(id)), data)) return;
    meta.thumb = thumb;
    tx.set(LIST, all);
  }).catch(() => {}); // samotná mapa už je bezpečně uložená
}

/** Kopie uložené mapy pod novým id, nahoře v seznamu. Vrátí její popis (null = mapa už není). */
export function duplicate(id, copyId) {
  return edit(async (tx, all) => {
    const meta = all.find((p) => p.id === id);
    if (!meta || all.some((p) => p.id === copyId)) return null;
    const data = await tx.get(key(id));
    if (!data) return null;
    const copy = { ...meta, id: copyId, updated: Date.now(), copyOf: meta.title };
    put(tx, copy, data, all);
    return copy;
  }).catch(() => null);
}

/**
 * Obnova ze zálohy: mapy, které v seznamu ještě nejsou, nejnovější první a jen do volných míst,
 * ať obnova nevytlačí žádnou mapu, co tu už je. Mapa se stejným obsahem (i kopie) se přeskočí,
 * jiná verze mapy, která tu je, přibude jako kopie. Vrátí počty { added, same, full, failed }.
 */
export async function importMany(items) {
  const out = { added: 0, same: 0, full: 0, failed: 0 };
  for (const it of [...items].sort((a, b) => b.meta.updated - a.meta.updated)) {
    // Každá mapa má vlastní transakci, aby chyba jedné nezrušila předchozí.
    const status = await edit(async (tx, all) => {
      for (const p of all.filter((p) => p.id === it.meta.id || p.title === it.meta.title)) {
        const d = await tx.get(key(p.id));
        if (d && sameData(d, it.data)) return 'same';
      }
      if (all.length >= MAX) return 'full';
      // Ze starší verze může zbýt i mapa, kterou dvě karty vynechaly ze seznamu.
      const taken = all.some((p) => p.id === it.meta.id) || await tx.get(key(it.meta.id));
      const meta = taken ? { ...it.meta, id: newId(), copyOf: it.meta.title } : it.meta;
      put(tx, meta, it.data, all);
      return 'added';
    }).catch(() => 'failed');
    out[status]++;
  }
  return out;
}

export const LIMIT = MAX;

/** Smaže mapu a vrátí ji pro případné vrácení. S expected smaže jen dosud nezměněnou mapu. */
export function remove(id, expected) {
  return edit(async (tx, all) => {
    const meta = all.find((p) => p.id === id);
    const data = await tx.get(key(id));
    if (expected !== undefined && !sameVersion(data, expected)) return null;
    tx.set(LIST, all.filter((p) => p.id !== id));
    tx.del(key(id));
    return meta && data ? { meta, data } : null;
  }).catch(() => null);
}
