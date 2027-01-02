# When is this install "working"? Written before it, 2027-01-02 15:55 UTC

What is installed: ERRORS M2091 (a trade put back where its rule has it is adjusted no more) and the views Thesis, Stats and Pine on the Trades tab (EXEC UD1179, the owner's words of 2027-01-02). `edge-bff` on the beta alone; no migration, no engine, no variable. What it touches: `app/strategy.py` (what the page is told of a moved trade, and the sentence over Stats; no write of a trade changes
but one: a price typed as the page writes the rule's is stored as the rule's) and the page `strategy_monitor`. The other pages of the beta share the process, which starts anew.

| # | Metric | Baseline | Pass condition | Method |
|---|---|---|---|---|
| F1 | the right version | beta `90e0c858c` | this commit, SUCCESS; the live site unchanged | `/version` |
| F2 | the ETH trade that was put back | the page is told it is adjusted | it is told no such thing; its stop, target and risk are its rule's | the running version's code on the live row |
| F3 | Paper, signals, settings, Stats of 29 rows | snapshot before | the same | `../levels_install/check_job.py`, `compare.py` |
| F4 | the views on the Trades tab | none | the owner opens one: every request 200 or 304 | Railway's log of requests; until then INCONCLUSIVE |
| F5 | the colours of Stats ("Pakai D dan pasang", added before the install) | green and red | the build beside mockup v18 D the same but for the dashes of an average, which now show over a bar; green and red everywhere else | the pictures; the look check, both themes |
| P1 | `/state` | median 43 ms | at most 66 ms | the same |
| P2 | memory of `edge-bff` | most 0.253 GB | at most 0.272 GB in 20 minutes | Railway's metrics |
| R1 | errors and warnings | none | no new kind | the logs |
| R2 | every tab of the page | green | every part of `tests/look/check.mjs` green before the install, those of the AI Trader included | the look check |
| R3 | CI | "Record statuses" red | no check red that was green | read once, at the end |

Put back at once (`edge-bff` to `90e0c858c`): F1 or F3 fails, or the loop stands still.
