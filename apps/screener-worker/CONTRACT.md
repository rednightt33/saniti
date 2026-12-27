# screener-worker: the private API contract

The rules between edge-bff (`apps/edge-bff/app/screener.py`, its only caller) and the screener-worker. The wire types
are in `apps/edge-bff/screener/src/core/contract.ts` (report API CONTRACT section 8); this file states what the worker
promises on top of them. Report references: `06` TARGET ARCHITECTURE, `06d` MULTI-USER SCALE AND COST, `08` API
CONTRACT (approval-gate report, EXEC-SCREENER).

## 1. Transport and identity

- Private network only (`http://screener-worker.railway.internal:8080` on Railway); the browser never reaches it.
- `x-screener-worker-key: $SCREENER_WORKER_KEY` (at least 32 characters) on every route except `GET /health` and
  `GET /ready`. A missing or wrong key answers `401 {"error":{"code":"UNAUTHORIZED"}}` (the backtest worker's code; it
  is not a contract code because the page never sees it: edge-bff logs it and answers `503 SCREENER_UNAVAILABLE`).
- `x-screener-owner`: the first 16 hex of HMAC-SHA256(`SCREENER_WORKER_KEY`, `owner_key`) (contract.ts
  `WORKER_OWNER_TAG`), on every call except `/health` and `/ready`. It selects the owner's lane and budget; the worker
  never learns the owner. Absent: one shared lane `-`. Malformed: `422 INVALID_INPUT` field `x-screener-owner`.
- `/ready` takes no key because a Railway healthcheck sends no header; it says only whether a snapshot is loaded.
- A request body is read to its end before the answer, at most `SCREENER_MAX_REQUEST_BYTES` of it kept (`413
  REQUEST_TOO_LARGE` beyond). A caller that closes its connection before the answer cancels its work.

## 2. Routes

| Route | Answer | Encoding |
|---|---|---|
| `GET /health` | `WorkerHealth {ok, versions, published_at, snapshot_age_seconds, refresh}`; `versions` null and `refresh` `loading` before the first snapshot; `refreshing` while a publication is built; else `ready` or `failed_keeping_previous`. `snapshot_age_seconds` = now − `published_at` | JSON |
| `GET /ready` | `200 {ready: true}` with a snapshot; else `503 {ready: false, retry_after_seconds, error: {code: SCREENER_NOT_READY}}` with `Retry-After` | JSON |
| `GET /v1/catalog` | `CatalogResponse` (8.4): `versions`, `data` (with `refresh`), `limits[]`, `indicators[]`, `metrics[]`, `fundamentals[]`, `periods`, `groupings`, `presets[]`; additive `stock_lists` (EXEC-SCREENER-STOCK-LISTS: `StockListsBlock`, the indices and groups of the reference file `stock_lists` with the listed stocks in each, or `REQUIRES_DATA` with the reason) | gzip when accepted; `ETag`; `If-None-Match` → `304` |
| `GET /v1/universe` | `UniverseResponse`: every listed stock, hidden ones included, with remarks; additive `indices` and `groups` per row (the codes of its current lists; absent while the stock-lists file is not available) | gzip when accepted; `ETag`; `304` |
| `POST /v1/run` | `RunRequest` → `RunResponse` (8.5) | gzip (`Content-Encoding: gzip`), `ETag` |
| `POST /v1/preview` | `PreviewRequest` → `PreviewResponse` (8.6); each overlay carries its series' `unit` (registry scaling class, additive, EXEC-SCREENER-ADD) | gzip, `ETag` |
| `POST /v1/counts` | `CountsRequest` → `CountsResponse`; an entry whose definition is refused carries `{item_id, error}` | gzip, `ETag` |
| `POST /v1/validate` | `{schema_version: 1, definition}` → `{valid: true, definition_hash, normalized, versions}` (versions additive: the registries it was checked against) or the first refusal | JSON |

EXEC-MULTI-TIMEFRAME F3 (the user's go 2026-12-07, "A - jalankan"; UD172 B, UD174 A, UD176 A, UD177, UD178 A), additive
on the routes above, no new route:
- `GET /v1/catalog` adds `timeframes[]` (`CatalogTimeframe {timeframe, through, bars_per_year, window_bars}`, ascending
  by bar length) when the publication serves an intraday file: one entry per `intraday-{tf}` file of the state.json
  xsection index at most `SCREENER_MAX_FILE_BYTES` (a larger one is left out and logged `intraday_over_cap`); `through`
  is the session of its newest bar cut at the snapshot's evaluation date, `bars_per_year` and `window_bars` as state.json
  `intraday` names them (null when it does not). It follows the publication only, so every replica lists the same.
- A definition may name `timeframe` (the base: `daily` or one of `catalog.timeframes`; absent is daily and a daily
  definition hashes as before) and each condition its own (the base or a higher one, daily included). A timeframe the
  publication does not serve is refused `422 METRIC_UNAVAILABLE` (`details.allowed`), a condition below the base `422
  INVALID_CONDITION`; both name the field, a right and a wrong example.
- `POST /v1/preview` with an intraday base: `timeframe` names it, `bars.d` holds exchange-clock keys
  (`YYYY-MM-DDTHH:MM`), `ihsg_close` is aligned to those bars and the overlays and markers are those of the conditions on
  the base; `perf` stays daily.
- A request reads a frame the replica is still loading, or one not held while the held frames are all in use by running
  screens (UD178 A): it waits at most 8 s (never past its deadline), then `503
  SCREENER_NOT_READY` with `Retry-After: 5` and `details.timeframes`; the load goes on and the retry reads it (the user
  2026-12-09: a delay is fine, the page says the Screener is being prepared).

Every computed answer opens with `versions` and `data` (a run answer with `schema_version` first), so edge-bff reads
`price_data` and `published_at` from the first inflated bytes of a gzip answer without parsing the rest (6d.5).
`ETag` is `"<sha256 of the JSON bytes>"`. Catalog and universe bytes depend only on the publication, the versions and
the publication's outcome: two replicas at one publication answer the same bytes and the same `ETag`.

## 3. Versions and pinning (06d.4)

- `versions` = `{screener_engine, registry, screener_registry, price_data, flow_data}` (+ `definition_hash` on a
  run). `price_data` is `datafile.dataVersion` over (ticker, `price`, pack sha256) of every ticker of the publication.
  `flow_data` (EXEC-SCREENER-FLOW-CANDLES P4, user 2026-11-07; `verification/screener/P4_BROKER_DAYS.md` section 3) is
  the sha256 over the sorted `name:sha256` of the broker day files the snapshot loaded, null when none.
- `data` adds, P4: `flow_through` (the newest loaded broker day, null when none) and `broker_window` `{first, last,
  sessions, complete}` (the loaded broker days; `complete` false while days of the publication's window, its newest 60
  indexed broker days, wait for a follow-up refresh; `{null, null, 0, true}` when the index names none). It is the last
  field of `data`. `trade_flow_through` (ERRORS M1403, 2026-12-25; absent while the publication has no trade flow file) is the
  last session of that file. A flow condition is read at the last session of the dataset its indicator reads
  (`metrics[].flow.needs`, absent for the broker data): the broker days end at `flow_through`, the trade flow at
  `trade_flow_through`, and one may be newer than the other. While the trade flow ends first, a run with a condition on it
  answers with the warning `FLOW_LAGGED` (the date it was read at). A setting is refused when the dataset holds fewer sessions
  than it needs, each dataset with its own count. Pinning stays on `price_data`: a change of the broker days alone is a new snapshot at the same
  `price_data`, which replaces the previous one at once.
- Flow conditions (EXEC-SCREENER-FLOW-CANDLES P5a; `verification/screener/P5_FLOW.md`): `metrics[]` holds the Terminal's
  48 flow indicators (`kind` `flow`, `id` `FL01`-`FL48`, their setup in `flow`: parameters, output kinds, the sessions
  they read at their defaults) and the retired Phase 2 flow entries (`retired`, always unavailable); `limits[]` adds
  `broker_depth`. A flow condition is refused `422 METRIC_UNAVAILABLE` while the broker window is incomplete (details
  `reason_code` `FLOW_UNAVAILABLE`, `reason` in plain words) or without broker days, and `422 LIMIT_EXCEEDED {limit:
  'broker_depth', allowed, needed}` when it reads more sessions than the loaded window holds; its summary has `source`
  `flow` and `eval_date_basis` `flow_date`, its cells the date of the stock's last candle with broker data (`eval_date`,
  null with NA `FLOW_UNAVAILABLE` for a stock without broker data in the window). Both codes are among edge-bff's
  relayed ones; no new code.
- Candlestick patterns (EXEC-SCREENER-FLOW-CANDLES P6; `verification/screener/P6_CANDLES.md`): `metrics[]` holds the 20
  patterns of the Backtest core's candle registry (`kind` `pattern`, `group` `Candlestick`, the registry's parameters
  with their meaning, `tests` `state` and `event`, `default_test` an event within 3 sessions). A condition tests one as
  `{"kind":"state","pattern":...}` (Detected on the evaluated session), `{"kind":"event","within":N,"signal":
  {"pattern":...}}` (Detected within N sessions) or a window over either (the event with `within` 1); a value test, a
  measure, a rank or a comparison with a pattern is refused `422 INVALID_CONDITION` naming these tests and a right and a
  wrong example. The signal is the Backtest core's `candles.ts` on the stock's bars; P6 changed `screener_engine` and
  `screener_registry`, no route, field or code.
- `timeframe_data` (EXEC-MULTI-TIMEFRAME F3, additive): `{timeframe: sha256}` of the `intraday-{tf}` files an answer
  read (run, preview and counts; a counts answer names the files of every counted entry, cache hits included); absent
  when the answer read only daily bars, so a daily answer's versions are as before. The frame is read through the
  snapshot's evaluation date (UD174 A: what is known when it runs), so a pinned `data_version` pins the frames too.
- `data_version` (optional on run and counts, required on preview) pins a request to a snapshot: the current one, or the
  previous one for `SCREENER_PREVIOUS_GRACE_S` after a swap.
- A version the replica held and dropped, or one older than both: `409 DATA_VERSION_CHANGED` (the page reads the catalog
  again and runs again).
- A version the replica does not know while terminal-api names a publication it has not loaded (its `/state` read again
  at most every 5 s for this check): `409 DATA_VERSION_PENDING` (worker-only). edge-bff retries once on a new
  connection, then answers `503 SCREENER_NOT_READY` with `Retry-After: 2`.
- No snapshot yet: `503 SCREENER_NOT_READY` with `Retry-After` while the first one loads; `424 DATA_INTEGRITY` (the
  latest publication failed its checks) or `424 DATA_UNAVAILABLE` (nothing could be loaded) when it failed and no
  earlier snapshot is held.

## 4. Admission (06d.6; P33)

In this order, before a computing request reaches a thread:

1. A result-cache hit is answered at once, outside every queue and budget.
2. The per-request budget: the worst case (every non-pre-warmed series of every enabled condition and metric filter on
   every S0 survivor, as the cost model predicts) above `SCREENER_MAX_CPU_MS` → `422 LIMIT_EXCEEDED {limit:
   'compute_budget', allowed, needed, costliest}`, never cut short.
3. The per-owner budget (P33): thread milliseconds the owner tag used in the last 60 s, plus the predicted cost of its
   waiting and running requests, plus this one, above `SCREENER_OWNER_CPU_MS` → `422 LIMIT_EXCEEDED {limit:
   'owner_cpu_budget', allowed, needed, retry_after_seconds}`; the message names the wait.
4. The queue: more than `SCREENER_QUEUE` requests waiting on the replica → `409 BUSY {limit: 'queue'}`.
5. The owner's lane: at most `SCREENER_OWNER_INFLIGHT` running per owner tag; the rest wait in the lane, served by deficit
   round robin across lanes weighted by the predicted cost. A newer request of the same page (`client_order.page`,
   higher `seq`) replaces a waiting older one, which answers `409 SCREEN_REPLACED` / `PREVIEW_REPLACED`.
6. The deadline: `SCREENER_DEADLINE_MS` from arrival, queue included → `504 TIMEOUT`.

## 4a. The context: rights, allow, limits (EXEC-BACKTEST-REVAMP P5; EXEC-MU-ACCOUNTS Phase 3b)

Every request body (run, preview, counts, validate) carries `context`, which edge-bff sets from the session (a page
never sends it): `{rights?, allow, limits?, served?}`; `verification/edge_multiuser/access_tiers/CONTRACT.md` section 8b "3b
in detail" and "3b follow-up" are the specification. Any malformed part, or a field outside these four, is `422
INVALID_CONTEXT` naming it (`run.ts parseContext`). Since step 3 of the 3b deploy order `allow` is required: a body
without a context, or a context without `allow`, is `422 INVALID_CONTEXT` at `context.allow`, the message saying how to
pass it with a right and a wrong example (right: `{"indicator": "*", "flow_indicator": ["FL01"], "candle_pattern": [],
"screener_metric": "*"}`; wrong: no allow, or `{"indicator": "I01"}`).

- `served` (UD666; absent: none): the indicators the account has the public face of (`apps/edge-bff/screener/src/core/served.json`). A setting
  or an output the face does not offer is `422 INVALID_CONDITION` at its place, before the normalizer (`run.ts gateSent`, core `served.ts`);
  `normalized` of a validation comes back without such an indicator's settings, and `params_resolved` never holds them for any account.
- `rights`: distinct known rights (today `flow_point_in_time`); absent: none. A definition reading an admin-only flow
  version without it: `422 CONDITION_RESTRICTED` (`run.ts restrict`).
- `allow` (required since step 3; edge-bff expands the indicator and Flow kinds from the Terminal's grants,
  `terminal.indicator` and `terminal.flow_indicator`, user decision 2026-11-18 "gate-nya adalah terminal"): an object
  with exactly the kinds
  `indicator`, `flow_indicator`, `candle_pattern`, `screener_metric`, each `"*"` or a list of distinct ids (possibly
  empty). Every item the normalized definition names is checked (`run.ts checkAllow`): indicator refs (`indicator`);
  `flow.metric`, the Screener's own `fnet` and `ksei_net` included (`flow_indicator`); `pattern.type`, a candle id as
  `candle_pattern` and every other pattern as `screener_metric`; `universe.attr` and `xsection.metric`
  (`screener_metric`); wherever they sit (conditions on or switched off, window inner tests, both sides of a comparison,
  a rank's or transform's `of` and reference arguments, `universe.metric_filters`; extra columns, saved My metrics and
  presets reach the worker as such definitions). The four transform metrics `hi52`, `lo52`, `rs` and `vol_ratio` reach
  the wire as their transform with no id and are not gated by id. An item outside `allow` answers `403
  CAPABILITY_REQUIRED` with `field` (its JSON path, e.g. `definition.conditions[2].test.metric.indicator`), `details:
  {kind, id, capability}` (`capability` = `terminal.indicator:<id>`, `terminal.flow_indicator:<id>`,
  `screener.candle_pattern:<id>` or `screener.metric:<id>`: the family edge-bff expands for this worker, `run.ts
  CAPABILITY_FAMILY` = edge-bff `app/allow.py FAMILIES`) and a message naming the item, that the plan does not
  include it, and how to pass. `/counts` answers it per entry (`{item_id, error}`), so one locked saved screen does not
  fail the others.
- `limits`: only `max_cpu_ms`, `owner_cpu_ms`, `owner_inflight`, `max_conditions`, `max_metric_filters`, `max_counts`,
  `max_timeframes` (whole numbers; at least 1, `max_metric_filters` at least 0); each request uses min(the worker's
  `SCREENER_*` ceiling, the value). The catalog's `limits[]` still states the worker's own ceilings.
- `max_timeframes` (EXEC-MULTI-TIMEFRAME UD179 B; UD180 A, the user 2026-12-10: "A") has no ceiling of the worker's
  own (`run.ts PlanOnlyLimit`): the plan's value is the limit, absent none. edge-bff sends it from the plan's
  `screener.max_timeframes` (`app/allow.py WORKER_LIMITS`; migration `20261210_050`; no plan holds one yet, and the
  admin's `*` never sends one). It counts the different timeframes a definition combines, daily as one: the
  definition's own and every condition's, a switched-off condition too (it stays in the screen, as `allow.timeframe`
  holds it); the universe and its filters are not counted. Above it, validate, run, preview and each counts entry are
  refused 422 `LIMIT_EXCEEDED` at the condition that brought the first timeframe beyond the limit, `details {limit:
  "max_timeframes", allowed, needed, timeframes: [{timeframe, base, conditions: [ids]}]}` shortest first, the message
  naming each timeframe with its conditions and the way out with a right and a wrong example
  (`edge-bff/backtest/src/core/tflimit.ts`, shared with the Backtest). The page reads the plan's value from the
  session's `access.limits["screener.max_timeframes"]`.
- Order on validate, run, preview and each counts entry: normalize (with the request's `max_conditions`,
  `max_metric_filters` and `max_timeframes`), then `restrict`, then `checkAllow`, then any cache read (`server.ts gate`). The result, counts
  and preview caches keep their keys (section 5: nothing of the owner): an answer an admin filled is never served to a
  principal without one of its items, because the refusal comes first.
- Internal calls (the presets of a refresh, the tests' own `normalize`) are never gated; only the HTTP layer reads the
  context.

## 5. Caches (8.10, 6d.2)

- Result cache (gzip answer bytes): keyed by the snapshot identity (`price_data` plus the actions and reference
  contents and `flow_data`), `screener_engine`, `registry`, `screener_registry`, `flow_data` (P4), `definition_hash` and the options that change the
  bytes (`exhaustive`, `explain`), and (EXEC-MULTI-TIMEFRAME F3) the identity of every intraday frame the definition reads
  (the file's sha256 and the session it is read through; absent for a daily definition, whose key is as before);
  nothing of the owner, the page or the order is in the key or in the answer. A hit
  returns the first computation's bytes, `timings_ms` included. Each available preset's result is kept in it for the
  publication (computed by the refresh, never evicted until the snapshot is dropped).
- Counts: match and near counts per (snapshot, definition, frames read), filled by every run and counts request.
- Previews: per (snapshot, definition, ticker).
- Series: each compute thread's SeriesCache holds the snapshot's pinned tails and an LRU of custom-parameter tails; an
  intraday series goes into the same LRU under the frame's own data version (the file's sha256), never pinned.
- Intraday frames (EXEC-MULTI-TIMEFRAME F3): loaded on the first request that reads a timeframe, at most 3 held (UD177),
  a screen reading more timeframes holds the extra ones only while it runs and a timeframe not held waits while the held
  ones are in use by running screens (UD178 A; past the wait `503 SCREENER_NOT_READY`), released after 15 minutes unused and when no held snapshot reads
  its file any more; in shared memory, one copy for every compute thread.
- Files: by sha256 in `SCREENER_CACHE_DIR` (TerminalClient's DiskCache); a cached file is read without a grant.
- Every cache is per replica (P34 a) and dropped with its snapshot.

## 6. Errors

Every error is `{"error": {code, field?, message?, details?}}` with the statuses of report 8.8 (contract.ts
`WORKER_ERROR_STATUS`); refusals name the field where there is one and the fix. Worker-only codes: `UNAUTHORIZED`
(401), `NOT_FOUND` (404, a route), `METHOD_NOT_ALLOWED` (405), `INTERNAL_ERROR` / `OUT_OF_MEMORY` (500, logged with the
stack, answered without it), `DATA_VERSION_PENDING` (409), and `CAPABILITY_REQUIRED` (403, section 4a; edge-bff's
session code, which it relays).

## 7. What the worker never does

It holds no Postgres or bucket credential; it reads terminal-api only with the gateway key (`/state`, `/xsection` in
batches of at most 16 names, `/manifest`, `/reference/tickers`) and presigned URLs on `SCREENER_FILE_ORIGIN`; it
downloads at most `SCREENER_MAX_REFRESH_BYTES` per refresh, broker days included (those beyond wait for a follow-up),
and an intraday file (EXEC-MULTI-TIMEFRAME F3) only when a request reads its timeframe, each at most
`SCREENER_MAX_FILE_BYTES`, one build at a time behind the refresh's own; it writes nothing anywhere but its own
disk cache; it logs no key, header, body or presigned URL; it computes no formula of its own (every number is the
screener core's, over the Terminal's `F` through the backtest core's `Calc`, and a candlestick pattern the backtest
core's `candles.ts`).
