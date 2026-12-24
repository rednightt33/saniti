# Cutting the wall-clock time of the daily feature round (steps 3-8)

Date of the measurements: 2026-12-15, 10:57-11:50 UTC, on the real database through pgweb (read-only, 30 s per
statement). Nothing was written to the database, deployed, or pushed. Prototypes and outputs are in
this folder (`verification/stockbit_daily_speed/`).

## 0. Verdict

- **70-90% is reachable without changing a formula.** Estimate for a 1-date round, steps 3-8: about 58 min today
  (45-50 min by the coordinator's estimate) to about 6-7 min at 4 vCPU, a cut of about 86-89%. The two largest parts
  of that are measured on the full universe; the INDEX and Radar parts are estimates built from measured pieces
  (section 5 marks each number).
- The values stay identical. The new Feature 02 and Feature 06 queries were compared with the stored rows of **every
  ticker traded on 2026-12-11** for a 1-date case and a 24-date case (`EXCEPT ALL` both ways, 0 rows), and with the
  current function's own query on 12 ticker/date cases (0 rows). The INDEX Feature 02 rows of all 77 entities were
  compared by row hash (equal). Section 4 lists what was and was not tested.
- **8 vCPU adds little over 4**: about 1 min per round at most (estimate). The database is limited by the disk, which
  reads about 37 MB/s (measured three ways, section 2.3), and by the 2 GB memory cap, not by CPU. A parallel-worker
  test of the full changed-date query gained 7% (23.6 s to 22.0 s on a 4.6-month slice).
- Three mechanisms cause almost all of the time. Each has a general fix:
  1. Window statistics are computed for every row of the 312-session warm-up, for every broker pair, although only
     the newest date is written (Feature 02, 06, 07 and the INDEX copies).
  2. The INDEX steps rebuild 18 months of input from raw rows every day although the same rows are already stored
     and verified in `Feature_05_..._INDEX`.
  3. One call and one new connection per ticker, one after another (about 2,700 connections a round).

## 1. What the database holds (measured)

| Table | Heap | Indexes | Rows | Note |
|---|---|---|---|---|
| `Feature_02_Broker_Rolling` | 11 GB | 4.0 GB | 47.0 M | pkey `(ticker, market_board, broker, investor_type, date)` 3.6 GB |
| `IDX_Broker_Summary` | 6.2 GB | 3.9 GB | 45.2 M | pkey starts with `"Date"` |
| `Feature_05_..._Broker_Detail` | 5.75 GB | 4.3 GB | 47.0 M | pkey `(ticker, trade_date, ...)` 3.9 GB; `trade_date` index 311 MB |
| `Feature_02_..._INDEX` | 1.9 GB | 0.66 GB | 6.8 M | |
| `Feature_05_..._INDEX` | 0.98 GB | 0.62 GB | 6.8 M | 8,425 rows a date for 77 entities |
| `Feature_06_Foreign_Domestic` | 1.28 GB | 0.11 GB | 2.3 M | |
| `Feature_03_Stock_Broker_Daily` | 0.76 GB | 0.33 GB | 2.35 M | |
| `Feature_07_Radar_Measure` / `_Result` | 85 / 112 MB | 15 / 65 MB | 0.24 M / 0.81 M | |

- PostgreSQL 18.7, `shared_buffers` 128 MB, `work_mem` 4 MB, `max_parallel_workers_per_gather` 0 (global), `jit` on,
  `effective_io_concurrency` 16, `io_method` worker.
- Rows per date: Feature 05 holds 20,141 to 22,696 rows for 856-869 tickers (2026-12-01..11); the raw table 21,003
  rows for 1,122 symbols on 2026-12-11. A daily round therefore **writes about 20,000 Feature 02 rows**, about 23 a
  ticker, while the window it reads holds about 6.7 M Feature 05 rows (312 sessions).
- No index is missing for the per-ticker reads. I propose no new index.
- Autovacuum has never run on Feature 05, 02, 03 or 06 since the statistics began (`last_autovacuum` empty;
  `n_ins_since_vacuum` 541,233 on Feature 05). An index-only scan of the newest sessions therefore fetches the heap:
  70,216 heap fetches for 325,626 index entries in one 30-ticker batch (21.6%).

## 2. Where the time goes today

### 2.1 Step timings

| Step | Today | Source |
|---|---|---|
| 2. changed-date FULL plan | 332 s and 382 s | `Monitoring_Stockbit_Update.features.plan_full_seconds`, rounds of 2026-11-09 and 2026-12-13 |
| 3. Feature 05 | < 1 min; the INSERT's query 65 ms a date | given; `p0/jit.json` |
| 4. Feature 02 | about 33 min (2.2 s a call) | given |
| 5. Feature 03 | 0.13-0.16 s a date | `p0/jit.json` |
| 6. Feature 06 | 0.24 s a ticker with JIT, 0.12 s without (12 tickers) = about 3.5 min for 894 calls with JIT | `p0/jit3.json`; total is an estimate |
| 7a. INDEX IHSG | 309 s (24 dates) and 379 s (1 date) | `index_result.seconds` |
| 7b. INDEX entities | 2,468 s for 24 dates at 1 vCPU; about 15 min for 1 date | `index_result.entities.seconds`; given |
| 8. Radar | 166.6 s for 889 tickers and 43 days | `features.radar.seconds`, round of 2026-12-13 |

The 24-date round of 2026-12-13 (1 vCPU) spent 4,831 s (80.5 min) in steps 3-8: features 2,269 s minus the plan's
382 s, IHSG 309 s, entities 2,468 s, Radar 167 s.

### 2.2 Inside the INDEX steps (Railway logs of the 2026-12-13 round, deployment `72bb9a05`)

- **IHSG, 309 s**: the 18 `raw_month_staged` events add up to 253 s (82%). Feature 02 for 471 broker pairs took 18 s
  (15:43:01 to 15:43:19), the checks 6 s, the writes 10 s.
- **Entities, 2,468 s**: four batches. Re-staging took about 8.6 + 5.4 + 6.9 + 1 min = about 22 min (53%); each month
  costs 30-35 s per batch. The 76 `entity_validated` events report 4.4-17.7 s each (about 910 s in total), of which
  `f02_seconds` is 3.1-13.1 s (about 660 s). Checks, prices and writes take the remaining 3-9 s an entity.

### 2.3 The disk, not the CPU, is the limit

- Reading the stored INDEX window of all 77 entities cold: 63,449 pages (496 MB) in 13.5 s = **37 MB/s**.
- The FULL plan reads about 13 GB in 382 s = 34 MB/s.
- The FULL plan's query on a slice (dates from 2026-08-01, 2.34 M source rows): 23.6 s with no parallel worker, 22.0 s
  with 3 workers launched on each of the three scans. Sessions waited on `AioIoCompletion`.
- A first pass of the Feature 06 prototype on a cold cache took 92 s at 4 connections; the same query after Feature
  02 had read the same Feature 05 pages took 29-31 s.

### 2.4 Root causes found in the plans

- Feature 02 (already measured by the earlier work, confirmed here): the function builds the dense grid for **every**
  broker pair of the window and evaluates the 252-row history frame for all 312 sessions. Only pairs with a row on
  the written date are needed. BBCA..BJTM batch: 873 written rows, 272,376 dense rows for the written pairs alone.
- Feature 02's dense join: the planner picked a merge join on `(ticker, date)` with the broker keys as a join filter,
  2,794,732 rows removed by the filter for 4 tickers. With `enable_mergejoin = off` it hashes on all five keys
  (45 ms).
- Feature 06's anchor query (`DISTINCT ON (market_board) ... ORDER BY market_board, trade_date DESC`) reads every
  older Feature 06 row of the ticker to return one row a board: 3,259 page reads for 15 tickers in a cold run, 39%
  of that statement's reads.
- Feature 06 and Feature 07 use the same pattern as Feature 02: `array_agg`, `avg`, `stddev_samp` over a 252-row
  frame for every session of the warm-up (13 history windows in Feature 06, `refresh_feature_06.sql` w3).
- The runner (`apps/stockbit-updater/refresh.py:140-146`) opens a connection for every call; lines 247, 267 and 302
  loop over the tickers one at a time.

## 3. Proposals, ranked by time saved

### P1. Feature 02: evaluate history only for the rows that are written, many tickers per statement

- **Root cause (verified)**: section 2.4, first two bullets. Per ticker today 1.8 s (JIT off) to 2.2 s (JIT on).
- **Class of the problem**: a table whose rows carry a statistic over a long look-back (z-score, percentile, rolling
  sum) and whose daily refresh recomputes the statistic for the whole warm-up. Feature 06, Feature 07, the INDEX
  copy of Feature 02 (`backfill_feature_02_v2.INSERT_TICKER`) and any future cross-asset or macro table with a
  252-session baseline share it. The rule: warm-up rows are inputs; per-row window statistics are evaluated only
  for rows that are written.
- **Fix (functions)**: prototype `fable/f02_batch.sql`. Same CTEs and expressions as the function, with four changes:
  1. `pairs` keeps only the broker pairs that have a row at or after `p_from`.
  2. The rolling sums and counts (`rolling`, `complete`) stay as written, over the reduced grid.
  3. The `history` window is replaced: one array per pair (`array_agg(net_value_20d ORDER BY day_no)`), and for each
     written row a slice `[day_no-252 : day_no-1]` fed to the same `avg`/`stddev_samp` in the same order and to the
     same `feature_02_empirical_midrank_percentile`.
  4. A list of `(ticker, p_from)` instead of one ticker; every window is partitioned by ticker too.
  Proposed shape: `refresh_feature_02_batch(p_tickers text[], p_from date[])`, with `refresh_feature_02(text, date)`
  kept as a one-element call of it so one formula text exists. Function settings `jit = off`,
  `enable_mergejoin = off`. The production version should take the history count from `count(v)` in the lateral
  (as the Feature 06 prototype does) rather than the closed formula the prototype uses.
- **Covers**: 1-date rounds and multi-date catch-ups with one code path (the earlier prototype v4 was slower for 24
  dates; this one is not: BBRI+ASLC+AKRA from 2026-11-10 in 2.05 s, against 6.4 s for BBRI alone today). Young
  tickers and a start from the first session. **Does not cover**: the read of the Feature 05 window itself (about
  1 GB a round), which stays.
- **Risks and cost**: memory is bounded by the batch: 10 tickers with `work_mem` 16 MB ran the full universe with no
  slowdown (41.6 s against 47.7 s for 30 tickers at 64 MB). Locks: the batch takes the same per-ticker advisory
  locks, in ticker order. Float results depend on the order of aggregation; the slice keeps session order, and
  equality was tested rather than assumed. Effort: one migration, the catalog entry, the runner change of P4.
- **Verification**: on dev, write the batch function's rows into a temporary table and compare with the public table
  by `EXCEPT ALL` both ways for the full universe, for one date, for a 24-date range and from the first session of
  at least 20 tickers, before the old path is removed. Keep the runner's existing count check (`refresh.py:251-254`).
- **Permanent.**

### P2. INDEX steps: take the warm-up from the stored INDEX rows, stage raw rows only from the first changed date

- **Root cause (verified)**: `backfill_index_features.stage_raw` (lines 78-122) and
  `backfill_index_entities.read_months` (lines 197-221) re-aggregate `IDX_Broker_Summary` from the 330th session
  before the first changed date on every round: 253 s of IHSG's 309 s, and about 22 min of the entities' 41 min in
  the logged round. The result of that aggregation for the warm-up dates is already stored: the new Feature 02 query
  run on `Feature_05_..._INDEX` reproduced the stored `Feature_02_..._INDEX` rows of all 77 entities (section 4).
- **Class**: a derived table recomputed from raw data when its verified earlier output could serve as the input.
  The same applies to any future aggregate (sector, cross-asset basket) built from member rows.
- **Fix (data model and scripts)**:
  1. Warm-up broker rows (`bulk5`) come from `Feature_05_..._INDEX` for dates before the first changed date; raw rows
     are staged only from that date (0.29 s for one date, measured).
  2. Feature 06 of an entity needs the frequency coverage counts, which `Feature_05_..._INDEX` does not hold
     (migration `20261025_001`). 281 of the 355 IHSG sessions since 2025-07-01 have missing-frequency rows, so the
     counts cannot be assumed. Persist the collapsed rows the entities script already builds in memory (`hist6`: one
     row per entity, date, board and investor type with the sums, the coverage counts and the strict frequency
     sums) in a small internal table, about 460 rows a date. IHSG moves to the same collapsed path the 76 entities
     use (`stage6(collapsed=...)`).
  3. Feature 02 of the entities uses the P1 query.
  4. The full re-stage stays as the fallback (`INDEX_FULL=1`) and as a periodic audit.
- **Covers**: the re-staging, and the Feature 02 part of each entity (3-13 s today, 0.8 s measured for one date,
  1.4 s for 24 dates). **Does not cover**: the per-entity checks, the price features and the writes (3-9 s an entity
  in the logged round), see P6.
- **Risks and cost**: a stale stored warm-up row would now flow into new rows. Guards: the existing per-date totals
  comparison (`refresh.py` `PER_DATE_TEMPLATE`, column `idx`) for IHSG, the existing window check that the broker
  rows summed equal the collapsed rows (`backfill_index_entities.py:286-299`), the accepted-sample comparison, and
  the periodic full re-stage. A retroactive change of the member history is not seen by the stored warm-up; today it
  changes new rows only, so behaviour differs in that case and should be decided. New table: a migration, catalog
  rows, a first fill (about 1 M rows). Effort: medium, two scripts.
- **Verification**: run the new path as a dry run (the scripts' default) beside the current one for all 77 entities
  and compare `calc2/3/5/6` with `EXCEPT`, for a 1-date and a multi-date case, and after a simulated late correction.
- **Permanent.**

### P3. Feature 06: the same technique, and an anchor lookup that reads one row

- **Root cause (verified)**: section 2.4, third and fourth bullets.
- **Class**: as P1; plus "newest row per group" written as `DISTINCT ON` over the whole history.
- **Fix (functions)**: prototype `fable/f06_batch.sql`, generated from the live function text by `fable/mk06.py` so
  the expressions are untouched. History frames become slices evaluated for written rows; the anchor becomes one
  `ORDER BY trade_date DESC LIMIT 1` probe per board; batch signature as P1. The INDEX scripts clone
  `refresh_feature_06` by text (`clone_writer`), so the clone must target the new batch function.
- **Covers**: CPU 0.12-0.24 s to 0.037 s a ticker (warm, 30-ticker batch) and the anchor reads. **Does not cover**:
  Feature 06 still reads the Feature 05 window a second time. A later option is a small persisted per-board daily
  base (as `hist6` in P2), which would make Feature 06 independent of the 6.7 M-row read; not needed for the target.
- **Risks, verification, permanence**: as P1.

### P4. Runner: batches over a few connections, connections reused

- **Root cause (verified in code, cost estimated)**: `refresh.py:140-146` connects per call; `:247`, `:267`, `:302`
  are serial per-ticker loops. The connection cost itself was not measured.
- **Class**: per-entity round trips where the work is independent per entity.
- **Fix (runner)**: a pool of N connections (4 at 4 vCPU), each sending batches of about 10 tickers in ticker order
  (adjacent tickers share heap pages within a date). Steps keep their order and their checks; a failed batch fails
  the step as today. The existing advisory lock of the round keeps the cache-drop cron away.
- **Covers**: Feature 02, 06 and the Radar's per-ticker step. **Does not cover**: steps that are one statement.
- **Risks**: memory, at most 4 heavy statements at once with `work_mem` 16 MB; ordering of writes does not matter
  (disjoint tickers). Parallel gain is sublinear: Feature 02 took 172 s on 1 connection (cache partly cold), 60.4 s on 2
  and 41.6 s on 4.
- **Permanent.**

### P5. Radar: the same two fixes

- **Root cause**: `refresh_feature_07` has the same frame pattern over 400 sessions (verified in the text; 40 ms a
  ticker, so small) and the same per-call loop. `refresh_feature_07_day` runs once per date in order and could not
  be measured read-only (it uses temporary tables); about 2.3 s a day is inferred from the 166.6 s round.
- **Fix**: P4 for the ticker step now; a batch version of the function only if it still matters afterwards.
- **Covers**: the ticker step. **Does not cover**: the day step, which must stay in date order; when the event load
  changes a corporate action, 20 dates are recomputed (about 46 s, estimate).
- **Permanent.**

### P6. INDEX checks and writes per entity (needs the user's decision)

- **Observation (verified in logs)**: after P2, the remaining 3-9 s an entity is `validate2` (a Python loop with two
  queries per broker pair, sampling 9 dates of which only the last is a written date in an incremental run),
  the price features computed over the full history, and `apply_chunks`, which upserts twice and compares per year.
- These are guarantees the user approved, so I only name the options: check the written dates only in an
  incremental run; write price chunks from the first changed date; spread the 76 entities over 2-3 connections
  (they are independent and locked per entity). The before/after table shows the entities with and without the
  last option.

### P7. Changed-date FULL plan

- **Root cause (verified)**: it reads three tables whole, about 13 GB, at the disk's 34-37 MB/s. Parallel workers do
  not help (section 2.3).
- No CPU-side fix exists. The only ways to make it shorter are to read less (which is what the bounded plan is) or
  to give the database more page cache. One option that keeps SHADOW's meaning: start the features on the bounded
  plan, run the full plan after them, and run a second pass if it finds more dates. The round's total stays the
  same and the features land about 6 min earlier, but the full plan then decides after the fact, so it is a change
  of behaviour for the user to decide. Running it at the same time as the features is not advisable: both would
  share a 37 MB/s disk.

### P8. Smaller items

- `VACUUM (INDEX_CLEANUP OFF)` of Feature 05 after its refresh, or a per-table insert threshold for autovacuum, so
  index-only scans stop fetching the heap (suspected benefit, not measured; 21.6% heap fetches observed).
- `jit = off` on the batch functions (already planned for the current ones).

### Considered and not proposed

- **Carrying window state for Feature 02** (the dense 20/60-day sums per pair): about 150,000 pairs times 312 values
  in two or three arrays is over 1 GB of state, rewritten daily. The slices in P1 need no state.
- **More vCPU** as a fix: see section 2.3.

## 4. Equality and timing tests

### 4.1 Equality (new query against stored rows unless stated; `EXCEPT ALL` both ways, `calculated_at` excluded)

| Test | Scope | Rows | Differences |
|---|---|---|---|
| F02, 1 date (2026-12-11) | all 861 tickers | 20,141 | 0 / 0 |
| F02, 24 dates (from 2026-11-10) | all 861 tickers | 516,868 | 0 / 0 |
| F02 against the current function's query | 7 tickers 1 date, 3 tickers 24 dates, 2 tickers 9 dates | 4,522 | 0 / 0 |
| F02 from the first session | CDIA (349 sessions), AADI (480) | 56,035 | 0 / 0 |
| F06, 1 date | all 861 tickers | 974 | 0 / 0 |
| F06, 24 dates | all 861 tickers | 22,636 | 0 / 0 |
| F06 from the first session | CDIA, AADI | 1,560 | 0 / 0 |
| F06 with the one-row anchor | 10 tickers, 1 and 24 dates | 326 | 0 / 0 |
| INDEX F02 from stored `F05_INDEX`, 1 date | all 77 entities | 8,425 | equal **row hashes** (count and sum of `hashtext`), not `EXCEPT ALL`: the 30 s limit |
| INDEX F02, 24 dates | all 77 entities | 204,952 | equal row hashes |

Limits of these tests:
- "All tickers" means the 861 tickers with a row on 2026-12-11; the 2026-12-13 round handled 894.
- The stored rows stand in for the current function's output; the direct comparison covers 12 cases.
- The one-row anchor version of Feature 06 was compared on 10 tickers only; the full-universe Feature 06 tests ran
  the version before that change.
- No ticker on these dates has fewer than 60 sessions; those branches are covered only by the two first-session
  runs.
- Feature 03, Feature 05, the Radar and the INDEX Feature 03/05/06 were not prototyped.
- Timings are SELECT-only (the wrapper computes every column); the DELETE and INSERT are not included.

### 4.2 Timings, full universe of 861 tickers, JIT off

| Query | Connections | Wall | Note |
|---|---|---|---|
| F02 new, 1 date, batch 30 | 1 | 172.2 s | cache partly cold |
| F02 new, 1 date, batch 30 | 4 | 72.6 s, later 47.7 s | colder, then warmer cache |
| F02 new, 1 date, batch 10, `work_mem` 16 MB | 2 / 4 | 60.4 s / 41.6 s and 40.0 s | |
| F02 new, 24 dates, batch 10 | 4 | 98.5 s | 516,868 rows |
| F02 current function | 1 / 4 | 1.78 s / 0.50 s a ticker = about 1,530 s / 430 s | earlier measurement, 16 tickers |
| F06 new, 1 date, batch 30 | 4 | 92.0 s cold; 30.7 s and 29.3 s after F02 | one-row anchor in the last two |
| F06 new, 1 date | 1 / 2 | 80.7 s / 36.7 s | |
| F06 new, 24 dates | 4 | 34.4 s | 22,636 rows |
| INDEX F02 new, per entity | 2 | 0.8 s (1 date), 1.4 s (24 dates) | sum over 77: 61 s and 107 s |

A run with 8 statements at once was not made (the limit for this task is 4).

## 5. Before and after

### 5.1 One-date round, steps 3-8, minutes

| Step | Today | After, 4 vCPU | After, 8 vCPU | Basis of the "after" number |
|---|---|---|---|---|
| 3. Feature 05 and row check | 0.5 | 0.5 | 0.5 | unchanged |
| 4. Feature 02 | 33 | 1.0 | 0.7 | measured 40-48 s for the query at 4 connections; writes and 8 vCPU estimated |
| 5. Feature 03 | 0.1 | 0.1 | 0.1 | unchanged |
| 6. Feature 06 and reconciliation | 3.5 (estimate) | 0.6 | 0.5 | measured 29-31 s at 4 connections; writes estimated |
| 7a. INDEX IHSG | 6 | 1.0 | 1.0 | estimate: 253 s of staging replaced by a 13.5 s read (measured), rest unchanged |
| 7b. INDEX entities | 15 | 2.5-3 (1.5 over 3 connections) | 2.5-3 (1.2) | estimate: staging 9 min to under 0.5; Feature 02 part measured |
| 8. Radar | 1.5 (estimate) | 0.7 | 0.6 | estimate |
| **Total** | **about 58** (45-50 by the coordinator's estimate) | **about 6.5** | **about 5.5-6** | |
| **Reduction** | | **about 89%** (86% against 47.5) | about 90% | |

### 5.2 24-date catch-up, steps 3-8, minutes (rough)

| Step | 2026-12-13 round, 1 vCPU (measured) | After, 4 vCPU | Basis |
|---|---|---|---|
| Features 05, 02, 03, 06 | 31.5 | about 5 | F02 98.5 s and F06 34.4 s measured for the queries; F05 and writes estimated |
| INDEX IHSG | 5.2 | about 1.5 | estimate |
| INDEX entities | 41.1 | about 13 on one connection, about 5 over 3 | staging and Feature 02 from measurements; checks and writes (about 10.8 min in the log) unchanged |
| Radar | 2.8 | about 2.5 | the 43 day steps stay serial |
| **Total** | **80.5** | **about 22 (about 14 with entities spread)** | **73% to 83% less** |

The "today" column of 5.2 was run at 1 vCPU, so part of the gap would appear at 4 vCPU without any change; no
24-date round has run at 4 vCPU yet.

## 6. Decisions for the user

1. Go or no-go for P1, P3 and P4 (functions and runner): together about 36 of the 58 minutes, and the measured part.
2. P2: a new small internal table for the collapsed INDEX rows, and whether a retroactive member-history change
   should force a full re-stage.
3. P6: whether the per-entity checks may be limited to written dates in an incremental run, and whether entities
   may run over 2-3 connections.
4. P7: whether the full plan may run after the features instead of before them.
5. CPU: I would not buy 8 vCPU for this round. If anything is raised, memory helps more than CPU, because the
   Feature 05 window (about 1 GB of heap plus about 0.4 GB of index) barely fits beside everything else at 2 GB.

## 7. Files

- `/tmp/claude-0/s/295281322873/scratchpad/fable/f02_batch.sql`: Feature 02 prototype (SELECT).
- `/tmp/claude-0/s/295281322873/scratchpad/fable/f06_batch.sql` and `mk06.py`: Feature 06 prototype and its generator.
- `/tmp/claude-0/s/295281322873/scratchpad/fable/h.py`, `eq_all.py`, `eq6_all.py`, `eqidx2.py`, `tm.py`: harness.
- `/tmp/claude-0/s/295281322873/scratchpad/fable/eq_1211.json`, `eq_1110.json`, `eq6_1211.json`, `eq6_1110.json`,
  `eqidx_1110.out`, `eq6b.out`, `tm24.out`: results per batch.
- Code read: `/home/user/saniti/apps/stockbit-updater/refresh.py`,
  `/home/user/saniti/scripts/backfill_index_features.py`, `/home/user/saniti/scripts/backfill_index_entities.py`,
  `/home/user/saniti/database/migrations/20261025_008_refresh_feature_02_incremental.sql`.
