# Equality gate, steps 1 and 2: result

Run on 2026-12-15, 13:26-14:50 UTC, read-only through pgweb (`statement_timeout` 240 s per statement, at most 4
statements at once). Nothing was written, deployed or pushed.

**Result: passed. 0 differing rows in every comparison that was run.** Every comparison is `EXCEPT ALL` in both
directions over every column except `calculated_at`; no row hashes were used. The things not covered are listed in
section 4.

## 1. What was compared

- `f02_final.sql`: the Feature 02 batch query as it would ship. The history count, mean, standard deviation and value
  array are all taken from the frame itself (`count(v)`, `avg`, `stddev_samp`, `array_agg ... FILTER`) for the slice
  `[day_no-252, day_no-1]`; the closed formula of the prototype is gone.
- `f06_final.sql`: the Feature 06 batch query, generated from the live function text by `mk06_final.py`, with the
  one-row anchor and the same literal frame aggregates.
- Session settings, as the functions would carry them: `jit = off`, `enable_mergejoin = off`,
  `max_parallel_workers_per_gather = 0`.
- Live function definitions used as the reference (sha256 prefix): `refresh_feature_02` 92ca359dc634eab5,
  `refresh_feature_06` 061e6cb4818aa7c3, `refresh_feature_03_stock_broker_daily` 8590668bf4dcb1fa,
  `refresh_feature_05` de323f0f97e3bd5b, `refresh_feature_07` 54d14e4255f56631. The Feature 03 and 06 hashes are
  the ones the round of 2026-12-13 logged.
- Ticker sets derived as `refresh.refresh_broker_features` does (tickers of Feature 05 on the changed dates, each with
  its first such date): 861 tickers for 1 date, 884 for 5 dates, 894 for 24 dates.
- Young tickers among the 894: 21 have fewer than 312 sessions, 2 of them fewer than 60 (XBGS 11, XKGS 53). All 21
  were tested over their whole history.

## 2. Results

"Lost" = rows of the reference that the new process does not produce; "extra" = rows of the new process that the
reference does not hold.

### 2.1 Step 1: Feature 02 and Feature 06

| Table | Reference | Range | Scope | Rows | Lost | Extra |
|---|---|---|---|---|---|---|
| Feature 02 | stored rows | 1 date (2026-12-11) | 861 tickers | 20,141 | 0 | 0 |
| Feature 02 | stored rows | 5 dates (from 2026-12-05) | 884 tickers | 103,700 | 0 | 0 |
| Feature 02 | stored rows | 24 dates (from 2026-11-10) | 894 tickers | 519,621 | 0 | 0 |
| Feature 02 | stored rows | whole history | 21 young + 12 mature tickers | 1,886,431 | 0 | 0 |
| Feature 02 | live function's query | 1 / 5 / 24 dates | 18 tickers each (54 cases) | 705 / 3,430 / 16,910 | 0 | 0 |
| Feature 02 | live function's query | whole history | 6 young tickers, SKLT, WEHA (8 cases) | 129,584 | 0 | 0 |
| Feature 06 | stored rows | 1 date | 861 tickers | 974 | 0 | 0 |
| Feature 06 | stored rows | 5 dates | 884 tickers | 4,805 | 0 | 0 |
| Feature 06 | stored rows | 24 dates | 894 tickers | 23,005 | 0 | 0 |
| Feature 06 | stored rows | whole history | 21 young + 12 mature tickers | 51,304 | 0 | 0 |
| Feature 06 | live function's query | 1 / 5 / 24 dates | 18 tickers each (54 cases) | 25 / 122 / 592 | 0 | 0 |
| Feature 06 | live function's query | whole history | 8 cases | 5,602 | 0 | 0 |

- The 24-date Feature 02 row count, 519,621, equals `f05_rows` of the round of 2026-12-13.
- Mature tickers over their whole history: BBRI, BBCA, TLKM, ASII, ANTM, AKRA, SMSM, ASLC, SKLT, WEHA, LPPF, BRMS.
- The 18 tickers of the function comparisons: BBRI, GOTO, TLKM, AKRA, BRMS, SMSM, ASLC, SKLT, WEHA, CDIA, AADI and
  7 drawn at random (seed 7). 62 cases per feature.

### 2.2 Step 2: the other stock tables

The proposal changes no query of Feature 05, Feature 03 or the Radar. It changes only how the runner calls them.

| Check | Range | Scope | Rows | Lost | Extra |
|---|---|---|---|---|---|
| Feature 03 computed by the unchanged function's query **from the new Feature 02 rows**, vs stored Feature 03 | 1 date | 861 tickers | 974 | 0 | 0 |
| same | 24 dates | 894 tickers | 23,005 | 0 | 0 |
| Feature 03: live function's query on the stored Feature 02, vs stored | 24 dates, one statement a date | all tickers | 23,005 | 0 | 0 |
| Feature 05: live function's query on `IDX_Broker_Summary`, vs stored | 24 dates | all universe tickers | 519,621 | 0 | 0 |
| Feature 02: one batch of 12 tickers vs the same 12 one by one | 1 date / 24 dates | 12 tickers | 200 / 5,570 | 0 | 0 |
| Feature 06: same batch test | 1 date / 24 dates | 12 tickers | 12 / 291 | 0 | 0 |
| Radar measures (`Feature_07_Radar_Measure`): live `refresh_feature_07` query vs stored | 1 date | 60 tickers | 60 | 0 | 0 |
| same | 24 dates | 12 tickers | 288 | 0 | 0 |

Calling pattern, and why it cannot change a result:
- A Feature 02 or Feature 06 row depends only on the Feature 05 rows of its own ticker (every window is partitioned by
  ticker; the batch test above shows a ticker's rows are the same alone or in a batch). Batches hold disjoint tickers,
  so the order and the number of connections do not matter.
- The runner must keep these barriers; they are part of the design, not yet code:
  1. Feature 05 of every changed date is written and checked before any Feature 02 batch starts.
  2. All Feature 02 batches are finished and the row-count check has passed before Feature 03 runs (it reads Feature
     02 of every ticker of a date).
  3. All Feature 06 batches are finished before the reconciliation and before the Radar.
  4. The Radar's per-ticker step finishes before the per-date step, and the per-date step stays serial in date order.
- A test of the runner that fails when a barrier is missing belongs in the build.

### 2.3 Step 2: INDEX tables, IHSG and the 76 entities

New process as prototyped: warm-up broker rows from the stored `Feature_05_..._INDEX`; raw rows read only from the
first changed date; Feature 02 by the final batch query; Feature 03 by the unchanged function's query; Feature 06 by
the final batch query on collapsed rows (one row per entity, date, board and investor type, the stand-in of the
proposed internal table), with the anchors and the frequency columns and masks of `stage6`.

| Table | Range | Scope | Rows | Lost | Extra |
|---|---|---|---|---|---|
| `Feature_05_..._INDEX` | 1 date | 77 entities | 8,425 | 0 | 0 |
| `Feature_05_..._INDEX` | 24 dates | 77 entities | 204,952 | 0 | 0 |
| `Feature_02_..._INDEX` | 1 date | 77 entities | 8,425 | 0 | 0 |
| `Feature_02_..._INDEX` | 24 dates | 77 entities | 204,952 | 0 | 0 |
| `Feature_03_..._INDEX` | 1 date | 77 entities | 177 | 0 | 0 |
| `Feature_03_..._INDEX` | 24 dates | 77 entities | 3,965 | 0 | 0 |
| `Feature_06_..._INDEX` (86 columns plus the 5 coverage columns) | 1 date | 77 entities | 177 | 0 | 0 |
| `Feature_06_..._INDEX` | 24 dates | 77 entities | 3,965 | 0 | 0 |

- IHSG's Feature 06 was computed on the collapsed path (today it uses per-broker rows) with its stored anchor: equal.
- The 76 entities use the derived anchor exactly as `SEED_ANCHOR` does today.
- No entity had fewer than 312 sessions in the window, and no board traded in the window without a stored row before
  it (the case in which today's script recomputes Feature 06 from the first broker date); both were counted, both 0.

### 2.4 Floating point and summation order

- Every double-precision column matched bit for bit: `EXCEPT ALL` compares float8 values exactly, and there were 0
  differences in every table above.
- Order of summation: unchanged where it matters. The float aggregates (`avg`, `stddev_samp`) receive the frame's
  values in session order, as the window frame does; the percentile functions receive the same array in the same
  order. All sums of money, lots and frequency are `numeric` or `bigint`, which are exact in any order.
- One difference in mechanism, without effect on values: the frame is read from an array slice instead of a window
  frame. The more than 2.5 million compared rows are the evidence that the two agree.

## 3. Differences found

None.

## 4. Not covered, and why

1. `Feature_01_Stock_Daily_INDEX` and `Feature_04_Technical_Indicator_INDEX`: not compared. The proposal does not
   touch them: they are computed from the price table only, by the unchanged `stage_prices`, and have no warm-up from
   broker rows.
2. `Feature_07_Radar_Gate` and `Feature_07_Radar_Result`: not compared. `refresh_feature_07_day` is unchanged and
   stays serial per date; it creates temporary tables, which a read-only session cannot do.
3. Radar measures: 72 ticker cases, not all 889 tickers. The function is unchanged.
4. The proposed internal table of collapsed INDEX rows does not exist. Its stand-in was aggregated from the raw rows
   today. The real table would hold rows aggregated in earlier rounds, so equality holds as long as a raw date that
   changes afterwards is re-aggregated; that rule, and its check, still have to be built and tested.
5. The warm-up from stored `Feature_05_..._INDEX` rows was tested on today's data, where the stored rows are current.
   A stale stored row (a raw correction that did not reach the INDEX table) would flow into new rows; today's process
   would overwrite it from raw. The existing per-date totals comparison is the guard for IHSG; the entities need an
   equivalent.
6. No write was tested: DELETE, INSERT, upsert, advisory locks, and the runner's barriers of section 2.2. The gate's
   remaining steps on dev (write into a temporary table through the real functions, then compare) cover this.
7. The function comparisons ran both queries with `enable_mergejoin = off`; the live function runs without it. The
   setting changes the plan, not the result, and the stored rows (written by the live function as it runs) agree.
8. The Python checks of the INDEX scripts (`validate2`, `validate3`, `validate6`, `compare_sample`) were not run on
   the new path.
9. Statements that failed during the run and were run again successfully: `idxa` for IHSG twice (a missing column
   alias in my statement, fixed); INDEX Feature 06 batches that hit the 240 s limit or pgweb's limit of 5
   connections (first version probed the raw table per symbol; the second reads the date range once). Every entity
   has a successful comparison in both ranges; the failed lines remain in `gate2.jsonl`.

## 5. Files (all in `verification/stockbit_daily_speed/gate/`)

- `f02_final.sql`, `f06_final.sql`, `mk06_final.py`: the final queries and the Feature 06 generator.
- `g.py`, `gate1.py`, `gate2.py`, `idx.py`, `summ.py`: harness, the two gate steps, the INDEX statements, the summary.
- `gate1.jsonl` (394 lines), `gate2.jsonl`: one line per statement with its counts.
- `live/`: the live function definitions and column lists used.
- `sessions.json`: sessions per ticker of the 894.
