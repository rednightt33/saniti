# Leaderboard (Flow, Participants, Nego + Cash): the prototype's data against EDGE's database (2026-12-07)

The user's request (2026-12-07): "Cek database whether we can server those data as well." The prototype is
`EDGE_Leaderboard_flow-participants-nego.html` (three tabs; one data door `window.EdgeLeaderboard`). Its documents: the
data contract `leaderboard-flow-data-contract.json` (version 1.2: `sx` = the Market Overview files EDGE already publishes,
`ext` = PROPOSED), `data-mapping.md` (panel to field), `calculation-spec.md` (formulas and five open decisions),
`backend-handoff.md` (sizes, delivery) and `requirements-register.md`. The prototype was not run; its text was only searched
for the fields it reads. The earlier, separate Leaderboard plan (`LEADERBOARD_SPEC.md`, `PLAN.md` LEADERBOARD) describes
the same Flow tables F1-F6 and is consistent with what follows.

The live state was read on dev on 2026-12-07 through pgweb (role `pgweb`, `default_transaction_read_only=on`) by
`verification/leaderboard/db/probe_dev.py`, one statement at a time; the output is `db/probe_20261207.log`, cited below
as [C1], [F1] and so on. Every read was bounded (catalogs, newest dates through an index, one ticker, one to five broker
dates, one year of Feature 03's non-regular rows); the publisher-sized reads were EXPLAINed without ANALYZE. Nothing was
written; no read counts as a large update (AGENTS.md, Postgres memory). The sizes in section 5 come from measured files
where they exist and otherwise from `db/size_estimate.py` (synthetic data of the contract's shapes, marked INFERENCE).

Verdicts: **AVAILABLE** = served today (file and key); **DERIVABLE** = the data is in PostgreSQL, and the computation
and the place it should run are named (PAGE_PERFORMANCE.md rule 1: a publisher file or a worker, never PostgreSQL per user
request); **MISSING** = no source in EDGE; **UNCLEAR** = needs the user.

## 0. Summary

| | AVAILABLE | DERIVABLE | MISSING | UNCLEAR | Fields |
|---|---:|---:|---:|---:|---:|
| `sx` (the Overview files) | 35 | 0 | 0 | 0 | 35 |
| `ext` (PROPOSED) | 6 | 41 | 4 | 1 | 52 |
| All | **41** | **41** | **4** | **1** | 87 |

Plus one spec-level UNCLEAR with no field yet: *Acc. days 20D* (calculation-spec decision 1).

- **Everything the Flow and Participants tabs need is in EDGE's database**, at the broker × investor type × board grain
  from 2016-01-04 (Feature 05 = `IDX_Broker_Summary`). What is missing is code: one publisher module and one worker.
- **The only data EDGE does not have is the individual crossing** (`ext.nonreg.events`, one row per Nego/Cash trade with
  its buyer and seller). EDGE stores each stock-day-board per broker and investor type; a crossing can be rebuilt exactly
  only when that stock-day had one buy and one sell transaction (51% of the Nego stock-days of 3-9 Nov, 15% of their
  value) [N3].
- **The broker data stops at 2026-11-09**; prices run to 2026-12-04: every flow figure is 19 sessions behind until a
  Stockbit broker round runs with a token from the user [F1] [F3].
- `ext.daily.fnet` is already published: the Overview's `overview-stocks` file (every stock's Regular foreign net per
  broker date over the 300-session series). Broker codes, names, domicile and class (`ref/brokers.json.gz`) and the index
  lists with members (`overview-meta.lists`, `broker_pnl-meta.lists`, `ref/stock_lists`) are published too.

## 1. Facts that shape every verdict

1. **Broker date against price date.** Feature 03, 05 and 06, Feature 09 and the last APPLY broker round all end on
   2026-11-09 (round finished 2026-11-09 13:32 UTC); Feature 01 and the IHSG final prices end on 2026-12-04 [F1]. Of the
   300 newest price sessions (2025-09-11 .. 2026-12-04) 281 have broker data and 19 do not [F3]. The 25 newest broker
   dates are all `COMPLETE` in `broker_summary_date_quality` [F4]. A Stockbit round (`UPDATE_TABLE.md`, the user's token)
   fills the gap; the page must show `broker_through` apart from `prices_through` (the Overview already publishes both).
2. **The grain EDGE holds.** `Feature_05_Foreign_Domestic_Broker_Detail` (46.5 M rows, 9.9 GB [C1]): one row per trade
   date, ticker, broker, investor type and board with buy/sell value, lots and transaction counts; 2,610 broker dates from
   2016-01-04, 440 since 2025-01-02 [F2]. The publisher already writes those 440 dates as the broker day files
   (`xsection/broker-YYYY-MM-DD`, every board and investor type, about 0.28 MB gzip a date; `verification/screener/
   P4_BROKER_DAYS.md`), read in memory by the broker-pnl-worker and the screener-worker. There is no per-trade,
   per-crossing, Nego or block-trade table [C1].
3. **Boards and investor types.** Regular, Nego and Tunai (the contract's "Cash") are separate rows everywhere; investor
   types Domestic and Foreign. On 2026-11-09: Regular 21,252 stock rows (834 stocks), Nego 255 rows (Rp 1,130 bn), Tunai 6
   rows (Rp 0.01 bn) [R1].
4. **Two meanings of foreign.** The flows' Foreign/Domestic is the **client's investor type** (`investor_type`); the
   broker's own domicile is `IDX_Broker_Profile.broker_type` (80 Domestic, 32 Foreign brokers) [B1]. The publisher's
   `ref/brokers.json.gz` says so ("type: broker domicile (label only; the Foreign figures use investor type)").
5. **Class per broker.** `IDX_Broker_Profile.broker_classification`, four values: Institutional-heavy 25,
   Retail-heavy 19, Mixed 23, Niche 45 [B1]; every broker that trades has a profile [B3]. Current state only: the history
   table captured all 112 on 2026-09-28 and nothing changed since [B2]. Feature 03's `institutional_net_value` /
   `retail_net_value` and the Terminal's FL34 read it (`ref/brokers.json.gz`: "current, applied to every date").
6. **Index membership.** `Stock_List` holds 33 INDEX lists (LQ45 45, IDX30 30, KOMPAS100 100, IDX80 80, ...) and 33
   KONGLO groups, members as of the round of 2026-11-09; member history only from that date [L1] [L2].
7. **Domestic = −Foreign** (the contract's rule for the Domestic group) holds on all 16,684 Regular stock rows of the 20
   newest broker dates (no source gap) [R2]. Source gaps exist in 2016-2020 (ERRORS M157), outside every window here.
8. **Sessions.** Feature 06's windows count the stock's own sessions (dates with any Feature 05 row on any board); the
   contract's daily arrays are on market dates. The two agree for a stock that trades every day and differ for a
   suspended or thin one.
9. **Universe.** 862 common stocks (21 with sector `Undefined`, shown as "Other" by the Overview), 45 funds, 44 indexes
   [U1].

## 2. Field by field

### 2.1 `sx` (the existing Overview files, `apps/terminal-publisher/overview.py`, `OVERVIEW_FORMULAS.md`)

| Contract field | EDGE file and key | Source | Verdict |
|---|---|---|---|
| `series.dates`, `index{IHSG,LQ45}`, `sector{...}` | `overview-series` `dates`, `index`, `sector` | final IHSG/LQ45/sector index closes, 300 sessions | AVAILABLE |
| `series.above_ema50/200`, `breadth_n` | `overview-series` | Feature 04 counts per date | AVAILABLE |
| `series.flow.dates/foreign_buy/foreign_sell/turnover` | `overview-series` `flow` | `Feature_06_Foreign_Domestic_INDEX` IHSG Regular (turnover = foreign + domestic buy) | AVAILABLE |
| `meta.stocks.ticker/name/sector`, `meta.sectors`, `meta.market` | `overview-meta` | `IDX_Stock_Universe` stocks, `Feature_Index_Entity` | AVAILABLE |
| `meta.prices_through`, `meta.broker_through` | `overview-meta` | newest price date, newest IHSG broker date | AVAILABLE (today 2026-12-04 and 2026-11-09) |
| `day.date/index/volatility/breadth/market` | `overview-day-YYYY-MM-DD` (20 newest dates) | prices, Feature 01, IHSG Feature 06 INDEX | AVAILABLE |
| `day.stocks.i/close/r1d/r5d/r1m/size/above_ema50/above_ema200` | `overview-day-*` `stocks` | Feature 01, Feature 04, `overview_stock_size` (20D value traded) | AVAILABLE |
| `day.stocks.fnet_1d/5d/1m/3m` | `overview-day-*` `stocks` | Feature 06 Regular `foreign_net_1d/5d/20d/60d` at the newest broker date up to the day | AVAILABLE (stock sessions, fact 8) |
| `ind` (ticker → industry) | `sector-meta` `stocks.industry` (null for Undefined), or `ref/tickers.json.gz` `industry` | `IDX_Stock_Universe."Industry"` | AVAILABLE (not in the overview files themselves) |

35 fields (10 series, 7 meta, 17 day, `ind`), all AVAILABLE.

### 2.2 `ext.stocks` (one value per stock of the day)

| Field | EDGE source | Dev sample (2026-11-09) | Verdict and where |
|---|---|---|---|
| `fbuy_1d`, `fsell_1d` | `Feature_06_Foreign_Domestic.foreign_buy_1d/foreign_sell_1d`, Regular, at the broker date | BBCA buy Rp 1,154.3 bn, sell Rp 631.2 bn [S1]; 194 stocks with buy + sell ≥ Rp 1 bn [S4] | DERIVABLE (a copy): publisher, one date (plan [E2]-like) |
| `fbuy_5d`, `fsell_5d` | sum of the same over 5 sessions (Feature 06 has no 5-day gross column) | | DERIVABLE: publisher, 5 dates [E1] (cost 8.8k) |
| `top3_score_1d/5d/10d` | Feature 05 Regular: per broker the net summed over both investor types and the window; (Σ net of the 3 largest net buyers − Σ \|net\| of the 3 largest net sellers) ÷ the window's total buy × 100 (Terminal FL24, default window 10) | BBCA 5D: buyers KZ, ZP, AK Rp 1,237.0 bn, sellers BK, CC, XL Rp 973.4 bn, total buy Rp 5,782.6 bn → **+4.56** [S2] | DERIVABLE: publisher, one 10-date aggregate of Feature 05 (20-date plan [E4]: cost 82k, 419k rows; LEADERBOARD_SPEC measured about 0.6 s a window). Feature 03 keeps the buy side only (`top3_buyer_net_value`) |
| `top3_buyers`, `top3_sellers` | the same aggregate | BBCA 5D as above | DERIVABLE (same) |
| `foreign_z5` | `Feature_06.foreign_net_zscore_5d_base252d`: (today's 5-session net − mean of the previous 252) ÷ STDDEV_SAMP, today excluded [C3] | BBCA 1.105; recomputed with the spec's rule 1.1047 [S1] [S3]; 11 stocks NULL (fewer than 252 prior values) [S4] | DERIVABLE (a copy), but the convention differs from the spec (Q8); or computed from `daily.fnet` |
| `foreign_pctl5` | `Feature_06.foreign_net_percentile_5d_base252d`: **midrank** (ties count half) [C3]; the spec counts **strictly below** | BBCA 94.84 both ways [S3]; 51 stocks with a 5-session net of exactly 0 (ties) [S4] | DERIVABLE, convention Q8 |
| `buyers_1d` (k) | `Feature_03_Stock_Broker_Daily.net_buy_broker_count`, Regular (brokers' net summed over both investor types, > 0) [C3] | BBCA 11, GOTO 29, TLKM 15 [S1] | DERIVABLE (a copy): publisher, one date |
| `cr3_1d` | `Feature_03.top3_buyer_share` (top-3 net buyers ÷ all positive net) [C3] | BBCA 0.9766 [S1] | DERIVABLE (a copy) |
| `inst_retail_20d`, `inst_retail_5d` | Feature 03 Regular: (Σ `institutional_net_value` − Σ `retail_net_value`) ÷ Σ `total_buy_value` × 100 over the window (Terminal FL34; classes fact 5) | BBCA 1D +46.01 [S1] | DERIVABLE: publisher, 20 dates of Feature 03 [E3] (cost 34k, 15.5k rows) |
| `inst_top_broker`, `inst_top_share` | Feature 05 per broker over the window, Institutional-heavy brokers only | | DERIVABLE (the same aggregate as top-3); the contract does not say which window (20D assumed, f6's default) |

17 fields, all DERIVABLE.

### 2.3 `ext.daily` (one series per stock)

| Field | EDGE source | Verdict and where |
|---|---|---|
| `fnet` | `overview-stocks` `fnet` (Feature 06 Regular `foreign_net_1d` per broker date, null without a row; ±1 MB gzip with the closes; `OVERVIEW_FORMULAS.md` F1). Aligned to `fnet_dates` (281 broker dates now), not to the 300 `series.dates` (Q9) | **AVAILABLE** (reshape on the page) |
| `fgross` | Feature 06 `foreign_buy_1d` per broker date (or the Foreign rows of the broker day files) | DERIVABLE: worker (exact Custom windows, Q6) or a publisher file carried date by date like `overview-stocks` |
| `tb3` | daily top-3 score per stock: Feature 05 per broker per date | DERIVABLE: worker from the broker day files (no PostgreSQL), or a publisher file (a 300-date first fill is about 6.4 M Regular rows of Feature 05: a large read) |
| `ir` | Feature 03 per date: (inst − retail) ÷ total buy × 100 | DERIVABLE: publisher (cheap: one Feature 03 date per run) or worker |

### 2.4 `ext.concentration` (windows 1, 5, 20)

| Field | EDGE source | Verdict |
|---|---|---|
| `'1'.k`, `'1'.cr3` | Feature 03 `net_buy_broker_count`, `top3_buyer_share` | DERIVABLE (a copy) |
| `'5'.k/cr3`, `'20'.k/cr3` | Feature 05 per broker summed over the window (BBCA 5D: k 21, CR3 0.6924 [S2]) | DERIVABLE: the same publisher aggregate as top-3 |

6 fields, all DERIVABLE.

### 2.5 `ext.groups[groupKey]` (any group other than Foreign or Domestic with all brokers and classes)

| Field | EDGE source | Verdict and where |
|---|---|---|
| `market.net`, `market.buy`, `market.share` | Feature 05 Regular rows of the group's brokers and investor type, summed over the market per broker date; share = (buy + sell) ÷ (2 × the IHSG turnover of `series.flow`) × 100 | DERIVABLE: worker |
| `stocks.t/n1/n5/n20` | the same rows per stock over 1, 5, 20 sessions | DERIVABLE: worker |
| `stocks.z5/pctl5` | the group's daily net per stock, 5-session sums against the previous 252 (needs 257 broker dates; 281 published now) | DERIVABLE: worker (convention Q8) |
| `daily.fnet` | the group's net per stock per broker date | DERIVABLE: worker |

10 fields. The groups are a finite set without Chosen (investor all/f/d × class all/inst/ret: 9, less the two the page
derives from `sx` and "all/all", whose net is zero by construction: 6 groups) and an open set with Chosen (any broker codes). The
broker day files already hold every input from 2025-01-02 (fact 2); a worker answers any group from memory, as the
broker-pnl-worker answers a broker pick in 9-93 ms (`apps/broker-pnl-worker/README.md`). The class groups need the class
list (Q4).

### 2.6 `ext.nonreg.events` (one row per Nego or Cash crossing)

| Field | EDGE source | Verdict |
|---|---|---|
| `date`, `t`, `board` | Feature 05 / Feature 03 rows with board Nego or Tunai | DERIVABLE at the stock-day-board grain |
| `value` | Σ buy value of the stock-day-board (= Σ sell value) | DERIVABLE (stock-day-board) |
| `prem_pct` | implied price = value ÷ (lots × 100) against the Regular close (`Price_Stock_Indonesia_IDX`) | DERIVABLE as the stock-day's value-weighted premium; exact per crossing only for a single-crossing day. Null without a Regular close (MPRO, Rp 400 bn on 9 Nov, has no price row) [N4] |
| `buyer`, `seller` | the brokers with buy value / sell value on that stock-day-board | **MISSING** per crossing. Exact when the stock-day had one buy and one sell transaction (306 of 604 Nego stock-days of 3-9 Nov, 14.8% of value); one broker on each side for 410 of 604 (48.9% of value); the rest have several brokers on a side, so the pairing is unknown [N3] |
| `buyer_foreign`, `seller_foreign` | the investor type of each broker-side row (client, fact 4) | **MISSING** per crossing (same reason); known per side of the stock-day |

9 fields: 5 DERIVABLE, 4 MISSING. Feature 03 cannot serve this tab alone: it nets each broker, so a broker crossing itself
(SMMA, APIC, BVIC, SGER on 9 Nov: one broker on both sides) shows no top buyer or seller [N5]; the sides come from
Feature 05 (gross buy and sell per broker). History: Nego from 2016-01-04, Tunai from 2016-01-06 [N2]; in the twelve full months
2025-11 .. 2026-10, 1,958-2,834 Nego stock-days and 39-171 Tunai stock-days a month [N1].

### 2.7 `ext.brokers` and `ext.index`

| Field | EDGE source | Verdict |
|---|---|---|
| `brokers.code`, `brokers.name` | `ref/brokers.json.gz` `code`, `name` (`IDX_Broker_Profile`, 112 brokers) | AVAILABLE |
| `brokers.type` | `ref/brokers.json.gz` `type` = the broker's **domicile** (80 Domestic, 32 Foreign). The F/D of a crossing's side is the client's investor type, which the flow rows carry | AVAILABLE (domicile); its use on crossings is Q10 |
| `brokers.cls` | `ref/brokers.json.gz` `classification` with four values; the contract has three (`inst`, `ret`, `mixed`): Niche (45 brokers) has no place | **UNCLEAR** (Q4) |
| `index` `{code: [tickers]}`, `as_of` | `overview-meta.lists` (INDEX and KONGLO with members), `broker_pnl-meta.lists` (INDEX, `as_of`, members among the page's stocks), `ref/stock_lists` | AVAILABLE (current members as of 2026-11-09; history from that date) |

## 3. The calculation spec against the data

| Measure (calculation-spec.md) | EDGE equivalent | Same? |
|---|---|---|
| Foreign net = buy − sell | Feature 06 `foreign_net_1d` (Regular) | yes |
| Net ÷ value = window net ÷ (20D average value × sessions) × 100 | `day.stocks.size` (`overview_stock_size`) | inputs AVAILABLE; the page computes |
| Foreign buy ÷ sell, only when buy + sell ≥ Rp 1 bn | Feature 06 `foreign_buy_1d`, `foreign_sell_1d` | yes (194 stocks pass on 9 Nov [S4], as `LEADERBOARD_SPEC.md` F2) |
| Top-3 score (+ FL24 levels ±6, ±10) | Terminal FL24 with Top N 3, Regular, both investor types | yes; FL24's default window is 10, the contract offers 1/5/10 |
| k, CR3 | Feature 03 `net_buy_broker_count`, `top3_buyer_share` (1D); windows from Feature 05 | yes |
| f5 score CR3 − 3/k ranked in 5 k-groups (k ≥ 10) | from k and CR3 (library S3, `LEADERBOARD_SPEC.md` F5) | page computes |
| Inst − retail (FL34) | Feature 03 `institutional_net_value`, `retail_net_value`, `total_buy_value` | yes; classes Institutional-heavy and Retail-heavy; Mixed and Niche left out of the numerator (as FL34) |
| Foreign z, 5 sessions, previous 252, sample SD, at least 60 comparators | Feature 06 z: the same core (BBCA equal [S3]), but at least **252** prior values | differs in minimum history (Q8) |
| Foreign percentile, share strictly below | Feature 06: **midrank** | differs on ties (51 stocks with a 5-session net of 0 on 9 Nov) (Q8) |
| Custom window = sum (net) or **mean** (score) of the daily series | net and gross: the sum is exact. Top-3 score and Inst − retail of a window are not the mean of the daily scores (other top-3 brokers, other weights) | a different measure from the 1D/5D/10D values (Q6) |
| Group daily series; Domestic = −Foreign | `daily.fnet` and its negation (true on 16,684 rows [R2]); other groups worker | yes |
| Buy days 20/5/60, streak | from the daily series (Feature 06 also stores `foreign_buy_days_5/10/20/40d`, stock sessions, F > 0) | page computes |
| z and percentile per stock for groups | worker | (Q8) |
| Sector percentile p3: window against all windows of the same length in the previous 252 sessions, ≥ 60 comparators | from the daily series: 281 broker dates give the full 252 for windows up to 29 sessions; a 60-session window gets 221 | inputs AVAILABLE (F/D) |
| Group share p1 = (buy + sell) ÷ (2 × turnover) × 100 | Foreign/Domestic from `series.flow`; groups worker | yes |
| Sector rotation p2: 5 sessions against the 5 before | daily series | page computes |
| Non-regular event | stock-day-board rows (section 2.6) | grain MISSING (Q2) |
| Weighted premium Σ(prem × value) ÷ Σ value | the stock-day's value-weighted price ÷ Regular close − 1 | DERIVABLE at the stock-day grain |
| × own 1Y average (b3) | the same rows over a year (history from 2016) | DERIVABLE |
| Foreign non-regular against Regular (b6) | Feature 06 per board: `foreign_buy_1d/sell_1d` on Nego and Tunai rows; the market's in `Feature_06_Foreign_Domestic_INDEX` (IHSG 9 Nov: Nego net −Rp 13.1 bn, Regular +Rp 116.6 bn [N6]) | DERIVABLE exactly; no crossing pairing needed |
| Per stock at least Any / Rp 1 bn / Rp 10 bn | page | — |
| Acc. days 20D | no definition | UNCLEAR (Q3) |

## 4. Panels: what could be live at launch

"Live" assumes a broker round has brought the broker date close to the price date (fact 1); until then every flow figure
is as of 2026-11-09 and the header must say so.

| Panel | Live with the files EDGE publishes today | Live after the new publisher module (`leaderboard-day`, `leaderboard-nonreg`) | Live after a worker | Waits for a decision or data |
|---|---|---|---|---|
| f1 Top net foreign buy/sell | 1D, 5D, 1M from `sx`; Custom from `overview-stocks` | | other groups | |
| f2 Foreign buy ÷ sell | | 1D, 5D | Custom | |
| f3 Top 3 buyers vs sellers | | 1D, 5D, 10D, the codes | Custom | Custom's meaning (Q6) |
| f4 Net foreign vs price | the scatter (`fnet_5d`, `r5d`); the z/percentile tag derived on the page from `daily.fnet` | the tag from the publisher instead | | the convention (Q8) |
| f5 Concentrated net buying | | 1, 5, 20 | | |
| f6 Institution vs retail | | 5D, 20D, top institution broker | Custom | Custom's meaning (Q6) |
| p1 Net flow per session | Foreign / Domestic | | other groups | class list (Q4) |
| p2 Sector rotation | Foreign / Domestic | | other groups | |
| p3 Net flow by sector | Foreign / Domestic, with the percentile | | other groups | |
| p4 Largest net buy and sell | Foreign / Domestic | | other groups | |
| p5 Consistency vs strength | Foreign / Domestic | | other groups | |
| p6 Net buy days, 20 sessions | Foreign / Domestic | | other groups | alignment (Q9) |
| sp-net Group net per stock | Foreign / Domestic | | other groups | |
| sp-cons Most consistent buying | Foreign / Domestic, without *Acc. days* | | other groups | *Acc. days 20D* (Q3) |
| b1 Non-regular value per session | | yes (stock-day-board rows) | | |
| b2 Largest non-regular value | | yes | | |
| b3 Non-regular vs own history | | yes (with a year of rows) | | depth (Q7) |
| b4 Every crossing | | as one row per stock-day-board with its buyer and seller brokers | | per-crossing rows MISSING (Q2) |
| b5 Premium and discount crossings | | as the stock-day's weighted premium | | per crossing MISSING (Q2) |
| b6 Foreign non-regular vs Regular | | yes, exact (Feature 06 per board) | | |
| Broker picker (type, class) | codes, names, domicile from `ref/brokers.json.gz` | | | class mapping (Q4), F/D meaning (Q10) |
| Universe: Index | `overview-meta.lists` | | | |

So: with today's files alone, **f1, f4 and every Participants panel for Foreign/Domestic** (except *Acc. days*) can run;
the publisher module adds **f2, f3, f5, f6 (presets) and b1, b2, b3, b6**, plus b4/b5 in a stock-day form; the worker adds
**every other broker group and the Custom windows**; nothing gives **b4/b5 per crossing**.

## 5. Sizes, costs and the delivery split

### 5.1 Sizes

| Part | Size | Basis |
|---|---|---|
| `sx`: `overview-meta`, `overview-series`, 20 `overview-day-*` | ≈ 0.8 MB gzip together | measured: 23 Overview files 1.78 MB on 2026-11-15 (RAILWAY_CHANGELOG), less `overview-stocks` |
| `overview-stocks` (`daily.fnet` with the closes, 862 × 300) | ≈ 1 MB gzip | measured (`OVERVIEW_FORMULAS.md` F1) |
| `ext.stocks` + `concentration` + broker classes (one day) | ≈ 0.05-0.1 MB gzip | INFERENCE (`db/size_estimate.log`: 0.04 + 0.01 MB) |
| `nonreg`, one year at the stock-day-board grain (~30,000 rows: ~120 Nego and ~4 Tunai stock-days a session [N1]) | ≈ 0.3-0.8 MB gzip (≈ 2-5 MB JSON) | INFERENCE (synthetic 0.27-0.38 MB; real broker lists compress less) |
| `daily.fgross`, `tb3`, `ir`, if shipped | ≈ 1.2, 0.5, 0.5 MB gzip (2.5, 1.5, 1.5 MB JSON) | INFERENCE |
| one group with `daily.fnet` (worker answer) | ≈ 1.25 MB gzip (2.7 MB JSON); 0.02 MB without the daily series | INFERENCE |
| the worker's input: the broker day files | ≈ 0.28 MB gzip a date, 440 dates published | measured (K6: 17.06 MB for 60 dates, DATABASE_CHANGELOG 2026-11-07) |

The handoff's 22 MB uncompressed preview export (`daily` 18.8 MB, one group 2.5 MB, nonreg 0.7 MB, stocks 0.24 MB) falls to
about 2-2.5 MB gzip at first full use under the split below, most of it files the browser caches by sha256.

### 5.2 How the publisher would produce them (bounded plans, [E1]-[E7])

A new page module `apps/terminal-publisher/leaderboard.py` in the existing `PAGES` mechanism (family `leaderboard/`,
content keys, a stamp like `overview.py`'s: the broker date, the newest finished round, the broker profile, the code),
rebuilt only when the broker date or a round changes:

| Read | Plan (dev, EXPLAIN only) | Per run |
|---|---|---|
| Feature 06 Regular, 5 broker dates: `fbuy/fsell` 1d, 5d | PK index per stock, cost 8.8k [E1] | yes |
| Feature 06 Regular, one date: z, percentile | `(trade_date, market_board)` index, cost 2.8k [E2] | yes (if Q8 keeps Feature 06) |
| Feature 03 Regular, 20 dates: k, CR3, inst/retail | `(date, market_board, ticker)` index, cost 34k, 15.5k rows [E3] | yes |
| Feature 05 Regular, 20 dates, net per stock and broker: top-3, k/CR3 windows, top institution broker | `trade_date` index, 419k rows, HashAggregate cost 82k [E4]; about 0.6 s a window (`LEADERBOARD_SPEC.md`) | yes (below the 1 M rows of a large read) |
| Feature 05, one new date, every board: the non-regular rows of a new day | `trade_date` index, cost 1.9k [E5]; 18.6 ms for 23,244 rows (job `2dfb932a`, DATABASE_CHANGELOG 2026-11-08) | yes, carried date by date |
| Feature 05, a year of non-regular rows (first fill of `nonreg`) | `trade_date` index over the whole year, cost 399k (about 5.4 M rows filtered) [E6] | once, then carried: a large read, Postgres restart after it (AGENTS.md) |
| Feature 03, a year of non-regular stock-days (totals without sides) | bitmap on `(date, market_board, ticker)`, cost 82k, 43k rows [E7]; 1.1 s measured [N1] | alternative first step |

No new index is needed for these reads. A worker that serves groups and Custom windows reads no PostgreSQL at all: its
input is the broker day files (fact 2).

### 5.3 Proposed delivery split

| When | What | Producer |
|---|---|---|
| At load | the `sx` files (Overview family), `leaderboard-day` (`ext.stocks`, `concentration`, `brokers` with class), the index lists | publisher (existing + the new module) |
| When the Participants tab opens, or f1 Custom | `overview-stocks` (`daily.fnet`) | publisher (existing file) |
| When the Nego + Cash tab opens | `leaderboard-nonreg` (one year plus the longest window, stock-day-board rows) | publisher (new) |
| When a group other than Foreign/Domestic is picked (Chosen or a class) | the group's `market`, `stocks` and `daily.fnet` | worker (one answer per group, cached by the publication's content) |
| When Custom is picked on f2, f3 or f6 | the window's figures computed exactly over the range (sums per broker), not the mean of daily scores | worker |

## 6. Gaps and questions to the user

Gaps (counted by part): (1) broker data 19 sessions behind the prices; (2) the crossing grain is not stored (4 fields of
`nonreg.events`); (3) the broker class list has four classes against the contract's three, current state only; (4) index
membership is current only (history from 2026-11-09), so a past window is filtered by today's members; (5) the z and
percentile conventions differ between Feature 06 and the spec; (6) the daily arrays' length (300 price sessions) differs
from the broker dates (281); (7) *Acc. days 20D* has no definition; (8) nothing in EDGE builds the `ext` parts yet: a
publisher module and a worker are needed.

Each question below starts with its context (AGENTS.md "Questions to the user").

**Q1. Data broker tertinggal 19 sesi.**
- *Apa ini:* semua angka Flow, Participants dan Nego + Cash dihitung dari data broker Stockbit (Broker Summary, lalu
  Feature 03, 05, 06).
- *Fakta:* data broker berhenti di 9 Nov 2026, harga sudah sampai 4 Des 2026; dari 300 sesi harga terakhir, 19 sesi belum
  punya data broker. Ronde terakhir selesai 9 Nov 13:32 UTC. Ronde baru butuh token Stockbit dari Anda (`UPDATE_TABLE.md`).
- *Kenapa sekarang:* tanpa ronde baru, halaman ini tayang dengan angka per 9 Nov; kepala halaman akan menulis dua tanggal.
- *Pilihan:* (a) jalankan ronde broker sebelum halaman ini dirilis (disarankan); (b) rilis dengan tanggal broker yang
  tertinggal dan label yang jelas.

**Q2. Transaksi Nego/Cash per crossing tidak ada di EDGE.**
- *Apa ini:* tab Nego + Cash meminta satu baris per crossing (pembeli, penjual, harga, asing/domestik tiap sisi).
- *Fakta:* EDGE menyimpan per saham-hari-papan, per broker dan jenis investor (nilai, lot, jumlah transaksi). Crossing
  bisa dibangun persis hanya kalau hari itu ada 1 transaksi beli dan 1 jual: 306 dari 604 saham-hari Nego pada 3-9 Nov
  (14,8% nilai). Satu broker di tiap sisi: 410 dari 604 (48,9% nilai). Sisanya beberapa broker per sisi, pasangannya tidak
  diketahui. Contoh: SMMA 9 Nov Rp 71,2 M, DH ke DH, harga Rp 11.548 vs close Regular Rp 21.400 (−46%).
- *Kenapa sekarang:* b1, b2, b3, b6 bisa jalan dengan baris saham-hari-papan; b4 (setiap crossing) dan b5 (premi per
  crossing) tidak.
- *Pilihan:* (a) b4 dan b5 memakai satu baris per saham-hari-papan, dengan daftar broker pembeli dan penjual dan premi
  tertimbang nilai; baris yang memang satu crossing ditandai (disarankan); (b) cari sumber data per transaksi (data baru,
  harus lolos ERRORS Part A dulu); (c) hapus b4.

**Q3. Definisi *Acc. days 20D* (tabel Most consistent buying).**
- *Apa ini:* kolom persen di sebelah *Buy days 20*; di preview masih dummy (kira-kira hari beli ÷ 20 ditambah acak).
- *Fakta:* data yang ada: net grup per sesi (`overview-stocks` untuk asing/domestik, worker untuk grup lain), close per
  sesi (`overview-stocks`), nilai transaksi per sesi (Feature 03, file broker harian).
- *Kenapa sekarang:* tanpa definisi kolom ini tampil "—".
- *Pilihan:* (a) persen sesi dari 20 terakhir saat grup net beli **dan** harga tidak naik ("beli saat lemah", mirip
  kriteria *Bought on weakness* Broker P&L, tetapi per sesi); datanya sudah ada untuk asing/domestik (disarankan); (b) persen sesi saat net beli grup ≥ 5% dari
  nilai transaksi saham hari itu (ambang S1); (c) hapus kolom, karena "hari beli ÷ 20" sama dengan *Buy days 20*.

**Q4. Daftar kelas broker.**
- *Apa ini:* f6 (institusi vs ritel), tombol Broker class di Participants dan Nego + Cash.
- *Fakta:* satu daftar di `IDX_Broker_Profile`: Institutional-heavy 25, Retail-heavy 19, Mixed 23, Niche 45 broker.
  Hanya kondisi terkini; riwayatnya dicatat sejak 28 Sep 2026 dan belum pernah berubah. Daftar yang sama dipakai Feature
  03, FL34 di Terminal dan Broker P&L. Kontrak halaman hanya punya tiga kelas (`inst`, `ret`, `mixed`).
- *Kenapa sekarang:* tanpa pemetaan, tombol kelas di mode backend mati.
- *Pilihan:* (a) daftar tetap `IDX_Broker_Profile` (diubah lewat migrasi dengan persetujuan Anda, riwayat tercatat
  otomatis); Niche masuk `mixed` (disarankan: f6 tidak berubah, karena Mixed dan Niche memang di luar kedua kaki);
  (b) tambah kelas keempat `niche` di kontrak; (c) daftar khusus Leaderboard (dua daftar bisa berbeda).

**Q5. Grup Chosen (dan grup kelas) dijawab oleh apa.**
- *Apa ini:* Participants dan f1 untuk grup broker selain Asing/Domestik semua broker.
- *Fakta:* semua inputnya sudah terbit sebagai file broker harian sejak 2 Jan 2025 (440 tanggal, ±0,28 MB per tanggal);
  broker-pnl-worker sudah menjawab pilihan broker dari file itu dalam 9-93 ms tanpa PostgreSQL. Satu jawaban grup dengan
  seri harian ±1,25 MB gzip.
- *Kenapa sekarang:* menentukan pekerjaan backend terbesar halaman ini.
- *Pilihan:* (a) worker baru `leaderboard-worker` dengan pola yang sama (disarankan: halaman lain tidak ikut terganggu);
  (b) modul di broker-pnl-worker yang sudah memegang file yang sama; (c) SQL per permintaan di terminal-api (tidak
  disarankan: PAGE_PERFORMANCE aturan 1).

**Q6. Jendela Custom di f2, f3, f6: seri harian di awal, atau dihitung saat diminta.**
- *Apa ini:* spesifikasi meminta seri harian `fgross`, `tb3`, `ir` dan menghitung Custom sebagai jumlah (net) atau
  rata-rata (skor).
- *Fakta:* `fnet` sudah terbit (±1 MB). Tiga seri lain ±2,2 MB gzip bila dikirim. Rata-rata skor top-3 harian **bukan**
  skor top-3 jendela itu (broker top-3 dan bobotnya berbeda tiap hari), jadi angka Custom tidak sebanding dengan 5D/10D.
- *Pilihan:* (a) worker menghitung jendela Custom persis dengan rumus yang sama dengan 1D/5D/10D, tanpa seri harian
  (disarankan); (b) publisher menerbitkan tiga seri harian, diunduh saat Custom dipilih, dan Custom tetap rata-rata
  skor harian (perlu label yang menjelaskan bedanya).

**Q7. Kedalaman riwayat non-regular.**
- *Apa ini:* b3 membandingkan nilai non-regular jendela ini dengan rata-ratanya setahun.
- *Fakta:* EDGE punya Nego sejak 4 Jan 2016 dan Tunai sejak 6 Jan 2016; setahun terakhir 1.958-2.834 saham-hari Nego dan
  39-171 saham-hari Tunai per bulan. Setahun baris saham-hari-papan ±0,3-0,8 MB gzip.
- *Pilihan:* (a) di awal satu tahun ditambah jendela terpanjang (60 sesi), riwayat lebih tua tidak dikirim (disarankan);
  (b) dua tahun; (c) sejak 2016 diminta saat perlu.

**Q8. Rumus z dan persentil asing 5 sesi.**
- *Apa ini:* tag z/persentil di f4 dan kolom z di Participants.
- *Fakta:* Feature 06 sudah menyimpannya: z dari 252 nilai sebelumnya dengan SD sampel (sama dengan spesifikasi; BBCA
  1,105 di kedua cara), tetapi baru terisi setelah 252 nilai (spesifikasi: 60) — 11 saham kosong pada 9 Nov; persentilnya
  *midrank* (seri dihitung setengah), spesifikasi "di bawah" saja — berbeda untuk 51 saham yang net asing 5 sesinya tepat 0.
  Radar memakai "di bawah ÷ 252".
- *Kenapa sekarang:* tes DER-01 mewajibkan angka halaman sama dengan backend; grup lain dihitung worker dengan aturan
  yang sama.
- *Pilihan:* (a) ikuti spesifikasi (di bawah saja, minimal 60), dihitung dari seri harian oleh publisher/worker untuk
  semua grup (disarankan: satu aturan untuk semua); (b) pakai Feature 06 apa adanya dan ubah spesifikasi serta DER-01.

**Q9. Panjang seri harian dan definisi "sesi".**
- *Apa ini:* kontrak menyelaraskan `daily.*` dengan 300 tanggal harga (`series.dates`).
- *Fakta:* data broker ada untuk 281 dari 300 tanggal itu; `overview-stocks` dan `groups.market` memakai tanggal broker.
  Jendela Feature 06 (fnet 5D di `sx`) menghitung sesi saham itu sendiri, bukan sesi pasar.
- *Kenapa sekarang:* 19 nilai kosong di ujung seri membuat *Buy days 20* dan z membaca hari tanpa data sebagai hari tanpa
  beli.
- *Pilihan:* (a) `daily.*` diselaraskan dengan tanggal broker (`series.flow.dates`), kontrak diubah (disarankan);
  (b) tetap 300 dengan null di ujung dan halaman melewati null.

**Q10. Asing/domestik di crossing dan di pemilih broker.**
- *Apa ini:* `ext.brokers.type` mewarnai kode broker dan memberi label F/D pada crossing.
- *Fakta:* EDGE punya dua arti: domisili broker (`broker_type`: 80 domestik, 32 asing) dan jenis investor klien di
  setiap baris transaksi. Contoh 9 Nov, Nego BMRI: AK (UBS, broker asing) membeli Rp 63,4 M dan menjual Rp 73,0 M untuk klien
  asing, dan membeli Rp 9,6 M untuk klien domestik.
- *Pilihan:* (a) warna di pemilih = domisili broker; F/D pada crossing = jenis investor sisi itu dari data transaksi
  (disarankan); (b) keduanya domisili broker.

These questions are not yet in EXEC.md's pending-decisions register (this task does not edit EXEC.md); the agent that
takes up the page enters them there (AGENTS.md, Findings and fixes, rule 6).
