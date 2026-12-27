# The mock-up of a coin in the Terminal (EXEC-CRYPTO-PAGES T2)

One HTML file shown to the user before T2 is built (the user 2026-12-25: "Coba kasih mockup yang rapih dalam 1 HTML").
Every scene is the Terminal's own built page, served by the look checks' stand-in
(`verification/terminal_api/terminal_look/serve.mjs`) with a coin's candles, then frozen: its canvases become pictures,
its stylesheet is carried along, and what is proposed is written onto it. Nothing is redrawn by hand (ERRORS M1067: a
mock-up redrawn by hand was not the page's own). The frame around the scenes is EDGE's design system
(`.claude/skills/edge-design-system/assets/`).

| Scene | What it proposes |
| --- | --- |
| 1 Search | the market choice at the head of the list, two variants to choose from (**the user chose A on 2026-12-25: "Pakai varian A"**): A pills in the form of the dialog's own "Group by sector" (28 px, the same border, ink when chosen), B text tabs on the line under the field. Opened from a coin's page Crypto is chosen, from a stock's page All as today. The same code in two markets is two rows. The list shows whole rows (eight). It answers to clicks and typing. |
| 2 A coin's page | Statistics only: no Flow Timeline, no Broker activity, no Events (as a bond's page, `fi-mode`). Relative performance against BTCUSDT (the stand-in serves BTC's candles where the page asks for IHSG, so the figures are the page's own arithmetic); for BTC itself the section is not shown. The quote currency beside the code, 30M, the legend without Net and Cumulative, the volume in coins, the price axis as wide as its price, Alert muted. |
| 3 The indicator menu | on an instrument without broker data the Flow indicators are shown, muted and not clickable (rows, Add, star, the nine families of the left list), with "IDX stocks only". Today such an instrument does not list them (ERRORS M332). |

Run: build the Terminal (`cd apps/edge-bff/terminal && npm run build`), then

    MOCK_DATA=<folder> MOCK_OUT=<folder> node verification/asset_door/t2_mockup/build_scenes.mjs
    MOCK_OUT=<folder> node verification/asset_door/t2_mockup/assemble.mjs
    node verification/asset_door/t2_mockup/qa.mjs <folder>/edge-terminal-crypto-mockup.html

`MOCK_DATA` holds `px_PEPE.json`, `px_BTC.json` and `px_IHSG.json` (a copy of BTC's: the benchmark), rows
`[date, o, h, l, c, v]`; `ix_<CODE>_<tf>.json`, rows `[t UTC seconds, o, h, l, c, v]`; `logos/<CODE>.svg` and
`logos/idx_<name>.svg`. Real candles and logos: not in Git, and the HTML file holds real prices and stays out of Git too.

`qa.mjs` measures the file at 1440, 1280, 1152, 390 and 360 px (243 checks on 2026-12-25, all passing): Inter loaded in the
page and in every scene, no request that fails, no sideways scroll, every label whole, the list's whole rows, the market
choices' height and line against the toggle, what a coin's page shows and does not, the muted rows. The KNOWN SLOP probe
(`docs/known-slop/probe/slop_probe.mjs`) on the frame and on the search scene: no failing row. On the coin scene it names
the Statistics range text cut at the panel's default width, which is the page's own (ERRORS M979, open; T2 is its
trigger). On the menu scene it reads the page under the open window and the headings that stay at the top, the same on
the live page.

Two things learnt making it:
- A frozen scene is sized with `zoom`, not `transform: scale`: under a transform the browser drew scraps of scrolled rows
  above a list's edge.
- A list's place is kept by its row (`data-anchor`), not by a number of pixels: at another zoom the rows above are a
  little taller or shorter.

## Built (2026-12-25, the user's "Go langkah 3")

T2 is built from this mock-up (EXEC.md, "T2 dibangun di branch") and on the beta since 2026-12-25 (`d1a8ff333`). The build beside it, at the same
1440 px and with the same candles and logos: three pictures made by the page itself on the look checks' stand-in
(`LOOK_BONDS=1 LOOK_ASSET_CLASS=CRYPTO`, the folder's `ax_CRYPTO_<CODE>.json`, `aix_…` and `logos/`), sent to the user before
the deploy question (KNOWN SLOP KS-38). What the build does differently, each told to the user:

- the timeframe buttons are the coin's own five (5M, 15M, 30M, 1H, 4H), where the mock-up's folder held three;
- the range in the head of Statistics is whole (ERRORS M979; cut in the mock-up, as on the live page then);
- no empty rail under the chart (ERRORS M1152; the mock-up had a bond page's 24 px band);
- the search's list is eight whole rows, and on a phone the grouping stands under the markets (ERRORS M1154).

The measured checks of the build: `verification/terminal_api/terminal_look/look_check_assets.mjs`.
