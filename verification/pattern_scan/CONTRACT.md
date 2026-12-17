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

## 3. edge-bff routes (same origin, session cookie)

| Route | Relays to | Notes |
|---|---|---|
| `GET /pattern_scan` | the shell | the page `pattern_scan-app` (`page_app`); the tab id is the page's path and folder, as `/broker_pnl` (the shell derives `/<tab>-app/` from it: `tests/test_page_apps_wired.py`, `test_live_switch.py`) |
| `POST /api/pattern-scan/v1/scan` | `POST /v1/patterns` | CSRF as the Screener's writes; body checked (timeframes, profile) |
| `GET /api/pattern-scan/v1/scan/{key}` | `GET /v1/patterns/{key}` | key: hex only |
| `GET /api/pattern-scan/v1/bars?ticker=&tf=` | `GET /v1/pattern-bars` | ticker `[A-Z0-9]{1,12}`, tf one of the three |

Access: the tab `pattern_scan`, the admin on the beta while the tab is not released (`catalog/releases.json` `tabs`).
Refusals as `{ "error": { "code", "field", "message" } }` naming the fix (AGENTS.md gate rule).

## 4. The page (`apps/edge-bff/pattern_scan/`, base `/pattern_scan-app/`)

Mockup v8 (`EDGE_mockup_pattern_scan_v8.html`, the user's design, locked) made with the shared modules, not the mockup's
own code: `shared/chart-zoom.ts` (`dateZoom`, `axHover`, the reset control; C1-C6, C12, C15 smooth; the right edge open as
the Terminal's, the user 2026-12-17), `shared/table-fit.ts` (T1 equal gaps, T2 whole rows), `shared/table-sort.ts`
(T9, multiple by default), `shared/table-rove.ts` (T11), `shared/fmt.ts`, `shared/company-name.ts`,
`shared/issuer-logos.ts` (the logo left of the ticker, the user 2026-12-17), `shared/focus-modality.ts`.
