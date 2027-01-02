# When is Liquidation Levels "working" on the beta? Written before its install, 2027-01-02 (EXEC UD1178)

The user, 2027-01-02: "detelah deploy kau verify that its working. define kriteria works before hand.", and with the go for the install: "Deploy then jalankan 2 prompt terlampir lagi" (Feature Success
Validation; System-Wide Impact Discovery and Regression Validation). The result of each line goes into `RESULT.md` beside it, a failure included; this file is not changed after the install. L1 to L6 stood here before those
two texts came; L7 to L13 were added with them, still before the install.

## What was read first

- What it has to do: EXEC UD1178 and the mock-up the user approved ("Bangun ketiganya"); `verification/asset_door/liquidation_mockup/README.md` (what was measured of it: an estimate, its zones do not draw the price).
- The standards: `PAGE_PERFORMANCE.md` section 1 (budgets) and rules 3, 9 and 13; `docs/known-slop/` (this project's "SLOP.md": `KNOWN_SLOP.md`, `CHECKLIST.md`); `CHART_INTERACTIONS.md`.
- Known errors on this road: M1703 (the pointer held up while figures move), M1006 (a drag), M1012 (a timeframe), M1692 (a period over timeframes), M2061 (an alert that can never ring), the check round of 2026-12-30 (DV18 and
  DV19 missing from the list of who may read a coin's contract).
- Missing: no account of an admin can be opened from here, so there is no measurement of the signed-in page of the beta, before or after. Its place is taken by a build of the same commit, which is held byte for byte beside the
  files the beta gives to anybody.

## What the change touches, and who else reads it

| Changed | Read by | Could go wrong | Line |
|---|---|---|---|
| `lab/deriv/registry.json` (one entry more, no output) | the Terminal's list, its indicator board (`columns.ts`), its alert window; alert-worker (pinned to `0950e8ac6`, does not build); asset-indicator-worker and the AI traders' tool texts (built only by an upload); screener-table and screener-table-beta (branch `live`, or an upload) | a list that expects an output for every entry | L8, L10 |
| `app/live_prices.py` `DERIVATIVES_ITEMS` (the ids that open a coin's contract) | edge-bff, both sites | a reader let in or shut out by mistake | L9 |
| `loadersPaint.ts` (one method opened to its children) | Futures & Spot Loaders of coins, the loaders and brokers of shares | their picture | L8 |
| `derivHooks.ts`, `indicators.ts` (the candles given to an indicator; Offset hidden where there is none) | every indicator's settings and drawing | a setting gone elsewhere | L8 |
| `chat/` (not changed) | the chat beside a chart is told which indicators stand on it | an indicator without a figure | L8 |
| the lab build's size | the admin's first load | a slower start | L11 |
| nothing | Postgres, Redis, the bucket, the crons, the live site | | L1, L12 |

## The lines

Baselines are of 2027-01-02, 13:50 to 14:10 UTC, the beta on `4c4b09c7b`. "This container": four processors, no graphics card, 5 minutes of BTC over a month (8,640 candles and contract rows), the heaviest settings (10x to 100x,
30 days); "4x" is the same with the processor four times slower. Frames are given as median / nine in ten / longest, in ms.

| # | What must hold | Baseline | Target, and where it comes from | How it is measured | Passes when |
|---|---|---|---|---|---|
| L1 | The right version runs | beta `4c4b09c7b`, live `f2f7c047d` | the new commit; the live site untouched (AGENTS.md, The live site) | `/version`, `/ready` of both | beta on the new commit and ready 200, live still `f2f7c047d` |
| L2 | The public Terminal has nothing of it | 0 files | lab stays off for the public (LIVE_PROMOTION.md section 3) | the files both sites give to anybody | "Liquidation Levels" in none of them |
| L3 | Its figures are right on what is published now | none (new) | the same as a count written apart | the installed code on the published files of BTC, ETH, HYPE, CVX and PEPE and their newest rows | the same levels on every coin; no coin without a zone on both sides unless the price has just passed them |
| L4 | It follows the market | none (new) | a level ends at the candle that reaches it (the formula) | the same code twice, ten minutes apart, on live rows | the levels reached in between are gone, the others stand |
| L5 | Nothing else was started, no suite went red | edge-bff alone builds from `main` | the watch paths of `.railway/railway.ts` | the deployments this push started; CI read once at the end | `edge-bff` alone; no suite red that was green before |
| L6 | It is light in the hand | without it: drag 16 to 18 / 18 / 19 to 23, zoom 17 / 18 / 19 to 20 | the longest frame under 50 ms (set before the two texts) | a drag and a zoom, each view | under 50 ms in every view |
| L7 | It is as light on a slow computer as the chart without it | 4x, without it: drag 32 to 36 / 44 to 48 / 65 to 102, zoom 39 to 53 / 48 to 72 / 53 to 76. The chart itself is over the glide budget here (open item of PAGE_PERFORMANCE.md section 5) | no worse than the chart without it, measured beside it (rule 3) | the same at 4x, each view and none, in one run | nine in ten of each view within a third of the chart without it |
| L8 | Every other indicator of coins, and the shares' that share its drawing, are as before | 35 browser paths green on `3f93b0801` but for what this change adds; suite 2,956 | no path and no test red | `derivatives_check.mjs` whole, `look_check11`, `ticker_switch_check`, the Terminal's suite, on the installed commit's build | all green; the public build differs by the two shared lines alone (the candles given to an indicator, Offset) |
| L9 | Who may read a coin's contract is right | the list ended at DV21: its own test was red and had not run (no database) | the list is the registry's (`test_live_assets.py`) | the server's tests with a database, none skipped; 401 for a visitor on the beta | green, 401 |
| L10 | The services that read the same list go on | alert-worker `22cfe9ca`, asset-indicator-worker `34f170a0`, screener-table-beta `e38cd376`, each SUCCESS | untouched by this push; their own suites green on the new list for when they are next built | deployment ids after the push; suites of alert-worker (coins, dialog), asset-indicator-worker (catalog, read) and screener-table (coin) | same ids, green |
| L11 | The Terminal starts no slower | lab script 2,413,210 bytes on `4c4b09c7b`; the timeframe switches of its build | no more than 1 % more script; a timeframe switch within the spread of before (1h 110 to 150 ms, 5m 145 to 185 ms, longest block) | both builds on the same data | both hold |
| L12 | The services use no more than before | edge-bff 437 MiB, 0.039 processors, 6 error lines and no 5xx in the hour before; public addresses 112 to 170 ms (median), worst 644 | no new kind of error, no 5xx; memory and times within the usual spread of a fresh start | RailQL for the hour after, `site_probe.py` | no 5xx, no error line of a kind not seen before, medians not over twice the baseline |
| L13 | What was wrong once stays right | M1703, M1006, M1012, M1692 held by paths 17 and others | a frame over 200 ms, or three over 100, is a defect (`moving_figures.mjs`) | path 17 with the three views on one chart, price and figures moving, pointer going to and fro | not held up; the picture as a page opened then draws it |

- **Put back at once** (`edge-bff` to the deployment before, `add91ea0`): L1, L2, L9 or a wrong level in L3.
- **Mandatory for "validated":** L1 to L5 and L7 to L10. The rest is reported.
- **Cannot be seen from here:** the page of a signed-in admin. The user's own look closes it: a coin, Indicators, "Liquidation Levels".

## Found while these lines were written, and mended before the install

- **L9:** the list of ids that open a coin's contract ended at DV21. An admin holds everything, so nobody would have noticed today; a plan holding DV22 alone would have been refused. The test that says so had been skipped: the
  local database had stopped.
- **L7:** a zoom of the Heatmap held a slow computer up (4x: nine in ten 120 ms, longest 135, against 48 and 53 without it; 179 MB against 87). Every change of the price scale counted all levels again. Its steps of price now stay
  while the chart moves and are chosen anew when it stands still: 61 to 75 and 74 to 89 ms, 87 MB, the picture the same to the pixel.
- **KNOWN SLOP probe (KS-01):** at 360 px the legend had no room for the longest distances; it goes on in a second line (ERRORS M2089; the two above are M2088 and M2087).
