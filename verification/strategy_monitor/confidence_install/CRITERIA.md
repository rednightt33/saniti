# When is this install "working"? Written before it, 2027-01-02 17:05 UTC

What is installed: Confidence, a fifth view of Stats (EXEC UD1179, mockup v19, the owner's "Bangun dan pasang"); "A trade" called Expectancy on the whole page; Stats in green and red again. `edge-bff` on the beta alone: the page `strategy_monitor` and nothing of the server; no migration, no engine, no variable. The other pages of the beta share the process, which starts anew.

| # | Metric | Baseline | Pass condition | Method |
|---|---|---|---|---|
| F1 | the right version | beta `d1f9f1f3b` | this commit, SUCCESS; the live site unchanged | `/version` |
| F2 | the page that is served is the one that was built and looked at | the page of `d1f9f1f3b` | the served script holds Confidence and no "A trade" as a name; the style holds no navy | the files of the beta |
| F3 | Paper, signals, settings, Stats of 29 rows | a snapshot before | the same | `../levels_install/check_job.py`, `compare.py` |
| F4 | the ranges on the real trades | none | every row of 29: no broken figure, each range holds its own figure, the range of an expectancy that of EDGE's record but for trades that ended since | `stats_job.py`, `sure_real.test.ts`, done before the install and once after it |
| F5 | as the mockup | mockup v19 | the same parts in the same places, light, dark and phone; the numbers of the ranges a little wider, as told | the pictures side by side |
| F6 | the owner opens Confidence on the beta | none | the requests of the page 200 or 304 | Railway's log; the view itself asks nothing of the server, so what it shows there is the owner's to see |
| P1 | opening the view | the other views 2 to 5 ms | under 60 ms at 31 trades, under 150 ms at 400 | the look check; `bench` of the pictures |
| P2 | `/state` | median 62 ms | at most 69 ms | Railway's log |
| P3 | memory of `edge-bff` | most 0.235 GB | at most 0.272 GB in 20 minutes | Railway's metrics |
| R1 | errors and warnings | `table_health_unreadable` once | no new kind | the logs |
| R2 | every tab of the page | green | every part of `tests/look/check.mjs` green before the install, those of the AI Trader included | the look check |
| R3 | CI | "Record statuses" red by another session's entries | no check red by this work | read once, at the end |

Put back at once (`edge-bff` to `d1f9f1f3b`): F1, F2 or F3 fails.
