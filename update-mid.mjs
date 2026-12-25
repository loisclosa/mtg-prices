// Downloads TCGplayer Mid prices for Magic once a day from tcgcsv.com and
// writes small files the price checker can read. Thanks to TCGCSV.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const BASE = process.env.TCG_BASE || 'https://tcgcsv.com';
const OUT = process.env.OUT || 'mid';
const DELAY = Number(process.env.DELAY ?? 150);
const SIZE = 5000; // product IDs per file; index.html uses the same number
const wait = ms => new Promise(r => setTimeout(r, ms));

async function get(path, json = true) {
  for (let tries = 1; ; tries++) {
    try {
      const r = await fetch(BASE + path, { headers: { 'User-Agent': 'MtgPesoPriceChecker/1.0' }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return json ? await r.json() : (await r.text()).trim();
    } catch (e) {
      if (tries === 3) throw new Error(`${path}: ${e.message}`);
      await wait(DELAY * 20 * tries);
    }
  }
}

const updated = await get('/last-updated.txt', false);
const old = await readFile(`${OUT}/meta.json`, 'utf8').then(JSON.parse).catch(() => null);
if (old?.updated === updated) {
  console.log('Already up to date:', updated);
  process.exit(0);
}

const groups = (await get('/tcgplayer/1/groups')).results;
const files = {};
let prices = 0;
const failed = [];
for (const g of groups) {
  await wait(DELAY);
  try {
    for (const p of (await get(`/tcgplayer/1/${g.groupId}/prices`)).results) {
      if (!(p.midPrice > 0)) continue;
      const file = (files[Math.floor(p.productId / SIZE)] ??= {});
      (file[p.productId] ??= [null, null])[p.subTypeName === 'Foil' ? 1 : 0] = p.midPrice;
      prices++;
    }
  } catch (e) {
    failed.push(g.name);
    console.warn('Skipped', g.name, e.message);
  }
}
// Stop here if the download looks broken, so the last good prices stay online.
if (!prices || failed.length > groups.length * 0.05) throw new Error(`Too many sets failed (${failed.length} of ${groups.length})`);

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const [n, data] of Object.entries(files)) await writeFile(`${OUT}/${n}.json`, JSON.stringify(data));
await writeFile(`${OUT}/meta.json`, JSON.stringify({ updated, prices, failed }));
console.log(`Saved ${prices} prices from ${groups.length - failed.length} sets`);
