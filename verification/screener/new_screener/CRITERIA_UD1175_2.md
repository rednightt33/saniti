# When is the second install "working"? Written before it, 2027-01-02

What goes to the beta: two years of a price paid read by the month, nobody waiting for the disk, the system's file cache given back (ERRORS M2077 fourth part, M2082), the connector's instructions (M2083), and what a page older than the site says (M2084).
`K` and `R` are the lines of `CRITERIA_UD1175.md` and `IMPACT_UD1175.md` and keep their limits word for word; `N` are new. Nothing here is changed after the install; each result goes into `RESULT_UD1175.md`, a failure included. Every question is asked without a model (`payers_live.py`).

| # | What must hold | Before (the beta on `419b0fd9d`) | Passes when | How it is measured |
|---|---|---|---|---|
| K1 | The right version runs; the live site untouched | engine `1d6e2359` | engine and page on the new commit, both SUCCESS; `live` `f2f7c047d`, `screener-table` `e5c18d9b` | `/version`, Railway's deployments |
| K2 | Loaders over 5, 20, 40, 120, 240 days and since January 2025 | 0.37, 0.81, 1.19, 1.50, 2.08, **3.39 and 3.42 s** | each 3 s or less, the first time | the same 13 questions |
| K3 | Memory | 123 MB at rest, 205 after these questions; **1,118 for 17 minutes after one for the top brokers** | at most 100 MB more than before the questions, while they are worked out and 30 minutes after, the top brokers of N1 among them | Railway's figure, a point a minute |
| K4 | Nobody else waits | 0.15 s; **18.6 s beside the top brokers** | 1 s or less beside every question, N1's too | `/health` asked without pause |
| K5 | No figure changed, but where a broker had sold all it bought | sums of 13 questions and 13 saved screens; each stock of three long stretches | the same sums; stock by stock the same gap, line and names, but for stocks whose old answer names a loader that holds less than one share over the stretch, each of them checked by hand against the published day files | `payers_live.py`, `each` before and after |
| K6 | The card and the AI Screener say the same | the same stocks in all 13 | the same | each question both ways |
| K7 | What was there goes on | RSI 10 1.08 s, price change 0.08 s | 3 s or less; the saved screens the same | the same questions |
| K8 | The connector has no setting of brokers, no loaders | none | none, and `how_to_ask` names no indicator that is refused | the connector itself |
| N1 | The top brokers of a stock, of a sector, of every stock | a stock 18.6 s, every stock 12.7 s, the banks over 60 days 5.35 s, the first time | 3 s or less each, from a cold disk, and the same answers as before | `top` of `payers_live.py` |
| N2 | The months are made without a download | - | the log names the days kept, none fetched again; the disk at most 30 MB more | Railway's log and volume |
| N3 | A page older than the site says so | "Try again", nine times over | the page of before, held open over the install: a chip says "Reload to go on", and after it the menu opens | needs the user's login: in a browser here on the same build, and by the user on the beta |
| N4 | The names beside the line are those the line is of (ERRORS M2085) | wrong for half the stocks on a day when prices and broker data end together; right today, for the prices run on | today's names as before (`each`); as of a past day the names of three stocks equal a count by hand from the published day files | `each`; `/v1/ask/change` as of a day |
| R3 | The connector's tools | 10 of 13 at once, 13 of 13 one by one | 13 of 13 in one go | one call of each, together |
| R7 | No new error | three "cannot be reached" | none of the engine, no restart | Railway's log |
| R8 | The neighbours carry no more | edge-bff 229 MB, terminal-api 350, Postgres 482 | none more than 50 MB over that because of this | Railway's figure |

- **Put back at once** (`screener-table-beta` to `1d6e2359`, the page's code to what ran before): K1 fails, a figure differs that K5 does not allow, or the engine stops answering.
- **K2, K3, K4, K7's seconds or N1 over the limit:** no paid question; the user is asked first. All within: at most five paid questions, their right answers written down before.
