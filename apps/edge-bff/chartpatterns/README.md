# EDGE chart pattern engine (research stage)

EXEC-CHART-PATTERNS F1 (EXEC.md; the user's go 2026-12-14). One pure TypeScript module meant for the Terminal, the
Screener and the Backtest. **Not wired into any page or worker yet; the profiles are uncalibrated.** It lives outside
`backtest/src/core` on purpose while it is being tuned: that folder is hashed into `engine_version`, and a research
engine that changes every round must not move the version of the live Backtest and Screener. It moves next to
`candles.ts` when it is wired (F3), with the tripwire's core baseline recorded then.

| file | what |
|---|---|
| `src/pivots.ts` | fixed local extrema (known `scale` bars later; the earliest of equal extremes) and the alternating swing view |
| `src/config.ts` | the detection profile: every threshold, validated, hashed. `FLAG_V0` (first guess), `FLAG_V0_LOOSE` (the pilot's wide net) |
| `src/engine.ts` | the causal replay; pilot patterns Bullish Flag and Bearish Flag; stages, levels, fingerprint, checks; `flagSignals` for the Screener and the Backtest |
| `src/types.ts` | the result contract (EXEC.md "Output mesin") |
| `tests/engine.test.ts` | formula tests on synthetic series, the mirror test, the causality probe and its self-test |

Indicator figures (ATR, Bollinger, Keltner, RVOL, EMA, ADX, RSI) come from the Terminal's own formula file
(`terminal/src/calc/indicators.ts` `F`): no second copy of a formula.

Run the tests: `npm test` (Node 22, the backtest-worker's loader). CI: `.github/workflows/backtest-lookahead.yml` job
`chartpatterns`.

The pilot's harness (the price snapshot from Railway, the replay over real bars with a causality probe, the standard
pictures) is `verification/chart_patterns/`; market data and pictures stay out of Git.
