// Daily Hareruya listing scraper.
// Playwright loads the public English product search page and captures the
// site's JSON listing request. A second request retrieves the condition and
// stock rows rendered by Hareruya's own search results.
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

const normalize = value => String(value || '').normalize('NFKC').toLowerCase()
  .replace(/[’‘|| String(title).toLowerCase().includes('foil')`´]/g, "'").replace(/\s+/g, ' ').trim();

const cards = (await readFile(WATCHLIST, 'utf8')).split(/\r?\n/)
  .map(line => line.trim()).filter(line => line && !line.startsWith('#'))
  .slice(0, MAX_CARDS);

function docsFrom(payload) {
  return payload?.response?.docs || payload?.data?.response?.docs
    || payload?.docs || payload?.data?.docs || [];
}
function yenFrom(text) {
  const match = String(text || '').match(/[¥￥]\s*([\d,]+)/);
  return match ? Number(match[1].replace(/,/g, '')) : null;
}
function quantityFrom(text) {
  const match = String(text || '').match(/([\d,]+)/);
  return match ? Number(match[1].replace(/,/g, '')) : 0;
}
function conditionAndQuantity(text) {
  const match = String(text || '').replace(/\s+/g, ' ').match(/【?\s*([^:：]+?)\s*:\s*([\d,]+)\s*】?/);
  if (!match) return null;
  return {
    condition: match[1].replace(/\s*Stock\s*$/i, '').replace(/[-+]+$/g, '').trim(),
    stock: quantityFrom(match[2])
  };
}
async function loadScryfallSetCodes() {
  const response = await fetch('https://api.scryfall.com/sets', {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'MtgPesoPriceChecker/1.0 (Hareruya daily price feed)'
    },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error('Scryfall set lookup returned HTTP ' + response.status);
  const payload = await response.json();
  return new Map((payload.data || []).map(set => [normalize(set.name), String(set.code).toLowerCase()]));
}

function setAndNumber(title, setCodes) {
  const value = String(title || '');
  // Hareruya titles commonly look like 【EN】(138)《Card Name》[Modern Horizons 2].
  const collector = value.match(/^\s*(?:【[^】]*】)*\(([^)]+)\)/)?.[1]?.trim() || '';
  const setName = value.match(/\[([^\]]+)\]/)?.[1]?.trim() || '';
  const directSet = /^[A-Z0-9-]{2,12}$/i.test(setName) ? setName.toLowerCase() : '';
  const prefixMatch = collector.match(/^([A-Z0-9]{2,8})[-_](.+)$/i);
  const setCode = setCodes.get(normalize(setName)) || directSet || prefixMatch?.[1]?.toLowerCase() || '';
  const number = prefixMatch && prefixMatch[1].toLowerCase() === setCode
    ? prefixMatch[2] : collector;
  return {
    set_code: setCode,
    set_name: setName,
    collector_number: number.replace(/^0+(?=\d)/, '')
  };
}

async function captureSearch(context, cardName) {
  const page = await context.newPage();
  const payloadPromises = [];
  page.on('response', response => {
    if (!response.url().includes('/products/search/unisearch_api')) return;
    payloadPromises.push(response.json().catch(() => null));
  });

  const url = new URL(SEARCH_URL);
  url.searchParams.set('product', cardName);
  url.searchParams.set('language[]', '2');

  try {
    await page.goto(url.toString(), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(500);
    const payloads = (await Promise.all(payloadPromises)).filter(Boolean);
    const apiDocs = payloads.flatMap(docsFrom).filter(doc => {
      const language = String(doc.language || '').toUpperCase();
      const name = normalize(doc.card_name || doc.product_name_en || '');
      return (language === '2' || language === 'EN' || language === 'ENGLISH') && name
        && (name.includes(normalize(cardName)) || normalize(cardName).includes(name));
    });

    const apiUrl = await page.evaluate(() => performance.getEntriesByType('resource')
      .map(entry => entry.name)
      .filter(name => name.includes('/products/search/unisearch_api'))
      .pop() || '');

    // Some Hareruya page variants render the listings directly. Keep this
    // fallback so a harmless frontend implementation change does not lose data.
    const domBlocks = await page.locator('.itemList').evaluateAll(elements => elements.map(block => {
      const getText = selector => (block.querySelector(selector)?.textContent || '').replace(/\s+/g, ' ').trim();
      const link = block.querySelector('.itemDataWrapper .itemData a.itemName')
        || block.querySelector('.itemData a');
      const href = link?.getAttribute('href') || '';
      return {
        href,
        title: (link?.textContent || '').replace(/\s+/g, ' ').trim(),
        mainCondition: getText('.itemDataWrapper .itemDetail__stock'),
        mainPrice: getText('.itemDataWrapper .itemDetail__price'),
        mainClass: block.querySelector('.itemUserAct__cart [data-productclass]')?.getAttribute('data-productclass') || '',
        extras: [...block.querySelectorAll('.row.not-first.ng-star-inserted')].map(row => ({
          condition: (row.querySelector('strong')?.textContent || '').trim(),
          stock: (row.querySelector('div.col-xs-2')?.textContent || '').trim(),
          price: (row.querySelector('.col-xs-4')?.textContent || '').trim(),
          productClass: row.querySelector('.addCart[data-productclass]')?.getAttribute('data-productclass') || ''
        }))
      };
    }));

    // If the page emitted a paginated JSON request, retrieve later pages from
    // the same browser context and stop at the configured listing cap.
    const docs = [...apiDocs];
    if (apiUrl && docs.length) {
      const first = new URL(apiUrl);
      const total = Number(payloads.find(item => docsFrom(item).length)?.response?.numFound || 0);
      let pageNumber = Number(first.searchParams.get('page') || 1);
      while (docs.length < Math.min(total, MAX_LISTINGS)) {
        pageNumber += 1;
        first.searchParams.set('page', String(pageNumber));
        const response = await page.request.get(first.toString(), { timeout: 30000 });
        if (!response.ok()) break;
        const nextPayload = await response.json().catch(() => null);
        const nextDocs = docsFrom(nextPayload).filter(doc => {
          const language = String(doc.language || '').toUpperCase();
          const name = normalize(doc.card_name || doc.product_name_en || '');
          return (language === '2' || language === 'EN' || language === 'ENGLISH') && name
            && (name.includes(normalize(cardName)) || normalize(cardName).includes(name));
        });
        if (!nextDocs.length) break;
        docs.push(...nextDocs);
        if (nextDocs.length < 60) break;
        await sleep(400);
      }
    }

    return { page, docs: [...new Map(docs.map(doc => [
      String(doc.product) + ':' + String(doc.product_class), doc
    ])).values()].slice(0, MAX_LISTINGS), domBlocks };
  } catch (error) {
    await page.close();
    throw error;
  }
}

async function fetchConditionHtml(page, docs) {
  const form = new URLSearchParams();
  docs.forEach((doc, index) => {
    const prefix = 'docs[' + index + ']';
    for (const key of [
      'product', 'product_name', 'product_name_en', 'card_name', 'language',
      'price', 'image_url', 'foil_flg', 'stock', 'weekly_sales',
      'product_class', 'card_condition', 'sale_flg', 'high_price_code'
    ]) {
      form.set(prefix + '[' + key + ']', String(doc[key] ?? ''));
    }
  });
  form.set('css', 'itemList');
  const response = await page.request.post(LAZY_URL, {
    data: form.toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 45000
  });
  if (!response.ok()) throw new Error('Condition lookup returned HTTP ' + response.status());
  return response.text();
}

function productIdFromHref(href) {
  try {
    return new URL(href, SEARCH_URL).pathname.split('/').filter(Boolean).pop() || '';
  } catch {
    return '';
  }
}

async function parseLazyHtml(browser, html, docs, cardName) {
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    const blocks = await page.locator('.itemList').evaluateAll(elements => elements.map(block => {
      const getText = selector => (block.querySelector(selector)?.textContent || '').replace(/\s+/g, ' ').trim();
      const link = block.querySelector('.itemDataWrapper .itemData a.itemName');
      return {
        href: link?.getAttribute('href') || '',
        title: (link?.textContent || '').replace(/\s+/g, ' ').trim(),
        mainCondition: getText('.itemDataWrapper .itemDetail__stock'),
        mainPrice: getText('.itemDataWrapper .itemDetail__price'),
        mainClass: block.querySelector('.itemUserAct__cart [data-productclass]')?.getAttribute('data-productclass') || '',
        extras: [...block.querySelectorAll('.row.not-first.ng-star-inserted')].map(row => ({
          condition: (row.querySelector('strong')?.textContent || '').trim(),
          stock: (row.querySelector('div.col-xs-2')?.textContent || '').trim(),
          price: (row.querySelector('.col-xs-4')?.textContent || '').trim(),
          productClass: row.querySelector('.addCart[data-productclass]')?.getAttribute('data-productclass') || ''
        }))
      };
    }));
    return buildListings(blocks, docs, cardName);
  } finally {
    await page.close();
  }
}

function buildListings(blocks, docs, cardName) {
  const byId = new Map(docs.map(doc => [String(doc.product), doc]));
  const listings = [];
  for (const block of blocks) {
    const productId = productIdFromHref(block.href);
    const doc = byId.get(productId) || {};
    const title = doc.product_name_en || block.title || doc.card_name || cardName;
    const meta = setAndNumber(title, setCodes);
    const languageCode = String(doc.language || '').toUpperCase();
    const language = languageCode === '2' || languageCode === 'EN' || languageCode === 'ENGLISH' || /【EN】/i.test(block.title) || String(block.href).includes('lang=EN') ? 'EN' : 'UNKNOWN';
    if (language !== 'EN') continue;
    const base = {
      card_name: doc.card_name || cardName,
      product_name_en: title,
      set_code: meta.set_code,
      set_name: meta.set_name,
      collector_number: meta.collector_number,
      foil: String(doc.foil_flg || '').toLowerCase() === '1' || String(title).toLowerCase().includes('foil'),
      language,
      product_id: productId || String(doc.product || ''),
      image_url: doc.image_url || '',
      scraped_at: new Date().toISOString()
    };
    const add = (condition, priceText, stockText, productClass) => {
      const price = yenFrom(priceText);
      const stock = quantityFrom(stockText);
      const grade = String(condition || '').replace(/\s*Stock\s*$/i, '').replace(/[-+]+$/g, '').trim();
      if (!price || !stock || !grade) return;
      const cls = String(productClass || doc.product_class || '');
      listings.push({
        ...base,
        condition: grade,
        price_jpy: price,
        stock,
        in_stock: stock > 0,
        product_class: cls,
        source_url: 'https://www.hareruyamtg.com/en/products/detail/'
          + encodeURIComponent(base.product_id) + '?lang=EN&class=' + encodeURIComponent(cls)
      });
    };

    const main = conditionAndQuantity(block.mainCondition);
    if (main) add(main.condition, block.mainPrice, String(main.stock), block.mainClass);
    for (const extra of block.extras || []) {
      add(extra.condition, extra.price, extra.stock, extra.productClass);
    }
  }
  return listings;
}

let setCodes = new Map();
try {
  setCodes = await loadScryfallSetCodes();
  console.log('Loaded ' + setCodes.size + ' Scryfall set-name mappings.');
} catch (error) {
  console.warn('Set-name mapping unavailable; exact Hareruya-to-Scryfall printing matches may be incomplete:', error.message);
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  locale: 'en-US',
  extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' }
});
const results = [];
const errors = [];

try {
  for (const [index, cardName] of cards.entries()) {
    console.log('[' + (index + 1) + '/' + cards.length + '] ' + cardName);
    let searchPage = null;
    try {
      const captured = await captureSearch(context, cardName);
      searchPage = captured.page;
      const { docs, domBlocks } = captured;
      let listings = [];

      if (docs.length) {
        try {
          for (let start = 0; start < docs.length; start += BATCH_SIZE) {
            const batch = docs.slice(start, start + BATCH_SIZE);
            const html = await fetchConditionHtml(searchPage, batch);
            listings.push(...await parseLazyHtml(browser, html, batch, cardName));
            await sleep(500);
          }
        } catch (error) {
          console.warn('Condition detail request failed for ' + cardName + ': ' + error.message);
        }
      }

      // The standard search page may already expose complete price rows. Use
      // those as a fallback or supplement if the lazy detail endpoint is blocked.
      if (domBlocks.length) {
        listings.push(...buildListings(domBlocks, docs, cardName));
      }

      const uniqueCardListings = [...new Map(listings.map(item => [
        [item.product_id, item.product_class, item.condition, item.price_jpy].join(':'),
        item
      ])).values()];

      if (!uniqueCardListings.length) {
        errors.push({ card: cardName, error: 'No English in-stock listings parsed. The search markup or filter may have changed.' });
        console.warn('No listings found for ' + cardName);
      } else {
        results.push(...uniqueCardListings);
        console.log('  Found ' + uniqueCardListings.length + ' condition listings.');
      }
    } catch (error) {
      errors.push({ card: cardName, error: error.message });
      console.warn('Failed ' + cardName + ': ' + error.message);
    } finally {
      if (searchPage) await searchPage.close().catch(() => {});
    }
    await sleep(DELAY_MS);
  }
} finally {
  await context.close();
  await browser.close();
}

const unique = [...new Map(results.map(item => [
  [item.product_id, item.product_class, item.condition, item.price_jpy].join(':'),
  item
])).values()];

if (cards.length && unique.length === 0) {
  throw new Error('No Hareruya listings were extracted. Refusing to publish an empty feed.');
}

const output = {
  source: 'Hareruya',
  updated_at: new Date().toISOString(),
  watchlist_count: cards.length,
  listing_count: unique.length,
  listings: unique,
  errors
};
await mkdir('hareruya', { recursive: true });
await writeFile(OUTPUT, JSON.stringify(output, null, 2) + '\n');
console.log('Saved ' + unique.length + ' Hareruya condition listings for ' + cards.length + ' cards.');
