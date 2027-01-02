# Results, first install: `419b0fd9d`, on the beta since 2027-01-02 11:20 UTC

Criteria: `CRITERIA_UD1175.md` (K, written before the install) and `IMPACT_UD1175.md` (R, written after it, before they were measured). Neither was changed. Four words: PASS, FAIL, INCONCLUSIVE, NOT TESTED. Figures of stocks stay out of Git.

**Verdict: implemented, deployed, NOT validated.** K2, K3 and R7 failed, and R11 with K2. What mends them is on the branch and waits for a go; the second round is measured by `CRITERIA_UD1175_2.md`.

| Criterion | Baseline | Target | Result | Status | Evidence |
|---|---|---|---|---|---|
| K1 the right version | `33dbb514`, `2d618cef4` | both on `419b0fd9d`, live untouched | engine `1d6e2359`, page `1b9f6a55`; live `f2f7c047d`, `e5c18d9b` | PASS | `/version`, Railway's deployments |
| K2 loaders over 5, 20, 40, 120, 240 days | 0.2, 0.6, 1.2, 1.5, 2.1 s | 3 s | 0.37, 0.81, 1.19, 1.50, 2.08 s | PASS | `payers_live.py`, 11:24 UTC |
| K2 loaders since January 2025 | 3.4 s | 3 s | 3.39 s (institutions), 3.42 s (every broker) | **FAIL** | the same; ERRORS M2077 |
| K3 memory | 123 MB at rest | 100 MB more at the most, while and 30 minutes after | 205 to 212 MB for 24 minutes after the loaders; then 1,118 MB for 17 minutes, after one question for the top brokers (R3). The service's own highest in one question: 241 against 112 | **FAIL** | Railway's figure a minute; ERRORS M2082 |
| K4 nobody waits beside the longest count | two minutes at first, then 0.12 s | 1 s | 0.15 s | PASS | `/health` asked without pause |
| K5 no figure changed | 13 questions, 13 saved screens | the same sums | the same, 26 of 26 | PASS | sums before and after |
| K6 the card and the AI Screener agree | PPGL in one list alone (M2079) | the same stocks | the same in 13 of 13 (198 and 198 for Top 6, 2 to 27 November) | PASS | `page` of `payers_live.py` |
| K7 what was there goes on | the same questions | 3 s, the same | RSI 10 1.08 s, RSI 17 0.37 s, price change 0.08 s | PASS | the same |
| K8 nothing of it in the connector | none | none | the setting is refused on FL39 and FL51 | PASS | the connector; but its instructions named it: ERRORS M2083 |
| R1 every indicator's figures | the engine of `9b8d62a8b` | 0 differences | 0 of 1,719 questions | PASS, with a gap | 92 of 222 indicators have no figures in the local table (634 questions refused by both). What both versions had wrong this cannot show: the names beside the loaders' line (M2085) and a broker that sold all it bought (M2077, five stocks) were found by counting by hand |
| R2 answers given before | the same | 0 differences | 0 of 107 tables, lists of brokers, cards and tests of the past | PASS | both engines on the same files |
| R3 the connector's tools | not timed before | 13 of 13 answer | 10 of 13 at once, three "cannot be reached" in the 18.6 s of M2082; 13 of 13 one by one | **FAIL** | the calls, Railway's log |
| R4 pages that share the picker | all pass | all pass | the built files of Broker P&L, the Leaderboard, the Backtest and the old Screener are the same byte for byte as those of `9b8d62a8b`; their unit suites pass too (194, 149, 156 and 2,452) | PASS | both versions built and hashed; the long look checks of two of them were stopped for that, unfinished |
| R5 the Screener's page | first rows 232 ms, a sort 37, the Add window 51, Screen now 108, script 159,101 bytes | rows 1 s, a view 100 ms, Screen now 250 ms, script below 160,000 bytes | 223, 34, 45, 118 ms, 158,611 bytes | PASS | both builds in a browser, one engine |
| R6 the other ways through both pages | all pass | all pass | the Screener with its rights, the connector and the neighbours' first paint 101 of 101; the AI Screener, desktop and phone, 117 of 118 at a full machine, the one (a wait of 30 s) 4 of 4 alone | PASS | browser suites |
| R7 no new error | none of the engine | none | three "cannot be reached" (M2082), nine 404 for a file of an older page (M2084); no restart, no error of the engine's own. 346 lines of `strategy_rule_unread` are another session's | **FAIL** | Railway's log |
| R8 the neighbours | edge-bff 236 MB, terminal-api 350, Postgres 653 | no more | 229, 350, 482 | PASS | Railway's figure, 50 minutes before and 43 after |
| R9 what runs by itself | the run of 09:55 UTC | the table made again, patterns taken in | 865 stocks kept; patterns every two minutes, 200 | PASS | the log |
| R10 the live site | `f2f7c047d`, `e5c18d9b` | the same | the same, no deployment | PASS | `/version`, the deployments |
| R11 errors mended before | M1814, M2039, M2077, M2078, M2079 | none back | all but M2077's two years | **FAIL** | their tests; K2 |

**Found by the user the same day:** M2084, "The menu could not be opened": a page older than the site.

**Found by the work on the failures:** M2085, the names beside the loaders' line were those of the day before wherever prices and broker data end on one day. On the beta that day they did not (30 and 23 December), so the names shown were right; a screen as of a past day had them wrong.

**The mended version, tested here and not on the beta** (`096e9f22a`): 43 suites of the engine and the service's own (39), both pages' suites, the same 1,719 questions (1,711 the same, 8 mended, each by hand) and 107 answers (the same).

**Not tested, and why.** Clicks on the beta itself: it opens after the user's login; the same build was clicked through in a browser here. The live site's engine: it has the same road for the top brokers (M2082) and was not asked, so as not to hold visitors up. Questions with the model: none, by the user's rule, while a limit is broken. Nobody but the
author has checked any of this (`RECHECK.md`).

# Results, second install: `4c4b09c7b`, on the beta since 2027-01-02 13:33 UTC

Criteria: `CRITERIA_UD1175_2.md`, written before it and not changed. Engine `screener-table-beta` `e38cd376` (13:31:28 UTC), page `edge-bff` `add91ea0` (13:32:15 UTC).

**Verdict: implemented, deployed, NOT validated.** N1 failed, and K3 while the top brokers are worked out. All else held. What mends both is on the branch (`f0b8da759`).

| Criterion | Before | Target | Result | Status | Evidence |
|---|---|---|---|---|---|
| K1 the right version | `1d6e2359` | both new, live untouched | engine `e38cd376`, page `add91ea0` on `4c4b09c7b`; live `f2f7c047d`, `screener-table` `e5c18d9b` | PASS | `/version`, Railway's deployments |
| K2 loaders over 5, 20, 40, 120, 240 days, since January 2025 | 0.37, 0.81, 1.19, 1.50, 2.08, 3.39 and 3.42 s | 3 s | 1.24, 1.50, 1.22, 0.33, 0.46, **0.60 and 0.64 s** | PASS | `payers_live.py`, 13:35 UTC |
| K3 memory | 110 MB before the questions | 100 MB more at the most, while and 30 minutes after | 144 at the highest in the 26 questions; **335 for a minute while the top brokers were worked out**, 131 at rest after all of it (1,280 for over an hour with the version before) | **FAIL** (while), PASS (after) | Railway's figure a minute |
| K4 nobody waits | 0.15 s, 12.65 s beside the top brokers | 1 s | 0.15 s beside the top brokers; the longest 0.67 s, beside an RSI of 10 candles | PASS | `/health` asked without pause |
| K5 no figure changed but for who sold all it bought | 26 sums; each stock of three stretches | the same, each other one by hand | 23 of 26 sums the same; stock by stock six lines of four stocks differ. BBRM, GPRA, FMII: the raw rows of the database say that the broker left out holds 0 lots, so the old line was wrong (FMII by 5.5 points); PUDP: two brokers with one lot each, in another order; SGER over 20 days: the same as the first three | PASS | `each`; `sold_all.py` |
| K6 the card and the AI Screener agree | 13 of 13 | the same | 13 of 13 | PASS | `page` |
| K7 what was there goes on | RSI 10 1.08 s, RSI 17 0.37, price change 0.08 | 3 s; saved screens the same | 1.37, 1.46, 0.27 s; 13 of 13 the same. The second RSI is slower than before: the prices read for the first were given back in between | PASS | the same |
| K8 the connector | instructions named the loaders | nothing that is refused | `loaders` finds nothing, the instructions do not name them | PASS | the connector |
| N1 the top brokers, first time | a stock 18.6 s, every stock 12.7, the banks over 60 days 5.35 | 3 s, the same answers | **every stock 13.2 s, the banks 4.45 s**; a stock 0.05 s after them; the same answers, 3 of 3 | **FAIL** | `top` |
| N2 months without a download | - | none fetched, 30 MB more at the most | 472 days, 0 written, 255 to 278 MB, 17 s | PASS | the log |
| N3 a page older than the site | "Try again" | Reload | in a browser here on the same build, both pages; on the beta itself it needs the user | PASS here, NOT TESTED there | `older_than_the_site` |
| N4 the names are the line's own | wrong where prices and broker data end together | as by hand | as of 23 December, every stock and two settings, and today's 20 days: 2,087 rows, no name differs but between brokers with the same number of shares; ANDA and BUAT are not in the files kept here | PASS | `each` as of a day |
| R3 the connector's tools | 10 of 13 at once | 13 of 13 at once | 13 of 13 | PASS | the calls |
| R7 no new error | three "cannot be reached" | none | none, no restart, no answer of 400 or more on the page | PASS | Railway's log |
| R8 the neighbours | edge-bff 229 MB, terminal-api 350, Postgres 482 | no more because of this | 221, 351; Postgres 1,038, which this engine does not read (why it rose was not looked into) | PASS for the first two, INCONCLUSIVE for Postgres | Railway's figure |

**Why N1 failed, and what was wrong in the reasoning.** The pieces were asked for 32 at once, in the belief that they would come faster so. They did not: the disk gives some 2,000 pieces a second however many are asked for at once (24,542 in 12.7 s one after the other, 20,793 in 13.2 s 32 at a time), and 80 MB a second in pieces of 1.7 MB (61 of them in 1.3 s, measured
afterwards with a question that reads whole days). The mend reads the rows of a day that lie together as one piece, and leaves out 45 funds that no answer has and for whom half the days were read: 20,793 pieces to 260 for every stock, 8,313 to 204 for the banks. By the two speeds measured that is some 2 s and 1.5 s; to be measured on the beta.

**Seen beside it, older and not mended:** the first question as of a past day takes 4.6 s on the beta (README says 0.5 to 0.9, measured elsewhere); the version before is as slow here (1.75 against 1.69 s).

**Not asked:** the paid questions, by the user's rule, while a limit is broken.

## The third install, 2027-01-02 16:29 to 16:33 UTC

Criteria: `CRITERIA_UD1175_3.md`, written before it and not changed. Engine `screener-table-beta` `26976cff`, page `edge-bff` `059a39d8` on `d1f9f1f3b`.

| Criterion | Before | Target | Result | Status | Evidence |
|---|---|---|---|---|---|
| K1 the right version | `e38cd376`, `75a311d9` | both new, live untouched | `26976cff`, `059a39d8`; live `f2f7c047d`, `screener-table` `e5c18d9b` | PASS | `/version`, Railway's deployments |
| N1 the top brokers, first time | every stock 13.16 s, the banks over 60 days 4.45, a stock 0.05 | 3 s, the same answers | **1.85, 1.15 and 0.05 s**; the same answers, 3 of 3 | PASS | `top`, 16:35 UTC |
| K3 memory | 123 MB before the questions | 100 MB more at the most, while and 30 minutes after | **240 for one minute** with the first question of a start, 137 to 165 in all the others, the top brokers among them | **FAIL** by 17 MB, one minute | Railway's figure a minute, the service running |
| K2 loaders over 5, 20, 40, 120, 240 days, since January 2025 | 1.24, 1.50, 1.22, 0.33, 0.46, 0.60, 0.64 s | 3 s | 1.73, 1.53, 1.84, 0.33, 0.26, 0.67, 0.57 s | PASS | `payers_live.py`, 16:31 UTC |
| K4 nobody waits | 0.15 s, 0.67 at the longest | 1 s | 0.10 s beside the top brokers; 0.64 at the longest, beside the first question of a start | PASS | `/health` asked without pause |
| K5 no figure changed | 26 sums, 2,429 lines of stocks | the same, every one | 26 of 26; 2,429 of 2,429 | PASS | sums; `each` stock by stock |
| K6, K7 the card and the AI Screener agree; what was there goes on | 13 of 13; 1.37, 1.46, 0.27 s | 13 of 13; 3 s | 13 of 13; 1.13, 1.19, 0.06 s | PASS | `page` |
| D1 a menu opens at once | every press waited | no request for a press, one for all chips after an answer | on the beta while somebody used it (16:48 UTC): one request after the answer, none before the choice that was made, one after it; the choice itself 17 ms | PASS | the routes in the service's log, no question read |
| D2 the units of the menus | MACD "0 Rp" | none for the seven, × for Relative volume, Rp for ATR | as asked, 12 of 12 | PASS | `/v1/ask/parts` |
| D3 the menus of a whole answer | - | 200 ms | 20 ms for six parts | PASS | the same |
| D4 no list of a saved screen changes | 13 saved screens | the same | 13 of 13 | PASS | `screens` |
| K8, R3 the connector | 13 of 13 at once | the same | 13 of 13 at once | PASS | the calls |
| R7 no new error | none | none | none, no answer of 400 or more in the service's log | PASS | Railway's log |
| T1 the engine sleeps | never | 15 minutes after the last question at the most | last used 16:56:54 UTC, stopped 17:08:31: 11.6 minutes | PASS | Railway's log, status SLEEPING |
| T2 it wakes, three times | - | as written | the first answer after 4.15 s, 4.17 s and 4.15 s, no table worked out again, the same 450 stocks. The third was asked again: at first the engine was in use (my questions through the connector, one on the beta) and had no time to sleep; it stopped 10.4 minutes after the last of them | PASS | the test runner's log, 2027-01-02 17:36, 17:52 and 18:26 UTC |
| T3 a new table, T4 a night, T5 a day without a false alarm | - | as written | not yet measured | OPEN | - |
