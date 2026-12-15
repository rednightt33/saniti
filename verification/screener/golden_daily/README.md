# Daily answers before and after (EXEC-MULTI-TIMEFRAME F5)

The multi-timeframe work changes the Screener core (`apps/edge-bff/screener/src/core`: the definition's timeframe, the
daily-only rules, the screen's frames) and the worker. A daily screen must answer what it answered before.
`golden.ts` validates and screens every preset (`presets.json`) of a repository with that repository's core
(`validate.ts validateDefinition`, `screen.ts runScreen` quick and exhaustive with explain, and `previewCells` for every
stock: its cells whether or not it matches) on real daily data, the ScreenEnv built as the core's own fixture builds
it (`tests/fixture/engine.ts envOf`: the worker's series path over a SeriesCache and a Calc per ticker), and prints the
answers without timings. Each preset runs as published and with the price and liquidity floors open. It is run once
from `origin/main` and once from the branch, and the two outputs are compared.

Data: `../../backtest/lookahead/export.sh` (px.json, br.json per ticker, IHSG as the index). The broker window is the
last 120 sessions before the last price day, without the brokers' classification. No published metric is loaded, so
the fundamental presets and Ichimoku are refused METRIC_UNAVAILABLE on both sides (bank: INVALID_CONDITION). Run:
`node --experimental-strip-types --no-warnings --import ROOT/apps/backtest-worker/loader/register.mjs golden.ts ROOT out BBRI,BBCA,... > ROOT.json`.
The worker's snapshot (the published cross-section files, the pre-warmed series) is not in this check; the beta's
preset answers before and after the deploy (F6) cover it.

## 2026-12-10

`results_2026-12-10.json`: `origin/main` ddce4204 against the branch at dd6d298a, the twelve stocks of the Backtest's
golden test and IHSG, daily bars to 2026-12-09, broker rows of BBRI, BBCA, GOTO and COCO from 2026-06-22 to 2026-12-08.
26 presets: 14 run (the technical and the Flow ones), 12 refused on both sides as above; 47 rows (3 matches, 44 near) and 840 cells.
**The two outputs are identical byte for byte** (481,517 bytes each).

## 2026-12-14

EXEC-MULTI-TIMEFRAME F5: `ddce4204` against `main` `f31f9da9`, the data of the Backtest's run of that day (daily bars to
2026-12-14, broker window 2026-06-25 to 2026-12-11). 26 presets: 14 run in both modes, 12 refused on both sides
(METRIC_UNAVAILABLE 11, INVALID_CONDITION 1); 126 rows and 1,680 cells. **The two outputs are identical byte for byte**
(514,480 bytes each).
