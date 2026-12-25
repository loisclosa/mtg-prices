// Daily Hareruya listing scraper.
// Uses Playwright to open Hareruya's own English search page, capture its
// public JSON search response, and ask the site's lazy-listing endpoint for
// the per-condition price/stock rows shown by the storefront.
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const SEARCH_URL = 'https://www.hareruyamtg.com/en/products/search';
const LAZY_URL = 'https://www.hareruyamtg.com/en/products/search/unisearch/lazy';
const WATCHLIST = process.env.HARERUYA_WATCHLIST || 'hareruya/watchlist.txt';
const OUTPUT = process.env.HARERUYA_OUTPUT || 'hareruya/prices.json';
const MAX_CARDS = Number(process.env.HARERUYA_MAX_CARDS || 100);
const MAX_LISTINGS = Number(process.env.HARERUYA_MAX_LISTINGS || 100);
const DELAY_MS = Number(process.env.HARERUYA_DELAY_MS || 1800);
const BATCH_SIZE = 15;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const normalize = value => String(value || '')
  .normalize('NFKC')
  .toLowerCase()
  .replace(/[’‘\`´]/g, "'")
  .replace(/\s+/g, ' ')
  .trim();

const readWatchlist = async () => (await readFile(WATCHLIST, 'utf8'))
  .split(/\r?\n/)
  .map(line => line.trim())
  .filter(line => line && !line.startsWith('#'))
  .slice(0, MAX_CARDS);

function getDocs(payload) {
  return payload?.response?.docs
    || payload?.data?.response?.docs
    || payload?.docs
    || payload?.data?.docs
    || [];
}

function parseSetAndNumber(productNameEn) {
  const title = String(productNameEn || '');
  const collector = title.match(/^\s*\(([^)]+)\)/)?.[1]?.trim() || '';
  const set = title.match(/\[([A-Z0-9-]{2,12})\]/i)?.[1]?.toUpperCase() || '';
  return { set_code: set, collector_number: collector };
}

function cleanCondition(value) {
  return String(value || '').replace(/[【】]/g, '').replace(/\s*Stock\s*$/i, '').trim();
}

function extractPrice(value) {
  const match = String(value || '').match(/[¥￥]\s*([\d,]+)/);
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

function readQty(value) {
  const match = String(value || '').match(/([\d,]+)/);
  return match ? Number(match[1].replace(/,/g, '')) : 0;
}

async function searchCard(browser, cardName) {
  const page = await browser.newPage({
    locale: 'en-US',
    extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' }
  });
  const captures = [];

  // The site performs its product search through this JSON endpoint.
  page.on('response', response => {
    if (!response.url().includes('/products/search/unisearch_api')) return;
    captures.push(response.json().catch(() => null));
  });

  const url = new URL(SEARCH_URL);
  url.searchParams.set('product', cardName);
  // Ask for English results where the site accepts this form parameter.
  url.searchParams.set('language[]', '2');

  try {
    await page.goto(url.toString(), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(1300);

    let payloads = await Promise.all(captures);
    let docs = payloads.filter(Boolean).flatMap(getDocs);
    docs = docs.filter(doc => {
      const language = String(doc.language ?? '');
      const name = normalize(doc.card_name || doc.product_name_en || '');
      return (language === '2' || language.toUpperCase() === 'EN')
        && name.includes(normalize(cardName));
    });

    // Some search responses are paginated at 60 listings. Use the exact API
    // URL emitted by the page, not a guessed endpoint or a proxy service.
    const apiResponseUrl = payloads.length
      ? captures.length
        ? (await page.evaluate(() => performance.getEntriesByType('resource')
            .map(entry => entry.name)
            .filter(name => name.includes('/products/search/unisearch_api'))
            .pop() || ''))
        : ''
      : '';

    if (docs.length < MAX_LISTINGS && apiResponseUrl) {
      const first = new URL(apiResponseUrl);
      const firstPayload = payloads.find(item => getDocs(item).length) || {};
      const total = Number(firstPayload?.response?.numFound || 0);
      let pageNumber = Number(first.searchParams.get('page') || 1);
      while (docs.length < Math.min(total, MAX_LISTINGS)) {
        pageNumber += 1;
        first.searchParams.set('page', String(pageNumber));
        const response = await page.request.get(first.toString(), { timeout: 30000 });
        if (!response.ok()) break;
        const nextPayload = await response.json().catch(() => null);
        const nextDocs = getDocs(nextPayload).filter(doc => {
          const language = String(doc.language ?? '');
          const name = normalize(doc.card_name || doc.product_name_en || '');
          return (language === '2' || language.toUpperCase() === 'EN')
            && name.includes(normalize(cardName));
        });
        if (!nextDocs.length) break;
        docs.push(...nextDocs);
        if (nextDocs.length < 60) break;
        await sleep(400);
      }
    }

    // Keep one copy of each actual Hareruya product/lot, then cap the result.
    const unique = new Map();
    for (const doc of docs) {
      const key = String(doc.product) + ':' + String(doc.product_class);
      if (!unique.has(key)) unique.set(key, doc);
    }
    return [...unique.values()].slice(0, MAX_LISTINGS);
  } finally {
    await page.close();
  }
}

async function fetchConditionRows(page, docs) {
  const form = new URLSearchParams();
  docs.forEach((doc, index) => {
    const prefix = 'docs[' + index + ']';
    const fields = {
      product: doc.product,
      product_name: doc.product_name,
      product_name_en: doc.product_name_en,
      card_name: doc.card_name,
      language: doc.language,
      price: doc.price,
      image_url: doc.image_url,
      foil_flg: doc.foil_flg,
      stock: doc.stock,
      weekly_sales: doc.weekly_sales,
      product_class: doc.product_class,
      card_condition: doc.card_condition,
      sale_flg: doc.sale_flg,
      high_price_code: doc.high_price_code
    };
    for (const [key, value] of Object.entries(fields)) {
      form.set(prefix + '[' + key + ']', String(value ?? ''));
    }
  });
  form.set('css', 'itemList');

  const response = await page.request.post(LAZY_URL, {
    data: form.toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 45000
  });
  if (!response.ok()) {
    throw new Error('Hareruya condition endpoint returned HTTP ' + response.status());
  }
  return response.text();
}

async function parseLazyHtml(browser, html, sourceDocs, requestedName) {
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    const blocks = await page.locator('.itemList').evaluateAll(elements => elements.map(block => {
      const text = selector => (block.querySelector(selector)?.textContent || '').replace(/\s+/g, ' ').trim();
      const href = block.querySelector('.itemDataWrapper .itemData a.itemName')?.getAttribute('href')
        || block.querySelector('.itemData a')?.getAttribute('href') || '';
      const mainClass = block.querySelector('.itemUserAct__cart [data-productclass]')?.getAttribute('data-productclass') || '';
      const extras = [...block.querySelectorAll('.row.not-first.ng-star-inserted')].map(row => ({
        condition: (row.querySelector('strong')?.textContent || '').trim(),
        stock: (row.querySelector('div.col-xs-2')?.textContent || '').trim(),
        price: (row.querySelector('.col-xs-4')?.textContent || '').trim(),
        productClass: row.querySelector('.addCart[data-productclass]')?.getAttribute('data-productclass') || ''
      }));
      return {
        href,
        mainClass,
        mainCondition: text('.itemDataWrapper .itemDetail__stock'),
        mainPrice: text('.itemDataWrapper .itemDetail__price'),
        extras
      };
    }));

    const byProduct = new Map(sourceDocs.map(doc => [String(doc.product), doc]));
    const listings = [];
    for (const block of blocks) {
      const href = new URL(block.href, SEARCH_URL);
      const productId = href.pathname.split('/').filter(Boolean).pop();
      const doc = byProduct.get(String(productId));
      if (!doc) continue;

      const base = parseSetAndNumber(doc.product_name_en);
      const sourceUrl = 'https://www.hareruyamtg.com/en/products/detail/'
        + doc.product + '?lang=EN&class=';

      const add = (conditionText, priceText, stockText, productClass) => {
        const price = extractPrice(priceText);
        const stock = readQty(stockText);
        const condition = cleanCondition(conditionText);
        if (!price || !stock || !condition) return;
        listings.push({
          card_name: doc.card_name || requestedName,
          product_name_en: doc.product_name_en || '',
          set_code: base.set_code,
          collector_number: base.collector_number,
          foil: String(doc.foil_flg) === '1',
          language: 'EN',
          condition,
          price_jpy: price,
          stock,
          in_stock: stock > 0,
          product_id: String(doc.product),
          product_class: String(productClass || doc.product_class || ''),
          image_url: doc.image_url || '',
          source_url: sourceUrl + encodeURIComponent(productClass || doc.product_class || ''),
          scraped_at: new Date().toISOString()
        });
      };

      // The main item row.
      const mainStock = block.mainCondition.match(/【?\s*([^:：]+?)\s*:\s*([\d,]+)/);
      if (mainStock) add(mainStock[1], block.mainPrice, mainStock[2], block.mainClass || doc.product_class);

      // Additional conditions shown beneath the main row.
      for (const extra of block.extras) {
        add(extra.condition, extra.price, extra.stock, extra.productClass);
      }
    }
    return listings;
  } finally {
    await page.close();
  }
}

const cards = await readWatchlist();
const browser = await chromium.launch({ headless: true });
const results = [];
const errors = [];

try {
  const requestPage = await browser.newPage({
    locale: 'en-US',
    extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' }
  });

  for (const [index, cardName] of cards.entries()) {
    console.log('[' + (index + 1) + '/' + cards.length + '] ' + cardName);
    try {
      const docs = await searchCard(browser, cardName);
      if (!docs.length) {
        errors.push({ card: cardName, error: 'No English listings captured from Hareruya search.' });
        console.warn('No English listings found for ' + cardName);
        await sleep(DELAY_MS);
        continue;
      }

      for (let start = 0; start < docs.length; start += BATCH_SIZE) {
        const batch = docs.slice(start, start + BATCH_SIZE);
        const html = await fetchConditionRows(requestPage, batch);
        const parsed = await parseLazyHtml(browser, html, batch, cardName);
        results.push(...parsed);
        await sleep(700);
      }
    } catch (error) {
      errors.push({ card: cardName, error: error.message });
      console.warn('Failed ' + cardName + ': ' + error.message);
    }
    await sleep(DELAY_MS);
  }
  await requestPage.close();
} finally {
  await browser.close();
}

const uniqueResults = [...new Map(results.map(item => [
  [item.product_id, item.product_class, item.condition, item.price_jpy].join(':'),
  item
])).values()];

const output = {
  source: 'Hareruya',
  updated_at: new Date().toISOString(),
  watchlist_count: cards.length,
  listing_count: uniqueResults.length,
  listings: uniqueResults,
  errors
};

await mkdir('hareruya', { recursive: true });
if (cards.length && uniqueResults.length === 0) {
  throw new Error('No Hareruya listings were extracted. Keeping the previous published price feed.');
}
await writeFile(OUTPUT, JSON.stringify(output, null, 2) + '\n');
console.log('Saved ' + uniqueResults.length + ' listings from ' + cards.length + ' watchlist cards.');
