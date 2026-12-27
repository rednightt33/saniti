# broker-pnl-worker (EDGE Broker P&L)

Private HTTP service that answers the Broker P&L page's two on-demand queries, the per-stock figures under a broker pick
or a behaviour (`/v1/aggregate`) and a Custom range of up to 63 sessions (`/v1/custom`), **without PostgreSQL per
request**: it holds the published broker day files in memory, as the screener-worker does for the Screener. EXEC-BROKER-PNL
BP-SVC; the user 2026-12-05: "Bisa nggak kita buat service sendiri seperti screener worker yang tujuannya adalah untuk
serve page ini specifically"; "C, setuju P7 dulu, periode lama boleh tunggu lebih lama"; "Jalankan servis opsi C".
`CONTRACT.md` holds the rules it promises edge-bff.

- **Caller.** edge-bff (`apps/edge-bff/app/broker_pnl.py`) only, on the private network, when `BROKER_PNL_WORKER_URL`
  is set; otherwise edge-bff asks terminal-api as before. The request and the answer are terminal-api's
  (`verification/broker_pnl/CONTRACT.md` 5.1), so the page does not change.
- **Runtime.** Node 22 with type stripping, no npm dependency.
- **What computes a number.** The page's own walk, `apps/edge-bff/broker_pnl/src/model.ts` (`walk`, `sumSides`, `daily`,
  `factorAt`), imported, never copied: the one TypeScript walk proven equal to the SQL (dev job `e80d0618`). The worker
  feeds it the inputs the SQL functions read (`src/figures.ts`; `verification/broker_pnl/CONTRACT.md` section 4) and
  writes the answers as terminal-api does (`src/answers.ts`, `src/round.ts`). The SQL functions stay the reference.
- **Data access.** terminal-api only, with a service key of its own, never the EDGE gateway key (decision UD132, the user
  2026-12-06: "B: buat kunci khusus dulu, sehingga service ini tertunda sedikit"): the account
  `broker-pnl-worker@terminal.local` (migration `20261206_100`), whose key is terminal-api's
  `TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER`, sent as `x-terminal-proxy-key`. It reads `GET /state` (the xsection index: the
  price file and the broker day files `broker-YYYY-MM-DD`), `POST /xsection` (presigned URLs, 16 names per call;
  terminal-api `XSECTION_SERVICES`), `GET`/`POST /broker_pnl` (the page family's index and `broker_pnl-meta`: the periods,
  the sessions, the basis decisions; terminal-api `PAGE_FILE_SERVICES`). terminal-api refuses it the page's queries
  (`POST /broker_pnl/aggregate`, `/broker_pnl/custom`: the gateway key only) and every other page family (403
  `gateway_only`). Its grants count per clock hour against the service ceilings (`terminal.usage_hour`; a start is about
  30 grants and 442 files, far below 20,000 grants, 100,000 files and 100,000 MB an hour). Files only from presigned URLs
  on `BROKER_PNL_FILE_ORIGIN`. No PostgreSQL or bucket credential; it writes nothing but its disk cache.

## Layout

| File | Role |
|---|---|
| `src/server.ts` | `node:http` API: the key and the owner tag, the two routes, the caches (aggregate LRU, Custom LRU), one computation per question (callers join it), the Custom answer written as text in chunks (the event loop stays free), `/health`, `/ready`, `main()` |
| `src/scheduler.ts` | admission: the queue, the owner lanes (least recently served first), the slots (`BROKER_PNL_RUNNING`, `BROKER_PNL_CUSTOM_RUNNING`), the deadline, a caller that leaves |
| `src/publication.ts` | the refresh: poll `/state`, the meta, the price file and the broker days of the presets' window (carried when unchanged), the build and the swap; `DayReader` and `OldDays` (old Custom days read on demand); the reading threads |
| `src/price-thread.ts`, `src/day-thread.ts` | the threads that download, check (sha256, size, inflate cap) and parse the price file and the broker day files, and hand back compact arrays; their heaps are released when they end |
| `src/data.ts` | the meta check, the closes, a broker day kept as typed arrays (Regular rows: side, net lots n0, net-side price p0; traded value per ticker), the process's broker table |
| `src/book.ts` | a snapshot: the session axis, each stock's closes on it (own close, last close on or before, the close before the first session), the basis factors per session, the days held in memory |
| `src/figures.ts` | the figures: a stock's sides walked over a range (feature_09_positions), the five presets (refresh_feature_09), the aggregate (feature_09_stock_figures for one investor and show key), a Custom range's sides and series (feature_09_stock_days) |
| `src/leaderboard.ts`, `src/lb-thread.ts` | EXEC-LEADERBOARD: the Leaderboard's snapshot (leaderboard-day and the newest 300 broker days, Regular rows with buy and sell values), `POST /v1/leaderboard/group` (`daily: false` leaves out every stock's daily net, nine tenths of the answer, UD951) and `/v1/leaderboard/custom` (verification/leaderboard/CONTRACT.md 5; CONTRACT.md 5.1) |
| `src/answers.ts`, `src/round.ts` | the requests' checks, the answers' columns and refusals (terminal-api's), Python's and PostgreSQL's rounding |
| `src/api.ts`, `src/config.ts` | the terminal-api client (its service key, retries, caps), the variables |
| `src/demand.ts` | UD203: when a part was last asked for; whether it polls, sleeps or drops its data (`CONTRACT.md` 5.2) |
| `tests/` | `node:test` suites (below); `tests/bench/bench.ts` the measurement (not run by `npm test`) |

## Refresh and memory

1. `GET /state` every 60 s; a refresh only when `finished_at` changes; a failure keeps the previous snapshot and retries
   after 60 s doubling to 16 min (a newer publication at once). `/health` says the phase and the last error.
2. The publication must index `broker_pnl-meta`, the price file and the broker day file of every session from the
   earliest preset start (YTD, or 6M early in a year) to `as_of`; without the meta the routes answer 404
   `broker_pnl_not_refreshed`, as terminal-api does. Each file is checked against `BROKER_PNL_MAX_FILE_BYTES` first.
3. Unchanged files are not read again (the meta and the price file by sha256; a day the held snapshot or the old-day
   cache has with the same sha256). Nothing changed: only `published_at` advances.
4. The price file and the broker days are read in threads of their own (their JSON parsed there); the main thread keeps
   the closes from 2025-01-02 (with each stock's last close before it) and the days as typed arrays (about 0.43 MB a day).
5. Build (the session axis, closes and factors; then the five presets walked, one event-loop turn apart) and swap.
   Days leaving the presets' window (YTD restarts in January) move to the old-day cache.

Old days: a Custom range before the presets' window reads its days from storage on demand (one grant, the reading thread)
and keeps them least recently used out (`BROKER_PNL_OLD_DAYS`); "periode lama boleh tunggu lebih lama" (the user).

Sleep and load on demand (UD203, the user 2026-12-11: "Worker tidur saat sepi, dan dibangunkan begitu halaman Broker P&L
atau Leaderboard dibuka"; ERRORS M656; `CONTRACT.md` 5.2): the worker held about 0.5 GB all day although the two pages are
opened rarely (the live site does not use it: its Leaderboard is beta-only and its edge-bff has no worker URL). Now each
part (Broker P&L, Leaderboard) loads on its first ask or on `POST /v1/warm`, which edge-bff sends when the part's page
opens; a part unused for 5 minutes stops polling `/state`, so Railway puts the service to sleep about 10 minutes later
(`sleepApplication`); a part unused for 15 minutes drops its data if the service is still awake. Steps 1-4 above run when
a part loads. The days use one ticker table for the process and the Leaderboard keeps whole-rupiah values as 48-bit
integers (`CONTRACT.md` 5.1).

## Equal to the SQL

`verification/broker_pnl/worker_check` (job.py on orc-test-runner, read-only; check.ts runs the worker's own modules on
the rows the files hold) compares the worker's answers value by value with terminal-api's (its SQL and its rounding):

| Run | Values | Differing | Note |
|---|---|---|---|
| local rehearsal database (`verification/broker_pnl/db`, the hand cases HAND/HNDB, a `terms` factor, a suspension, a listing inside the period, a warrant, a holiday) | 9,013 | 0 | six aggregates, two Custom ranges |
| dev, job `2c0e47e1` (2026-12-05) | 1,976,577 | 13 | WMPP: the job read closes from 2024-10-01 only, so its seed close (2024) was missing: a job error, fixed |
| dev, job `e404d718` (2026-12-05) | 1,976,577 | 9 | `up_share` of 9 stocks in YTD without a filter: below |

The 9: every day value of every broker-side equals the one Feature_09_Broker_Position stores (63,329 values of the 10
stocks checked); the group sums of these stocks have sessions where every trade was at one price, so the true sum is 0
rupiah and the float sum is 0 or about ±1e-7 rupiah; PostgreSQL sums them in hash order, the worker in broker order, so
the sign of that noise (an "up" session or not) differs on 1-2 of 204 sessions. It occurs only without a broker or
behaviour filter, a combination the page reads from the publisher's stocks file, never from the aggregate.
`BROKER_PNL_FORMULAS.md` section 9.

## Measured

Dev (job `e404d718`, the worker's code on dev's rows, 2026-11-09 data: 204 YTD sessions, 4.96 M Regular rows held):

| | Worker | SQL (terminal-api's query) |
|---|---|---|
| the five presets walked (refresh build) | 0.6 s (YTD 0.22 s) | refresh_feature_09: 1-2 min |
| aggregate: behaviour dipadd, YTD | 93 ms | 1,540 ms |
| aggregate: 3 broker-sides, 3M | 45 ms | 554 ms |
| aggregate: investor F underwater, 6M | 47 ms | 1,743 ms |
| aggregate: 2 codes, 1M / rallysell, 20D / YTD no filter | 9 / 11 / 83 ms | 267 / 370 / 3,476 ms |
| Custom 3M (63 sessions, 54,349 sides, 25.9 MB) | 589 ms | 13,573 ms |
| Custom 2025-03-03..14 (10 sessions, 33,072 sides), compute only | 178 ms | 5,513 ms |
| the presets' days in memory | 88 MB (204 days) | |

Local, the service as its own process with the proposed variables (`tests/bench/bench.ts`, 2026-12-05): a synthetic
market of 860 stocks and 100 brokers, every weekday from 2025-01-02 (483 days, 25,876 Regular rows a day, about 2.5
times dev's broker-sides per period), a 1.33 M-row price file; the files served over HTTP:

| | |
|---|---|
| ready (223 days and the price file read, five presets built) | 6.5-7.3 s |
| RSS at ready (glibc thresholds set as the Dockerfile sets them) | 477 MB (641 MB without them); V8 heap 110 MB, typed arrays 165 MB |
| RSS peak while loading | 619 MB |
| RSS after two 57 MB Custom answers cached and 63 old days read | 686 MB |
| aggregate cold / cached | 29-93 ms / 3-4 ms |
| 20 different aggregates at once, 20 owners | 20 of 20 answered; 19 ms to 617 ms (terminal-api on the beta: 9 of 20 refused 429) |
| Custom 63 sessions in memory, 57 MB answer | 2.6-3.3 s; cached 0.2 s |
| Custom 63 old sessions (read from the bucket) | 3.1-3.8 s; again from the old-day cache 2.2-2.8 s |
| Leaderboard group (check C1207-C01, 2026-12-07: a snapshot of dev's size, 844 + 20 stocks x 300 days, 89 brokers with dev's spread of rows; through edge-bff's relay) | one new group 125-212 ms (before: 340-419 ms); a cached one 5-12 ms through edge-bff, 30-65 ms the first time its bytes are checked (before: 168-289 ms, all of it on edge-bff's event loop); 20 new groups of 20 owners at once: 20 of 20, the slowest 1.47-1.82 s (before: 3.2-4.6 s); 20 of one owner at once: 9-11 answered, the rest 429 `busy` (`lane` `account`: `BROKER_PNL_OWNER_QUEUE` 8, `BROKER_PNL_OWNER_INFLIGHT` 1; the page asks one group at a time) |
| Broker P&L Custom, 63 sessions, 34.8 MB of JSON (check C1207-C01: 500 stocks, 75 brokers, 75,000 broker-sides; through edge-bff's relay) | from the worker's cache 79-101 ms, 632 ms the first time its bytes are checked (before: 1.31-1.54 s every time, edge-bff compressing it again); 5 owners at once from the cache 136-284 ms (before: 2.6-5.0 s); the first request 3.5 s (before: 3.1 s; computed 1.6-1.8 s, compressed once at level 1 in 1.0 s, 13.6 MB) |

Proposed Railway memory limit: 1 GB (dev's data holds fewer sides than the bench).

UD203 (2026-12-11, `tests/bench/bench.ts` with `BENCH_MEMORY_ONLY=1`: the same synthetic market, 204 Broker P&L days and
312 Leaderboard days, production glibc settings, 512 MB heap):

| | RSS | Leaderboard values held | load |
|---|---|---|---|
| before UD203, both parts held from start | 709 MB | 175 MB | at start |
| after, both parts held (`BROKER_PNL_IDLE_POLL_S=0`) | 628 MB | 145 MB | at start |
| after, nobody asked yet | 91 MB | | |
| after, the Broker P&L page opened | 410 MB | | 5.9 s locally (Railway: about 30 s, below) |
| after, both pages opened | 653 MB | 145 MB | Leaderboard 4.7 s locally (Railway: about 29 s) |
| asleep (no request for about 15 minutes) | 0 | | the next ask starts the service, then loads its part |

The Leaderboard's values fall 17% (two 48-bit arrays instead of two Float64 arrays, the per-day ticker list replaced by
ids); the Broker P&L days were already typed arrays. The largest saving is the sleep: the memory is held only while a page
is in use. On Railway the load reads every file from the bucket: the worker's start of 2026-12-08 (deployment `2828d612`, both parts at once) loaded the Leaderboard in 29.2 s and the Broker P&L in 31.1 s (its days 18.7 s, the prices 8.2 s, the build 2.8 s); the local times serve the files from the same machine. A sleeping service starts in 1-3 s, so the wait after a quiet spell is
mostly the load.

UD207 (EXEC-WAKE-FIXES, the user 2026-12-13: "UD207 dengan unduhan paralel plus cache di volume kecil, setuju? ... OK";
ERRORS M656, its open part): a woken worker loads faster in three ways.
- The broker days and the price file are read at the same time (`src/publication.ts`; before, one after the other: on
  Railway 2026-12-12 the days 16.8 s, then the prices 15.3 s, the build 1.3 s, 34.2 s in all). The refresh log names
  `load_ms` (both together) beside `days_ms` and `price_ms`.
- With `BROKER_PNL_CACHE_DIR` on a volume, every file read is kept on disk by its sha256 (terminal.ts DiskCache, checked
  again each time it is read, least recently used out above `BROKER_PNL_CACHE_DIR_BYTES`); a day already on disk is read
  without a grant (`DayReader`, `LbRefresher`; `days_from_disk` in the `refresh` and `leaderboard_refresh` log lines). A
  disk copy that fails its check is dropped and every day of that read is granted and downloaded again. After a sleep only
  the days and the price file the publisher wrote since are downloaded.
- `BROKER_PNL_DOWNLOAD_CONCURRENCY` 16 (was 8): the downloads that remain (a cold start, a new publication) go two times
  wider.

Measured locally 2026-12-13 (`tests/bench/bench.ts`, `BENCH_MEMORY_ONLY=1 BENCH_IDLE_POLL_S=300`, production glibc
settings; the files are served from the same machine, so the times show no network and only the memory is
representative; `BENCH_CONCURRENCY`, `BENCH_CACHE_DIR` new):

| | RSS peak while the Broker P&L loads | RSS peak while the Leaderboard loads | RSS, both held | days from disk |
|---|---|---|---|---|
| before (one after the other, 8 downloads) | 611 MB | 934 MB | 673 MB | |
| days and prices together, 8 | 910 MB | 883 MB | 623 MB | |
| together, 16 (two runs) | 902-915 MB | 954-1,012 MB | 669-671 MB | |
| together, 16, disk cache, cold | 1,097 MB | 1,061 MB | 754 MB | 0 |
| together, 16, disk cache, woken (two runs) | 918-985 MB | 986-1,078 MB | 782-795 MB | 223 of 223 |

The bench holds about 2.5 times dev's broker-sides; on Railway the worker held 256 MB after the Broker P&L load and 412 MB
with both (2026-12-12) against the bench's 418 and 673 MB (about 0.6 times). By that ratio the Broker P&L load peak rises
from about 370 MB to about 550-600 MB on dev, the same height as the Leaderboard's load peak already had (about 570 MB),
under the 1 GB limit; the RSS held with both parts may rise by about 60-110 MB (the bench's 623-671 to 754-795 MB with the
disk cache; not yet explained, measured on Railway after the upload). Expected on Railway (estimate, measured after the
upload): a wake with the files on disk loads in the price file's time (about 15 s when the publication is new, a few
seconds when it is not) instead of 34 s. The disk cache holds 132 MB at the bench's size (223 + 312 days and the price
file); `BROKER_PNL_CACHE_DIR_BYTES` 400 MB on a 1 GB volume.

## Configuration

Every limit is required (no default; the two idle settings of UD203 are optional settings with defaults, as the
screener-worker's `SCREENER_IDLE_POLL_S`); a missing or invalid variable stops the start with `config_invalid` naming it
(never its value). `src/config.ts` reads exactly these:

| Variable | Rule | Proposed dev value |
|---|---|---|
| `PORT` | 1-65535, default 8080 | not set |
| `BROKER_PNL_WORKER_KEY` | at least 32 characters | secret: 64 hex generated on Railway; edge-bff's `BROKER_PNL_WORKER_KEY` references it |
| `TERMINAL_URL` | an http(s) origin, no path or credentials | `http://terminal-api.railway.internal:8080` |
| `TERMINAL_PROXY_KEY` | at least 32 characters | a reference, never a value: `${{terminal-api.TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER}}`, the worker's own service account (UD132); never the gateway key `${{terminal-api.TERMINAL_PROXY_KEY}}` |
| `BROKER_PNL_FILE_ORIGIN` | scheme://host[:port], `*.` allowed | the screener-worker's `SCREENER_FILE_ORIGIN` (`${{screener-worker.SCREENER_FILE_ORIGIN}}`) |
| `BROKER_PNL_DOWNLOAD_CONCURRENCY` | at least 1 | 16 (UD207; 8 before) |
| `BROKER_PNL_DOWNLOAD_RETRIES` | at least 0 | 2 |
| `BROKER_PNL_RETRY_BASE_MS` | at least 0 | 250 |
| `BROKER_PNL_HTTP_TIMEOUT_MS` | at least 1 | 60000 |
| `BROKER_PNL_MAX_FILE_BYTES` | at least 1 | 24000000 (2 x the price file's 11.8 MB) |
| `BROKER_PNL_MAX_INFLATED_BYTES` | at least 1 | 150000000 (2 x its 74 MB of JSON) |
| `BROKER_PNL_PRICE_HEAP_MB` | at least 64 | 768 (the reading threads' heap) |
| `BROKER_PNL_CACHE_DIR`, `_BYTES` | optional | UD207: `/cache` on the volume `broker-pnl-worker-cache` (1 GB), 400000000 (before: not set, every start read the files again) |
| `BROKER_PNL_OLD_DAYS` | at least 0 | 63 (one 3-month range, about 27 MB) |
| `BROKER_PNL_QUEUE` / `BROKER_PNL_OWNER_QUEUE` | at least 1; owner at most queue | 32 / 8 |
| `BROKER_PNL_OWNER_INFLIGHT` | at least 1 | 1 |
| `BROKER_PNL_RUNNING` / `BROKER_PNL_CUSTOM_RUNNING` | at least 1; Custom at most running | 2 / 1 |
| `BROKER_PNL_AGGREGATE_DEADLINE_MS` | at least 1 | 20000 (edge-bff waits 30 s) |
| `BROKER_PNL_CUSTOM_DEADLINE_MS` | at least 1 | 60000 (edge-bff waits 75 s) |
| `BROKER_PNL_AGGREGATE_CACHE` / `BROKER_PNL_CUSTOM_CACHE` | at least 0 | 256 / 2 (terminal-api's) |
| `BROKER_PNL_MAX_REQUEST_BYTES` | at least 64 | 16384 |
| `BROKER_PNL_IDLE_POLL_S` | optional, at least 0, default 300 | not set (UD203: a part unused this long stops polling, so the service can sleep; 0 loads both parts at start and polls always, as before) |
| `BROKER_PNL_IDLE_DROP_S` | optional, at least 0, default 900; 0 or at least the poll pause | not set (UD203: a part unused this long drops its data; 0 never) |

## Tests

`npm test` (CI: `.github/workflows/backend-tests.yml` job `broker-pnl-worker`):
- `figures.test.ts`: every preset under 18 filters and three Custom ranges against `tests/market.ts Sql`, a line-by-line
  restatement of the migration's functions that never calls model.ts, on a synthetic market with the special cases;
  and a plain stock against the page's own `computeStock` (equal to the bit);
- `server.test.ts`: the routes over HTTP with terminal-api faked (`tests/market.ts fakeTerminal`): readiness, the key and
  the owner tag, the shapes, the caches, a shared computation, old days on demand, every refusal, the queue, the
  deadline, the lanes, the refresh rules;
- `shapes.test.ts`: the columns, decimals and bounds read from terminal-api's module; the reading threads;
- `round.test.ts`: Python's and PostgreSQL's rounding (values checked in Python 3 and PostgreSQL 16);
- `demand.test.ts` (UD203): ready before any data, each part loaded on its first ask or `/v1/warm`, the poll paused when
  idle and resumed on the next ask, the data dropped after the drop pause and loaded again, `IDLE_POLL_S=0` as before;
- `leaderboard.test.ts` also: the 48-bit values against the Float64 ones, a day with a fractional or too large value kept
  as Float64 with the same answers, the ticker table.

## Deploy (proposed; each step waits for the user's confirmation, AGENTS.md "Deploys")

**Locked to branch `live` since 2026-12-27 (LIVE_PROMOTION.md section 1b; `python3 scripts/engine_lock.py`): it serves both sites, reads `terminal-api-live` and deploys when `live` moves, never by `railway up`. A change is tried on a copy,
`broker-pnl-worker-beta`, uploaded as below under that name.**

A new service, not GitHub-connected at first (a CLI upload from the repository root, as the backtest-worker), declared in
`.railway/railway.ts` (commented block) once it exists.
1. terminal-publisher (CLI upload): the broker day files from 2025-01-02 and the meta's factor in full. Its next daily
   runs fill the days 60 a run, newest first; or one Run Now in the mode `broker-days` fills them at once (a large read,
   about 10.8 M rows: restart Postgres after it). The changed `broker_pnl.py` makes the next run refresh the Broker P&L.
2. The worker's own key on terminal-api (UD132), in this order:
   1. the migration `database/migrations/20261206_100_terminal_broker_pnl_worker_account.sql` on dev (one row,
      expand-only, idempotent; the running terminal-api ignores it until its key exists), read back, then its line in
      `APPLIED.sha256`;
   2. terminal-api's code of this branch (`app/main.py` `XSECTION_SERVICES` and `PAGE_FILE_SERVICES`; a CLI upload, it
      is not GitHub-connected; terminal-api serves the live site too, and the gateway key keeps every route it has);
   3. terminal-api's variable `TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER`: a generated secret (64 hex, at least 32
      characters, different from every other key); setting it redeploys terminal-api (or set it with the upload of
      step 2, one deployment). Until it is set terminal-api answers the worker 401 `proxy_key_rejected`.
3. The service `broker-pnl-worker` (create, then `railway up` with `apps/broker-pnl-worker/Dockerfile`, root `/`):
   healthcheck `/ready` (300 s), restart ALWAYS, memory limit 1 GB, its variables above, `TERMINAL_PROXY_KEY` the
   reference `${{terminal-api.TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER}}` (resolved when the worker deploys, so after step
   2). It is ready once the publication indexes every day of the presets' window.
4. edge-bff (the beta): `BROKER_PNL_WORKER_URL=http://broker-pnl-worker.railway.internal:8080` and
   `BROKER_PNL_WORKER_KEY=${{broker-pnl-worker.BROKER_PNL_WORKER_KEY}}`, with the code of this branch (a push to main).
   Unset, edge-bff asks terminal-api as before.
5. The live site (edge-bff-live) only on the user's request: the same two variables when `live` moves to that code.
