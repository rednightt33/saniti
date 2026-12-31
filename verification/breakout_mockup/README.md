# The mock-up of Breakout Quality and of Absorption for shares (EXEC-BREAKOUT-ABSORB, UD1098, 2026-12-31)

The Terminal itself in a scratch copy, with three entries more: DV21 (Breakout Quality, coins), FL902 (the same for shares) and FL903 (Absorption, shares). The packed HTML holds market data and stays out of Git.

- `terminal.patch`: what the scratch copy has more, on `d39c972d8`: the rule (`lab/deriv/breakout.ts`), the two of the shares (`lab/shares/breakout.ts`, `absorption.ts`, `more.ts`), hollow badges, a text on a badge and the lines of the broken levels (`signMarks.ts`), the button's hook in `main.ts` (the mock-up's alone).
- `lay.sh`, `coins.mjs`, `pack.mjs`: build it, answer with the published figures of HYPE and BTC, and pack one file that needs no network. `qa.mjs`: use it as a person would (`PART=views|hover|coin|set|phone`).
- `out.mjs`, `count.py`: its figures and the same counted apart (BBRI 114 breakouts and 14 absorbed days, HYPE 1h 493 breakouts: 0 differ). `held.mjs`: how often a breakout held, by its supports.
- Found on the way, for the build: two outputs with the same label are one to `data/plotKey.ts`, so a choice between them draws nothing new until the labels differ.
