// npm install --no-save --package-lock=false playwright
// Při spuštěném npm start: node tests/tabs.mjs (adresu lze změnit přes BASE).
// Vyžaduje Chrome. Každý běh má vlastní dočasný profil se dvěma kartami.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.BASE || 'http://127.0.0.1:4174/';

async function openImage(page, name, color) {
  const url = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 16, 16);
    return canvas.toDataURL();
  }, color);
  const buffer = Buffer.from(url.split(',')[1], 'base64');
  await page.locator('#file-image').setInputFiles({ name, mimeType: 'image/png', buffer });
  await page.locator('#viewer').waitFor();
  return { name, url };
}

async function rename(page, name) {
  if (!await page.locator('#item-section').evaluate((el) => el.open)) await page.locator('#item-section summary').click();
  await page.locator('#item-name').fill(name);
}

async function checkEditor(page, name, source) {
  await page.locator('#viewer').waitFor();
  assert.equal(await page.locator('#item-name').inputValue(), name);
  assert.equal(await page.locator('#source-name').textContent(), source.name);
}

// Čekáme na dokončený zápis, ne na uplynutí konkrétního intervalu automatického ukládání.
async function saved(page, expected) {
  const entries = await page.evaluate(async (names) => {
    const { list, load } = await import('./js/projects.js');
    const deadline = performance.now() + 10000;
    let all = await list();
    while (!names.every((name) => all.some((p) => p.title === name))) {
      if (performance.now() > deadline) throw new Error(`Čekám na ${names}, uloženo: ${all.map((p) => p.title)}`);
      await new Promise(requestAnimationFrame);
      all = await list();
    }
    return Promise.all(all.map(async ({ id, title }) => [title, { id, data: await load(id) }]));
  }, Object.keys(expected));
  assert.equal(entries.length, Object.keys(expected).length);
  assert.equal(new Set(entries.map(([, p]) => p.id)).size, entries.length);
  const records = Object.fromEntries(entries);
  for (const [title, source] of Object.entries(expected)) {
    const { data } = records[title];
    assert.equal(JSON.parse(data.state).item.name, title);
    assert.deepEqual(data.source, source);
  }
  return records;
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const ctx = await browser.newContext();
  const pages = await Promise.all([ctx.newPage(), ctx.newPage()]);
  const [a, b] = pages;
  await Promise.all(pages.map((page) => page.goto(base)));
  const [red, blue] = await Promise.all([openImage(a, 'A.png', 'red'), openImage(b, 'B.png', 'blue')]);
  await Promise.all([rename(a, 'A1'), rename(b, 'B1')]);
  const first = await saved(a, { A1: red, B1: blue });
  await rename(a, 'A2');
  const edited = await saved(a, { A2: red, B1: blue });
  assert.equal(edited.A2.id, first.A1.id);
  assert.deepEqual(edited.B1, first.B1);

  await Promise.all(pages.map((page) => page.reload()));
  await Promise.all([checkEditor(a, 'A2', red), checkEditor(b, 'B1', blue)]);
  await Promise.all(pages.map(async (page) => {
    await page.locator('#new-btn').click();
    await page.locator('.recent-open').filter({ hasText: 'A2' }).click();
    await checkEditor(page, 'A2', red);
  }));
  assert.deepEqual(await saved(a, { A2: red, B1: blue }), edited);

  // Obě karty teď vycházejí ze stejné verze. Změny jedné nesmí přepsat tu druhou.
  await Promise.all([rename(a, 'A3'), rename(b, 'A4')]);
  const fork = await saved(a, { A3: red, A4: red, B1: blue });
  assert.deepEqual(fork.B1, first.B1);
  assert.ok([fork.A3.id, fork.A4.id].includes(first.A1.id));
  await Promise.all(pages.map((page) => page.reload()));
  await Promise.all([checkEditor(a, 'A3', red), checkEditor(b, 'A4', red)]);

  // Stará verze mohla pod ID jedné mapy uložit stav jiné. Migrace nesmí přepsat ani jednu.
  await a.evaluate(async ({ A3, B1 }) => {
    const store = await import('./js/store.js');
    await store.set('projectId', B1.id);
    await store.set('source', B1.data.source);
    await store.set('state', JSON.parse(A3.data.state));
  }, fork);
  const c = await ctx.newPage();
  await c.goto(base);
  await checkEditor(c, 'B1', blue);
  await c.locator('#new-btn').click();
  await c.locator('#drop').waitFor();
  const migrated = await c.evaluate(async () => {
    const { list, load } = await import('./js/projects.js');
    return Promise.all((await list()).map(async ({ id }) => ({ id, data: await load(id) })));
  });
  assert.equal(migrated.length, 4);
  for (const before of Object.values(fork)) {
    assert.deepEqual(migrated.find((p) => p.id === before.id), before);
  }
  await c.reload();
  await c.locator('#drop').waitFor();
  await c.locator('.recent-open').first().waitFor();
  assert.equal(await c.locator('.recent-open').count(), 4);
  console.log('OK: dvě mapy, obnovení karet, návrat na úvod, dvě úpravy téže mapy a migrace.');
} finally {
  await browser.close();
}
