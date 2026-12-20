// Rozdělaná práce v prohlížeči (IndexedDB, obrázky jsou na localStorage moc velké).
// Když úložiště nejde (anonymní okno, plný disk), aplikace funguje dál, jen si nic nepamatuje:
// zápis vrátí false a aplikace na to jednou upozorní.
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

function read(s, key) {
  return new Promise((resolve, reject) => {
    const req = s.get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Jedna transakce i pro čtení před zápisem. Uvnitř fn lze čekat jen na její vlastní get(). */
async function run(mode, fn) {
  const d = await db();
  const tx = d.transaction(STORE, mode);
  const s = tx.objectStore(STORE);
  const done = new Promise((resolve) => {
    tx.oncomplete = () => resolve(true);
    tx.onabort = () => resolve(false);
  });
  let result;
  try {
    result = await fn({
      get: (key) => read(s, key),
      set: (key, value) => { s.put(value, key); },
      del: (key) => { s.delete(key); },
    });
  } catch (err) {
    // I při synchronní chybě (třeba nepřenosná hodnota) zrušit předchozí zápisy.
    try { tx.abort(); } catch { /* transakce už skončila */ }
    throw err;
  }
  if (!(await done)) throw tx.error;
  return result;
}

export const update = (fn) => run('readwrite', fn);
export const get = (key) => run('readonly', (s) => s.get(key)).catch(() => undefined);
export const set = (key, value) => update((s) => s.set(key, value)).then(() => true, () => false);
export const del = (key) => update((s) => s.del(key)).then(() => true, () => false);
