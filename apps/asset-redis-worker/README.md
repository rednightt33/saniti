# asset-redis-worker: the live prices of the asset door (EXEC-ASSET-DOOR F4)

Keeps today and the two UTC days before of every active 24/7 asset in `Redis-Assets`, from TradingView's anonymous chart socket: one 5m
series per asset, the other timeframes summed from it. Postgres-Assets is only read (login `asset_live_login`, role `asset_reader`);
`asset-price-cron` stays its only writer. The keys, the channel and the reader's rules are at the top of `worker.py`.

- **Compact form.** One hash per asset and timeframe with short rows. The IDX form (one hash per candle) took 507 bytes a candle, this one
  about 97; it holds while a hash has at most 1,024 rows of 256 bytes (`--hash-max-listpack-*` of Redis-Assets,
  `test_a_window_fits_the_compact_form`).
- **Nothing breaks when something restarts.** Every (re)connect reads 75 hours again and writes only what differs; an empty Redis is noticed
  within 10 seconds and written anew. Every 6 hours each socket does so by itself; the log line `snapshot` counts what the held bars
  had wrong (`missed`, `price`, `volume`).
- **A coin without an answer** is asked for again 60 seconds after the connection, then after twice as long each time, alone and in a new
  chart session; the log line `unanswered` names it and `asked_again` counts it (ERRORS M1133).
- **The scope** is `asset_catalog` and `asset_venue`, read every hour at :05: a coin that left or changed exchange loses its bars first.
- **The daily check** (01:20 UTC, 08:20 WIB) compares yesterday with what the cron stored; Telegram (`Asset_Redis_Live`) when
  more than 0.05 % of the candles differ, are missing or are open, or 10 of one coin (UD563: TradingView itself gives a few in two versions);
  the log counts all of them, `told=` says whether a message went. Volume differences are counted in the log: TradingView corrects volumes later.
- **The sites read as a user of their own** (EXEC-CRYPTO-PAGES T3). With `REDIS_READER_USER` and `REDIS_READER_PASSWORD` set, the worker makes that
  Redis user at its first heartbeat and again every minute (a restarted Redis forgets users): the keys `asset:*` and the channel
  `asset:live`, reading only (`READER_RULES`); every write, other key, other channel and server command is refused
  (`test_the_sites_user_reads_these_keys_and_nothing_else`). edge-bff's `EDGE_ASSET_REDIS_URL` names it (`apps/edge-bff/app/live_prices.py` `AssetHub`).
- **`asset:delay`** holds the seconds TradingView holds each pair back, from its own answer at every connect (0 for all 486 on 2026-12-25): the page
  writes "Live" or "Delayed" from it.
- **An asset with trading hours** (`calendar` other than `24/7 UTC`) is left out with a log line: its day needs its own rule first.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Postgres-Assets as `asset_live_login` |
| `REDIS_URL` | Redis-Assets |
| `TELEGRAM_NOTIFY_URL`, `TELEGRAM_NOTIFY_SECRET` | telegram-monitor |
| `REDIS_READER_USER`, `REDIS_READER_PASSWORD` | the sites' read-only user (secret; at least 24 characters; both or neither) |
| `TV_SERIES_PER_SOCKET` (50), `RESNAPSHOT_S` (21600), `CHECK_AT` (`01:20` UTC) | only to change the default |
| `CHECK_ON_START=true` | the check once, 90 s after the start, in the log only |

Tests: `TEST_REDIS_URL=... TEST_DATABASE_URL=... python -m pytest` (both databases are emptied). Deploy: `apps/asset-redis-worker/deploy.sh`.
