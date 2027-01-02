# When is Liquidation Levels "working" on the beta? Written before its install, 2027-01-02 (EXEC UD1178)

The user, 2027-01-02: "detelah deploy kau verify that its working. define kriteria works before hand." The result of each line goes into `RESULT.md` beside it, a failure included; this file is not changed afterwards.

| # | What must hold | How it is measured | Passes when |
|---|---|---|---|
| L1 | The right version runs | the beta's `/version` and `/ready`, the live site's `/version` | the beta on the new commit, ready 200; the live site still `f2f7c047d` |
| L2 | The public Terminal has nothing of it | the files the beta and the live site serve to anybody | the word "Liquidation Levels" is in none of them (it is in the lab build, which a signed-in admin alone is given) |
| L3 | Its figures are right on what is published now | the installed code on the published files of BTC, ETH, HYPE, CVX and PEPE and their live rows, beside a count written apart | the same levels on every coin, no coin without a zone on both sides unless the price has just passed them |
| L4 | It follows the market | the same code twice, ten minutes apart, on live rows | the levels the price reached in between are gone, the others stand |
| L5 | Nothing else changed | the deployments this push started; the other indicators' browser paths on the installed commit; CI read once at the end | `edge-bff` alone; no path and no suite of code red that was green before |
| L6 | It is light | a drag and a zoom of 5 minutes of BTC over a month, each view, beside the chart without it | the longest frame under 50 ms in every view |

- **Put back at once** (`edge-bff` to the deployment before): L1, or L2, or a wrong level in L3.
- **Cannot be seen from here:** the page of a signed-in admin. The user's own look closes it: a coin, Indicators, "Liquidation Levels".
