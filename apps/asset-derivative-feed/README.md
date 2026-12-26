# asset-derivative-feed: today's derivatives, hour by hour (EXEC-ASSET-DERIVATIVES)

Runs since 2026-12-26 21:30 UTC for ten coins (service `asset-derivative-feed`). Writes each closed hour of every loaded perpetual contract to Postgres-Assets and replaces it with Binance's daily file the day
after. Tables and rules: `ASSET_DATABASE_SCHEMA.md` ("Rules of the derivatives"). The history is `apps/asset-price-loader` (step `derivatives`),
whose `archive.py`, `derivatives.py` and `tv.py` this service carries in its image.

| Figure | Live source | There after the hour | Replaced by the file |
|---|---|---|---|
| Futures candle, taker buy, trades | Binance stream | about 12 s | yes |
| Spot taker buy | Binance stream | about 12 s | yes |
| Liquidations | Binance stream | about 12 s | no file exists |
| Funding at a settlement | Binance stream (the last rate before it) | about 12 s | once a month |
| Open interest | TradingView | 2.5 to 6.5 min | yes |
| Global long/short | TradingView | 2.5 to 6.5 min | yes |
| Top trader ratios | none | the day after | only from the file |

- **Two connections** (A and B) hear the same. One alone misses the close of an hour when it breaks across it (test of 2026-12-26: up to 0.87 % of
  the hour's volume). Each renews itself after 12 hours, at minute 20 or 40, before Binance ends it at 24.
- **What both missed** is looked up in the database at 2.5, 6.5, 10, 25 and 45 minutes past the hour and at the start, up to 5 days back: spot from
  `data-api.binance.vision`, whole; futures candles, liquidations and funding from TradingView. TradingView has no taker buy, so those columns stay NULL
  until the daily file, and liquidations then have no USDT value.
- **An hour not heard whole** (no futures message on either line for over 5 s) gets its liquidations from TradingView. A row of zeros is an
  hour without one; no row is an hour not recorded.
- **The daily files** are asked for once an hour, day by day per coin. The day's differences between live and file go into
  `asset_derivative_log.facts` (`close_off_pct`, `volume_off_pct`, `taker_off_pct`, `open_interest_off_pct`, `ratio_off_pct`; null: nothing live to compare).
- **Database away:** closed hours stay in memory for 8 hours and are written at the next try.
- **New contracts** are read at the start only: restart the service after loading more coins.
- It holds no advisory lock and no open connection between two writes, so the cache cleanup is not kept waiting.

Variables: `DATABASE_URL` (Postgres-Assets as `asset_feed_login`, role `asset_loader`, made by the loader's step `prepare` from `ASSET_FEED_PASSWORD`). It needs migration `20261227_010_derivatives_live.sql` (applied 2026-12-26).
Log: `tick` after each round (rows written, connections lost so far), `corrected` per coin and day, `lost`, `no_series`, `file_failed`, `tick_failed`.
There is no Telegram message yet.

Tests: `TEST_DATABASE_URL=postgresql://... pytest apps/asset-derivative-feed` (an empty scratch PostgreSQL: its `public` schema is dropped).
Deploy: `apps/asset-derivative-feed/deploy.sh`, with the user's confirmation.
