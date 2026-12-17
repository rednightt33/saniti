# screener-worker (EDGE screener)

Private HTTP service that holds the latest rack publication in memory and answers the EDGE Screener: catalog, universe,
screens, chart previews and counts. It is the service the approval-gate report designs (EXEC-SCREENER, go 2026-10-28):
`06` TARGET ARCHITECTURE (6.4-6.7 snapshot, refresh and swap; 6.10 planner; 6.16 logs; 6.17 variables), `06d`
MULTI-USER SCALE AND COST (versions, caches, gzip relay, per-owner lanes), `08` API CONTRACT (8.8 errors, 8.9 limits,
8.10 caches, 8.11 the private API) and `07` §7.1 (its files). The rules it promises edge-bff are in `CONTRACT.md`.

- **Caller.** edge-bff (`apps/edge-bff/app/screener.py`) is the only caller, on the private network. The browser never
  reaches the worker.
- **Runtime.** Node 22 with type stripping and no npm dependency, started with the backtest worker's module loader
  (`apps/backtest-worker/loader/register.mjs`, imported, never copied or changed).
- **What computes a number.** The screener core (`apps/edge-bff/screener/src/core`): the binder, the planner, the
  evaluators, the series cache and the validation. The core computes every indicator with the Terminal's `F`
  (`apps/edge-bff/terminal/src/calc/indicators.ts`) through the backtest core's `Calc`. Comparisons use the backtest
  core's `compare`. The worker adds no formula: it loads data, schedules work and caches answers.
- **Data access.** terminal-api only, with the gateway key: `GET /state` (the publication and its xsection index),
  `POST /xsection` (presigned URLs for the publication's cross-sectional files: `price`, `actions` and, P4, the broker
  days; EXEC-MULTI-TIMEFRAME F3, an `intraday-{tf}` file when a request first reads its timeframe; at most 16 names per
  call), `GET /manifest/{ticker}` (the cross-check)
  and `GET /reference/tickers` (through `TerminalClient`); P5a: `GET /reference/brokers` (the brokers' classification
  for FL34, read with its sha256 and size through `TerminalClient.file`; without them, or on a failure, it is left out
  and logged `broker_classes_unavailable`); EXEC-SCREENER-STOCK-LISTS: `GET /reference/stock_lists` (the indices and
  stock groups for the universe filters `indices_*` and `groups_*`, read the same way and checked by `stocklists.ts`;
  not indexed, missing, off the origin, of another sha256 or size, or broken: the lists are unavailable with a plain
  reason, logged `stock_lists_unavailable`, and the rest of the Screener runs). It downloads only from presigned URLs on
  `SCREENER_FILE_ORIGIN`. It holds no Postgres or bucket credential and writes nothing except its own disk cache.

## Layout

| File | Role |
|---|---|
| `src/server.ts` | `node:http` API: key and owner tag, routes, version pinning, admission, the result/counts/preview caches, the refresh host (build, install, swap, grace), preset pre-warm, request logs, `main()` |
| `src/refresh.ts` | `TerminalApi` (`/state`, `/xsection`, `/manifest`) and `Refresher`: poll, skip-unchanged, caps before any grant, the broker-day plan within the download budget (`brokerPlan`) and its follow-up refreshes, grant only uncached files in batches of 16, skew retry and deferral, origin check, manifest cross-check, backoff |
| `src/snapshot.ts` | `buildSnapshot`: the price file sliced through `priceSeries`, shared-memory bar columns, universe rows and remarks, the broker store (P4), the pinned tails of every registry indicator at its start configuration (60 indicators, 122 outputs on 2026-12-06), the core's declared derived series (`declaredDerivedSeries`) and the presets' series, `snapshot_digest`; `ThreadSnapshot` (one thread's view; `brokerRows`) |
| `src/stocklists.ts` | EXEC-SCREENER-STOCK-LISTS: the reference file `stock_lists` checked (`parseStockLists`) and restricted to the snapshot's listed stocks (`stockListsOf`): each universe row's `indices` and `groups` (list codes), the catalog's `stock_lists` block (each list with its listed stocks, or `REQUIRES_DATA` with the reason); no I/O |
| `src/broker.ts` | EXEC-SCREENER-FLOW-CANDLES P4: the broker day files (`broker-YYYY-MM-DD`): the window (newest 60), the document checks (`decodeBrokerDay`), the shared store per ticker (`buildBrokerStore`, days carried from the held snapshot), `flow_data`, `broker_window`, the date-range accessor (`brokerRowsOf`); no formula |
| (P5a) | the flow indicators FL01-FL48 are computed by the core (`apps/edge-bff/screener/src/core/flowmetrics.ts`, the Terminal's `calc/flow.ts` `computeFlow`, `verification/screener/P5_FLOW.md`) on a request's `TickerView.flow` (`snapshot.ts`: the ticker's broker rows of the window, `desc.brokerClasses`, the thread's `flowMemo` of computeFlow answers); never pinned; cost units over the ticker's broker rows and its brokers x sessions grid in the window (`run.ts` `costUnits`, `verification/screener/BENCHMARK_FLOW_COST.md`) |
| (P6) | the 20 candlestick patterns (catalog group Candlestick, `kind` `pattern`, generated from the Backtest core's `candle-registry.json` through `screener-registry.json` `candles`; `verification/screener/P6_CANDLES.md`) are computed by the Backtest core's `candles.ts` `candleSignal` on the ticker's bars (the core's `transforms.ts` `PATTERNS`); tested as Detected (state), Detected within N sessions (event) or a window over Detected, every other use refused (`metrics.ts` `notSeriesRefusal`); cost units: a fixed part per bar plus the window the core reads (`candleLookback`; `run.ts` `costUnits`, `verification/screener/BENCHMARK_FLOW_COST.md` section 6) |
| `src/intraday.ts` | EXEC-MULTI-TIMEFRAME F3: one timeframe's frame from the publication's `intraday-{tf}` file (`buildFrame`: the backtest core's bars per stock, cut at the snapshot's session, the newest `window_bars` per stock, shared-memory columns, `windowStart` where the window cut older bars); `FrameView`, a compute thread's view of it |
| `src/frames.ts` | EXEC-MULTI-TIMEFRAME F3: what a publication serves (`intradayIndex`, `catalogTimeframes`), the frames one replica holds (`FrameStore`: load once on first use, at most 3 held, the extra frames of one screen reading more timeframes, a timeframe not held waiting while the held ones are in use, the 15-minute idle release, the wait and `SCREENER_NOT_READY`, a publication change) and one builder at a time (`BuilderLock`) |
| `src/patterns.ts` | EXEC-CHART-PATTERNS F3, Pattern Scan (`verification/pattern_scan/CONTRACT.md`): the chart pattern engine (`apps/edge-bff/chartpatterns` `scanPatterns`, profile strict or loose) per stock in chunks on the compute threads (`patterns` tasks, the system lane, at most `SCREENER_THREADS - 1` at once), each timeframe's scan cached and shared by every caller (`PatternScans`), the rows and their keep rules (`patternRows`), the chart's bars (`chartBars`) |
| `src/pool.ts` | the compute threads (`worker_threads`), the builder thread, owner lanes (deficit round robin), the queue, the per-owner budget (P33), deadlines, cancellation and kill |
| `src/thread.ts` | the code each thread runs: install or drop a snapshot or an intraday frame, build (a snapshot or a frame), pre-warm, digest, run, counts, preview |
| `src/run.ts` | request envelopes and normalization, the cost estimate and its tracker, `runTask` (core `runScreen`), gzip and `ETag`, the result cache key |
| `src/preview.ts` | one ticker's preview: the core's `previewCells`, overlays, event markers, performance against IHSG |
| `src/catalog.ts` | `/v1/catalog` and `/v1/universe` documents (gzip bytes and `ETag`), the limits as `{name, value, unit, rule, example_ok, example_refused}` |
| `src/config.ts` | environment variables (no defaults for limits) and their checks |
| `src/version.ts` | `screener_engine` (sha256 over the files that compute an answer) and the start-up registry check |
| `src/errors.ts`, `src/log.ts` | the error shape and statuses; JSON log lines |
| `tests/` | `node:test` suites with a fake terminal-api (`fake-terminal.mjs`, built on the backtest worker's fake) |

## API

Summary; `CONTRACT.md` holds the rules. The header `x-screener-worker-key: $SCREENER_WORKER_KEY` is required on every
route except `/health` and `/ready` (else `401 UNAUTHORIZED`). `x-screener-owner` (16 hex, HMAC of the owner key that
edge-bff computes) selects the owner's lane and budget.

| Route | Answer |
|---|---|
| `GET /health` | `{ok, versions, published_at, snapshot_age_seconds, refresh}`; `refresh` is `loading`, `refreshing`, `ready` or `failed_keeping_previous` |
| `GET /ready` | `200 {ready: true}` with a snapshot, else `503 SCREENER_NOT_READY` with `Retry-After` (the Railway healthcheck) |
| `GET /v1/catalog` | indicators, metrics and fundamentals with their availability at this publication (a file counts only when it is indexed and read: the worker's file list `PHASE1_FILES`, plus `OPTIONAL_FILES` when the publication indexes them, EXEC-MCAP M5-4 `mcap`), periods, groupings, `stock_lists` (the indices and groups with their listed stocks, or why they are not available), presets with their availability, the limits, `versions` and `data`; `ETag`, `304` on `If-None-Match` |
| `GET /v1/universe` | every listed stock with last, change, ADV20, groups and remarks (stale, price break with its ex-date); `ETag` |
| `POST /v1/run` | `RunResponse`: rows (match, near), per-condition counts and source (`precomputed` or `dynamic`), `plan` when asked; gzip, `ETag` |
| `POST /v1/preview` | one ticker's bars, overlays and markers at a pinned `data_version`; gzip |
| `POST /v1/counts` | match and near counts for up to `SCREENER_MAX_COUNTS` definitions; gzip |
| `POST /v1/validate` | `{valid, definition_hash, normalized, versions}` or the first refusal |
| `POST /v1/patterns` | EXEC-CHART-PATTERNS F3: `{timeframes, profile}` -> `200 {state: done, key, result}` (gzip) once every timeframe's scan is held, else `202 {state: running, key, progress}`; `400 TIMEFRAME_UNAVAILABLE` for a timeframe not served |
| `GET /v1/patterns/{key}` | the same shapes for a key a POST gave; `404 NOT_FOUND` once the scan is no longer held (a new publication, a restart) |
| `GET /v1/pattern-bars?ticker=&tf=[&from=]` | one stock's bars for the chart (1D 250, 4h 500, 1h 1,500; with `from`, a pattern's start, back to 10 bars before it, at most three times that); `404 NOT_FOUND` for a ticker the publication does not list |

Every computed answer opens with `versions` and `data`, so edge-bff reads `price_data` and `published_at` from the first
bytes of a gzip answer and relays the rest unparsed.

## Refresh, snapshot and swap

1. **Poll.** `GET /state` every 60 s. The refresh starts only when `finished_at` changes, and one refresh runs at a time.
2. **Caps before any grant.** The index must name `price` and `actions`. A file above `SCREENER_MAX_FILE_BYTES` (a broker
   day too), or Phase 1 downloads above `SCREENER_MAX_REFRESH_BYTES`, fail the refresh before `/xsection` is called.
   **Broker days (EXEC-SCREENER-FLOW-CANDLES P4, user 2026-11-07; `verification/screener/P4_BROKER_DAYS.md`).** The
   index entries named `broker-YYYY-MM-DD`, the newest 60 by date, are optional. Within `SCREENER_MAX_REFRESH_BYTES` the
   Phase 1 downloads come first, then the broker days newest first (`refresh.ts` `brokerPlan`): a day the snapshot holds
   with the same sha256 is carried from its store (when no ticker was dropped from it, or the price file is the same),
   one in the disk cache is read without a grant, the others are downloaded while they fit. From the first that does
   not fit the rest wait: a follow-up refresh of the same publication starts at once, not after the poll, until the
   window is complete; when nothing more fits it stops (log `refresh_broker_waiting`) until the next publication.
3. **Skip unchanged.** The same sha256 for both files, the same broker days (names and sha256 the refresh would hold)
   and the same reference contents: nothing is downloaded, recomputed or swapped. Only `published_at` advances (log
   `refresh_skipped`); the snapshot's cached answers are dropped, so
   no answer names the older publication, and the presets are computed again in the system lane.
4. **Grant only what is missing.** `POST /xsection` names only the files that neither cache holds, in batches of at
   most 16 names (terminal-api `MAX_XSECTION_NAMES`). Each answer must name
   the publication `/state` named (`finished_at`, and each file's sha256 and size). A skewed answer (terminal-api's two
   processes may lag each other by up to a minute) is asked again `SCREENER_DOWNLOAD_RETRIES` times, then the refresh
   is deferred by 15 s (log `refresh_deferred`, not a failure). Every URL must be on `SCREENER_FILE_ORIGIN`.
5. **Build.** The builder thread downloads, then `TerminalClient.file` and `inflateVerified` check the sha256 and size
   and inflate under `SCREENER_MAX_INFLATED_BYTES`. The builder then decodes: each ticker's slice goes through the
   backtest core's `priceSeries`, every ticker must be in the reference file, and IHSG must be present. Each broker day
   read is checked (`broker.ts` `decodeBrokerDay`: name and date, columns, lengths, the tickers' rows and `check.rows`,
   indices inside their tables, `check.bv`/`check.sv` within 1e-6 relative) and kept as typed columns at once; a
   failure is the refresh's failure as for a Phase 1 file. A broker ticker the price file does not have is not loaded
   (counted). Each ticker is
   then checked against its `/manifest`: the rows must equal the sum of its yearly files and the last date their newest.
   Every registry indicator at its start configuration (60 indicators, 122 outputs on 2026-12-06), the declared derived series of the default cards (bar fields, the Donchian prior
   bands, the rising lags and vs-MA averages) and the presets' series are pre-warmed into shared tails of
   `SCREENER_WITHIN_MAX` + 1 bars, on the builder thread and, at a cold start, on the compute threads too. Then
   `snapshot_digest` is computed.
6. **Swap all-or-nothing.** Every compute thread installs the new snapshot. Only when all have installed it does the
   snapshot become current. Then the presets run in a system lane and their answers are kept pinned in the result cache.
   The previous snapshot keeps serving requests pinned to it for `SCREENER_PREVIOUS_GRACE_S`, then is dropped with its
   caches.
7. **Failure.** Any integrity failure keeps the previous snapshot, logs `REFRESH_FAILED` with its code, and retries the
   same publication after a backoff of 60 s doubling to 16 min. A newer publication is tried at once.

Memory: the bars of every ticker are stored once per replica in `SharedArrayBuffer` columns (O, H, L, C, V as
`Float64Array`, a null volume as NaN, T as an index into one date table). P4: the broker rows too, per ticker ordered
by date then file order (D and B `Uint16Array` into the date and broker tables, investor type and board `Uint8Array`,
`bv` `sv` `bl` `sl` `bf` `sf` `Float64Array`, a null frequency as NaN): 54 bytes per row, 79.4 MB for 60 dates of 24,500
rows (1.47 M rows, measured on a synthetic set, `tests/broker.test.ts`; LOCAL, not the service). A thread reads a
ticker's rows in a date range through `ThreadSnapshot.brokerRows` (views, no copy); P5 computes the flows from them. F never runs on a typed view: a ticker's bars
are materialized back into plain arrays equal to `priceSeries`' output (`tests/typed_views.test.ts`). The pinned tails
sit in one shared `Float64Array` and are installed in each thread's `SeriesCache` as pinned entries.

A request reads a ticker through the thread's `TickerView` (`snapshot.ts`): the dates are the thread's own copy, kept
for the snapshot's life (about 10.6 MB per thread); a price column is made on its first read and the backtest core's
`Calc` on the first computation; `missingInput` is answered from the snapshot's per-ticker mask. A screen of
pre-warmed series therefore reads no bar column (`tests/views.test.ts`). The planner holds every survivor's view to the
end of a screen, so a request releases the `Calc` (and its memo of full outputs) of a ticker that falls out of its
LRU of `CALC_KEEP` (256) tickers; without that, five custom conditions kept about 0.2 GB of outputs per request and a
ten-condition ANY screen ran out of a 600 MB heap. `return_rank` (stage S1) is computed once per thread and snapshot
(at most 16 windows). Each thread runs under `SCREENER_THREAD_HEAP_MB` (V8 old generation): without it V8 let each
thread's heap grow towards its default limit (about 2 GB per thread on a 16 GB host) with the garbage of the screens.
Measured local figures: `verification/screener/BENCHMARK_LOCAL.md`.

## Intraday frames (EXEC-MULTI-TIMEFRAME F3)

The user's go 2026-12-07 ("A - jalankan") and answers UD172 B, UD174 A, UD176 A, UD177 ("3 frame ok"), UD178 A; the
intraday Screener is lab (beta, admin only) until the user promotes it. `src/frames.ts`, `src/intraday.ts`.

- **What is served.** The publisher writes one `intraday-{tf}` file per timeframe (5m, 15m, 1h, 4h; the newest
  `window_bars` = 1500 bars per stock) and state.json `intraday` `{tf: {through, bars_per_year, window_bars}}`. The
  worker serves a timeframe when the xsection index names its file and the file is at most `SCREENER_MAX_FILE_BYTES`
  (`intradayIndex`); `catalog.timeframes` lists them, derived from the publication only (`catalogTimeframes`), so every
  replica answers the same catalog. A larger file is left out and logged `intraday_over_cap`.
- **Lazy.** The refresh downloads no intraday file. The first request that reads a timeframe loads its frame on a
  builder thread (grant or disk cache, sha256 and size checked, decoded, `buildFrame`), installs it on every compute
  thread as shared memory (one copy) and keeps it on the main thread for the cost estimate (IHSG's bars, the mean bars
  per stock). The builds take turns with the refresh's own build (`BuilderLock`), so their peaks never add up.
- **How many.** At most 3 frames held (UD177); a frame not held takes the place of the least recently used idle one. A
  screen that reads more timeframes than 3 holds the extra frames only while it runs (UD178 A). A request for a
  timeframe not held, when the held frames are in use by running screens, waits until one of them is idle ("either way
  a request for a timeframe that is not held waits until the held one has no running screen", UD178); it holds nothing
  while it waits. So the replica never holds more than max(3, the timeframes of one screen) frames. A frame no request
  used for 15 minutes is released. A frame in use is never released: a request holds its frames from before its cost
  estimate until its thread answered.
- **Waiting.** A request waits at most 8 s in all for room and for a frame being loaded (never past its deadline),
  then is refused `503 SCREENER_NOT_READY` with `Retry-After: 5` and `details.timeframes`; a load goes on and the retry
  reads it. A file
  that fails its checks (`DATA_INTEGRITY`) is not loaded again for a minute.
- **A new publication.** A frame is the file's sha256 read through the snapshot's evaluation date; when no held
  snapshot reads it any more it is released at once, or when its last request ends. Result, counts and preview keys
  carry the frames read, so an answer never mixes two files.
- **Memory.** About 75 MB kept per frame and up to 120 MB more while a whole-market request reads one; three frames fit
  the replica's 2.75 GB limit (`verification/screener/intraday_memory/RESULTS.md`). The series LRU
  (`SCREENER_CACHE_BYTES`) is not raised: an intraday series goes into it under the file's sha256 and is never pinned.

## Admission and fairness (06d.6, P33)

In order: result-cache hit (answered at once, outside every queue and budget) → per-request cost budget
(`SCREENER_MAX_CPU_MS`, `422 LIMIT_EXCEEDED compute_budget` with the costliest series) → per-owner budget per minute
(`SCREENER_OWNER_CPU_MS`, `422 LIMIT_EXCEEDED owner_cpu_budget` with `retry_after_seconds`) → replica queue
(`SCREENER_QUEUE`, `409 BUSY`) → the owner's lane (`SCREENER_OWNER_INFLIGHT` running; deficit round robin across lanes,
weighted by predicted cost, quantum `SCREENER_MAX_CPU_MS / 4`). A newer request of the same page replaces a waiting
older one (`409 SCREEN_REPLACED` / `PREVIEW_REPLACED`). The deadline is `SCREENER_DEADLINE_MS` from arrival (`504
TIMEOUT`). A running request past its deadline, or one whose caller left, is asked to stop through a shared flag. A
thread that does not stop within 1 s is terminated and restarted with its snapshots installed again.

The cost model is the core's (`plan.ts` `costEstimate`) over the worker's per-series unit costs (`run.ts`
`costUnits`): indicator cost class and largest length, or a transform's largest numeric argument, over the ticker's
bars; a pattern (P6 and the older ones) as a fixed part per bar (its guards, rules and copies) plus one step per bar and
session of the window its core reads (`candles.ts` `candleLookback` for a candlestick pattern, `transforms.ts` `PATTERNS`
for the others; never a parameter value: QA unit C), a recursive one (`macd_divergence`) keeping its earlier unit over
its largest parameter (M300); a flow indicator over what computeFlow does on the ticker (its broker rows and its grid of brokers x
(sessions + 1) cells: a large stock holds some 13,000 rows of 100 brokers, a small one 500 rows), an anchored one
(`anchor_sessions` N) per session it computes over that slice's rows and a grid of brokers x (N + 2), keyed by the
indicator and its choices (its select and switch parameters: FL23's Top-K holders and its selected brokers are learned
apart); the broker-data series and the ticker's window context (`CONTEXT_KEY`, built once per view, timed apart by
`ThreadSnapshot.contexts`) once per ticker of a screen with a flow condition, over its rows. Before a key's first
measurement its prior is the registry's (`screener-overlay.json` `cost_model`: `ns_per_bar_length` for an indicator,
`flow.ns_per_unit`, `flow.context_ns_per_row` and `flow.presence_ns_per_row`, `pattern.ns_per_bar` and
`pattern.candle_ns_per_bar_session` (an older pattern's window at `ns_per_bar_length`) measured in `verification/screener/BENCHMARK_FLOW_COST.md`). Every series a run or a count computes cold teaches the model, whatever
the number of its kernels: the thread sums the time and the bars or rows of each cost signature (`run.ts` `Observation`),
the main thread shares the time among its kernels in proportion to their predicted cost (`plan.ts` `observeShared`) and
keeps an exponential average per key (alpha 0.2) per replica. A series that read work made before it (an entry of the
thread's computeFlow memo or a view's `Calc` output made by an earlier series, `snapshot.ts` `Reuse`) did less than its
units say and is not observed (`series_reused` in the run log). Pre-warmed series cost nothing. A screen predicted
above `SCREENER_MAX_CPU_MS` is refused (`compute_budget`) with how to pass: fewer custom or flow conditions, shorter
lengths, windows or anchors, or a narrower universe.

## Versions and caches

- P5a: the engine hash covers `apps/edge-bff/terminal/src/data/flowRegistry.json` (the flow indicators' defaults); the
  start-up check compares it and `flow-kinds.json` with the sources screener-registry.json names (the image copies the
  registry, `Dockerfile`); the brokers' classification is part of the snapshot's identity (`snapshot.ts`
  `referenceHash`), and so is the sha256 of the stock-lists file (EXEC-SCREENER-STOCK-LISTS: a changed membership is
  a refresh and another snapshot; the same file, the refresh is skipped). A flow condition is refused while the broker window is incomplete (`METRIC_UNAVAILABLE`, details
  `reason_code` `FLOW_UNAVAILABLE`) and beyond the loaded window (`LIMIT_EXCEEDED` `broker_depth`).
- `flow_data` (P4): sha256 over the sorted `name:sha256` of the loaded broker days, null when none; `data.flow_through`
  is the newest loaded date and `data.broker_window` `{first, last, sessions, complete}` (`complete` false while days
  wait for a follow-up refresh).
- `screener_engine`: sha256 over the screener core, the worker's `src`, the backtest core, the Terminal's calculation
  module, `apps/backtest-worker/src/terminal.ts` and the Node major version. A change to any of them changes the version.
- Start-up check: the indicator registry generator reproduces `REGISTRY_VERSION`, the screener registry has no
  problem, and its sources' sha256 match. Otherwise the process exits with `startup_check_failed`.
- Result cache (gzip bytes): keyed by the snapshot identity (price data plus the actions and reference contents and,
  P4, `flow_data`), `screener_engine`, `registry`, `screener_registry`, `flow_data`, `definition_hash`, `exhaustive`
  and `explain`. Nothing
  user-specific goes into the key or the answer. Previews share the result cache; counts have their own (`CountsCache`,
  at most 50,000 entries, about 18 MB, least recently used out, the presets' counts pinned). Every cache is per replica
  and dropped with its snapshot.
- `SCREENER_CACHE_BYTES` is split into K + 1 equal shares: one series LRU per compute thread and one for the result
  cache. The pinned snapshot is not counted.

## Configuration

Every limit has no default: the process logs `config_invalid` naming the variable (never its value) and exits.
`src/config.ts` (`loadConfig`) is the source of this table: it reads exactly these 31 names, and every one is required
except `PORT` (default 8080), `SCREENER_IDLE_POLL_S` (default 300) and `SCREENER_CACHE_DIR` (optional; with it
`SCREENER_CACHE_DIR_BYTES` is required). The
proposed dev values are **LOCAL and provisional**: measured in the build sandbox, not on Railway
(`verification/screener/BENCHMARK_LOCAL.md` section 8, 2026-10-29), unless the row names another source. The Phase 17
benchmark on the dev service (report 11b; DEPLOY_RUNBOOK step 11) replaces every one of them. The whole set passes
`loadConfig` (checked 2026-10-29 with test keys: 28 of the 29 set names are required, the cap at 4500 ms is 567).

| Variable | Read and checked (`src/config.ts`) | Meaning | Proposed dev value (LOCAL, provisional) |
|---|---|---|---|
| `PORT` | :89-90, 1-65535, default 8080 (`DEFAULT_PORT`, :57) | HTTP port | not set: 8080, the port the private URL names |
| `SCREENER_WORKER_KEY` | :91-92, at least 32 characters (contract.ts `WORKER_KEY_MIN_LENGTH`) | shared secret with edge-bff (`x-screener-worker-key`) | secret: 64 hex generated on Railway, never printed; edge-bff reads it by reference |
| `TERMINAL_URL` | :93-97, an http(s) origin, no path, user name or password | terminal-api origin on the private network | `http://terminal-api.railway.internal:8080` |
| `TERMINAL_PROXY_KEY` | :98-99, at least 32 characters | the key the worker sends terminal-api as `x-terminal-proxy-key` (`/state`, `/xsection`, `/manifest`, `/reference`) | a reference, never a value: `${{terminal-api.TERMINAL_SERVICE_KEY_SCREENER_WORKER}}`, the worker's own service account (EXEC-MU-RUNTIME T1; `/xsection` admits it, terminal-api `main.py` `xsection_caller`), once terminal-api holds it; until then the gateway key `${{terminal-api.TERMINAL_PROXY_KEY}}` (TEMPORARY) |
| `SCREENER_FILE_ORIGIN` | :100-101, `scheme://host[:port]` (terminal.ts `fileOriginOf`) | the bucket origin every presigned URL must have | the value of backtest-worker's `BACKTEST_FILE_ORIGIN`, copied without printing it |
| `SCREENER_THREADS` | :131, at least 1 | K compute threads (plus one builder thread during a refresh) | 2 (K = 2 on a 4-vCPU replica; K = 4 failed the 1.5 x rule; re-measure on the service's vCPU) |
| `SCREENER_THREAD_HEAP_MB` | :131, at least 64 | each compute and builder thread's V8 old-generation limit (MB); a thread that needs more stops alone (`500 OUT_OF_MEMORY`, restarted) | 512 (every thread stayed at or under 354 MB with a 384 MB limit) |
| `SCREENER_CACHE_BYTES` | :131, at least 0 | series LRUs plus result cache, split K + 1 (`cacheShare`, :130) | 268435456 (256 MiB: 89,478,485 B per share at K = 2) |
| `SCREENER_CACHE_DIR` | :102, optional | file cache by sha256 on the container's disk (no volume); must be writable by uid 1000 (image `USER node`) | `/tmp/screener-cache` |
| `SCREENER_CACHE_DIR_BYTES` | :126, at least 1, required only with `SCREENER_CACHE_DIR` | the disk cache's budget | 48000000 (not measured: 2 x `SCREENER_MAX_REFRESH_BYTES`, the files of two publications at their caps; a cold refresh downloaded 11,772,808 B) |
| `SCREENER_DOWNLOAD_CONCURRENCY` | :127, at least 1 | HTTP requests in flight to terminal-api and the bucket (the 845 `/manifest` reads) | 16 (backtest-worker README's value; the local benchmark ran 8) |
| `SCREENER_DOWNLOAD_RETRIES` | :127, at least 0 | retries of a network error or a 5xx; also the quick retries of a skewed `/xsection` | 3 (backtest-worker's; the benchmark ran 2) |
| `SCREENER_RETRY_BASE_MS` | :128, at least 0 | backoff base: retry k waits base x 2^k | 500 (backtest-worker's; the benchmark ran 200) |
| `SCREENER_HTTP_TIMEOUT_MS` | :128, at least 1 | longest one HTTP request may take, body included | 60000 (backtest-worker's and the benchmark's) |
| `SCREENER_MAX_CPU_MS` | :104, at least 1 | per-request compute budget (`422 LIMIT_EXCEEDED compute_budget`) | 4500 (20000 / 4.36, the worst measured under-prediction of the cost model, BENCHMARK_LOCAL.md section 7) |
| `SCREENER_CAP_BUDGET_MS` | :105, at least 1; :122-118 refuses a value whose caps refuse a registry default | the length caps (`registry.ts capOf`) | 4500, equal to `SCREENER_MAX_CPU_MS` (caps 1261 -> 567) |
| `SCREENER_DEADLINE_MS` | :106, at least 1 | request deadline, queue included (`504 TIMEOUT`) | 20000; edge-bff's `SCREENER_TIMEOUT_SECONDS` = this / 1000 = 20 |
| `SCREENER_MAX_CONDITIONS` | :107, at least 1 | enabled conditions per definition | 20 |
| `SCREENER_MAX_METRIC_FILTERS` | :108, at least 0 | universe metric filters per definition | 8 |
| `SCREENER_WITHIN_MAX` | :109, at least 1 | longest `within`; tails are this + 1 bars (`metrics.ts tailLength`) | 130 |
| `SCREENER_MAX_COUNTS` | :110, at least 1 | definitions per counts request (at least edge-bff's `SCREEN_LIMIT`, 50) | 50 |
| `SCREENER_MAX_RESPONSE_BYTES` | :111, at least 1 | JSON bytes of one answer | 4194304 (an answer inside the limits reaches about 2.8 MB; report 8.9 had 2097152) |
| `SCREENER_QUEUE` | :112, at least 0 | users' requests waiting for a thread on this replica (`409 BUSY`); the system lane is not counted | 4 (2 x K) |
| `SCREENER_OWNER_INFLIGHT` | :113, at least 1 | running requests per owner tag (the owner's lane) | 1 (K - 1: light owners' p95 x 1.6 with a heavy owner, x 32-41 with 2; report's provisional 2) |
| `SCREENER_OWNER_CPU_MS` | :114, at least 1; :124 at least `SCREENER_MAX_CPU_MS` | P33: thread ms per owner tag per minute (`422 LIMIT_EXCEEDED owner_cpu_budget` with the wait) | 30000 |
| `SCREENER_PREVIOUS_GRACE_S` | :115, at least 0 | seconds the previous snapshot serves requests pinned to it | 600 (report 06d / 8.9 provisional; not measured) |
| `SCREENER_IDLE_POLL_S` | :132, at least 0, default 300 | EXEC-U4-WORKERS: with a snapshot loaded, seconds without a keyed request after which the `/state` poll pauses, so the worker sends nothing and Railway can put it to sleep; the next keyed request resumes it (`refresh.ts Refresher.touch`); 0 never pauses | not set: 300 (Railway sleeps a service about 10 minutes after its last outbound traffic) |
| `SCREENER_MAX_FILE_BYTES` | :116, at least 1 | gzip bytes of one xsection file, checked on the index before any grant | 24000000 (2 x 11,758,823 B measured locally; re-derive from the dev publisher run, DEPLOY_RUNBOOK step 6) |
| `SCREENER_MAX_INFLATED_BYTES` | :117, at least 1 | bytes one file may inflate to (`TerminalClient maxFileBytes`) | 150000000 (2 x 74,272,854 B) |
| `SCREENER_MAX_REFRESH_BYTES` | :118, at least 1 | gzip bytes one refresh may download in total | 24000000 (2 x 11,772,808 B) |
| `SCREENER_MAX_REQUEST_BYTES` | :119, at least 1 | bytes of one request body (`413 REQUEST_TOO_LARGE`, limit `request_bytes`) | 131072 (edge-bff's own body cap, `app/screener.py REQUEST_BYTES`) |
| memory limit (Railway, not a variable) | `.railway/railway.ts` `limitOverride.containers.memoryBytes` | the replica's memory | 2.75 GB (2750000000) at K = 2: 1.5 x the 1.81 GB measured with 512 MiB of caches full and the previous snapshot in its grace (256 MiB leaves more margin); the report's 2 GB start value has no margin |

Added to the report's 6.17 list, each because a component needs a value and limits have no default: the four
download settings and the disk budget, `SCREENER_OWNER_CPU_MS` (P33), `SCREENER_MAX_REQUEST_BYTES` and
`SCREENER_THREAD_HEAP_MB` (the per-thread heap limit, performance review 2026-10-29).

## Logs

One JSON object per line on stdout (`{ts, level, event, ...}`), from the HTTP thread and the compute threads. No key,
header, body or presigned URL is ever logged.

| Event | When |
|---|---|
| `start`, `stop`, `config_invalid`, `startup_check_failed` | process life; `start` carries the configuration without secrets and the versions |
| `refresh`, `refresh_skipped`, `refresh_deferred`, `refresh_skew`, `refresh_state_unavailable`, `REFRESH_FAILED`, `swap` | a publication: per-phase ms (state, grant, download, decode, manifest check, pre-warm per thread, install, presets), bytes, `snapshot_digest`, RSS; the failure code and the backoff; P4 `broker_days` {window, loaded, carried, cached, granted, missing, bytes (gzip bytes of the days downloaded), first, last, read, rows, dropped_tickers, dropped_rows, store_bytes} and `grants` (the `/xsection` calls) |
| `refresh_broker_waiting` | P4: a follow-up of the publication held finds no missing broker day that fits; the days wait for the next publication |
| `stock_lists_unavailable` | EXEC-SCREENER-STOCK-LISTS: the reference file `stock_lists` is not indexed, missing, off the bucket origin, of another sha256 or size, or not in the publisher's shape (the reason in the line): the catalog's `stock_lists` is `REQUIRES_DATA` with a plain reason and a list filter is refused `METRIC_UNAVAILABLE`; the refresh goes on |
| `broker_classes_unavailable` | P5a: the reference file `brokers` could not be read with its sha256 (a publication before the refs index, a failure): the snapshot has no classification and FL34 shows REQUIRES_DATA; the refresh goes on |
| `run`, `preview`, `counts` | one line per request that explains its cost: owner tag, `definition_hash`, `data_version`, cache hit, predicted ms, stages (tickers in and out, ms), conditions (source, evaluated, pruned), pinned and LRU hits, series computed, queue, busy and total ms, payload bytes, status |
| `frame_loaded`, `frame_built`, `frame_released`, `frame_failed`, `intraday_over_cap` | EXEC-MULTI-TIMEFRAME F3: a frame held (timeframe, sha256, through, tickers, bars, bytes, frames held, ms) and its builder's figures (download and build ms, cached); released (`reason` `held`, `idle` or `publication`, idle seconds); a load that failed (the error); an intraday file above `SCREENER_MAX_FILE_BYTES`, its timeframe not served. `run`, `preview` add `timeframes` when they read a frame |
| `http` | one line per request (method, path, status, ms) except `/health` and `/ready` |
| `thread_killed`, `thread_error`, `task_failed`, `install_failed`, `request_failed`, `preset_failed`, `terminal_retry` | faults, with the error's name, code, message and (unexpected errors) the first stack frames |

## Build and run

```
# from apps/screener-worker
npm start      # node --experimental-strip-types --import ../backtest-worker/loader/register.mjs src/server.ts
npm test       # node:test, every suite, one file at a time

# image (repository root as context; copies only the 07 §7.1 files)
docker build -f apps/screener-worker/Dockerfile -t screener-worker .
```

The image keeps the repository layout under `/app`, because the worker imports the cores by relative path and
`screener_engine` hashes them by that path. It runs as the image's `node` user.

## Tests

`npm test` runs every suite with a fake terminal-api (`tests/fake-terminal.mjs`: `/state`, `/xsection` with the proxy key and
skew, `/manifest`, `/reference/tickers`, presigned bucket URLs, faults per file; P4 broker day files in the publisher's
format, and at most 16 names per `/xsection` as terminal-api; EXEC-MULTI-TIMEFRAME F3: `intraday-{tf}` files from
`intradayDoc` and state.json `intraday`). Last run: 173 of 175 pass (2026-12-09, F3 branch:
the two `heap.test.ts` tests that also fail on the branch's previous commit in the build sandbox; CI runs them).

| Suite | What it locks |
|---|---|
| `config.test.ts` | every limit required with no default; errors name the variable, not the value; cap and owner-budget checks; `screener_engine` is a content hash; the start-up check |
| `readme_config.test.ts` | this README's "Configuration" table against `loadConfig` itself (the names it reads, recorded; each left out in turn): one row per name read and no other, each row's `config.ts` line reads it, its minimum is the `whole()` minimum, optional rows are the ones it starts without, the proposed values pass it together, the counts in the prose; and that each kind of drift fails |
| `onboarding_pointers.test.ts` (rule and parser in `doc-pointers.ts`) | every `path:line` pointer of the repository's `SCREENER_ONBOARDING.md` against the files as they are now, read by the rule its "Pointers" bullet states: each names one file and existing lines, and the symbol written next to it is on its first cited line; and that each kind of drift fails (a line that moved under its symbol, a bare pointer after another file's pointer, a line past the end, an ambiguous name, a renamed symbol) |
| `broker.test.ts` | P4: each broker-day document rule refused on its own; the window (newest 60); the store's order per ticker, a ticker without price dropped, null frequencies; a carried day equal to reading its file again; the date-range accessor; `flow_data`, `flow_through`, `broker_window`, `sid` and the result cache key; the store's memory at 60 x 24,500 rows |
| `stock_lists.test.ts` | EXEC-SCREENER-STOCK-LISTS: the file's shape refused case by case; memberships and counts over the listed stocks only (members outside the universe and non-stocks never counted); `referenceHash` unchanged without the file; end to end: the catalog block and the rows' memberships, runs by index, by group, both and excluded, the refusals (an unknown code, a group code as an index, a code both included and excluded, a list filter without the file), a file not indexed, of another sha256 or size, off the origin or broken (the Screener runs), a refresh when the file changes and none when it is the same |
| `flow.test.ts` | P5a end to end: the catalog's 48 flow indicators (FL31 needs insider data; the retired Phase 2 entries), a run at each stock's last candle with broker data equal to the Terminal's computeFlow on the same rows (FL34 on the reference file's classification), the depth refusal, a window still loading |
| `broker_refresh.test.ts` | P4 end to end: broker days loaded beside the Phase 1 files; the budget newest first and the follow-up refreshes; the follow-up that stops when nothing fits; batches of 16 and the window of 60; skip-unchanged, a changed or new day downloaded alone, the cache key; a dropped-ticker day read again on a new price file; a broken day and the per-file cap; the disk cache |
| `refresh.test.ts` | a publication loads end to end; integrity failures (sha256, manifest cross-check, reference) answer `424` with no snapshot and keep the previous one when held; file, refresh and inflate caps before any grant; a warm disk cache grants nothing; skew retry then deferral; skip unchanged; one refresh at a time; pinning across a swap (grace, `DATA_VERSION_CHANGED`, `DATA_VERSION_PENDING`) |
| `snapshot.test.ts`, `typed_views.test.ts` | slices equal `priceSeries`; groupings parity with the Backtest; remarks; pinned tails equal F; digest stable across builds; materialized bars equal F bit for bit |
| `views.test.ts` | a request's `TickerView`: `missingInput` from the snapshot's mask equals the scan; a screen of pre-warmed series reads no column and answers as plain arrays do; views out of `CALC_KEEP` release their `Calc` with the same answer; `return_rank` once per thread, same ranks |
| `counts_cache.test.ts`, `heap.test.ts` | the counts cache's bound, order, pinned presets and snapshot drop; `SCREENER_THREAD_HEAP_MB` required, applied to compute and builder threads, an out-of-memory thread stops alone and is started again |
| `run.test.ts` | VALUE, STATE, EVENT, ALL / ANY / AT LEAST with the near rule, precomputed vs dynamic, pruning never changes the answer: all against F and the backtest core's `compare` directly |
| `pool.test.ts` | owner inflight, round robin and cost-weighted deficit round robin, queue `BUSY`, same-page replacement, deadline, kill and respawn with reinstall, a caller that leaves, the owner budget (P33) |
| `server.test.ts` | the key; protocol errors (404, 405, 413, 422); the envelope; catalog limits and `ETag` / `304`; the result cache shared byte for byte across owners; universe-only screens; P4 hidden tickers and remarks; compute and owner budgets (a cache hit is never refused); response and counts caps; counts with per-entry errors; preview; request logs without secrets |
| `pattern_cost.test.ts` | QA unit C: a pattern's cost units for every candlestick pattern (its fixed part and the window `candleLookback` reads; a parameter that is no length, such as `min_range_ticks`, moves nothing; the trend's sessions only where the trend is read) and every older pattern (the core's `PATTERNS` window; `macd_divergence` keeps its unit, M300), the measured priors, and a run observing both units and teaching the model |
| `intraday.test.ts`, `frames.test.ts` | EXEC-MULTI-TIMEFRAME F3: a frame equals the backtest core's bars (`intradaySeries`) per stock, cut at the session, windowed, in shared memory; the store: one load per frame, at most 3 held (least recently used idle first), one screen's extra frames released when it ends, a timeframe not held waiting while the held ones are in use (refused past the wait, going on when one is idle; two waiting requests never hold each other up), the 15-minute idle release, a slow load refused `SCREENER_NOT_READY` and read on retry, a broken file not loaded again for a minute, a publication change, one builder at a time; end to end on an `intraday-1h` file: `catalog.timeframes`, nothing downloaded before a request, run with `timeframe_data` and the result cache, a daily condition inside a 1h screen, validate's refusals, preview on the 1h bars, counts (from the cache too), a slow download answered `503` with `Retry-After` |
| `patterns.test.ts` | EXEC-CHART-PATTERNS F3: a scan answers 202 with its progress then 200; one scan shared by every caller and joined by concurrent ones; `TIMEFRAME_UNAVAILABLE`, bodies by field, an unknown key; the rows equal the engine's own patterns of a synthetic double bottom (fields, keep rules, keys, ADV20, rvol); `/v1/pattern-bars`; a 1h scan on its frame; a scan stopped by a publication swap leaves no job and kills no thread |
| `cost.test.ts` | QA unit B, QA4: flow cost units over the rows and the brokers x sessions grid (an anchored one per session it computes over N + 1 sessions), keyed by the indicator and its choices, the registry's flow priors, the broker-data series and the window context once per stock (timed apart), every cold series observed and its time shared among its kernels, a series that reused memo work not observed, counts teach the model too, and the budget refusal naming how to pass |

`tests/bench/flow_cost.bench.ts` (not in `npm test`: minutes, machine-dependent) is the flow cost benchmark on a market
of 900 stocks and 60 broker days of about 25,000 rows (`tests/bench/market.ts`): `BENCH_MODE=calibrate` measures each
flow kernel's ns per unit of work, the default mode QA4's cases predicted against measured, cold and learned, and the
4500 ms budget's refusals (`verification/screener/BENCHMARK_FLOW_COST.md`); `tests/bench/profile_flow.ts` runs one
flow condition in process (for `--cpu-prof`). `tests/bench/pattern_cost.bench.ts` is the pattern cost benchmark on a
price-only market (`BENCH_STOCKS` x `BENCH_BARS`, default 300 x 1330): `BENCH_MODE=calibrate` measures every available
pattern's ns per bar at its defaults and at the parameters that move its window or do not, the default mode QA4's unit C
cases predicted against measured, cold and learned (section 6 of the same note).

## Durations observed (local, not the service)

Local runs of the performance review (2026-10-29), Node 22.22 in the build sandbox (4 vCPU, shared with other
builds), the real full history (845 tickers, 1.33 M bars) through the real publisher and terminal-api app, K = 2,
`SCREENER_THREAD_HEAP_MB` 512. Local figures, not the Railway service's: `verification/screener/BENCHMARK_LOCAL.md` has
the method, every scenario, K = 1 and K = 4, and the proposed limits. Phase 17 measures the service.

| Step | Local |
|---|---|
| First snapshot ready (cold, no file cache) | 16 s: download 1.6 s, decode 2.6 s, manifest check 1.8 s, defaults 8.7 s on builder plus 2 threads, install 0.06 s, presets 0.17 s; peak RSS 0.89 GB |
| Refresh while serving (builder alone) | 34 s (pre-warm 26 s; 47-58 s under load); peak RSS 1.46 GB with both snapshots |
| Pinned series | 113 (76 default outputs, the declared derived series and the presets' series) |
| RSS | 0.57 GB idle after start; 1.81 GB with both caches full (512 MiB) and the previous snapshot in its grace |
| Default-parameter screen, whole market | p50 11 ms (1 condition) to 42 ms (10 conditions); about 2 ms from the result cache |
| Custom-parameter RSI screen | p50 0.30 s cold, 11 ms with the series in the thread's LRU |
| Counts of 50 saved default screens | 0.8-0.9 s |
| Catalog / universe | 177 KB / 225 KB JSON (22.5 KB / 35.8 KB gzip) |

## Open items

- `UNAUTHORIZED`, `NOT_FOUND`, `METHOD_NOT_ALLOWED`, `INTERNAL_ERROR` and `OUT_OF_MEMORY` are worker-only codes:
  edge-bff relays only the contract's refusals at their status (`app/screener.py` `RELAYED`), so these reach the page
  as `503 SCREENER_UNAVAILABLE`. `owner_cpu_budget` is a contract `LimitName` (integration, 2026-10-28).
- Railway: the service, its variables and its watch patterns (`/apps/screener-worker/**`, the cores and the
  registry generators) are not created yet. That is the deploy step, not this build.
- A counts request is one job on one thread: 50 saved screens with distinct custom series took 15-18 s locally (deadline 20 s), and a timeout loses every entry computed before it (`BENCHMARK_LOCAL.md`).
- One ticker whose every row is dropped by `priceSeries` (`DATA_MISSING`) fails the whole refresh by design (keeps the
  previous snapshot). Review whether the publisher can ever produce that.
- P4 (2026-11-07): a change of the broker days alone (a follow-up refresh of the first fill, a broker round) builds a
  whole new snapshot: the Phase 1 files are read again (downloaded when the disk cache does not hold them) and the
  defaults pre-warmed again. A new snapshot with the same `price_data` retires the previous one at once (existing rule
  of `swap`), so a request queued on it at that moment answers `500` once; review whether such swaps should keep the
  grace window.
- P4: the catalog's `max_refresh_bytes` rule still reads "more fails it"; with broker days, the days beyond it wait
  for a follow-up refresh instead (the Phase 1 files still fail). Its wording is the page's (plain-words test).

## Rights and plan items (EXEC-BACKTEST-REVAMP P5, user K8 b, 2026-11-15; EXEC-MU-ACCOUNTS Phase 3b)

Every request body may carry `context: {rights, allow, limits}`, which edge-bff sets from the session. When the context is absent,
there are no rights; an unknown right is `INVALID_CONTEXT`. The Screener's versions of the indicators that choose their
brokers with later data in the Terminal are FL18, FL19, FL20, FL23, FL44 and FL45 (`catalog.ts flowAdminOnly`:
compute `anchored` or `inventory`). Their catalog entries are marked `access: 'admin'`. A definition that reads one
anywhere is refused without the right `flow_point_in_time` (`run.ts restrict`, `CONDITION_RESTRICTED` 422) in
validate, run, preview and counts. edge-bff leaves these entries out of the catalog of a session without the right.

Plan items (EXEC-MU-ACCOUNTS Phase 3b and its follow-up): the context also takes `allow` (the principal's
`terminal.indicator`, `terminal.flow_indicator`, `screener.candle_pattern` and `screener.metric` grants, each `"*"` or
a list of ids: the indicator and Flow items are the Terminal's grants, user decision 2026-11-18) and `limits` (a plan's
lower ceilings). `allow` is required (step 3 of the 3b deploy order): a body without it, or without a context, is `422
INVALID_CONTEXT` at `context.allow`; edge-bff sends it on every call, and only the internal calls (the presets of a
refresh, the core's tests) get everything. An item of the definition outside `allow` is refused `403
CAPABILITY_REQUIRED` (`run.ts checkAllow`, after `restrict`, before any cache read); `/counts` refuses per entry. The
tests' `call` (`tests/helpers.ts`) adds edge-bff's context to an object body that names none. The rules are in `CONTRACT.md` section 4a; the tests in `tests/allow.test.ts`.
The suite runs in CI (`.github/workflows/backtest-lookahead.yml`).
