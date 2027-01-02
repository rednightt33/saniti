# The second install: when is it "working"? Written before it, 2027-01-02 17:55 UTC

What is installed: ERRORS M2096 (Stats on a phone), by the owner's "Pasang & resmikan". `edge-bff` on the beta alone, and of it only the page `strategy_monitor` (`report.ts`, `page.css`); with it documents and one test.

| # | Pass condition | Method |
|---|---|---|
| G1 | the beta runs this commit, SUCCESS; the live site `f2f7c047d` as before | `/version` |
| G2 | F5 of the first install on a phone: at 360 px the five views on one line, and in the other four views nothing lower than before Confidence | the look parts sure, surewide, stats, statswide on this commit; the pages of `d1f9f1f3b` and of this commit laid pixel on pixel |
| G3 | Paper, signals, settings and the Stats of 29 rows the same | `check_job.py`, `compare.py` |
| G4 | no error of a new kind, `/state` at most 69 ms | Railway's logs |
| G5 | the owner opens Confidence: requests 200 or 304 | Railway's log |

Put back (`edge-bff` to `0de5475d2`): G1 or G3 fails.
