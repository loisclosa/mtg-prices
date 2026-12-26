// Downloads Card Kingdom's published singles pricelist for local NM price comparison.
// The generated feed is gitignored and must never be copied into the public Pages artifact.
import { mkdir, writeFile } from 'node:fs/promises';

const URL = 'https://api.cardkingdom.com/api/v2/pricelist';
const OUT = process.env.CARDKINGDOM_OUTPUT || 'cardkingdom/prices.json';
const response = await fetch(URL, {
  headers: { 'Accept': 'application/json', 'User-Agent': 'MTG-Peso-Price-Checker/1.0' },
  signal: AbortSignal.timeout(60000)
});
if (!response.ok) throw new Error(`Card Kingdom pricelist failed: HTTP ${response.status}`);
const payload = await response.json();
if (!Array.isArray(payload.data) || payload.data.length === 0) {
  throw new Error('Card Kingdom pricelist returned no singles data.');
}
const listings = [];
for (const row of payload.data) {
  const id = typeof row.scryfall_id === 'string' ? row.scryfall_id : '';
  if (!id) continue;
  const foil = row.is_foil === true || row.is_foil === 'true';
  const cv = row.condition_values || {};
  const nmQty = Number(cv.nm_qty ?? 0);
  const retailQty = Number(row.qty_retail ?? 0);
  const nmPrice = Number(cv.nm_price || 0) || Number(row.price_retail || 0);
  const inStock = nmQty > 0 || (nmQty === 0 && retailQty > 0 && Number(cv.nm_price || 0) <= 0);
  if (!Number.isFinite(nmPrice) || nmPrice <= 0 || !inStock) continue;
  listings.push({
    scryfall_id: id,
    foil,
    price_usd: Math.round(nmPrice * 100) / 100,
    stock: nmQty > 0 ? nmQty : retailQty,
    product_id: row.id,
    sku: row.sku || '',
    url: row.url ? 'https://www.cardkingdom.com/' + String(row.url).replace(/^\\//, '') : ''
  });
}
if (!listings.length) throw new Error('No in-stock NM Card Kingdom printings with Scryfall IDs were found.');
await mkdir('cardkingdom', { recursive: true });
const feed = {
  source: 'Card Kingdom published singles pricelist',
  updated_at: payload.meta?.created_at || new Date().toISOString(),
  fetched_at: new Date().toISOString(),
  listing_count: listings.length,
  listings
};
await writeFile(OUT, JSON.stringify(feed));
console.log(`Saved ${listings.length} in-stock NM printings from Card Kingdom.`);
