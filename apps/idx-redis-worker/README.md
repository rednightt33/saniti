# IDX Redis worker (5m, 15m, 1h, 4h, D)

EXEC-IDX-REDIS-PILOT. A long-running worker that subscribes to TradingView's IDX candles over its chart WebSocket and
keeps every change in Redis, for the Terminal's live last bar (tahap 1, the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai
saran, lanjut tahap 1"). The user's choices (2026-12-10):

- **A**: Redis keeps the bars of the last 2 days; Postgres stays the archive (`Price_Stock_Indonesia_IDX` from
  `idx-price-cron`, `price_stock_idx_intraday` from `idx-intraday-cron`). The worker writes nothing to Postgres.
- **X**: a bar's hash is the last state TradingView sent for it.
- Real time means 1:1 with TradingView, with its 10-minute delay for IDX (`feed_delay_s=600`).
- Hand-off follows the data: a page takes the stored bars, and Redis only for the bars newer than the newest stored one.
- **D-1 A**: the sites read Redis directly, with a read-only Redis user this worker keeps (below).

## Scope (derived from the data, no list in code)

| Timeframe | Tickers | Source |
| --- | --- | --- |
| D | every usable row of `public."IDX_Stock_Universe"` (stocks, funds, indexes; 951 on 2026-12-10) | TradingView's own daily series |
| 5m, 15m | the rows `idx-intraday-cron` keeps intraday bars for: every non-index row, plus the indexes that already have bars in `price_stock_idx_intraday` (IHSG); 908 on 2026-12-10 | TradingView's own 5 and 15 |
| 1h, 4h | the same as 15m | summed from the 15m bars |

The intraday rule is the cron's own (`apps/idx-price-cron/intraday_update.py`, `intraday_scope` and `intraday_indexes`);
`test_intraday_rule_is_the_crons` executes the cron's function and compares the SQL, so a change there turns CI red.

1h and 4h are summed from 15m (open of the first, highest high, lowest low, close of the last, volume summed) in buckets
counted from the session start TradingView reports (`0900`, `Asia/Bangkok`, UTC+7 as Jakarta): 1h buckets are the clock
hours, 4h buckets start at 09:00 and 13:00. The 1h and 4h bars the cron stores from TradingView's own 60 and 240 equal
these sums: 0 differences on 2026-12-10 (5,352 1h, 1,675 4h) and 2026-12-04 (4,616, 1,674). D stays TradingView's own
series: a sum of the 15m bars differs from the stored daily bar (2026-12-10, 854 tickers: open 262, volume 602).

An anonymous chart session holds one series (a second `create_series` returns "exceed limit of series in the session",
probed 2026-12-10), so each (ticker, timeframe) is a chart session and `TV_SERIES_PER_SOCKET` sessions share a socket:
951 + 908 x 2 = 2,767 series, 56 sockets of 50.

Rows as in the price crons: a row is keyed by its `Ticker`; `TradingView Symbol` is only what is sent (IHSG →
`IDX:COMPOSITE`); an index is asked without split adjustment and may come without volume (stored `"null"`); a stock bar
without a nonnegative volume is dropped and logged (`bar_dropped`); an unusable row is skipped and counted
(`universe_skipped`), never fatal. The universe is read again every day at `IDX_RELOAD_AT` (Jakarta); a changed scope
restarts the sockets with the bars in memory kept.

## Redis

- `idx:ohlcv:{tf}:{ticker}:{bar_open_s}` (hash): `open`, `high`, `low`, `close`, `volume` (`null` for an index without
  volume), `seq`, `prev_s` (the bar's link, below; `null` when not known), `end_s` (when the bar ends on the exchange's clock, Unix
  seconds: its open plus its length, at most the session's end of TradingView's trading hours; `null` for a daily bar
  whose hours TradingView did not send; a reader's countdown to the candle's close), `received_at_ms`, `feed_delay_s` (`unknown`
  when the feed does not say), `ws_event` (`timescale_update` = snapshot, `du` = push, `derived` = 1h/4h), `status`
  (`live` or `closed`), and when they apply
  `closed_at_ms`, `closed_by` (`next_bar` or `clock`), `revised_after_close_ms`.
- `idx:bars:{tf}:{ticker}` (sorted set): the bars held, member and score `bar_open_s`, so a reader never SCANs.
- Channel `idx:live`: after the keys are written, one JSON list of the bars that changed,
  `{tf, t, b, o, h, l, c, v, st, seq, p, e}` (`p` = `prev_s`, `e` = `end_s`, each null when not known). Pub/sub drops what a reader misses while away, so a reader loads the keys again
  after it reconnects (the keys are the truth) and keeps a bar's newest `seq`.
- `idx:worker:heartbeat` (hash, expires after 30 s): the worker's counters every 10 s (`sockets_planned`,
  `sockets_open`, `reconnects`, `frames`, `changes`, `last_frame_ms`, `series`, `ts_ms`, `rss_mb`).
- TTL `REDIS_CANDLE_TTL_S` (default 172800, 2 days) from the bar's first write; the sorted set drops members older than
  the TTL on every write.

Writing rules:
- A bar is written only when a value changes, so the snapshot TradingView sends again after a reconnect writes nothing.
- `seq` is Unix microseconds, strictly increasing within the process: a reader orders the changes of a bar by it.
- (Since 2026-12-30, ERRORS M1771: the clock counts only as far as the socket was heard, `known_to`; while the feed is away a bar stays live.)
- A bar is closed when a later bar of its series arrives (`next_bar`), or when the clock passes its end plus the delay
  the feed reports plus 120 s (`clock`); its end is its open plus its length, cut at the session's end (a D bar ends at
  16:30). With the delay unknown only `next_bar` closes. The first close stands (`closed_at_ms`, `closed_by` are set
  once); a later change (the closing auction) lands and stamps `revised_after_close_ms`.
- One transaction per batch (at most 1,000 bars), then one message. A failed write drops the bars from memory (and a
  failed close reopens the bar), so the next frame writes them again.
- At start, and after a scope change, the newest 32 bars of every series are read back from Redis (their links too): a
  restart neither reopens a closed bar nor writes what Redis already holds.

Links (solution B, ERRORS M667; the user 2026-12-11: "Bangun solusi B"):
- A bar's link `prev_s` is the open of the bar before it in TradingView's sequence, written only when the worker received
  both: a reader proves that the bars after a point are all there by following the links back to it, also when Redis has
  already dropped the older bars (the two-day TTL over a weekend). The Terminal joins its live bars to the stored history
  only that way (`apps/edge-bff/terminal/src/data/liveFeed.ts` `joinCheck`).
- In a snapshot each bar links to the bar before it in the snapshot; the snapshot's first bar keeps the link it holds
  (none when the worker did not hold it: after a gap longer than the snapshot, or at a first start without Redis).
- A pushed bar (`du`) newer than every bar received links to the newest one, once the socket's snapshot came; a bar
  pushed before it, after a reconnect, has none.
- A 1h or 4h bar links to the bucket of its first 15m bar's link, when every 15m bar in it links to the one before.
- A change of the link alone is written as `ws_event` unchanged with only the values, `seq` and `prev_s` (event `link`);
  a bar dropped by a failed write keeps its link for when it comes again.

## The database login (plan 1.3)

The worker reads three tables and nothing else: `IDX_Stock_Universe` (its scope), `price_stock_idx_intraday` (which
indexes have intraday bars; the daily check of 5m to 4h) and `Price_Stock_Indonesia_IDX` (the daily check of D).
Migration `database/migrations/20261210_100_idx_live_reader.sql` makes the NOLOGIN role `idx_live_reader` with SELECT
on exactly those three (it fails when the role would reach any other relation, PUBLIC grants included), and
`scripts/provision_idx_redis_worker_login.py` (admin `DATABASE_URL`, `IDX_REDIS_WORKER_DB_PASSWORD` of at least 32
characters, neither printed) makes `idx_redis_worker_login`: a member of that role only, read-only by default, 30 s
statements, at most 3 connections. The worker's `DATABASE_URL` is then built from that login; the admin URL is never
given to it.

## The sites' read-only user (D-1 A)

With `REDIS_READER_USER` and `REDIS_READER_PASSWORD` set (both or neither), the worker creates or updates that Redis
user at start and again every minute (a Redis restart forgets users made with `ACL SETUSER`). Its rules: keys
`idx:*` only, the channel `idx:live` only, and the commands `GET EXISTS TTL TYPE HGET HMGET HGETALL ZRANGE ZREVRANGE
ZRANGEBYSCORE ZREVRANGEBYSCORE ZCARD SUBSCRIBE UNSUBSCRIBE` plus the connection commands. Checked on Redis 7.0.15
(2026-12-10): reads and `SUBSCRIBE idx:live` pass; `HSET`, `DEL`, `PUBLISH`, `KEYS`, `ACL`, `FLUSHALL`, another key
prefix and another channel are refused (`NoPermissionError`).

## Variables

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | the market-data Postgres as `idx_redis_worker_login` (below), set on Railway only; read-only transactions |
| `REDIS_URL` | reference to the Redis service (`${{Redis.REDIS_URL}}`) |
| `IDX_TICKERS` | `ALL` (default) or a comma list of `Ticker`s, for a test |
| `TV_SERIES_PER_SOCKET` | `50` |
| `TV_MAX_SOCKETS` | `60`; the worker refuses to start when the scope needs more sockets |
| `TV_STAGGER_MS` | `500`, the pause between the sockets' first connections |
| `REDIS_CANDLE_TTL_S` | `172800` (2 days, the user 2026-12-10) |
| `IDX_RELOAD_AT` | `08:30` (Jakarta), the daily universe reload |
| `IDX_CHECK_AT` | `20:30` (Jakarta), the daily check of Redis against the database (below) |
| `TELEGRAM_NOTIFY_URL`, `TELEGRAM_NOTIFY_SECRET` | references to telegram-monitor's `/notify` URL and its secret (secret; Railway only) |
| `REDIS_READER_USER`, `REDIS_READER_PASSWORD` | the sites' read-only user (secret; Railway only) |

## Checks

```bash
python idx_redis_worker.py --verify-universe                    # scope counts: daily, intraday, series, sockets
python idx_redis_worker.py --check-redis BBCA --tf 5m           # the two newest bars of a ticker in Redis
python idx_redis_worker.py --compare BBCA --tf 1h [--date 2026-12-10]   # closed Redis bars against the crons' rows
```

`--compare` (after the crons have written the session: `idx-intraday-cron` 17:30 WIB for 5m/15m/1h/4h, `idx-price-cron`
for D) reports the bars missing on either side, the Redis bars not closed, and every bar whose open, high, low, close or
volume differs (relative 1e-9).

## The daily check (plan 1.6, the user 2026-12-10)

Every day at `IDX_CHECK_AT` (20:30 WIB: after `idx-intraday-cron` 17:30, `idx-price-cron` 17:00 and the publisher's
19:00 run, before Redis's two days run out) the worker compares the session's closed Redis bars of the whole scope with
the database: `price_stock_idx_intraday` for 5m, 15m, 1h and 4h (one indexed read per timeframe, 414 ms for 5m on
2026-12-10 by EXPLAIN ANALYZE) and `Price_Stock_Indonesia_IDX` for D (keyed by `source_bar_time`, 0.35 ms). Per
timeframe it counts the tickers, the database's bars, the closed Redis bars, those that match, and four kinds of
difference: `differing` (open, high, low, close or volume, relative 1e-9), `missing_in_redis`, `missing_in_postgres`,
`not_closed`; the 25 largest items (ticker and timeframe) go with it. A day without daily rows (a weekend, a holiday) is
skipped (`check_skipped`).

- A session with a difference, or a check that failed, goes to Telegram through telegram-monitor (source
  `IDX_Redis_Check`, execution id `idx-redis-check-YYYY-MM-DD`, a manual run `idx-redis-check-manual-YYYY-MM-DD-HHMM`;
  telegram-monitor's README). A clean session sends
  nothing; the log has `check_done` with the totals.
- Redis is only read and the database only read (read-only transactions); nothing is repaired. A difference is looked
  at with `--compare` and recorded in ERRORS_AND_SOLUTIONS.md.

```bash
python idx_redis_worker.py --daily-check [--date 2026-12-10]          # the report as JSON (nothing sent)
python idx_redis_worker.py --daily-check --date 2026-12-10 --send     # and to Telegram, clean or not (manual id)
```

Logs: `check_done` (totals per timeframe, problems), `check_skipped`, `check_failed`.

Logs: `ready` (scope, series, sockets, bars restored, reader on/off), `universe_skipped`, `bar_dropped`, `socket_retry`
(reconnect with backoff 2-60 s; the socket's first series, the error, who closed it: `by=server` with the close code TradingView or a proxy sent, `by=none` when the connection dropped without a close frame; and `lived_s`), `sweep_failed`, `heartbeat_failed`, `stats` (once a minute), `scope_unchanged`,
`scope_changed`, `scope_reload_failed`.

## Memory (measured 2026-12-10)

From the 15m bars of all 843 IDX stocks of the session of 2026-12-09 (TradingView, 15,261 bars, 836 stocks, median 22
bars a stock) written to a local Redis 7.0 (`listpack` hashes):

| Data | Per bar | Per session | 2 days |
| --- | --- | --- | --- |
| OHLCV + status (this worker) | about 354 B | 5.4 MB | about 11 MB |
| Footprint, one volume per price level | about 159 B | 2.4 MB | about 5 MB |
| Footprint, buy and sell per price level | about 199 B | 3.0 MB | about 6 MB |

A 15m bar spans 2.3 price levels on average (p90 4, p99 9, max 65; IDX tick sizes). The worker process held about
44 MB of memory with 3 tickers; with BINANCE:BTCUSDT (about 0.8 updates a second) 28.2 MB before
connecting and 34.9 MB flat over 3 minutes. No anonymous TradingView source of the footprint (volume per price level, buy and sell)
is known: the estimate sizes the storage only.

Scale run 2026-12-10 (the user: "500, 600, 700, 800 stiker cryptocurrency"): the 800 Binance pairs with the largest
24 h value on TradingView, 50 per socket, 3 minutes each, local Redis. Worker memory at the end: 500 → 46.4 MB, 600 →
49.1, 700 → 51.6, 800 → 54.0 (about 25 KB more per ticker, about 1.3 MB per socket of 50); every ticker got data, no
reconnect, no symbol error, about 180-190 writes a second in all. Redis for crypto (96 bars a day) at 354 B a bar:
about 27 MB a day for 800 pairs, 54 MB for 2 days; for 800 IDX stocks (about 22 bars a day) about 11 MB for 2 days.

Endurance run 2026-12-10 (1 hour, the same 800 pairs, 16 sockets): worker 56.2 → 67.7 MB, CPU 4.2-5.1 %, 156-200
writes a second, no bar dropped; TradingView closed a socket 8 times (all in the last 9 minutes), each back in about
2.5 s, and memory rose about 1-2 MB per reconnect. The 4,000 closed bars equal TradingView's 15m history read afterwards
(0 differ, 0 missing); a gap in Redis is a 15 minutes without trades (TradingView has no bar either).

Latency 2026-12-10 (2 minutes of BINANCE:BTCUSDT beside Binance's own trade stream): TradingView sent 101 pushes
(one every 0.8 s at the median, p90 1.6 s) while Binance made 6,694 trades; a push arrived about 0.7 s (median, p90
1.1 s) after the newest Binance trade at its close price (a lower bound: the push may reflect an older trade at that
price); receive to Redis written took 0.74 ms (median, p90 1.3 ms, local Redis). Binance's own stream arrived 78 ms after
its trade time here, so the clocks agree to well under 0.1 s.

IDX live run 2026-12-10 14:37-16:35 WIB (the user: "Coba sekarang uji untuk ticker IDX.. Karena delay 10 menit, I think
candle juga close 10 menit lebih lambat"): every IDX stock of TradingView's scanner (843) and IHSG, 17 sockets, local
Redis. Every symbol reported `feed_delay_s=600`. A bar closed 10-11 minutes after its end: by `next_bar` at a median of
623-629 s (p90 691-701 s) for the bars 14:15-15:30, by `clock` at 723-738 s (600 s delay + 120 s grace + the 30 s sweep)
for the stocks without a trade in the next bar. The last bar of the session is 16:00 (the closing auction): the 15:45 bar
closed when it arrived (611 s after 16:00), and the 16:00 bar closed by `clock` at about 16:27 WIB. All 6,253 closed bars
equal TradingView's 15m history read at 16:35 (OHLC and volume, IHSG without volume; 0 differ, 0 TradingView bars of
14:15-16:00 missing in Redis). Redis 3.5 MB at the end; CPU about 2 %. TradingView closed a socket 28 times
(`ConnectionClosedError`, from 15:10 WIB, each back in about 2 s, no bar lost); the worker's memory went 57.7 MB (flat for
the first 33 minutes) to 83.9 MB, rising about 1 MB per reconnect (open: not yet known whether it levels off, nor what
holds it; the test harness also kept a timing table and read its log every minute).

Memory per reconnect, found and fixed 2026-12-10 (tahap 1, gap 2). A trace of the first worker (400 Binance pairs, 8
sockets cut every 70 s) held the closed sockets: 56 of them after 48 cuts, the process 56 → 128 MB; one full garbage
collection dropped them to 17 and Python's own memory to 13 MB, but the process kept 129 MB. Cause: websockets' connection
refers to itself (its `LoggerAdapter` carries the connection; the keepalive task's `CancelledError` holds its frame), so a
closed socket is freed only by the collector's oldest generation, which runs seldom, and the freed memory stays with the
allocator. Fix: after sockets end (2 s later, so the sockets TradingView drops together are one pass) the worker runs
`gc.collect()` and glibc's `malloc_trim(0)` (`release_memory`, `reaper`). The same trace on this worker (400 pairs as D,
15m and 5m: 1,200 series, 24 sockets, every socket cut every 70 s, 13 minutes): 240 cuts, open connections 24-25 the
whole time, Python's memory 21.5 → 21.9 MB, the process 96.4 → 99.2 MB (about 0.01 MB a reconnect, was about 1 MB), no bar
dropped, no error.

## Known limits

- Anonymous access (`unauthorized_user_token`, the same as the price crons): IDX data arrives 600 s late
  (`feed_delay_s=600`, measured 2026-12-07).
- TradingView's chart WebSocket is not an official API and no licence is recorded
  (`verification/edge_multiuser/data_terms_exposure.md`, T1). The user accepted the risk for the beta and the live site
  (2026-12-10).
- Socket capacity for the whole scope (2,767 series, 56 sockets) is measured during an IDX session before the beta
  deploy; raise `TV_MAX_SOCKETS` only from measurements.
- A reconnect re-requests the last bars of each series (2 D, 24 15m, 2 5m); a gap longer than that is filled only by
  the crons' archive, which the pages read first.

## Tests

`python -m pytest -q test_idx_redis_worker.py` (CI: `.github/workflows/backend-tests.yml`, job `idx-redis-worker`).
