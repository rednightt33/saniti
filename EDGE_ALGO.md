# EDGE algo: how it works end to end, and how to add an algorithm

The user, 2026-12-17: "kalo ada algo baru, might need to check it as well how to add it jadi gampang kalo mau tambah hal
baru. buat docs mdnya as reference." Read this before adding, changing or removing an EDGE algo algorithm (A1-A7 today),
and update it in the same commit as such a change. The study, the user's choices and the open decisions are in
`FUTURE_PLAN.md` EDGE-ALGO-FLOW and `EXEC.md` EXEC-EDGE-ALGO-FLOW (register rows UD274-UD320).

## 1. What it is

EDGE algo adds lines and marks to the Terminal's Flow Timeline (lab: the beta, the admin only). Per stock, the database
picks "members" (one broker on one investor side, Foreign or Domestic clients) from the Regular board's broker flows, once
a month, from the 250 sessions before the pick, and computes per session the values the page draws:

| Id | Name | Kind | Where it is computed (`edge_algo_ticker`) | Stored in |
|---|---|---|---|---|
| A1 | Followers | line | the pick (Corr. of net/traded value with the return) and the day's net of the followers | `edge_algo_member` role F, `edge_algo_day.followers_value` |
| A2 | Absorbers | line | the same, the other side | role A, `absorbers_value` |
| A3 | Price-explained | dashed line + band | OLS fit of the followers' flow on the return; 10-session gap in SD units | `edge_algo_pick.fit_*`, `expected_value`, `resid`, `gap_z`, `gap_mark` |
| A4 | Correlation break | mark (unproven) | Fisher z of the followers' Corr. over 20 against 60 sessions | `price_z10`, `break_*` |
| A5 | Style switch | triangles (rare, unproven) | candidates whose 20-session Corr. turns negative while buying a fall | role S, `switch_*`, `price_z20` |
| A6 | Below cost | mark + cost dots on the price (unproven) | members still buying under their own 60-session average buy price in a fall | `under_*` |
| A7 | Valley divergence | mark (unproven) | a lower swing low with the followers net buying between the lows | `valley_*` |

The exact rule, every number in it and the reason for each is the header of
`database/migrations/20261215_100_edge_algo.sql` (lines 1-110). That header is the specification; this file is the map.
No rule lives in the publisher or the page: they carry and draw what the database wrote.

## 2. The flow, from the data to the page

```
Feature_05_Foreign_Domestic_Broker_Detail (Regular board)   Price_Stock_Indonesia_IDX (final daily)   idx_event_annotation
                        \                                     |                                       /
                         refresh_edge_algo(through, mode, recompute, tickers)   (SQL, SECURITY DEFINER)
                           └─ edge_algo_ticker(ticker, from, through)  per stock: sessions, return, picks, members, days
                         -> edge_algo_pick, edge_algo_member, edge_algo_day                 (rule_version = 1)
                                       |
           terminal-publisher, step `edge_algo` (apps/terminal-publisher/edge_algo.py, publisher.py publish_edge_algo)
                         -> algo/{ticker}/recent|older.<sha>.json.gz + the manifest entry `algo`
                                       |
           terminal-api /bundle {"algo": true} (unlimited caller only: the lab)  ->  edge-bff  ->
           Terminal, lab build: app/algo/model.ts (joins the parts), edgeAlgo.ts (pop, lines, marks, legend, Members;
           on a phone the legend's list folds into one row with every line's mark: `S.shut`, `.ea-fold`)
```

| Piece | File | What it owns |
|---|---|---|
| Tables, functions, grants, catalog | `database/migrations/20261215_100_edge_algo.sql` (applied 2026-12-16) and later forward migrations (`20261216_100_edge_algo_staged_read.sql`: the read path, written) | the rule and its numbers; who may run and read |
| Publisher step | `apps/terminal-publisher/edge_algo.py` (`DAY_COLUMNS`, `DAYS_SQL`, `part_doc`, `parts`, `refresh`), `publisher.py` (`publish_edge_algo`, `publish_algo`) | when it refreshes, what the file carries, the two parts |
| API | `apps/terminal-api/app/main.py` (`body.algo`, the `algo` files of the manifest) | serving the parts to the lab caller |
| Page (lab only) | `apps/edge-bff/terminal/src/app/algo/` (`model.ts`, `edgeAlgo.ts`, `algo.css`, `index.ts`), `src/app/algoHooks.ts`, alias `@edge-lab-algo` in `vite.config.ts` and `tsconfig.json` | drawing, the choices (`LINES` in `edgeAlgo.ts`), the Members window |
| Telegram | telegram-monitor step name `edge_algo` | the run report |

## 3. When it runs (automatic)

- A broker round that wrote new data signals telegram-monitor, which presses Run Now on terminal-publisher
  (`publisher.py` header, EXEC-PUBLISH-FLOW); the 07:30 and 19:00 WIB runs are the safety runs. In mode `daily` the step
  calls `refresh_edge_algo(<broker date>, 'daily', <recompute>)`: every stock with Regular sessions after its last stored
  one; a new pick on the first session of a month; a stock whose price history was pulled again from that year
  (`edge_algo.recompute_plan`); a stock whose stored corporate-action adjustment is not the one of the day, from that
  session; a new listing (broker rows within 400 days) from its first session. Then the files of the stocks that changed.
- Not automatic (decided): broker data of older dates rewritten by a round (UD304: mode `broker-range` with
  `TERMINAL_FROM`, or a recompute); an older stock without rows (answered `not_built`: a full build of it, below); a rule
  change (a new `rule_version` and a full build).
- Manual full build: `TERMINAL_PUBLISH_MODE=edge_algo` (`TERMINAL_TICKERS` for some stocks) with `--skip-deploys`, a CLI
  upload of the code the publisher runs, Run Now, then `daily` again and a second upload (two deploys: the user's go,
  AGENTS.md "Deploys"). A large job: AGENTS.md "Postgres memory after large updates". The first build (2026-12-16) took
  95 minutes for 862 stocks with Postgres at 8 GB; at 2 GB the applied functions took 43-295 s a stock (ERRORS M822: the
  planner walked the `trade_date` index for one stock's date range). Migration `20261216_100` (written) measured 145 s for a
  batch of 40 at 2 GB with the cache dropped (about 50 minutes for every stock). Measure a full build on dev's layout and
  limit before promising a time.

## 4. Adding an algorithm (A8, ...)

Order: study and the user's choice first, then the database, the file, the page, the checks. Each step names its test.

1. **Decide and write the rule down.** The idea, its inputs, its window, its threshold, what is drawn, and why, in
   `FUTURE_PLAN.md` EDGE-ALGO-FLOW; the user's choice and words in `EXEC.md` (an approval is recorded in the same task).
   A new algorithm enters as **lab** and is described as **unproven** until the large test (§6) says otherwise (UD275,
   UD305). Ask before building when a design value is open (AGENTS.md "Questions to the user").
2. **Point in time.** Every value of session t may read data up to t only; a mark known later (A7: three sessions after
   the low) is written on the session it becomes known. Members must be chosen before the window they are tested on (A4:
   the pick in force 79 sessions earlier).
3. **Database: a forward migration** (never edit an applied one):
   - new columns of `edge_algo_day` (or a new table when the grain differs), expand-only; their `Column_Catalog` rows
     (units, NULL rule) and the `$check$` count; the header of the migration states the rule in the same words as step 1;
   - `CREATE OR REPLACE FUNCTION public.edge_algo_ticker(...)` with the new block (the whole definition: keep
     `SECURITY DEFINER` where it is, the owner, the grants). Read the broker rows from `ea_src` and the sessions from
     `ea_s`, as the other blocks do; never a new per-stock read of Feature 05 (ERRORS M822);
   - if the rule of an existing algorithm changes, bump `c_rule` in both functions and `RULE` in `edge_algo.py`: a new
     rule version is a full build, and the old rows stay until it is complete.
   - Test: `apps/terminal-publisher/tests/test_edge_algo_sql.py` (a throwaway PostgreSQL 16:
     `PUBLISHER_TEST_POSTGRES_URL`). Add a made-up stock that must mark and one that must not, the point-in-time test (a
     rebuild on data cut at t equals the stored row t), and the daily path against the full build. Load the new
     migration's `FUNCTIONS-BEGIN/END` block in the fixtures after the older ones.
4. **Publisher file:** add the columns to `DAYS_SQL` and `DAY_COLUMNS`, and to `part_doc` (a per-session column, or a
   dictionary by marked session like `break`, `under`, `valley` when the detail is only on marks); a new file field is
   additive (the page reads `FORMAT`; an old page ignores an unknown field). Test: `tests/test_edge_algo.py`.
5. **Page (lab only):** `model.ts` (`Days`, `DAY_KEYS` or the dictionary, its parse), `edgeAlgo.ts` (`LINES`: key, name,
   id, one plain sentence; the drawing; the legend value; a Members tab and its foot text when the mark has members),
   `algo.css` (colours from the design system tokens; no blue except interaction). Rules: `CHART_INTERACTIONS.md`,
   `UI_TABLES_LAYOUT.md` (add the compliance rows), `.claude/skills/edge-design-system/`. Tests:
   `apps/edge-bff/terminal/tests/data/edge_algo.test.ts`; the look check `verification/terminal_api/terminal_look/
   look_check11.mjs` EDGE algo step on a lab build (`npx vite build --mode lab ...`, fonts beside it,
   `TERMINAL_BUILD=<dir>`) with stand-in parts in its DATA folder; the KNOWN SLOP probe with the pop open (`--click
   '#flEdge .fl-btn'`; text under the opaque pop is a known probe false positive, register R29).
6. **Apply and build:** the migration on dev (DRYRUN then APPLY with `scripts/onboarding/migration_job.py`, each with the
   user's go), the publisher upload, then a recompute of every stock (a full build, or a `refresh_edge_algo` from the
   date the new columns start); records: `DATABASE_CHANGELOG.md`, `RAILWAY_CHANGELOG.md`, `APPLIED.sha256`, the ledger
   row (`from: feature`, `to_check`), `EXEC.md`.
7. **Check against the raw data** before showing it: recompute a few stocks' values from Feature 05 and the prices and
   compare with the rows (the check round of 2026-12-17, `agents_20261217-edgealgo-r1`, is the model).

## 5. Removing or renaming an algorithm

A choice leaves the page first (its `LINES` entry), then the file field (the page must not need it), then the columns
(a forward migration, only after no deployed page or publisher reads them; the live site runs older code on the shared
database: expand-only until then).

## 6. Before a mark becomes a signal: the large test

FUTURE_PLAN EDGE-ALGO-FLOW, "Uji besar": the definition and the criteria written first; members from past data only;
entry at t+1, market-adjusted; events that do not overlap; compared with falls alone; 200 placebos of random members of
similar activity; confidence intervals by month; per stock and per half of the period; the Holm correction across the
algorithms tested together; one confirmation on stocks not used to set the rule. A1/A2 are judged as likeness to the price,
A3-A7 as event tests. Until an algorithm passes it stays lab and its text says unproven; moving it to `preview` or
`released` is the user's call (UD300, `LIVE_PROMOTION.md`).

## 7. Speed and memory

- Feature 05 is stored in date order (5.75 GB, 47 M rows). A read of one stock's history touches pages all over it: read
  many stocks in one statement (the full build's `ea_src` staging) and a single stock with a bitmap scan over exactly the
  window it needs (79 sessions, 250 at a new month), as `20261216_100` does. Never time a build on an extract that fits
  in memory (ERRORS M822).
- The daily step's time is reported by the run's `edge_algo` log line (`seconds=`); the first session of a month is its
  heaviest day.
- Postgres is limited to 2 GB; changing it is the user's call (`scripts/set_postgres_memory.py`, PLAN.md
  PG-MEMORY-SCRIPT, ERRORS M823: pass the memory and the CPU together).
