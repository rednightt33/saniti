# asset-derivative-feed: today's derivatives, every 5 minutes (EXEC-ASSET-DERIVATIVES)

Writes each closed 5-minute candle of every loaded perpetual contract to Postgres-Assets, keeps the last three days and the running candle in Redis-Assets, and replaces a day with Binance's
daily file once that is out. Runs since 2026-12-27 08:10 UTC for ten coins and HYPE (09:06 UTC; hours only, without Redis, since 2026-12-26 21:30). Tables and rules: `ASSET_DATABASE_SCHEMA.md` ("Rules of the
derivatives"). The history is `apps/asset-price-loader` (steps `derivatives`, `derivatives_5m`), whose `archive.py`, `derivatives.py` and `tv.py` this service carries in its image.

| Figure | Live source | There after the candle | Replaced by the file |
|---|---|---|---|
| Futures candle, taker buy, trades | Binance stream | 12 s (running candle in Redis: at most 1 s) | yes |
| Spot taker buy | Binance stream | 12 s (as above) | yes |
| Liquidations | Binance stream | 12 s (as above) | no file exists |
| Running funding rate; the rate paid at a settlement | Binance stream (the last one before it) | 12 s (as above) | the paid one, once a month |
| Open interest | TradingView, held connection | 35 to 70 s | yes |
| Global long/short | TradingView, held connection | 35 s | yes |
| Top trader ratios | none | the day after | only from the file |

- **Two connections** (A and B) hear the same from Binance. One alone misses the close of a candle when it breaks across it. Each renews itself after 12 hours, before Binance ends it at 24.
- **TradingView is one held connection per 50 series** (`_OI`, `_LSR`), as asset-redis-worker's prices: every connect brings the last 8 hours again. A reading at a close is where the next candle opens.
- **What was missed** is looked up in the database 130 s after every candle (2 hours back) and once an hour and at the start (5 days back): spot from `data-api.binance.vision`, whole; futures candles, liquidations and
  funding from TradingView, which has no taker buy: those columns stay NULL until the daily file, and liquidations then have no USDT value.
- **A candle not heard whole** (no futures message on either line for over 5 s) gets its liquidations from TradingView. Zeros: none in it, which is written only once BTC, Binance's busiest contract, has a later one and no gap of 6 hours there (ERRORS M1525). NULL: not recorded.
- **The 1h tables** are summed from the 5 minutes, live and after a file. An hour stored before with its taker buy is not replaced by one without.
- **The daily files** are asked for once an hour, day by day per coin. The day's differences between live and file go into `asset_derivative_log.facts` (`close_off_pct`, `volume_off_pct`, `taker_off_pct`,
  `open_interest_off_pct`, `ratio_off_pct`; null: nothing live to compare).
- **Redis** (keys and the form of a row: top of `worker.py`): the database is the truth for closed candles, memory for the running one. An emptied or absent Redis is written anew once it is back; the database goes on meanwhile.
  The sites' read-only user reads the keys, and the channel `asset:derivatives` once asset-redis-worker runs with its new `READER_RULES`. edge-bff reads the keys for the Terminal's indicators (`GET /api/v1/live/derivatives`).
- **Database away:** closed candles stay in memory for 8 hours and are written at the next try.
- **A day's file that is not there** is waited for a day longer than usual, then passed over once a later day's is out (`left_out` in the log; ERRORS M1526, M1731): what there is of the day is read (the readings without the candles), the days after it go on, and it is asked for again for 30 days (`LEFT_DAYS`). Each hour of waiting past the usual writes `file_waited`.
- **The heartbeat's `at`** is when Binance was last heard on its quietest connection (a spot one 10 minutes later): the page's "late" and the alarm follow it, not the process (ERRORS M1523).
- **Telegram** (`Asset_Derivatives_Live`): Binance silent for 2 minutes, no new reading for 20, nothing stored for 15, and the end of each. That this service itself is gone is told by asset-redis-worker (no heartbeat for 5 minutes).
- **New contracts** are read at the start only: restart the service after loading more coins (`derivatives`, then `derivatives_5m`).
- It holds no advisory lock and no open connection between two writes, so the cache cleanup is not kept waiting.

Variables: `DATABASE_URL` (Postgres-Assets as `asset_feed_login`, role `asset_loader`, made by the loader's step `prepare` from `ASSET_FEED_PASSWORD`), `REDIS_URL` (Redis-Assets; without it only the database is written),
`TELEGRAM_NOTIFY_URL` and `TELEGRAM_NOTIFY_SECRET` (telegram-monitor; without them a warning is only logged). It needs migration `20261227_011_derivatives_5m.sql` and at least one coin with `derivatives_5m` loaded, else it stops.
Log: `tick` after each round (rows written, connections lost so far), `corrected` per coin and day, `lost`, `no_series`, `file_failed`, `tick_failed`, `redis_failed`, `watch`.

Tests: `TEST_DATABASE_URL=postgresql://... TEST_REDIS_URL=redis://... pytest apps/asset-derivative-feed` (an empty scratch PostgreSQL and Redis: both are emptied). A running service against other readers:
`verification/asset_door/derivatives_5m_check.py`. Deploy: `apps/asset-derivative-feed/deploy.sh`, with the user's confirmation; order and way back: EXEC.md EXEC-ASSET-DERIVATIVES.
