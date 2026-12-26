# broker-pnl-worker: the private API contract

The rules between edge-bff (`apps/edge-bff/app/broker_pnl.py`, its only caller) and the broker-pnl-worker
(EXEC-BROKER-PNL BP-SVC, the user 2026-12-05: "Bisa nggak kita buat service sendiri seperti screener worker yang tujuannya
adalah untuk serve page ini specifically"; "Jalankan servis opsi C"). The worker answers the Broker P&L page's two
on-demand queries in terminal-api's place: the same request and the same answer as terminal-api's
`POST /api/terminal/v1/broker_pnl/aggregate` and `/broker_pnl/custom` (`verification/broker_pnl/CONTRACT.md` sections 3,
5 and 5.1), so edge-bff changes only where it sends them and the page does not change.

## 1. Transport and identity

- Private network only (`http://broker-pnl-worker.railway.internal:8080` on Railway); the browser never reaches it.
- `x-broker-pnl-worker-key: $BROKER_PNL_WORKER_KEY` (at least 32 characters) on every route but `GET /health` and
  `GET /ready`. Missing or wrong: `401 {"error": "worker_key_rejected", "message": ...}` (edge-bff logs it and answers the
  page `503 TERMINAL_UNAVAILABLE`).
- `x-broker-pnl-owner`: the first 16 hex of HMAC-SHA256(`BROKER_PNL_WORKER_KEY`, owner key), the screener-worker's tag
  (edge-bff `app/screener.py owner_tag`). It selects the owner's lane; the worker never learns the owner. Absent: one
  shared lane. Malformed: `400 invalid_request` naming the header.
- `/ready` takes no key (a Railway healthcheck sends none): 200 with a snapshot, else 503 with `Retry-After`. A worker
  that loads on demand (`BROKER_PNL_IDLE_POLL_S` above 0, the default since UD203) is ready at once, before any data:
  each part loads on its first ask (section 5.2).
- A request body is read to its end, at most `BROKER_PNL_MAX_REQUEST_BYTES` of it (413 `request_too_large` beyond). A
  caller that closes its connection stops its work unless another caller waits for the same answer.

## 2. Routes

| Route | Request | Answer |
|---|---|---|
| `GET /health` | | `{ok, phase, published_at, as_of, calculated_at, sessions, memory {from, days}, old_days, presets {key: {from, sessions, stocks, sides, holding, ms}}, anomalies, last_error, load, caches, rss, memory}`; `phase` is `loading`, `refreshing`, `ready`, `failed_keeping_previous`, `failed` or `not_published` |
| `GET /ready` | | `200 {ready: true}` with a snapshot, or at once when the worker loads on demand (`{ready: true, broker_pnl, leaderboard}`: each part's phase, `idle` until its first ask); else `503 {ready: false, retry_after_seconds, phase}` with `Retry-After` |
| `POST /v1/warm` | `{part: broker_pnl\|leaderboard}`, with the key; any other body 400 `invalid_request` naming `part` | `200 {part, phase, ready}`: the part counts as used now and starts loading when it holds nothing (UD203: edge-bff sends it when the part's page opens, `app/wake.py Warmer`, at most once a minute per part) |
| `POST /v1/aggregate` | terminal-api's `AggregateRequest`: `{period: 20D\|1M\|3M\|6M\|YTD, investor: all\|D\|F, show: all\|uw\|pf, brokers: [at most 240 (`MAX_BROKERS`, UD162) codes (YP: both sides) or broker-sides (YP-D)], behaviour: all\|dipadd\|dipsell\|rallyadd\|rallysell}`, extra fields refused | `{as_of, calculated_at, period, period_start, filters {investor, show, brokers (sorted, unique), behaviour}, columns, rows, cached}`: terminal-api's keys in its order; `columns` its `STOCK_COLUMNS`; one row per stock that has a side under the filter, in ticker order; numbers rounded as terminal-api's Python rounds them (`round.ts pyRound`); gzip to a caller that takes it (5) |
| `POST /v1/custom` | terminal-api's `CustomRequest`: `{from, to}` (YYYY-MM-DD; from on or after 2025-01-02 and on or before to) | `{as_of, calculated_at, from, to, period_start, sessions, columns, rows, stocks {columns, rows}, cached}`: terminal-api's keys in its order; `columns` its `CUSTOM_COLUMNS` (the sides file's columns, then `daily_net_value`, one value per session); `stocks` its `CUSTOM_STOCK_COLUMNS`; numbers as PostgreSQL writes them (`round.ts pgRound`); gzip to a caller that takes it, else plain JSON (5) |

| `POST /v1/leaderboard/group` | `{group: "<inv>\|<brk>\|\|<codes>\|<cls>", daily?}` (`daily` false: without the last block, UD951), or chosen brokers each with its own investor types `"mix\|sel\|\|BKFDXD\|all"` (UD162) (EXEC-LEADERBOARD; `verification/leaderboard/CONTRACT.md` 5.1) | `{as_of, group, dates, brokers, market {net, buy, sell, turnover, share}, stocks {t, n1, n5, n20, b1, s1, b5, s5, nv5, nv20, z5, pctl5, z5_n, top3_*, k_*, cr3_*}, daily {fnet {ticker: [...]}}, cached}`; gzip to a caller that takes it (5) |
| `POST /v1/leaderboard/custom` | `{from, to, group?}` (broker dates the worker holds) | `{as_of, from, to, sessions, group, columns, rows, cached}`: per stock f2, f3, f5, f6 over the range, summed per broker (5.2); gzip to a caller that takes it (5) |

`tests/shapes.test.ts` reads the columns, decimals and bounds from `apps/terminal-api/app/broker_pnl.py`;
`scripts/tests/test_broker_pnl_formulas_doc.py` compares the worker's columns with the publisher's and terminal-api's.

## 3. Refusals (terminal-api's shape `{error, message, fields?, retry_after_s?}` and codes)

Check C1207-C02: a refusal the person can cause from the page also carries `say`, one sentence for the person that names
the cause and the way out (the dates a range may take, the unknown broker code, the earliest start that fits) in plain
words without an internal name (`src/answers.ts`); edge-bff passes it as `details.reason` and the refusal's message, the
code then in `details.code`, only when it passes `terminal_access.SAID` (else the code stays the reason). The `message` is
for the operator's log. A 429 `busy` names its `lane`: `account` (the caller's own requests fill its lane) or `all`.

| Status | `error` | When | edge-bff gives the page |
|---|---|---|---|
| 400 | `invalid_request` | a field outside the request's, a value it does not take (`fields`: `[{field, problem}]`) | 400 `INVALID_INPUT` (edge-bff checks the body first) |
| 400 | `custom_range_too_long` | more than 63 sessions; the message and `say` name the earliest `from` that fits with the same `to` | 400 `INVALID_INPUT`, reason `say`, code `custom_range_too_long` |
| 400 | `custom_range_too_large` | the answer passes 120 MB of JSON | 400 `INVALID_INPUT`, reason `say`, code `custom_range_too_large` |
| 404 | `broker_pnl_not_refreshed` | the publication indexes no `broker_pnl-meta` yet | 404 `NOT_FOUND`, reason `broker_pnl_not_refreshed` |
| 429 | `busy` | the queue (`lane` `all`) or the owner's lane (`lane` `account`) is full; `retry_after_s` (5 aggregate, 10 Custom) and `Retry-After` | 429 `BUSY` with the wait and the lane, never a plan limit (check C1207-C01; the page asks again) |
| 503 | `broker_pnl_not_ready` | no snapshot yet (loading, or the last refresh failed: the message names why); `retry_after_s` 5 | 503 `WARMING` with `Retry-After` 5 and `details {reason, retry_after_s}` (UD203: a wait of at most `WARMING_MAX_S` 60 s; the page asks again by itself, `shared/warming.ts`); without a wait 503 `TERMINAL_UNAVAILABLE` |
| 503 | `broker_days_missing` | a Custom range over a date whose broker day file is not published | 503 `TERMINAL_UNAVAILABLE` |
| 504 | `broker_pnl_too_slow` | the deadline from arrival passed (queue included) | 503 `TERMINAL_UNAVAILABLE` |
| 401 | `worker_key_rejected` | the key | 503 `TERMINAL_UNAVAILABLE` (logged) |
| 404 | `leaderboard_not_published` | the publication indexes no `leaderboard-day` (or terminal-api serves no `leaderboard` family yet) | 404 `NOT_FOUND` |
| 503 | `leaderboard_not_ready` | no Leaderboard snapshot yet; `retry_after_s` 5 | 503 `WARMING`, as `broker_pnl_not_ready` |
| 400 | `invalid_request` | a group key outside the form (all investors through all brokers included: it nets to zero), an unknown broker code, a Custom range outside the broker dates held or without one (the last three with `say`) | 400 `INVALID_INPUT`, reason `say` |

## 4. Admission (scheduler.ts)

In order: the snapshot's cache answers at once (`cached: true`); a request equal to one waiting or running (computing or being compressed) joins it; the
queue (`BROKER_PNL_QUEUE` on the replica, `BROKER_PNL_OWNER_QUEUE` per owner tag) else 429 `busy`; the owner's lane (at
most `BROKER_PNL_OWNER_INFLIGHT` computing per owner; a free slot of `BROKER_PNL_RUNNING`, of which
`BROKER_PNL_CUSTOM_RUNNING` for Custom ranges, goes to the lane served least recently); the deadline
(`BROKER_PNL_AGGREGATE_DEADLINE_MS`, `BROKER_PNL_CUSTOM_DEADLINE_MS`) else 504. A Custom range of more than 63 sessions is
refused before it waits.

## 5. Versions and caches

- A snapshot's id is the sha256 of the meta's, the price file's and every broker day file's sha256: a new publication
  whose files are the same keeps the snapshot (only `published_at` moves); any change builds a new one and drops the old
  one's caches.
- Aggregate answers: an LRU of `BROKER_PNL_AGGREGATE_CACHE` per snapshot and request (terminal-api keeps 256). Custom
  answers: an LRU of `BROKER_PNL_CUSTOM_CACHE` (terminal-api keeps 2). Nothing of the owner is in a key or an answer.
- Check C1207-C01 (a 25-30 MB Custom answer took 2.2-3.0 s on the beta even from this cache: edge-bff compressed it again
  on every request): every answer is written once and compressed once, after its scheduler slot is free, and kept so
  (`src/packed.ts`: the gzip member of the answer without its `cached` tail, ended by a full flush; a request compresses
  only its tail and adds the trailer). A caller whose `accept-encoding` takes gzip (edge-bff asks for it) gets those bytes
  (`content-encoding: gzip`); any other caller the same JSON inflated. Levels: 4 for the aggregate and the Leaderboard,
  1 for a Custom answer (tens of MB).
- Files: by sha256 on `BROKER_PNL_CACHE_DIR` when set (terminal.ts DiskCache). Old broker days: an LRU of
  `BROKER_PNL_OLD_DAYS` days (by name and sha256).

## 5.1 The Leaderboard (EXEC-LEADERBOARD, `src/leaderboard.ts`)

A second snapshot beside the Broker P&L's, with its own refresh (`LbRefresher`, the same `/state` poll): `leaderboard-day`
(`GET`/`POST /leaderboard`, its broker date, stocks, universe and broker classes) and the broker day files of the newest 300
broker dates up to that broker date, Regular rows with their buy and sell values, carried by sha256: measured on the beta
2026-12-07, 135,471,110 bytes for 300 days (0.45 MB a day; log `leaderboard_refresh`; it said 0.38 MB and 114 MB, an
inference, until check C1207-C05). Check C1207-C01: the rows are also indexed by broker-side (a group walks only its own
sides' rows) with the stock-day turnover kept, about 4 bytes a row more (about 168 MB at dev's size, INFERENCE: +25% on a
local snapshot of the same size). Its answers share the admission (kind `aggregate`); each answer is written once in its
slot and gzipped once (level 4, in the thread pool, after the slot is free), and an LRU of 32 gzip answers is kept,
dropped with their snapshot. `/health` has a `leaderboard` block (phase, as_of, days, bytes, cache, cache_bytes,
last_error). The figures are the
publisher's rules (`apps/terminal-publisher/leaderboard.py`), restated; `tests/leaderboard.test.ts` checks them on the
publisher's cases and against the rows.

Since UD203 (cara 2 and 4) a broker day keeps one `Uint16Array` of ticker ids into the process's ticker table
(`src/data.ts TICKERS`) instead of a list of names and a map per day, and the Leaderboard keeps a day's buy and sell values
as two whole-rupiah arrays (16 + 32 bits, `pack48`) when every value of that day is a whole rupiah from 0 to below 2^48; a
day with any other value keeps both as Float64 (the check runs per day at load; `days_float` in the log). The answers read
the values through `bvAt`/`svAt`, so they are the same either way (`tests/leaderboard.test.ts`).

## 5.2 Sleep and load on demand (UD203, ERRORS M656)

The user 2026-12-11: "Worker tidur saat sepi, dan dibangunkan begitu halaman Broker P&L atau Leaderboard dibuka" and
"Data dimuat per halaman". `src/demand.ts`:
- **Load per part.** With `BROKER_PNL_IDLE_POLL_S` above 0 (default 300) neither part loads at start; `/ready` answers 200
  at once. The Broker P&L part loads on its first `/v1/aggregate`, `/v1/custom` or `/v1/warm {part: broker_pnl}`, the
  Leaderboard part on its first `/v1/leaderboard/*` or `/v1/warm {part: leaderboard}`; until its snapshot is built a
  route answers 503 `*_not_ready` with `retry_after_s` 5 (edge-bff: `WARMING`).
- **Pause when idle.** A part not asked for `BROKER_PNL_IDLE_POLL_S` seconds stops polling `/state` (log
  `*_poll_paused`); the next ask polls at once (`*_poll_resumed`) and serves the snapshot it holds meanwhile. With no
  outbound traffic Railway puts the service to sleep after about 10 minutes (`sleepApplication`), which frees all of its
  memory; edge-bff's wake transport starts it again on the next request.
- **Drop when idle.** A part not asked for `BROKER_PNL_IDLE_DROP_S` seconds (default 900, 0 = never) drops its snapshot
  (`*_released`, with the bytes it held), for the case where the service stays awake; the next ask loads it again.
- `BROKER_PNL_IDLE_POLL_S=0` keeps the behaviour before UD203: both parts load at start and poll every 60 s.

## 6. What the worker never does

It holds no PostgreSQL or bucket credential and never the EDGE gateway key; it reads terminal-api only with its own service
key (`TERMINAL_PROXY_KEY` = `${{terminal-api.TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER}}`, the account
`broker-pnl-worker@terminal.local` of migration `20261206_100`; UD132, the user 2026-12-06: "B: buat kunci khusus dulu"):
`GET /state`, `POST /xsection` in batches of 16, `GET` and `POST /broker_pnl` and `/leaderboard`, the routes terminal-api opens to that key
(`XSECTION_SERVICES`, `PAGE_FILE_SERVICES`; never the page's queries), and presigned URLs on `BROKER_PNL_FILE_ORIGIN`; it writes
nothing anywhere but its own disk cache; it logs no key, header, body or presigned URL; it computes no figure of its own:
every number is the page's walk (`apps/edge-bff/broker_pnl/src/model.ts`) over the inputs the SQL reads, and the SQL
functions stay the reference (`verification/broker_pnl/worker_check`).
