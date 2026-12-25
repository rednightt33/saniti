# Stage 0: measuring the new Screener's backend (EXEC.md EXEC-SCREENER-SIMPLE)

The user's go, 2026-12-25: "kita bisa mulai dari tahap 0"; then "Kita work the backend dulu". Nothing here is part of the app. The published files are read from a folder
outside Git; no figure of the market is written into the repository.

| File | Role |
|---|---|
| `jobs.ts` | every figure of `../catalog.json` as the current Screener's own test: 1,946 jobs (1,787 without a chosen broker, 159 for each broker) |
| `calc.ts` | computes the jobs with the Screener's modules (`metrics.ts`, `condition.ts`, `calc/*`), stock after stock; `plain`, `broker`, `check` |
| `pack.ts` | the figures put by figure instead of by stock: `table.bin` and its list |
| `serve.ts` | the small server on that file |
| `load.mjs` | many people at once: screens of 1 to 5 conditions, a new choice each time |
| `build.mjs` | `node build.mjs <folder>` |

Two shortcuts that leave the formulas as they are, each compared with the plain way:
- **One broker:** the other brokers' rows of a day, investor type and board are summed into one before the formula runs. `check` on two stocks and 121 broker pairs: 596,409 values, none different.
- **A broker's cost since N days ago (FL18, FL19, FL20, FL44, FL45):** each day's cut of the rows is made once for the five (`SHARE=0` turns it off). Equal to the byte on four stocks.

Run it: `node build.mjs D`, then for part 1 to 4 `node D/calc.mjs <data> D 1/4 plain 90` and `broker 90`, then `node D/pack.mjs D` and `node D/serve.mjs D 7001`.

## Results (2026-12-25; 4 processors, 862 stocks, 121 broker days made of the 60 files at hand)

| What | Figure |
|---|---|
| Everything, four processes | 530 s (190-197 s without a chosen broker, 318-331 s with), 0.77-0.83 GB a process |
| Table | 590 MB, 15,835 series, 143.6 million figures; its list 0.4 MB |
| Server on the plain file | 53 MB idle, 103 MB under load; 50 people asking every ~2 s: median 2 ms, 95% 22 ms (97 ms with nothing in the system's memory); without a pause 2,593 answers a second |
| The same table in DuckDB (`@duckdb/node-api`, 2 threads, four connections; made in a folder outside Git) | 116 MB idle, 449 MB under load; median 6.6 ms, 95% 141 ms; without a pause 333 answers a second. A query of its own for each condition; one query for all was not tried |
| The two compared | 600 random questions, 2 different: stocks standing on the limit itself |

Not measured: Trade Flow (its file is not in the folder used), I67 (reads hourly prices), Railway's processors and disk, more than 50 people.
