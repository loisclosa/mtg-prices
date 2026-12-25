# Hareruya daily price feed

The daily workflow scrapes the shared watchlist in `watchlist.txt` and publishes
the structured result to:

`https://loisclosa.github.io/mtg-prices/hareruya/prices.json`

The scraper uses Playwright to load Hareruya's public English search page and
captures its JSON search response. It then requests the public condition rows
used by Hareruya's own results page so the output can retain condition, price,
stock, foil, set, collector number and product URL.

The feed is a shared watchlist, not a mirror of browser localStorage. Add one
card name per line to `watchlist.txt`. The initial entries are examples; replace
them with cards you actually want to monitor.

The site only auto-fills a Hareruya price when card name, set, collector number,
foil status, language and selected condition all match. The existing manual
Hareruya importer remains available when no exact match is found.

If Hareruya changes its search UI or blocks the request, the GitHub Actions
run will show the error in its log. The workflow fails rather than publishing
an empty feed over a previous successful one.


## Printing identifier review

The scraper preserves Hareruya's raw product identifier and title. If a title does not provide a reliable Scryfall set and collector number, the row is retained with `metadata_status: "needs_mapping"` and will not auto-match in the price checker.

Verified product-specific mappings belong in `printing-aliases.json`, keyed by Hareruya product ID. Only entries with `verified: true` are applied. Do not add an alias based only on matching card names or artwork; compare the Hareruya product against the exact Scryfall printing first.

Pull request validation uploads a short-lived `hareruya-scrape-diagnostics` artifact so unresolved product IDs can be reviewed before adding aliases.
