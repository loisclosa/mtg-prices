# MTG Peso Price Checker

Compare Magic: The Gathering card prices in Philippine pesos before you buy, whether online, in Facebook groups or from a binder.

**Open the site: https://loisclosa.github.io/mtg-prices/**

## What it does

- Shows every version of a card, including foils, with pictures and prices
- Compares four prices side by side: TCGplayer market, ManaBox Mid, Hareruya and face to face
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

Hareruya prices are not loaded automatically. Click **Fill Hareruya prices**, then paste either your Hareruya cart page or one card's search results. Only English cards are used.

## Where the prices come from

| Price | Source | Updated |
| --- | --- | --- |
| TCG market | [Scryfall](https://scryfall.com) | Daily |
| ManaBox Mid | TCGplayer Mid, from [TCGCSV](https://tcgcsv.com) | Daily, around 5 AM Manila time |
| Hareruya | Pasted or typed by you | When you add it |
| Face to face | Typed by you | When you add it |
| Bank exchange rate | [ExchangeRate-API](https://www.exchangerate-api.com) | Daily |

Prices are a guide only. Shipping and customs are not included, and the condition percentages are estimates you can change.

## Privacy

Your lists, basket and rates are saved only in your own browser. They are not uploaded here, and they do not sync between devices. Clearing your browser data deletes them.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The whole price checker |
| `update-mid.mjs` | Downloads the daily Mid prices |
| `.github/workflows/update.yml` | Runs the daily update and publishes the site |

To update the prices by hand, go to **Actions > Update prices and publish site > Run workflow**.

## Credits

Thanks to [Scryfall](https://scryfall.com) for card data and images, and to [TCGCSV](https://tcgcsv.com) for the daily TCGplayer prices.

This is an unofficial fan project. It is not affiliated with or endorsed by Wizards of the Coast, TCGplayer, ManaBox, Scryfall or Hareruya. Magic: The Gathering is property of Wizards of the Coast.
