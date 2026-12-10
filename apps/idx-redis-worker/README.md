# IDX 15m Redis worker (pilot)

EXEC-IDX-REDIS-PILOT (the user 2026-12-07: "C", the pilot from the package `idx_redis_pilot.zip`). A long-running
worker that subscribes to TradingView's 15-minute candles over its chart WebSocket and keeps every update in Redis. It
is a pilot: one timeframe, BBCA first. The user's choices (2026-12-10): **A**, Redis keeps the bars of the last 2 days
and Postgres stays the archive (`price_stock_idx_intraday`, written by `idx-intraday-cron` at 17:30 WIB); **X**, a bar's
hash is the last state TradingView sent for it. The worker writes nothing to Postgres.

## Where the tickers come from

The same table as the price crons: `public."IDX_Stock_Universe"`, read once at start (read-only transaction).

| Column | Use |
| --- | --- |
| `Ticker` | the name in the Redis key and in `IDX_PILOT_TICKERS` (IHSG, not COMPOSITE) |
| `TradingView Symbol` | what is sent to TradingView (IHSG → `IDX:COMPOSITE`) |
| `Security Type` | `index`: no split adjustment and the bar may come without volume (stored `"null"`), as in the daily cron; a stock bar without volume is dropped and logged |

A row with no ticker is ignored; a row whose TradingView symbol is empty or not `IDX:...` is skipped and counted in the
`universe_skipped` log line, never fatal. A new ticker in the table is picked up at the next start, without code.

## Redis

- Key: `idx:ohlcv:15m:{Ticker}:{bar_open_s}` (bar start, Unix seconds).
- Hash fields: `bar_open_s`, `open`, `high`, `low`, `close`, `volume` (`null` for an index without volume),
  `received_at_ms`, `feed_delay_s` (`unknown` when the feed does not say), `ws_event` (`timescale_update` = snapshot,
  `du` = push), `status` (`live` or `closed`), and once closed `closed_at_ms` and `closed_by`.
- A bar is closed when the feed sends a later bar of the ticker (`closed_by=next_bar`), or when the clock passes its
  close + the delay the feed reports + 120 s (`closed_by=clock`: the lunch break and the end of the session). With the
  delay unknown only `next_bar` closes. A value sent for a closed bar still lands (the closing auction) and stamps
  `revised_after_close_ms`; the official bar is the cron's row in Postgres (`--compare`).
- TTL `REDIS_CANDLE_TTL_S` (default 172800, 2 days; the user 2026-12-10) from the last write. One pipeline per WebSocket frame.

## Variables

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | reference to the market-data Postgres (`${{Postgres.DATABASE_URL}}`) |
| `REDIS_URL` | reference to the Redis service (`${{Redis.REDIS_URL}}`) |
| `IDX_PILOT_TICKERS` | `BBCA` (default), a comma list of `Ticker`s, or `ALL` |
| `TV_TICKERS_PER_SOCKET` | `3` |
| `TV_MAX_SOCKETS` | `1`; the worker refuses to start when the scope needs more sockets |
| `REDIS_CANDLE_TTL_S` | `172800` (2 days, the user 2026-12-10) |

## Checks

```bash
python idx_redis_worker.py --verify-universe     # counts, skipped rows, the selected tickers and their TradingView symbols
python idx_redis_worker.py --check-redis BBCA    # the two newest candles of a ticker in Redis
python idx_redis_worker.py --compare BBCA [--date 2026-12-10]   # closed Redis bars against the cron's 15m rows
```

`--compare` (after 17:30 WIB, when `idx-intraday-cron` has written the session) reports the bars missing on either
side, the Redis bars not closed, and every bar whose open, high, low, close or volume differs (relative 1e-9).

Logs: `ready` (Postgres read and Redis PING passed), `socket_connected`, `bar_written` (a new bar), `bar_dropped`,
`bar_closed` (with `by=next_bar` or `by=clock`), `shard_retry` (reconnect with backoff 2-60 s, then the last two candles are requested again; a longer gap needs a
separate backfill).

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

## Known limits

- Anonymous access (`unauthorized_user_token`, the same as the price crons): IDX data arrives 600 s late
  (`feed_delay_s=600`, measured 2026-12-07).
- TradingView's chart WebSocket is not an official API and no licence is recorded
  (`verification/edge_multiuser/data_terms_exposure.md`, T1). Not a production feed until that is settled.
- Socket capacity for the whole universe is not measured; raise `TV_MAX_SOCKETS` only from measurements.
- After a reconnect the new socket does not know which bars this process closed: TradingView's snapshot rewrites them
  (status stays `closed`, `closed_at_ms` stays the first) without `revised_after_close_ms`. In the IDX run of
  2026-12-10 the final values equalled TradingView's history; whether a re-send changed a value was not measured.
- Memory grows about 1 MB per reconnect (IDX run 2026-12-10: 28 reconnects, 57.7 → 83.9 MB); the cause is not found.

## Tests

`python -m pytest -q test_idx_redis_worker.py` (CI: `.github/workflows/backend-tests.yml`, job `idx-redis-worker`).
