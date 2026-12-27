# pattern-worker (EDGE Pattern Scan)

Private HTTP service that holds the latest rack publication's bars in memory and scans every stock for the chart
patterns of the EDGE engine (`apps/edge-bff/chartpatterns`, `scanPatterns`, profile Strict `FLAG_V0` or Loose
`FLAG_V0_LOOSE`) on 1D, 4h, 1h and 15m (15m: EXEC-CHART-PATTERNS PS-R3, CP63, the user 2026-12-18: "15"), for the Pattern
Scan page. The engine reads each bar's length from the bars' own keys, so its rules by timeframe (no tight flag under one
hour, CP68 A) need no list here. EXEC-CHART-PATTERNS CP55 B (the user 2026-12-17: "B —
Worker hanya untuk halaman Pattern Scan; I68 hanya di Terminal"): the scan moved here from the screener-worker, so the
worker the live site's Screener uses computes no pattern. The contract it keeps is `CONTRACT.md` here and
`verification/pattern_scan/CONTRACT.md` (section 2, the routes and the result).

- **Caller.** edge-bff (`apps/edge-bff/app/pattern_scan.py`) is the only caller, on the private network, with
  `x-pattern-worker-key`; the browser never reaches it. edge-bff stores the results (the scheduled scans' of 11:00 and
  15:00 WIB, PS-R13, and each Screen's) in PostgreSQL and answers the page from them (CP56); it calls this worker only for
  a Screen or a scheduled scan of data not yet scanned, never when the page opens (PS-R12). This worker holds no database
  credential and writes nothing but its disk cache.
- **The engine's identity** (EXEC-CHART-PATTERNS CP71 A, the user 2026-12-18: "A ya"). `src/version.ts`
  `CHART_PATTERNS_VERSION`: `cp-` and the first 16 hex of the sha256 over every file of `apps/edge-bff/chartpatterns/src`
  (the folder walked whole) and every module outside it those files load at run time (today
  `apps/edge-bff/terminal/src/calc/indicators.ts`), in path order, each as its path, NUL, its byte length, NUL, its bytes.
  Never raised by hand. Every result names it (`engine`), edge-bff stores the results by it (a result of another engine
  is stale and scanned again, CP60 B), each scan here is keyed by it with the profile's `configHash`, and `/health` names
  it `versions.chart_patterns`. It is computed once in the main thread when the worker starts (the compute threads never
  read the files: `PatternScans` is given it). It replaced chartpatterns `ENGINE_VERSION` (`cp-0.2.0`).
- **Runtime.** Node 22 with type stripping and no npm dependency, started with the backtest worker's module loader
  (`apps/backtest-worker/loader/register.mjs`, imported, never copied or changed), as the screener-worker.
- **What computes a number.** The chart pattern engine only (`src/patterns.ts` turns its patterns into rows: the keep
  rules, the levels, the ratios). The bars are the publication's, read as the Screener reads them: the daily bars with the
  backtest core's `priceSeries`, the intraday bars with its `intradaySeries`, cut at the publication's session.
- **What it reuses.** The screener-worker's modules, imported, for loading the publication: `refresh.ts` (the `/state`
  poll, the caps, the grants, the manifest cross-check, the backoff, the idle pause), `snapshot.ts` (`buildSnapshot`
  with `barsOnly`: the bars and the universe rows, no series pre-warmed), `intraday.ts` and `frames.ts` (the 4h, 1h and 15m
  frames, loaded on first use), `pool.ts` (the compute threads), `errors.ts` and `log.ts`. Their bars-only options
  (`Refresher` `barsOnly`, `BuildInput.barsOnly`) are the only change they took; the Screener's own path is as it was.
- **Data access.** terminal-api only, with its key (`TERMINAL_PROXY_KEY`): `GET /state`, `POST /xsection` (the `price`
  and `actions` files; an `intraday-{tf}` file when a scan first reads its timeframe), `GET /manifest/{ticker}`
  (the cross-check) and `GET /reference/tickers` (names and sectors). No optional file (`mcap`), no broker day, no
  `brokers` or `stock_lists` reference: the Screener's data is not read here. Downloads only from presigned URLs on
  `PATTERN_FILE_ORIGIN`.

## Layout

| File | Role |
|---|---|
| `src/server.ts` | `node:http` API: the key, `/health`, `/ready`, the scan routes; the refresh host (bars-only build on a builder thread, install on every compute thread, all-or-nothing swap that stops the older publication's scans); the frame host; `main()` |
| `src/patterns.ts` | the scans (`PatternScans`: per timeframe and profile, in chunks on the compute threads, shared by every caller, cached by data and engine), the rows and their keep rules (`patternRows`), the data version rule (`dataVersion`, CP56) |
| `src/thread.ts` | a compute or builder thread: install or drop a snapshot or a frame (the screener-worker's thread protocol, so its Pool runs it), the bars-only build, a frame's build, one chunk of a scan |
| `src/config.ts` | environment variables (no defaults for limits) and their checks |
| `src/version.ts` | the engine version (sha256 over the files that decide an answer, and the Node major) and the chart pattern engine's identity (`CHART_PATTERNS_VERSION`, CP71 A: sha256 over the engine's folder and the modules it loads) |
| `tests/` | `node:test` suites on the screener-worker's fake terminal-api (`apps/screener-worker/tests/fake-terminal.mjs`) |

## API

`CONTRACT.md` holds the rules. The header `x-pattern-worker-key: $PATTERN_WORKER_KEY` is required on every route except
`/health` and `/ready` (else `401 UNAUTHORIZED`).

| Route | Answer |
|---|---|
| `GET /health` | `{ok, versions: {pattern_engine, chart_patterns, price_data}, published_at, data_versions: {1D, 4h?, 1h?, 15m?}, refresh, scans: {held, running, slots}}` (`chart_patterns`: the engine's identity, `cp-` and 16 hex) |
| `GET /ready` | `200 {ready: true}` with a publication loaded, else `503 SCREENER_NOT_READY` with `Retry-After` (the Railway healthcheck) |
| `POST /v1/patterns` | `{timeframes, profile}` -> `200 {state: done, key, result}` (gzip) once every timeframe's scan is held, else `202 {state: running, key, progress}`; `400 TIMEFRAME_UNAVAILABLE` for a timeframe not served |
| `GET /v1/patterns/{key}` | the same shapes for a key a POST gave; `404 NOT_FOUND` once the scan is no longer held (a new publication, a restart) |

The worker answers scans only. Its route of one stock's bars for the chart was removed 2026-12-18: the page reads the
candles from the stock's published files through terminal-api (EXEC-CHART-PATTERNS CP70 B); a scan's result carries the
candles each stock's first view needs (CP241, `patterns.ts` `candlesOf`, `apps/edge-bff/shared/candle-pack.ts`), which edge-bff keeps.

Every timeframe of a result carries `data_version` (CP56: the first 32 hex of sha256 of `<tf>|<price file
sha256>|<intraday-{tf} file sha256, empty for 1D>` over the publication's xsection index; edge-bff derives the same value
from terminal-api's `/state`, so it knows whether a stored result is of the newest data without waking this worker) and
`finished_at` (when its scan ended).

## The publication

The screener-worker's refresh rules (its README, "Refresh, snapshot and swap", rules 1-7) with the bars only: the poll
of `/state` every 60 s (paused after `PATTERN_IDLE_POLL_S` without a keyed request, so Railway can put the service to
sleep; the next keyed request resumes it), the caps before any grant, skip-unchanged, grants only for what the disk cache
lacks, the build on a builder thread (`price` and `actions` decoded, every ticker checked against its `/manifest`), the
install on every compute thread and the swap, all-or-nothing; a failure keeps the previous publication and retries with
the backoff. A publication whose daily files are the same advances (`published_at` and the intraday files follow it, no
rebuild). A swap stops the scans of the older publication (their keys answer `404 NOT_FOUND`, edge-bff posts again) and
drops it at once: nothing here is pinned to a version. The 4h, 1h and 15m frames are the screener-worker's (`frames.ts`: loaded
on first use on a builder thread, one at a time, at most three held, released after 15 idle minutes or when the
publication no longer reads them).

## Configuration

Every limit has no default: the process logs `config_invalid` naming the variable (never its value) and exits.
`src/config.ts` (`loadConfig`, `VARIABLES`) is the source of this table (`tests/config.test.ts` holds the two equal). The
proposed values are **not measured on Railway**: the scan's cost is the screener-worker's measured per-stock time
(about 0.1-0.3 s a stock: 1D about 2 minutes of one core over about 900 stocks, 4h 1.5-3, 1h about 4.5).

| Variable | Kind | Meaning | Proposed value |
|---|---|---|---|
| `PORT` | optional (8080) | HTTP port | not set: 8080, the port the private URL names |
| `PATTERN_WORKER_KEY` | required | shared secret with edge-bff (`x-pattern-worker-key`), at least 32 characters | secret: 64 hex generated on Railway, never printed; edge-bff reads it by reference |
| `TERMINAL_URL` | required | terminal-api origin on the private network | `http://terminal-api.railway.internal:8080` |
| `TERMINAL_PROXY_KEY` | required | the key sent to terminal-api as `x-terminal-proxy-key` | a reference, never a value: the screener-worker's (`${{terminal-api.TERMINAL_SERVICE_KEY_SCREENER_WORKER}}`; EXEC-CHART-PATTERNS CP59 A, the user 2026-12-17: "Setuju CP58 sampai CP61"; its reads are logged under the screener-worker's name); a service account of its own later (`${{terminal-api.TERMINAL_SERVICE_KEY_PATTERN_WORKER}}`, a terminal-api change and redeploy) |
| `PATTERN_FILE_ORIGIN` | required | the bucket origin every presigned URL must have | the screener-worker's `SCREENER_FILE_ORIGIN`, copied without printing it |
| `PATTERN_THREADS` | required | compute threads; every one of them scans | 10 since 2026-12-26 (EXEC CP246, the user's; the replica may use 20 vCPU); with 2 the four timeframes of Strict took 8 min 8 s that day (before the engine's refinement: a 1D scan in about a minute; 4h, 1h and 15m in about 1-2.5 minutes; 15m reads 1,500 bars a stock as 1h does) |
| `PATTERN_THREAD_HEAP_MB` | required | each compute and builder thread's V8 old-generation limit (MB) | 512 |
| `PATTERN_CACHE_DIR` | optional | file cache by sha256 on the container's disk; writable by uid 1000 | `/tmp/pattern-cache` |
| `PATTERN_CACHE_DIR_BYTES` | optional | the disk cache's budget, required with `PATTERN_CACHE_DIR` | 96000000 (the daily files and the 4h and 1h files of two publications; with 15m its file of two publications more, not measured: to be raised with the user's go, a variable change redeploys) |
| `PATTERN_DOWNLOAD_CONCURRENCY` | required | HTTP requests in flight to terminal-api and the bucket | 16 (the screener-worker's) |
| `PATTERN_DOWNLOAD_RETRIES` | required | retries of a network error or a 5xx | 3 |
| `PATTERN_RETRY_BASE_MS` | required | backoff base: retry k waits base x 2^k | 500 |
| `PATTERN_HTTP_TIMEOUT_MS` | required | longest one HTTP request may take, body included | 60000 |
| `PATTERN_DEADLINE_MS` | required | bounds no wait since 2026-12-18: it bounded the chart's bars route, removed then (CP70 B); still read and required until it is taken off the service | 20000 |
| `PATTERN_SCANS_KEEP` | required | finished scans kept in memory (one timeframe, one profile, one publication each) | 16 (4 timeframes x 2 profiles x 2 publications; 12 set on Railway before 15m: to be raised with the user's go, a variable change redeploys) |
| `PATTERN_MAX_FILE_BYTES` | required | gzip bytes of one xsection file, checked on the index before any grant | the screener-worker's `SCREENER_MAX_FILE_BYTES` |
| `PATTERN_MAX_INFLATED_BYTES` | required | bytes one file may inflate to | the screener-worker's `SCREENER_MAX_INFLATED_BYTES` |
| `PATTERN_MAX_REFRESH_BYTES` | required | gzip bytes one refresh may download in total | the screener-worker's `SCREENER_MAX_REFRESH_BYTES` |
| `PATTERN_MAX_REQUEST_BYTES` | required | bytes of one request body (a scan body is under 100 bytes) | 4096 |
| `PATTERN_IDLE_POLL_S` | optional (300) | seconds without a keyed request after which the `/state` poll pauses (0 never pauses) | not set: 300 |

Memory (Railway, not a variable): the daily bars (about 60 MB), at most three frames (4h, 1h, 15m) of about 75 MB each, and the threads'
heaps. Measured on the service 2026-12-26: 942 MiB at the peak of a screen of four timeframes with 2 threads, 834 MiB after it until the service
sleeps; about 106 MB more a thread (measured on another machine). With 10 threads, Loose, the same day:
2,007 MiB at the peak, about 7 cores, 2 min 21 s for the four timeframes. The limits are 4 GB and 20 vCPU
since 2026-12-26 (the user's; one update call sends both, or Railway resets the other).

## Logs

One JSON object per line on stdout (`{ts, level, event, ...}`), from the HTTP thread and the threads. No key, header,
body or presigned URL is ever logged. `start`, `stop`, `config_invalid`; `refresh` (with `data_versions`),
`refresh_skipped`, `refresh_deferred`, `REFRESH_FAILED`, `swap`, `advance`; `patterns_start`, `patterns` (one line per
finished, failed or stopped scan: timeframe, profile, stocks, scanned, skipped, rows, chunks, ms), `patterns_chunk_failed`,
`pattern_engine_failed`; `frame_built`, `frame_loaded`, `frame_released`, `frame_failed`; `http` (method, path, status,
ms; not `/health` and `/ready`); `request_failed`, `task_failed`, `thread_killed`.

## Build and run

```
# from apps/pattern-worker
npm start      # node --experimental-strip-types --import ../backtest-worker/loader/register.mjs src/server.ts
npm test       # node:test, every suite, one file at a time

# image (repository root as context)
docker build -f apps/pattern-worker/Dockerfile -t pattern-worker .
```

The image keeps the repository layout under `/app` and copies every folder `src/version.ts` hashes whole, so the engine
version is the same in the repository and in the image. It runs as the image's `node` user.

## Tests

| Suite | What it locks |
|---|---|
| `patterns.test.ts` | a scan answers 202 with its progress then 200; one scan shared by every caller and joined by concurrent ones; `TIMEFRAME_UNAVAILABLE`, bodies by field, an unknown key; the rows equal the engine's own patterns of a synthetic double bottom (fields, keep rules, keys, ADV20, rvol); each timeframe's `data_version` and `finished_at`; a 1h scan on its frame; a 15m and a 1h scan of the same bars (the engine's tight flag on 1h only, CP68 A; the other families alike); a scan stopped by a publication swap leaves no job and kills no thread |
| `server.test.ts` | `/health` and `/ready` before and after the first publication; the key on every other route; no Screener route; the body cap; the bars-only load (no series, no broker day, no optional file, no `brokers` or `stock_lists` reference); an advance (the intraday files and the data versions follow it, no rebuild); the idle pause and resume; the data version vectors edge-bff's tests hold too |
| `config.test.ts` | every limit required with no default; errors name the variable, not the value; the optional variables; this README's table equals `VARIABLES` |
| `version-sources.test.ts` | the engine version covers every module the image's start command loads (`scripts/engine_version_coverage.mjs`); a content hash; the chart pattern identity (CP71 A): its format, stable on a copy of its files, another identity for a change of any file it reads (a byte added, a byte changed), a new or renamed file of the folder, a missing module refused by name, and every file it reads in the image |
| `image-imports.test.ts` | the image holds every module its start command loads (`scripts/check_image_imports.mjs`, ERRORS M405) |

## Deploy

**Locked to branch `live` since 2026-12-27 (LIVE_PROMOTION.md section 1b; `python3 scripts/engine_lock.py`): it serves both sites, reads `terminal-api-live` and deploys when `live` moves, never by `railway up`. A change is tried on a copy,
`pattern-worker-beta`, uploaded as below under that name.**

Created by the user on 2026-12-18 (service `e4ded0c1-51d3-4fc6-a753-a272ad47a79a`, environment dev; RAILWAY_CHANGELOG.md
2026-12-18): `.railway/railway.ts` declares it (`patternWorker`: private, sleeps when idle (Serverless), healthcheck
`/ready` 300 s, restart ALWAYS, 4 GB and 20 vCPU, its watch paths every path its image copies), from GitHub (repository
`rednightt33/saniti`, branch `main`, root directory `/`, Dockerfile `apps/pattern-worker/Dockerfile`, Wait for CI off as
the other workers). Changing its source or settings on Railway is the user's own action (ERRORS M514); every deploy waits
for the user's go (AGENTS.md "Deploys"). edge-bff (the beta) reaches it at `http://pattern-worker.railway.internal:8080`
with `${{pattern-worker.PATTERN_WORKER_KEY}}`. A sleeping worker is woken by edge-bff's call itself (its wake transport),
which only a Screen or a scheduled scan of data not yet scanned makes, never the page's opening
(`verification/pattern_scan/CONTRACT.md` section 4, "The worker's sleep, and what wakes it").
