// Validate the locally generated Card Kingdom feed.
import { readFile } from 'node:fs/promises';
const path = process.env.CARDKINGDOM_OUTPUT || 'cardkingdom/prices.json';
const feed = JSON.parse(await readFile(path, 'utf8'));
if (!Array.isArray(feed.listings) || feed.listings.length === 0) {
  throw new Error('Card Kingdom feed contains no listings.');
}
const valid = feed.listings.filter(x =>
  /^[0-9a-f-]{36}$/i.test(x.scryfall_id || '') &&
  typeof x.foil === 'boolean' &&
  Number(x.price_usd) > 0 &&
  Number(x.stock) > 0
);
console.log('Card Kingdom NM listings:', feed.listings.length);
console.log('Valid exact-printing rows:', valid.length);
if (!valid.length) throw new Error('No usable Card Kingdom printing rows found.');
