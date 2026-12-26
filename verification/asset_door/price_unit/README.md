# The price unit of the formulas (ERRORS M1130, EXEC-CRYPTO-PAGES T0)

What was checked on 2026-12-24 for the change that makes every tolerance on a price follow the bar's price unit
(`apps/edge-bff/terminal/src/calc/indicators.ts` `unitOf`).

| Check | Where | Result |
| --- | --- | --- |
| Every registry indicator answers the same in two price units | `apps/edge-bff/terminal/tests/calc/price_unit.test.ts` (runs on every push) | passes; the formulas before the fix fail on 22 of 67 indicators (74 outputs) |
| The formulas before and after, value by value | `old_against_new.ts`, `result_20261224.json` | 8,560 runs, 68.9 million values: 0 differ on the 8 IDX fixtures and the 5 made-up series of 1 and more, on BTC and on ZIL |
| The same market in rupiah and quoted just below 1 | a run of the same kind, not kept | equal on 7 fixtures and BTC, except GOTO: I58 on 24 candles, I64 on 10 (August and September 2026) |
| Prices below 1 in the stock tables (read-only, 2026-12-25, UD704) | `result_20261225.json` | 0 of 1,497,899 final daily rows; 0 of the 1h and 4h bars (7.2 million); the smaller timeframes not counted (statement limit) |
| The 48 bond series of the database, before and after | `old_against_new.ts` with `SERIES=`, `result_20261225.json` | 13 series have a yield below 1; 20,544 runs, 185.2 million values: 1 value differs in 2 outputs (the smoothing band of an SMA of the US 6-month yield on 2021-08-05, with a smoothing length of 4, by 0.0000002); none at the registry defaults |
| Series that touch zero, before and after | the `zero:` series of `old_against_new.ts`, `result_20261225.json` | 3,852 runs, 18.8 million values: nothing differs on the series in whole ticks; on the ones in thousandths and on the series of zeros only the smoothing band of an EMA that decays toward 0 (below 0.0000005) |
| Every tolerance is above 0 at every price | `apps/edge-bff/terminal/tests/calc/price_unit.test.ts` (runs on every push) | passes; with a unit of 0 at a price of 0 it fails |

- `old_against_new.ts` says how to run it again; it needs the source of the commit before the fix beside the new one.
- The series: `idx:` the parity fixtures of `tests/calc/fixtures` (real IDX prices); `syn:` made-up series of 1 and more
  (flat stretches at 50 and at 1, prices 1 to 9, adjusted decimals, thirds); `sub1:` the same kind below 1, where the
  tolerance is now smaller and a difference is expected and counted; `coin:` Binance candles (not in the repository).
- Every indicator runs at its registry defaults, with each option of each list parameter, and with each number at a
  third of its default.
- A price of exactly 0 (2026-12-25): the unit is 1 there, the fixed tolerance. With a unit of 0 the tests that keep a
  division from a zero denominator let 0 / 0 through: found by running made-up series that stand at or cross 0, before
  any deploy (`result_20261225.json`, `before_the_zero_rule`).
- Not covered by a check: the 5m, 15m and 30m stock bars were not counted for a price below 1 (a stock's daily, 1h and 4h
  prices have none, and the smaller bars are parts of those days). The suite has no test that runs every indicator on
  a series standing at 0 against a reference: the formulas of before are that reference, and they are not in the
  repository (the run is `old_against_new.ts`).
