# When is Absorption with all of the flow "working" on the beta? Written before its install, 2027-01-02 (EXEC UD1184)

The user, 2027-01-02: "detelah deploy kau verify that its working. define kriteria works before hand." (of the install before) and, of this work: "V3 sudah OK", "Bangun versi 3, dua tambahan itu ikut /plan", "Mulai, saham juga /plan", the
plan approved. The result of each line goes into `RESULT.md` beside it, a failure included; this file is not changed after the install.

## What was read first

- What it has to do: the approved plan (EXEC UD1184) and version 3 of the mock-up (`verification/asset_door/absorption_mockup/`, the pictures sent as `absorption_v3_*`).
- The standards: `PAGE_PERFORMANCE.md` section 1 and rules 3, 9, 13; `docs/known-slop/`; `CHART_INTERACTIONS.md`; `INDICATOR_BETA_TO_LIVE.md` (lab, Part D).
- Known errors on this road: M1409 and M2071 (a change of view that ended an alert), M2073 (a line drawn in a pane read at the height the figure is drawn), M1835 (13 letters on a phone), M1408 (a default changed later and a chart saved before it),
  M2087 (a speed told from one run), M2088 (a test that was skipped read as passed).
- Missing: no account of an admin can be opened from here. Its place is taken by a build of the same commit; the user's own look closes it.

## What the change touches, and who else reads it

| Changed | Read by | Could go wrong | Line |
|---|---|---|---|
| `lab/deriv/formulas.ts` (three outputs more of `dv_absorption`; `absorbed` gives one more), `lab/shares/absorption.ts` | the Terminal; Exhaustion and the bubbles (the same `absorbed`); the alert engine, the AI traders' figures, the Screener (each built from its own commit, none by this push) | a figure of before that is another one | A3, A6, A9 |
| the way the bars are drawn (`mirror`), both views, both markets | a line a person drew in that pane and an alert on it; the indicator board's picture | a line read on the wrong side | A4, A6 |
| a first view that is new | charts and presets saved before | a reference line that is gone, a setting lost | A5 |
| `app/indicators.ts` (figures past a bar's end, settings a view does not read), `data/typeChoice.ts` not changed | every indicator | another indicator's picture or settings | A7 |
| `asset-indicator-worker/src/contract.ts` (three names) | the AI traders' tools and the chat, at their next own install | an output without a name | A7, A9 |
| the script's size | the first load | slower | A8 |
| nothing | Postgres, Redis, the bucket, the crons, the live site | | A1, A9 |

## The lines

Baselines are of 2027-01-02, 19:30 to 20:30 UTC: the beta on `3ac35b29a`, the live site on `f492bc2bd`. "Before" is the build of `90e0c858c`, whose Terminal is the one installed.

| # | What must hold | Baseline | Target, and where it comes from | How it is measured | Passes when |
|---|---|---|---|---|---|
| A1 | The right version runs | beta `3ac35b29a`, live `f492bc2bd` | the new commit; the live site not moved by this push | `/version`, `/ready` | beta on the new commit, ready 200; live as it was, or moved by another session and named |
| A2 | The public Terminal has nothing of it | 0 files | lab stays off for the public (LIVE_PROMOTION.md section 3) | the public files of both sites | "Flow and %" in none of them |
| A3 | The figures are right | none for the new ones | the same as a count written apart | coins: the installed code on what is published now of five coins, 5m, 1h and 4h (`coins.mjs`); shares: 17 shares, every day since September 2023 (`shares.ts`, `shares.py`) | every candle and every day equal; no old figure changed (`zz_old`: 459 series) |
| A4 | Bought stands above zero and sold below it, in both views | the other way round | the user: "Kalau beli kan nanti harusnya naik ke atas" | the pixels of the pane, a coin and a share (path 35); the mock-up's picture beside the build on the same candles | red only above, green only below; the figures of the mock-up |
| A5 | What stood on a chart stays | | the user: "Yang lama tetap" | charts saved with five candles and a percentile line, with bubbles and a band (path 35); `migrateParams` | the part alone, the line, every setting kept; a new one opens with all of the flow |
| A6 | Alerts go on | see `alerts_now.py`, run before | no alert changed, none refused | `alerts_now.py` after; 168 alerts as the new page makes them, on the code of the engine that runs (`0950e8ac6`) | the same fingerprint; 0 refused |
| A7 | Every other indicator is as before | suite 2,958; 35 paths; board and workers green | no test and no path red | the Terminal's suite, `derivatives_check.mjs` whole (36), `look_check11`, `ticker_switch_check`, the suites of the alert engine (shares, coins), asset-indicator-worker, the Strategy Monitor, the Screener (own, said) | all green, none skipped but those skipped before |
| A8 | It is as light in the hand | before: drag and zoom of the same chart, measured beside it | at most a third slower than the view of before (the plan) | `timing.mjs`, the two builds in turn, a coin's 5 minutes and a share's days, at 1x and 4x, a dozen runs each; the script's size | nine in ten within a third of before; the lab script at most 1 % larger |
| A9 | Nothing else was started | `edge-bff` alone builds from `main` | the watch paths of `.railway/railway.ts` | the deployments after the push | `edge-bff` alone; alert-worker `22cfe9ca`, asset-indicator-worker `34f170a0`, screener-table-beta `26976cff` stand, or moved by another session and named |
| A10 | The site is well | edge-bff: no 5xx | no 5xx, no new kind of error, public addresses not over twice their median | RailQL of the hour after, `site_probe.py` | all three |
| A11 | No suite went red by it | | CI read once, at the end | every run of the commits pushed | none red that was green before, or red by another session's work and named |

- **Put back at once** (`edge-bff` to the deployment before): A1, A2, a wrong figure in A3, an alert changed in A6.
- **Mandatory for "validated":** A1 to A9. The rest is reported.
- **Cannot be seen from here:** the page of a signed-in admin.

## Found while it was built, and mended before the install

- **A5:** the rule that keeps a share's chart in its view took the setting "Marks on the price" away with it: a saved parameter is dropped where the list it is read by does not hold it. The list holds every setting now.
- **A phone (KS-01):** the sentence was cut at 360 px, a coin's behind three dots: "Sell 73%", "Usual flow", "Followed" under the indicator's name, measured at the edge where it is cut.
- **A share's pane:** title, filters and figures left the bars 14 px: it is as high as they need now.
- **Words:** version 3 of the mock-up called a flow "the largest flow in 300 candles" that was the second largest (HYPE, 25 December 13:00); a flow of ordinary size (larger than 76 % of the days) was called small.
