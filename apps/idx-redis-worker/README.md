# IDX 15m Redis worker (pilot)

EXEC-IDX-REDIS-PILOT (the user 2026-12-07: "C", the pilot from the package `idx_redis_pilot.zip`). A long-running
worker that subscribes to TradingView's 15-minute candles over its chart WebSocket and keeps every update in Redis. It
is a pilot: one timeframe, BBCA first, data kept 24 hours. It writes nothing to Postgres; the daily and intraday
history stay with `apps/idx-price-cron`.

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
  `du` = push).
- TTL `REDIS_CANDLE_TTL_S` (default 86400) from the last write. One pipeline per WebSocket frame.

## Variables

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | reference to the market-data Postgres (`${{Postgres.DATABASE_URL}}`) |
| `REDIS_URL` | reference to the Redis service (`${{Redis.REDIS_URL}}`) |
| `IDX_PILOT_TICKERS` | `BBCA` (default), a comma list of `Ticker`s, or `ALL` |
| `TV_TICKERS_PER_SOCKET` | `3` |
| `TV_MAX_SOCKETS` | `1`; the worker refuses to start when the scope needs more sockets |
| `REDIS_CANDLE_TTL_S` | `86400` |

## Checks

```bash
python idx_redis_worker.py --verify-universe     # counts, skipped rows, the selected tickers and their TradingView symbols
python idx_redis_worker.py --check-redis BBCA    # the two newest candles of a ticker in Redis
```

Logs: `ready` (Postgres read and Redis PING passed), `socket_connected`, `bar_written` (a new bar), `bar_dropped`,
`shard_retry` (reconnect with backoff 2-60 s, then the last two candles are requested again; a longer gap needs a
separate backfill).

## Known limits

- Anonymous access (`unauthorized_user_token`, the same as the price crons): IDX data arrives 600 s late
  (`feed_delay_s=600`, measured 2026-12-07).
- TradingView's chart WebSocket is not an official API and no licence is recorded
  (`verification/edge_multiuser/data_terms_exposure.md`, T1). Not a production feed until that is settled.
- Socket capacity for the whole universe is not measured; raise `TV_MAX_SOCKETS` only from measurements.

## Tests

`python -m pytest -q test_idx_redis_worker.py` (CI: `.github/workflows/backend-tests.yml`, job `idx-redis-worker`).
