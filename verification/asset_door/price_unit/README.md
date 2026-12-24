# The price unit of the formulas (ERRORS M1130, EXEC-CRYPTO-PAGES T0)

What was checked on 2026-12-24 for the change that makes every tolerance on a price follow the bar's price unit
(`apps/edge-bff/terminal/src/calc/indicators.ts` `unitOf`).

| Check | Where | Result |
| --- | --- | --- |
| Every registry indicator answers the same in two price units | `apps/edge-bff/terminal/tests/calc/price_unit.test.ts` (runs on every push) | passes; the formulas before the fix fail on 22 of 67 indicators (74 outputs) |
| The formulas before and after, value by value | `old_against_new.ts`, `result_20261224.json` | 8,560 runs, 68.9 million values: 0 differ on the 8 IDX fixtures and the 5 made-up series of 1 and more, on BTC and on ZIL |
| The same market in rupiah and quoted just below 1 | a run of the same kind, not kept | equal on 7 fixtures and BTC, except GOTO: I58 on 24 candles, I64 on 10 (August and September 2026) |

- `old_against_new.ts` says how to run it again; it needs the source of the commit before the fix beside the new one.
- The series: `idx:` the parity fixtures of `tests/calc/fixtures` (real IDX prices); `syn:` made-up series of 1 and more
  (flat stretches at 50 and at 1, prices 1 to 9, adjusted decimals, thirds); `sub1:` the same kind below 1, where the
  tolerance is now smaller and a difference is expected and counted; `coin:` Binance candles (not in the repository).
- Every indicator runs at its registry defaults, with each option of each list parameter, and with each number at a
  third of its default.
- Not covered by a check: an IDX price below 1 in a back-adjusted history (none in the fixtures).
