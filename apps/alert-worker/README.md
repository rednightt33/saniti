# alert-worker

The EDGE alert worker (EXEC-TERMINAL-ALERTS A5; the user's go 2026-12-17: "Go 1A 2A", decision 3A "a new alert-worker
service"). A private HTTP service that reads the Terminal's alerts on every bar: edge-bff (`app/alerts.py`) is its only
caller, and it reaches only terminal-api (the published files) and the Redis of idx-redis-worker (the live bars,
read-only). The contract it serves: [`apps/edge-bff/alerts/CONTRACT.md`](../edge-bff/alerts/CONTRACT.md).

## What it does

- **Holds each site's alerts** (beta and live apart) as edge-bff hands them in `POST /v1/exchange` (only when they
  changed), with each drawing condition's drawing as saved (`src/sites.ts`). A restart holds nothing: the next exchange
  answers `resend` and edge-bff hands the feed again; the alerts' states come with it (edge-bff keeps them).
- **Reads every alert every `ALERT_EVAL_SECONDS`** (`src/loop.ts`): for each (ticker, timeframe) the published bars from
  terminal-api through the backtest worker's client (`src/market.ts`), the live bars from Redis joined by their links
  (`src/live.ts`, the Terminal's rule: the stored bars win, a broken link takes nothing), each condition on every bar
  (`src/conditions.ts`), and the trigger (`src/engine.ts`). Firings wait for edge-bff's acknowledgement.
- **No formula of its own.** A test condition is the shared grammar (Screener core `bindCondition` + `conditionSignal`,
  with the A1 additions `crosses` and `channel`) on the series the Backtest reads (`backtest-worker/src/grammar.ts`
  `seriesOfRef`: IHSG, the whole broker history, today's broker classification, the point-in-time Flow versions); a
  drawing condition reads the drawing per bar from `apps/edge-bff/shared/alert-geometry.ts` (the module the Terminal's
  dialog uses too) with the backtest core's `compare` and `channel`.
- **Timeframes:** 5m, 15m, 1h, 4h (published intraday bars + Redis's bars of the timeframe), 1D (daily + Redis's D bar),
  1W and 1M (built from the daily bars by the Terminal's `aggregateRows`).

## Routes

| Route | |
|---|---|
| `GET /health` | open: the sites' counts (alerts, unreadable, firings waiting), whether live bars are read, the last reading |
| `POST /v1/validate` | key: an alert's conditions checked and normalized, or `{ok: false, error}` naming the field and the fix |
| `POST /v1/exchange` | key: the feed when it changed, the acknowledgements; answers the firings and the changed states |

The key is `x-alert-worker-key` = `ALERT_WORKER_KEY` (the same value as edge-bff's `ALERT_WORKER_KEY`).

## Configuration

`src/config.ts` lists every variable. Required: `ALERT_WORKER_KEY` (32 characters or more), `TERMINAL_URL`,
`TERMINAL_PROXY_KEY`, `ALERT_FILE_ORIGIN` (the bucket origin, as the backtest worker's `BACKTEST_FILE_ORIGIN`). Optional:
`LIVE_REDIS_URL` (the read-only Redis user, as edge-bff's `LIVE_REDIS_URL`; without it the alerts read the published bars
only), `ALERT_EVAL_SECONDS` (15), `ALERT_REFRESH_SECONDS` (300), the cache and HTTP limits. A missing or invalid variable
stops the start with a message that names it, never its value.

## Run and test

```bash
npm test
```

Node 22, no npm dependency; the start command and the tests load the backtest worker's module loader
(`../backtest-worker/loader/register.mjs`), so the Terminal's sources resolve as under Vite. CI runs the suite in
`.github/workflows/backtest-lookahead.yml` (job `alert-worker`). `tests/image-imports.test.ts` checks that the
Dockerfile copies every module the start command loads (ERRORS M405).

## Deploy

Not deployed yet (EXEC-TERMINAL-ALERTS M1, with the user's confirmation): a new Railway service `alert-worker` built
from `apps/alert-worker/Dockerfile` (build context the repository root), private network only, its variables as above;
then edge-bff's `ALERT_WORKER_URL` and `ALERT_WORKER_KEY`. One replica: the feed and the waiting firings are in memory
(a second replica would read every alert twice; edge-bff would still write each firing once).

## Limits known now

- One reading costs one Redis read per (ticker, timeframe) and, every `ALERT_REFRESH_SECONDS`, one terminal-api manifest
  per (ticker, timeframe); a condition is computed again only when its bars or the alert changed.
- A Flow value is computed on the whole broker history at every new data date (as the Backtest reads it); a Flow alert is
  1D, once or once per bar (edge-bff refuses the others).
