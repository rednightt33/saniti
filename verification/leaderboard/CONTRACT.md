# Leaderboard: the build contract (EXEC-LEADERBOARD, data side)

The user's go (2026-12-07): "ok, sambil nunggu agen, mulai build Leaderboard"; the decisions of the 14 recommendations
("Sudah ok dengan rekomendasi") and of the expand windows are in EXEC.md EXEC-LEADERBOARD. This file binds the two parts
built in parallel: the data side (LB-DATA: the publisher module, the terminal-api routes, the broker-pnl-worker module,
LEADERBOARD_FORMULAS.md) and the page (LB-PAGE: `apps/edge-bff/leaderboard`, the edge-bff routes). A part that needs
another shape changes this file first.

Sources: `input/leaderboard-flow-data-contract.json` (the shape `sx` + `ext`, version 1.2), `input/calculation-spec.md`
(the formulas), `AUDIT.md` (defects D-01..D-31), `DATA_MAPPING.md` (field by field, the reads [E1]-[E7]).

## 0. The decisions this contract carries

| # | Decision (EXEC.md EXEC-LEADERBOARD) | What it means here |
|---|---|---|
| 1, 2 | No broker round now; every flow figure is as of the newest broker date | Every file says `broker_date`; `leaderboard-day` also says `price_date` (label only). The price figures paired with a flow (close, r1d, r5d, r1m, size) are **read at the broker date**, not at the price date (AUDIT D-01). |
| 3 | b4/b5: one row per stock, day and board (Nego, Cash) with its buyer and seller brokers and values; the value-weighted premium against **that day's** close (D-08) | `leaderboard-nonreg` rows (section 3). No per-crossing row exists in EDGE. |
| 4 | "Acc. days 20D" is gone; sp-cons carries Net buy 20D, Net ÷ value 20D and the accumulation rank; sp-net Net 1D/5D/1M, Net ÷ value 5D, Buy days 20, sector | `fnet_1m`/`n20`, `fnv_1m`/`nv20`, `value_*` (section 2, 5); the rank is the page's (it depends on the universe on screen). |
| 5 | Four broker classes of the database | `brokers.cls` is `inst`, `ret`, `mixed` or `niche` (`IDX_Broker_Profile.broker_classification`). |
| 6 | Chosen groups and class groups in broker-pnl-worker (a module, not a new worker), from the broker day files, no PostgreSQL | Section 5. |
| 7 | Custom windows of f2, f3, f6 exact over the range (sums per broker over the range, not means of daily scores) | Section 5, `POST /v1/leaderboard/custom` (f5 too: AUDIT D-28). |
| 8 | Nego/Cash history: 1 year + 60 sessions | `leaderboard-nonreg` holds the newest 312 broker dates (252 + 60). |
| 9 | z-score and percentile: the spec's rule, at least 60 comparison points, every panel | One rule (section 4.3) in the publisher (Foreign/Domestic) and the worker (groups). |
| 10 | Gross buy/sell for Domestic and groups from real data | `dbuy_*`, `dsell_*` (publisher), `b1`, `s1`, `b5`, `s5` and Custom `gbuy`, `gsell` (worker). |
| 11 | Foreign/domestic side of a crossing = the client investor type | `buyers`/`sellers` entries carry `F`/`D` of the row's `investor_type`; `brokers.type` is the broker's domicile (label only). |
| 12 | The date = the newest data, no picker; "Open in Terminal" with the selected stock | The page's. No file carries a date picker list. |
| 14 | No dummy or preview data | A field without data is `null` (never 0, never invented); a file states why in `notes`. Nothing in this contract is synthetic. |

### 0.1 The universe of each figure (check C1207: A03, A04, B04, C04)

Every share is a numerator over a denominator taken over **the same securities**. The universes are derived from the
data's own rules, never listed by hand:

| Figure | Universe | Where it comes from |
|---|---|---|
| every per-stock figure (`leaderboard-day.stocks`, `leaderboard-nonreg` rows and `-recent` `daily`, the worker's `stocks`, `daily` and Custom rows) | the common stocks of `IDX_Stock_Universe` (`"Security Type" = 'stock'`, the Overview's): `leaderboard-day.universe` | the publisher's `STOCK_SET` |
| `stocks.t` | those of them with a figure in the family's files: a Regular row in the 20 newest broker dates, a Feature 01 row at `broker_date`, **or a non-regular row in the 312 nonreg dates** | `leaderboard.py stock_list`; so every nonreg row's stock is in `stocks.t` and the page's per-stock Nego panels find it (A04: 17 stocks with Nego rows only lately, such as PPGL and SUPR, were absent: no Regular row in the 20 dates and no Feature 01 row at the broker date) |
| `index.lists` | each list's members among `stocks.t` | `lists_among` (A03: 18 members had no figure) |
| the market's non-regular value per session (`-recent` `market`, b1's numerator) | **the MARKET entity (IHSG): every security of the broker summary on that date**, warrants, rights, funds and stocks delisted since included | `Feature_06_Foreign_Domestic_INDEX`, the MARKET entity, Nego and Tunai, foreign + domestic buy value: the table, entity and formula of `overview-series` `series.flow`, whose Regular turnover is b1's denominator (B04) |
| a broker group's `market` (the worker; p1 of a group) | every ticker of that date's broker day file that is in `universe` (the common stocks that traded then), in `stocks.t` or not; the group's net, buy, sell and the turnover over the same tickers | `leaderboard.ts groupAnswer` (C04: it summed `stocks.t` only, so a stock that traded on an old date and not lately dropped out: 2025-08-13 18,819.0 bn against the universe's 18,884.6 bn) |

The two market universes differ by the securities that are not common stocks (warrants, rights, funds): Foreign and
Domestic read `series.flow` (IHSG: 8,153.2 bn of Regular value on 2026-11-09), a broker group the common stocks of the
day file (8,148.2 bn of Feature 05 Regular rows of every code the same day, 0.06% less). Each share is consistent on its
own; the page says which market a tile reads.

## 1. Files, routes, when they are fetched

The publisher writes gzip JSON files of the family `leaderboard/` under content keys
(`v1/leaderboard/<name>.<first 16 hex of sha256>.json.gz`), indexed in state.json `leaderboard`
({name: {key, sha256, bytes, rows, as_of}}), as the other pages' (publisher.py PAGES). terminal-api serves the index and
presigns the files to the EDGE gateway key and to the broker-pnl-worker's service key (PAGE_FILE_SERVICES); edge-bff
relays them to the page.

| File | What | Fetched by the page | Size (dev, 2026-11-09) |
|---|---|---|---|
| `leaderboard-day` | every stock's flow figures of the broker date (section 2), the brokers with their class, the index lists | at load | section 6 |
| `leaderboard-investor` | f3, f5 and f6 on the foreign and on the domestic clients' trades alone (section 2.1) | when a panel follows the toolbar ("Follow toolbar") with Foreign or Domestic through every broker | section 6 |
| `leaderboard-nonreg-recent` | the Nego and Cash rows of the newest 60 broker dates, the market's value per board and session and every stock's, over the 312 dates (section 3.1) | when the Nego + Cash tab opens | section 6 |
| `leaderboard-nonreg` | every Nego and Cash stock-day of the newest 312 broker dates (section 3) | only on that tab, when a Custom range starts before the recent file's `from` (that window's panels) or a broker filter other than all brokers is on (b1, b3); the panels that wait for it show "Loading the year of non-regular rows…" | section 6 |
| `overview-meta`, `overview-series`, `overview-stocks` (family `overview/`, existing) | names and sectors, the index lines and `series.flow`, every stock's daily foreign net per broker date (`fnet`, `fnet_dates`) | at load (meta, series); `overview-stocks` when Participants opens, f1 Custom, or b6 Custom (its Regular foreign net over the range); never for a line of the Nego + Cash windows, which draw the close of their rows (check C1207-F06) | existing |
| worker answers (section 5) | a broker group; a Custom window | when a group other than Foreign/Domestic with all brokers is picked; when Custom is picked on f2, f3, f5, f6 | section 6 |

Routes (the paths of broker_pnl, `apps/edge-bff/app/broker_pnl.py`):

| Through | Route | Note |
|---|---|---|
| terminal-api | `GET /api/terminal/v1/leaderboard` | the index `{finished_at, files: {name: {sha256, bytes, rows, as_of}}}` (bucket.PAGE_FAMILIES) |
| terminal-api | `POST /api/terminal/v1/leaderboard {names}` | presigned URLs; the gateway key and the broker-pnl-worker's key (it reads `leaderboard-day`) |
| edge-bff | `GET /api/v1/leaderboard/index`, `GET /api/v1/leaderboard/file/<name>?sha=` | PageFiles (app/pages.py), behind `leaderboard.view`; the browser keeps a file by its sha256 (ETag) |
| edge-bff | `POST /api/v1/leaderboard/group {group}` | relayed to the worker's `POST /v1/leaderboard/group` (section 5) |
| edge-bff | `POST /api/v1/leaderboard/custom {from, to, group?}` | relayed to the worker's `POST /v1/leaderboard/custom` |
| edge-bff | the overview files | `GET /api/v1/leaderboard/overview/index` and `/api/v1/leaderboard/overview/file/<name>?sha=`: `overview-meta`, `overview-series` and `overview-stocks` only, behind `leaderboard.view` (the Overview's own PageFiles and caches; its refusals name this path and these three names, check C1207-C05) |

Caching: every file is content-keyed; the page re-reads the index and downloads a file only when its sha256 changed. A
worker answer is cached by the worker per snapshot (the sha256 of `leaderboard-day` and of every broker day file it holds)
and request, written once and compressed once (check C1207-C01; `apps/broker-pnl-worker/src/packed.ts`: the gzip of the
answer without its `cached` tail, which alone is compressed per request); `as_of` in each answer is the broker date it was
computed for. The worker sends the gzip bytes to a caller that takes gzip (`content-encoding: gzip`), and edge-bff passes
them to the page as they are when they hold nothing `client.public_data` would change (`client.page_json`, in a thread:
inflated and checked, never parsed, and the same bytes checked once: their digest is kept); any other answer is parsed
and filtered there.

When the publisher writes them (`apps/terminal-publisher/leaderboard.py`; MAINTAINED_BY daily, backfill and the manual
mode `leaderboard`):
- The stamp has a main part (the broker dates, the newest finished broker round, the broker profile, the stock list and
  the index lists, Feature 01 at the broker date, the size function, the closes of the nonreg window, the broker basis
  decisions of the common stocks, the module's code) and a light part (the sha256 of `overview-stocks`, the z-score's
  input written by overview.py earlier in the same run, and `price_date`).
- Only the light part moved (the daily case while the broker data waits): `leaderboard-day` is written again from the
  previous file with the z-score of now and the new `price_date`; `leaderboard-investor`, `leaderboard-nonreg` and `-recent`
  are kept. No PostgreSQL read beyond the stamp.
- The main part moved, and the manual mode `leaderboard`: `leaderboard-day` and `leaderboard-investor` are computed from one
  read (section 7) and
  `leaderboard-nonreg` reads every one of its 312 dates again (option B, the user 2026-12-07): the publisher keeps no
  memory of the rows in its own files. The read goes through the partial index
  `Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx` (migration `20261207_001_feature_05_nonregular_index.sql`),
  one statement; the prices and premiums of every row are computed with it (closes, basis).
- Without that index (not built yet, or invalid after a failed build) the same read runs 20 dates per statement through the
  `trade_date` index: slower, the same rows. The publisher's log line (`nonreg_plan`) names the index the planner chose.

## 2. `leaderboard-day`

```
{schema: 1, broker_date, price_date, round, sessions: [20 newest broker dates, oldest first],
 windows: {"1": {from, to, sessions}, "5": ..., "10": ..., "20": ...},
 stocks: {t: [...], <field>: [...] per field below, same order as t},
 concentration: {"1": {k: [...], cr3: [...]}, "5": ..., "20": ...},   (same order as stocks.t)
 brokers: {code: [...], name: [...], type: [...], cls: [...]},
 index: {as_of, lists: [{code, name, tickers}]},
 z: {rule, sessions, comparators_min, through, notes},
 notes: [...], means: {field: sentence}}
```

Every flow figure is the **Regular board**, as of `broker_date`, over the newest N **broker dates** (market sessions with
broker data, the dates of the broker day files) ending on it. A stock is in `stocks.t` when it is a common stock
(`IDX_Stock_Universe."Security Type" = 'stock'`, the Overview's universe, listed in `universe`) with a Regular broker row
in the 20 newest broker dates, a Feature 01 row on `broker_date` or a non-regular row in the 312 nonreg dates (section
0.1). A field the stock has no data for is `null` (a stock with non-regular rows only has every flow figure null).

| Field | Unit | Formula | Source | Contract |
|---|---|---|---|---|
| `t` | | ticker | | new: the page aligns by ticker, not by `day.stocks.i` (another file's order) |
| `industry` | | the stock's industry, null when `Undefined` | `IDX_Stock_Universe."Industry"` | new: the Universe picker's Industry group (58 industries, 8 stocks null on dev) |
| `close` | Rp | final close on `broker_date` | Feature 01 `close` | sx `day.stocks.close`, read at the broker date |
| `r1d`, `r5d`, `r1m` | % | the return over 1, 5, 20 price sessions ending on `broker_date` | Feature 01 `return_1d_pct`, `return_5d_pct`, `return_20d_pct` | sx, at the broker date (D-01) |
| `size` | Rp | 20-session average value traded at `broker_date` (liquidity, not market cap) | `public.stock_traded_value_20d(broker_date)` (EXEC-MCAP M5-1, 2026-12-14; until then the Overview's `overview_stock_size`, which turns to market cap) | sx, at the broker date |
| `value_1d`, `value_5d`, `value_10d`, `value_1m` | Rp | Σ Regular buy value of every broker and investor type over 1, 5, 10, 20 broker dates (= value traded) | Feature 05 | new (Net ÷ value over the same dates, b3; `value_10d`: p5 at 10D) |
| `fnet_1d`, `fnet_5d`, `fnet_1m` | Rp | Σ (buy − sell) of foreign-client rows over 1, 5, 20 broker dates; Domestic = − this (exact on Regular) | Feature 05 (`investor_type` Foreign) | sx `fnet_*` (Feature 06 counts the stock's own sessions; this counts broker dates, as the worker does) |
| `fnv_5d`, `fnv_1m` | % | `fnet_5d` ÷ `value_5d` × 100, `fnet_1m` ÷ `value_1m` × 100 (null when the value is 0) | | new: decision 3/4 Net ÷ value over the same sessions |
| `fbuy_1d`, `fsell_1d`, `fbuy_5d`, `fsell_5d` | Rp | Σ buy, Σ sell of foreign-client rows over 1, 5 broker dates | Feature 05 | contract |
| `dbuy_1d`, `dsell_1d`, `dbuy_5d`, `dsell_5d` | Rp | the same for domestic-client rows | Feature 05 | new (decision 9, D-02) |
| `top3_score_1d`, `_5d`, `_10d` | % of total buy | per broker: net = Σ (buy − sell) over both investor types and the window; (Σ net of the 3 largest net buyers (net > 0) + Σ net of the 3 largest net sellers (net < 0)) ÷ Σ buy value of the window × 100; ties by broker code (Terminal FL24) | Feature 05 | contract |
| `top3_buyers_1d`, `_5d`, `_10d`; `top3_sellers_1d`, `_5d`, `_10d` | codes | those brokers, largest first (fewer than 3 when fewer brokers bought or sold on net) | Feature 05 | contract had one pair (the 5D window, D-17) |
| `foreign_z5`, `foreign_pctl5`, `z5_n` | z; 0-100; count | section 4.3 on the stock's daily foreign net | `overview-stocks` `fnet` (Feature 06 `foreign_net_1d`) | contract; `z5_n` new (the comparators used) |
| `domestic_pctl5` | 0-100 | the same rule on − the daily foreign net (Domestic z = − `foreign_z5`; the percentile is not 100 − p when values tie) | as above | new |
| `buyers_1d`, `cr3_1d` | count; share 0-1 | = `concentration["1"]` | Feature 05 | contract |
| `inst_retail_5d`, `inst_retail_20d` | % of total buy | (Σ net of Institutional-heavy brokers − Σ net of Retail-heavy brokers) ÷ Σ buy value × 100 over 5, 20 broker dates (Terminal FL34; Mixed and Niche in neither leg) | Feature 05 × `IDX_Broker_Profile` | contract |
| `inst_top_broker_5d`, `_20d`; `inst_top_share_5d`, `_20d` | code; % 0-100 | the Institutional-heavy broker with the largest positive net over the window; its net ÷ Σ positive net of the Institutional-heavy brokers × 100 (null when none bought on net) | Feature 05 × profile | contract had one pair, window unstated |

`concentration[w]` (w = 1, 5, 20 broker dates): `k` = brokers whose net (both investor types) over the window is > 0;
`cr3` = Σ net of the 3 largest of them ÷ Σ net of all of them (0-1; null when k = 0). Equal to Feature 03
`net_buy_broker_count` and `top3_buyer_share` for w = 1 (BBCA 2026-11-09: 11 and 0.9766).

`brokers` (every broker of `IDX_Broker_Profile`, by code): `name`; `type` `foreign`|`domestic` (the broker's domicile,
`broker_type`: the code's colour only, never the side of a crossing, decision 11); `cls` `inst`|`ret`|`mixed`|`niche`
(`broker_classification`; current, applied to every date). `index.lists`: each enabled INDEX list of the Stock_List
tables with its members among `stocks.t` (a member without any figure in the files is left out); `index.as_of` the
newest list date (members as of then; history from 2026-11-09 only). `universe`: every common stock of
`IDX_Stock_Universe` at the run (the universe of the per-stock figures and of a broker group's market, section 0.1).

## 2.1 `leaderboard-investor` ("Follow toolbar", the user 2026-12-26: "B, bangun keduanya")

```
{schema: 1, broker_date, t: [leaderboard-day's stocks.t], F: {<field>: [...] per field below, same order as t}, D: {...}, means}
```

f3, f5 and f6 of `leaderboard-day` counted on the trades of one client investor type alone: `F` the foreign clients' rows,
`D` the domestic clients'. Built in the same run from the same `WINDOW_SQL` rows (a broker's domestic net = its net − its
foreign net): no second read. A file of its own, because only a panel that follows the toolbar reads it: at load the page
reads what it did before (0.08 MB gzip more otherwise, for every reader), and the two groups every reader starts from ask
the worker nothing.

| Field | Unit | Formula |
|---|---|---|
| `top3_score_1d`, `_5d`, `_10d`; `top3_buyers_*`, `top3_sellers_*` | % of total buy; codes | section 2's, each broker's net counting that investor type only. The divisor stays the stock's **whole** buy, so a score reads as a share of the stock's trading whatever the group. `null` when no broker traded on net for the type in the window (never 0: nobody balanced anything) |
| `k_1d`, `k_5d`, `k_1m`; `cr3_1d`, `cr3_5d`, `cr3_1m` | count; share 0-1 | `concentration`'s, on those nets |
| `inst_retail_5d`, `_20d`; `inst_top_broker_*`, `inst_top_share_*` | % of total buy; code; % | section 2's, on those nets; `null` when no broker of the two classes traded on net. `F` + `D` = `leaderboard-day`'s score |

The page's rules (`apps/edge-bff/leaderboard/src/ctx.ts` `brokerFigs`): each of these panels counts every investor and broker
("All investors", its start, `leaderboard-day`) or the toolbar's group ("Follow toolbar"): Foreign or Domestic through every
broker from this file; a class or chosen brokers from the group answer f1, f2 and f4 ask for (5.1), no request of its own; a
Custom range from the worker (5.2). f6 takes the investor type alone (a class would remove one side of its comparison; chosen
brokers are refused with the reason). f5 needs 10 net buyers in a stock (UD950, the user 2026-12-27): fewer than ten chosen
brokers are refused before anything is asked; a group that leaves fewer stocks than the card shows says how many, one that leaves none says so with the way
out; its percentile is written from 5 stocks in a buyer-count group.

## 3. `leaderboard-nonreg`

```
{schema: 1, broker_date, sessions: [the newest 312 broker dates, oldest first],
 columns: ["d","t","board","value","lots","price","close","prem_pct","fbuy","fsell","tx_buy","tx_sell","single","buyers","sellers"],
 rows: [[...], ...], notes: [...], means: {...}}
```

One row per common stock, broker date and non-regular board with any value, newest date first. A session in `sessions`
with no row had no non-regular trade (0, not missing).

| Column | Unit | Formula | Source |
|---|---|---|---|
| `d` | date | the broker date | Feature 05 `trade_date` |
| `t` | | ticker | |
| `board` | | `nego` (Nego) or `cash` (Tunai) | `market_board` |
| `value` | Rp | Σ buy value of every row of the stock-day-board (= Σ sell value unless the source has a balance gap) | Feature 05 |
| `lots` | lots | Σ buy lots (100 shares; odd lots as fractions), as traded | Feature 05 |
| `price` | Rp/share | `value` ÷ (`lots` × factor × 100): the board's average price (total value ÷ total shares) on the published prices' basis (factor: the broker basis, below); 4 decimals | |
| `close` | Rp | that day's final Regular close (null without one, e.g. MPRO 2026-11-09); 4 decimals (a close on the published prices' basis has decimals after a corporate action: BNBR 34.8936) | `Price_Stock_Indonesia_IDX` |
| `prem_pct` | % | (`price` ÷ `close` − 1) × 100 of the two published columns, both of the same day (D-08; check C1207-B02: computed from the rounded columns, so they give it back); null without a close or when a corporate action after the day has a pending or unresolved basis | |
| `fbuy`, `fsell` | Rp | Σ buy value, Σ sell value of the foreign-client rows (b6: non-regular foreign net = `fbuy` − `fsell`) | Feature 05 `investor_type` |
| `tx_buy`, `tx_sell` | count | Σ buy, sell transactions (null when the source has none) | Feature 05 `buy_freq`, `sell_freq` |
| `single` | bool | `tx_buy` = 1 and `tx_sell` = 1: the row is exactly one crossing (its `price` and `prem_pct` are the crossing's); null without counts | |
| `buyers`, `sellers` | | `[[code, "F"|"D", value], ...]`, largest value first, then code: every broker with buy (sell) value on that stock-day-board and its client investor type (decision 11); a broker crossing itself is in both | Feature 05 |

The broker basis (EXEC-BACKTEST-REVAMP P9, as Broker P&L UD122): the publisher's decisions of the run; before an action
with status `terms` (ex date after `d`) the lots are multiplied by its factor, so `price` and `close` are on one basis;
an action with status `pending` or `unresolved` after `d` leaves `prem_pct` null for that stock's earlier rows. Check
C1207 (B01): a broker step row (the session a split's broker lots change basis on before its ex date, publisher.py
broker_step) is a `terms` row like any other, so the rows before it are scaled and those from it are not (PBSA's Nego
rows before 2026-09-01: price ÷ 2, premium median +107.5 % before the fix, +3.75 % after).

The page's weighted premium of a stock over a window (b5, b2, b4) is Σ (`prem_pct` × `value`) ÷ Σ `value` over its rows
in the window, each row against its own day's close, and null when any of those rows has no premium (the spec's rule;
`model.ts nrPerStock`, `nrPrem`; LEADERBOARD_FORMULAS.md 3 and 5.6; check C1207-F08: this sentence said "over its rows
with a premium"). The exact per-crossing premium of the spec is known only for `single` rows.

### 3.1 `leaderboard-nonreg-recent` (option B of the browser file size, the user 2026-12-07: "B, lanjut deploy ke beta")

```
{schema: 1, broker_date, sessions: [the same 312 broker dates], from: the first date of rows (the newest 60),
 columns: [leaderboard-nonreg's], rows: [leaderboard-nonreg's rows with d >= from],
 market: {nego: [Rp per session of sessions], cash: [...]},
 daily: {nego: {ticker: [[index into sessions, Rp], ...]}, cash: {...}}, notes, means}
```

Built in the same run from the same rows as `leaderboard-nonreg` (one read through the partial index, no second
statement). `market` = the whole market's value per board and session (b1: its 20/60/120-session bars, its 1D/5D/1M tiles
and their percentiles among the previous 252 same-length sums): the MARKET entity's Nego and Tunai rows of
`Feature_06_Foreign_Domestic_INDEX` (`MARKET_NONREG_SQL`, foreign + domestic buy value), the securities whose Regular
turnover (`series.flow`) is b1's denominator (section 0.1, check C1207-B04). It is at least the sum of the rows, by the
other securities (over the 312 dates: Nego 945,555.8 bn against the stocks' 942,028.0 bn; Tunai 1,770.5 bn against
82.9 bn). `daily` = each stock's Σ `value` per board and session, sparse (b3: "× own 1Y average"). Whole rupiah sums: every
per-stock figure equals the one the full file's rows give for the same window (`apps/edge-bff/leaderboard/tests/
split.test.ts`; the publisher's `test_the_recent_file_holds_the_newest_rows_and_series_equal_to_the_full_years_rows`). b1
with every broker reads `market` of this file only; under a broker filter it sums that filter's rows.

The page reads the full file only when the recent one cannot give the figure:
- a Custom window that starts before `from` (b2, b3, b4, b5, b6 on Custom; the Nego tab's Custom range picks from the 312
  sessions);
- a broker filter other than all brokers (Chosen or a class) on that tab: b1 and b3 then need the rows of that filter over
  the year; b2, b4, b5, b6 filter the recent rows (their windows, 1D to 1M, are within the 60 dates).

## 4. Rules shared by the files and the worker

### 4.1 Dates

`broker_date` = the newest Feature 05 trade date (the newest broker day file). `price_date` = the newest final IHSG price
date (label). Windows count broker dates, the dates of the broker day files, not the stock's own sessions and not price
dates. Custom ranges (section 5) are ranges of broker dates.

### 4.2 Daily series

A daily series (`overview-stocks` `fnet` for foreign clients; the worker's `daily.fnet` for a group) is aligned to broker
dates (`overview-stocks.fnet_dates`; the worker's `dates`), not to `series.dates` (price dates; the contract's
`per_session_arrays` rule changes). A value is `null` when the stock had no Regular row that date (not traded), and the
group's net (0 when the group had no row) otherwise.

### 4.3 z-score and percentile of the 5-session net (calculation-spec, decision 8)

On a stock's daily series x over broker dates: S(j) = x(j−4) + ... + x(j), skipped when any of the five is null. now =
S at the newest date (null → no figure). The comparators are the non-null S of the previous 252 dates. With fewer than
60: null. z = (now − mean) ÷ sample SD (null when the SD is 0); percentile = 100 × (comparators < now) ÷ comparators.
Domestic uses − x (its z is − the foreign z; its percentile is computed, not 100 − p).

## 5. The worker (broker-pnl-worker, module `src/leaderboard.ts`)

Input: `leaderboard-day` (its `broker_date`, `stocks.t`, `universe`, `brokers` with their class, `history`) and the
broker day files (`broker-YYYY-MM-DD`, every board, both investor types) of the newest `history` broker dates up to
`broker_date`: the publisher's NONREG_SESSIONS, 312, the dates of `leaderboard-nonreg` (UD153, the user 2026-12-07: "(a)
worker memegang 312 hari", so a Custom range the Nego + Cash tab offers is answered over its whole range; check C1207-C03,
F02). A file without `history` holds WINDOW (312); a history below the z-score's base and window (257) or above 600 (a
memory guard) is refused as DATA_INTEGRITY. Regular rows only, indexed by broker-side as well (a group walks only its own sides' rows; check C1207-C01). No
PostgreSQL. Transport, key, owner tag and refusals as the worker's CONTRACT.md.

Since UD203 (the user 2026-12-11: "Worker tidur saat sepi, dan dibangunkan begitu halaman Broker P&L atau Leaderboard
dibuka"; ERRORS M656) the worker loads this snapshot only when the Leaderboard is used: edge-bff sends `POST /v1/warm
{part: leaderboard}` when the page's index is asked, and until the snapshot is built a group or Custom answer is 503
`leaderboard_not_ready` with a wait, which edge-bff gives the page as 503 `WARMING`; the page shows the group or the range
as being prepared and asks again after the wait (`shared/warming.ts`). The values of a day are kept as whole-rupiah
48-bit integers when every value of that day is one (the worker's CONTRACT.md 5.1); the answers are the same.

### 5.1 `POST /v1/leaderboard/group`

Request `{"group": "<inv>|<brk>||<codes>|<cls>", "daily"?: true|false}`. `daily` false (UD951, the user 2026-12-27): the same
answer without `daily`, every stock's net per date, which is 90 to 93 % of it: 57 to 96 KB gzip instead of 583 to 1,436 (synthetic
data of the real size). The two are kept apart, each once for every reader. The Flow tab asks the short one; Participants, its
windows and f1 over a Custom range the whole one (`apps/edge-bff/leaderboard/src/ctx.ts` `needGroup`), which then serves Flow too.
Absent is true, so a page of before keeps its answer. Measured over HTTP on that data with the service's limits: 20 different
groups at once 0.66 s and 1.0 MB against 1.18 s and 11.2 MB; 200 more readers of those groups 10 MB against 112.

The group's key (the prototype's): `inv` `f`|`d`|`all` (client investor type);
`brk` `all` or `sel`; `codes` the chosen broker codes (2 characters each, joined, at most 40 codes) when `brk` is `sel`,
empty otherwise; `cls` `all`|`inst`|`ret`|`mixed`|`niche` (`all` when `brk` is `sel`). Refused (400 `invalid_request`):
any other form, an unknown broker code, and `all|all|||all` (the empty codes field included; nets to zero by construction).

UD162 (the user 2026-12-08: "BK broker - f investor + DX broker - d investor"): chosen brokers each with its own investor
types, `mix|sel||<sides>|all`, `sides` every chosen broker-side as its code and `D` or `F` joined (`BKFDXD`: BK Foreign, DX
Domestic; `AKDAKF`: AK both), at most 40 brokers. A group row counts when its broker is chosen and its investor type is
one the broker was chosen with. Canonical: the broker-sides sorted and once; when every chosen broker has the same
investor types the key is the plain one of that type (`mix|sel||AKFKZF|all` is `f|sel||AKKZ|all`), so a group has one
key and one cached answer. edge-bff checks and makes the key canonical as the worker does (`app/leaderboard.py`
`GROUP_MIX`, `mix_key`). The page sends it from the shared broker picker (Broker: Chosen; Investor type greyed meanwhile).

Answer:
```
{as_of, group, dates: [WINDOW broker dates, oldest first], brokers: [the group's codes],
 market: {net: [...], buy: [...], sell: [...], turnover: [...], share: [...]},       (one per date)
 stocks: {t: [...], n1, n5, n20, b1, s1, b5, s5, nv5, nv20, z5, pctl5, z5_n,
          top3_score_1d|5d|10d, top3_buyers_*, top3_sellers_*, k_1d|5d|1m, cr3_1d|5d|1m},
 daily: {fnet: {ticker: [one per date]}}, cached}
```
- `market.net/buy/sell` = Σ of the group's rows per date over every ticker of that date's broker day file in `universe`
  (section 0.1: in `stocks.t` or not); `turnover` = Σ buy value of every Regular row of the same tickers; `share` = (buy +
  sell) ÷ (2 × turnover) × 100 (Foreign/Domestic's p1 share reads `series.flow`, IHSG over every security: a slightly
  larger universe, 0.06% of the turnover on 2026-11-09).
- `stocks`: every stock of `leaderboard-day.stocks.t` with a Regular row in WINDOW; `n1/n5/n20` the group's net over the
  newest 1, 5, 20 dates (sp-cons Net buy 20D = `n20`); `b1/s1/b5/s5` its gross buy and sell (f2); `nv5`, `nv20` =
  `n5` ÷ the stock's value over the same dates × 100 (sp-cons Net ÷ value 20D = `nv20`); `z5`, `pctl5`, `z5_n` by 4.3.
- `daily.fnet` by 4.2 (Buy days 5/20/60 and streak: the page counts from it; p2, p3, p5, p6).
- `top3_*`, `k_*`, `cr3_*` (since "Follow toolbar", 2026-12-26): section 2.1's figures on the group's rows, over the stock's
  whole buy, so f3 and f5 need no request of their own. Only the newest 20 dates of the group's rows are walked for them. The
  gross (`b1`…`s5`) is kept for its 5 dates only, no longer for all 312, so an answer takes about the time it took before
  (synthetic data of the real size, 844 stocks × 312 dates × 20,579 rows, median of 9: 45.7 against 44.5 ms Foreign through a
  class, 86.6 against 83.5 ms Domestic through Niche); the other fields are byte for byte what they were (12 answers compared).

### 5.2 `POST /v1/leaderboard/custom`

Request `{"from": "YYYY-MM-DD", "to": "YYYY-MM-DD", "group"?: "<key>"}`: broker dates within WINDOW (refused with the
first date it holds otherwise). Answer:
```
{as_of, from, to, sessions, group, columns: [...], rows: [[...], ...], cached}
columns: t, value, fbuy, fsell, dbuy, dsell, fnet, top3_score, top3_buyers, top3_sellers, k, cr3,
         inst_retail, inst_top_broker, inst_top_share[, gbuy, gsell, gnet, gtop3_score, gtop3_buyers, gtop3_sellers,
         gk, gcr3, ginst_retail, ginst_top_broker, ginst_top_share]
```
`from`/`to` in the answer are the first and last broker dates of the range; `group` the canonical key or null. Every
figure by the formula of the same name in section 2, summed per broker over the range (decision 7: not a mean of daily
scores); `gbuy/gsell/gnet` the group's when `group` is given (f2 for a group, D-02), and `gtop3_*`, `gk`, `gcr3`, `ginst_*` section
2.1's figures on the group's rows over the range (the page reads `ginst_*` of the groups `f|all|||all` and `d|all|||all` only). One row per stock with a Regular row
in the range.

### 5.3 Refusals

As the worker's CONTRACT.md section 3, plus: 404 `leaderboard_not_published` (no `leaderboard-day` yet), 503
`leaderboard_not_ready` (loading; `retry_after_s` 5), 400 `invalid_request` with `fields` (a key outside the form, an
unknown broker code, a range outside the dates held: the message names the first and the newest date). edge-bff maps them
as for Broker P&L (404 `NOT_FOUND`, 503 `TERMINAL_UNAVAILABLE`, 400 `INVALID_INPUT`). The group key is canonical in the
answer: the chosen codes sorted and once (`f|sel||KZAK|all` answers `f|sel||AKKZ|all`).

Check C1207-C02: a refusal the person can cause (a range outside the dates held, a range without a broker date, an
unknown broker code) carries `say`, its sentence for the person in plain words (`The range starts before 2025-08-13, the
oldest broker date the Leaderboard holds. Pick a start on or after 2025-08-13.`; `Unknown broker code ZZ. Pick brokers
from the broker list.`). edge-bff passes it as `details.reason` and as the refusal's `message`, the worker's code then in
`details.code`; a sentence outside `terminal_access.SAID` (markup, quotes, a name of the system) is dropped and the code
stays the reason. Check C1207-C01: a full queue (429 `busy`, `lane` `account` or `all`) reaches the page as 429 `BUSY`
with `Retry-After` and the wait ("Several of your requests are still being computed. Try again in 5 seconds."), never as
a plan limit.

## 6. Sizes

Measured on dev's data of 2026-11-09 with the module (read-only, 2026-12-07; the sample files of the build):

| File | Raw JSON | gzip | Basis |
|---|---|---|---|
| `leaderboard-day` | 0.42 MB | 0.15 MB | measured, 844 stocks (with `industry` and `value_10d`, 2026-12-07) (DATA_MAPPING 5.1 estimated 0.05-0.1 MB: the per-window broker lists and gross columns add) |
| `leaderboard-investor` | 0.28 MB | 0.08 MB | measured with the module on dev's rows of 2026-11-26 to 2026-12-23 (844 stocks, 36,142 stock-brokers; read-only, 2026-12-27); read only when a panel follows the toolbar |
| `leaderboard-nonreg-recent` | 1.73 MB | 0.53 MB | measured: 7,142 rows of 60 dates (0.29 MB gzip), `market` 0.003 MB, `daily` 0.23 MB (819 Nego and 276 Cash stocks) |
| `leaderboard-nonreg`, 312 broker dates | 6.37 MB | 1.66 MB | measured: 39,042 rows (2025-07-28 .. 2026-11-09), read through the partial index in one statement (3.2 s over pgweb) |
| worker group answer with `daily.fnet` | 0.6-2.6 MB | 0.7 MB for 3 brokers | measured on the beta 2026-12-07 (check C1207: worker log `leaderboard_group` bytes 607,347-2,585,363; 697 KB gzip for a 3-broker group); the worker gzips it once at level 4 |
| worker Custom answer | 0.13-0.14 MB | | measured on the beta 2026-12-07 (126,440-140,866 bytes for 1 to 20 dates) |
| worker memory for the Leaderboard | 0.45 MB a day, 135 MB for 300 days; 312 days (UD153) about 5.4 MB more (INFERENCE from the same rate) | | measured on the beta 2026-12-07 (log `leaderboard_refresh` bytes 135,471,110 for 300 days; process RSS 344-476 MB; check C1207-C05). The side index of check C1207-C01 adds about 4 bytes a row and 2.3 MB of stock-day arrays: about 168 MB (INFERENCE from a local snapshot of the same size: 114.9 MB before, 143.5 MB after, +25%) |

At load the page reads `leaderboard-day` (0.15 MB) beside the Overview files it already reads (about 0.8 MB with
`overview-stocks` 1 MB more when Participants opens); the Nego tab adds 0.53 MB (`leaderboard-nonreg-recent`), and 1.66 MB
more only for a Custom range before its 60 dates or a broker filter on that tab.

## 7. Reads (PostgreSQL, publisher only)

| Read | Plan and measurement (dev, read-only, 2026-12-07) | When |
|---|---|---|
| the 20 newest broker dates' Feature 05 Regular rows, summed per stock and broker with FILTERed windows (`WINDOW_SQL`) | `trade_date` index, about 420,000 rows read ([E4], HashAggregate cost 82k); 39,180 rows answered in 2.7 s | main part moved |
| Feature 01 and `stock_traded_value_20d` (the same body as `overview_stock_size` had) at `broker_date` | one date: 834 and 888 rows, 0.2-0.3 s | main part moved |
| the stamp: round, profile, stocks, lists, traded-value function, Feature 01 at the broker date | one statement, 0.5 s | every run of the maintained modes |
| the stamp's closes of the nonreg window (`PRICE_STAMP_SQL`, 312 dates) | bitmap on `Price_Stock_Indonesia_IDX_date_idx`, 270,000 rows, 7,600 buffers, 0.36 s | every run of the maintained modes |
| the market's Nego and Tunai value per date (`MARKET_NONREG_SQL`, section 0.1) | the primary key of `Feature_06_Foreign_Domestic_INDEX` (ticker, trade_date, market_board): 614 rows, 124 buffers, 82 ms cold for the 312 dates (EXPLAIN ANALYZE, dev, 2026-12-07) | every run of the maintained modes (the stamp) |
| Feature 05 non-regular rows of the 312 nonreg dates (`NONREG_SQL`), one statement | through the partial index `Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx` (migration 20261207_001: the non-regular rows only, keyed by (trade_date, ticker), every selected column included): an index-only scan; measured on dev 2026-12-07 (job `6e2d6d56`): 20 dates 18.5 ms and 2,958 buffers (5,556 rows; before the index 68 ms, 15,642 buffers, 467,309 Regular rows dropped), 60 dates 24.6 ms (16,336 rows), 2025-08-01..2026-11-09 21.2 ms and 9,572 buffers | main part moved, and the manual mode |
| the same without the partial index, 20 dates per statement | `trade_date` index: about 430,000 rows read and about 5,500 kept per chunk (21,612 read and 261 kept for one date, 3.3 ms; 0.3-7 s cold per chunk), about 6.7 M rows for 312 dates | only while the index is absent or invalid (`nonreg_plan` says so) |
| that day's close of each nonreg row (`CLOSES_SQL`) | primary key probe per (ticker, date): 6,661 probes 2.6 s | main part moved |

The alternative for the first fill through Feature 03's non-regular stock-days (index-only scan, then a primary-key probe
of Feature 05 per stock-day) read 4,344 buffers for 5 dates and gave the same 1,419 rows (626 stock-days) as `NONREG_SQL`;
it is not used: it depends on Feature 03 holding every stock-day Feature 05 holds.

The only index the Leaderboard needs is the partial index of migration 20261207_001 (built with CREATE INDEX
CONCURRENTLY: one read of the whole table, a large read, Postgres restart after it). The page and the worker read no
PostgreSQL.

## 8. Deviations from `leaderboard-flow-data-contract.json`

| Contract | Here | Why |
|---|---|---|
| `ext.stocks.*` aligned to `day.stocks.i` | `leaderboard-day.stocks.t` (own ticker list) | the day file of another family and date; align by ticker |
| `sx.day.stocks` close, returns, size, `fnet_*` at the price date | `leaderboard-day.stocks` at the broker date | decision 2, D-01 |
| `fnet_*` counted on the stock's own sessions (Feature 06) | counted on broker dates | one window rule with the worker's groups |
| `top3_buyers`, `top3_sellers` (5D only) | per window `_1d`, `_5d`, `_10d` | D-17 |
| `inst_top_broker`, `inst_top_share` (window unstated) | `_5d`, `_20d` | f6's two windows |
| — | `industry`, `dbuy_*`, `dsell_*`, `value_*`, `fnv_*`, `domestic_pctl5`, `z5_n`, `universe` | decisions 3, 8, 9; the Universe picker's Industry group; section 0.1 |
| `ext.daily.fnet` aligned to `series.dates` | `overview-stocks.fnet` on `fnet_dates` (broker dates) | 4.2, D-01 |
| `ext.daily.fgross`, `tb3`, `ir` | not sent; Custom computed by the worker (5.2) | decision 7 |
| f3, f5, f6 never change with the group | `leaderboard-investor`, the group answer's and the Custom answer's own columns; the page's switch | the user, 2026-12-26 |
| `ext.concentration` aligned to `day.stocks.i`; no Custom | aligned to `stocks.t`; Custom k, cr3 by the worker | D-28 |
| `ext.groups[key].stocks` `t, n1, n5, n20, z5, pctl5` | + `b1, s1, b5, s5, nv5, nv20, z5_n`; `market` + `sell`, `turnover` | decisions 3, 9 |
| `ext.nonreg.events` one row per crossing with one buyer and one seller | one row per stock-day-board with every buyer and seller, `single` marks a lone crossing | decision 3; EDGE stores no crossing |
| `prem_pct` against "the Regular close" | against that day's close, on one basis | D-08 |
| `prem_pct` of a crossing; b5 Σ(prem × value) ÷ Σ value over crossings | `price` = the stock-day-board's total value ÷ total shares; its premium; the page weights rows by value | no crossing prices in EDGE; exact for `single` rows |
| `brokers.cls` `inst`/`ret`/`mixed` | + `niche` | decision 5 |
| `brokers.type` used for F/D on crossings | domicile label only; crossing sides carry the client type | decision 11 |
| `index` `{code: [tickers]}` | `index.lists` `[{code, name, tickers}]` with `as_of` | names for the Universe picker |
| "Acc. days 20D" | none | decision 4 |
