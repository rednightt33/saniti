# When is this install "working"? Written before it, 2027-01-02

The user, 2027-01-02, while the last test ran: "detelah deploy kau verify that its working. define kriteria works before hand." What follows was written before anything was installed and is not changed afterwards; the
result of each line is written into `RESULT.md` beside it, a failure included. It covers the alerts on Trade Flow (FL58 to FL62) and the band of Institutional vs Retail Net (FL34), the price against an Anchored line (M2069), the
release of broker data (M2070), and an alert on a line drawn in a pane (M2073).

| # | What must hold | How it is measured | Passes when |
|---|---|---|---|
| K1 | The right version runs | the beta's `/version`; the deployment of `alert-worker`; the live site's `/version` | beta and engine on the same new commit, both SUCCESS; the live site still `f2f7c047d` |
| K2 | The page is the one that was tested | the files the beta serves for the Terminal against those of the tested build | the same files, or browser paths 32 and 33 pass on the served ones |
| K3 | The engine is well and the alerts of before are read | `/health` and its log, 10 minutes or more after the start | `ok`, no source failing, the beta's alert fed, 0 unreadable, 0 blind, no reading over its budget, no error line |
| K4 | The running engine takes every new alert and refuses what could never ring | `trade_ask.mjs` asks it itself (`/v1/validate`), nothing stored | 59 of 59 taken, 5 of 5 refused with their reason |
| K5 | It rings on the right days | the installed code on the published files of BBRI, GOTO, ANTM and MDKA, against a count made from the database's rows without our formulas | 0 days different over the last 40 sessions, every condition |
| K6 | No figure is missing | every Trade Flow line, the band and an Anchored line on ten stocks, on the newest day with brokers and HAKA/HAKI | every reading has a figure |
| K7 | It rings by itself on live data | the installed engine's loop on live coins, which trade at the weekend, with alerts on lines drawn in a pane, close by close | at least one rings; each ring and each silence agrees with the figure of that candle |
| K8 | Memory is no worse | Railway's figure of `alert-worker` before and after | the highest of the 30 minutes after the start is not above the highest of the day before |
| K9 | Nothing else changed | the deployments this push started; CI read once at the end | only `edge-bff` and `alert-worker`; no check red that was green before |

- **Not working, and put back at once** (`alert-worker` to `c215c8efc`, `edge-bff` to `09a679ac`): K1 or K3 fails, or K5 shows one wrong day.
- **Not called working:** any other line that fails, until it is mended and measured again.
- **Cannot be seen today, and is said so:** a Trade Flow or band alert of a share that rings by itself. It is read once a data day, and the newest day with HAKA/HAKI is 2026-12-23: the rounds of 28, 29 and 30 December wait for the
  user's Stockbit token. K5 stands in for it until the first new day; that day's first reading is the proof and is added to `RESULT.md`.
