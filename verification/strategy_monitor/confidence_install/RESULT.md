# What the install of 2027-01-02 17:09 UTC gave, line by line (CRITERIA.md was not changed after it)

| # | Baseline | Target | Actual | Status | Evidence |
|---|---|---|---|---|---|
| F1 | beta `d1f9f1f3b` | this commit, the live site unchanged | `0de5475d2`, live `f2f7c047d` | PASS | `/version` |
| F2 | the page of before | the page that was built and looked at | the owner opened the page at 17:17: it was given `index-VgotyLb0.js` and `style-Byt0VnOg.css` | PASS | the names of the files carry their content's fingerprint: a build of the same commit here gives `index-VgotyLb0.js` and `style-Byt0VnOg.css` |
| F3 | the snapshot of 17:00 | the same | 6 trades over, 2 open, 8 signals, settings, strategies and the Stats of 29 rows the same | PASS | `compare.py` |
| F4 | none | 29 rows whole | none broken, each range holds its own figure; of 29 strategies 16 make money even at the low end of the range, 13 may still be luck; the ranges of the added strategies those of EDGE's record, at most a few hundredths apart where a trade ended since | PASS | `stats_job.py`, `sure_real.test.ts`, before and after |
| F5 | mockup v19 | the same but for the wider ranges | the same on a laptop, light and dark, and at 390 px; at 360 px the row of the views breaks in two, and on a phone the other views stand 6 px lower (ERRORS M2096) | FAIL on a phone, mended on the branch | the pictures side by side, seen by the author and sent to the owner |
| F6 | none | 200 or 304 | the page opened, its requests 200; Stats not opened since the install | INCONCLUSIVE | Railway's log |
| P1 | 2 to 5 ms | under 60 ms, 150 at 400 trades | 14 ms at 31 trades; under 150 at 400 | PASS | the look check part sure |
| P2 | 62 ms | at most 69 ms | 42 ms (28 requests, most 207) | PASS | Railway's log |
| P3 | 0.235 GB | at most 0.272 GB in 20 minutes | most 0.242 GB, mean 0.230 | PASS | Railway's metrics |
| R1 | `table_health_unreadable` once | no new kind | none from the service. Of the requests: a sign-in that had run out at 17:17 (signed requests were answered from 17:09 to 17:15, so not the install) and `GET /api/v1/models` 503 after 270 s: `market-ai-orc` is stopped since 2026-12-30 16:36 UTC, which this install did not touch | PASS | the logs |
| R2 | green | green | all 43 parts, the AI Trader's included; 171 tests of the page | PASS | the look check, `vitest` |
| R3 | "Record statuses" red | none red by this work | read at 17:45 UTC: image builds green; "Record statuses" red by `errors/M2082` of another session, whose record waited for the commit the beta runs; "Generated files" running, "Backend tests" and "Backtest look-ahead gate" queued | INCONCLUSIVE until they end | CI |

## What the change could reach, and what was looked at (the owner's two texts on validation, run 2027-01-02 17:14 to 17:45 UTC)

| Shared with | Could it be touched | What was done | Result |
|---|---|---|---|
| The other views of Stats, Chart, Thesis, Pine | the same file and style sheet | the pages of before and after laid pixel on pixel, 14 views at 1440 px light and 14 at 390 px dark | the same but for the word Expectancy and the colours the owner gave back, which are to the pixel those of before the navy; 6 px on a phone (M2096) |
| Setups with its score chart | the class `sgr` stood in both | the same | the same |
| Trades, AI Trader | the same style sheet | the same, and the look parts of both | the same |
| The server, the engines, the database, the crons, Telegram | no file of theirs changed (`git diff d1f9f1f3b 0de5475d2`: eight files, all of the page) | the data before and after | the same |
| The other pages of the beta | the process starts anew | `/ready`, the requests of 20 minutes | answered; `market-ai-orc` see R1 |
| The live site | none | `/version` | unchanged |
| Speed of the page (`bench.mjs`, each build alone, twice) | one more file of 10 kB | opening 403 to 450 ms before, 438 to 443 after; a strategy 24.6 to 29 and 25.1 to 26; a view one frame both; memory 5.2 and 5.3 MB, 0.2 more after 180 presses in both | no loss |

**Read for it:** `docs/known-slop/KNOWN_SLOP.md` and `CHECKLIST.md` (the project's SLOP; there is no `SLOP.md`), `PAGE_PERFORMANCE.md`, `UI_TABLES_LAYOUT.md`, ERRORS M2080, M2081, M2090, M2091. The probe at 14 laptop widths: 127 marks, the same 127 on the page of before (rows that pass under the head of the Setups table); new: the line in words goes under the views at 1312 px and less, which is its design, and M2096.
**Not looked at:** the page signed in on the beta by the author (it is the owner's alone); the iPhone's own browser; a strategy that wins seldom and much, whose range can still be too narrow (measured: 79 to 92 of 100).

**Verdict:** implemented: yes. Deployed: yes, on the beta. Validated: not whole. Open: F5 on a phone (the fix waits for the owner's go), F6 (the owner opens Confidence), R3 (GitHub).

## The second install, 2027-01-02 17:46 UTC (CRITERIA_2.md was not changed after it)

| # | Actual | Status |
|---|---|---|
| G1 | the beta `3ad8ed1a7`, the live site `f2f7c047d`; the strategy-worker not deployed by its README (`19d1585e` runs on) | PASS |
| G2 | the look parts sure, surewide, stats, statswide, levelstats and tradeviews green; at 390 and at 360 px the pages of the five views are as high as those of `90e0c858c`, before the colours and Confidence, and differ only in the word Expectancy and the row of the views | PASS: F5 of the first install with it |
| G3 | the same by `compare.py`, 2,451 s apart: 6 over, 2 open, 8 signals, settings, strategies, Stats of 29 rows | PASS |
| G4 | no answer of 400 or above from the page, no error; one warning of the asset-indicator-worker (`past_cut_off`, a question cut off by the one who asked), not of this install. `/state` 71 ms over the 20 minutes (51 requests), 69 from 17:52 to 18:45 (62); the same code of the server answered in 42 and in 62 ms earlier the same evening, and this install changed no file of it | FAIL by 2 ms against the 69 set before; no cause in this install found |
| G5 | Stats opened by the owner at 18:05, 18:06 and 18:31, each 304: the page had the same figures already | PASS |

**GitHub, read to its end at 18:39 UTC on `3ad8ed1a7`** (R3): images and generated files green; three checks red, five causes:

| Check | Cause | Whose | State |
|---|---|---|---|
| Backend tests, edge-bff (2/2) | a test of the moved stop read what another test had left | this work, UD1179 | mended (M2097) |
| Backend tests, edge-bff (1/2) | `load-apart.ts` has no line in `test_first_reads.py` | the Screener's session | mended on its branch, not on `main` |
| Backend tests, railway-cli-scope | the image of screener-table copies `shared/filter-start.ts`, its watch paths leave it out | the Screener's session | open: a setting of a live engine, the owner's to say |
| Backtest look-ahead gate, screener-worker | seven line pointers of SCREENER_ONBOARDING.md off by a few lines since `e91b9607d` | the Screener's session | mended here |
| Record statuses | M2082, M2092 to M2094 said "not deployed" | the Screener's session | mended on its branch, not on `main` |

**Read again at 19:36 UTC on `46fa3bb46`**, to its end: the two causes mended here are green (Backend tests edge-bff (2/2); Backtest look-ahead gate). Red still, and nothing new: `load-apart.ts` in `test_first_reads.py`, the watch path of `filter-start.ts`, the statuses of M2082 and M2092 to M2094, all three of the Screener's session. R3: PASS for this work; the checks as a whole are red.
