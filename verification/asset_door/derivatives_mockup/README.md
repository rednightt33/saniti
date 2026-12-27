# The mock-up of the six derivative indicators in the Terminal (EXEC-ASSET-DERIVATIVES, 2026-12-27)

One HTML file: a copy of the Terminal's own source with six indicators added, built, and packed with real rows of BTC and PEPE (1 March to 26 December 2026), so it answers to the mouse as the page does.
Nothing is redrawn by hand. The file holds market data and stays out of Git.

- `terminal.patch`: what the copy of `apps/edge-bff/terminal/src` has more: `calc/derivMock.ts` (the formulas and the measure of "unusual"), their words and colours in
  `app/indicators.ts`. `registry_entries.json`: the six entries (`D01`-`D06`, category Derivatives) put before the first of `data/indRegistry.json`. A mock-up's code: the build follows `INDICATOR_BETA_TO_LIVE.md`, reads the published files and Redis, and takes the Flow indicators' own reference lines (`data/refLine.ts`) where they fit.
- `fetch.py` (the rows), `pack.mjs` (the one file), `shot2.mjs` (pictures), `qa.mjs` (the file without a network: every timeframe, both coins, the menu, the settings, 390 and 1152 px, a sandboxed frame). Their paths name the
  session's scratch folder; the copy needs the six ids as released in its `catalog/releases.json`, and `asset_shelf.mjs` limited to the two coins.

What it proposes: the six panes; a value is marked by a band of standard deviations or by percentile, over the last n candles and never later ones; a line turns green above the band and red below it; a bar inside is faint, outside
strong; the words beside the value say how unusual it is. CVD opens per candle (the user 2026-12-27: "Ok boleh"; the running sum is a setting); open interest's change in %, paid funding, USDT and the share of short accounts are settings of the same six. The candle whose reading has not come says so.
