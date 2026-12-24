# EDGE chart pattern engine (research stage)

EXEC-CHART-PATTERNS F1 (EXEC.md; the user's go 2026-12-14). One pure TypeScript module meant for the Terminal, the
Screener and the Backtest. Wired, at the lab stage, into the Terminal's indicator I68 and the pattern-worker behind the
Pattern Scan page (F3, F4); not into the Backtest yet (F5). How it works, where it runs and how to add a pattern:
`CHART_PATTERNS.md` at the repository root. It lives outside
`backtest/src/core` on purpose while it is being tuned: that folder is hashed into `engine_version`, and a research
engine that changes every round must not move the version of the live Backtest and Screener. It moves next to
`candles.ts` when it is wired (F3), with the tripwire's core baseline recorded then.

| file | what |
|---|---|
| `src/core.ts` | the shared causal replay and life cycle (forming, awaiting, confirmed, reached / failed / expired / ambiguous), the mirror view, duplicates, the result |
| `src/flag.ts` | Bullish Flag, Bearish Flag; the `textbook` mark and the `volumeDriesUp` mark (per type of the profile's `volumeDriesUpMax`) |
| `src/tightflag.ts` | Bullish / Bearish Tight Flag: a pole and one pullback, the breakout line fitted to the pullback's highs; the `textbook` mark = a pause of 7 bars or more |
| `src/pole.ts` | the pole shared by the flags: the search for its start and its fingerprint (steepness, straightness, ADX 7 and 14, the consolidation against it); the start moves back to a lower low within 10 bars before its swing low (where the move began); a second finder (`bandPole`, config `bandPole`): where the swings give no pole, a move with at least 3 closes outside its Bollinger band is one, marked `pole_from_band` and never textbook; with `poleStartFar` the start moves on to the furthest lower low from which the move keeps `minPoleEff` and `maxPoleBars` (gallery S2), and core.ts keeps the candidate on the nearer start beside it (`:near`) |
| `src/base.ts` | Rally-Base-Rally, Drop-Base-Drop, Drop-Base-Rally, Rally-Base-Drop: a leg (a pole), a sideways base, a breakout that goes on or undoes the leg; a continuation base that touches one level twice may be longer and deeper (`base.touch`); `flags.textbook` on the types `base.textbookMinBars` names (a Rally-Base-Drop whose base has 21 bars or more) |
| `src/poles.ts` | `scanPoles`: the pole as an event of its own |
| `src/wave.ts` | Continuation wave (up, down): a pole, a correction of any shape that holds above the pole's start, a close beyond the pole's end; `flags.inside` names the patterns confirmed in the correction |
| `src/sideways.ts` | Sideways channel and its break (Resistance Breakout, Support Breakdown): a box from a swing point, flat (Choppiness Index, close drift), each line touched at least twice, then a close beyond a line; `flags.lowerTimeframe` marks a confirmed box under `sideways.lowerTfBelowBars` bars (potentially a lower timeframe's sideways) |
| `src/reversal.ts` | Double Bottom / Top, Triple Bottom / Top, Inverse Head and Shoulders / Head and Shoulders; the first anchor `lead_in` (CP82) is the start of the leg into the first bottom (the highest high of the `leadInSpan` x first-rise bars before it, at least `leadInMinBars`), for I68 to draw: no rule reads it |
| `src/consolidation.ts` | Triangle (ascending, descending, symmetrical), Rectangle, Falling Wedge, Rising Wedge: two lines through swing points, five-point and four-point forms; the wedge has rules of its own (`config.wedge`, CP195: a breakout above its last high, distances between its points, the last low against the low before it); a shape that breaks either way has an `_up` and a `_down` type |
| `src/cup.ts` | Cup and Handle, Inverted Cup and Handle: two lips at one level, the lowest low between them, a handle; a handle of at least 6 bars and 10% of the cup names a Cup and Handle, a shorter one a Cup Breakout; one signal per bottom and name; the bowl is round (parabola R2 of the closes at least 0.4) and is measured from its rim, the last bar of the left wall at the right lip's level; three names by the handle: Cup Breakout (no handle to speak of), Cup with a Short Handle (6 to 9 bars), Cup and Handle (10 bars or more) |
| `src/pivots.ts` | fixed local extrema (known `scale` bars later; the earliest of equal extremes) and the alternating swing view |
| `src/features.ts` | the indicator series and helpers a fingerprint reads |
| `src/config.ts` | the detection profile: every threshold, validated, hashed. `FLAG_V0` (first guess), `FLAG_V0_LOOSE` (the pilot's wide net), both for every family; `FLAG_V1_CANDIDATE` (round 1's proposal for the flag, not adopted); `minBarMinutes`: the shortest bar a pattern type is reported on (CP68 A, the user 2026-12-18: no tight flag under one hour, `{ bullish_tight_flag: 60, bearish_tight_flag: 60 }`), one rule for every caller; `poleTargetK`: the multiple of a POLE height a target lies beyond the breakout (CP69 B, the user 2026-12-18: 0.8; the detector's `measure` says where its height is a pole: flags, pennants, tight flags, continuation waves, Rally-Base-Rally, Drop-Base-Drop), `targetK` (1) for every other height |
| `src/barlength.ts` | the bar's length read from the keys (`Bars.T`): a date key is a day, an intraday key (`YYYY-MM-DDTHH:MM` or with a space) the most common gap of a date; unreadable keys tell nothing and every type is then reported; fed one key at a time, so the length at bar t reads the keys up to t |
| `src/causal.ts` | `knownBy`: what a scan fixes by bar t, the one definition the causality checks compare |
| `src/outcome.ts` | how a closed pattern ended (CP83): `endKind` (reached; failed or expired after the breakout; `no_breakout` before it) and `endReason` (the engine's reason in plain words, in the pattern's direction), read by I68 and the pattern-worker |
| `src/engine.ts` | entry points: `scanPatterns`, `patternSignals` (the Screener's and the Backtest's view) |
| `src/types.ts` | the result contract (EXEC.md "Output mesin") |
| `tests/engine.test.ts`, `tests/reversal.test.ts`, `tests/consolidation.test.ts`, `tests/cup.test.ts`, `tests/tightflag.test.ts` | formula tests on synthetic series, the mirror tests, the causality probe and its mutation self-test; `tightflag.test.ts` also the tight flags on 5m, 15m, 1h, 4h and 1D keys (CP68 A) |
| `tests/barlength.test.ts` | the bar length from the keys and the profile's `minBarMinutes` |
| `tests/outcome.test.ts` | every reason the engine's files give has its words (read from the files), the kinds, the direction of the words, and ERRORS M959: a pattern that ended before its breakout keeps its last low (wedge, flag, wave, reversal, both directions) |

A new family is one file: a `Detector` (core.ts) written for the side that breaks up; the core runs it on the mirrored
view for the other side, and gives it the timing, the stages, the levels' freezing and the causality checks.

A rule by timeframe is a row of the profile's `minBarMinutes` (pattern type -> the shortest bar in minutes), never a list
in a caller: the engine reads the bar length from the keys it is given, so a caller passes its bars' own keys
(`YYYY-MM-DD`, `YYYY-MM-DDTHH:MM`); without readable keys the rule cannot be applied and every type is reported.
The engine carries no identity of its own (it runs in the browser for I68 and cannot read its files): the identity the
Pattern Scan stores its results by (CP60 B) is derived from this folder by the pattern-worker (CP71 A, the user
2026-12-18: "A ya"; `apps/pattern-worker/src/version.ts` `CHART_PATTERNS_VERSION`: every file of `src/` and the modules
they load at run time, `terminal/src/calc/indicators.ts` today, `cp-` and 16 hex). A change of any file here is another
identity, so the stored results are scanned again; nothing is raised by hand. A result's `engine` holds the profile and
its `configHash`.

Indicator figures (ATR, Bollinger, Keltner, RVOL, EMA, ADX, RSI) come from the Terminal's own formula file
(`terminal/src/calc/indicators.ts` `F`): no second copy of a formula.

Run the tests: `npm test` (Node 22, the backtest-worker's loader). CI: `.github/workflows/backtest-lookahead.yml` job
`chartpatterns`.

The pilot's harness (the price snapshot from Railway, the replay over real bars with a causality probe, the standard
pictures) is `verification/chart_patterns/`; market data and pictures stay out of Git.
