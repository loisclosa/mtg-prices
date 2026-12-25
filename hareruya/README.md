# Hareruya local price feed

The Hareruya scraper is intended to run on the user's own computer. Its output
is written to `hareruya/prices.json`, which is gitignored and must not be
committed or deployed to GitHub Pages.

See [LOCAL_SETUP.md](../LOCAL_SETUP.md) for Windows installation and usage.
The local checker reads the same relative path when served from
`http://localhost:8000`. The public GitHub Pages deployment deliberately
does not include this private feed. Manual Hareruya import remains available.

The scraper preserves raw product identifiers and only auto-matches listings
when set, collector number, foil status, language, and selected condition match.
Unresolved identifiers remain unmatched.
