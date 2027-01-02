# What the install of 2027-01-02 15:10 UTC gave, line by line (CRITERIA.md was not changed after it)

`edge-bff` `b14ea3b5` on `9d51a15e5`; at 15:16 UTC another session's `b20a823a` on `90e0c858c` took its place, with this work in it and `app/strategy.py` the same to the byte. Read until 15:50 UTC.

| # | Baseline | Target | Actual | Status | Evidence |
|---|---|---|---|---|---|
| F1 | beta `644072a80`, live `f2f7c047d` | this commit on the beta, the live site unchanged | `9d51a15e5` at 15:10, live the same | PASS | `/version`, Railway |
| F2 | none | the two tables; read, add, change, no delete | as the migration says; DELETE and TRUNCATE refused | PASS | `check_job.py`; the rehearsal |
| F3 | 6 trades over, 1 open, 7 signals | the same, field by field | the same after 9 and after 46 minutes, also once the owner had moved trade 7 twice: its own row was not touched | PASS | `compare.py` |
| F4 | 29 rows | `/stats` as before | 29 of 29 the same, none with a second side | PASS | the running version's code on the live rows |
| F5 | | the owner's move held from the next candle | saved 15:27:06, holds from 15:30: stop 1,547.64 to 1,551.21, $75.00 to $86.47 at the stop; the engine is asked under both and as the rule alone; put back at 15:32:39, from 15:35 | PASS | `moved_job.py` |
| F6 | | a moved trade ends by the levels that held | not seen yet: the owner's trade is open, and by its rule again. In its place 460 made-up trades on the real candles of December, asked of both running engines: 460 end as a walk of my own ends them, 204 of them under moved levels | INCONCLUSIVE | `legs_job.py` |
| P1 | `/state` 44 ms, `/stats` 42 ms | medians at most 66 and 69 ms | `/state` 43 ms (102 requests), p95 111 (68 before). `/stats` was not opened in that window; opened by the owner later the same day, on `df5ccf237`: 21 ms (7 requests, most 57) | PASS | Railway's log of requests |
| P2 | reads of a loop 7.5 ms | under 10 ms more, no exchange that fails | 6.7 and 6.1 ms; none failed | PASS | `check_job.py`, the log |
| P3 | opening 379 ms (most 426), a strategy 19.4 (slowest round 19.8), a trade 11.6 | not slower than the slowest of before; a drag at most 16 ms a step | 391 ms (most 429), 19.5, 11.7; a drag 3.5 ms (most 11.9). Opening is 12 ms slower: 4 KB more script | PASS | `bench.mjs`, `bench_trades.mjs`, 20 openings of each build in turn |
| P4 | most 0.272 GB | not above it | most 0.253, mean 0.220 GB, with two restarts in it | PASS | Railway's metrics, 15:12 to 15:43 |
| R1 | | signals the same, no other deployment, both engines answer | so; the newest candle of every coin 15:40 at 15:45 | PASS | `compare.py`, Railway |
| R2 | | no message of the restart, none twice | in four hours one message, the signal of 13:05, sent once; none after 15:10 | PASS | the outbox |
| R3 | | no new kind of error or warning | none of seven services, 15:10 to 15:50 | PASS | the logs |
| R4 | | `/ready` of both sites; the page smoke green | 200 and 200; green on `90e0c858c` | PASS | `/ready`, CI |
| R5 | "Record statuses" red | no check red that was green | images and page smoke green; "Record statuses" red as before (M2077 and M2082 to M2085 of another session); Backend tests, look-ahead gate and generated files were cut off by newer pushes and run on `32ec4e64a`, which holds this commit: not over yet | INCONCLUSIVE | CI |
| K1 | in force | in force | the tests of M1914, M2080 and M2081 pass; 25 rows judged | PASS | tests |

**What came to light after it**
- M2091, found by the owner within minutes: a trade put back where its rule has it was still called "adjusted". No line of the criteria read that word; the check had looked at the chart alone. Mended on the branch.
- M2090, found by another session: the install before this one (UD1177) had hidden a head of the AI traders' positions. The agent had called that failing check "not of this work" without naming the cause. All look checks of that tab pass on the version that runs now.

**SLOP read:** KS-08, KS-10, KS-21, KS-22, KS-23 and KS-24 of `docs/known-slop`; the look check holds the page's sizes (ten, both themes), a finger, and the keyboard.
**Not tested:** the owner's own screen beyond the requests it sent; Merah's engine with a trade a person moved (only the made-up ones); more than one person at once.
**Verdict:** implemented, deployed, not validated in full: F6, R5 and the `/stats` half of P1 are open.
