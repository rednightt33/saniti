# B3: INDEX steps with the warm-up from stored rows (UD270, UD271)

Built 2026-12-15. Nothing was committed, pushed, deployed or written on Railway by me. Local PostgreSQL 16 databases
`b3*` hold the rehearsal; dev was read through pgweb only, and not while round 5440ef95 ran.

## Result

- **Old path against new path on the local fixture: 0 differing rows in all six `_INDEX` tables, in every case**
  (section 3).
- **New path's computation against the stored rows on dev, all 77 entities, 1 date and 26 dates: 0 differing rows**,
  `EXCEPT ALL` both ways (section 4). The stored warm-up itself also equals raw: 3,068,820 broker rows over the
  330-session window, 0 differing.
- The 20 planning tests pass with no database (26 with the two neighbouring test files, section 5).

## 1. Files changed

| File | Change |
|---|---|
| `database/migrations/20261215_030_index_stage.sql` (new) | Schema `index_stage`: `collapsed` (per entity, date, board, investor type: sums, coverage counts, strict frequency sums) and `staged_date` (per entity and market date: the raw stamp and the member-history mark of the staging snapshot). Not applied anywhere but the local databases. |
| `scripts/backfill_index_features.py` | `resolve_warm` (the decision, pure), `stage_state`, `stored_sessions`, `stage_raw(stored_before=)`, `stage2(start=)` with `public.feature_02_insert`, `validate2/validate3(start=)`, collapsed helpers, `snapshot_stamps`, `record_stage`, `persist_stage`, `prepare` (IHSG decides and takes the collapsed path when stored), `apply_chunks(replace=)` and the persist after the last chunk. |
| `scripts/backfill_index_entities.py` | `market_window`, `MEMBER_CHANGED`/`member_changes`, `plan_warm`, `plan_warmups`, `stage_stored`, `run_stored` (the pool), `run_raw` (today's batches), `run` (groups, locks, `INDEX_FULL`, `INDEX_ENTITY_CONNECTIONS`), `stage_entity(warm_from=)`, `--connections`, `--full`. One fix of an existing defect, see section 6. |
| `scripts/tests/test_index_stage_plan.py` (new) | 20 tests of the rules. |
| `apps/stockbit-updater/refresh.py` | Not changed: `refresh_index` and `refresh_index_entities` call the same functions with the same arguments; the environment variables are read in the scripts. |

## 2. How each design rule is met

1. **Warm-up from storage.** Broker rows before the first written date: the stored `Feature_05_..._INDEX` rows
   (`stage_raw(stored_before=)` for IHSG, `stage_stored` for an entity). Collapsed rows: `index_stage.collapsed`. Raw
   rows are staged from the first written date only, with the existing raw-vs-Feature 05 cross-check for those months.
   IHSG's Feature 06 uses `stage6(collapsed=)`, as the entities do.
   Before Feature 06 runs, the stored broker rows summed over brokers must equal the stored collapsed rows on every
   warm-up date, or the run stops and names `INDEX_FULL=1`.
2. **Staleness guard.** `staged_date.source_checked_at` holds the date's `broker_summary_date_quality.checked_at` as
   read in the same snapshot as the raw rows. A warm-up date is taken from storage only while that value equals the
   stamp now. Equality, not "newer than": it has no clock race, and a date whose quality row was deleted counts as
   changed. A changed date moves the first written date back to it, and the earlier window is examined again
   (`resolve_warm`). One row per entity and date, also for dates on which the entity did not trade.
   - Trigger, verified: the three statement-level triggers call `remark_broker_summary_date` for every date of the
     changed rows, and it sets `checked_at = statement_timestamp()`. On the local copy a DELETE and a COPY each changed
     the stamp.
   - Gaps of the trigger, from its definition: TRUNCATE fires nothing; an UPDATE that changes a row's `"Date"` stamps
     the new date only (the update trigger sees the new rows); a session with `session_replication_role = replica`
     or disabled triggers stamps nothing. Proposed guard for these: the periodic full plan the round already runs
     (PLAN_FULL_EVERY) should set `INDEX_FULL=1` for that round's INDEX step, or the update trigger should also read
     the old rows. Not built.
3. **Member history.** `MEMBER_CHANGED` reads both history tables with `stage_members`' periods (a list's first
   members and a stock's first universe row also hold before their record). A period recorded after a date was staged
   changes its own dates; a closed one changes the dates from its end. The entity becomes a first fill again only when
   such a change covers a date before the first written date **on which the symbol has raw rows** and which was staged
   before the record (`staged_date.member_mark`). So a new listing without earlier trades, or a normal "recorded on d,
   counted from d+1" change, does not trigger it. The first fill recomputes every row from `rows_from`, and
   `apply_chunks(replace=True)` removes stored rows the new computation does not hold.
4. **Self-filling.** Without `index_stage` rows the entity runs today's raw batches and records what it staged. A
   warm-up date is recorded as staged only if its stored broker rows equal the raw rows read in that run; a differing
   date is reported (`stored_rows_differ_from_raw`) and stays on the raw path. `INDEX_FULL=1` or `--full` keeps
   everything raw. Without migration 030 the scripts stage from raw and record nothing; without migration 020 Feature
   02 is written by `INSERT_TICKER`.
5. **Checks on written dates.** `validate2` and `validate3` sample from the last stored session before the first
   written date; `compare_sample` stays on that session, and Feature 02 and 03 are computed for it, so it still shows
   that the warm-up reproduces stored rows.
6. **Connections.** Entities with a stored warm-up run on `INDEX_ENTITY_CONNECTIONS` sessions (default 3), one entity
   per session at a time, each with its own session tables and its lock `index-bulk:<ticker>`. The worker plans again
   inside its snapshot; a changed plan sends the entity to the raw path. An error stops the entities not started and
   is raised when the running ones have ended.
7. **Memory.** Each session has `work_mem` 64 MB, as today, and that is per sort or hash, so three workers can use
   three times what one does. The entity statements are small (one entity, about 330 sessions); I did not measure the
   peak on dev. With the 2 GB limit, `INDEX_ENTITY_CONNECTIONS=2` is the cautious first setting.

### Where I departed from the rules as written

- Entities on the **raw** path stay on the main connection in today's batches, not one connection each: one raw read
  serves a whole batch, and one read per entity would make the first round after deployment far slower than today.
- Feature 06 still runs the cloned `refresh_feature_06`, not `feature_06_insert`: it is cheap per entity and unchanged
  code. Feature 02 uses `feature_02_insert`.
- The tables are in schema `index_stage`, not `public`, so no catalog rows are needed (as `shadow`).
- Entities with nothing new are planned too, so a member change or a changed warm-up date is acted on in that run.

## 3. Proof (a): local rehearsal, old scripts (commit cb0f54f67) against the working tree

Fixture: IHSG, LQ45, IDXBASIC and four KONGLO groups over eight stocks; raw and stock Feature 05 rows read from dev for
2025-04-08..2026-12-11, plus two synthetic earlier years (the same rows moved back 52 and 104 weeks) so entities have
330 stored dates after their `rows_from`. Baseline written by the old scripts. Every case compares all six `_INDEX`
tables, every column but `calculated_at`, as multisets of rows.

| Case | New path took | Rows compared (F02 / F06) | Differing |
|---|---|---|---|
| R1: 10 new dates, no internal rows yet | raw for all 7, tables filled | 333,498 / 7,337 | 0 |
| R2: 10 new dates | stored for all 7 | 338,774 / 7,465 | 0 |
| R3: 4 new dates | stored for all 7 | 340,772 / 7,515 | 0 |
| R4: a warm-up date's raw rows changed (totals per broker kept), 1 new date | first date moved back to the changed date for all 7, stored | 341,300 / 7,527 | 0 against the old path run with `--since` that date |
| R5: a stock's first sector record arrives late (member added in the past) | IDXBASIC only: first fill | 343,266 / 7,554 | 0 against the old path after deleting IDXBASIC's rows |
| R6: a member period ended in the past | IDXBASIC only: first fill, 124 stored rows removed | 343,204 / 7,554 | 0, same reference |
| R7: nothing new | nothing to do | | |
| No migration 020 and 030 | raw, `INSERT_TICKER` | | 0 |
| `INDEX_FULL=1` with internal rows present | IHSG full rebuild, entities raw | | 0 |

- R1 to R3 include a member leaving LQ45 by date (recorded 2026-11-17): no re-stage, rows equal.
- R4, the old path **without** `--since` (what today's round does when the all-symbol totals hide the change) does
  not finish: `Accepted sample drift F2/net_lots_20d: 114145 vs 114152`. The new path repairs the dates instead.
- Logs: `r1..r7_*.txt`, `c_*.txt`, `f2_*.txt` in the `b3` folder.

## 4. Proof (b): dev, read-only, all 77 entities, `EXCEPT ALL` both ways

Dev had received 2026-12-14 and 2026-12-15, so the ranges are 1 date (2026-12-15) and 26 dates (from 2026-11-10).

| Table | Range | Rows new / stored | Lost | Extra |
|---|---|---|---|---|
| `Feature_05_..._INDEX` | 1 date | 8,553 | 0 | 0 |
| `Feature_02_..._INDEX` (stock formula, warm-up from stored rows) | 1 date | 8,553 | 0 | 0 |
| `Feature_03_..._INDEX` | 1 date | 186 | 0 | 0 |
| `Feature_06_..._INDEX` (live `refresh_feature_06` text on collapsed rows, anchors and masks of the scripts) | 1 date | 186 | 0 | 0 |
| `Feature_05_..._INDEX` | 26 dates | 222,021 | 0 | 0 |
| `Feature_02_..._INDEX` | 26 dates | 222,021 | 0 | 0 |
| `Feature_03_..._INDEX` | 26 dates | 4,338 | 0 | 0 |
| `Feature_06_..._INDEX` | 26 dates | 4,338 | 0 | 0 |
| Stored warm-up broker rows against raw, 330 sessions before 2026-12-15 | window | 3,068,820 | 0 | 0 |

- The last row means the first round after deployment should record every warm-up date as staged, so the second
  round can use storage for all 77 entities.
- No entity had fewer than 312 sessions in the window; no board traded in the window without a stored row.
- Five statements failed and were run again in smaller batches (three statement timeouts under I/O contention, two
  connection resets from pgweb); every entity has a successful comparison in every row above. `proof.jsonl` keeps all
  lines.
- The collapsed rows were aggregated from raw in the statement (the internal table is not on dev).

## 5. Proof (c): tests

`python3 -m pytest scripts/tests/test_index_stage_plan.py scripts/tests/test_backfill_index_entities.py
scripts/tests/test_feature_batch_formula.py`: 26 passed. Covered without a database: stored, stale date (one, several,
a deleted quality row, a NULL stamp), missing internal rows, too few dates, `rows_from` as the floor, member change to
a replacing first fill, first fills never from storage, `INDEX_FULL`, missing tables, and text guards for the wiring
(lock before snapshot before plan before read, persist after the last chunk, `replace` only on the raw path).

## 6. Defect found in today's code, fixed in the entity script

`CHECK_COLLAPSED` compared the Feature 05 sums of the entities being read with **all** rows of the session table
`hist_universe` for the month. When two entities in one run each need the full-history fallback (a board traded in the
window without a stored row), the second fails with "members raw/Feature 05 mismatch" on the first entity's rows. Seen
on the fixture with GCTCORP then GHARITA. Fix: the check reads only the entities it was asked for. The old copy used
as the reference in section 3 carries the same one-line fix, or it could not run.

## 7. Not covered

1. `NeedsRaw` (a board without a stored row, or a plan that changed before staging) was not exercised; nor was a
   failing worker. Both are covered by text guards only.
2. The smoke mode of the IHSG script with `feature_02_insert`.
3. Three connections on dev: memory and timing not measured.
4. The trigger gaps of rule 2 (TRUNCATE, an UPDATE that moves a row to another date, disabled triggers).
5. Member history edited in place without `recorded_from`/`recorded_to` changing, or rows deleted, is not seen. A
   history capture committing while a round stages can be missed by `member_mark`.
6. `apply_chunks(replace=True)` deletes stored rows of the entity that the re-stage does not produce. It runs only for
   a member-history re-stage. This is a new kind of write for these scripts and should be confirmed.
7. A stale-date re-stage that removes a broker row still fails the read-back, as today's `--since` does.
8. Documents and records outside my files: `UPDATE_TABLE.md`, `DATABASE_SCHEMA.md`, the changelogs, `ERRORS_AND_SOLUTIONS.md`
   (the defect of section 6 and the sample-drift finding), the stockbit-updater README for the two variables.

## 8. Before and after

| Step | Before (round 5440ef95, 2 dates, measured) | After | Basis |
|---|---|---|---|
| IHSG | 441.4 s | about 60-90 s | estimate: the raw re-staging was 82% of the step in the 2026-12-13 log; reading one date raw took 0.3 s and the whole stored window of all entities 13.5 s (measured earlier) |
| Entities | 2,466.5 s | about 5-8 min on 3 connections | estimate: re-staging (about half) goes; Feature 02 per entity 3-13 s to about 1 s (measured); checks, prices and writes unchanged |
| First round after deployment | as today | as today, plus one comparison per entity | by design |

Measured read-only for the new computation of Feature 05, 02 and 03 (with the comparison): 216 s summed for all 77
entities on one date while another heavy statement ran. The checks and writes cannot be timed read-only.

## 9. Files

In `verification/stockbit_daily_speed/b3/`: `REPORT_B3.md`, `setup_local.sh`, `ddl.sql`, `ddl2.sql`,
`functions.sql`, `stub.sql`, `load_fixture.py`, `synthetic.sql`, `synthetic_history.sql`, `arrive.sh`, `round.py`,
`rounds.sh`, `compare.py`, `stale.sql`, `member.sql`, `member2.sql`, `old/` (the reference scripts), `proof.py`,
`proof.jsonl`, the logs. The dev statements are in `/tmp/claude-0/s/295281322873/scratchpad/fable/idx.py`
(`stmt_a`, `stmt_b(live=True)`, `stmt_c`).

---

# Addendum (same day): `INDEX_STAGE_MODE` and the archive before removal

The new path no longer starts by itself. Sections 2 to 4 above describe mode ON.

## A1. The switch

`INDEX_STAGE_MODE`, read by `backfill_index_features.stage_mode()`; `refresh.py` passes it (`index_stage_mode`) and an
invalid value fails the step with `RefreshFailed`.

| Mode | Public tables | `index_stage` | Checks |
|---|---|---|---|
| OFF (default, also unset or empty) | the path before B3: raw staging, Feature 02 by `INSERT_TICKER` | not read, not written, not even looked up | the old samples |
| SHADOW | written by the OFF path only | written by the dry run, per entity, only when that entity's comparison is equal | old path: old samples; dry run: the new path's |
| ON | written by the new path | read and written | the new path's |

- One module flag, `NEW_PATH`, gates every B3 addition (`has_stage`, `has_batch_f02`, the start date of Feature 02 and
  of the checks, the recording). OFF and the first phase of SHADOW run with it off.
- SHADOW, IHSG: after `apply_chunks`, `shadow_ihsg` runs the new `prepare` on a session of its own with the from date
  the old path used, then `shadow_check`.
- SHADOW, entities: after the old run, `shadow_entities` plans the same entities with the modes and from dates they
  were written with, and stages them as a dry run: stored warm-up on the worker sessions, raw in the batches on the
  main session. `INDEX_ENTITY_CONNECTIONS` now defaults to 2.
- The comparison (`shadow_compare`): the dry run's calc tables against the public rows for the dates it would write,
  `EXCEPT ALL` both ways, every column but `calculated_at`, every table the entity has.
- The report (`shadow_summary`) goes to `index_result.shadow` (IHSG) and `index_result.entities.shadow`:
  `equal`, `entities`, `stored_warmup`, `raw_warmup`, `moved_from_date`, `differing`, `errors`,
  `would_remove_stored_rows`, `tables` (per table rows, stored, lost, extra), `seconds`. `equal` is true only when
  every entity was compared and none differs.
- An error or a difference is recorded and emitted (`index_shadow`, `index_shadow_entity`, `entity_shadow_failed`),
  never raised.
- What SHADOW writes in `index_stage`: for an entity whose comparison is equal, the collapsed rows and the staged
  dates of the dates its dry run staged from raw (the whole window on the raw route, the written dates on the stored
  route). Nothing for an entity that differs, fails, or would need a replacing re-stage.
- The one-line `CHECK_COLLAPSED` fix (section 6) is active in OFF too.

## A2. Removal with archive (the user 2026-12-15: "Ok hapus otomatis", "dan arsip")

In ON, a member-history re-stage runs `apply_chunks(replace=True)`. Per chunk and table, in the chunk's transaction:
the stored rows the stage does not hold are copied to `migration_archive.index_feature_rows` (`snapshot_id` the run's,
`source_table`, `row_hash = md5(to_jsonb(t)::text)`, `row_data = to_jsonb(t)`, `ON CONFLICT DO NOTHING`); the archive is
read back by hash and content and must hold every one of them; then they are deleted, and the deleted count must
equal the archived count. `chunk_committed` carries `archived` and `removed`. SHADOW reports
`would_remove_stored_rows` and archives and deletes nothing. `ALLOW_REPLACE = False` in the entity script is the way
back: such an entity is then refused and the run raises after the others are written.

## A3. Proofs (local PostgreSQL 16)

| Proof | Result |
|---|---|
| OFF against the old scripts, `index_stage` present | 0 differing rows in the six tables; `index_stage` 0 rows and 0 scans; the same `feature2_independent_validated` events (comparisons and sampled dates) |
| OFF against the old scripts, schema `index_stage` absent | 0 differing rows |
| SHADOW round 1 (no internal rows) | public rows equal the old path's (0); report `equal: true`, 7 on the raw route; `index_stage` filled (8,132 collapsed rows, 2,380 staged dates, 7 entities) |
| SHADOW round 2 | public rows equal (0); `equal: true`, all 7 on the stored route |
| SHADOW with a wrong value put into LQ45's staged Feature 03 rows | exit 0, public rows equal (0); `equal: false`, `differing: [LQ45]`, Feature 03 lost 2 / extra 2 |
| SHADOW with one stored warm-up row of GAGOES changed | exit 0, public rows of the new date equal (0); `equal: false`, `errors: {GAGOES: stored broker rows and index_stage.collapsed differ on 1 warmup dates (first 2026-11-12)}` |
| ON, two rounds (raw then stored) | 0 differing rows against the old path |
| SHADOW dry run with a member period ended in the past | `would_remove_stored_rows: {IDXBASIC: 106}`; nothing removed |
| ON, the member-removed case, same steps as the earlier R6 | 62 + 62 = 124 rows archived and removed (Feature 02 and 05), hashes valid; the six tables equal the old path's reference (0); the archived `row_data` rebuilt as rows equals the pre-run rows that are gone, every column (62/62, 0 differing, both tables) |

Tests: `scripts/tests/test_index_stage_plan.py` 28 tests (mode parsing, OFF asks nothing, the report's shape, never
raises and never writes public, archive before delete, the round carries the result); 34 passed with the two
neighbouring files.

## A4. Not covered by the addendum

- SHADOW on dev: its cost. On the first shadow round the dry run stages from raw again, so the INDEX steps take
  about twice as long as today in that round; later rounds use the stored route.
- In SHADOW, when today's path itself stops (for example the sample drift of section 3, or a member change in the
  past), the dry run does not start, because the old path raised first.
- `migration_archive.index_feature_rows` exists on dev by migration 20261024_010; pgweb's role may not read it, so I
  checked its definition from that migration, not from dev.
- The earlier refusal mode (`ALLOW_REPLACE = False`) was proved before the user's answer (the run raised, the other
  entities were written and equal); it is not the active behaviour now.
- A lock hand-over race found and fixed during these proofs: the main session took an entity's lock back before the
  worker's session had closed ("Another INDEX writer is active"). Workers now release the lock explicitly and the
  main session waits up to 15 s.
