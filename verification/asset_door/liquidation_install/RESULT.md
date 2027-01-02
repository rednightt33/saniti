# What the install of Liquidation Levels gave, held against `CRITERIA.md` (2027-01-02, EXEC UD1178)

Two installs of `edge-bff` on the beta: `96ed50fec` (14:35 UTC) and, because L7 failed for the Heatmap, `90e0c858c` (15:17 UTC). Every line below is of the second unless it says otherwise. The criteria were not changed after the
first. "This container": four processors, no graphics card; frames as median / nine in ten / longest, ms.

| # | Baseline | Target | What was measured | Status | Evidence |
|---|---|---|---|---|---|
| L1 the right version | beta `4c4b09c7b`, live `f2f7c047d` | the new commit, the live site untouched | beta `90e0c858c`, ready 200; live `f2f7c047d`, ready 200 | **PASS** | `/version`, `/ready` of both |
| L2 nothing of it in public | 0 files | 0 files | 0 of the 5 files of the Terminal on the beta, 0 on the live site; its own build answers 404 to a visitor. The 5 files are byte for byte those of a build of the installed commit | **PASS** | sha256 of each |
| L3 right figures on live data | none | as a count written apart | BTC, ETH, HYPE, CVX, PEPE, 5 minutes and 1 hour: 10 of 10 without a difference (5,957 levels); every coin has zones on both sides; 6 to 15 ms a count. The same of the first install | **PASS** | `figures.mjs`, beside the services, 15:12 UTC |
| L4 it follows the market | none | what the price reached is gone, the rest stands | ten minutes later: 248 levels reached and gone (BTC 118, ETH 107, PEPE 17, CVX 6, HYPE 0), 26 new, 0 wrong. After the first install 10 gone, 0 wrong | **PASS** | `figures.mjs`, 15:22 UTC |
| L5 nothing else started, no suite red | `edge-bff` alone | `edge-bff` alone, no suite newly red | eleven other services on the deployments of before, after both installs. CI: no suite red by this work (section "CI" below) | **PASS** | deployment lists, GitHub |
| L6 light in the hand | longest 19 to 23 | under 50 | drag 21 / 20 / 31, zoom 19 / 22 / 25 (Zones / Profile / Heatmap) | **PASS** | this container, full speed |
| L7 as light on a slow computer as without it | the chart without it, in turn | nine in ten within a third more | **First install: FAIL** for the Heatmap, a zoom 84 against 59 (+42 %). **Second:** Heatmap zoom 75 against 62 (+22 %, 18 runs each), drag 57 against 51 (+11 %, 9 each); Zones drag +27 %, zoom no more; Profile drag +5 %, zoom no more | **PASS** | `timing.mjs`, 4x |
| L8 the other indicators as before | 35 paths, suite 2,956 | all green | 35 of 35 paths on the installed build, suite 2,958, `look_check11` and `ticker_switch_check` exit 0 (on the public build, which the second install did not change) | **PASS** | `derivatives_check.mjs` |
| L9 who may read a coin's contract | the list ended at DV21 | the registry's list | the list holds DV22; its test run with a database, none skipped (14), 70 more of the server's; 401 to a visitor | **PASS** | `test_live_assets.py` |
| L10 the services that read the same list | `22cfe9ca`, `34f170a0`, `e38cd376` | the same | the same three; 90 tests of their suites green on the new list | **PASS** | deployment lists |
| L11 the Terminal starts no slower | 2,413,210 bytes; 1h 110 to 150 ms, 5m 145 to 185 | at most 1 % more; within the spread | 2,428,993 bytes (+0.65 %); without the indicator 1h 143, 5m 160; with it 1h 164 to 166, 5m 161 to 179 | **PASS** | both builds on the same rows |
| L12 the services use no more | 200 to 260 MiB half an hour after a start, no 5xx | no 5xx, no new kind of error, times not twice as long | 204 MiB ten minutes after the start (197 at that age before); 0 answers of 5xx; the lines marked "error" are the server's own start and stop; public addresses 117 to 269 ms in the middle (112 to 170 before; the two slowest, `/version` and `/ready`, 1.6 times, the pages and the coin's door as before), none of them read by what was installed | **PASS** | RailQL, `site_probe.py` |
| L13 what was wrong once stays right | M1703, M1006, M1012, M1692 | nothing held up | the three views on one chart, price and figures moving: nine in ten within 17 ms, longest 50; the picture as a page opened then draws it, 0 points apart | **PASS** | path 17 |

## Found by these checks and mended

1. **The list of rights ended one indicator early**, and its test had been skipped without a database (ERRORS M2088). Before the install.
2. **The Heatmap held a slow computer up** (ERRORS M2087). Half of it before the install, told as enough on one run of each; L7 said otherwise, and it was drawn another way. Against the approved picture its edges stand at most one point aside.
3. **At 360 px the legend had no room for the longest distances** (ERRORS M2089). Before the install.

## KNOWN SLOP (the project's "SLOP.md"), on the installed build

- **Probe, 1440, 1152, 390 and 360 px, light and dark:** one row of its own, "7d)" standing alone in a third line at 360 px (a look row, left so: the name of the settings is whole). The others stand there without it too: the note of the data's dates at the phone's top, which slides, and a settings window over the chart.
- **Pass:** KS-01, KS-04, KS-08 (probe); KS-38 (the mock-up beside the build); KS-09, KS-10, KS-13 (paths 17 and 34, L6, L7); KS-11, KS-12, KS-41 (settings, other coins and timeframes, path 34); KS-14, KS-45 (no data, loading, failed, late: each says so); KS-18 (a past cut off gives the same); KS-21 ("estimate" in its name, its
  card and its text, no size told as money); KS-23 (one formula for the three views, the colours of Futures & Spot Loaders); KS-24 (every list that names the indicators, menus of path 3 and 4); KS-29 (1 above).
- **Not applicable:** tables, scrolling lists, forms, secrets, accounts, services that sleep: nothing of these was touched.

## CI

Read at the end, 2027-01-02, 16:30 UTC: every run of `96ed50fec`, `90e0c858c` and the records' `32ec4e64a` to its end (a run that another push left out is read on the next commit that holds it).

| Run | How it ended | Whose |
|---|---|---|
| Backtest look-ahead gate, Backtest page smoke, image builds, generated files | green | |
| Backend tests on `90e0c858c` (53316234069) | the Terminal's suite and the engines green; two tests red | `test_first_reads.py`: `shared/load-apart.ts` of the Screener is not in its list, red since `4c4b09c7b`, before this work; still so. `test_strategy_moves.py`: of the Strategy Monitor, mended there since (`822fe8f6c`), green here on that version |
| the same, `test_terminal_room_browser.py`, the pin that hides the tabs | red once, green when run again by itself | a strip not yet gone when it was measured; nothing of this work is in it |
| Record statuses | red | M2077 and M2082 to M2085 still say "not deployed" while the beta runs their commits; the Screener's to write, for what its engine runs cannot be read from here |

No suite is red by this work: L5 **PASS**. Since 16:08 UTC the beta runs `df5ccf237` of another session, which holds it.

## Not tested, and what is known too little

- **The signed-in page of the beta itself: NOT TESTED.** No account can be opened from here. Its files come from the commit whose build was measured, and the public ones are the same byte for byte. The user's own look closes it.
- **A real phone, and a computer with a graphics card:** not measured; both were imitated here, without one.
- **The size of a zone against what is really liquidated:** it stays an estimate (`../liquidation_mockup/README.md`: 50x to 100x fit what happened, 10x and 25x hardly; a zone does not draw the price).
- **The chat beside a chart** is told that the indicator stands there and leaves it out of a comparison, for it has no figure; read from the code, not asked of the model.
- **asset-indicator-worker** has DV22 in its list of what gives the AI traders no figure only from its next upload on. Until then it does not know the indicator, which changes nothing it answers.

## Verdict

**Implemented:** yes. **Deployed:** yes, on the beta, for the admin alone. **Validated:** every mandatory line passed on the installed version; whole once the user has seen it on the beta.
