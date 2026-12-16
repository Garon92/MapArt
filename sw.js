// MapArt bez internetu. Služba na pozadí si pamatuje soubory aplikace a když síť nejde,
// otevře se uložená kopie. S internetem jde všechno ze sítě jako bez ní (nejnovější verze a kontrola
// verze v index.html fungují dál); uložená kopie přijde na řadu, jen když síť selže. Čekat na pomalou
// síť jen chvíli by šlo, ale pak by se mohla smíchat stará stránka s novými skripty.

const CACHE = 'mapart-v1';
const CORE = [
  './',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/covers.js',
  'js/templates.js',
  'js/landscapes.js',
  'js/signs.js',
  'js/settings.js',
  'js/convert.js',
  'js/format.js',
  'js/mapdat.js',
  'js/structure.js',
  'js/paint.js',
  'js/plot.js',
  'js/layers.js',
  'js/palette.js',
  'js/pixelfont.js',
  'js/projects.js',
  'js/qr.js',
  'js/skin.js',
  'js/sample.js',
  'js/stickers.js',
  'js/store.js',
  'js/worker.js',
  'fonts/figtree-latin-wght-normal.woff2',
  'fonts/figtree-latin-ext-wght-normal.woff2',
  'fonts/fraunces-latin-wght-normal.woff2',
  'fonts/fraunces-latin-ext-wght-normal.woff2',
  'assets/icon.svg',
  'assets/map.svg',
  'assets/landscape.webp',
  'assets/player.svg',
  'assets/collage.svg',
  'assets/pencil.svg',
  'assets/sign.svg',
  'assets/icon-180.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
];

const scope = () => new URL(self.registration.scope);
/** Klíč v úložišti: adresa bez ?…, stránka (index.html i s parametry) vždy jako kořen aplikace. */
function keyOf(url, navigate) {
  const u = new URL(url);
  if (navigate || u.pathname === `${scope().pathname}index.html`) return scope().href;
  return u.origin + u.pathname;
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // po jednom: když jeden soubor nejde stáhnout, ostatní se uloží i tak (a doplní se při dalším načtení)
    await Promise.all(CORE.map(async (path) => {
      try {
        const url = new URL(path, self.registration.scope).href;
        const r = await fetch(url, { cache: 'no-cache' });
        if (r.ok) await cache.put(keyOf(url, false), r);
      } catch { /* bez sítě se nic neuloží, zkusí se to příště */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // obrázky z jiných stránek a cokoli mimo aplikaci jde rovnou do sítě, bez ukládání
  if (url.origin !== location.origin || !url.pathname.startsWith(scope().pathname)) return;
  const navigate = req.mode === 'navigate';
  // jiná stránka na stejném webu (mimo index) se neukládá
  if (navigate && url.pathname !== scope().pathname && url.pathname !== `${scope().pathname}index.html`) return;
  e.respondWith(networkFirst(e, req, keyOf(req.url, navigate)));
});

async function networkFirst(e, req, key) {
  try {
    const r = await fetch(req);
    if (r.ok && r.type === 'basic') {
      const copy = r.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {}));
    }
    return r;
  } catch (err) {
    const hit = await caches.match(key);
    if (hit) return hit;
    throw err; // nic uloženého: stejná chyba sítě jako bez téhle služby
  }
}
