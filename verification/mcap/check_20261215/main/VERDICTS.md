# EXEC-MCAP check round 2026-12-15: the main agent's validation of every finding

The user's order (2026-12-15): five sub-agents (Sonnet 5.5, effort high) checked what EXEC-MCAP shipped and wrote
`../A.json` ... `../E.json`; the main agent read every finding as written (key: run `agents_20261215-mcap` plus the finding id; journals in `../`),
reproduced or checked it, and marked it CONFIRMED, REJECTED or NEEDS_USER. Fixes: ERRORS_AND_SOLUTIONS.md M717-M727;
the ledger rows `agents_20261215-mcap/<id>` (RECHECK.md). Every fix is tested by its author only.

| Finding | Verdict | How it was checked | Fix / where it went |
|---|---|---|---|
| A-01 wrong share-count period kept (10-50 %, exactly 50 %) | CONFIRMED | the rule read (`m3_history_job.py` `share_spikes`: strict > 50 %); dry runs with the new rule `a01_dryrun.log` (29 stocks) and `a01_fulldry.log` (862): 5,574 stored values of 47 stocks would empty | M724: the job's rule (runs up to 4 ends, two tolerances, today's count closes the series) and its tests; the stored data waits for MC18 |
| A-02 `attach_market_values` raises on malformed values | CONFIRMED | the agent's cases rerun as a test: 8 checks fail on the old code, pass on the new | M725 |
| A-03 "DOSS has no TradingView share count" is wrong | CONFIRMED | `b_probe.log`: DOSS market cap 215,625,000,000 on 2026-12-14 only; 30 stocks have their first market cap that day | M722 (documents, catalog `20261215_002`, EXEC note) |
| A-04 sandbox suite not in CI | CONFIRMED | the guard rewritten to compare selected files: it then named exactly the 60 sandbox files; the suite run locally (`sandbox_suite.log`) | M726 (guard, CI job) |
| A-05 BPFI dip at its 2022-01-31 bonus | REJECTED | a price anomaly of the source bar (TradingView 623.33 that day), not the market-cap rule; the cap follows close x shares as designed | a price correction is UPDATE_TABLE.md part C if the user asks |
| B-01 SECTOR_FORMULAS.md source list says traded value | CONFIRMED | lines 13-15 read; the same mechanism found in sections 3, 6, 7, 8.8, 9 and the contract (= C-02) | M722 |
| B-02 Consumer Electronics will get a line from 2026-12-15 | NEEDS_USER | `b_probe.log` (CE weight 2026-12-14); the page's `carryLevels` makes earlier periods "—" | MC19 (the data follows MC15 A's rule) |
| B-03 catalog weight_basis names adv20_value | CONFIRMED | `b_probe.log` cat_text | M722, migration `20261215_002` (applied, read back) |
| C-01 stamps miss stock_market_cap and market_cap | CONFIRMED | the code read; on dev the closure of the Broker P&L list holds two more functions (`c01_probe.log`) | M717 (`fnstamp.py` in four modules, `FP_PRICE_SQL`) |
| C-02 SECTOR_FORMULAS.md / CONTRACT.md stale texts | CONFIRMED | as B-01; BBCA 25 Nov recomputed (`docs_probe.log`) | M722 |
| C-03 808 of 820 sized stocks drawn | CONFIRMED (document) + NEEDS_USER (design) | `overview.py` `DAY_SQL` reads Feature 01 | M723 (document); MC20 |
| C-04 MPRO 34 % of Properties | REJECTED | a consequence of the full-market-cap weights the user chose (MC2 "2A"; free float not offered), not a defect | none |
| D-01 same sid retires the snapshot in use | CONFIRMED | D's repro: 500 on every run after the swap; after the fix a new sid and 200 | M718 |
| D-02 invalid optional mcap stalls the refresh | CONFIRMED | D's repro; the test serves the newer publication with cap unavailable | M719 |
| D-03 cap fields disagree with the filter | CONFIRMED | `D_probe`; the smoke reproduces it and fails on the old code | M720 |
| D-04 live page still says market cap not approved | NEEDS_USER | only a move of `live` changes the live page | MC21 |
| D-05 bucket bounds at exact equality | REJECTED | the bounds are MC7's; the labels state the test (">200T"); `ge` is not a card operator; no stock sits on a bound | none |
| D-06 0.0005T reads 0.00T, "1000B" | CONFIRMED | unit tests on other values | M721 |
| E-01 typed order changes the range | CONFIRMED (same mechanism as D-03) | the smoke covers both directions | M720 |
| E-02 Pair matrix list cut 4 px at 390 | CONFIRMED, outside the scope (not EXEC-MCAP) | the same on the traded-value basis | M727, PLAN.md SECTOR-WINDOWS-390 |
| E-03 disabled reason only in a tooltip | NEEDS_USER | the state needs a day file without `value_20d` (none since the 06:01 WIB run); the class (Screener quick filters too) is a design rule | MC22 (a) |
| E-04 several names for market cap; "mkt" finds nothing | CONFIRMED (search) + NEEDS_USER (wording) | the picker searched the label and a copy of it, not the header | search: the header is the column's `short` (M720); wording MC22 (b) |
| E-05 Screener number format vs shared rp() | NEEDS_USER | the Screener's Avg value column uses the same local style | MC22 (c) |
