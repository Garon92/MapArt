// Rozdělaná práce v prohlížeči (IndexedDB, obrázky jsou na localStorage moc velké).
// Když úložiště nejde (anonymní okno), aplikace funguje dál, jen si nic nepamatuje.
const DB = 'mapart';
const STORE = 'kv';
let opening = null;

function db() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    opening.catch(() => { opening = null; });
  }
  return opening;
}

function run(mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export const get = (key) => run('readonly', (s) => s.get(key)).catch(() => undefined);
export const set = (key, value) => run('readwrite', (s) => s.put(value, key)).catch(() => undefined);
export const del = (key) => run('readwrite', (s) => s.delete(key)).catch(() => undefined);
