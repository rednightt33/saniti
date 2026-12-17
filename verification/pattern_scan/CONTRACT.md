# Pattern Scan: the contract between the page, edge-bff and the screener-worker

EXEC-CHART-PATTERNS F3 (the user 2026-12-17: "Gas both."; design: mockup v8 "Pattern Scan", locked "Ok locked"; name
"Pattern Scan"). The page scans the market on demand for the chart patterns of the EDGE engine
(`apps/edge-bff/chartpatterns`, 36 types) on the timeframes the user chooses (1D, 4h, 1h; the Screen toggles beside the
button) and lists them; filters only hide what the scan found. No score: the only quality mark shown is Textbook (CP50).
Every pattern is named "Potential <name>" on the page.

## 1. Who computes what

- **screener-worker** runs the engine (`scanPatterns`, profile `FLAG_V0` strict or `FLAG_V0_LOOSE`) per stock on the bars it
  already holds: the daily snapshot for `1D`, the intraday frames (`intraday-4h`, `intraday-1h`) for `4h` and `1h`, in its
  compute threads, off the HTTP thread. A scan of one timeframe is cached per (snapshot or frame key, profile, engine
  version) and shared by every caller: the first caller after a new publication waits for it, the next ones read the cache.
- **edge-bff** relays (session, the tab's access, the owner tag) and never computes a pattern.
- **the page** draws, filters and sorts; it computes no pattern either.

## 2. Worker routes (private network, `x-screener-worker-key`, `x-screener-owner`)

### `POST /v1/patterns`
Body `{ "timeframes": ["1D", "4h"], "profile": "strict" | "loose" }` (1 to 3 of `1D`, `4h`, `1h`; a timeframe the
publication does not serve is refused with `400 TIMEFRAME_UNAVAILABLE`, naming it).

Answer, when every timeframe asked is cached: `200 { "state": "done", "key": "<hex>", "result": Result }`.
Otherwise the scan starts (or joins the one running) and the answer is `202 { "state": "running", "key": "<hex>",
"progress": 0.37 }` (share of the stocks of every timeframe asked that are scanned).

### `GET /v1/patterns/{key}`
The same shapes for the key a POST gave (`404 NOT_FOUND` for a key the worker does not know, e.g. after a restart: the page
posts again).

### `GET /v1/pattern-bars?ticker=BBCA&tf=1D`

Optional `from` (a pattern's `t_start`, a bar key `YYYY-MM-DD` or `YYYY-MM-DD HH:MM`): the bars reach back to 10 bars
before it when that is earlier than the usual window, at most three windows (added 2026-12-17: a closed pattern kept 30
bars can start past the chart's year, and its first anchors fell off the chart). Any other `from` is 422 field `from`.
One stock's bars for the chart: about one year (1D 250, 4h 500, 1h 1,500 bars, or what the worker holds), the newest last.
`200 { "ticker", "tf", "t": ["2026-12-14", ...] (1D a date; 4h/1h "YYYY-MM-DD HH:MM" WIB), "o": [], "h": [], "l": [], "c": [],
"v": [] }`; `404 NOT_FOUND` for a ticker the snapshot does not list.

### Result
```json
{
  "profile": "strict",
  "engine": "<ENGINE_VERSION of chartpatterns>",
  "published_at": "<the snapshot's publication time>",
  "timeframes": {
    "1D": { "as_of": "2026-12-14", "stocks": 912, "scanned": 905, "skipped": [{ "reason": "insufficient_history", "count": 7 }] },
    "4h": { "as_of": "2026-12-14 13:00", "stocks": 912, "scanned": 880, "skipped": [] }
  },
  "patterns": [ Row ]
}
```

### Row (one pattern; the engine's first of each group: `duplicateOf` null)
Kept: every pattern whose stage is `forming`, `awaiting` or `confirmed` at the newest bar, and every closed one (`reached`,
`failed`, `expired`) whose outcome bar is among the newest 30 bars of its timeframe.

| field | meaning |
|---|---|
| `ticker`, `name`, `sector` | from the snapshot's universe (the page reads names through `shared/company-name.ts`) |
| `tf` | `1D`, `4h` or `1h` |
| `id` | the engine's id (stable for a pattern within a publication) |
| `type`, `dir` | the engine's type (one of `PATTERN_TYPES`), 1 up or -1 down |
| `stage` | `forming`, `awaiting`, `confirmed`, `reached`, `failed`, `expired` (`ambiguous` is sent as `failed`) |
| `textbook` | the engine's `flags.textbook === true` |
| `lower_tf` | `flags.lowerTimeframe === true` (a sideways box short enough to read as a channel on a lower timeframe) |
| `box_bars` | for the sideways types, the box's bars (`fingerprint.box_bars` when present), else null |
| `vol_ratio` | for the flags and pennants, `fingerprint.volume_consolidation_to_pole` (a plain fact, CP49), else null |
| `t_start`, `t_seen`, `t_complete`, `t_confirmed`, `t_outcome` | bar keys (as `t` of pattern-bars) of `times.*`, null when not yet |
| `close` | the newest close |
| `breakout`, `target`, `invalidation`, `height` | `levels.*` (target null when the engine gives none) |
| `to_breakout` | (breakout - close) / close before the breakout, null after it |
| `to_target` | (target - close) / close, null without a target |
| `progress` | after the breakout: dir x (close - breakout) / dir x (target - breakout), null otherwise |
| `rr` | before or at the breakout, with target and invalidation: dir x (target - close) / dir x (close - invalidation) when both > 0 |
| `age_bars` | bars since the breakout, else since first seen |
| `anchors` | `[{ "role", "t", "price", "kind": "H"|"L", "provisional" }]` sorted by bar |
| `lines` | `[{ "role", "a": { "t", "price" }, "b": { "t", "price" } }]` |
| `value20` | mean of close x volume over the newest 20 daily sessions (Rp), the same for every timeframe of a stock |
| `rvol` | the newest bar's volume / the mean of the 20 bars before it, on the row's timeframe |

### As built (the worker, `apps/screener-worker/src/patterns.ts`; tests `tests/patterns.test.ts`)
The points the sections above leave open, as the worker answers them (the page reads them so):
- `key`: 32 lowercase hex, of the scans of the timeframes asked; each timeframe's scan is keyed by (timeframe, the
  snapshot's sid and, for 4h/1h, the frame's file and session, profile, chartpatterns `ENGINE_VERSION`, the profile's
  `configHash`). A request's timeframes are put in the page's order (1D, 4h, 1h), so `["4h","1D"]` and `["1D","4h"]` are
  one key, and `result.timeframes` lists them in that order. The body takes no other field (422 `INVALID_INPUT` naming it);
  a bad `timeframes` or `profile` is 422 `INVALID_INPUT` with that field.
- The bars scanned: `1D` each stock's newest 600 daily bars; `4h`/`1h` every bar the frame holds (its `window_bars`).
  `as_of`: `1D` the publication's session; `4h`/`1h` the frame's newest bar key.
- `skipped[].reason` (sorted): `stale` (its last daily bar is before the session: a suspended stock is not scanned on any
  timeframe), `no_bars` (no bar of the timeframe), `insufficient_history`, `bad_data` (the engine's `health.status`),
  `engine_error` (the engine threw on that stock; logged), `scan_failed` (its chunk failed three times). `stocks` =
  `scanned` + the skipped counts = the listed stocks of the snapshot.
- Figures: prices (`close`, levels, anchors, lines) rounded to 4 decimals, ratios (`to_*`, `progress`, `rr`, `vol_ratio`,
  `rvol`) to 6; `value20` is the universe row's ADV20 (the Screener's: SMA20 of close x volume at the session). `close`,
  `to_*`, `progress`, `rr` and `age_bars` are read at the newest bar, also for a closed pattern; `rr` "before or at the
  breakout" = stage `forming`, `awaiting` or `confirmed`; `vol_ratio` on every type ending `_flag` or `_pennant` (the tight
  flags too); `t` of a line end outside the bars is null.
- Life: a scan runs in the compute threads in chunks of about 2.5 s (the pool's system lane, at most SCREENER_THREADS - 1
  chunks at once, so one thread stays with the screens). A new publication stops the running scans of the older snapshot
  and drops its finished ones when that snapshot is retired: their key answers `404 NOT_FOUND` (field `key`) and the page
  posts again. At most 12 finished scans are kept (the least recently used go first). A scan that failed (its frame not
  loaded within 5 minutes: `503 SCREENER_NOT_READY`; a broken file: `424 DATA_INTEGRITY`) answers that error to its key
  until a POST starts it again.
- `/v1/pattern-bars`: a listed stock with no bar of the timeframe answers 200 with empty lists; a ticker the publication
  does not list as a stock (IHSG included) `404 NOT_FOUND` (field `ticker`); a timeframe it does not serve `400
  TIMEFRAME_UNAVAILABLE` (field `tf`); a malformed ticker or tf 422 `INVALID_INPUT`; a frame still loading `503
  SCREENER_NOT_READY` with Retry-After (retry). Values to 12 significant digits, `v` null where the volume is missing.
- `400 TIMEFRAME_UNAVAILABLE`: `{ "code", "field": "timeframes" | "tf", "message", "details": { "timeframes": [the ones not
  served], "served": [...] } }`.

## 3. edge-bff routes (same origin, session cookie)

| Route | Relays to | Notes |
|---|---|---|
| `GET /pattern_scan` | the shell | the page `pattern_scan-app` (`page_app`); the tab id is the page's path and folder, as `/broker_pnl` (the shell derives `/<tab>-app/` from it: `tests/test_page_apps_wired.py`, `test_live_switch.py`). While the tab is lab (EXEC-CHART-PATTERNS CP53 B) the address answers the shell to its holders only (404 otherwise), and the rail entry comes from `catalog/lab_tabs.json` through the session answer's `lab_tabs`, not from the public shell |
| `POST /api/pattern-scan/v1/scan` | `POST /v1/patterns` | CSRF as the Screener's writes; body checked (timeframes, profile) |
| `GET /api/pattern-scan/v1/scan/{key}` | `GET /v1/patterns/{key}` | key: hex only |
| `GET /api/pattern-scan/v1/bars?ticker=&tf=[&from=]` | `GET /v1/pattern-bars` | ticker `[A-Z0-9]{1,12}`, tf one of the three, `from` a bar key |

Access: the tab `pattern_scan`, the admin on the beta while the tab is not released (`catalog/releases.json` `tabs`).
Refusals as `{ "error": { "code", "field", "message" } }` naming the fix (AGENTS.md gate rule).

As built (`apps/edge-bff/app/pattern_scan.py`; tests `tests/test_pattern_scan.py`): every API route needs
`pattern_scan.view` (`auth.need`; the scan with CSRF): a lab tab answers 404 NOT_FOUND on the live site, 403
CAPABILITY_REQUIRED to a plan without it on the beta, and opens for the admin's `*`. edge-bff checks the body (422
`INVALID_INPUT`, field `body`, `timeframes`, `profile` or the unknown field), the key (`[0-9a-f]{16,64}`, field `key`), the
ticker and tf (fields `ticker`, `tf`) before the worker; relays the worker's answers at their status (200 and 202; its gzip
bytes and ETag) and its refusals `TIMEFRAME_UNAVAILABLE` 400, `NOT_FOUND` 404, `INVALID_INPUT` 422, `DATA_*` 424 as it gave
them, `SCREENER_NOT_READY` 503 with Retry-After, `TIMEOUT` 504; anything else from it is 503 `PATTERN_SCAN_UNAVAILABLE`;
without a screener-worker configured every route is 503 `PATTERN_SCAN_DISABLED`. The page polls `GET .../scan/{key}`
while it gets 202 and posts the scan again on 404.

## 4. The page (`apps/edge-bff/pattern_scan/`, base `/pattern_scan-app/`)

Mockup v8 (`EDGE_mockup_pattern_scan_v8.html`, the user's design, locked) made with the shared modules, not the mockup's
own code: `shared/chart-zoom.ts` (`dateZoom`, `axHover`, the reset control; C1-C6, C12, C15 smooth; the right edge open as
the Terminal's, the user 2026-12-17), `shared/table-fit.ts` (T1 equal gaps, T2 whole rows), `shared/table-sort.ts`
(T9, multiple by default), `shared/table-rove.ts` (T11), `shared/fmt.ts`, `shared/company-name.ts`,
`shared/issuer-logos.ts` (the logo left of the ticker, the user 2026-12-17), `shared/focus-modality.ts`.
