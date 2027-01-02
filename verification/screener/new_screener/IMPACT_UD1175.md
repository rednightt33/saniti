# What else can this install touch? (EXEC UD1175, `419b0fd9d`, on the beta since 2027-01-02 11:20 UTC)

The user, 2027-01-02: "Once deployed jalankan 2 prompt terlampir" (a discovery of everything a change can reach, and a validation by criteria with a baseline). Both came while the install was being measured. K1 to K8 (`CRITERIA_UD1175.md`) were
written before the install; R1 to R11 below were written after it and **before any of them was measured**. Results: `RESULT_UD1175.md`.

## Who uses what was changed (read from the code: imports, routes, callers)

| Changed | Reached directly | Reached through it, outside the request |
|---|---|---|
| `screener-table/src/screen.ts` (`blocks`: where a corporate action is not decided), `deals.ts` (how the broker days are read), `payers.ts`, `patterns.ts`, `page-catalog.ts`, `words.ts`, `say.json`, `server.ts` | the new Screener; the AI Screener (lists, tables, "Understood as", Save, Open in Screener) | the chat beside a chart in the Terminal; the connector for Claude (13 tools); the samples a visitor is shown (`edge-bff/app/examples.py` asks `/v1/screen`); the patterns the pattern-worker sends every four minutes (`/v1/patterns`); the table the engine makes again when its own code changes; the watch of the engine's health (`table_health.py`, Telegram) |
| `edge-bff/shared/broker-picker.ts` (three functions added, none changed) | the new Screener, the AI Screener | Broker P&L, Leaderboard, the Backtest, the old Screener: the same file is in their bundles |
| `edge-bff/shared/screen-columns.ts` (`keyOf`, `figureOf`: a number, two days) | the columns of both Screeners | columns a browser kept before; the engine's own `words.ts` and `chat.ts` |
| `edge-bff/app/screener2_rights.py` (`x`, `dates` let through) | what an account may ask | the connector's own list of what it refuses |
| `edge-bff/app/ai_trader.py`, `strategy_monitor` | - | of another session, on the beta since 10:43 UTC with its own criteria; not part of this |

Shared resources: one Railway volume and 160 MB of heap in `screener-table-beta`; terminal-api's published files (read when a publication or the engine's code changes); no table of PostgreSQL is read or written by these changes. The live site has an engine of its
own (`screener-table`) and a page of its own, both on branch `live`.

## Criteria

| # | What must hold | Baseline | Target | Where the target comes from | How it is measured |
|---|---|---|---|---|---|
| R1 | Every figure of every indicator is what it was | the engine of before (`9b8d62a8b`) on the figures of 23 December | 0 differences | "fokus juga kepada kebenaran data" | every indicator, every filter, every choice of each setting, both engines on the same files |
| R2 | Answers that were given before open again as they were | the same | 0 differences, but for names M2078 mended | the same | the requests of the earlier trials (`/v1/ask/again`'s own road) on both engines |
| R3 | The connector's tools answer | none (not timed before) | 13 of 13 answer on the beta | they worked before | one call of each on the beta |
| R4 | The four pages that share the picker of brokers | their suites before | all pass; types clean | AGENTS.md, rule 4 | unit and browser suites |
| R5 | The Screener's page is as quick and as light | the build of `2d618cef4` on the same machine and data | first rows 1 s, a change of view 100 ms, Screen now 250 ms, script below 160,000 bytes | `PAGE_PERFORMANCE.md` | both builds in a browser against one engine |
| R6 | The other ways through both pages, the phone, the chat beside a chart | their suites | all pass | AGENTS.md | browser suites |
| R7 | No new error | the log of the day before | no error or warning line, no restart, nothing unread | `table_health.py` | Railway's log since the install |
| R8 | The neighbours carry no more | the hour before | edge-bff, terminal-api and Postgres within what they used that day | the user's rule on memory and cost | Railway's metrics |
| R9 | What runs by itself goes on | the run of 09:55 UTC | the table made again with every stock, patterns taken in | the engine's README | the log |
| R10 | The live site is as it was | `f2f7c047d`, `e5c18d9b` | the same, no deployment | the user: beta only | `/version`, the deployments |
| R11 | Errors mended before stay mended | ERRORS M1814, M2039, M2077, M2078, M2079 | none back | `ERRORS_AND_SOLUTIONS.md` | their tests, and the beta |
