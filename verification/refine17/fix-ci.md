# FIX-CI report: the six CI reds of EXEC-CHART-PATTERNS and EXEC-TERMINAL-ALERTS on `main` `2ea6301c` (ERRORS M874)

Builder FIX-CI, branch `refine17/fix-ci` (from `b1de25e2c`, branch `claude/peaceful-allen-ntlwnr`). The user (2026-12-18)
for the reds of the other two executions: "kamu perbaiki". No push, no deploy, no Railway, no database but a disposable
local PostgreSQL 16 for the tests. The shared records (ERRORS, EXEC, PLAN, RECHECK, the ledgers, the KNOWN SLOP index) are
not edited: the proposals are below.

## The reds, counted from the run

Run `50134956671` (Backend tests, job edge-bff, `main` `2ea6301c`): "7 failed, 1673 passed, 1 skipped, 2 rerun". The seven
failure headers of the log: `test_the_proof_builds_keep_each_planted_item_where_it_belongs`,
`test_every_indicator_output_has_a_known_kind_and_no_key_is_stale`,
`test_no_private_key_or_internal_address_of_terminal_api_reaches_a_page`, `test_the_walk_finds_a_relay_without_the_filter`,
`test_screener_tab_in_the_browser`, `test_every_tab_with_a_view_has_a_teaser_and_a_teaser_is_held_only_where_nothing_else_is`,
`test_the_pages_say_tap_on_a_touch_screen`. The last is this branch's own (fixed in `85d1c5c49`). **M874 lists five of
the other six:** it does not name `tests/test_tab_states.py` (`AssertionError: pattern_scan`, M852 part 3). It is the sixth
red of the other executions and is fixed here too (item 6). Each of the six was reproduced locally on `b1de25e2c` before
its fix.

## 1. `test_3f_public_bundles.py` proof builds: done (test, to the owning execution's decided design)

- **Symptom (CI and local, 7 s):** "alerts: the lab formula is not in the lab build" (`PROOF7F3A-FORMULA` not in
  `alerts/dist-lab/assets/index-*.js`).
- **Verified cause:** EXEC-TERMINAL-ALERTS M841 (`f98e69cf`) gave the Alerts page a lab build (`alerts/package.json` build
  `--mode lab`; `alerts/vite.config.ts`: `releaseFilter({ lab })`, `labProbe`, no `labAlias`) so the page names an alert on
  a lab indicator; the page computes no figure ("The page computes no figure", its package.json). The same commit taught
  its own lab-entry test the difference (`terminal/tests/lab/public-entries.test.mjs` `FORMULA_PAGES`: a page whose
  vite.config.ts uses `labAlias(`; "a lab build of names only reaches no formula"), but left the proof test's old rule:
  `tests/test_3f_public_bundles.py:207` every lab build carries the planted formula, `:208` `labs == ['backtest',
  'terminal']`. Not a build defect: bundling every lab formula (the pattern engine among them) into a page that computes
  nothing is what M841 chose not to do.
- **Fix (`6f114db6b`):** `formula_pages()` by the same derivation; a formula page's lab build carries the formula; a
  names-only lab build carries every planted lab item (unchanged) and now must not carry the formula; `formula_pages() ==
  ['backtest', 'terminal']`, `labs == ['alerts', 'backtest', 'terminal']`.
- **Tests:** the proof test passes (59 s, every page built in a copy); it failed on the old test at the Alerts page.
- Class: KS-24 (the decided change made on one test, the sibling left out).

## 2. `test_alert_output_kinds.py`: done (data and tests), and ten more outputs of the same mechanism

- **Symptom:** "I68 outputs without an alert kind: ['breakout_up', 'breakout_down']".
- **Verified cause:** I68 (EXEC-CHART-PATTERNS F4, `d0ffa5a3e`) and the kinds file (EXEC-TERMINAL-ALERTS A2, `2e16b7492`)
  met in `80641b188` and on `main` with `6e24ba60`. **Which kind:** both outputs are markers (`r: marker`, "1 on the
  session a bullish chart pattern ... confirms its breakout", `indRegistry.json` I68), which the test held to `event`. But
  I68 is Terminal-only since CP55 B (`421997f56`, `terminal_only`): the Backtest and Screener registry builders leave it
  out (`backtest-worker/scripts/build-registry.mjs:35-37`, `screener/src/core/screener-registry.json` has no I68), and the
  alert-worker reads conditions through the Screener's registry (decision 3A; `alert-worker/src/conditions.ts:120`
  `bindCondition`). Probed on the worker's own check: an I68 "Appears" condition (the dialog's `signalCondition`) is
  refused `UNKNOWN_INDICATOR`: "I68 is not an indicator of the registry". The Terminal's dialog offers every output whose
  kind is not `none` (`terminal/src/app/alerts.ts:54-55`), so `event` (M874's proposal) would have offered an alert that
  every Save refuses. **`none`** keeps what the person sees today (I68 had no kind, so `kindOf` gave `none` and nothing was
  offered) and follows CP55 B with 3A.
- **Same mechanism (KS-24), found by a new contract test that asks the worker about every offered output:** FL31 value
  (refused: "needs data not published: insider", `conditions.ts:162`), FL34's STD band `upper`, `lower`, `band` ("is not an
  output of FL34"; `terminal_only_outputs`), FL49 value and FL50 foreign, domestic, verdict ("is not a flow indicator";
  `terminal_only`), FL55 and FL56 `zero` (`terminal_only_outputs`). Each was offered in the Terminal's alert dialog and
  refused at Save. All `none` now. Proposed as ERRORS M893.
- **Fix (`2590b713e`, `ca348eb10`):** `shared/alert-output-kinds.json` (I68 both outputs, and the ten above, `none`; its
  note says why, naming "the chart pattern indicator", not the lab item: the Terminal bundles the file, and
  `terminal/tests/lab/coverage.test.mjs` caught the name in my first wording, fixed in `ca348eb10`);
  `tests/test_alert_output_kinds.py` (the marker rule for the indicators the worker reads; new
  `test_a_terminal_only_output_has_no_alert`, from the registries' flags); `apps/alert-worker/tests/dialog-contract.test.ts`
  (new: every output with a kind other than `none`, built as the dialog builds it, passes the worker's check of its
  identity: a refusal may name a parameter the dialog fills, FL23's `start`, a `side`, never the indicator, metric or
  output; and its self-test); `ALERTS_RULES.md` section 2 (which outputs have no alert and why, in Indonesian);
  `INDICATOR_BETA_TO_LIVE.md` step 3.
- **Tests:** `test_alert_output_kinds.py` 4 passed (on the old kinds: 2 failed, the CI one and the new one);
  alert-worker `npm test` 39 passed (the new contract test failed on the old kinds listing the ten outputs);
  `test_releases.py` 36 passed; Alerts page vitest 4 passed 1 skipped; Terminal vitest `tests/lab` and
  `alertChoices.test.ts` 53 passed (one failed on `2590b713e`'s note, fixed in `ca348eb10`). The page
  builds keep I68 in the lab builds only: `static/terminal-app` and `alerts/dist` have no "I68" and no `breakout_up`,
  `static/terminal-app-lab` and `alerts/dist-lab` do.

## 3 and 4. `test_decisions_small.py` M260 walk (two tests): done (test)

- **Symptom:** "/api/pattern-scan/v1/scan: add the family v1 to FAMILY_SAMPLE", in both tests.
- **Verified cause:** EXEC-CHART-PATTERNS CP56 (`0353f8ba8`) gave the four Pattern Scan routes
  `terminal_access.guard` (`app/pattern_scan.py:799-800`: POST `/scan` and GET `/stored` read terminal-api's GET `/state`,
  `read_state` at `:446-460`; GET `/scan/{key}` and `/bars` call the pattern-worker only). The walk
  (`tests/test_decisions_small.py:310-319`) calls every guarded route and derives a family from `/api/v1/<family>/` paths
  only; the routes had no sample. The suggested "family v1" is not a family (the path is `/api/pattern-scan/v1/...`).
  `tests/test_terminal_access.py:578-580` was updated by CP56 for the new caller; this walk was not.
- **Fix (`2439340de`):** `ROUTE_SAMPLE` entries for the four routes; the planted terminal-api answers `/state` with a price
  file (so a data version) and the private keys and internal address beside it; fixture `stored_pattern_scan` stores one
  result of that version, so `/stored` reads `/state` and a Screen is answered from it (fresh); `NO_TERMINAL_CALL` names
  `/scan/{key}` and `/bars` (each still called, and the walk must find no terminal-api call: a route that starts to call it
  leaves the set and its answer is checked); the walk names `ROUTE_SAMPLE` for a path that is not `/api/v1/<family>/`;
  `Planted` takes the Pattern Scan client's options and its `get()`; `pattern_scan.STATE_SECONDS` 0 as
  `pages.INDEX_SECONDS`.
- **Tests:** `test_decisions_small.py`, `test_pattern_scan.py`, `test_terminal_access.py`: 56 passed. A mutant that puts
  the `/state` answer into `/stored`'s reply fails the walk (checked, reverted).
- Note: the Pattern Scan relays the pattern-worker's gzip bytes as they are (`pattern_scan.py:849-865`), as the Screener's
  relay does (`screener.py:1069-1080`); no terminal-api answer reaches a page through it.

## 5. `test_screener.py::test_screener_tab_in_the_browser`: done (test, to CP53 B)

- **Symptom:** the rail read Monitor, Terminal, Backtest, Screener, Pattern Scan (and the two reruns).
- **Verified cause:** CP53 B (the user 2026-12-17: "membangun dukungan tab lab dulu"; `e28ecdfc7`, after `3f4f8b05a`) hands a
  lab tab's rail entry to the admin on the beta, drawn at the end of the rail. That execution updated the same list in
  `tests/test_backtest.py:2182` and `tests/test_radar.py:210`, not `tests/test_screener.py:1386`.
- **Fix (`21e52fe31`):** the expected rail is the four pages, then the labels of `catalog/lab_tabs.json` in its order (the
  order `app/lab_tabs.py` hands them).
- **Tests:** passes in Chromium; failed on the old expectation ("Left contains one more item: 'Pattern Scan'").

## 6. `test_tab_states.py` teaser (not in M874's list; M852 part 3): done (test, to CP53 B)

- **Symptom:** `AssertionError: pattern_scan` (`tests/test_tab_states.py:133`): `pattern_scan.view` (migration
  `20261217_021`) has no `pattern_scan.teaser`.
- **Verified cause:** the teaser rule (EXEC-SYNC-15DES, every tab with a view has `<tab>.teaser`: its rail entry and lock
  page for a principal without the view) predates CP53 B, under which a lab tab's entry is handed only to its holders and
  no public shell file names it (`app/lab_tabs.py`, LIVE_PROMOTION.md section 3). A teaser for a lab tab has nothing to
  show; M852 left the choice (a migration or the test) to EXEC-CHART-PATTERNS.
- **Fix (`9e5914c6b`):** the test asks a teaser of every tab with a view that is not lab, and holds that no plan holds a
  lab tab's teaser; LIVE_PROMOTION.md section 3: a tab's release adds its `<tab>.teaser` in an expand-only migration, with
  the plans the user decides. No migration is written (a lab tab's teaser would be dead; who holds it at the release is
  the user's, ACCESS_MATRIX.md).
- **Tests:** `test_tab_states.py` 14 passed; with `pattern_scan` set to released (a probe, reverted) the test fails again
  naming it.

## The whole folder

With every page built as CI builds them (`npm run build` in the 13 page folders, after the last change) and
`EDGE_TEST_REQUIRE_NODE=1`, local PostgreSQL 16 and Chromium: `python3 -m pytest -q -rR tests` in `apps/edge-bff`:
**1681 passed, 1 skipped** (39 min; CI's run on `2ea6301c`: 7 failed, 1673 passed, 1 skipped; the one more test is
`test_a_terminal_only_output_has_no_alert`). Also: Terminal vitest 1806 passed (102 files), alert-worker suite 39 passed.
The built bundles: `static/terminal-app` and `alerts/dist` hold no "I68", the lab builds do.

## KNOWN SLOP checklist (the lines that apply; the change is data, tests and documents, no layout)

- KS-23 (one rule, one home): pass. "Which outputs can be alerted" lives in `alert-output-kinds.json`; the worker's
  registry is the other side, now fed the same input by the contract test.
- KS-24 (sibling paths): pass. Every guarded route is walked (derived); every offered output is asked of the worker
  (derived from the kinds file); the other rail lists (`test_backtest.py`, `test_radar.py`, `test_overview.py`) and the
  other names-only checks (`public-entries.test.mjs`, `test_3f_lab_pages.py`) read and already right.
- KS-26 (refusals in the browser): not run in a browser. The ten outputs that met a refusal at Save are no longer offered;
  the contract test proves no offered output is refused by identity.
- KS-29 (each new test fails before its fix, a workflow runs it): pass. The contract test and
  `test_a_terminal_only_output_has_no_alert` failed on the old kinds; the walk caught a mutant; the teaser test fails on a
  released tab without a teaser; the proof test failed on the old rule. `apps/edge-bff/tests` runs in
  `backend-tests.yml`, the alert-worker suite in `backtest-lookahead.yml` (job `alert-worker`, its README).
- KS-30 (records say what the code does): ALERTS_RULES.md, INDICATOR_BETA_TO_LIVE.md, LIVE_PROMOTION.md and the kinds
  file's note updated; ERRORS and the ledger proposed below.
- KS-31 (parts counted): seven reds of the run, one this branch's (`85d1c5c49`), six here; M874's list misses one (item 6).

## Proposed ERRORS entries

### M893 — The Terminal's alert dialog offered outputs the alert-worker cannot read, refused at Save (I68 without a kind, CI red on `main` `2ea6301c`; FL31, FL34's STD band, FL49, FL50, FL55/FL56's zero line) (found 2026-12-18 by FIX-CI while fixing M874's red; fixed in `2590b713e` on the branch, not deployed; tested by its author only)

- **Symptom:** `tests/test_alert_output_kinds.py` red: "I68 outputs without an alert kind: ['breakout_up',
  'breakout_down']". The test held a marker to `event`, but an `event` I68 condition is refused by the worker's check
  ("I68 is not an indicator of the registry", UNKNOWN_INDICATOR). Asking the worker about every output the kinds file
  offers: FL31 value ("needs data not published: insider"), FL34 `upper`, `lower`, `band`, FL55/FL56 `zero` ("is not an
  output of ..."), FL49 value and FL50 foreign, domestic, verdict ("is not a flow indicator"): each offered by the dialog
  (`terminal/src/app/alerts.ts:54-55`, every kind but none) and refused at Save.
- **Cause (verified):** the kinds file (A2) was written from the Terminal's registries, which keep the Terminal-only
  indicators and outputs; the worker reads the Screener's registry (3A), which leaves out `terminal_only` (I68, CP55 B;
  FL49-FL52) and `terminal_only_outputs` (FL34's band, FL55/FL56's zero), and refuses a Flow whose data is not
  published to it (FL31). Nothing compared the two.
- **Class:** KS-24 (a decided change, Terminal-only, applied to the Screener and Backtest registries and not to the alert
  kinds), KS-23 (what can be alerted written in two places), KS-26 (a refusal for something the page offered).
- **Solution:** those outputs `none`; `test_alert_output_kinds.py` (a Terminal-only output has no alert; the marker rule for
  the indicators the worker reads); `apps/alert-worker/tests/dialog-contract.test.ts` (every offered output passes the
  worker's identity check); ALERTS_RULES.md, INDICATOR_BETA_TO_LIVE.md.
- **Status:** fixed on the branch (`2590b713e`, `ca348eb10`), not deployed; tested by its author only.
- **Lesson:** a list that decides what a page offers is checked against the service that must serve it, by asking the
  service, not by reading a third list.

### M894 — Five edge-bff tests kept the shape before another execution's decided change (CP53 B lab tabs, M841's names-only lab build, CP56's guarded routes) (CI red on `main` `2ea6301c`, run `50134956671`; ERRORS M874, M852 part 3; fixed in `6f114db6b`, `2439340de`, `21e52fe31`, `9e5914c6b` on the branch, not deployed; tested by their author only)

- **Symptom:** the proof builds ("alerts: the lab formula is not in the lab build"); the M260 walk twice ("add the family
  v1 to FAMILY_SAMPLE"); the Screener browser test (the rail ends with Pattern Scan); the tab states ("pattern_scan" has no
  teaser).
- **Cause (verified):** each execution updated the tests it ran and left siblings that pin the same thing: M841 updated
  `public-entries.test.mjs` and `test_3f_lab_pages.py`, not the proof test; CP56 updated `test_terminal_access.py`, not the
  walk; CP53 B updated `test_backtest.py` and `test_radar.py`, not `test_screener.py`; the teaser rule predates CP53 B
  (M852 part 3, left open). Every Backend tests run on `main` from `6e24ba60` to `0f5d9ee7` was cancelled by the next push
  (M874), so none was seen until `2ea6301c`.
- **Class:** KS-24, KS-29.
- **Solution:** each test brought to its decision with the reason cited (items 1, 3-6 above); no expectation loosened:
  the names-only lab build must now also carry no formula, the walk proves the worker-only routes call no terminal-api, the
  teaser is still asked of every released tab.
- **Status:** fixed on the branch, not deployed; tested by their author only (the whole folder: see above).
- **Lesson:** a change that a test pins (a rail list, a route's family, a lab build's content, a capability per tab) runs
  the whole edge-bff folder, not the tests named for it; a merge of two executions reads the full run (M874's lesson).

### M874 (proposed text for its parts)

- Status: "this branch's part fixed in `85d1c5c49`; the six other reds (five listed and `test_tab_states.py`, M852 part 3,
  not named here before) fixed on the branch in `2590b713e`, `ca348eb10` (M893: I68 `none`, not `event`, with ten more
  outputs of six Flow indicators the worker cannot read), `6f114db6b`, `2439340de`, `21e52fe31`, `9e5914c6b` (M894); not
  deployed; tested by their author only."
- Correct its "Proposed fixes": I68's kind is `none` (the worker cannot read a Terminal-only indicator: `event` would offer
  an alert refused at Save); the M260 walk needed `ROUTE_SAMPLE` samples, not a `FAMILY_SAMPLE` entry.
- M852 part 3: closed by `9e5914c6b` (the test asks a teaser of every tab that is not lab; the release adds it).

## Proposed re-check ledger rows (status `waiting`, runs_on `branch`, execution EXEC-REFINE-17DEC, from `fix`)

- `errors/M893`: fix_commits `2590b713e`, `ca348eb10`; area "Terminal alerts: outputs offered that the alert-worker
  cannot read"; finding
  "I68's outputs had no alert kind; as markers the test asked event, which the worker refuses (UNKNOWN_INDICATOR); FL31,
  FL34 upper/lower/band, FL49, FL50 foreign/domestic/verdict, FL55/FL56 zero were offered and refused at Save";
  recheck_action "In the Terminal's lab build, open Create alert with I68, FL34 (Display STD band), FL50, FL55 and FL31 on
  the chart: none of the listed outputs is offered; every offered output saves; run the alert-worker suite and
  test_alert_output_kinds.py".
- `errors/M894`: fix_commits `6f114db6b`, `2439340de`, `21e52fe31`, `9e5914c6b`; area "edge-bff tests after CP53 B, M841,
  CP56"; finding "the five reds of run 50134956671 other than the touch word and I68's kind (M874)"; recheck_action "Run
  the whole apps/edge-bff/tests folder with every page built (EDGE_TEST_REQUIRE_NODE=1); for each changed test, remove its
  fix's reason (a lab build with the formula, a Pattern Scan route answering /state, a released lab tab without a teaser)
  and see it fail".
- KNOWN SLOP index rows: M893 (KS-24, KS-23, KS-26), M894 (KS-24, KS-29).

## Needs from others

None. The main agent integrates the records above.

## Open (with context, for the register)

- **Alerts on the Terminal-only indicators.** The user's decision 1 of EXEC-TERMINAL-ALERTS was "semua alert", all kinds of
  alert. The alert-worker computes with the Screener's formulas (decision 3A), which leave out what is drawn in the
  Terminal only: I68 Chart Patterns (CP55 B: the patterns live in the Terminal and the Pattern Scan page), FL49 Daily
  Quadrant and FL50 Rotation, FL34's STD band lines, FL55/FL56's zero line, and FL31 (its insider data is not published to
  the worker). Today (after M893) the alert dialog does not offer them; before, it offered some and the Save failed. Options:
  A keep them without alerts (as now); B build alerts for some: a chart-pattern alert through the Pattern Scan's event port
  (CP57, made for EXEC-TERMINAL-ALERTS), an FL34 band alert through outputs the worker already reads ("value above / below /
  outside the band": `value_above`, `value_below`, `value_out` in the Screener's FL34, not yet in the Terminal's list), FL49,
  FL50, FL31 by bringing them to the worker. Nothing waits on it; needed only if the user wants those alerts.

## Branch and commits

Branch `refine17/fix-ci`:

- `2590b713e` Alert kinds: I68's two outputs none, and every output the alert-worker cannot read none (CI red on main 2ea6301c, ERRORS M874; M893)
- `6f114db6b` 3f proof builds: the Alerts page's lab build is one of names only, its lab items and no lab formula (CI red on main 2ea6301c, ERRORS M874; M894)
- `2439340de` M260 walk: the Pattern Scan routes sampled, their /state read planted, the two worker-only routes named (CI red on main 2ea6301c, ERRORS M874; M894)
- `21e52fe31` Screener browser test: the rail ends with the lab tabs the admin holds (CP53 B; CI red on main 2ea6301c, ERRORS M874; M894)
- `9e5914c6b` Tab states: a lab tab has no teaser until its release (CP53 B; CI red on main 2ea6301c, ERRORS M852 part 3, M874; M894)
- `ca348eb10` Alert kinds note: name the kind of indicator, not the lab item (Terminal tests/lab/coverage.test.mjs; M893)
- (this report, committed last)
