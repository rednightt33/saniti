# What came of it, 2027-01-02

Each line of `CRITERIA.md`, which was committed before the install (`83da813e3`) and has not been changed since. Installed: `edge-bff` `dc0f6c49` (08:02 UTC) and `alert-worker` `22cfe9ca` (08:15 UTC), both on `0950e8ac6`.

| # | Result | What was measured |
|---|---|---|
| K1 | **Passed** | beta and engine both SUCCESS on `0950e8ac6`; the live site still `f2f7c047d`. At 09:54 UTC another session moved the beta on to `9b8d62a8b`, which holds `0950e8ac6` and changes no file of the Terminal, the alerts or the engine |
| K2 | **Passed in part** | the four public files of the Terminal are byte for byte those that were tested. The admin's files (`terminal-app-lab`, where these alerts are) are given to a signed-in admin alone and could not be compared from outside; they come from the same commit and build. Open: the user's own look |
| K3 | **Passed** | `/health` 1 h 44 min after the start: ok, no source failing, the beta's one alert read, 0 unreadable, 0 blind, 0 readings over the budget of 5 s (the last took 85 ms); no error and no warning in its log |
| K4 | **Passed** | 59 of 59 taken, 5 of 5 refused, each with its reason. The engine of before refused 51 of the same 59 |
| K5 | **Passed** | 411 days counted over 40 sessions (29 Oct to 23 Dec) of BBRI, GOTO, ANTM and MDKA, eleven conditions: 0 different |
| K6 | **Passed** | 130 figures on ten stocks on 2026-12-23, none missing; at most 380 ms a stock |
| K7 | **Passed** | 70 lines (horizontal and trend, Taker Buy/Sell in its four views) on BTC, ETH, HYPE, CVX, RAY, LIT, XMR, three candles of 5 minutes (09:30 to 09:45 UTC): 86 rang and 124 stayed silent, all as the candle's own figures say. Half of them rang within 17 s of the close, the latest after 130 s |
| K8 | **Passed** | highest 297 MB in the 30 minutes after the start, 306 MB the day before; 130 MB at rest |
| K9 | **Passed for what ran; two checks were red for the records** | the push started `edge-bff` alone, `alert-worker` was pinned by hand. `Backend tests`: the red test of before (M2075) is green, and five rows of the re-check ledger were not written yet; written by the commit that holds this file. `Record statuses`: headings of another session's work, of which M2077 is left to that session's own record. Read to the end at 10:44 UTC: every suite of code is green on `0950e8ac6`; the two red ones on the next commit are tests of time (ERRORS M2086) |

**Not seen yet:** a Trade Flow or band alert of a share ringing by itself on a new day. The newest day with HAKA/HAKI is 2026-12-23; the rounds of 28, 29 and 30 December wait for the user's Stockbit token. The first reading after them is written here.

**What the rehearsals changed in the checks, not in the criteria or the engine** (before the install, with the code that was installed):
- K5 first asked the band of forty days at once. The engine gives a figure of the newest day alone (a current-only Flow value), so 29 days looked wrong; read session by session, as the engine does in the evening, none was.
- K7 first put a line exactly on a candle's own figure: whether that is a crossing is decided by the last digit of a sum (HYPE, 2 of 30). Lines stand between two figures now. Three coins it asked for are not among EDGE's.

Scripts: `trade_ask.mjs` (K4, K6), `ring_try.mjs` (K5, K7), `health.mjs` (K3), run by `../coins_install/live_try_job.py` on orc-test-runner.
