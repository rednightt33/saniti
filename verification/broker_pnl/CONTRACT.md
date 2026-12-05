# Broker P&L: the build contract (EXEC-BROKER-PNL, P0-P6)

The user's go (2026-12-05): "setuju UD126, go P0 sampai P6". Decisions: EXEC.md EXEC-BROKER-PNL and the register rows
UD116-UD126. This file binds the parts built in parallel: the database (P1), the publisher (P2, P3), terminal-api and
edge-bff (P4), the page (P5) and the tests (P6). A part that needs to change a shape here changes this file first.

Sources: the prototype `prototype/edge-broker-pnl-final.html` (its `compute()` at line 1352 is the reference of every
figure), the click audit `AUDIT.md` (96 interactions, figures F-01..F-53, defects D-01..D-18), the data mapping
`DATA_MAPPING.md`, the measurement P0 below.

## 0. The decisions this contract carries

| Id | Decision |
|---|---|
| UD116 | A broker-side's inventory is 0 on the period's first session (the prototype). |
| UD117 | Regular board only. |
| UD118 | No client classification from IDX_Broker_Profile. The only client split is the investor type (Domestic/Foreign) of the broker summary, the page's Investor filter; the prototype's Client filter is dropped. |
| UD119 | Common stocks only (`IDX_Stock_Universe` common stocks with a sector; warrants, rights and funds out). |
| UD120/UD126 | Preset periods computed once per broker round on the server; the stock window and its Custom periods computed in the browser from one stock's data. |
| UD121 | The page's sessions end at the newest broker date (`meta.broker_through`), not the price date. |
| UD122 | Broker lots and prices are brought to the published prices' basis by the publisher's broker basis (EXEC-BACKTEST-REVAMP P9): before an action with status `terms`, lots × factor, prices ÷ factor (value unchanged). |
| UD123 | Built on the beta first. The tab is `released` in the release file (a tab cannot be `lab` yet: tests/test_live_switch.py LAB_TAB_HELD_UNTIL) and **no plan holds `broker_pnl.view`** until the user releases it (admin only on both sites, as Corporate Actions was); plan rows come in a later migration on the user's request. |
| UD124 | The 18 prototype defects (AUDIT.md section 4) are fixed. |
| 1B, Custom | Custom/Alt+B periods on the main page: the beta only (family `broker_pnl_lab`, in principal.BETA_ONLY_TABS, never held on the live site). Custom in the stock window: both sites. On the live site everything shown reaches 1 year back at most (the stock window's history and Custom ranges included); the beta reads from 2025-01-02. |

## 1. Measurement P0 (dev, 2026-12-05, job `e2b84afb`, rolled back)

The broker data ends 2026-11-09. A temporary aggregate walked every broker-side of every stock through each preset
period (Regular board):

| Period | From | Sessions | Seconds | Broker-sides | Holding | Stocks | Per-side JSON |
|---|---|---|---|---|---|---|---|
| 20D | 2026-10-13 | 20 | 5.1 | 43,766 | 31,439 | 888 | 4.1 MB |
| 1M | 2026-10-12 | 21 | 2.1 | 44,234 | 31,802 | 888 | 4.2 MB |
| 3M | 2026-08-11 | 63 | 16.1 | 54,936 | 39,703 | 894 | 5.6 MB |
| 6M | 2026-05-06 | 126 | 13.6 | 60,889 | 43,699 | 898 | 6.3 MB |
| YTD | 2026-01-02 | 204 | 21.5 | 68,696 | 48,656 | 901 | 7.3 MB |

One stock since 2025 (daily rows per broker-side, Regular): BBCA 40,903 rows, 158 sides, 440 sessions; GOTO 33,088;
ZATA 14,256 (≈ 0.5-0.8 MB as columnar JSON before gzip).

Reading: all five presets take about a minute once per broker round: computed on the server, stored, served as files.
The per-side rows of a period are too large for the page's first view (4-7 MB): the first view reads per-stock
aggregates; per-side rows load only when a filter needs them.

## 2. Database (P1): migration `2026120N_001_feature_09_broker_position.sql`

Owner: the role that owns the Feature tables (as 20261126_001). Expand-only; refuses a second run; forward-only with a
rollback block. Table_Catalog, Column_Catalog and Feature_Catalog rows (formula, interpretation, recommended use, misuse
warning, semantic review status, validation evidence); not exposed to the AI roles in this step.

### 2.1 Tables

`public."Feature_09_Broker_Basis"`: the publisher's broker basis decisions (one implementation: publisher.broker_basis).

| Column | Type | Meaning |
|---|---|---|
| ticker | text | |
| ex_date | date | the action's ex date |
| event_type | text | RIGHT_ISSUE, STOCK_SPLIT, ... |
| factor | float8 | the lot factor (lots before ex × factor, prices ÷ factor); 1 unless status `terms` |
| status | text | terms, same, pending, unresolved |
| decided | date | ex + 21 days (null while pending) |
| written_at | timestamptz | |
PK (ticker, ex_date, event_type).

`public."Feature_09_Broker_Position"`: one row per broker-side per preset period, for the newest broker date only (the
refresh replaces the rows of the previous date in one transaction).

| Column | Type | Meaning (prototype names) |
|---|---|---|
| as_of | date | newest broker date (the period's last session) |
| period_key | text | 20D, 1M, 3M, 6M, YTD |
| period_start | date | the period's first session |
| ticker, broker, investor_type | text | investor_type 'D' or 'F' |
| inv_lots | float8 | lots held at the end (`inv`) |
| avg_cost | float8 | average cost of the lots held, Rp per share (`avg`; 0 when inv = 0) |
| buy_lots, buy_value, sell_lots, sell_value | float8 | net-buy days' lots and Rp value; net-sell days' (`buyL`, `buyV·100`, `sellL`, `sellV·100`) |
| realized_value | float8 | Σ over sells of m·(px − avg)·100 (`real`) |
| dip_buy, dip_sell, rally_buy, rally_sell | float8 | Rp value by direction × day type (`bD`, `sD`, `bU`, `sU`; up day: close ≥ previous close) |
| net_value | float8 | Σ n·px·100 |
| last_close | float8 | the stock's close on as_of |
| status | text | uw (inv > 0, close < avg), pf (inv > 0, close ≥ avg), flat |
| behaviour | text | dipadd, dipsell, rallyadd, rallysell: the largest bucket, ties in that order |
| unrealized_value | float8 | inv·100·(close − avg) when inv > 0, else 0 |
| daily_net_value | float8[] | per period session, Σ n·px·100 of that day (for Corr. and up share) |
PK (as_of, period_key, ticker, broker, investor_type). A broker-side with no buys and no sells in the period has no row
(prototype I-01).

`public."Feature_09_Broker_Stock"`: one row per stock per preset period per (investor ∈ all/D/F, show ∈ all/uw/pf):
the figures the table shows for the default filters and that need daily data: corr (F-14), up_share (F-23), net_value,
traded_value (Σ broker buy value of the period's sessions), price_change (close / close of the session before − 1),
last_close, plus the aggregates of F-12..F-22 for that combination (n_uw, n_pf, uw_loss, uw_cost, pf_gain, pf_cost,
realized, nearest_cost, loss_d, loss_f, gain_d, gain_f, held_lots, held_cost, unrealized, group_net_lots).
PK (as_of, period_key, ticker, investor_key, show_key).

### 2.2 Functions

- `public.feature_09_positions(p_from date, p_to date, p_tickers text[] DEFAULT NULL)` RETURNS TABLE (the Position
  columns without as_of/period_key, plus daily_net_value): the one implementation of the walk. Reads Feature 05 (Regular,
  buy_lots ≠ sell_lots), n = buy_lots − sell_lots, px = buy_value / (buy_lots·100) on a net-buy day, sell_value /
  (sell_lots·100) on a net-sell day; the basis: for every action of `Feature_09_Broker_Basis` with status `terms` and
  ex_date > the row's date, n × factor and px ÷ factor (the product over such actions); up day from the price table's
  final daily closes (close ≥ previous final close); common stocks only. STABLE, read-only. The walk: an ordered
  aggregate (`feature_09_walk`) with the prototype's rules (section 4).
- `public.refresh_feature_09(p_as_of date, p_basis jsonb)` SECURITY DEFINER, `SET search_path = pg_catalog, public`:
  upserts the basis rows given (the publisher's decisions for every ticker it measured), computes the five presets ending
  on p_as_of with feature_09_positions, replaces the Position and Stock rows in one transaction, returns counts per
  period. Refuses a date that is not a broker date. EXECUTE revoked from PUBLIC, granted to the NOLOGIN role
  `broker_pnl_refresher`, which is granted to `terminal_publisher_login`.
- `public.feature_09_aggregate(p_period text, p_investor text, p_show text, p_brokers text[], p_behaviour text)` STABLE:
  the per-stock figures of section 2.1's Stock table for a filter beyond the stored combinations (a broker pick, a
  behaviour), read from the Position rows of the newest as_of only (never Feature 05): the page's Corr., up share and
  aggregates under that filter. EXPLAIN (ANALYZE, BUFFERS) recorded for a broker pick of 3 and for one behaviour.
- `SELECT` on the three tables and `EXECUTE` on feature_09_positions and feature_09_aggregate granted to
  terminal_market_reader (terminal-api's custom and aggregate routes).

## 3. Publisher (P2 refresh, P3 files): `apps/terminal-publisher/broker_pnl.py`

- **When:** in the daily run and on Run Now after a Stockbit broker round (EXEC-PUBLISH-FLOW already presses Run Now),
  once the broker data's newest date or the basis decisions change (a stamp: broker max date + basis digest); after the
  basis (P9) is measured for the run.
- **Refresh:** `SELECT public.refresh_feature_09(%s, %s)` with the newest broker date and every basis row the run holds
  (ticker, ex, type, factor, status, decided), then read the tables and publish.
- **Files** (family `broker_pnl`, terminal-api PAGE_FAMILIES, names matching `^[a-z0-9][a-z0-9_-]{0,31}$`):
  - `broker_pnl-meta`: schema_version, as_of (broker date), prices_through, periods [{key, from, sessions}], sessions
    (the trading dates from 2025-01-02 to as_of), stocks [{t, name, sector, industry}], brokers [codes], notes.
  - `broker_pnl-stocks-<20d|1m|3m|6m|ytd>`: columnar per-stock rows of the Stock table for every (investor, show)
    combination: `columns` + `rows`, numbers rounded (Rp to 0 dp, prices to 2 dp, ratios to 6 dp).
  - `broker_pnl-sides-<period>`: columnar per-side rows of the Position table without daily_net_value (loaded by the
    page only when a filter needs sides).
- Columns and units the page reads by name (P5; the page's tests build files in exactly these shapes,
  `apps/edge-bff/broker_pnl/tests/fixture/files.ts`): `rows` is a list of arrays in the order of `columns`.
  - stocks file: `ticker, investor_key ('all'|'D'|'F'), show_key ('all'|'uw'|'pf'), corr, up_share, net_value,
    traded_value, price_change, last_close, n_uw, n_pf, uw_loss, uw_cost, pf_gain, pf_cost, realized, nearest_cost,
    loss_d, loss_f, gain_d, gain_f, held_lots, held_cost, unrealized, group_net_lots`. Rupiah figures in Rp (lots × 100
    × price): net_value, traded_value, uw_loss, uw_cost (F-20: Σ inv·100·avg), pf_gain, pf_cost, realized, loss_*/gain_*,
    unrealized. `held_cost` is the prototype's hCost (F-15: Σ inv_lots·avg_cost, lots × Rp per share, no ×100), so the
    table's Avg cost = held_cost / held_lots. `nearest_cost` (F-21) Rp per share, null when no side is underwater; corr
    and up_share null when unknown (fewer than 20 sessions with traded value).
  - sides file: `period_start, ticker, broker, investor_type ('D'|'F'), inv_lots, avg_cost, buy_lots, buy_value,
    sell_lots, sell_value, realized_value, dip_buy, dip_sell, rally_buy, rally_sell, net_value, last_close, status,
    behaviour, unrealized_value` (section 2.1's Position columns).
- `BROKER_PNL_FORMULAS.md` (AGENTS.md formulas rule, as SECTOR_FORMULAS.md): every figure in plain Indonesian with
  dev examples; `scripts/broker_pnl_formulas_doc.py --write/--check`, `scripts/tests/test_broker_pnl_formulas_doc.py`;
  its fingerprints cover broker_pnl.py and the migration's functions.

## 4. The walk (one implementation in SQL; the page repeats it in TypeScript for one stock)

Per broker-side, sessions s0..E in order, starting inv = 0, avg = 0:
- n > 0: avg = (avg·inv + px·n)/(inv + n); inv += n; buy_lots += n; buy_value += n·px·100.
- n < 0: q = −n; sell_lots += q; sell_value += q·px·100; m = min(q, inv); realized += m·(px − avg)·100; inv −= m;
  avg = 0 when inv = 0.
- value v = |n|·px·100 into dip_buy / rally_buy (n > 0, day down / up) or dip_sell / rally_sell (n < 0).
- daily_net_value[d] = n·px·100.
- skip the side when buy_lots = 0 and sell_lots = 0.
The page's TypeScript walk (stock window, Custom) is tested against the SQL rows of one stock on dev: equal to the rupiah.

## 5. terminal-api and edge-bff (P4)

terminal-api (`apps/terminal-api`):
- `broker_pnl` in PAGE_FAMILIES (served to the EDGE gateway key, as sector and corp_actions).
- `POST /v1/broker_pnl/aggregate` {period, investor, show, brokers[≤ 20], behaviour}: feature_09_aggregate; an
  in-process LRU cache keyed by (as_of, the request), a semaphore of 4 concurrent queries, statement_timeout 5 s, the
  EDGE gateway key only; 429 with the wait when the semaphore's queue is full.
- `POST /v1/broker_pnl/custom` {from, to}: feature_09_positions for every stock (the per-side rows, the page aggregates
  them); semaphore 1, statement_timeout 60 s; the EDGE gateway key only; edge-bff calls it for the beta's lab family only.
- The stock window reads the Terminal's existing `bundle` (price, broker, events with the basis block) of one ticker.

edge-bff (`apps/edge-bff`):
- `app/broker_pnl.py`: PageFiles relay `/api/v1/broker_pnl/index` and `/file/<name>` (NAME regex of section 3) behind
  `broker_pnl.view`; `/api/v1/broker_pnl/aggregate` behind `broker_pnl.view`; `/api/v1/broker_pnl/stock/<ticker>` (the
  bundle of price, broker and events for one ticker, behind `broker_pnl.view`, its window cut to 365 days on the live site
  (settings.site == LIVE) and from 2025-01-02 on the beta); `/api/v1/broker_pnl_lab/custom` behind `broker_pnl_lab.custom`
  (BETA_ONLY_TABS: 404 on the live site). The POST routes take the session's CSRF token. The public auth/config's
  `hidden_tabs` keeps naming the shell's own beta-only pages only (principal.BETA_ONLY_PAGES: monitor, admin), never the
  lab family, which has no rail entry to hide (the 3f SERVE-3 rule: the public answer names nothing being built).
- Capabilities (migration `2026120N_050_edge_bff_broker_pnl_capability.sql`): `broker_pnl.view` (no plan row),
  `broker_pnl_lab.custom` (no plan row; beta only). No example capability yet (UD123's example comes with the release).
- `catalog/releases.json` tabs: `broker_pnl` released (admin only while no plan holds it).
- The shell: the tab `broker_pnl` ("Broker P&L"), after Corporate Actions in the rail and the phone's page menu; the page
  app `static/broker_pnl-app` (Dockerfile stage, .dockerignore, CSP as corp_actions, tests that list the page apps).

### 5.1 The answers the page reads (P4/P5, written with the page)

- terminal-api's routes are under its API prefix: `POST /api/terminal/v1/broker_pnl/aggregate` and
  `POST /api/terminal/v1/broker_pnl/custom`, called by edge-bff with the principal's headers (terminal_access.headers);
  an answer for a principal without '*' carries the applied-capabilities acknowledgement as every owner route does.
- aggregate request: `{period: '20D'|'1M'|'3M'|'6M'|'YTD', investor: 'all'|'D'|'F', show: 'all'|'uw'|'pf', brokers:
  ['<code>-<D|F>', ...] (broker-side keys, at most 20, sorted, unique; [] = every broker), behaviour: 'all'|'dipadd'|
  'dipsell'|'rallyadd'|'rallysell'}`. Answer: `{as_of, period, columns, rows}`, one row per stock with the stocks file's
  columns (section 3); the page reads `ticker`, `corr` and `up_share` from it (the other figures of a Behaviour or Broker
  filter it sums from the sides file, so they show at once).
- custom request: `{from, to}` (ISO dates, from ≥ 2025-01-02, to ≥ from). Answer: `{from, to, sessions: [the period's
  dates], columns: <the sides file's columns> + daily_net_value (one value per session, Rp), rows, stocks: {columns:
  ['ticker', 'prev_close', 'last_close', 'close', 'traded_value'], rows}}`: per stock the close of the session before
  the period, the last close, and per session its close and traded value (Corr., Net ÷ value and the price change read
  them; without `stocks` the page shows "—" for those three).
- edge-bff's stock answer (`GET /api/v1/broker_pnl/stock/<TICKER>`, gzip JSON): `{ticker, site: 'beta'|'live', from,
  through: {price, broker}, price: {columns: ['d','o','h','l','c'], d, o, h, l, c}, broker: {columns:
  ['d','b','i','bv','sv','bl','sl'], ...} (Regular board, i 'D'|'F', every row of the window including those whose lots
  net to 0: their buy value is traded value), basis: <the events file's basis block, rows with ex after from> | null,
  basis_locked?: true}`. edge-bff asks `/bundle {ticker, datasets: [price, broker, events], packs: true}` and downloads
  only the files the window needs (never a yearly file before the window's year; the broker archive only when no yearly
  file reaches back to it).

### 5.2 The Accumulation criteria: one file (the user 2026-12-05)

The user's words: "agar disiapkan slot atau jalur masuk yang memudahkan nanti ketika kita mau tambahkan kriteria atau
meng-upgrade parameter pada existing filter". The criteria of the Accumulation filter (Net buy ≥ 6%, Bought on weakness,
Steady buying) are data, not page code:

- **The file:** `apps/edge-bff/catalog/broker_pnl_criteria.json` (hand-kept). It has two lists.
  - `figures`: the per-stock figures a criterion may test, each with an id, a unit (share, number, count) and its meaning.
  - `criteria`: each criterion has `id`, `label`, `tip`, `params`, `logic` (all or any), `when` and `why`.
    - `label` and `tip` are English, with `{param}` slots.
    - `params` maps a name to a number.
    - `when` is a list of `{figure, op (>=, >, <=, <), param | value}`.
- **The check:** edge-bff reads the file at start (`app/pnl_criteria.py`).
  - Any mistake stops the start, with a message that names the criterion and the fix.
  - So a bad file fails the deploy's health check, and the running deployment stays.
- **The route:** `GET /api/v1/broker_pnl/criteria`, behind `broker_pnl.view`. It answers `{figures, criteria}` in file
  order.
- **The release stage:** each criterion is a catalog item of the release kind `broker_pnl_criterion`, in
  `catalog/releases.json`, with the items family `broker_pnl.criterion` (migration 20261206_050).
  - A lab criterion is listed on the beta only, to its holders, marked `release: "lab"` (catalog.tab_list, the Screener
    presets' rule).
  - On the live site, no one is listed a lab criterion, the admin's `*` included.
  - The plan that later opens the tab holds `broker_pnl.criterion` `{"stages": ["released"]}`.
- **The page:** `src/model.ts` FIGURES, usable, passes and critText; `src/state.ts` and `src/app.ts`.
  - The page builds the buttons, their tooltips (each `{param}` written in the unit of its figure: 0.06 is "6%") and the
    row test from the answer only.
  - The page never imports the file; the bundle test checks this.
  - A figure that is not known for a row fails its condition.
  - A criterion that names a figure the page does not compute is left out.
  - A failed read leaves Accumulation at Any only.

How to make each change:

| Change | What to edit | Code? |
|---|---|---|
| A number of an existing criterion (e.g. 6% to 5%) | its value in `params` (the label and the tooltip follow) | no |
| A new criterion over the listed figures | one entry in `criteria` and its line in `catalog/releases.json` (`"lab"` first: the beta only; `"released"` with the user's go) | no |
| A changed definition tried on the beta while the live site keeps the old one | a new id (for example `net_v2`) at `"lab"`; on release, the new one `"released"` and the old one removed | no |
| A criterion on a new figure (e.g. the foreign share of the net buy) | compute the figure in `src/model.ts` FIGURES (from the Row, or a new column of the stocks file and the aggregate: publisher, `feature_09_*` and section 3 of this contract), then list it in `figures` | yes |

- Every change lists its criteria in `BROKER_PNL_FORMULAS.md`.
- The tests:
  - `apps/edge-bff/tests/test_broker_pnl_criteria.py`: the file, each refusal, the route and the stages.
  - `broker_pnl/tests/criteria.test.ts`: the figures equal, the words follow the numbers, and a new criterion needs no
    code.
  - `tests/look/check.mjs` F4b: the buttons come from the answer.

## 6. The page (P5): `apps/edge-bff/broker_pnl/` (Vite + TypeScript, as corp_actions)

- The prototype's layout and every interaction of AUDIT.md section 2, on the EDGE design system
  (`.claude/skills/edge-design-system/`), its wording in `src/words.ts`.
- Data: meta and the period's stocks file first; the sides file of the period when Behaviour or Broker filters are used;
  `aggregate` for Corr./up share under such filters (debounced); the stock window from `/stock/<ticker>`; Custom on the
  main page from `broker_pnl_lab/custom` only when the session holds `broker_pnl_lab.custom` (else the Custom button and
  Alt+B on the main page are not shown).
- Charts: the scatter and the inventory chart with `shared/chart-zoom.ts` (handoff v2 1A/1B/1C, as W4); the price
  charts with `lightweight-charts` 5.2.1 (the Terminal's version), Track 2 of the handoff.
- Dropped: the Client filter (UD118), the unused KPI code (D-06), the fixture generator in the build (fixture only in
  tests).
- Fixed: D-01..D-18 (Alt+B and popover offsets, the double-click drop, drag as click, the side panel's hero in profit
  view, rail buttons, theme, route case, keyboard focus, 1000 px layout, ...).

## 7. Tests (P6)

- DB: the migration on the local test Postgres; the walk against a hand-computed broker-side (buys, sells beyond
  holdings, a basis factor); DRYRUN and APPLY on dev with read-backs; EXPLAIN of the aggregate.
- Publisher: unit tests of the files' shapes and the refresh call; formulas doc test.
- terminal-api: routes, cache, semaphore, gateway key only.
- edge-bff: routes, capabilities, beta-only lab family (404 on live), the live 365-day cut, page apps wired, releases.
- Page: vitest of the walk (against the SQL rows fixture), the filters and the aggregates; a browser check of the
  interactions (zoom/hover as W4) on the fixture build; widths 1440 and 390, light and dark.
- The check list (UD125): the new page and its parts enter RECHECK.md as their own group, waiting for an agent check.
