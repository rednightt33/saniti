# What the install of 2027-01-02 16:09 UTC gave, line by line (CRITERIA.md was not changed after it)

| # | Baseline | Target | Actual | Status | Evidence |
|---|---|---|---|---|---|
| F1 | beta `90e0c858c` | this commit, the live site unchanged | `df5ccf237`, live `f2f7c047d` | PASS | `/version` |
| F2 | the ETH trade put back was called adjusted | called so no more | the owner had moved it again at 16:02:27 (stop 1,558.75), so on the live page the word stands, rightly. The running version's code on that trade's own three moves: after the first adjusted, after the second (put back) not, after the third adjusted | PASS, on the row's figures and not on the page | `moved_job.py`, the module as it runs |
| F3 | the snapshot of 15:52 | the same | 6 trades over, trade 7, settings and Stats of 29 rows the same; one signal and one trade more (rp_8 on HYPE, 16:05) | PASS | `compare.py` |
| F4 | none | the owner opens a view, all 200 or 304 | being measured | INCONCLUSIVE | Railway's log of requests |
| F5 | green and red | as mockup v18 D | the same in both themes but for the dashes of an average, as said before; the lists and the candles green and red | PASS | the pictures; the look check |
| P1 | `/state` 43 ms | at most 66 ms | being measured | INCONCLUSIVE | the same log |
| P2 | most 0.253 GB | at most 0.272 GB in 20 minutes | being measured | INCONCLUSIVE | Railway's metrics |
| R1 | none | no new kind | being measured | INCONCLUSIVE | the logs |
| R2 | green | every part green before the install | 42 parts green on the views; on the colours the ten that show Stats or the AI Trader | PASS | the look check |
| R3 | "Record statuses" red | no check red that was green | being measured | INCONCLUSIVE | CI |
