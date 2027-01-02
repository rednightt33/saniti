# When is this install "working"? Written before it, 2027-01-02 14:25 UTC

What is installed: EXEC UD1179 (the stop and the target of an open paper trade moved at their badges; Stats with two sides, Original and Adjusted). Commit: the head of `claude/jolly-cerf-y5kej2` that holds this file, on `main`. The lines stand here before the install and are not changed after it; results, a failure
included, go to `RESULT.md` beside it. The form is that of `../stats_install`, by the user's two texts of 2027-01-02 on validation.

## 1. What the change touches

| Part | What changes | Who else uses it | Can they feel it? |
|---|---|---|---|
| Postgres | two new tables, `edge_bff.strategy_moves` and `edge_bff.strategy_rule_trades`, empty at first; a row each time a person moves a trade | the live site shares the database and runs older code | No: nothing older names them, and no row of another table changes. The migration takes a short lock on `strategy_trades` for its foreign keys (`lock_timeout` 5 s) |
| `edge-bff` on the beta (from `main`) | `app/strategy.py`: `POST /levels`; each open trade that was moved is asked once under every pair of its levels; `/stats` answers both sides; the page `strategy_monitor` | the process serves every page of the beta; its loop writes Paper trades and Telegram messages | The process starts anew (seconds). While nobody moves a trade the loop asks, writes and answers what it did before, with two more small reads a trade |
| `strategy-worker`, `asset-indicator-worker`, `ai-trader-engine`, `ai-gateway`, `edge-bff-live`, the locked engines | nothing | | They must show no new deployment |

The order: the migration first, then `main`. The code of before runs on with the tables there; the new code without them answers "not set up" and its loop stands still, so it is never first.

## 2. The baseline

| What | Before | How |
|---|---|---|
| `/state` on the beta | median 44, p95 68 ms, 20.9 KB (407 requests, 12:10 to 13:33 UTC) | Railway's log of requests |
| `/stats`, `/chart`, `/bars` | median 42, 102, 115 ms; p95 69, 636, 338 ms (11, 30, 22 requests) | the same |
| The loop | an exchange every 5 s, no failure since 12:09 UTC | the log of `edge-bff` |
| Memory and processor of `edge-bff` | mean 0.229, most 0.24 GB outside the minute of a restart; 0.040 CPU, most 0.079 | Railway's metrics, 13:18 to 13:51 UTC |
| Trades, signals, settings, the page's own speed | taken right before the install | a read-only snapshot; `../stats_install/bench.mjs` on both builds |

## 3. The criteria

Mandatory: all but those marked (o). Status afterwards: PASS, FAIL, INCONCLUSIVE, NOT TESTED.

| # | Metric | Target and pass condition | Source of the target | Method |
|---|---|---|---|---|
| F1 | The right version runs | the beta runs this commit, SUCCESS; the live site unchanged | AGENTS.md "Deploys" | `/version`, Railway's deployments |
| F2 | The new tables | as the migration says; `edge_bff_runtime` reads, adds and moves on, and deletes nothing | the migration | read back from the live schema |
| F3 | A trade nobody moved is what it was | open trades keep entry, stop, target, emergency and time limit; the trades that were over are the same, field by field | AGENTS.md: a stored signal is never rewritten | snapshot against snapshot |
| F4 | Stats while nothing was moved | for all rows `/stats` is the answer of before: no second side | EXEC UD1179 | the running version's own code on the live rows, against the snapshot |
| F5 | A move by the owner on the beta | one row in each table; the trade's own row unchanged; it holds from the first 5-minute candle after Save; the next exchange asks under both pairs and as the rule alone | EXEC UD1179 | the database and the log, once the owner moves one; until then INCONCLUSIVE |
| F6 | A moved trade ends by the levels that held | its end equals a walk of my own over the published 5-minute candles; Original goes on and ends by the rule | the same | once one has ended; until then INCONCLUSIVE |
| P1 | `/state`, `/stats` on the beta | medians not above 66 and 69 ms, the most of today before | the baseline | Railway's log of requests |
| P2 | The loop | an exchange every 5 s as before, none that fails; the reads of a loop under 10 ms more together | PAGE_PERFORMANCE.md | the log; `EXPLAIN (ANALYZE, BUFFERS)` as `edge_bff_runtime` |
| P3 | The page | opening and choosing a strategy or a trade not slower than the slowest of the old build; a badge dragged draws within 16 ms a step at the median | PAGE_PERFORMANCE.md section 1 | `bench.mjs`, both builds; the browser |
| P4 | Memory of `edge-bff` | the most of 30 minutes not above 0.272 GB, the minute of the restart apart | the baseline of the day | Railway's metrics |
| R1 | Signals and the engines | the signals of the last 56 days the same; no new deployment of another service; both engines answer | nothing of theirs changed | snapshot, Railway |
| R2 | Telegram | no message of the restart, none twice | STRATEGY_FORMULAS.md section 8 | the outbox |
| R3 | Logs | no error or warning of a kind the hours before did not have, the minute of the restart apart | | the logs of `edge-bff` and both engines |
| R4 | The other pages of the beta and the live site | `/ready` of both answers; the page smoke of CI is green | AGENTS.md | `/ready`, CI |
| R5 | CI on the commit | no check red that was green | AGENTS.md "Deploys" | read once, at the end |
| K1 | M2080, M2081, M1914 (one trade that cannot be written costs no other) | still in force | ERRORS | the tests; the live rows |

- **Put back at once** (`edge-bff` to the commit of before): F1, F3 or R1 fails, or the loop stands still. The tables stay: nothing older reads them, and a trade that was moved by then ends by its rule.
- **Not called complete:** any other mandatory line that fails or stands open. F5 and F6 wait for the owner's own move.
