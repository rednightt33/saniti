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
| UD121 | The page's sessions end at the newest broker date (`meta.as_of`), not the price date; UD129 (2026-12-06): only the Price 1W, 1M, 3M, YTD columns (`broker_pnl-returns`) end at the newest price date. |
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

## 2. Database (P1): migration `20261206_001_feature_09_broker_position.sql`

Owner: the role that owns the Feature tables (postgres on dev, as 20261126_001). Expand-only; refuses a second run;
forward-only with a rollback block. Table_Catalog, Column_Catalog and Feature_Catalog rows (formula, interpretation,
recommended use, misuse warning, CALCULATION_VERIFIED, validation evidence) for all 73 columns; not exposed to the AI
roles (EXECUTE of every function revoked from PUBLIC; no grant to market_ai_sql_reader).

*Changed by P1 (2026-12-05), with the reason:* a fourth table, `Feature_09_Broker_Series` (the per-stock series that Corr.
needs under any filter, so feature_09_aggregate never reads Feature 05 or the prices); the Position table keeps the
side's daily net value **sparse** (`day_index`, `day_net_value`: only the sessions it traded; a dense array per side was
about 215 MB of arrays for the five presets, the sparse ones about 100 MB: the whole table was 181 MB in the DRYRUN on dev); the basis rows given **replace** the stored ones (the
publisher passes every decision it holds, so a removed action cannot linger); the universe keeps the 21 common stocks
without a sector (shown as "Other", as the Overview and Sector Analysis do: "with a sector" would have dropped real
common stocks such as PLIN); a `terms` factor applies to every session before its ex date also when the ex date is after
the period (the stored closes carry every later action).

### 2.1 Tables

`public."Feature_09_Broker_Basis"`: the publisher's broker basis decisions (one implementation: publisher.broker_basis).

| Column | Type | Meaning |
|---|---|---|
| ticker | text | |
| ex_date | date | the action's ex date (its annotation date without one: unresolved); on a broker step row (check C1207 B01) the session the stock's broker lots change basis on, before the ex date |
| event_type | text | STOCK_SPLIT, REVERSE_SPLIT, BONUS_SHARE, RIGHT_ISSUE, STOCK_DIVIDEND |
| factor | float8 | the lot factor (lots before ex × factor, prices ÷ factor); 1 unless status `terms` |
| status | text | terms, same, pending, unresolved (an action listed twice keeps its worst) |
| decided | date | the action's ex + 21 days (null while pending) |
| written_at | timestamptz | |
PK (ticker, ex_date, event_type). Check C1207 (B01): when a split's, reverse split's or bonus share's broker lots change
basis on a session before its ex date (a broker range downloaded again after the action: PBSA, ex 2026-10-14, lots
restated only from 2026-09-01), the publisher writes that session as a row of its own (status `terms`, the action's
factor and `decided`) and the action's row reads `same`; the walk needs no change (a terms row scales the sessions
before its ex_date). publisher.py broker_step; migration 20261207_021 (catalog text only).

`public."Feature_09_Broker_Position"`: one row per broker-side per preset period, for one broker date only (the refresh
replaces every row in one transaction).

| Column | Type | Meaning (prototype names) |
|---|---|---|
| as_of | date | the broker date (the period's last session) |
| period_key | text | 20D, 1M, 3M, 6M, YTD |
| period_start | date | the period's first session |
| ticker, broker, investor_type | text | investor_type 'D' or 'F' |
| inv_lots | float8 | lots held at the end (`inv`) |
| avg_cost | float8 | average cost of the lots held, Rp per share (`avg`; 0 when inv = 0) |
| buy_lots, buy_value, sell_lots, sell_value | float8 | net-buy days' lots and Σ n·px·100; net-sell days' (`buyL`, `sellL`) |
| realized_value | float8 | Σ over sells of m·(px − avg)·100 (`real`) |
| dip_buy, dip_sell, rally_buy, rally_sell | float8 | Rp value by direction × day type (`bD`, `sD`, `bU`, `sU`) |
| net_value | float8 | Σ n·px·100 |
| last_close | float8 | the stock's latest final close on or before as_of |
| status | text | uw (inv > 0, close < avg), pf (inv > 0, close ≥ avg), flat |
| behaviour | text | dipadd, dipsell, rallyadd, rallysell: the largest bucket, ties in that order |
| unrealized_value | float8 | inv·100·(close − avg) when inv > 0, else 0 |
| day_index | smallint[] | the period sessions (0 = period_start) the side traded on net, ascending |
| day_net_value | float8[] | n·px·100 of each of those sessions (aligned with day_index) |
| calculated_at | timestamptz | the refresh's start (one value per refresh: terminal-api's cache key) |
PK (as_of, period_key, ticker, broker, investor_type). A broker-side with no buys and no sells in the period has no row.

`public."Feature_09_Broker_Series"`: one row per stock per preset period: period_start, sessions (the period's length),
last_close, price_change (last close / the last close on or before the broker date before the period − 1; null for a new
listing), traded_value (Σ of every Regular broker row's buy value over the period), daily_return float8[] (per session:
close / the stock's previous final close − 1, null without either), daily_traded_value float8[] (per session; 0 without
trades), calculated_at. PK (as_of, period_key, ticker).

`public."Feature_09_Broker_Stock"`: one row per stock per preset period per (investor_key ∈ all/D/F, show_key ∈ all/uw/pf)
for every stock with at least one broker-side under the investor key: period_start, sides, n_uw, n_pf, uw_loss, uw_cost,
pf_gain, pf_cost, realized, nearest_cost, loss_d, loss_f, gain_d, gain_f, held_lots, held_cost (Σ inv·avg: lots × Rp per share, the prototype's hCost),
unrealized, group_net_lots, net_value, traded_value, up_share, corr, price_change, last_close, calculated_at.
PK (as_of, period_key, ticker, investor_key, show_key). n_uw, n_pf, uw_*, pf_*, nearest_cost, loss_*, gain_* read every
side of the investor key; realized, held_*, unrealized, group_net_lots, net_value, up_share and corr only the sides of the
show key (the prototype's `inStatus`).

### 2.2 Functions

- `feature_09_universe()`: the common stocks (`IDX_Stock_Universe."Security Type" = 'stock'`, 862 on dev).
- `feature_09_sessions(from, to)` → date[]: the broker dates (distinct Feature 05 trade dates, by a skip scan).
- `feature_09_positions(p_from date, p_to date, p_tickers text[] DEFAULT NULL)` RETURNS TABLE (period_start, ticker, broker,
  investor_type, inv_lots, avg_cost, buy_lots, buy_value, sell_lots, sell_value, realized_value, dip_buy, dip_sell,
  rally_buy, rally_sell, net_value, last_close, status, behaviour, unrealized_value, day_index, day_net_value): the one
  implementation of the walk (section 4), STABLE, read-only. A stock without any close is left out.
- `feature_09_stock_days(p_from, p_to, p_tickers DEFAULT NULL)` RETURNS TABLE (period_start, ticker, sessions,
  prev_close, last_close, price_change, traded_value, daily_return, daily_traded_value, daily_close): the Series columns
  for any range, with the close before the range and per session the last final close on or before it (a suspension
  carries the last close over; Custom's `stocks`).
- `feature_09_stock_figures(p_as_of, p_period, p_investors text[], p_shows text[], p_brokers text[], p_behaviour)`: the
  one implementation of the Stock columns, from the Position and Series rows; brokers: a code (`YP`, both sides) or a
  broker-side (`YP-D`).
- `refresh_feature_09(p_as_of date, p_basis jsonb)` SECURITY DEFINER, `SET search_path = pg_catalog, public`: replaces
  the basis rows with `p_basis` (a JSON array of {ticker, ex, type, factor, status, decided}; NULL keeps them), computes
  the five presets ending on p_as_of, replaces the Position, Series and Stock rows in one transaction, returns per period
  (period_key, period_start, sessions, sides, holding, stocks, stock_rows, milliseconds). Refuses a date without Feature 05
  rows. About 1-2 minutes on dev: the caller raises its statement_timeout (the publisher: 900 s). EXECUTE revoked from
  PUBLIC, granted to the NOLOGIN role `broker_pnl_refresher`, which is granted to `terminal_publisher_login` (whose
  default_transaction_read_only is on: the publisher opens a READ WRITE transaction for the call).
- `feature_09_aggregate(p_period, p_investor, p_show, p_brokers text[], p_behaviour)` STABLE: the Stock columns of the
  newest as_of for one (investor, show) under a broker pick (≤ 40 codes or sides) or a behaviour, via
  feature_09_stock_figures, plus as_of. Never reads Feature 05.
- `SELECT` on the four tables and `EXECUTE` of every function but the refresh granted to terminal_market_reader
  (terminal-api and the publisher) and pgweb_reader.

## 3. Publisher (P2 refresh, P3 files): `apps/terminal-publisher/broker_pnl.py`

- **When:** in the modes daily, backfill and broker_pnl (manual, always), after the basis (P9) is measured for the run,
  once the stamp changes. state.json `broker_pnl_stamp` has two parts (*changed by UD129, 2026-12-06*):
  - the main part: the broker date, the newest finished broker round (a round may rewrite older dates), the closes of
    the 400 days before the broker date (a history pulled again), the stock list, the database functions, the basis
    decisions and the module's code. When it changed (or in the manual mode), the refresh below and every file.
  - the light part (its last element): the newest price date and a digest of every close `broker_pnl-returns` reads.
    When only it changed, `broker_pnl-returns` is built alone and every other file is kept (`kept`): no refresh. The
    carry `broker_pnl_carry.main` names the main part the kept files were built for; a carry without it or of another
    main part, or a kept file missing from the bucket, refreshes and rebuilds everything.
- **Basis:** publisher.run_basis: every decision the run holds for the price actions with an ex date from 2025-01-02 to
  the broker date, [ticker, ex, type, factor, status, decided]: this run's measurement, else the events file's block
  (carried in state.json `broker_pnl_carry` per events file key, so an unchanged file is not read again).
- **Refresh:** `SELECT ... FROM public.refresh_feature_09(%s, %s::jsonb)` with the broker date and the basis, in a READ WRITE
  transaction (statement_timeout 900 s, lock_timeout 60 s, work_mem 64 MB), then every file from the tables in one
  REPEATABLE READ READ ONLY snapshot. A failed refresh keeps the published files (the family's `failed`, run exit 3).
- **Files** (family `broker_pnl`, terminal-api PAGE_FAMILIES, names matching `^[a-z0-9][a-z0-9_-]{0,31}$`):
  - `broker_pnl-meta`: schema_version, as_of (the broker date), calculated_at, periods [{key, from,
    sessions, stocks, sides, holding}] in preset order, sessions (the broker dates from 2025-01-02 to as_of), stocks [{t,
    name, sector ("Other" for Undefined), industry (null for Undefined)}], brokers [codes], basis {columns [t, ex, type,
    factor, status, decided], rows} (the decisions the walk applied; the factor with every digit since BP-SVC: the
    broker-pnl-worker multiplies the lots by it as feature_09_positions does), notes [plain sentences: every side starts at 0,
    Regular board only, corporate actions whose basis is open], broker_profile {name [..], cls [inst|ret|mixed|niche|null]}
    in the order of `brokers` (UD162: the broker picker's names and class chips), period_sides {period key: [broker-side
    keys "AK-D"]} (UD165 b: the broker-sides with a row in that period's sides file; no reader on the page since UD188,
    which undid the greyed switches and tells a chosen broker-side without a trade or a position from the rows it reads). *Changed by UD129:* no `prices_through` and no "broker data
    behind the prices" note any more (the meta's stamp ignores the prices after the broker date, so they went stale when
    only the prices moved): both are the returns file's.
    *Added 2026-12-06 (the user: "filter ... by sektor, by industry, ataupun by index"):* lists {as_of (the newest list
    date), columns [code, name, as_of, tickers], rows} (each enabled INDEX list of `Stock_List`, in its sort order, its
    members among the stocks above; a list with none kept) or null on a database without the stock-lists tables; the
    page's Universe filter reads it (sector and industry come from `stocks`). The broker-pnl-worker does not read it.
  - `broker_pnl-returns` (UD129, the user 2026-12-06: "Price 1W, 1M, 3M, YTD", "sampai harga terbaru"): schema_version,
    as_of and prices_through (the market's newest final close date), broker_through (the broker date), horizons [{key,
    sessions, from, column}] in the order of the publisher's `RETURNS` (1W 5, 1M 21, 3M 63 market sessions back; YTD
    sessions null, from the market's last session of the year before), `columns` ['ticker', 'close', 'r_1w', 'r_1m',
    'r_3m', 'r_ytd'], `rows` (one per common stock with a close: its last close on or before prices_through, 2 dp, and
    per horizon close / its last close on or before `from` − 1, 6 dp, null without one), notes ["Broker data to X,
    prices to Y: …" when the prices are newer], means. The page builds its price columns, their labels and their count
    from `horizons` only; a publication without this file shows none (and its pill reads an older meta's
    `prices_through`).
  - `broker_pnl-stocks-<20d|1m|3m|6m|ytd>`: schema_version, as_of, period, from, sessions, `columns`, `rows` (arrays in
    the order of `columns`), means: the per-stock rows of the Stock table for every (investor, show) combination.
  - `broker_pnl-sides-<period>`: the same head, `columns`, `rows`: the per-side rows of the Position table without the
    daily values (loaded by the page only when a filter needs sides).
- Columns and units the page reads by name (P5; the page's tests build files in exactly these shapes,
  `apps/edge-bff/broker_pnl/tests/fixture/files.ts`): `rows` is a list of arrays in the order of `columns`.
  - stocks file: `ticker, investor_key ('all'|'D'|'F'), show_key ('all'|'uw'|'pf'), corr, up_share, net_value,
    traded_value, price_change, last_close, n_uw, n_pf, uw_loss, uw_cost, pf_gain, pf_cost, realized, nearest_cost,
    loss_d, loss_f, gain_d, gain_f, held_lots, held_cost, unrealized, group_net_lots`, then `sides` (the broker-sides
    under the investor key; the page may ignore it). Rupiah figures in Rp (lots × 100 × price): net_value,
    traded_value, uw_loss, uw_cost (F-20: Σ inv·100·avg), pf_gain, pf_cost, realized, loss_*/gain_*, unrealized.
    `held_cost` is the prototype's hCost (F-15: Σ inv_lots·avg_cost, lots × Rp per share, no ×100), so the table's Avg
    cost = held_cost / held_lots. `nearest_cost` (F-21) Rp per share, null when no side is underwater. `corr` null when
    fewer than 20 sessions have a return and traded value, or one series does not vary (the prototype's NaN).
    `up_share` follows the prototype (F-19 `agg.upShare = up / W`): the share of the period's sessions on which the
    group bought on net, never null (a period always has sessions; the page's Steady buying filter reads it).
  - sides file: `period_start, ticker, broker, investor_type ('D'|'F'), inv_lots, avg_cost, buy_lots, buy_value,
    sell_lots, sell_value, realized_value, dip_buy, dip_sell, rally_buy, rally_sell, net_value, last_close, status,
    behaviour, unrealized_value` (section 2.1's Position columns).
  - Rounding: Rp 0 dp (integers), prices 2 dp, avg_cost 6 dp (the page sums lots × avg_cost), ratios 6 dp, lots 4 dp
    (a basis factor makes them fractional), held_cost 2 dp; NaN and NULL → null. terminal-api's answers round the same
    columns the same way (`scripts/tests/test_broker_pnl_formulas_doc.py` compares both modules' column lists).
  - verify mode: each indexed file's bytes, and its rows and Σ net_value against the tables; the returns file against the
    returns the prices give now (UD129).
- `BROKER_PNL_FORMULAS.md` (AGENTS.md formulas rule): every figure in plain Indonesian with dev examples;
  `scripts/broker_pnl_formulas_doc.py --write/--repo/--check`, `scripts/tests/test_broker_pnl_formulas_doc.py`; its
  fingerprints cover both modules and the migration's functions.

## 4. The walk (one implementation in SQL; the page repeats it in TypeScript for one stock)

Inputs per broker-side and session d of the period (Feature 05, Regular board, rows with buy_lots ≠ sell_lots), in
float64, in this order of operations (the TypeScript walk does the same, so it equals the SQL to the bit):
- F = 1, then × factor for every `terms` action of the stock with ex_date > d, in (ex_date, event_type) order;
- n = (buy_lots − sell_lots) × F; px = (buy_value / (buy_lots × 100)) / F on a net-buy day,
  (sell_value / (sell_lots × 100)) / F on a net-sell day;
- up = the stock's final close on d ≥ its own previous final close; true when d has no close or no earlier one.

Per broker-side, sessions in order, starting inv = 0, avg = 0:
- n > 0: avg = (avg·inv + px·n)/(inv + n); inv = inv + n; buy_lots += n; buy_value += n·px·100.
- n < 0: q = −n; sell_lots += q; sell_value += q·px·100; m = min(q, inv); realized += m·(px − avg)·100; inv −= m;
  avg = 0 when inv = 0.
- v = |n|·px·100 into rally_buy / dip_buy (n > 0, up / not up) or rally_sell / dip_sell (n < 0).
- net_value += n·px·100; the session's day value is n·px·100.
- skip the side when buy_lots = 0 and sell_lots = 0.
Then last = the stock's latest final close on or before the period's last session; status, behaviour and unrealized as
in 2.1. Rehearsed against the prototype's own compute() (Chromium, the same synthetic rows): 920 broker-sides equal to the
bit, 445 per-stock rows over 76 period × filter combinations within 1e-9 (verification/broker_pnl/db/REHEARSAL.md).
The page's TypeScript walk (stock window, Custom) is tested against the SQL rows of one stock on dev: equal to the rupiah.

## 5. terminal-api and edge-bff (P4)

terminal-api (`apps/terminal-api`, `app/broker_pnl.py`):
- `broker_pnl` in PAGE_FAMILIES (GET/POST `/broker_pnl`, the files, to the EDGE gateway key, as sector and corp_actions,
  and to the broker-pnl-worker's own service key: `main.py` `PAGE_FILE_SERVICES`, UD132, section 5.3).
- `POST /v1/broker_pnl/aggregate`: feature_09_aggregate (read from the Position and Series rows only); an in-process LRU
  (256) keyed by (as_of, calculated_at, the request); 4 queries at once, 16 waiting at most 5 s, then 429 `busy` with
  retry_after_s; statement_timeout 15 s (504 `broker_pnl_too_slow`; dev job dedea76b: one behaviour over YTD 4.8 s cold,
  1.3 s warm; a pick of 3 brokers over 3M 0.5 s); 404 `broker_pnl_not_refreshed` before the first
  refresh; the EDGE gateway key only (403 `gateway_only`). Shapes: 5.1.
- `POST /v1/broker_pnl/custom`: feature_09_positions and feature_09_stock_days in one snapshot; 1 query at once (2
  waiting at most 10 s), work_mem 64 MB, statement_timeout 60 s, a cache of 2 answers; the EDGE gateway key only;
  edge-bff calls it for the beta's lab family only. PostgreSQL writes each row's JSON (`CUSTOM_SIDES_SQL`: the dense daily
  values from the sparse day_index/day_net_value, linear in the days traded) and the sides are streamed. Bounds
  (terminal-api serves the live site too, so one Custom answer may not take its memory or its time): at most
  `MAX_CUSTOM_SESSIONS` (250) sessions, refused before any heavy query with 400 `custom_range_too_long`, fields [`from`],
  the earliest `from` that fits with the same `to`, and an example; an answer past `MAX_CUSTOM_BYTES` (120 MB) is stopped
  (the query cancelled) and refused with 400 `custom_range_too_large`, fields [`from`]. Measured on dev (job f0630e2c,
  work_mem 64 MB): 3M (63 sessions) 11 s and 27 MB; YTD (204 sessions) 36 s and 76 MB; the whole range from 2025-01-02
  (440 sessions) 149 s and 158 MB, past the 60 s timeout: hence the session bound (section 5.1's request did not have
  one). Shapes: 5.1.
- ROUTE_ACCESS kind `page-query` for both (no data file, no audit row; edge-bff gates the owner).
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
- BP-SVC (section 5.3): with `BROKER_PNL_WORKER_URL` set, `/api/v1/broker_pnl/aggregate` and
  `/api/v1/broker_pnl_lab/custom` ask the broker-pnl-worker instead of terminal-api, with the same request and the same
  answer; every guard below stays.
- `/api/v1/broker_pnl_lab/custom` relays terminal-api's answer as its bytes (gzip) when nothing in them is what
  client.public_data would change (a private key in any case, an internal address, a `\u` escape): a YTD answer is 76 MB,
  too large to parse in edge-bff; any other answer is parsed and filtered as every relay (`relay_raw`). terminal-api's
  `custom_range_too_long` and `custom_range_too_large` reach the page as 400 INVALID_INPUT with that reason, which the page
  says in words (pick a later start or an earlier end). The longest range is asked of the user (EXEC UD127).
- `catalog/releases.json` tabs: `broker_pnl` released (admin only while no plan holds it).
- The shell: the tab `broker_pnl` ("Broker P&L"), after Corporate Actions in the rail and the phone's page menu; the page
  app `static/broker_pnl-app` (Dockerfile stage, .dockerignore, CSP as corp_actions, tests that list the page apps).

### 5.1 The answers the page reads (P4/P5, written with the page)

- terminal-api's routes are under its API prefix: `POST /api/terminal/v1/broker_pnl/aggregate` and
  `POST /api/terminal/v1/broker_pnl/custom`, called by edge-bff with the principal's headers (terminal_access.headers);
  an answer for a principal without '*' carries the applied-capabilities acknowledgement as every owner route does
  (terminal-api's middleware sets `x-terminal-capabilities-applied` on every answer to an owner call; tested).
- aggregate request: `{period: '20D'|'1M'|'3M'|'6M'|'YTD', investor: 'all'|'D'|'F', show: 'all'|'uw'|'pf', brokers:
  ['<code>-<D|F>', ...] (broker-side keys, at most 240 since UD162 (a whole broker class, up to 90 sides), sorted, unique; [] = every broker), behaviour: 'all'|'dipadd'|
  'dipsell'|'rallyadd'|'rallysell'}`. terminal-api also takes a bare code (`YP` = both of its sides) and the brokers in
  any order (the cache key sorts them). Answer: `{as_of, period, columns, rows}`, one row per stock with the stocks
  file's columns (section 3: investor_key and show_key are the request's, then `sides`); the page reads `ticker`, `corr`
  and `up_share` from it (the other figures of a Behaviour or Broker filter it sums from the sides file, so they show at
  once). The answer also carries calculated_at, period_start, filters and cached.
- custom request: `{from, to}` (ISO dates, from ≥ 2025-01-02, to ≥ from; at most 250 sessions, else 400 with the
  earliest `from` that fits: section 5, measured).
  Answer: `{from, to, sessions: [the period's dates], columns: <the sides file's columns> + daily_net_value (one value
  per session, Rp, 0 on a session the side did not trade on net), rows, stocks: {columns: ['ticker', 'prev_close',
  'last_close', 'close', 'traded_value'], rows}}`: per stock the close of the session before the period, the last close,
  and per session its close (the last final close on or before it) and traded value (Corr., Net ÷ value and the price
  change read them; without `stocks` the page shows "—" for those three). The answer also carries as_of,
  calculated_at, period_start and cached.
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
  - `figures`: the per-stock figures a criterion may test, each with an id, a unit (share, number, count) and its meaning,
    and `reads_group_net` (optional, true or false; UD152, the user 2026-12-07): the figure reads the group's own buying
    and selling. With every broker-side of the stock in the group (Investor All, every broker, Behaviour All, Show All)
    that is rounding residue, so the page greys every criterion naming such a figure, with the note "Pick an Investor type
    or a broker first", and applies none (Any) until a side is picked; the choice is kept (model.ts wholeGroup, accOff,
    accApplied). Marked now: net_share, up_share, corr, cost_distance.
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

### 5.3 The broker-pnl-worker (BP-SVC, the user 2026-12-05: "Jalankan servis opsi C")

The two page queries above, answered without PostgreSQL per request (`apps/broker-pnl-worker`, its `README.md` and
`CONTRACT.md`):
- **Who asks it:** edge-bff, when `BROKER_PNL_WORKER_URL` and `BROKER_PNL_WORKER_KEY` are set (`app/broker_pnl.py`
  upstream): `POST /v1/aggregate` and `POST /v1/custom` on the private network, with `x-broker-pnl-worker-key` and the
  owner's tag `x-broker-pnl-owner` (the screener-worker's HMAC rule). Unset, terminal-api as before. Every edge-bff guard
  stays: the capabilities (`broker_pnl.view`, the beta-only `broker_pnl_lab.custom`), CSRF, the body checks,
  `client.public_data` on the JSON, the raw Custom relay with its byte check, gzip. The worker applies no plan, so
  terminal-api's capabilities acknowledgement is not asked of it; a refusal is mapped by `terminal_access.refused_answer`
  as terminal-api's (the worker answers terminal-api's codes).
- **Request and answer:** section 5.1's, to the key order: the columns and decimals of `STOCK_COLUMNS`,
  `SIDE_COLUMNS` and `CUSTOM_STOCK_COLUMNS`; the aggregate's numbers rounded as terminal-api's Python rounds them, the
  Custom's as PostgreSQL writes them; the same bounds and refusals (at most 240 broker-sides; a Custom range of at most 63
  sessions, 400 `custom_range_too_long` with the earliest `from`; 120 MB, 400 `custom_range_too_large`; 429 `busy` with
  `retry_after_s`; 504 `broker_pnl_too_slow`; 404 `broker_pnl_not_refreshed`). One difference of source: a Custom range's
  sessions are the meta's (the broker dates to `as_of`), where terminal-api reads Feature 05's dates at the time of the
  query (a broker date written after the last refresh).
- **Sleep and load on demand** (UD203, the user 2026-12-11: "Worker tidur saat sepi, dan dibangunkan begitu halaman
  Broker P&L atau Leaderboard dibuka"; ERRORS M656; the worker's CONTRACT.md 5.2): the worker loads the Broker P&L days
  only when the page is used, stops polling after 5 minutes without a request so Railway can put it to sleep, and drops
  them after 15. edge-bff sends `POST /v1/warm {part: broker_pnl}` when the page's index is asked; an aggregate or a
  Custom range asked while the days load is 503 `broker_pnl_not_ready` with a wait, given to the page as 503 `WARMING`
  (`terminal_access.refused_answer`, a wait of at most 60 s); the page keeps the read as loading ("being computed", or
  the Custom period's "Preparing the figures") and asks again after the wait (`shared/warming.ts`).
- **Its key** (decision UD132, the user 2026-12-06: "B: buat kunci khusus dulu, sehingga service ini tertunda
  sedikit"): a service account of its own, never the EDGE gateway key. Account `broker-pnl-worker@terminal.local`
  (migration `20261206_100_terminal_broker_pnl_worker_account.sql`); terminal-api's variable
  `TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER` (a generated secret); the worker's `TERMINAL_PROXY_KEY` =
  `${{terminal-api.TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER}}`, sent as `x-terminal-proxy-key`. terminal-api opens to it
  `GET /state`, `POST /xsection` (`XSECTION_SERVICES`) and the family's files, `GET`/`POST /broker_pnl`
  (`PAGE_FILE_SERVICES`); the page's queries (`/broker_pnl/aggregate`, `/broker_pnl/custom`) and every other page family
  stay the gateway's (403 `gateway_only`). Its grants count per clock hour against the service ceilings of `20261028_100`
  (20,000 grants, 100,000 files, 100,000 MB): a start is 30 grants and 442 files (the meta, the price file, 440 broker
  days in batches of 16; at most 10.6 GB at the 24 MB file cap); `/state` every 60 s and `GET /broker_pnl` are not
  counted. No override is needed.
- **Its data:** the files of the publication, read with that key: `broker_pnl-meta` (periods, sessions, basis),
  the price xsection file (closes) and the broker day files `broker-YYYY-MM-DD` (verification/screener/P4_BROKER_DAYS.md),
  which the publisher writes for every broker date from `SESSIONS_FROM` (BP-SVC; the screener-worker reads the newest 60).
  The days of the presets' window are held in memory; older ones are read on demand for a Custom range.
- **Its numbers:** one TypeScript walk, the page's `model.ts` (`walk`, `sumSides`, `daily`, `factorAt`), fed with section
  4's inputs: the broker dates as sessions, Regular rows with lots not netting to 0, n and px with the `terms` factors of
  the meta's basis in (ex, type) order, `up` as section 4 says (the close array carries the last close on or before each
  session, so a session without its own close is up, and every value is -Infinity before a stock's first close), the
  seed close for the price change and the first session, Corr. over the sessions with a traded value and a return
  (a session without its own close has none). The SQL functions stay the reference.
- **Equal to the SQL** (`verification/broker_pnl/worker_check`): the local rehearsal database, 9,013 values, all equal;
  dev job `e404d718`, 1,976,577 values (six aggregates, two Custom ranges), all equal but `up_share` of 9 stocks in YTD
  without a filter, where a session's group sum is 0 rupiah and the sign of its float noise follows the order of the sums
  (PostgreSQL's hash order, the worker's broker order); every day value equal to the stored one. That filter is read from
  the publisher's stocks file, never from the aggregate (`BROKER_PNL_FORMULAS.md` section 9).

## 6. The page (P5): `apps/edge-bff/broker_pnl/` (Vite + TypeScript, as corp_actions)

- The prototype's layout and every interaction of AUDIT.md section 2, on the EDGE design system
  (`.claude/skills/edge-design-system/`), its wording in `src/words.ts`.
- Data: meta and the period's stocks file first; the sides file of the period when Behaviour or Broker filters are used;
  `aggregate` for Corr./up share under such filters (debounced); the stock window from `/stock/<ticker>`; Custom on the
  main page from `broker_pnl_lab/custom` only when the session holds `broker_pnl_lab.custom` (else the Custom button and
  Alt+B on the main page are not shown).
- Charts: the scatter and the inventory chart with `shared/chart-zoom.ts` (handoff v2 1A/1B/1C, as W4); the price
  charts with `lightweight-charts` 5.2.1 (the Terminal's version), Track 2 of the handoff.
- *Added by UD129/UD130 (the user 2026-12-06):*
  - The Stocks table: Depth (`uw_loss / uw_cost`) and Nearest cost (`nearest_cost`, its distance above the close as a
    grey second figure and in the tooltip), the side panel's two figures; then the price returns of `broker_pnl-returns`
    (read at boot beside the meta, from one index read) under one head naming its `prices_through` ("Price to 4 Dec"),
    one column per `horizons` entry, each tooltip naming its start and the broker date. A publication without the file
    shows no price columns (the pill reads the older meta's `prices_through`); a failed read says so under the table
    with Try again. The default sort is found by its key (Unrealized P&L). The table scrolls inside its own box below
    about 1,400 px, its ticker column sticky; the page never scrolls sideways.
  - Depth vs size: the top N by the size it shows (|uw_loss| underwater, pf_gain in profit) drawn in full and labelled
    where a label fits (at most 100 labels), the rest faint dots behind them (hover and click reach them); the selected
    stock always drawn, marked and labelled first. Top 30 (default) / Top 100 / All in the card's head and the window's
    strip, kept per browser in localStorage `edge.broker_pnl.scatter` (`shared/edge-session.ts` STORAGE, kind browser).
- Dropped: the Client filter (UD118), the unused KPI code (D-06), the fixture generator in the build (fixture only in
  tests).
- Fixed: D-01..D-18 (Alt+B and popover offsets, the double-click drop, drag as click, the side panel's hero in profit
  view, rail buttons, theme, route case, keyboard focus, 1000 px layout, ...).

## 7. Tests (P6)

- DB: the migration on the local test Postgres; the walk against a hand-computed broker-side (buys, sells beyond
  holdings, a basis factor); DRYRUN and APPLY on dev with read-backs; EXPLAIN of the aggregate.
- Publisher: unit tests of the files' shapes and the refresh call; formulas doc test.
- terminal-api: routes, cache, semaphore, gateway key only for the queries; the broker-pnl-worker's service key on
  `/state`, `/xsection` and the family's files, refused on the queries and the other families (`tests/test_broker_pnl.py`).
- edge-bff: routes, capabilities, beta-only lab family (404 on live), the live 365-day cut, page apps wired, releases.
- Page: vitest of the walk (against the SQL rows fixture), the filters and the aggregates; a browser check of the
  interactions (zoom/hover as W4) on the fixture build; widths 1440 and 390, light and dark.
- The check list (UD125): the new page and its parts enter RECHECK.md as their own group, waiting for an agent check.
