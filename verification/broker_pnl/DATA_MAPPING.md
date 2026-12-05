# Broker P&L: the prototype's data against EDGE's database (EXEC-BROKER-PNL BP-2, 2026-12-05)

The user's request (2026-12-05): "map kira-kira data apa yang dibutuhkan dan apakah data di backend sudah suffice to
create this additional page". The prototype is `prototype/edge-broker-pnl-final.html` (synthetic data from
`fixtureSnapshot()`, contract v1.0 in `validateSnapshot()`, lines 1191-1306). Its own documents: `prototype/*.md`.
The live state below was read on dev by the read-only job `43f68a61` (`scratchpad/bp0job/job.py`, 2026-12-05,
one read-only transaction, bounded reads).

## 1. What the page needs (contract v1.0)

| Contract field | Meaning in the page | Required |
|---|---|---|
| `sessions[]` | the trading calendar, ISO dates, at least 250 for 6M and the chart's history | yes |
| `stocks[].ticker, name, sector, industry` | the stock list, pickers, the table's sector/industry columns | ticker yes |
| `stocks[].close[]` | one close per session (adjusted for corporate actions, D-8); no gap after the first price | yes |
| `stocks[].open/high/low[]` | candles in the stock window; without them a close line | no |
| `stocks[].tradedValue[]` | the exchange's value traded: Net ÷ value, Corr., two accumulation filters | no, but needed for those |
| `activity[]`: `ticker, broker, investorType D/F, clientType I/R/null, netLots[], avgPrice[]` | one record per broker-side (broker × investor type) per stock: net lots per session and the price of the net side | yes |
| `meta.priceAsOf, brokerAsOf, dataVersion, source` | the header's pills | recommended |

The page computes everything else itself (`compute()`, line 1352): each broker-side's inventory from 0 at the period's
start (D-1), its average cost, unrealized and realized P&L at the close, underwater/in profit, behaviour (add or sell on
dip or rally), group aggregates, the scatter, the inventory chart, the 10-session matrix.

## 2. Where each field is in EDGE

| Contract field | EDGE source | State on dev (2026-12-05) | Verdict |
|---|---|---|---|
| `sessions` | dates of `Price_Stock_Indonesia_IDX` (the market calendar), or `Equity_Market_Schedule` | 278 sessions since 2025-10-13; the last 250: 2025-11-20 to 2026-12-04 | **available** |
| `stocks[].ticker/name` | `IDX_Stock_Universe` (`Ticker`, `Company Name`) | 951 securities | **available** |
| `stocks[].sector/industry` | `IDX_Stock_Universe` (`Sector`, `Industry`; also `Feature_01_Stock_Daily`) | 110 of 951 'Undefined' (warrants, funds and the like) | **available** (current classification, not point in time) |
| `stocks[].close/open/high/low` | `Price_Stock_Indonesia_IDX` (daily OHLC, `is_final`) | 945 tickers, 226,069 rows in the window | **available**; adjusted after a split once the history is pulled again (UPDATE_TABLE.md part C) |
| `stocks[].tradedValue` | Σ broker buy value per stock and day: `Feature_03_Stock_Broker_Daily.total_buy_value` (per board) or Σ `IDX_Broker_Summary."Buy Value"` | same dates as the broker data (below) | **available** from the broker data (every trade has a buyer); no exchange value in the price table (it has `volume` only) |
| `activity[].ticker/broker/investorType` | `Feature_05_Foreign_Domestic_Broker_Detail` (`ticker, trade_date, broker, investor_type, market_board`; PK leads with `ticker`) = `IDX_Broker_Summary` | 46.5 M rows since 2016-01-04; in the window 125-149 broker-sides per large stock (BBCA 149, BBRI 146, TLKM 143, GOTO 141, ZATA 102) | **available** (investor type = the client's Foreign/Domestic, not the broker's domicile) |
| `activity[].netLots` | `net_lots` = buy − sell lots | no odd-lot fractions in the sample | **available** |
| `activity[].avgPrice` (price of the net side) | from the same row: buy value ÷ (buy lots × 100) on a net-buy day, sell value ÷ (sell lots × 100) on a net-sell day (or `IDX_Broker_Summary."Avg Buy"/"Avg Sell"`) | derived | **available** (derived; the prototype's spec §1.3 to confirm) |
| `activity[].clientType` I/R | `IDX_Broker_Profile.broker_classification`: per broker (not per broker-side), four classes: Institutional-heavy 25, Retail-heavy 19, Mixed 23, Niche 45; every broker of the data has a profile | **partial**: a mapping is needed (D-3) |
| `meta` | load metadata (price and broker as-of dates) | — | **available** |

## 3. Gaps and facts the page must face

1. **Broker data stops at 2026-11-09.** `IDX_Broker_Summary` and Feature 05 have no row for the 19 sessions from
   2026-11-10 to 2026-12-04; prices run to 2026-12-04. A Stockbit broker round (`UPDATE_TABLE.md`, with a token the
   user gives) fills them. Until then the page would show broker figures as of 9 Nov against today's close, or end its
   sessions on the broker date (D-6).
2. **Size.** A stock has about 100-150 broker-sides over 250 sessions (≈ 15-21 thousand rows each); 945 stocks are far
   beyond what one page can download (the prototype's 43 stocks are about 2.6 MB of JSON). The prototype's main table
   recomputes every stock for every filter in the browser. Real data needs the publisher or a worker to compute the
   per-stock and per-broker-side figures for each preset period, and a per-stock file for the stock window (D-5).
3. **Opening inventory (D-1).** The prototype starts every broker-side at 0 lots on the period's first day. EDGE has
   broker data back to 2016, so a longer look-back is possible, but a broker's true holding is unknown either way.
4. **Corporate actions (D-8).** In the window: 7 splits, 9 bonus shares, 27 rights issues. Broker prices are as traded,
   the price table is adjusted after a re-pull: around such a date the average cost and the close are on different
   bases unless the broker side is adjusted (the publisher already measures the broker basis, EXEC-BACKTEST-REVAMP P9).
5. **Market boards.** Regular, Nego and Tunai are separate rows. Nego blocks can be large; the page's lots and prices
   would mix them unless only Regular is taken (D-2).
6. **Client type (D-3).** EDGE's classification is per broker and has four classes; the prototype filters I/R/null per
   broker-side.
7. **Undefined sectors.** 110 of 951 securities have no sector; the page lists stocks only (D-4: common stocks only?).

## 4. Decisions needed (asked in EXEC.md, EXEC-BROKER-PNL)

D-1 opening inventory · D-2 boards · D-3 client type · D-4 universe · D-5 where the figures are computed and the
periods offered · D-6 the broker date against the price date · D-8 corporate actions · plus the plans that hold the tab
and whether it starts in the lab (beta only), as Sector Analysis and Corporate Actions did.
