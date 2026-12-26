// Convert a manually downloaded Card Kingdom pricelist into the local NM-only feed.
// Input: cardkingdom/pricelist.json (downloaded by the user in a browser).
// Output: cardkingdom/prices.json (gitignored; never publish).
import { readFile, writeFile } from 'node:fs/promises';

const INPUT = process.env.CARDKINGDOM_INPUT || 'cardkingdom/pricelist.json';
const OUT = process.env.CARDKINGDOM_OUTPUT || 'cardkingdom/prices.json';

let payload;
try {
  payload = JSON.parse(await readFile(INPUT, 'utf8'));
} catch (error) {
  throw new Error(`Could not read ${INPUT}. Download Card Kingdom's JSON pricelist into the cardkingdom folder first. ${error.message}`);
}
if (!Array.isArray(payload.data) || payload.data.length === 0) {
  throw new Error('Card Kingdom JSON does not contain a non-empty data array.');
}

const parseFoil = value => {
  if (typeof value === 'boolean') return value;
  return String(value ?? '').trim().replace(/^\\+/, '').toLowerCase() === 'true';
};

const listings = [];
let skippedNoId = 0, skippedNoStockOrPrice = 0;
for (const row of payload.data) {
  const id = typeof row.scryfall_id === 'string' ? row.scryfall_id : '';
  if (!id) { skippedNoId++; continue; }
  const foil = parseFoil(row.is_foil);
  const cv = row.condition_values || {};
  const nmQty = Number(cv.nm_qty ?? 0);
  const nmPrice = Number(cv.nm_price ?? 0);
  // NM means NM stock specifically; never substitute another condition or generic retail price.
  if (!Number.isFinite(nmPrice) || nmPrice <= 0 || !Number.isFinite(nmQty) || nmQty <= 0) {
    skippedNoStockOrPrice++;
    continue;
  }
  listings.push({
    scryfall_id: id,
    foil,
    price_usd: Math.round(nmPrice * 100) / 100,
    stock: nmQty,
    product_id: row.id,
    sku: row.sku || '',
    url: row.url ? 'https://www.cardkingdom.com/' + String(row.url).replace(/^\//, '') : ''
  });
}
if (!listings.length) throw new Error('No in-stock NM Card Kingdom printings with Scryfall IDs were found.');
const feed = {
  source: 'Card Kingdom browser-downloaded singles pricelist',
  updated_at: payload.meta?.created_at || null,
  imported_at: new Date().toISOString(),
  listing_count: listings.length,
  skipped_no_scryfall_id: skippedNoId,
  skipped_no_nm_stock_or_price: skippedNoStockOrPrice,
  listings
};
await writeFile(OUT, JSON.stringify(feed));
console.log(`Imported ${listings.length} in-stock NM printings from Card Kingdom.`);
console.log(`Skipped ${skippedNoId} rows without Scryfall IDs and ${skippedNoStockOrPrice} rows without NM stock/price.`);
