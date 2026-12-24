# Look-ahead check on real data (EXEC-BACKTEST-REVAMP P6.4)

The CI gate (`.github/workflows/backtest-lookahead.yml`: `apps/backtest-worker/tests/lookahead.test.ts`, `pit.test.ts`,
`flow-grammar.test.ts`, `grammar.test.ts`) runs on synthetic data. This folder runs the same rule on dev's data: a value
on day t may use only data up to t, so every series the Backtest reads is computed on the whole data and on the data
cut at four days t, and every value on a day up to t must be equal. Since the re-check of 2026-11-25
(`wf_c2fe2424-bf4/screener:recheck2/NEW-1`) each series is also cut on days where it changes, the CI gate's rule
(`apps/edge-bff/screener/tests/core/cuts.ts`: a read of the next bar in a sparse series, a flag, a candle, a category,
shows only there); a derived cut's data is built for its series and dropped. The report adds `derived_cuts` (how many
such cuts were read) and `unchanged` (the series that never change after the first cut on that stock: the check cannot
see a read of a later bar in them; not a leak). On the gate's synthetic AAAA and BBBB exported this way, with every
candle shifted one bar ahead: 4 of 20 caught on the four days, 18 with the derived cuts (the other two fire on neither
at their defaults, `unchanged`).

1. `export.sh TICKER FROM TO OUTDIR`: the ticker's daily prices (`Price_Stock_Indonesia_IDX`, timeframe Daily) and broker
   rows (`IDX_Broker_Summary`, year by year) through the pgweb service's HTTP API (read-only role). `PGWEB_HOST` and
   `PGWEB_AUTH` come from the environment (the pgweb service's variables on Railway) and are never written.
2. `real_data.ts DIR...` (from this folder, with the worker's loader): the 53 indicators at their defaults, the
   price-action types, the 20 candles, four grammar tests, the clean Flow indicators at their defaults and the eight
   point-in-time ones (anchor 60 sessions after the first broker day). It prints a JSON report and exits 1 on a leak.

## 2026-11-15

`results_2026-11-15.json`: BBRI (large bank), GOTO (technology, listed 2022), COCO (small, a rights issue on
2026-07-09), ALKA (thinly traded), 2023-01-02 to 2026-11-13, 889 to 920 bars and 14,380 to 89,483 broker rows each:
168 series per stock (76 indicator outputs, 8 price action, 20 candles, 4 grammar tests, 44 Flow A-C series, 16
point-in-time series), **0 leaks**. The 10 refusals per stock are the `sell` lines of the Flow indicators whose default
side is buy (the line is drawn only with side sell or both), as expected.

## With the broker basis (2026-11-16, EXEC-BACKTEST-REVAMP P9)

`../basis/basis_from_export.py out/BBRI out/GOTO out/COCO out/ALKA` writes each ticker's `basis.json` (the publisher's
rule on the exported rows and the ticker's actions); `real_data.ts` then puts the lots on the price basis, keeps the
basis whole at every cut, and reports the sessions still off the price basis with and without the factors.
`results_2026-11-16.json`: 168 series each, 0 leaks on the four; COCO 799 sessions off without the factors, 0 with
them (rights issues 2025-10-09 factor 2.7097 and 2026-07-09 factor 1.7429); BBRI, GOTO, ALKA 0. Actions before the
export's first date read as unresolved (no sessions measured) and mask only the windows across them.

## 2026-11-23 (EXEC-PINE-INDICATORS, before the beta release of the seven lab indicators)

`results_2026-11-23.json`: BBRI, BBCA, GOTO, COCO, 2023-01-02 to 2026-11-23 (895 to 926 bars, 24,509 to 89,483 broker
rows), with the broker basis: 214 series per stock (122 indicator outputs, among them every output of the lab
indicators I54 to I60 through the worker's '@edge-lab' registration, 8 price action, 20 candles, 4 grammar tests, 44 Flow
A-C, 16 point-in-time), **0 leaks** on the four. The 10 refusals per stock are the same as on 2026-11-16 (the eight
`sell` lines of buy-side Flow indicators and FL34's two metrics). COCO 799 sessions off the price basis without the
factors, 0 with them; the other three 0.

## 2026-11-25 (EXEC-PRICE-DISTORTION and EXEC-SENSITIVITY-FLAGS, before their release)

`results_2026-11-25.json`: BBRI, BBCA, GOTO, COCO, 2023-01-02 to 2026-11-25 (897 to 928 bars, 24,509 to 89,483 broker
rows), with the broker basis from the publisher's rule as changed by EXEC-PRICE-DISTORTION (`price_check_side`; COCO's
two rights issues read `adjusted`, as before), on the branch head where every Flow value is kept and only marked
(`basis.ts basisDistorted`): 214 series per stock, **0 leaks** on the four. The 10 refusals per stock are the same as on
2026-11-23. COCO 799 sessions off the price basis without the factors, 0 with them; the other three 0.

## 2026-11-25, the release head (after re-check round 1, UD52 and UD55)

`results_2026-11-25_release.json`: the same four stocks and dates, on the head that goes to the beta: the R3 rule (a
point-in-time or window value on a bar before an action's `decided` date reads the traded lots, `grammar.ts`
pointInTime, `pit/series.ts`), the publisher's closes either side of the ex date (`basis_from_export.py` passes them as
`sides`, as `BASIS_SIDES_SQL` reads them), the cuts derived where each series changes (`derived_cuts` 305 to 356 per
stock) and the history class per setting (UD52) with the effective window (UD55): 214 series per stock, **0 leaks** on
the four. The 10 refusals per stock are the same as on 2026-11-23; `unchanged` 2 (GOTO 5). COCO's two rights issues read
`terms` and `adjusted` (factors 2.7097, 1.7429); COCO 799 sessions off the price basis without the factors, 0 with them;
the other three 0.

## 2026-11-26, after re-check round 2 (M566)

`results_2026-11-26_round2.json`: the same four stocks and dates on the head with round 2's fixes (a trade's flags on
the stock's own bar, B2-1; the windows measured on breaks of every size the data holds, H2-1; the side read as the
publisher wrote it, P2-2): 214 series per stock, **0 leaks** on the four; the 10 refusals per stock as before. The
fixes change marks and flags only, never a value, so the series equal those of `results_2026-11-25_release.json`.

## 2026-11-26, the release head of I54-I60 (after re-check round 3, M568)

`results_2026-11-26_release.json`: the same four stocks and dates on the head that releases the seven Pine indicators
(their formulas now in `terminal/src/calc/indicators.ts`, read by the public registry, no longer through '@edge-lab') and
carries round 3's fixes (the windows measured on every split size the data holds, raised by 5 %): 214 series per stock,
**0 leaks** on the four; the 10 refusals per stock as before; COCO 799 sessions off the price basis without the factors,
0 with them. The move changes where the formulas live, not what they compute: the report is identical to
`results_2026-11-26_round2.json`, which read them through '@edge-lab'.

## 2026-12-10, intraday (EXEC-MULTI-TIMEFRAME F5)

`real_intraday.ts OUT` (the CI gate's intraday tests, `lookahead.test.ts` "EXEC-MULTI-TIMEFRAME", on real bars whose
hours are the exchange's): `export_intraday.py TICKER OUTDIR TF:FROM ...` writes each timeframe's bars as `i_<tf>.json`
with the publisher's bar keys (the open time on the WIB clock), month by month, read-only like `export.sh`; IHSG is
exported the same way (the market calendar). For a 1h run (4h and daily conditions), a 15m run (1h, 4h, daily) and a 5m
run (15m, 1h, daily) on each stock:

1. timing against the real hours, not the engine's rule: for every bar t and every frame (each higher timeframe, the
   daily bars, the broker data) the frame bar the engine reads must be complete by t's close (an intraday or daily bar
   when the last base bar inside it has closed, on the union of IHSG's and the stock's bars; broker rows from the next
   session, decision 2A). A bar read later than it could be is counted as a lag;
2. values: ten conditions (own RSI cross, breakout, z-score; RSI on each higher timeframe; a 4h or 1h window test; a
   daily SMA test; Flow fnet; a grammar FL11 event; FL45 point in time) on the whole data and on the data known by t's
   close, four fixed cuts and the cuts where a series changes (`cuts.ts`); a refusal on a short cut counts only when the
   whole data refuses it too with its last bar at t (the engine's `last`);
3. the run as a whole (single and a portfolio of the four, ranked by foreign net flow and by RSI) on the whole data and
   cut at a session's end, compared as JSON.

Self-tests must be caught on every stock: a daily bar read from its session's first bar, broker rows read at their
session's end, a higher bar read at its open (timing), the daily condition read early and the broker condition read at
the session's end (values). `intraday_cost.ts OUT` measures the time, memory and result size of real intraday runs.

`results_2026-12-10_intraday.json`: BBRI, BBCA, GOTO, COCO and IHSG; 1h from 2025-06-02 (2,212 to 2,529 bars), 15m from
2025-11-03 (5,046 to 5,913), 5m from 2026-07-13 (6,836 to 6,847), daily and broker rows from 2024-01-02. **0 problems**:
no frame bar read before it is complete (12 runs, 3 or 4 frames each), no value differing on 493 cuts, no whole run
differing on 7 to 15 sessions each (1,328 trades over the 12 runs), every self-test caught. GOTO's close was Rp 50 on
every 5m bar from 2026-07-13 to 2026-09-11, so its 60-bar z-score has no value on the four cuts up to then: refused on the
cut and on the whole data with its last bar there (`refused_on_cut`), not a look-ahead. FL45 never changes after the
first cut on COCO (1h) and on BBCA, GOTO and COCO (15m) (`unchanged`; the CI gate covers it).

Lags (conservative, never early): the engine holds a higher bar to its nominal close (its open plus its length, cut at
the session's end), while the exchange pauses at 12:00 (11:30 on Friday) and holds a pre-closing auction from 15:50. So a
morning 4h bar, complete at 12:00, is read from the first afternoon bar instead of the last morning one (1h run: on the
11:00 bar of 295 to 322 sessions, the days without IHSG's 12:00 bar; 15m run: 11:45, and 11:15 on Fridays); a Friday
morning 1h bar the same (15m and 5m runs); on a 5m run the 15:45 15m and 1h bars, complete at 15:50, are read from the
16:00 bar. Always one frame bar. Daily bars and broker data: no lag.

`cost_2026-12-10_intraday.json` (one process, no worker load): a single stock on 5m (5,921 bars, a 1h and a daily
condition, 1,000 Monte Carlo paths) runs in 85 ms plus 51 ms for the result, heap 62 MB, result 0.66 MB of JSON (72 KB
gzip); a portfolio of 12 on 5m 471 ms plus 97 ms, heap 125 MB, 1.34 MB (330 KB gzip); a portfolio of 4 on 1h over 18
months 74 ms plus 45 ms, 0.46 MB (114 KB gzip). The result limit on dev is 32 MiB (BACKTEST_MAX_RESULT_BYTES).

## 2026-12-17, the release head of EXEC-TERMINAL-ALERTS M1 (smoothing lines, I61 confirmed swings)

`results_2026-12-17_alerts.json`: BBRI, BBCA, GOTO, COCO, 2023-01-02 to 2026-12-16 (912 to 943 bars, 25,689 to 91,882
broker rows), with the broker basis, on the head that adds the smoothing lines of SMA, EMA, RSI, CCI and OBV (UD338
"Option B prime") and I61's confirmed swings (1A): 347 series per stock (242 indicator outputs, the 17 new ones among
them, 8 price action, 20 candles, 4 grammar tests, 57 Flow A-C, 16 point-in-time), **0 leaks** on the four. The 118
refusals per stock are the same on `main` `6c739f7` run on the same export (BBRI compared: no refusal only on either
side): Flow outputs drawn only with an option the default leaves off, added since 2026-11-26 by other executions. COCO
799 sessions off the price basis without the factors, 0 with them; the other three 0.

## 2026-12-24, the session branch of EXEC-CHART-PATTERNS at `e0c9a7c6` (the heavy checks of the continuation, CP191)

`results_2026-12-24_continuation.json`: BBRI, BBCA, GOTO, COCO, 2023-01-02 to 2026-12-23 (917 to 948 bars, 25,973 to
92,419 broker rows), with the broker basis: 347 series per stock (242 indicator outputs, 8 price action, 20 candles, 4
grammar tests, 57 Flow A-C, 16 point-in-time), **0 leaks** on the four; 118 refusals per stock, as on 2026-12-17; COCO 799
sessions off the price basis without the factors, 0 with them; the other three 0. The Backtest reads no chart pattern
output: this check says the branch leaves the Backtest's series as they were, not that the chart patterns are causal. Their
own check on real bars is `verification/chart_patterns/replay.ts --probe` (EXEC.md CP191).
