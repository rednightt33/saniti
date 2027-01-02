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
  (`src/live.ts`, the Terminal's rule: the stored bars win, a broken link takes nothing), each condition's series on
  every bar and its signal on the bars the alert has not read yet (`src/conditions.ts`; "What a reading costs" below),
  and the trigger (`src/engine.ts`). Firings wait for edge-bff's acknowledgement.
- **No formula of its own.** A test condition is the shared grammar (Screener core `bindCondition` + `conditionSignal`,
  with the A1 additions `crosses` and `channel`) on the series the Backtest reads (`backtest-worker/src/grammar.ts`
  `seriesOfRef`: IHSG, the whole broker history, today's broker classification, the point-in-time Flow versions); a
  drawing condition reads the drawing per bar from `apps/edge-bff/shared/alert-geometry.ts` (the module the Terminal's
  dialog uses too) with the backtest core's `compare` and `channel`.
- **Timeframes:** 5m, 15m, 1h, 4h (published intraday bars + Redis's bars of the timeframe), 1D (daily + Redis's D bar),
  1W and 1M (built from the daily bars by the Terminal's `aggregateRows`).
- **Coins (EXEC-COIN-ALERTS):** `src/coins.ts` reads an instrument of the asset door with the readers the AI traders' engine has (`apps/asset-indicator-worker/src/files.ts`, `live.ts`): the published candles, those of Redis-Assets after them,
  joined by their links, on the coin's own clock (UTC, a week to its Sunday, 30m too). `src/contract.ts` makes a futures indicator a series of the grammar: the Terminal's formulas on the page's own rows (`derivativeRows.ts`), whole candles
  alone. `tests/coins.test.ts` holds every output of every indicator equal to what the pane draws.
- **The lab indicators of a share** (EXEC-BREAKOUT-ALERTS; Exhaustion, Breakout Quality, Absorption, Trapped Buyers): the same kind of series, the Terminal's own formulas (`terminal/src/app/lab/shares`). What the prices alone tell is judged when the candle has closed
  (`loop.ts`); what reads the brokers and HAKA/HAKI is a Flow alert whose days are those with both files (`conditions.ts` `dataDaysOf(c, true)`; `market.ts` loads `trade_flow` for these alone). Proof on real rows: `verification/terminal_api/alerts/share_replay/run.mjs`.
  The Trade Flow indicators FL58 to FL62 come through the same door, made from their registry entries (EXEC-TRADE-FLOW-IND UD641); proof on real rows against a count of its own: `run_trade.mjs` and `count_trade.py` beside it.
- **The point-in-time Flow lines** (`src/pit.ts`: Buy VWAP · Anchored and its kind): a series the worker gives the grammar itself, so what the check takes is what the reading reads, and each line is computed once per published broker data (ERRORS M2069).

## Routes

| Route | |
|---|---|
| `GET /health` | open: the sites' counts (alerts, unreadable, firings waiting), whether live bars are read and when the live source last answered and failed (`live_source`), the last reading (`last_cycle`, its `ms`), the budget (`cycle_budget_ms`), the readings in a row over it (`slow_cycles`) and since when (`slow_since`) |
| `POST /v1/validate` | key: an alert's conditions checked and normalized, or `{ok: false, error}` naming the field and the fix |
| `POST /v1/exchange` | key: the feed when it changed, the acknowledgements; answers the firings and the changed states |

The key is `x-alert-worker-key` = `ALERT_WORKER_KEY` (the same value as edge-bff's `ALERT_WORKER_KEY`).

## Configuration

`src/config.ts` lists every variable. Required: `ALERT_WORKER_KEY` (32 characters or more), `TERMINAL_URL`,
`TERMINAL_PROXY_KEY`, `ALERT_FILE_ORIGIN` (the bucket origin, as the backtest worker's `BACKTEST_FILE_ORIGIN`). Optional:
`LIVE_REDIS_URL` (the read-only Redis user, as edge-bff's `LIVE_REDIS_URL`; without it the alerts read the published bars
only), `ASSET_REDIS_URL` (the read-only user of Redis-Assets, as edge-bff's `EDGE_ASSET_REDIS_URL`; without it the coins' alerts read the published candles, a day behind), `ALERT_EVAL_SECONDS` (15), `ALERT_REFRESH_SECONDS` (300), `ALERT_CYCLE_BUDGET_MS` (5000: the longest one reading of every alert should take; EXEC-ALERT-LINE-GAP step 7), the cache and HTTP limits. A missing or invalid variable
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

**Its lock to branch `live` is open since 2026-12-30, until `live` moves with the alerts of coins (EXEC-COIN-ALERTS, UD1055 "A", UD1058 "Ok sure"; LIVE_PROMOTION.md section 1b).** It still serves both sites, so it does not follow `main` either: it is **pinned to one commit of `main`**
(Railway: Settings, Source; `connect-service-source` with `commitSha`), and no push of anybody reaches it. A new version of it: the user's go, a commit that is on `main` and runs on the beta, the source connected again to that commit, `/health` and an alert of both sites read back. Never `railway up`.
It reads `terminal-api` meanwhile (the coins' files with their contract; `terminal-api-live` has none of them). **Locked again** as in section 1b step 4, together with the move of `live`: `TERMINAL_URL` and `TERMINAL_PROXY_KEY` back to `terminal-api-live`, the source to branch `live`; `python3 scripts/engine_lock.py` says when it holds.

Railway service `alert-worker` (`bdc23616-da8f-43ae-97db-1ec52416987b`, created 2026-12-17 in EXEC-TERMINAL-ALERTS
M1 with the user's "Go M1"), private network only (`http://alert-worker.railway.internal:8080`). Not connected to
GitHub: each deploy is a CLI upload, with the user's confirmation, from a commit that contains the latest `origin/main`:
`git archive <commit>` of the Dockerfile's COPY paths plus `apps/alert-worker/Dockerfile` and
`apps/alert-worker/railway.json`, both also copied to the upload's root (Dockerfile build, `/health` check, one replica),
then `railway up <dir> --path-as-root --service alert-worker --environment dev`. One replica: the feed and the waiting
firings are in memory (a second replica would read every alert twice; edge-bff would still write each firing once).

Its variables (names only; RAILWAY_CHANGELOG.md 2026-12-17): `ALERT_WORKER_KEY` (its own secret, which edge-bff
references as `${{alert-worker.ALERT_WORKER_KEY}}`), `TERMINAL_URL` (`http://terminal-api.railway.internal:8080`),
`TERMINAL_PROXY_KEY` (`${{terminal-api.TERMINAL_SERVICE_KEY_ALERT_WORKER}}`: its own terminal-api service account,
UD340 A, migration `20261217_012`), `ALERT_FILE_ORIGIN` (`${{backtest-worker.BACKTEST_FILE_ORIGIN}}`), `LIVE_REDIS_URL`
(idx-redis-worker's read-only user, as edge-bff's `EDGE_LIVE_REDIS_URL`), `PORT` 8080. The beta's edge-bff holds
`ALERT_WORKER_URL` and `ALERT_WORKER_KEY`; the live site's does not yet (UD341: one worker for both sites, or
`alert-worker-live` reading `terminal-api-live`).

## Reading time against its budget (EXEC-ALERT-LINE-GAP step 7)

The user, 2026-12-18: "waktu putaran di /health worker dan peringatan Telegram bila melewati anggaran". Each finished
reading is counted once against `ALERT_CYCLE_BUDGET_MS` (`src/server.ts` `CycleBudget`, by the loop's tick and by
`/health`): one over it adds one to `slow_cycles` (`slow_since` is the first one's start), one within it sets both back
to 0 and null. The log says `alert_cycle_over_budget` at the first reading over and `alert_cycle_within_budget` at the
first within after a run. The beta's edge-bff reads `/health` every minute and tells Telegram at three readings in a
row over the budget, at a live source failing for five minutes, and when both are normal again
(`apps/edge-bff/app/alert_health.py`). The load test (`scripts/loadtest.ts`) measures the same `ms`.

What is not read is told (ERRORS M1767): `blind` of `/health` counts the alerts by reason and since when, the answer of `/v1/exchange` names each, and the person sees it on the alert. The price is the price now only while its writer is heard (`src/feed.ts`).

## Limits known now

- One reading costs one Redis read per (ticker, timeframe) and, every `ALERT_REFRESH_SECONDS`, one terminal-api call
  per (ticker, timeframe) for the names of its files (`/bundle`; a file is read only when it is a new one); a condition
  is computed again only when its bars or the alert changed.
- A coin's futures figures: nothing is asked of Redis between two closes of 5 minutes. 120 alerts on 12 coins in three timeframes (36 pairs, real files, 30 December 2026): the process 300 MB with the image's two limits
  (544 without them), 0.022 vCPU, no reading over 2.8 s, the first one after a start.
- A coin's open interest or accounts are waited for up to 15 minutes, by the conditions that read them (`src/contract.ts` `contractNeed`); a candle whose reading never comes is unknown (3 of 253 candles of 5 minutes on 30 December 2026 came after 120 seconds).
- Memory: 1,000 pairs of a coin and a timeframe, 60 MB of text and 816 MB of numbers; what nobody reads for 10 minutes is let go (ERRORS M1764). More than that has not been measured.
- A price that touches a level between two readings (about 15 seconds apart) is seen by the candle's high and low (`src/touch.ts`, UD1071): of the forming candle and the one that closed last. Of the older candles read after an outage only the close is judged. What it costs: 2,500 stock alerts
  whose prices all moved, 1.0 second of processor for a reading in place of 0.6 (30 December 2026).
- A Flow value is computed on the whole broker history at every new data date (as the Backtest reads it); a Flow alert is
  1D, once or once per bar (edge-bff refuses the others).

## What a reading costs (EXEC-ALERT-LINE-GAP, the user 2026-12-18: "buat alert worker jadi efisien dan murah")

Railway bills the memory the process holds and the processor time it uses, so the worker keeps and computes only what
an alert's rules read. The rules themselves (CONTRACT.md 2.2, 2.3; `src/engine.ts`) did not change: the load test prints
a `digest` of every firing and state per scenario, and it is the same before and after.

- **A kept reading is small** (`src/loop.ts` `evaluate`, `tailOf`): the signal and the message values of the bars the
  alert's state has not read (step fires on no other bar: `tests/engine.test.ts`), and the frame's keys and closes. It
  holds nothing of the frame's Calc. An alert whose state went back (edge-bff handed an older one) is read again.
- **A series is computed on every bar, the signal only where it is read** (`src/conditions.ts` `ReadContext.from`,
  `signalReach`): an indicator's newest value is its value on the whole history, as the chart shows it; the comparison,
  cross, channel, window and `within` rules read a bar and a known number of bars before it, so they run on the newest
  bars only (`tests/dialog-contract.test.ts` reads every condition the dialog builds both ways).
- **A frame's Calc lets go when its alerts are read** (`releaseCalc`): its indicator outputs and series, and the Flow
  rows and rankings its lines were computed from (`backtest-worker/src/grammar.ts` `trimFlowShare`). The computed Flow
  lines stay, per published broker data, so a live bar computes no Flow line again.
- **The published files are decoded once** (`src/market.ts` `TerminalHistory`): every `ALERT_REFRESH_SECONDS` the worker
  asks terminal-api for the files' names; while they are the same, the kept bars and broker data are answered as they
  are (the same objects, so the Flow lines computed on them stay). A new price file alone keeps the broker data object.
- **The broker data of a once-a-day alert goes when it is read** (`TerminalHistory.release`, ERRORS M2070): the dates, the bars and the files' names stay, and the rows are loaded again only for an alert that has to read (new files, a new
  alert, a state put back). 100 alerts on 100 stocks of real sizes hold 12 MB in place of 397, read in 3 seconds. A stock with an alert of the live price against a broker line keeps its rows (5 to 7 MB on average, 26 MB for BBCA).
  The tickers first read together are asked again over many readings, not all in one.
- **A frame's bars are joined with the live ones only when an alert of it is read** (a reading where nothing changed
  copies nothing); a published column that is already numbers and nulls is not copied.
- **The image** sets `MALLOC_ARENA_MAX=2` (resident memory nearer what is held); `ALERT_CACHE_BYTES` defaults to 64 MB
  (the files as downloaded are hardly read again).

Measured with `scripts/loadtest.ts` (a synthetic market: 950 tickers, 200 of them with broker data, 750 sessions, 45
brokers; 40% of the alerts compare the live price with a Flow line; a 4-CPU container, 2026-12-18; `rss` includes about
66 MB of the script's own market):

| 10,000 alerts | before | after |
|---|---|---|
| live reading (every ticker's live bar moved) | 6.4-7.5 s | 1.7-2.0 s |
| reading where nothing changed | 0.58-0.63 s | 0.13-0.16 s |
| first reading after a start | 34 s | 14-21 s |
| evening publish (every Flow line again) | 40 s | 14-22 s |
| heap held after a collection | 892-972 MB | 217-251 MB |
| resident memory | 1,815-2,447 MB | 657-858 MB |

At 1,000 alerts: a live reading 0.26-0.30 s (before 0.83-1.09 s), resident memory 445-547 MB (before 839-1,020 MB). What
is left of a live reading is mostly the indicators themselves on the whole history (the Terminal's own functions), and
of the memory the published broker data (about 1.4 MB a ticker with a Flow alert in this market). The time grows with
the length of the history and the memory with the tickers that have alerts; `/health` shows the real `last_cycle.ms`.

The first reading after a start and the evening publish reading are outside `ALERT_CYCLE_BUDGET_MS` (it covers the live
readings): at 10,000 alerts they take longer than `ALERT_EVAL_SECONDS` (the check round of 2026-12-18 measured 21 and
22 s, findings r2 L-07 and E-03; the table's lower figures are the author's runs). The tick that falls inside them is
skipped, so their firings come up to about 10 s after the cycle would have read them; each counts once in
`slow_cycles`. Making them shorter (the Flow lines of a publish on more than one thread) is an item of `PLAN.md`, due when
the active alerts of a site pass 3,000.
