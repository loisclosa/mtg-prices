# MTG Peso Price Checker

Compare Magic: The Gathering card prices in Philippine pesos before you buy, whether online, in Facebook groups or from a binder.

**Open the site: https://loisclosa.github.io/mtg-prices/**

## What it does

- Shows every version of a card, including foils, with pictures and prices
- Compares four prices side by side: TCGplayer market, TCGplayer Listed Median, Hareruya and face to face
- Converts using the rates local sellers use, such as x50 for dollars and x.45 for yen
- Tells you if a seller's price is good, fair or overpriced, and what rate they are really charging
- Warns you when Mid is far above what a card actually sells for
- Adjusts dollar prices for card condition
- Saves your lists and adds up a basket you can copy and send to a seller

## How to use it

1. Type your cards, one per line, then click **Get prices**.
2. Tap the version the seller has.
3. Type the seller's price under **Face to face**.
4. Add the cards you want to the basket.

You can write cards like this:

```
Sol Ring
2 Lightning Bolt
1 Rhystic Study (J22) 114
```

### On a phone

Open the site in Safari or Chrome, then choose **Add to Home Screen** from the share or browser menu.

### Hareruya prices

Hareruya prices are updated automatically once a day from the shared watchlist in `hareruya/watchlist.txt`. The workflow searches Hareruya's English listings and publishes the feed at `https://loisclosa.github.io/mtg-prices/hareruya/prices.json`. The site fills a Hareruya price only when the English card name, set, collector number, foil status and selected condition match. Etched foils are left for manual entry because the source feed does not reliably distinguish them from regular foils.

Your existing **Fill Hareruya prices** manual importer remains available. The daily watchlist is shared in the repository; personal saved lists still stay in your browser and are not uploaded automatically.

To change the daily watchlist, edit `hareruya/watchlist.txt`, one card name per line. Keep it to 100 cards or fewer. The initial entries are examples that you can replace.

## Where the prices come from

| Price | Source | Updated |
| --- | --- | --- |
| TCG market | [Scryfall](https://scryfall.com) | Daily |
| TCGplayer Listed Median | TCGplayer price data, distributed by [TCGCSV](https://tcgcsv.com) | Daily, around 5 AM Manila time |
| Hareruya | Hareruya English listings + manual override | Daily |
| Face to face | Typed by you | When you add it |
| Bank exchange rate | [ExchangeRate-API](https://www.exchangerate-api.com) | Daily |

Prices are a guide only. Shipping and customs are not included, and the condition percentages are estimates you can change.

## Privacy

Your browser-saved lists, basket and rates stay in your own browser; they are not uploaded or synced between devices. The separate `hareruya/watchlist.txt` file is part of this public repository, so its card names are visible to anyone. Do not put private collection notes or personal information in that file.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The whole price checker, including automatic Hareruya feed matching |
| `update-mid.mjs` | Downloads TCGplayer Listed Median prices daily |
| `scripts/scrape-hareruya.mjs` | Uses Playwright to retrieve Hareruya listings for the watchlist |
| `scripts/validate-hareruya-feed.mjs` | Checks the generated feed has usable printing metadata before deployment |
| `hareruya/watchlist.txt` | Shared list of card names to monitor |
| `package.json` | Pins the Playwright dependency |
| `.github/workflows/update.yml` | Runs both daily price updates and publishes the site |

To update the prices by hand, go to **Actions > Update prices and publish site > Run workflow**.

## Hareruya scraper notes

The Hareruya step uses Playwright to load the public English search page, capture its listing response, then retrieve condition and stock rows through the public request used by Hareruya's own results page. It has no Apify token, paid proxy or external scraping subscription. Hareruya may change or rate-limit its public pages; check the Actions log if a run reports search warnings. If the site blocks automated requests, the existing manual importer remains available.

## Credits

Thanks to [Scryfall](https://scryfall.com) for card data and images, and to [TCGCSV](https://tcgcsv.com) for the daily TCGplayer prices.

This is an unofficial fan project. It is not affiliated with or endorsed by Wizards of the Coast, TCGplayer, TCGplayer, Scryfall or Hareruya. Magic: The Gathering is property of Wizards of the Coast.
