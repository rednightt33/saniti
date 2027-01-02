# What was measured after the install of 2027-01-02, line by line

The criteria are those of `CRITERIA.md`, written before the install and not changed. Installed on `2ef127356`: `asset-indicator-worker` `34f170a0` (12:05:47 UTC), `edge-bff` `77e50360` (12:09), migration `20270102_140` (11:54), the past of 29 rows (12:14 to 12:20).

| # | Baseline | Target | Actual | Status | Evidence |
|---|---|---|---|---|---|
| F1 The right version runs | `419b0fd9d`, live `f2f7c047d` | this commit, live unchanged | both on `2ef127356`, SUCCESS; live `f2f7c047d` | PASS | `/version`, Railway |
| F2 The new table | none | as the migration says, read only | so; an INSERT as `edge_bff_runtime` refused in the rehearsal | PASS | `migration_job.py` |
| F3 The past of every strategy | 0 | 29 rows; Merah 50, 99, 73, 31; the others as the engine counts | 29; 50, 99, 73, 31; 25 of 25 equal trade by trade to a count asked anew | PASS | `verify_job.py` |
| F4 The figures of Stats | | equal to a count of its own, to 0.01 | 783 figures of 29 rows, none different; Merah +94.02, +82.28, +89.45, +86.58% | PASS | `figures.py` on the answers of the version that runs |
| F5 No trade twice, none left out | | | no row's past goes into Paper; 6 closed Paper trades in the database, 6 in Stats | PASS | the same |
| F6 Thesis | none | the ten `rp_`, ways out as the rule | those ten; ten of ten as the rule in the database | PASS | `verify_job.py` |
| F7 The owner's road on the beta | | every request 200 or 304 | the owner opened it at 13:07: page, Stats of eleven strategies (median 42 ms, most 69), one Thesis (20 ms), 407 looks at the state, all 200 or 304; "sudah alright" | PASS | Railway's log of requests |
| P1 The engine's answer, `/v1/setups` | median 175, most 229 ms | median not above 229 | 152 questions in ten minutes of 13:06 to 13:15 while no AI counted: median 127, p95 1,107 ms (887 ms in the minute after the close of 13:15). Before that three snapshots of 20 questions: 232 (two AIs at work), 206, 267 (over the close of 13:00) | PASS | `snap_job.py`, `ab_job.py` |
| P2 The worker's other answers | s0 | each median not above the most of before | medians in the same ten minutes: sheet 24 and 44 ms, map 52, unusual 19, price 53, candles 18; a file 3.7 to 5.0 s (before 3.6, most 4.6) | PASS | `snap_job.py` |
| P3 The page | opens 362 ms, a strategy 18.1 (most 22.1), a sort 27.1 | not slower; a view 100 ms, new figures 250 ms | 360 ms, 18.1 ms, 26.2 ms; Thesis 39 ms (most 41) the first time and 24 after, Stats 29 (most 31) | PASS | `bench.mjs`, both builds in turn |
| P4 `/state`, `/chart`, `/bars` on the beta | medians 37 to 66, 110 to 180, 82 to 100 ms | within the day's range | `/state` median 44, p95 68 ms (407 requests); `/chart` 102 and 636 (30); `/bars` 115 and 338 (22), 15 and 9 ms over the day's range, with answers a third larger than before (69.9 KB for 50.8) | PASS, `/bars` FAIL (optional) | Railway's log of requests |
| P5 Memory and processor | most: `edge-bff` 0.272 GB, worker 0.881 GB and 1.248 CPU, `ai-trader-engine` 0.134, Postgres 0.790 | not above | 13:18 to 13:51, without this check's own jobs: `edge-bff` 0.24 GB, the worker 0.626 GB and 1.002 CPU, `ai-trader-engine` 0.116 GB; Postgres 1.97 GB until the cache was dropped at 13:45, 0.35 after it | PASS, Postgres by its second reading | Railway's metrics |
| P6 Reading one strategy's statistics | | under 10 ms in the database | 0.12 ms, by the key; 19 ms with a connection of its own | PASS | `EXPLAIN (ANALYZE, BUFFERS)` as `edge_bff_runtime` |
| R1 Signals of 56 days | 162 | the same | 162, each with its price and ATR, in three snapshots | PASS | `snap_job.py` |
| R2 The past of 25 rows | 950 trades | the same | 950, all equal | PASS | the same |
| R3 Rows | 25, none unjudged | within 10 minutes | 25 after 2 minutes 15 seconds | PASS | `k1_job.py` |
| R4 Paper | s0 | unchanged | trades that were over, strategies and settings unchanged; no trade was open | PASS | snapshots |
| R5 The AI traders | s0 | the same | coins, catalogue, a file of the past and the readings of a moment equal; two AIs called, points and strategies counted, alarms rang at 12; no error | PASS | snapshots, `ai-trader-engine`'s log |
| R6 Nobody else deployed | | | of 52 services only those two; the live site's `/ready` 200; Merah's candle goes on | PASS | Railway |
| R7 No false alarm in Telegram | | | none told as stopped | PASS | `strategy_engine` |
| R8 Logs | 12 kinds the day before | no new kind | 12:09 to 12:40: no error and no warning in seven services; in the two minutes of the restart `strategy_rule_unread` 330 times (335 at the restart of 07:31) | PASS | `errs.py` |
| R9 CI | "Record statuses" red already (records of another session) | nothing red that was green | Backend tests, image builds, look-ahead gate, page smoke, generated files green; "Record statuses" red as before (M2077 to M2079 of another session) | PASS | GitHub |
| K1 M2080 | 17 trades for 26 | STARTING, then all of it | 12:06:14 `404 STARTING`, 12:07:08 26 trades since December 2024 | PASS | `k1_job.py` |
| K2 M2051 to M2062 | in force | in force | 79 tests of the worker, 65 of the service; `contracts`, spans and marks as before in the snapshots | PASS | tests |
| K3 M1158, generated files | | as their scripts write them | green on the commit | PASS | GitHub |

## What looked wrong and was followed to its cause

- **The engine answered more slowly in the first snapshot after the install** (12:24: median 232 ms, over the target). Two engines on one machine, asked in turn: the code of before 44 ms, the code of now 48; asked at once twelve times, the same answer on all 25 rows. What was different was the moment: `claude-9` and `claude-2` were called at 12:21 and
  12:38 and had their rules counted on the same worker until 12:54 (`points_counted`, `counted` in the engine's log), and every job of this check counted there too. A count is a process of its own and takes a processor; the baseline was measured while nobody counted. That was so before this install.
- **Postgres stands at 2 GB since 12:02:** the evening run of `terminal-publisher` (12:01 to 12:03) filled the page cache, before the worker and the page were installed. The cache was dropped by itself at 13:45 UTC.
- **Two requests of Broker P&L were refused at 12:15** (`broker_pnl_not_ready`): its service had gone to sleep at 12:07 and needed eight seconds to read its files. Older than this install, and not of it.
- **Nine requests for a file of the AI Screener that is not there any more** (`parts-1357806f.js`, 12:09): a tab opened in the morning on the build of `0950e8ac6`; the builds of `2d618cef4`, `419b0fd9d` and `2ef127356` all have `parts-c8eab369.js`. ERRORS M479, open.
- **One minute of `edge-bff` at 0.39 GB (12:09):** the old and the new process side by side during the change.

## Limits

- The page on the beta was not opened by the agent: its tabs were tried on the same commit with made-up answers, and the server's side on the live rows; the owner opened it.
- How long `/v1/setups` takes in the minute after a close was not measured before the install, so 0.9 s there has nothing beside it. Nobody waits for it: the page reads edge-bff's memory.
- A new signal went its whole way on this version: Long terjebak on ETH at 13:00, on Paper at 13:05 with its stop and target.
- Since 13:32 the beta runs `4c4b09c7b` of another session, which holds this work.
- Nobody but the author tested the feature and its fixes (RECHECK.md: `feature/UD1177`, `errors/M2080`, `errors/M2081`).
- Merah's past is KuCoin's candles up to 21 December 2026, as the document it comes from; between that day and the first day of Paper nothing is counted.

**Verdict:** implemented, deployed, and validated against every mandatory line. Open: a check by somebody other than its author.
