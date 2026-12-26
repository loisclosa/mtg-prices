# Run MTG Peso Price Checker locally (Windows)

This keeps the Hareruya and Card Kingdom price feeds on your computer. GitHub stores the application
source code, but GitHub Actions no longer scrapes Hareruya or publishes the
Hareruya feed to GitHub Pages.

## One-time setup

1. Install Node.js 22 LTS: https://nodejs.org/
2. Install Python 3: https://www.python.org/downloads/
   During installation, enable "Add Python to PATH".
3. Clone or download this repository and open its folder in PowerShell.
4. Install dependencies: `npm install`
5. Install Playwright Chromium: `npx playwright install chromium`

## Refresh your private Hareruya feed

Run these commands from the project folder:

```powershell
npm run scrape:hareruya
npm run validate:hareruya
```

The scraper writes `hareruya/prices.json` on your computer. That file is
ignored by Git and is not included in GitHub Pages deployments.

The scraper accesses Hareruya's public search pages. Use it only in a way
permitted by Hareruya's terms and applicable rules; do not bypass access controls.

## Refresh Card Kingdom prices locally

Download/replace `cardkingdom/pricelist.json` in your browser, then run:

```powershell
npm run scrape:cardkingdom
npm run validate:cardkingdom
```

First download Card Kingdom's JSON pricelist in your browser from https://api.cardkingdom.com/api/v2/pricelist and save it as `cardkingdom/pricelist.json`. The importer reads that local file and keeps only records with a Scryfall printing ID, an NM price (`condition_values.nm_price`), and NM stock (`condition_values.nm_qty > 0`). It never substitutes another condition or generic retail price. It matches Scryfall printing IDs and foil status; etched foils and records without a Scryfall ID are not matched. NM prices are not adjusted by the condition selector. The generated `cardkingdom/prices.json` is gitignored and is not included in GitHub Pages deployments. Card Kingdom prices always use NM and are converted with the existing USD/PHP rate.

## Open the checker

In the same PowerShell window, run:

```powershell
py -m http.server 8000
```

Then visit http://localhost:8000 in your browser. Keep the PowerShell window
open while using the checker. Press Ctrl+C to stop the local server.

## One-click daily use (Windows)

After the one-time setup above, double-click `Start-MTG-Price-Checker.bat`
in the repository folder. It will:

1. Refresh the local Hareruya feed.
2. Validate the feed and stop if validation fails.
3. Start the local web server in a separate Command Prompt window.
4. Open http://localhost:8000 in your default browser.

Keep the separate server window open while using the checker. Press Ctrl+C
in that window to stop the server. If port 8000 is already in use, stop the
older local server first.

The launcher does not upload your Hareruya feed. The generated
`hareruya/prices.json` and `cardkingdom/prices.json` remain local and gitignored.

## Daily use

1. Open PowerShell in the project folder.
2. Run `npm run scrape:hareruya`.
3. Run `npm run validate:hareruya`.
4. Start the server with `py -m http.server 8000`.
5. Visit http://localhost:8000.

We can add Windows Task Scheduler automation after the local setup is verified.

## Privacy

- Do not commit `hareruya/prices.json` or `cardkingdom/prices.json`; they are locally generated and gitignored.
- Do not upload your local feed to GitHub or another public host.
- The public GitHub Pages site will continue to work without the private daily
  Hareruya feed. Its manual Hareruya importer remains available.
