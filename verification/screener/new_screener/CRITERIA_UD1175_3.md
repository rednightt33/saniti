# When is the third install "working"? Written before it, 2027-01-02

What goes to the beta: the sums of the brokers read in few pieces of the disk (ERRORS M2082, second part, `f0b8da759`), a menu that is there before it is pressed (M2091), the units and names in the menus (M2092), and how a filter starts (M2093). With them the sleep of the engine (EXEC UD1183), lines `T`, written the same day before the install.
`K`, `N` and `R` are the lines of `CRITERIA_UD1175_2.md` and keep their limits word for word; `D` are new. Nothing here is changed after the install; each result goes into `RESULT_UD1175.md`, a failure included. Every question is asked without a model.

| # | What must hold | Before (the beta on `4c4b09c7b`) | Passes when | How it is measured |
|---|---|---|---|---|
| K1 | The right version runs; the live site untouched | engine `e38cd376`, page `add91ea0` | both new and SUCCESS; `live` `f2f7c047d`, `screener-table` `e5c18d9b` | `/version`, Railway's deployments |
| N1 | The top brokers of a stock, of a sector, of every stock | every stock **13.2 s**, the banks over 60 days **4.45 s**, a stock 0.05 s | 3 s or less each, from a cold disk, the same answers | `top` of `payers_live.py` |
| K3 | Memory | 110 MB before; **335 for a minute** beside the top brokers; 131 to 184 after | at most 100 MB more than before the questions, while and 30 minutes after, N1 among them | Railway's figure, a point a minute |
| K2 | Loaders over 5 to 240 days and since January 2025 | 1.24, 1.50, 1.22, 0.33, 0.46, 0.60, 0.64 s | each 3 s or less | the same questions |
| K4 | Nobody else waits | 0.15 s beside the top brokers, 0.67 at the longest | 1 s or less beside every question | `/health` asked without pause |
| K5 | No figure changed | the 26 sums and the stock-by-stock lists of the second install | the same, every one | `payers_live.py`, `each` |
| K6, K7 | The card and the AI Screener agree; what was there goes on | 13 of 13; RSI 10 1.37 s, RSI 17 1.46, price change 0.27 | 13 of 13; 3 s or less; the saved screens the same | the same questions |
| D1 | A menu opens at once | each press waited for the service (14 to 83 ms of it, and the way there and back) | a press on a chip of the newest answer sends no request for the menu; one request for all the chips after an answer | Railway's log of the page while the user opens some (needs the user's login); in a browser here on the same build |
| D2 | The units of the menus | MACD "0 Rp" | the service gives MACD, its histogram, Momentum, AO, Far from Average, Chaikin and Klinger without a unit, Relative volume in ×, and ATR in Rp | `/v1/ask/parts` asked inside Railway |
| D3 | The menus of a whole answer are cheap | - | six parts in 200 ms or less | the same |
| D4 | No stock list of a saved screen changes | the 13 saved screens | the same, every one: only how a new filter starts was changed | `payers_live.py`, `screens` |
| T1 | The engine sleeps | never: 1,461 calls of a clock in 49 hours | asleep 15 minutes or less after the last question | the deployment's status (`SLEEPING`) and the log's "Stopping Container"; never Railway's memory chart, which goes on with the last figure of a stopped container |
| T2 | It wakes for a question | it was never asleep | the first question of a sleep answered without an error in 8 s or less, 3 of 3 | timed in the caller (`orc-test-runner`), by the way edge-bff asks (`app/wake.py`) |
| T3 | A new publication is calculated with nobody asking | at most a minute after it came | the table of it in use 15 minutes or less after `finished_at` | the log: `table_in_use`, `published_at` |
| T4 | Nothing wakes it for nothing | - | in one night, as many starts as new publications, new scans, the evening's reading and questions together | the log's "Starting Container" beside edge-bff's and the publisher's |
| T5 | The alarms | 0 in the days before | no false one in 24 hours; an engine that fails, does not wake or has old prices is told all the same | Telegram's log; `tests/test_table_health.py` |
| K8, R3, R7, R8 | The connector, its 13 tools at once, no new error, the neighbours | all held | all hold | as before |

- **Put back at once** (`screener-table-beta` to `e38cd376`, the page to the commit it runs right before the install, `644072a80` when this was written, which another session installed at 14:51 UTC; the sleep off): K1 or K5 fails, the engine stops answering or does not wake (T2), or a new publication has no table (T3).
- **N1, K2, K3, K4 or K7's seconds over the limit:** no paid question; the user is asked first. All within: at most five paid questions, their right answers written down before.
