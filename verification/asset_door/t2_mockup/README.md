# The picture of a coin in the Terminal (EXEC-CRYPTO-PAGES T2, 2026-12-25)

`mockup.mjs` draws what was shown to the user before T2 is built: the Terminal's own built page, served by the look
checks' stand-in (`verification/terminal_api/terminal_look/serve.mjs`) with a coin's candles, and the coin's page and the
search written onto it. Nothing of it is the feature; when T2 is built, its pages are compared with these pictures side by
side before a deploy.

| Scene | Picture | What it proposes |
| --- | --- | --- |
| `search_link` | `search_same_code.png` | a market choice at the head of the list (All, IDX, Crypto, Fixed income: the markets of the list); a coin's row: logo, code, name, its exchange and "Crypto"; the same code in two markets is two rows |
| `search_crypto` | `search_crypto.png` | the coins by rank when Crypto is chosen; no "Group by sector" until a coin has a category (S1) |
| `btc_d`, `btc_1h` | `coin_btc_daily.png`, `coin_btc_1h.png` | a coin's page: no Flow Timeline, broker panel or Events (as a bond's page today, `fi-mode`); the quote currency beside the code; 5M to M with 30M; the legend's first line without Net and Cumulative; the volume in coins; the hours in UTC, said in the note at the top right |
| `pepe_d`, `pepe_1h` | `coin_pepe_daily.png`, `coin_pepe_1h.png` | a price of 0.00000359 written whole; the price axis as wide as its longest price (today the axis has the width of a share's price and the drawing toolbar covers the first digits) |

Run: build the Terminal (`cd apps/edge-bff/terminal && npm run build`), then

    MOCK_DATA=<folder> MOCK_OUT=<folder> SCALE=2 node verification/asset_door/t2_mockup/mockup.mjs

`MOCK_DATA` holds `px_BTC.json`, `px_PEPE.json` (rows `[date, o, h, l, c, v]`), `ix_BTC_5m|15m|1h|4h.json`,
`ix_PEPE_1h|4h.json` (rows `[t UTC seconds, o, h, l, c, v]`) and `logos/<CODE>.svg`: real candles and logos, not in Git.
The pictures hold real prices and stay out of Git too.
