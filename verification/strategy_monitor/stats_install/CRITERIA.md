# When is this install "working"? Written before it, 2027-01-02 11:51 UTC

The user, 2027-01-02, with two texts on validation attached ("Feature Success Validation", "System-Wide Impact Discovery and Regression Validation"): "Deploy, after deployed identify succession criterai and jalankan 2 prompt terlampir". The texts ask for the
criteria before the change and not after, so they were written and committed before anything was installed and are not changed afterwards. Results stand in `RESULT.md` beside it, a failure included.
What is installed: EXEC UD1177 (one sentence, Stats, Thesis for the ten of the own research, an empty tab Pine) and ERRORS M2080, M2081. Commit: the head of `claude/jolly-cerf-y5kej2` that holds this file, on `main`.

## 1. What the change touches (read in the code and on Railway, not remembered)

| Part | What changes | Who else uses it | Can they feel it? |
|---|---|---|---|
| `asset-indicator-worker` (uploaded, starts anew) | `src/server.ts`: a count is refused until its coins were read; `src/replay.ts`: tells how a trade ended, when asked | `ai-trader-engine` and `ai-gateway` (sheets, alarms, `/v1/then`, `/v1/past`, `/v1/replay`), `edge-bff` (Setups of the AIs and the own research, charts) | While it starts (4 to 8 minutes before) nothing of theirs is judged. After it: a count or a file asked in those minutes says STARTING, which both know already (`worker.py:39`, retried) |
| the same files in other services | `alert-worker`, `screener-table` import `files.ts`, `live.ts`, `packed.ts`, `contract.ts`, `means.ts` | both sites | No: none of those files changes, and neither service is deployed |
| `edge-bff` on the beta (from `main`) | `app/strategy.py`: routes `/stats` and `/thesis`, two fields in `/state`; `app/strategy_added.py`: `outs` of a setup; the page `strategy_monitor` | the process serves every page of the beta; the loop behind `/state` also writes Paper trades and Telegram messages | The process starts anew (seconds). The loop reads nothing new. `/state` grows by about 2 KB before compression |
| Postgres | one new table, `edge_bff.strategy_past`, under 30 rows; read only when Stats or Thesis is open | the live site shares the database and runs older code | No: nothing older names it. The migration takes no lock on a table in use |
| `strategy-worker` (Merah), `ai-gateway`, `ai-trader-engine`, `edge-bff-live`, the locked engines | nothing | | They must show no new deployment |
| Scheduled work | `postgres-memory-cron` (:15, :45), the publishers, the daily count of the AIs (after 00:00 UTC) | | The jobs of this install declare themselves (`run_job.sh`), so the cache drop waits for them |

## 2. The baseline

| What | Before | How |
|---|---|---|
| `/api/strategy/v1/state` on the beta | median 37, 51, 64, 66 ms; p95 68, 144, 245, 267 ms; 19.5 to 20.2 KB (406 requests of the user on four deployments of today) | Railway's log of requests, `upstreamRqDuration` |
| `/api/strategy/v1/chart`, `/bars` | median 110 to 180 and 82 to 100 ms; p95 168 to 1,163 and 126 to 329 ms (78 and 76 requests) | the same |
| The page, 29 rows, 1440 px, this container, the build of `419b0fd9d` | opens in 362 ms; a strategy chosen 18.1 ms (most 22.1); a sort 27.1 ms; script 111.3 KB, style 30.4 KB compressed; 8.7 MB of memory | `bench.mjs`, both builds one after the other |
| Memory and processor, 07:40 to 11:45 UTC (mean, p95, most) | `edge-bff` 0.230, 0.268, 0.272 GB, 0.037 CPU; `asset-indicator-worker` 0.475, 0.674, 0.881 GB, 0.279, 0.844, 1.248 CPU; `edge-bff-live` 0.148 GB; `ai-trader-engine` 0.126, 0.132, 0.134 GB; Postgres 0.456, 0.787, 0.790 GB | Railway's metrics, every minute |
| The engine's answers, its signals of 56 days, the past of 25 rows, the trades, the settings | the snapshot `s0` taken before the install (section 4 of RESULT.md has its figures) | `snap_job.py` on orc-test-runner, reads only |

Not obtainable: the pages of the beta opened by the agent (they need the owner's login, which is not asked for). What the owner opens is read from Railway's log of requests.

## 3. The criteria

Mandatory: all but those marked (o). Status afterwards: PASS, FAIL, INCONCLUSIVE, NOT TESTED.

| # | Metric | Baseline | Target and pass condition | Source of the target | Method |
|---|---|---|---|---|---|
| **The feature** | | | | | |
| F1 | The right version runs | beta `419b0fd9d`, live `f2f7c047d` | the beta and the worker run this commit, both SUCCESS; the live site unchanged | AGENTS.md "Deploys" | `/version`, Railway's deployments |
| F2 | The new table | none | it stands as the migration says; `edge_bff_runtime` may read it and no more | the migration | read back from the live schema |
| F3 | The past of every strategy is stored | 0 of 29 | 29 rows; Merah 50, 99, 73 and 31 trades; each of the other 25 equal to the engine's own count, trade by trade | HYPEUSDT_STRATEGIES.md 8.1; the engine | the stored rows against a count asked anew |
| F4 | The figures of Stats are right | | for all 29: trades, won, average win and loss, a trade, profit factor and return of the page's own code equal to a count of its own in another language, to 0.01; Merah's return +94.02, +82.28, +89.45, +86.58% | STRATEGY_FORMULAS.md section 10; HYPEUSDT_STRATEGIES.md 8.1 | `report.ts` on the stored trades against Python |
| F5 | No trade twice, none left out | | on every row the past ends before Paper begins; every closed Paper trade of the version is in Stats | UD1177 | the database |
| F6 | Thesis | none | on the ten `rp_` strategies and no other; its stop, target and time are those of the rule that trades in the database, ten of ten | the user: "thesis ini hanya untuk strategy private ya" | the running version's own code on the live rows |
| F7 | The owner's road on the beta: open Setups, choose a strategy, Thesis, Stats, Pine | | every request of the page answered 200 or 304, none 5xx | the feature | Railway's log of requests once the owner opens it; until then INCONCLUSIVE |
| **Speed and cost** | | | | | |
| P1 | The engine's answer to edge-bff (`/v1/setups`, every 5 s) | s0: median 175, most 229 ms | median not above the most of before | the baseline | 20 questions, as before |
| P2 | The other answers of the worker (sheet, map, unusual, price, candles, a file) | s0 | each median not above the most of before | the baseline | 4 to 12 questions each, as before |
| P3 | The page | above | opening and choosing a strategy not slower than the slowest of the old build; a view change at most 100 ms, a new file's figures at most 250 ms | PAGE_PERFORMANCE.md section 1 | `bench.mjs`, both builds |
| P4 | `/state`, `/chart`, `/bars` on the beta | above | median and p95 within the day's range before | the baseline | Railway's log of requests (o: where the owner opens the page) |
| P5 | Memory and processor | above | the most of 30 minutes or more after the start not above the most of before, for `edge-bff`, the worker, Postgres, `ai-trader-engine` | the baseline | Railway's metrics |
| P6 | Reading one strategy's statistics | | under 10 ms in the database, by its key | PAGE_PERFORMANCE.md (250 ms for the whole) | `EXPLAIN (ANALYZE, BUFFERS)` as `edge_bff_runtime` |
| **Nothing else changed** | | | | | |
| R1 | Signals of the last 56 days up to 08:00 UTC, 15 strategies | s0 | the same, each with its price and its ATR | the engine's rule did not change | snapshot against snapshot |
| R2 | The past of the 25 rows up to a month ago | s0 | the same trades, the same results | the same | snapshot against snapshot |
| R3 | Rows of the table | 25 judged, none that cannot be | the same, within 10 minutes of the start | UD1120, UD1170 | the engine |
| R4 | Paper | s0 | trades that were over, the strategies, the settings unchanged; trades that were open keep entry, stop and target | AGENTS.md: a stored signal is never rewritten | the database |
| R5 | The AI traders | s0 | the same coins and the same catalogue; a file of the past and the readings of a moment equal; alarms go on ringing; no new kind of error in `ai-gateway` or `ai-trader-engine` | the worker is theirs too | snapshots, logs |
| R6 | Merah, the live site, the locked engines | | no new deployment of theirs; the live site's `/ready` answers; Merah's candle goes on | AGENTS.md "The live site" | Railway, `/ready`, the database |
| R7 | No false alarm in Telegram | | no "stopped" message left standing; the restart is under the 15 minutes at which one goes out | STRATEGY_FORMULAS.md section 8 | `strategy_engine.stopped_told_at` |
| R8 | Logs | | no error or warning of a kind the day before did not have, the minutes of the restart apart | | the logs of five services |
| R9 | CI on the commit | green on `419b0fd9d`, or red already named | no check red that was green | AGENTS.md "Deploys" | read once, at the end |
| **Errors of before** | | | | | |
| K1 | M2080: a count asked while the worker starts | 17 trades told for 26 | the first answers are STARTING, then the whole past (Short bayar on RAY 26 since December 2024) | ERRORS M2080 | asked from the moment the new worker answers |
| K2 | M2051 to M2062, the fixes of the day before | in force | still in force | ERRORS | the tests of the worker and the service; the live rows |
| K3 | M1158: generated files after a merge | | as the scripts write them | ERRORS M1158 | the tests marked `generated_file` |

- **Put back at once** (the worker to the upload of 07:31 UTC `f99365c7`, `edge-bff` to `419b0fd9d`): F1 or R3 fails, or R1, R4 or R5 shows one wrong line. The table stays: nothing older reads it.
- **Not called complete:** any other mandatory line that fails or stands open, until it is mended and measured again.
