# Pattern Scan: the contract between the page, edge-bff and the pattern-worker

EXEC-CHART-PATTERNS F3 (the user 2026-12-17: "Gas both."; design: mockup v8 "Pattern Scan", locked "Ok locked"; name
"Pattern Scan"). The page scans the market on demand for the chart patterns of the EDGE engine
(`apps/edge-bff/chartpatterns`, 32 types) on the timeframes the user chooses (1D, 4h, 1h, 15m; 15m: EXEC-CHART-PATTERNS
PS-R3, CP63, the user 2026-12-18: "15"; the Screen toggles beside the
button) and lists them; filters only hide what the scan found. No score: the only quality mark shown is Textbook (CP50). Since CP95 (the user 2026-12-20, "A") Textbook is a tag on a row and in the chart's marks, never a filter; the segment over the matrix is the detection profile, Strict | Loose, which shows at once the stored screen of that profile.
Every pattern is named "Potential <name>" on the page.

CP55 B, CP56, CP57 (the user 2026-12-17: "B — Worker hanya untuk halaman Pattern Scan; I68 hanya di Terminal"; "ketika
pencet screen, atau cron every hourly ... EDGE yang terbitkan"; "Hasil cron diterbitkan sebagai file yang dibaca halaman
saat dibuka"; "CP56 bagian 1"; "Ok A"; the port "both"): the scans moved from the screener-worker to a worker of their own,
`apps/pattern-worker` (the screener-worker, which the live site's Screener uses, computes no pattern for this page; the
Screener has no pattern condition yet, and a later one reads the stored results of section 4 without rework). edge-bff
stores every finished scan (section 4), answers Screen from it while it is of the newest data, runs the scans that EDGE
issues itself (since PS-R13, 2026-12-18: at 11:00 and 15:00 WIB, and 20:30 since 2026-12-27, no longer hourly), and writes the port's event of each
finished scan (section 5). Only a Screen and those scans reach the worker: opening the page does not (PS-R12).

## 1. Who computes what

- **pattern-worker** (`apps/pattern-worker`, private) runs the engine (`scanPatterns`, profile `FLAG_V0` strict or
  `FLAG_V0_LOOSE`) per stock on the bars it holds: the daily bars of a bars-only snapshot for `1D`, the intraday frames
  (`intraday-4h`, `intraday-1h`, `intraday-15m`) for `4h`, `1h` and `15m`, in its compute threads, off the HTTP thread.
  The engine is given each bar's own key and reads the bar's length from the keys: its rules by timeframe are rows of the
  profile (`minBarMinutes`: no tight flag on a bar under one hour, so none on 15m; PS-R8, CP68 A, the user 2026-12-18:
  "tight kita exclude untuk time frame di bawah 1 jam", "No, terminal juga tetap hide it"; `minBarMinutesLowerTf`: no pattern
  marked Lower TF there either, so no `15m` row has `lower_tf` true; CP214, the user 2026-12-25), never a list here or in the
  page. A pole's target is the breakout + 0.8 x the pole (flags, pennants, tight flags, continuation waves; the profile's `poleTargetK`, CP69 B, the user 2026-12-18: "yang sifatnya pole,
  targetnya kita potong 80%"); every other height keeps 1 x. It loads the publication
  with the screener-worker's modules, imported (refresh, snapshot with `barsOnly`, frames, pool): the price and actions
  files and the tickers reference only, no indicator pre-warmed, no broker day, no optional file. A scan of one timeframe is
  cached per (snapshot or frame key, profile, engine version) and shared by every caller. It holds no database credential.
- **edge-bff** checks the request (session, the tab's access), asks the worker one timeframe at a time, stores each
  finished scan with its port event in PostgreSQL, answers from the stored results while they are of the newest data
  (section 4), and never computes a pattern.
- **the page** draws, filters and sorts; it computes no pattern either.

## 2. Worker routes (private network, `x-pattern-worker-key`)

`GET /health` and `GET /ready` need no key (`/ready`: 200 with a publication loaded, else 503 `SCREENER_NOT_READY` with
`Retry-After`, the Railway healthcheck; `/health`: `{ok, versions: {pattern_engine, chart_patterns, price_data},
published_at, data_versions, refresh, scans}`). Every other route needs the key (else 401 `UNAUTHORIZED`).

### `POST /v1/patterns`
Body `{ "timeframes": ["1D", "4h"], "profile": "strict" | "loose" }` (1 to 4 of `1D`, `4h`, `1h`, `15m`; a timeframe the
publication does not serve is refused with `400 TIMEFRAME_UNAVAILABLE`, naming it).

Answer, when every timeframe asked is cached: `200 { "state": "done", "key": "<hex>", "result": Result }`.
Otherwise the scan starts (or joins the one running) and the answer is `202 { "state": "running", "key": "<hex>",
"progress": 0.37 }` (share of the stocks of every timeframe asked that are scanned).

One timeframe's answer grows with its patterns (about 1 KB each) and its stocks' candles: 1D of Loose about 18 MB of JSON on 2026-12-26.
edge-bff reads up to 64 MB of one answer (`app/pattern_scan.py` `ANSWER_BYTES`; ERRORS M1430).

### `GET /v1/patterns/{key}`
The same shapes for the key a POST gave (`404 NOT_FOUND` for a key the worker does not know, e.g. after a restart: the page
posts again).

The worker answers scans only. Its route of one stock's bars for the chart was removed 2026-12-18: the page reads the
candles from the stock's published files through terminal-api (CP70 B, the user 2026-12-18: "B"; section 3).

### Result
```json
{
  "profile": "strict",
  "engine": "cp-<16 hex: the chart pattern engine's identity, CP71 A>",
  "published_at": "<the snapshot's publication time>",
  "timeframes": {
    "1D": { "as_of": "2026-12-14", "stocks": 912, "scanned": 905, "skipped": [{ "reason": "insufficient_history", "count": 7 }],
            "data_version": "<32 hex>", "finished_at": "2026-12-14T09:12:03.512Z" },
    "4h": { "as_of": "2026-12-14 13:00", "stocks": 912, "scanned": 880, "skipped": [], "data_version": "<32 hex>", "finished_at": "..." }
  },
  "patterns": [ Row ],
  "candles": { "4h": { "BBCA": CandlePack } }
}
```

`candles` (CP241, the user 2026-12-26: "saya mau prosesnya instan kalau bisa"): of every stock with a row, the candles its
chart's first view needs, the very bars the scan read: from `historyBars` (three times the pattern's length, at least 60)
and 10 more before the earliest first point of its rows to the newest bar, at most 1,500. The form and its two ends are one
module, `apps/edge-bff/shared/candle-pack.ts` (`packCandles` here, `openCandles` on the page): `t0` the first bar's key, `d` the
gaps in days or minutes, `k` the decimals (at most 4, as the rows' prices), `c` the closes as changes, `o`, `h`, `l` against
the close; no volume (the chart draws none). A stock with a bar without a price has none. edge-bff takes it out of the
result before it stores or answers it (section 4). About 7.7 to 10.8 KB a stock as text, 28 to 36 KB in gzip for 20 stocks.

### Row (one pattern; the engine's first of each group: `duplicateOf` null)
Kept: every pattern whose stage is `forming`, `awaiting` or `confirmed` at the newest bar, and every closed one (`reached`,
`failed`, `expired`) whose outcome bar is among the newest 30 bars of its timeframe.

| field | meaning |
|---|---|
| `ticker`, `name`, `sector` | from the snapshot's universe (the page reads names through `shared/company-name.ts`) |
| `tf` | `1D`, `4h`, `1h` or `15m` |
| `id` | the engine's id (stable for a pattern within a publication) |
| `type`, `dir` | the engine's type (one of `PATTERN_TYPES`), 1 up or -1 down |
| `stage` | `forming`, `awaiting`, `confirmed`, `reached`, `failed`, `expired` (`ambiguous` is sent as `failed`) |
| `textbook` | the engine's `flags.textbook === true` |
| `lower_tf` | `flags.lowerTimeframe === true`: a pattern small enough to read as one of a lower timeframe (a short sideways box, with its `box_bars`; a short continuation; a triple top or bottom the engine reads only by its second way, CP170), before its breakout too (CP205 (2), the user 2026-12-25); a waiting continuation loses it when its pause reaches the box's minimum length. The page words the tag from the row: a box by its bars, any other pattern by its own name |
| `box_bars` | for the sideways types, the box's bars (`fingerprint.box_bars` when present), else null |
| `vol_ratio` | for the flags and pennants, `fingerprint.volume_consolidation_to_pole` (a plain fact, CP49), else null |
| `t_start`, `t_seen`, `t_complete`, `t_confirmed`, `t_outcome` | bar keys of `times.*` (1D `YYYY-MM-DD`; 4h, 1h, 15m `YYYY-MM-DD HH:MM`, the bar's open time in WIB), null when not yet |
| `close` | the newest close |
| `breakout`, `target`, `invalidation`, `height` | `levels.*` (target null when the engine gives none); `target` and `invalidation` null for a pattern that ended before its breakout (`end_kind` `no_breakout`: levels it never came to, CP83) |
| `end_kind` | how a closed pattern ended (`chartpatterns/src/outcome.ts` `endKind`): `reached`; `failed` or `expired` after its breakout; `no_breakout` when it ended before its breakout, whatever its stage (`failed`: it broke the other way; `expired`: it ran out of time); null while active (CP83, the user 2026-12-18: "reached failed expired dan not breakout mesti dipecah") |
| `end_reason` | the engine's reason (`flags.deadReason`) in plain words, read in the pattern's direction (`endReason`): "broke the other way: closed below the lower line", "ran out of time: the pattern took too long to break out", "fell below its invalidation after the breakout"; null while active |
| `to_breakout` | (breakout - close) / close before the breakout, null after it |
| `to_target` | (target - close) / close, null without a target |
| `progress` | after the breakout: dir x (close - breakout) / dir x (target - breakout), null otherwise |
| `rr` | before or at the breakout, with target and invalidation: dir x (target - close) / dir x (close - invalidation) when both > 0 |
| `age_bars` | bars since the breakout, else since first seen |
| `anchors` | `[{ "role", "t", "price", "kind": "H"|"L", "provisional" }]` sorted by bar; the roles are the engine's (`CHART_PATTERNS.md` section 4). A reversal's first is `lead_in` (CP82): the start of the leg into its first bottom (top), drawn by the Terminal's I68 and no point of the shape (`t_start` is the anchor after it); the page leaves it out of its chart and its dates (`pattern_scan/src/model.ts` `shapeAnchors`) |
| `lines` | `[{ "role", "a": { "t", "price" }, "b": { "t", "price" } }]` |
| `value20` | mean of close x volume over the newest 20 daily sessions (Rp), the same for every timeframe of a stock |
| `rvol` | the newest bar's volume / the mean of the 20 bars before it, on the row's timeframe |

`data_version` (CP56) is the first 32 hex of sha256 of the text `<tf>|<price file sha256>|<intraday-{tf} file sha256>`
(the intraday part empty for `1D`) over the publication's xsection index: the 1D rows read the price file, a 4h, 1h or 15m row
its intraday file cut at the price file's session and the daily universe (stale, ADV20). edge-bff derives the same value
from terminal-api's `GET /state` (`app/pattern_scan.py` `data_version`; both sides' tests hold the same vectors), so it
knows whether a stored result is of the newest data without asking the worker. `finished_at`: when the scan of that
timeframe ended (ISO, UTC).

### As built (the worker, `apps/pattern-worker/src/patterns.ts`; tests `apps/pattern-worker/tests/patterns.test.ts`, `server.test.ts`)
The points the sections above leave open, as the worker answers them (the page reads them so):
- `engine`: the chart pattern engine's identity (CP71 A, the user 2026-12-18: "A ya"), `cp-` and 16 hex, derived from the
  engine's files: `apps/pattern-worker/src/version.ts` `CHART_PATTERNS_VERSION` (`chartPatternsVersion`: every file of
  `apps/edge-bff/chartpatterns/src` and every module outside it those files load at run time, today
  `terminal/src/calc/indicators.ts`, in path order, each as its path, NUL, its byte length, NUL, its bytes; the first 16
  hex of the sha256). Never raised by hand: a change of any of those files is another identity. `/health` names it
  `versions.chart_patterns`. It replaced chartpatterns `ENGINE_VERSION` (`cp-0.2.0`, raised by hand).
- `key`: 32 lowercase hex, of the scans of the timeframes asked; each timeframe's scan is keyed by (timeframe, the
  snapshot's sid and, for 4h/1h/15m, the frame's file and session, profile, the engine's identity, the profile's
  `configHash`). A request's timeframes are put in one fixed order (1D, 4h, 1h, 15m: the daily, then the intraday from the
  longest; the page orders its own display), so `["4h","1D"]` and `["1D","4h"]` are
  one key, and `result.timeframes` lists them in that order. The body takes no other field (422 `INVALID_INPUT` naming it);
  a bad `timeframes` or `profile` is 422 `INVALID_INPUT` with that field.
- The bars scanned: `1D` each stock's newest 600 daily bars; `4h`/`1h`/`15m` every bar the frame holds (its `window_bars`),
  each with its own key (the engine reads the bar length from them). `as_of`: `1D` the publication's session; an intraday
  timeframe the frame's newest bar key.
- `skipped[].reason` (sorted): `stale` (its last daily bar is before the session: a suspended stock is not scanned on any
  timeframe), `no_bars` (no bar of the timeframe), `insufficient_history`, `bad_data` (the engine's `health.status`),
  `engine_error` (the engine threw on that stock; logged), `scan_failed` (its chunk failed three times). `stocks` =
  `scanned` + the skipped counts = the listed stocks of the snapshot.
- A stock back after more than 60 market days without a bar is scanned on its bars from the day it came back, on every
  timeframe, however long ago that was (UD670, the user 2026-12-27; `screener/src/core/restart.ts`): no pattern reaches over
  the suspension, and until it has enough new bars it is `insufficient_history`. Its `value20` starts again too (null until
  it has 20 new bars).
- Figures: prices (`close`, levels, anchors, lines) rounded to 4 decimals, ratios (`to_*`, `progress`, `rr`, `vol_ratio`,
  `rvol`) to 6; `value20` is the universe row's ADV20 (the Screener's: SMA20 of close x volume at the session). `close`,
  `to_*`, `progress`, `rr` and `age_bars` are read at the newest bar, also for a closed pattern; `rr` "before or at the
  breakout" = stage `forming`, `awaiting` or `confirmed`; `vol_ratio` on every type ending `_flag` or `_pennant` (the tight
  flags too); `t` of a line end outside the bars is null.
- Life: a scan runs in the compute threads in chunks of about 2.5 s (the pool's system lane, at most `PATTERN_THREADS`
  chunks at once: every thread of this worker scans). A new publication stops the running scans of the older snapshot and
  drops it at once (nothing is pinned to a version here): their key answers `404 NOT_FOUND` (field `key`) and edge-bff
  posts again. At most `PATTERN_SCANS_KEEP` finished scans are kept (the least recently used go first). A scan that failed
  (its frame not loaded within 5 minutes: `503 SCREENER_NOT_READY`; a broken file: `424 DATA_INTEGRITY`) answers that
  error to its key until a POST starts it again. A publication whose daily files are the same advances: `published_at`
  and the intraday files follow it, no rebuild.
- `400 TIMEFRAME_UNAVAILABLE`: `{ "code", "field": "timeframes", "message", "details": { "timeframes": [the ones not
  served], "served": [...] } }`.

## 3. edge-bff routes (same origin, session cookie)

| Route | Does |
|---|---|
| `GET /pattern_scan` | the shell: the page `pattern_scan-app` (`page_app`); the tab id is the page's path and folder, as `/broker_pnl` (the shell derives `/<tab>-app/` from it: `tests/test_page_apps_wired.py`, `test_live_switch.py`). While the tab is lab (EXEC-CHART-PATTERNS CP53 B) the address answers the shell to its holders only (404 otherwise), and the rail entry comes from `catalog/lab_tabs.json` through the session answer's `lab_tabs`, not from the public shell |
| `POST /api/pattern-scan/v1/scan` | CSRF as the Screener's writes; body checked (timeframes, profile). `200 {state: done, key, result}` at once when every timeframe's newest stored result (section 4) is of the newest data; else each timeframe that is not is asked of the worker (`POST /v1/patterns` with that one timeframe) and stored when it ends: `202 {state: running, key, progress, timeframes}` (`timeframes`: each one's share, 1 = finished and stored; progress: the mean share over the timeframes, a stored one counting 1). A timeframe the publication does not serve: `400 TIMEFRAME_UNAVAILABLE` before the worker |
| `GET /api/pattern-scan/v1/scan/{key}` | the same shapes for a key a POST gave: each timeframe not finished asked of the worker again (its key polled; a key the worker lost posted again; a worker still loading asked again); `404 NOT_FOUND` (field `key`) for a key this edge-bff process does not hold (a restart): the page posts again |
| `GET /api/pattern-scan/v1/stored?timeframes=1D,4h&profile=strict` | CP56: the newest stored result of each timeframe asked, whatever its data (the page shows it when it opens): `200 {state: done, key, result, stored: {tf: {data_version, finished_at, fresh}}}` (`fresh` true, false, or null when terminal-api could not be read); `200 {state: none, key: null, stored: {}, message}` when none is stored (not a 404: a browser logs every 404 as an error). Reads PostgreSQL (and terminal-api's `/state` for `fresh`) only, never the worker, not in the background either: opening the page wakes nothing (PS-R12, section 4) |
| `GET /api/pattern-scan/v1/candles?profile=strict&4h=BBCA,TLKM&1D=BBCA` | CP241: `200 {profile, versions: {tf: data_version}, candles: {tf: {ticker: CandlePack}}}`, the candles of the newest stored results, of at most 60 stocks in all (`CANDLE_TICKERS`), a stock without them left out; one request for every timeframe, its address short enough for the door that sends a page's reads with the click (PAGE_LOAD_ARCHITECTURE section 3a); from edge-bff's memory only: no database, no worker, no account limit of terminal-api; a timeframe not held yet (the first seconds after a start) is left out. No wider than the plan (`candles_of_plan`, `terminal_access.capabilities`): none of a dataset the plan does not hold or with a history window, only its stocks; the page then reads the stock through terminal-api, which cuts or refuses it. 422 by field (`profile`, the timeframe, `timeframes`) |

The route of one stock's bars for the chart, relayed to the worker, was removed 2026-12-18: the page reads a stock's whole
history from its published files through terminal-api `POST /api/terminal/v1/bundle`, the Terminal's path (CP70 B, the
user 2026-12-18: "B"; `pattern_scan/src/api.ts`).

Access: the tab `pattern_scan`, the admin on the beta while the tab is not released (`catalog/releases.json` `tabs`).
Refusals as `{ "error": { "code", "field", "message" } }` naming the fix (AGENTS.md gate rule).

As built (`apps/edge-bff/app/pattern_scan.py`; tests `tests/test_pattern_scan.py`): every API route needs
`pattern_scan.view` (`auth.need`, behind `terminal_access.guard` with `relays=False`: the scan and the stored routes read
terminal-api's `/state` for the data versions only, so no value of it reaches an answer, ERRORS M852; the scan with CSRF): a lab tab answers 404 NOT_FOUND on the live site, 403 CAPABILITY_REQUIRED to a plan without
it on the beta, and opens for the admin's `*`. edge-bff checks the body (422 `INVALID_INPUT`, field `body`, `timeframes`,
`profile` or the unknown field) and the key (`[0-9a-f]{16,64}`, field `key`) before the worker; it answers a finished
scan with its own gzip bytes and ETag (the merged result of the timeframes asked, each the worker's one-timeframe result as
stored), and relays the worker's refusals `TIMEFRAME_UNAVAILABLE` 400, `NOT_FOUND` 404, `INVALID_INPUT` 422, `DATA_*` 424
as it gave them and `TIMEOUT` 504; its `SCREENER_NOT_READY` is not relayed (a scan answers 202 and asks again); anything
else from it is 503 `PATTERN_SCAN_UNAVAILABLE`. Without a pattern-worker configured (`PATTERN_WORKER_URL`,
`PATTERN_WORKER_KEY`, set together) the scan is 503 `PATTERN_SCAN_DISABLED`, while a stored result of the newest data still answers a scan and
`/stored` stays readable. The page polls `GET .../scan/{key}` while it gets 202 and posts the scan again on 404.

## 4. The stored results and the scheduled scans (CP56, PS-R12, PS-R13)

`edge_bff.pattern_scan_results` (migration `database/migrations/20261217_020_edge_bff_pattern_scan.sql`): one row per
(timeframe, profile, data version, engine), unique (CP60 B); `state` `running` (a claim of a scheduled scan, no result yet) or `done` (a
finished scan: `finished_at`, `engine`, `published_at`, `as_of`, `stocks`, `scanned`, `patterns`, `bytes` and `result`, the
gzip bytes of the worker's one-timeframe result); `source` `hourly` (EDGE's own scheduled scan: the value the table's CHECK
holds, kept from CP56's hourly scan, which the schedule replaced) or `screen`; `site` the edge-bff that stored it;
`claimed_at` when a claim was made, and on a finished row when a scheduled scan last claimed it or found it fresh (the
slot's mark, below). The results are the publication's, never a person's, and every site reads them (the beta and the
live site share the database). Kept: the newest two done rows of each timeframe and profile (by `published_at`, the newest
and the one before it, for the port's comparison); a result of a publication older than the newest stored is never stored
(the page gets it from memory); claims a day old are deleted.

`KeptCandles` (`app/pattern_scan.py`, CP241) holds the packs of the newest result of each timeframe and profile in memory, zlib each, and
`/candles` reads nothing else (PAGE_PERFORMANCE.md section 7.2: no request of a person reads a price from the database). It is filled by the
scan that ends in this process, and beside the requests from the table below: after a start and at the loop's tick when another site stored a
newer result. `edge_bff.pattern_scan_candles` (migration `20261226_010_edge_bff_pattern_scan_candles.sql`): (`result_id`, `ticker`,
`pack`), the packs of the newest result of each timeframe and profile, written in the transaction that stores it in place
of the ones before, gone with their result. Without the table (an edge-bff deployed before the migration) the packs live in
the process that scanned, until it restarts; the chart then reads the published files as before. A pack over 64 KB is left out.

- **Opening the page wakes nothing** (PS-R12, the user 2026-12-18: "visiting the pattern scan page harusnya tidak
  membangunkan worker. hanya melakukan klik screen now (1) yang akan membangunkan dan menjalankan screen"): `GET /stored`
  reads PostgreSQL and terminal-api's `/state` only. It replaced the page's background wake of the morning
  (`GET /ready` once a minute, "Pattern Scan saja"), removed with its `WARMER`. Only a Screen and the scheduled scans
  reach the worker.
- **Screen (CP56 (a); CP72 (c), option 1, the user 2026-12-18: "yes").** A timeframe whose newest stored result has the
  data version terminal-api's `/state` names now (read with the site owner's terminal headers, kept 60 s) and the engine
  the worker reported last is answered from it, without the worker; the others are scanned and stored. So a person's
  Screen never waits and never wakes the worker when the data has not changed, and the result survives a restart or a
  sleep of the worker.
- **The scheduled scans (PS-R13, the user 2026-12-18: "Scan juga bukan dilakukan per jam, tapi dilakukan setiap jam 11 dan
  setiap jam 3 Ini adalah jadwalnya. Di luar jadwal itu, maka kembali ke poin 1"; CP72 (a) "yes", (b) "no, seluruh",
  confirmed "yes").** edge-bff's loop (`PatternScanLoop`, started with the other loops in `app/main.py`) ticks every
  minute: it sends the port's events, and at 11:00, 15:00 and 20:30 WIB, Monday to Friday (`app/pattern_scan.py`
  `SCHEDULE_WIB`; a change of the times is the user's), it runs the slot's scan once, in a task of its own so the port
  keeps its tick: it reads `/state` and, for each timeframe the publication serves and each profile, Strict first then
  Loose (`PatternScan.scheduled`), whose newest result is not of its data version and engine, claims (timeframe, profile,
  data version) with the table's unique key (a fresh claim of another instance is left; one older than 30 minutes is
  taken over) and asks the worker; a result that is fresh is marked for the slot (`claimed_at`). So a slot whose data did
  not change (an exchange holiday) wakes nothing. A worker still on the older publication (refreshing) is asked again
  until it answers the newest; a scan that fails gives its claim back for the next slot. Outside the schedule only a
  Screen scans. The loop runs only where the tab is served to someone (`principal.beta_only`: while `pattern_scan` is at
  the lab stage, the beta only), with a worker configured, `EDGE_WORKER_ENABLED` and `EDGE_PATTERN_SCAN_LOOP_ENABLED`
  (default on). One log line per run: `pattern_scan_scheduled` (`slot`, `scanned` as `tf/profile`, `failed`, `already`:
  those handled before this run, `not_storable`) or `pattern_scan_scheduled_failed`.
- **A slot missed** (edge-bff restarting or deploying at one of its times). The slot due is the latest time of the schedule
  that has passed today (`due_slot`; none before 11:00, and a slot of an earlier day is never run: its data is the next
  slot's). A process keeps the slot it has started; one that has just started runs the slot due once. Whether a
  (timeframe, profile) was run for the slot is read from the table, never from the process: it was when a finished row of
  it was claimed or marked at or after the slot, or a claim of it younger than 30 minutes stands (a scan another
  instance runs) (`PatternStore.handled`). Those are left as they are; the others are run as above. So a restart after the
  slot ran asks the worker nothing, also when the data changed after the slot (that data is the next slot's) and when the
  slot found every result fresh (each was marked); a slot that never ran, or whose scan stopped with its instance (a
  claim older than 30 minutes), is run once when the loop starts; two instances never scan one data version twice (the
  claims).
- **An engine change** (CP60 B, the user 2026-12-17: "Setuju CP58 sampai CP61"): a stored result is fresh only while
  its data version is the newest **and** its `engine` is the one that makes results now (`engine_now`; CP212, the user
  2026-12-25: "Ya, perbaiki"; ERRORS M1338). That is the engine of edge-bff's own build, read from
  `apps/edge-bff/catalog/chart_patterns.json` (written by `scripts/build_chart_patterns_identity.mjs` with the worker's own
  rule, a generated file), so from the deploy of a changed engine on every stored result is stale: the page opens with them
  marked so, the first Screen scans again on the same data, and the next slot scans each once; edge-bff never wakes the
  worker to ask. A scan that ends more than 15 minutes after the process began and reports another engine wins (the two
  deployed apart: the live site on older code beside the shared worker, a worker rolled back alone). Before CP212 only the
  newest finished scan told the engine, so after a deploy the old results stayed fresh while the data did not change; that
  is still the way when the file cannot be read. The table keeps one finished row per (timeframe, profile, data version, engine);
  a claim is the row with engine `''`. The `engine` is the chart pattern engine's identity (CP71 A, the user 2026-12-18:
  "A ya"; section 2 "As built"): `cp-` and 16 hex, derived by the pattern-worker from the engine's files, never raised by
  hand, so a change of a detector, a profile's threshold, the core or a formula the engine reads is another identity. It
  replaced chartpatterns `ENGINE_VERSION` (`cp-0.2.0`): the first deploy of the derived identity makes every stored result
  stale once.
- **15m** (CP63): the tables take `1D`, `4h`, `1h` and `15m` (migration `20261218_020` widens the timeframe CHECK of
  both; apply it before an edge-bff with 15m deploys). Until it is applied a 15m result cannot be stored: a Screen of 15m
  is answered from memory and the scheduled scan leaves 15m out (`not_storable`, log `pattern_scan_timeframe_not_storable`)
  while it scans the others.
- **The worker's sleep, and what wakes it.** The worker sleeps when idle (Railway Serverless; its `/state` poll pauses
  after `PATTERN_IDLE_POLL_S`). A call to a sleeping worker is refused at the connection; edge-bff's worker client
  (`app/screener.py` `ScreenerWorker`, its transport `app/wake.py` `async_transport`) then asks the worker's `/health`
  until it answers (Railway starts the service on that request over the private network) and sends the call once more
  (`downstream_wake` in the log). The worker then loads the newest publication (about 30 s on Railway, 2026-12-18: a 3 s
  start and a 24 s load) and answers 503 `SCREENER_NOT_READY` with `Retry-After` meanwhile: a Screen answers 202 and asks
  again on its next poll, a scheduled scan after the wait. A read answered 503 `WARMING` or `SCREENER_NOT_READY` with
  `Retry-After` is kept as loading on the page and asked again after the wait while its waits stay under two minutes
  (`pattern_scan/src/api.ts` `warmRead`, the shared rule `shared/warming.ts`); any other refusal is shown at once. Since
  2026-12-18 the chart's candles do not reach the worker (CP70 B, section 3).

## 5. The port (CP57)

The sharing itself is built elsewhere (EXEC-TERMINAL-ALERTS, `apps/edge-bff/alerts/CONTRACT.md`: messages to the person,
posts others see); here only the port. Every stored scan (a scheduled one and a Screen) writes one row of
`edge_bff.pattern_scan_events` in the transaction that stores it: `event_id`, `created_at`, `result_id`,
`previous_result_id`, `timeframe`, `profile`, `data_version`, `as_of`, `published_at`, `source`, `site`, `new_count` and
`event`, the event as it is sent:

```jsonc
{
  "event_id": 12, "created_at": "2026-12-17T03:05:12.345Z",   // added when it is sent (the row's own)
  "schema_version": 1, "kind": "pattern_scan.finished",
  "scan": { "id": "ps_123", "result_id": 123, "timeframe": "4h", "profile": "strict", "data_version": "<32 hex>",
            "as_of": "2026-12-17 13:00", "published_at": "2026-12-17T06:03:23Z", "engine": "cp-<16 hex>",
            "finished_at": "2026-12-17T06:05:12.345Z", "source": "hourly", "site": "beta",   // "hourly": a scheduled scan
            "stocks": 912, "scanned": 880, "patterns": 1430,
            "result": { "table": "edge_bff.pattern_scan_results", "result_id": 123,
                        "route": "/api/pattern-scan/v1/stored?timeframes=4h&profile=strict" } },
  "previous": { "id": "ps_120", "result_id": 120, "data_version": "<32 hex>", "as_of": "2026-12-17 09:00" },   // null: the first
  "new": [ { "change": "forming" | "confirmed", "ticker": "BBCA", "tf": "4h", "id": "<the engine's id>", "type": "bullish_flag",
             "dir": 1, "stage": "forming", "textbook": false, "close": 9875, "breakout": 9950, "target": 10400,
             "invalidation": 9700, "t_start": "...", "t_seen": "...", "t_complete": "...", "t_confirmed": null } ],
  "new_count": 1, "truncated": 0
}
```

`new`: the patterns new since the previous stored scan of the same timeframe and profile, whose newest bar was
`previous.as_of`: newly confirmed (`t_confirmed` after it; stage `confirmed` or `reached`) and newly forming (`t_seen`
after it, not confirmed, stage `forming` or `awaiting`). The engine is causal, so a pattern first seen or confirmed after
that bar was not so in the previous scan. Without a previous scan: those of the newest bar. At most 2,000 entries (the
rest counted in `truncated`). Which patterns a person wants (filters, a watchlist) stays with the consumer, which reads
the rows of the result the event points to.

A consumer reads the rows in order of `event_id` (`PatternStore.events(after)` in `app/pattern_scan.py`). With
`PATTERN_SCAN_EVENT_URL` and `PATTERN_SCAN_EVENT_KEY` set on edge-bff (together or not at all; the key at least 32
characters; unset = stored only) the loop sends each event once, every minute's tick taking those due: `POST` the event's
JSON with `content-type: application/json`, `x-edge-event-id`, `x-edge-event-timestamp` (Unix seconds) and
`x-edge-event-signature: v1=<hex HMAC-SHA256(key, "<id>.<timestamp>." + body)>` (the scheme of the Resend webhook edge-bff
verifies, `app/mailer.py`); a 2xx marks it delivered, anything else is tried again after 1, 2, 4 ... minutes (at most an
hour; `attempts`, `next_attempt_at`, `last_error`). Two instances never send one event twice (a row is taken with `FOR
UPDATE SKIP LOCKED`). Kept 90 days (the housekeeping's `pattern_scan_events` purge).

## 6. The page (`apps/edge-bff/pattern_scan/`, base `/pattern_scan-app/`)

The page opens with the stored results of its default timeframes, 15m, 1h, 4h and 1D, Strict (the scheduled scans' at 11:00
and 15:00 WIB, or an earlier Screen's; `GET /stored`, which reaches no worker, section 4; PS-R14, the
user 2026-12-18: "pattern 15 menit belum ada ya. By default. Harus dipencet screener dulu baru nongol", then "yes"; PS-R3,
CP63 had 15m offered and off), and screens nothing: a screen (`POST /scan`, which answers from the stored results while
they are of the newest data and engine, without the worker, else scans, waking a sleeping worker, with its progress in
the Screen button) runs only on the Screen button or Alt+S
(PS-R12, the user 2026-12-18: "visiting the pattern scan page harusnya tidak membangunkan worker. hanya melakukan klik
screen now (1) yang akan membangunkan dan menjalankan screen"; `src/app.ts` `boot`). A timeframe whose stored scan is
older than the newest data (`fresh` false) or has none stays as stored, with its own date, and marks the Screen button
ready (`.ready`; `src/api.ts` `stored` gives those timeframes as `stale`); with nothing stored the table and the chart say
"No screen of 15m, 1h, 4h, 1D is stored yet. Press Screen to find the market's chart patterns."; a refused read says why
and to press Screen. "Last screen" in the price pill is when the scans of the result shown ended (`finished_at`).
Checked by `tests/look/check.mjs` S1 (the toggles, the stored read of the four timeframes) and W1 (no `/scan` and no poll
when the page opens, fresh, older or none stored; Screen screens).

**A timeframe the publication does not serve** (CP76, the user 2026-12-18: "Diubah: halaman tetap memindai timeframe yang
tersedia, lalu menulis bahwa 15m sedang tidak ada. Perubahannya kecil."): a Screen whose `POST /scan` (or a poll of it, the
worker's refusal relayed) answers `400 TIMEFRAME_UNAVAILABLE` leaves out the timeframes it names (`details.served`, else
`details.timeframes`, section 2) and screens the others chosen again, so a day without 15m still screens 1h, 4h and 1D
(`src/api.ts` `runServedScan`, `unservedOf`). Any timeframe, not only 15m. The heatmap's note (`#mNote`, under its filters;
the toast says the same) reads "15m data is not available right now; screened 1h, 4h and 1D." (two: "15m and 4h data is
not available right now; screened 1h and 1D."); the toggle beside Screen stays chosen, faded as a timeframe the page cannot
use, its title "15m data is not available right now; the last screen read 1h, 4h and 1D. The next screen asks it again.";
the heatmap's 15m filter and head say the same; the Screen button is not marked ready for it. The next Screen asks it again;
once it is served the marks go. With none of the chosen served the refusal reaches the page (its message names the ones
served) and the last screen stays. Checked by `tests/look/check.mjs` S3 and `tests/api.test.ts` (CP76).

Mockup v8 (`EDGE_mockup_pattern_scan_v8.html`, the user's design, locked) made with the shared modules, not the mockup's
own code: `shared/chart-zoom.ts` (`dateZoom`, `axHover`; C1-C6, C12, C15 smooth; the right edge open as
the Terminal's, the user 2026-12-17), `shared/table-fit.ts` (T1 equal gaps, T2 whole rows), `shared/table-sort.ts`
(T9, multiple by default), `shared/table-rove.ts` (T11), `shared/fmt.ts`, `shared/company-name.ts`,
`shared/issuer-logos.ts` (the logo left of the ticker, the user 2026-12-17), `shared/focus-modality.ts`.

Mockup v9 (`verification/pattern_scan/mockup_v9.html`, the user 2026-12-18: "Mockup sudah OK"; items PS-R1 to PS-R11):
- **The instant chart** (CP241, the user 2026-12-26: "ketika kita klik satu ticker dan kita klik ticker yang lain ... take some
  time to load data yang di chartnya ... saya mau prosesnya instan kalau bisa"; ERRORS M1422): the table names the rows it
  draws, 20 beyond the view on each side included (`table.ts` `seen`); `src/ahead.ts` asks their kept candles together (section 3, `/candles`),
  each stock once, 60 ms after the first of them, holds at most 600, and leaves out the ones of another scan than the one shown (`versions`); a click draws at once from what is held (a click before they came waits for that
  request). The whole history is read by the road below only when the pointer, a finger or the focus is on the chart
  (`app.ts` `whole`), and takes the kept candles' place without moving the view (`chart.ts` `more`), so browsing the list reads
  no file. That road is also taken for a stock without kept candles, kept candles that start after the pattern (or the
  person's own pole start) and another timeframe under Candles. `check.mjs` IN1, `tests/ahead.test.ts`, `tests/door.test.mjs`.
- **The page's load follows PAGE_LOAD_ARCHITECTURE.md** (the user 2026-12-26: "branch inilah yang harus menyesuaikan arsitektur
  tersebut"): every read through the door of section 3a, `/stored` the frame document's first read, the kept candles read ahead by the
  rule of the Screener and the Leaderboard; no shared module, cache rule or load step of it is changed.
- **The chart's candles** (CP70 B, the user: "B") come from the stock's published files through terminal-api
  `POST /api/terminal/v1/bundle` (1D: the `price` dataset; 15m, 1h, 4h: the `timeframe` packs, keys on the exchange's
  clock by `utc_offset_seconds`), read by content (`shared/reference-file.ts`) and decoded by the Terminal's own code
  (`shared/price-rows.ts`), so the chart is drawn while the worker sleeps. The window: 1D 250, 4h 500, 1h and 15m 1,500
  bars, or as far back as the first view of the pattern needs (three times its length, at least 60 bars) and 10 bars
  more, at most 6,000 bars (D5 of EXEC-REFINE-23DEC, 2026-12-23: `api.ts` `windowRows`; it was 10 bars before the
  pattern's start, at most three windows). A dataset the plan does not hold shows the
  shell's words in the plot. The chart never asks the pattern-worker.
- **The default view**, the first view of a clicked row and what every reset gives back, on every timeframe (D5 of
  EXEC-REFINE-23DEC, UD516, the user 2026-12-23: "B: Pola mengisi sekitar seperempat lebar chart, minimal 60 candle
  sejarah"; before it 0.8 of the length): before the pattern's first point (or the person's own pole start when earlier)
  three times its length, first point to last, and at least 60 candles of history, or what the stock has; after the newest
  bar half the bars from the first point to it, at least 10, empty for the target and the badges. A pattern whose last
  point is the newest bar fills 22 % of the width. Its prices (PS-R1, PS-R7) hold every candle of those dates, every point of the pattern (the pole's
  start too, and one before the drawn bars), the person's own start, the lines' ends, the breakout and the invalidation,
  the target only if it widens the price axis by 1.3 times or less, and 10% room above and below (`model.ts` `homeX`,
  `homeY`).
- **The pole start** (PS-R2, CP62 1A 2B 3B) of a flag, pennant or tight flag is dragged (or moved with `[` `]`) to a
  candle's low (bullish) or high (bearish) before the pole's top; only the target line and its badge ("Your target")
  change: EDGE's target + direction x `POLE_TARGET_FACTOR` (0.8, the engine's `poleTargetK`, CP69 B) x the change of the
  pole's height. It is kept per account in the preferences (storage key `edge.pattern_poles`, synced, capability
  `pattern_scan.view`; the shell's public copy leaves a lab tab's capability out, `shared/build-shell.mjs`), keyed by
  ticker, timeframe and engine; "Reset to EDGE target" clears it.
- **No reset control on the chart** (PS-R4, CP64 "Pattern Scan saja", CHART_INTERACTIONS.md C5 exception): a right-click,
  a long press or the ContextMenu key opens a menu with "Reset chart view" (Alt+R) and, on a pole pattern, "Reset to EDGE
  target" (`shared/chart-zoom.ts` `resetControl: false`, `zoomReset`).
- **Candles** (PS-R5, CP65): the chosen pattern drawn on the candles of 15m, 1h, 4h or 1D, its points placed by time
  (`model.ts` `tfPlace`); a note says when the data does not reach the pattern's start. Another row goes back to its own
  timeframe.
- **A row's own texts at once**: choosing a row writes its title, dates, legend, figures, marks and steps at once; only the
  plot waits for its candles, and a refused read says so under the row's own title (the user's MBMA screenshot,
  2026-12-18).
- A row click or Enter brings the chart into view when it is scrolled past (PS-R6); a heatmap cell filters the table
  (PS-R9); the stage `confirmed` reads "In play" on this page (PS-R10, CP67; the Terminal's card keeps its words); the
  default-order sentence is gone and "Ranked by … · Clear sort" shows only after a sort (PS-R11).
- **A filter keeps the page where it is** (PS-B1, the user 2026-12-18: "bug, Ketika klik 1 heatmap maka auto scroll up"):
  the table holds 5 to 12 rows by its count, so a filter that leaves few rows made the page shorter and the browser
  clamped its scroll (a heatmap count clicked moved the page up 64 to 171 px at 1440). A heatmap count or name, the
  Timeframe, Quality, Stage, Direction and Pattern filters, the selects, the search and Reset now keep the control used
  where it was on the screen: the page keeps the height its scroll needs (a min-height on `#view`, given back as the page
  scrolls up or grows again) and the scroll makes up for a change of height above the control (the chart's card in the
  stacked layout); a change nobody started (a screen's result) keeps the scroll (`src/app.ts` `keepPlace`; `check.mjs` B1).
- **The Pattern menu** (D6 of EXEC-REFINE-23DEC, the user 2026-12-23: "pindah ke atas tulisan select all dan only one"):
  Select all and Only one stand over the list of patterns, in view while it scrolls under them, and come first in the Tab
  order; a choice writes the marks in place, so its control keeps the focus and the list its scroll (`src/app.ts` `patPop`,
  `patMarks`, `patRows`; `check.mjs` PM2).
- **The search** (CP81, the user 2026-12-18: "keyword search jg harus semua table, not just ticker"): the box above the
  table reads every column as the table shows it (`src/model.ts` each column's `show`, `rowText`, `searchHit`): the ticker,
  the company's name and sector, the timeframe, the pattern's name ("resistance" finds Potential Resistance Breakout),
  Textbook, the stage's word and the figures; each word typed must be found, in any order and case; a figure also without
  its thousands commas and with a plain minus. The heatmap's counts follow it as the table does. `tests/model.test.ts`
  locks each column's `show` to the text its cell draws, so a column added is searched too.
- **The chart's glides** (PS-B2, the user 2026-12-18: "kamu belum apply smooth dari page interaction MD di chart pattern
  scan"; CHART_INTERACTIONS.md C15, PAGE_PERFORMANCE.md rule 3): a frame while the view moves writes the picture only;
  the svg and its hover layer stay, the crosshair stays at the pointer, and its chips and the OHLC line are drawn once the
  view rests, in a frame of their own; a badge keeps the place it took while that place stays free (`src/chart.ts`
  `paint`, `placeKept`; `check.mjs` G1).

Mockup v3 of the layout (`verification/pattern_scan/mockup_layout_v3.html`, the user 2026-12-26: CP238 to CP241; built 2026-12-26):
- **The parts**: the chart over the heatmap at the left, the list of patterns at the right, all in the window without a scroll
  ("user itu harus scroll down enough ke table ... bolak-balik"); at most 1,010 px wide they stand in one column: the chart, the
  list, the heatmap. The filters of the list and the heatmap stand in the list's head ("bisa kita taruh di somewhere, maybe di
  table header"): the timeframe (a list, buttons where there is room), Strict | Loose, Pattern, ▲ ▼, Stage, Liquidity, and
  More with the others; a filter says its choice in its own words on the border every filter has (CP245), Reset shows only when one differs.
  The page opens with Liquidity from 1B and the active stages. Stage opens a menu of two groups, each a line for the whole group with its
  stages under it: All active (Forming, Awaiting, In play) and All closed (Reached, Failed, Expired, Not broken out) side by side, All stages
  over them (CP245, CP246).
- **A running screen** (CP246): edge-bff's 202 names each timeframe's share (`timeframes: {tf: 0 to 1}`, 1 = finished and stored); the page fills
  the timeframes' buttons beside Screen, says how long is left (`scanLeft`), and reads `GET /stored` each time a timeframe ends, so its patterns
  show while the others go on; the chart of a pattern of another timeframe is not drawn again.
- **A screen outlives its page** (CP250): once the page has asked nothing for 5 s, edge-bff asks the worker on (`PatternScan.finish`) and stores
  each finished timeframe with its candles; while the page asks it adds no question. A restart of edge-bff in the middle loses it.
- **What a count of the heatmap counts** (CP253 (1), the user 2026-12-26): of the patterns it stands for, those chosen in the Pattern
  filter; while none of them is chosen, all of them, faded (what the filter leaves out). So the lit counts add up to the list, families
  closed or open, and a press on a count gives a list of that many rows (`model.ts` `counted`; look check HM2).
- **The mark Lower TF** is worded in one place, `apps/edge-bff/shared/lower-tf.ts`: the table's tooltip and the chart's line here, and the
  pattern's card in the Terminal (CP253 (3)).
- **Detection settings** holds two rules, Swing scales and Breakout confirmed by, each with one line of what it means (CP246).
- **The borders** between the chart, the heatmap and the list are dragged (`src/split.ts`; CHART_INTERACTIONS C19): while one is dragged the panels and the
  chart follow, whole rows, columns and open families are fitted once it rests (`check.mjs` SP2); kept in the
  browser as shares of the room (`edge.pattern_split`), a double-click or the arrow keys; the least sizes `LEAST`.
- **The list's columns** follow its width (`model.ts` `listCols`: six, then one more at each width); "All columns" opens every
  one in EDGE's one window (`shared/expand-window.ts`); the name line goes before a pattern's name is cut (`table.ts` `nonm`).
- **The heatmap lights what the list shows** (CP248): a tile is lit while its timeframe, its direction and one of its types are chosen, the
  others, and the names, bars and arrows without a lit tile, fade; the lit tiles are shaded among themselves and count the list's rows.
- **The heatmap**: a bar of all timeframes a row (its patterns up and down, a click filters), a timeframe's head filters and
  fades the others, the tile under the pointer in its full colour with its names in bold ("3 Warna penuh"), the families opened
  as many as fit.
- Checked by `check.mjs` L1 (the parts), HD1 (columns and heads), SP1 (the borders), HM1 (the heatmap), MF1 (More), B1 (a filter
  keeps its place on a phone).
