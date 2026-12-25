// Fail the workflow if the feed has no exact-printing data usable by the calculator.
import { readFile } from 'node:fs/promises';

const path = process.env.HARERUYA_OUTPUT || 'hareruya/prices.json';
const feed = JSON.parse(await readFile(path, 'utf8'));
if (!Array.isArray(feed.listings) || feed.listings.length === 0) {
  throw new Error('Hareruya feed contains no listings.');
}

const complete = feed.listings.filter(row =>
  row.card_name &&
  row.set_code &&
  row.collector_number &&
  row.metadata_status === 'exact' &&
  row.language === 'EN' &&
  typeof row.foil === 'boolean' &&
  row.condition &&
  Number(row.price_jpy) > 0 &&
  Number(row.stock) > 0
);

console.log('Hareruya listings:', feed.listings.length);
console.log('Rows with exact-printing metadata:', complete.length);
console.log('Rows missing verified set/collector metadata:', feed.listings.length - complete.length);
const unresolved = feed.listings.filter(row => row.metadata_status !== 'exact');
console.log('Rows needing identifier review:', unresolved.length);
console.log('Unresolved identifier samples:', JSON.stringify(unresolved.slice(0, 12).map(row => ({card_name: row.card_name, product_name_en: row.product_name_en, product_id: row.product_id, hareruya_identifier: row.hareruya_identifier, set_name: row.set_name, foil: row.foil})), null, 2));
console.log('Sample exact rows:', JSON.stringify(complete.slice(0, 5), null, 2));

if (complete.length === 0) {
  throw new Error('No rows contain the set code and collector number required for exact Scryfall printing matches.');
}
