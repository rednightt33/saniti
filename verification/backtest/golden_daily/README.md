# Daily results before and after (EXEC-MULTI-TIMEFRAME F5)

The multi-timeframe work changes the Backtest core (`apps/edge-bff/backtest/src/core`: the bar keys, the as-of rule,
the per-bar statistics) and the worker. A daily run must give what it gave before, to the byte. `golden.ts` runs a set
of daily requests through the core of a repository as the worker runs it (`apps/backtest-worker/src/run.ts` after
loading: the canonical request, `prepare` and `run` with the worker's grammar, the sensitivity grid's runs, then
`buildResult`: statistics, out-of-sample split, Monte Carlo, the request's hashes) on real daily data, and prints the
results without the run's duration. It is run once from `origin/main` and once from the branch, and the two outputs
are compared.

1. Export the data (read-only, through pgweb's read-only role; the host and credentials are the pgweb service's
   variables on Railway, read into memory, never written): `../lookahead/export.sh TICKER 2024-01-01 2026-12-31 out/TICKER`
   for each stock and IHSG.
2. `git worktree add --detach /tmp/main origin/main`, then from this folder, for ROOT in `/tmp/main` and the branch:
   `node --experimental-strip-types --no-warnings --import ROOT/apps/backtest-worker/loader/register.mjs golden.ts ROOT out BBRI,BBCA,... > ROOT.json`
3. `cmp main.json branch.json`.

The engine's own daily data load (`datafile.ts` decoding the published files) is not in this check; the beta's
before/after run (`../revamp_dev_check.py`, F6) covers it on the published files.

## 2026-12-10

`results_2026-12-10.json`: `origin/main` ddce4204 against the branch at dd6d298a (F0 to F4c), twelve stocks (BBRI, BBCA,
GOTO, COCO, ASII, TLKM, BMRI, ANTM, ADRO, UNVR, ICBP, AMMN) and IHSG, daily bars 2024-01-01 to 2026-12-09, broker rows
of the first four from 2024-01-02. Ten requests: single and portfolio; stops pct, ATR and line; targets pct, R, ATR and
none; trails none, pct, chandelier and line; an exit signal; max holding on and off; out-of-sample 0.3 and 0;
indicator, price-action, candle, Flow, grammar Flow and point-in-time (FL18) conditions; ranks RSI, foreign net flow,
ADX and volume ratio; two Monte Carlo runs (200 and 100 paths) and two sensitivity grids (25 cells each). 489 trades.
**The two outputs are identical byte for byte** (1,860,847 bytes each), the request hashes included. The file keeps
each case's trades, request hash and a hash of its result.

## 2026-12-14

EXEC-MULTI-TIMEFRAME F5 (the user 2026-12-14: "Ok untuk F5 jalankan"): `ddce4204` (before this execution) against `main`
`f31f9da9` (after its deploy and every later change of the core), the same twelve stocks and IHSG, daily bars 2024-01-01
to 2026-12-14, broker rows of BBRI, BBCA, GOTO and COCO (the others with an empty broker file, as `golden.ts` reads one
per ticker). The ten requests, 492 trades. **The two outputs are identical byte for byte** (1,866,218 bytes each). The
data stayed in the session's scratchpad; no results file is kept.
