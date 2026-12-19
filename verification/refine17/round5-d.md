# ROUND5-D: drawings per layout (EXEC-REFINE-17DEC RF36, register UD500 A, ERRORS M990)

The user's go, 2026-12-19, to UD500: "A Gambar per layout" (each layout has its own drawings per ticker; a new layout starts
empty; "Save as" copies them; the drawings of today go to every layout that exists, so none is lost). Built on branch
`refine17/round5-d` from `5b201bc7e`; nothing pushed, nothing deployed, no Railway or shared database touched. Migration
`20261219_020` is written and tested on a disposable local PostgreSQL 16 only (not applied, `APPLIED.sha256` untouched).
Every fix below was tested by its author only.

## 1. Per item

| # | Item | State | Files |
|---|---|---|---|
| 1 | Storage, expand-only: `edge_bff.terminal_layout_drawings`, `terminal_layouts.drawings_inherit` (old layouts inherit) | done | `database/migrations/20261219_020_edge_bff_terminal_layout_drawings.sql`, `apps/edge-bff/app/drawing_sets.py` (new), `app/drawings.py` |
| 2 | Save as copies (own and inherited), delete deletes its drawings and asks first when an alert reads one, rename keeps, no layout = the per-ticker set | done | `app/layouts.py`, `app/drawing_sets.py`, `terminal/src/app/layouts.ts`, `terminal/src/data/layoutsApi.ts` |
| 3 | Alerts keep the layout of their drawing (`drawing.layout_id`, absent = per-ticker); every reader through one resolution; a deleted layout's alert reads "gone" | done | `app/alerts.py` (drawing parts), `terminal/src/app/alerts.ts`, `terminal/src/app/alertDialog.ts` |
| 4 | The plan's drawing cap with per-layout copies | done as a decision, asked (Q1 below): places counted once + a code ceiling of 20,000 sets | `app/drawings.py`, `app/drawing_sets.py` |
| 5 | The Terminal follows the open layout (open/switch reloads; new layout empty; grid charts share; guest/fixture/away copies keyed by layout; undo does not cross layouts) | done | `terminal/src/data/drawingsApi.ts`, `terminal/src/app/drawings.ts` |
| 6 | Owner data includes the new table | done | `app/admin.py` (usage counters), `verification/edge_multiuser/access_tiers/CONTRACT.md` section 10 (account deletion), `verification/edge_multiuser/data_terms_exposure.md` |

## 2. Root cause (M990, verified on `5b201bc7e`)

A store whose owner was never decided (M990's class): the page keyed every set by ticker (`terminal/src/app/drawings.ts:149-170`
`repo.key = ml.drawings.<symbol>`, `accountDrawings` per ticker), the API took ticker and place only
(`terminal/src/data/drawingsApi.ts:45-46`; `apps/edge-bff/app/drawings.py:112-140`, one row per (owner, ticker, set_id)), and
drawings were left out of a layout on purpose (`terminal/src/app/layouts.ts:33-35` NOT_LAYOUT). So a new layout showed the
previous layout's drawings. Fixed at the owner of the mechanism: the account store gains the layout as the owner of a set, and
one resolution (`apps/edge-bff/app/drawing_sets.py` `resolve`) is the rule every reader goes through.

## 3. Design choices (with reasons)

1. **New table, expand-only.** `edge_bff.terminal_layout_drawings` (owner_key, layout_id, ticker, set_id; the checks, size, grants
   and verify block of `20261107_001`). `terminal_drawings` is untouched: it stays the set read with no layout open, and the live
   site's older code keeps reading, replacing and deleting it by (owner, ticker, set_id) (tested as `edge_bff_runtime`).
2. **Inheritance instead of a copy job.** `terminal_layouts.drawings_inherit boolean NOT NULL DEFAULT true` (a catalog-only change
   in PG 11+): every existing layout, and any layout the older live code inserts later, reads the per-ticker set for a (ticker,
   place) it holds no row of its own for. A layout this code makes writes `false`. So today's drawings show in every existing
   layout with no copy job, and a layout made on the live site keeps today's behaviour.
3. **Copy on the first change (`take`).** An inheriting layout's first save of a set it shows from the per-ticker set writes its
   own row, with revision = inherited revision + 1 (a tab that read the inherited set can never match a later own revision by
   chance). Its removal of such a set (a pane removed) keeps an empty own row, so the per-ticker set does not show through again.
   Before the take the request must carry the inherited revision (409 with it otherwise), as any replace.
4. **Foreign key (layout_id, owner_key) ON DELETE CASCADE**, with `UNIQUE (layout_id, owner_key)` on `terminal_layouts`: a row can
   never point at another owner's layout, and a layout's drawings go with it also when the older live code deletes the layout.
5. **Save as.** `PUT /api/v1/terminal/layouts/{id}` (create only) takes `drawings_from`: a layout id (its own and inherited sets,
   empty ones left out) or `"no_layout"` (the per-ticker sets), copied in the same transaction. The page sends it on "Make a copy"
   and on "Save layout" with no layout open (otherwise the drawings on screen would vanish at the next reload, since the page
   then saves into the new layout); "Create new layout" sends none: empty. The page writes its waiting changes first
   (`drawingScope.flush`).
6. **Delete asks.** `DELETE /api/v1/terminal/layouts/{id}` is `409 LAYOUT_ALERTS` (`details.alerts`) when any alert reads one of
   its drawings, until `?alerts=delete`, which deletes them in the same transaction. Every status and both sites are counted
   (the brief said "active"; every alert of those drawings is deleted with them, decision 5, so a paused one is asked about too).
   The page extends its two-click delete: the second click meets the 409, the button turns "Delete with an alert?" / "Delete
   with N alerts?" and a toast says why; a third click deletes. A nested confirm dialog was not used: the Open layout dialog is a
   modal whose capture-phase Escape and Tab handlers would act first.
7. **The layout in the drawings routes** is a query parameter `layout` on GET, PUT and DELETE (the older page sends none, and gets
   the per-ticker sets as before). It needs `terminal.layouts` too (a layout's drawings are part of the layout); the page names a
   layout only while the plan holds layouts. A layout the owner does not hold is 404 `NOT_FOUND` with field `layout`.
8. **Alerts.** `checked_condition` accepts `drawing.layout_id`; the alert worker's normalized condition drops keys it does not know
   (`apps/alert-worker/src/conditions.ts` DrawingRef), so `normalized_by_worker` keeps the given `layout_id` (the worker is not
   changed). `drawing_exists`, `with_geometry`, `drawing_kinds` and `feed` all read through `drawing_sets.resolve`
   (own row, else inherited, else gone). `delete_orphans` is scoped: a layout's save removes the alerts naming that layout; a
   per-ticker save removes those naming none and those naming an inheriting layout that reads that set. `feed_version` adds both
   tables' row counts, so a set deleted (also by a cascade) hands the feed again.
9. **(Superseded by UD502 B, section 15.) Alerts made before RF36 (no layout) and a layout's first change.** A layout's take of a set also moves this site's alerts on
   that set (naming no layout) to the layout (their revision moves on, so a page holding them reads them again), and an alert
   made in an inheriting layout on a drawing it inherits makes that set the layout's own first. Reason: an alert then always
   follows the line the person sees and edits in that layout, and a removal question always counts exactly what the removal
   deletes. The other site's alerts are not moved (its code may not accept a layout in a reference). Asked as Q2.
10. **The cap (item 4).** The plan's `terminal.drawings_max` ("Places with drawings", 5,000 on the paid plan; a place = a ticker's
    price chart, Flow Timeline or one indicator pane) counts each place once whatever the layouts that hold it, so a copy never
    meets the plan's number and the right keeps its decided meaning. Storage stays bounded by a code ceiling,
    `drawing_sets.ROWS_HARD = 20,000` sets per account across both tables (422 `LIMIT_EXCEEDED` `stored_sets`, words name the fix);
    it refuses a new set and a copy, never a take, a tombstone or an alert's take (those rows are bounded by places x layouts).
    Asked as Q1 (a different choice changes what a plan allows).
11. **The page.** `drawingScope` (one per page, `terminal/src/data/drawingsApi.ts`): read once from the open layout's mark
    (`ml.layout.active`) while the plan holds layouts; a chart frame of a multi-chart Terminal reads its main page's
    (`window.parent.__mlDrawingLayout`) and follows its changes by `postMessage`, so the charts of one layout share a ticker's
    drawings. Changed in place only by Save layout / Make a copy and by the open layout deleted (none: the per-ticker sets show);
    opening a layout reloads the page as before. On a change: waiting changes go to the layout they were made in (dropped when it
    was deleted), every set is read again (price chart, each Flow Timeline, each pane), the alerts are read again. The browser's
    key is `ml.drawings.<layout>.<symbol>` with a layout (guest memory, fixture, the away copy); it is covered by the existing
    `ml.drawings.` prefix entry of `shared/edge-session.ts` STORAGE, so no new key and no shell rebuild. An undo step runs only
    in the layout it was taken in (`layoutHistory`). A layout deleted on another device: said once, nothing kept in the browser.
    Marks and the removal question count only alerts that read a set shown (`alertsByShownDrawing`; a copy holds drawings with
    the same ids, whose alerts are the source layout's).
12. **Before the migration** the code works as today: per-ticker routes unchanged, a layout's drawings 503 `DRAWINGS_NOT_READY`
    (the page keeps them in the browser), layouts made without the column and without a copy. Still: apply the migration before
    deploying.

## 4. Open part: the cross-site window (proposed M991)

Until `live` moves to a commit holding RF36, the live site's older edge-bff runs on the same database: (a) its per-ticker save or
delete removes every alert of that owner, ticker and place whose drawing the per-ticker set does not hold (`app/alerts.py:445-453`
at `5b201bc7e`, no layout in its filter), so a beta alert on a layout's own drawing can be deleted; (b) its layout delete does not
ask, the drawings go by the cascade, and beta alerts on them stay, reading "gone" (they never fire). Only an owner who uses both
sites on the same ticker and place is reached: the admin while the beta is the admin's. Trigger: moving `live` to a commit with
RF36 closes both. Owner: the main agent (register entry).

## 5. Tests run

| Command | Result |
|---|---|
| `EDGE_TEST_POSTGRES_URL=… pytest tests/test_layout_drawings.py` (new, 27 tests: migration applies, verify block refuses extra runtime/PUBLIC grants, second run refused, existing layouts inherit, table rules incl. FK to another owner's layout, the older code's statements as `edge_bff_runtime`, provisioning; per-layout save/read, inheritance and take, tombstone, Save as own+inherited and from no layout, copy refusals, rename, delete cascade, bad/foreign layout, cap and ceiling, terminal.layouts needed, alert per layout + geometry + scoped orphans, take of legacy alerts (this site only), alert on an inherited drawing takes the set, delete asks, older-code delete reads gone, worker drop of layout_id, admin usage, before the migration) | 27 passed |
| the same with `EDGE_TEST_APP_ROLE=edge_bff_runtime` (plus test_drawings, test_alerts) | mine all pass; 3 failures that fail identically on `5b201bc7e` (ALTER TABLE and email_outbox as the role: test infrastructure) |
| mutation check (KS-29): scope of `delete_orphans` removed, `take_alerts` removed, new layouts inheriting, `layout_id` not kept | each turns 1-5 of the new tests red |
| `pytest tests/test_layout_drawings.py test_drawings.py test_layouts.py test_alerts.py test_contract_records.py test_storage_registry.py test_admin.py test_admin_actions.py test_runtime_role.py test_phase3a_gates.py test_cdb_grants_and_records.py` | 221 passed |
| `pytest tests/test_two_users_every_route.py tests/test_contract_records.py` | 6 passed |
| full edge-bff suite (conftest changed), 1760 tests | 1507 passed, 34 skipped; every one of the 44 failed and 175 errors is the Python Playwright's missing `/usr/bin/chromium` except 3: `test_contract_records` and `test_two_users_every_route` (mine, fixed in `636216785`, `346f1ef86`, re-run green) and `test_terminal_fix_round::test_a_browser_copy_named_only_by_its_etag_counts_once_an_hour` (fails identically on `5b201bc7e`) |
| `pytest scripts/tests/test_live_diff.py scripts/tests/test_record_status.py`, `tests/test_c3c_deploy_records.py`, `apps/market-ai-orc/tests/test_migrations_frozen.py` | 11, 4, 2 passed |
| terminal `npx vitest run` | 110 files, 1913 tests passed (new `tests/data/layout_drawings.test.ts`, 11; two mutations turn it red) |
| terminal `npm run build` (tsc, public and lab builds) | ok |
| `node verification/terminal_api/terminal_look/look_check11.mjs OUT /tmp/…/scratchpad/look` | PASS (`errs []`) |
| browser run against the REAL edge-bff (`/tmp/claude-0/s/171970430511/scratchpad/r5d/real_edge.py` on a disposable database with every migration; `layout_drawings_browser.mjs`: the built page, its layouts and drawings calls forwarded to the real app, the rest from `serve.mjs` with made-up rows) | PASS, 21 steps: a line with no layout open kept per ticker; a new layout empty; a line in Alpha; Beta empty; Alpha reopened shows it; Make a copy shows and holds both, the page names the copy; Undo of Alpha's step does nothing in the copy; a line in the copy stays there, Undo/Redo in the copy; chart 2 (a chart frame) shows the layout's drawings, follows the next copy, its line goes to the copy open; every write names the layout; an older layout (inserted as the live code does) shows the per-ticker drawings and its first save takes the set, the per-ticker set unchanged; deleting the open layout shows the per-ticker drawings; a layout whose drawing an alert reads asks again ("Delete with an alert?", toast), the third click deletes layout and alert; the KNOWN SLOP probe on the asking dialog at 1440, 1152, 390: no fail |

Not run: `multichart_sync_check.mjs` and `flupdate_check.mjs`/`rail_check.mjs` (ROUND5-T's items; my change does not touch the
sync or the rail; the chart frame's sharing was checked in the browser run above).

## 6. KNOWN SLOP checklist (lines that apply)

| Line | Result | Evidence |
|---|---|---|
| KS-01 | pass (one look row) | "Delete with an alert?" fits its button at 1440/1152/390 (`scrollWidth <= clientWidth`); at 390 the armed row's summary line ends in "…" by the dialog's existing rule while armed (probe look row `KS-01 text-cut small`; the toast says it whole). Screenshot `/tmp/claude-0/s/171970430511/scratchpad/r5d/out/r5d_delete_ask_390.png` |
| KS-04, KS-08 | pass | probe on `.lay-dlg` in the asking state, 3 widths: no fail |
| KS-06, KS-07 | pass | no new state or control: the existing `.lay-del.armed` |
| KS-10 | pass | after each click the focus is put back on the row's delete button (`draw('[data-del=…]')`) |
| KS-11 | pass | undo across a change of layout does nothing (browser run, vitest `layoutHistory`); marks follow the layout shown |
| KS-12 | pass | no new browser key (prefix `ml.drawings.` covers `ml.drawings.<layout>.…`; `tests/test_storage_registry.py` 9 passed), no new `<html>` state |
| KS-14 | pass | a new layout and a gone layout show no drawings, never an error |
| KS-20 | pass | `feed_version` changes when a layout's set is deleted by a cascade (test) |
| KS-22 | pass | `layout`, `drawings_from`, `alerts`, `drawing.layout_id` refused by field with words (tests) |
| KS-23 | pass | one resolution (`drawing_sets.resolve`) for the routes and the four alert readers; one place count |
| KS-24 | pass | every sibling path: GET/PUT/DELETE, the 4 alert readers, orphans, feed version, admin usage, account-deletion list, data inventory, provisioning, the two-users walk, guest/fixture/away copies, pagehide, chart frames |
| KS-25 | pass | caps keyed by owner, serialised by the owner's advisory lock |
| KS-26 | pass | gone layout, LAYOUT_ALERTS and stored_sets refusals in plain words (browser run, vitest) |
| KS-27 | open part | both sites on one database: expand-only, the older code's statements tested; the cross-site window of section 4 |
| KS-28 | pass | no secret or personal data in logs or output |
| KS-29 | pass | mutations above |
| KS-30, KS-31 | pass | records proposed below; the two decisions not taken from the user are asked (Q1, Q2) |
| others | not applicable | no chart, table, figure or page-load change |

## 7. Proposed ERRORS entries

**M990 (update in place, not a new entry):** Status: fixed on the branch (UD500 A, RF36) in `a8c1591de`, `086552c81`,
`363adf84f`, `636216785`, `346f1ef86`; migration `20261219_020` not applied; not deployed; tested by its author only. Solution: a
layout owns its drawings per ticker (`edge_bff.terminal_layout_drawings`); layouts saved before inherit the per-ticker set until
their first change of it; a new layout starts empty; Save layout / Make a copy copy the drawings shown; deleting a layout deletes
its drawings and asks when an alert reads one; alerts name the layout (`drawing.layout_id`) and every reader resolves through
`app/drawing_sets.py`. Lesson as written (the store now says its owner: the open layout).

**M991 — The live site's older code can delete or orphan the beta's alerts on a layout's drawings (found 2026-12-19 by ROUND5-D
while building RF36; open until `live` moves)**
- Symptom (expected, not seen): an admin who saves or removes drawings of a ticker's place on the live site loses a beta alert on
  a layout's own drawing of that place; a layout deleted on the live site leaves its beta alerts reading a drawing that is gone.
- Cause: the older code's `delete_orphans` (`apps/edge-bff/app/alerts.py:445-453` at `5b201bc7e`) filters by owner, ticker and
  set only, and its layout delete neither asks nor removes the alerts; it does not know `drawing.layout_id`.
- Solution: none needed in code; moving `live` to a commit holding RF36 ends it. Until then only an owner using both sites on one
  ticker and place is reached (the admin).
- Status: open; trigger: the move of `live` with RF36; owner: the main agent.
- Lesson: an expand-only migration keeps the older code's statements working, but the older code's side effects on rows the new
  code gives a new meaning to (an alert's reference) need their own check before the release.

## 8. Proposed ledger row

```json
{"key": "errors/M990", "execution": "EXEC-REFINE-17DEC", "area": "Terminal: gambar per layout", "run": "", "finding_id": "M990",
 "title": "A new Terminal layout showed the drawings of the layout before it",
 "finding": "ERRORS M990 symptom (the user 2026-12-19: \"Ketika create another layout, maka drawing from previous layout masih terbawa.\"): after creating another layout the drawings of the previous layout are still on the chart.",
 "errors": ["M990"], "fix_commits": ["a8c1591de", "086552c81", "363adf84f", "636216785", "346f1ef86"], "fix_note": "migration 20261219_020 not applied",
 "runs_on": "branch", "author_test": "tests/test_layout_drawings.py (27); terminal tests/data/layout_drawings.test.ts (11); browser run against the real edge-bff (verification/refine17/round5-d.md section 5)",
 "status": "waiting", "open_row": "", "recheck": [],
 "recheck_action": "On the beta after the migration: two layouts, a line in one, absent in a new one, present in Make a copy and the copy's own after; an older layout shows today's drawings and keeps them after its first change; an alert on a layout's drawing follows that layout, its mark absent in a copy; deleting a layout whose drawing an alert reads asks again; chart 2 of a multi-chart layout shows and writes that layout's drawings; Undo after Make a copy does not bring the source's drawings.",
 "tested_out_by": "none", "evidence": "ERRORS_AND_SOLUTIONS.md M990; verification/refine17/round5-d.md", "from": "fix", "step8_fate": null, "step8_key": null}
```

## 9. Questions for the user (with context)

**Q1 (RF36 item 4): how per-layout copies count against "Places with drawings".**
What it is: the paid plan lets an account keep drawings on 5,000 places (a place is a ticker's price chart, its Flow Timeline,
or one indicator pane). With drawings per layout (UD500 A), the same place can now be stored once per layout: "Make a copy" copies
every drawing of the layout. The facts: today an account stores at most 5,000 sets of at most 100,000 bytes (500 MB at the very
most). As built: the 5,000 counts each place once whatever the layouts that hold it (a copy never meets the limit), and the code
stores at most 20,000 sets per account across all layouts (2 GB at the very most). Why now: a plan's right changes only with your
words (ACCESS_MATRIX), and option B changes it. Options: **A** keep as built; **B** every stored copy counts toward the 5,000 (no
extra ceiling; an account with several copied layouts meets 5,000 sooner); **C** as A with another ceiling (name the number).

**Q2 (RF36): alerts made before this change, when a layout first changes their drawings.**
What it is: alerts already made on a drawing (before RF36) name no layout; they follow the drawings kept without a layout, which
every existing layout shows until it changes that ticker's chart (or Flow, or pane). As built (A): the first change a layout makes
to such a set moves the beta's alerts on that set into that layout, so each alert keeps following the line you see and edit there;
in your other layouts the same line stays, without the alert's mark. Option B: they stay with the drawings kept without a layout;
then, once a layout changes that chart, the alert's mark disappears from that layout and the alert keeps reading the old line
(seen with no layout open). Which do you want, A or B?

## 10. Proposed DATABASE_SCHEMA.md / DATABASE_CHANGELOG.md text

`DATABASE_SCHEMA.md`: no change (it covers schema `public` only, as for `20261106_001`, `20261107_001` and `20261214_003`).

`DATABASE_CHANGELOG.md` (when applied; fill the bracketed facts from the jobs):

```
## 2026-12-[dd] — EXEC-REFINE-17DEC RF36: the Terminal's drawings per layout (migration 20261219_020), applied on dev

- **The user's words (2026-12-19, register UD500):** "A Gambar per layout" (each layout its own drawings per ticker; a new layout
  starts empty; "Save as" copies them; the drawings of today go to every layout that exists). ERRORS M990.
- **`20261219_020_edge_bff_terminal_layout_drawings.sql`** (sha256 `05cc50d5253d2874bcad89ee086be9370cd80ba729d3a2dcc63110f33569a44c`):
  a new table `edge_bff.terminal_layout_drawings` (owner_key, layout_id `^lay_[0-9a-f]{32}$`, ticker, set_id; drawings a JSON
  list of at most 100,000 bytes, check `terminal_layout_drawings_size`; schema_version; revision; key (owner_key, layout_id,
  ticker, set_id); foreign key `terminal_layout_drawings_layout` (layout_id, owner_key) to `terminal_layouts` ON DELETE CASCADE);
  `terminal_layouts.drawings_inherit boolean NOT NULL DEFAULT true` (every layout saved before reads the per-ticker set until its
  first save of it; no row rewritten); `terminal_layouts_layout_owner UNIQUE (layout_id, owner_key)` (the key the foreign key
  names). `edge_bff_runtime` SELECT, INSERT, UPDATE, DELETE only, nothing for PUBLIC (the verify block refuses more); a second run
  refused; rollback block in the file. `terminal_drawings` unchanged. No market data.
- **Before (pgweb, read-only):** [n] layouts, [n] per-ticker sets.
- **Jobs (migration_job.py, parameters `verification/refine17/round5-d/migration20261219_020{,_apply}.params.json`):** DRYRUN
  [id] (body OK, rolled back), APPLY [id]; `DATABASE_URL` removed after each. Rehearsed first on a disposable local PostgreSQL
  16 (`apps/edge-bff/tests/test_layout_drawings.py`).
- **Read back:** the table and its two constraints validated, `confdeltype` c; every layout `drawings_inherit` true; grants as
  above; the beta and the live site answer `/ready` 200 (expand-only: the live site's code names neither the table nor the
  column). Not a large write (an empty table, a catalog-only column; no cache drop needed). `APPLIED.sha256` has the line.
- **Rollback:** a new forward migration with the file's rollback block (it deletes every drawing kept in a layout; the per-ticker
  sets stay), after edge-bff runs code without the per-layout drawings.
```

## 11. Needs from others / for the main agent

- **Main agent:** apply `20261219_020` with the user's go (DRYRUN then APPLY, parameters in `verification/refine17/round5-d/`)
  before the beta runs this code; then `APPLIED.sha256`, the DATABASE_CHANGELOG entry above, ERRORS M990 status and M991, the
  ledger row, RECHECK.md, and register entries for Q1, Q2 and M991's trigger (EXEC.md is not mine).
- **ROUND5-T (optional):** `verification/terminal_api/terminal_look/serve.mjs`'s drawings stand-in keeps sets per ticker and
  ignores `?layout=` and `drawings_from` (the look checks still pass: their call strings carry no query). To check RF36 in the
  stand-in, key `DRAWINGS.rows` by `${url.searchParams.get('layout') || ''}/${t}/${sid}`, filter GET by it, and copy the source's
  rows on a layout create with `drawings_from`. `terminal/src/data/alertsApi.ts` `DrawingRef` could gain `layout_id?: string`
  (I cast in `alerts.ts` and `alertDialog.ts` instead).

## 12. Files outside the brief's list (each needed by the change)

- `scripts/provision_edge_bff_login.py`: the login provisioning refuses an unknown reachable table; `LAYOUT_DRAWING_GRANTS` added
  (its tests run on every test database, which now holds the migration).
- `apps/edge-bff/app/drawing_sets.py` (new module: the resolution, the take, the copy, the counts; a module of its own so
  `layouts.py`, `drawings.py` and `alerts.py` share it without an import cycle).
- `apps/edge-bff/tests/conftest.py` (the test database applies `20261219_020`), `tests/test_two_users_every_route.py` (the walk
  needs a row of every owner-keyed table).
- Documents: `apps/edge-bff/README.md` (routes), `apps/edge-bff/alerts/CONTRACT.md` (DrawingRef and the resolution),
  `verification/edge_multiuser/access_tiers/CONTRACT.md` section 10 (account deletion; `tests/test_contract_records.py`),
  `verification/edge_multiuser/data_terms_exposure.md`.
- `verification/refine17/round5-d/*.params.json` (the migration job's parameters, not run).

## 13. Screenshots (made-up rows, not committed)

`/tmp/claude-0/s/171970430511/scratchpad/r5d/out/r5d_copy.png` (the copy with its lines), `r5d_delete_ask.png` (the Open layout
dialog asking again, 1440), `r5d_delete_ask_390.png` (the same at 390).

## 14. Branch and commits

Branch `refine17/round5-d` (from `5b201bc7e`):

- `a8c1591de` RF36 (UD500 A, ERRORS M990): drawings per layout on edge-bff, migration 20261219_020 (not applied)
- `086552c81` RF36 (UD500 A): the Terminal's drawings follow the open layout
- `363adf84f` RF36: the open layout's mark read by its constant (tests/test_storage_registry.py reads every storage key)
- `636216785` RF36: the drawings per layout in the API README, the alerts contract, the account-deletion list and the data
  inventory; the migration job's parameters
- `346f1ef86` RF36: the two-users walk owns a layout's drawings set and checks another owner's layout named in `layout`
- this report

## 15. UD502 B (the user's answer to Q2, 2026-12-19)

The user, verbatim: "B: alert tetap pada gambar lama yang tidak terikat layout, dan tandanya hilang dari layout yang sudah
mengubah gambar itu." Built on branch `refine17/round5-d2` from `3dc2a3152`; nothing pushed or deployed; the migration is
unchanged.

What changed:
- **Server.** `drawing_sets.take` no longer moves alerts (`take_alerts` removed, with the `site` parameter of `take` and
  `DrawingStore`). Every path that relied on the move now leaves an alert naming no layout on the per-ticker set: a layout's
  first save of an inherited set, its removal of one (the kept empty set), and an alert made on an inherited drawing
  (`alerts.py drawing_exists` still makes the set the layout's own, a copy, so the new alert reads the layout's set; the older
  alerts stay). A layout's save never deletes or changes such an alert (`delete_orphans` with `layout_id` was already scoped to
  that layout); a save with no layout open still deletes their orphans, as before.
- **Page.** `drawingScope.removes(ref)`: a removal in a layout deletes only the alerts naming that layout; with no layout
  open, those naming none (the server's rule). The removal question (`drawings.ts alertedBy`, through `alerts.ts removedBy`)
  and a pane's count (`alertsOnPane`) use it, so removing a drawing in a layout that only an older alert reads asks nothing and
  promises no deletion. The marks keep `drawingScope.reads`: an older alert's mark shows while the layout still inherits the
  set and leaves once the layout holds it. Chosen behaviour: no question, then a short note (a toast, `keptNote`) when the
  layout takes a set that older alerts read (its first save or removal, or an alert made there): "An alert made before
  drawings were kept per layout stays on the drawing outside this layout, so its mark no longer shows here. Manage it on the
  Alerts page." Reason: nothing is deleted, but the person should know an alert still fires on a line this layout no longer
  shows; the Alerts page is where it can be managed (a layout has no "close layout" action to reach the kept drawing).
- **Docs.** `apps/edge-bff/README.md` and `apps/edge-bff/alerts/CONTRACT.md` say B; design choice 9 above is superseded.

Tests (a disposable local PostgreSQL 16, removed after):
- `tests/test_layout_drawings.py`: 28 passed. Rewritten for B: `test_a_layouts_first_save_leaves_the_alerts_made_before_on_the_per_ticker_set`
  (no move, revisions unchanged, the live site's alert unchanged, geometry still the per-ticker line, a no-layout save still
  deletes the orphan), `test_an_alert_on_a_drawing_an_old_layout_inherits_makes_the_set_the_layouts_and_leaves_the_older_alerts`;
  new `test_a_layouts_save_removing_a_drawing_an_older_alert_reads_keeps_the_alert` (first save, a later save, a removal and a
  pane removal: the alert stays, reads the per-ticker line). The three fail on the code before the change (checked).
- `tests/test_layout_drawings.py test_drawings.py test_alerts.py test_layouts.py test_storage_registry.py test_contract_records.py`: 167 passed.
- terminal vitest: 114 files, 1985 tests passed; `tests/data/layout_drawings.test.ts` 13 (new: an older alert marks while the
  layout inherits, never counts in a removal in a layout, its mark leaves after the layout's first save and after a pane
  removal, `taken` hears both; the note's words). Turning `removes` back to count older alerts turns it red.
- `npm run build`: ok.
- browser run against the real edge-bff (`/tmp/claude-0/s/171970430511/scratchpad/r5d/ud502_browser.mjs`): PASS: an older
  layout shows the kept line with its alarm mark; Delete on it asks nothing, the note shows, the line and its mark leave the
  layout, the alert stays naming no layout, the kept line unchanged, the layout holds an empty set. Screenshot (made-up rows,
  not committed): `/tmp/claude-0/s/171970430511/scratchpad/r5d/out/ud502_note.png`.

Ledger: the row `errors/M990` (section 8) takes these commits too, and its re-check action adds: in an older layout, removing
or moving a drawing an alert made before RF36 reads asks nothing, shows the note, the mark leaves, and the alert still reads
the drawing kept outside layouts.

Commits (branch `refine17/round5-d2`):
- `b6ed1ca7d` UD502 B: alerts made before RF36 stay on the per-ticker drawings (edge-bff)
- `89f756d93` UD502 B: the Terminal leaves the older alerts on the per-ticker drawings
- this report section
