# ROUND4-U report: the Universe picker of the Leaderboard and Broker P&L (2026-12-18)

Branch `refine17/round4-u`, from `96ba835ba` (claude/peaceful-allen-ntlwnr). No push, no deploy, no Railway, no database.
The shared records (ERRORS_AND_SOLUTIONS.md, EXEC.md, PLAN.md, RECHECK.md, the ledgers, the KNOWN SLOP index,
UI_TABLES_LAYOUT.md, KNOWN_SLOP.md) are not edited: their entries and wording are proposed below. Every page was rendered
from made-up data. Every change below was tested by its author only.

The user, 2026-12-18, with a screenshot of the Leaderboard's Universe dialog: "table perlu diperbaiki bagian leader board,
yang terimpact.. kamu liat scrollbar sampingnya ada 3", then "terlalu dempet". What the user was told: the three columns get
more room, the names are not cut, a column's scrollbar does not stick to the next column, the last row is not cut; Broker
P&L's Universe picker, built on similar code, is checked for the same.

## Item: the Universe picker, done (both pages, one design)

| Part | State | Commit | Files |
|---|---|---|---|
| Made-up fixtures at the published size (12 sectors, 58 industries, 33 index lists, long names) | done | `01c0624cd` | `leaderboard/tests/fixture/make.mjs`, `tests/look/serve.mjs`; `broker_pnl/tests/fixture/make.mjs`, `tests/fixture/main.ts` (`?uni=big`) |
| One picker body for both pages, names whole, whole rows, the scrollbar in its column, the dialog in the window (M953, M954, M955) | done | `87f72171f` | `shared/uni-picker.ts` (new), `shared/uni-picker.css` (new), `leaderboard/src/dialogs.ts`, `src/main.ts`, `src/styles/leaderboard.css`; `broker_pnl/src/controls.ts`, `src/view.ts`, `src/words.ts`, `src/main.ts`, `src/styles/broker_pnl.css`, `tests/fixture/main.ts` |
| Tests (vitest, look checks UNI1, UNI2, old steps on the new names) | done | `55f261415` | `leaderboard/tests/uni_picker.test.ts`, `uni_picker_styles.test.mjs`, `tests/look/check.mjs`; `broker_pnl/tests/uni_picker.test.ts`, `view.test.ts`, `tests/look/check.mjs` |

### Root causes (verified in the code at `96ba835ba` and measured in the browser on the made-up real-size data)

Leaderboard (`apps/edge-bff/leaderboard`):
- `src/styles/leaderboard.css:327` `.pk{width:min(560px,…)}` and `:341` `.uni-g{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}`:
  three columns of about 169 px. `:345` `.ur span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`:
  measured 74 names cut with "…" at 1440 px ("Consumer Non-Cyclicals", "Property & Real Estate", "Transportation & Logistic",
  the long industries and indexes).
- `:342` `.ug{max-height:300px;overflow:auto}`: the group's title and rows scroll in one box whose height is not a whole
  number of rows: the last row cut by 10 px at every desktop width, 6 px on a phone (`:348` `.ug{max-height:160px}`). Its 4 px
  scrollbar stands at the box's right edge, with no divider, 12 px from the next column's ticks.
- `src/dialogs.ts:19-25` `frame()` centres the dialog on its body before `universePicker` draws the groups into it
  (`:86-115`, the body is an empty `.uni-g` at that moment), so the dialog grows down from a top chosen for a small box:
  measured 63 px past the foot of a 1152 × 650 window and 180 px past a 390 × 844 phone's (KS-04).
- `src/dialogs.ts:94` `grp()` writes its `none` sentence whenever no row is shown: a search that matches no industry said
  "Industries are not in the published files yet." (KS-21).

Broker P&L (`apps/edge-bff/broker_pnl`):
- `src/styles/broker_pnl.css:566` `.un-l{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}`: 32 names cut at 1440 and
  1152 px on the real-size data ("Agricultural Food Products & …", "ESG Sector Leaders Select L…").
- `:576` `.un-s .pk-list{height:132px}` on a phone with `:73` `.pk-list{padding:4px 0}` and 28 px rows: 124 px of rows, the
  fifth cut by 12 px. On a desktop its 256 px was whole rows only because every row was one line.
- `:73` `.pk-list{overflow:auto}` at the section's full width: the scrollbar touches the divider (0 px).
- Suspected and not measured on the live data: the real names were cut the same way on the beta (the code is the same).

Both (KS-23, KS-24): the same picker was written twice, `leaderboard/src/dialogs.ts:86-115` and
`broker_pnl/src/controls.ts:184-211`, with two style sets: different widths (560 and 760 px), heads (the shown count; the total
and "n picked"), index labels ("EX01 · High Dividend 20"; "High Dividend 20 EX01"), the "Members as of" note on one page only,
and different empty states.

### What it does now

- `apps/edge-bff/shared/uni-picker.ts` and `.css` draw and fit the three groups for both pages; each page keeps its own
  dialog frame (title, search, foot, the same frame as its other pickers), its choices and counts.
- The dialog is 760 px wide (the shared broker picker's width; the window less 16 px on a phone). Three equal columns with a
  1 px divider, each with its head row (the group, its number of choices, "n picked"), the Index group's "Members as of"
  note (the Leaderboard now shows it too: its files carry the date), one column under 600 px.
- Every name whole: a name that does not fit wraps to a second line inside its column (`overflow-wrap:anywhere` for a long
  word), its count on the first line at the right; never "…".
- Each list scrolls inside its own column: `scrollbar-gutter:stable` (the bar's room is kept whether the list scrolls or
  not, so no row moves when it starts to), the bar 4 px from the divider (`margin-right:4px`), the counts 8 px from the bar,
  the next column's ticks 17 px from the bar.
- Each list ends on a whole row at rest: rows are of any height (one or two lines), so the list is cut after the last row
  that fits in its room (`wholeRows`, `fitWhole`), each row grown by the same few px (at most half its height, T2's 1.5×) to
  fill the room; the Index list gives the note's height from its room so the three lists end on one line. The room is 256 px
  (144 px stacked), less what the dialog would run past the window; the fit runs again on a resize and once the fonts are in,
  and again at the width it leaves (a dialog body that dropped its scrollbar once the lists fit widened the columns and
  unwrapped a name: a sliver of the next row showed at 1384 × 440 until the fit was repeated; found by the UNI2 step).
- A tick sets only the ticks and the heads' counts: the list keeps its scroll, its nodes and the focus (KS-10); a search
  draws the rows anew from the top; a search that hides every choice of a group says "No match".
- Leaderboard: the dialog is centred as drawn and kept inside the window on a resize (every dialog of `frame()`, the Nego
  Brokers picker too). Index rows read as Broker P&L's: the name, then its code in grey when they differ.
- Broker P&L: a press on a list's free room or its scrollbar never drags the picker (`view.ts` `PK_NO_DRAG` takes
  `.ugp-list`, as it took the old `.pk-list`; red without it in UNI2).

## Tests run

- vitest (after `npm run build`): Leaderboard 11 files, 110 passed, 1 skipped (new `uni_picker.test.ts` 7,
  `uni_picker_styles.test.mjs` 6); Broker P&L 18 files, 184 passed (new `uni_picker.test.ts` 3; `view.test.ts` one selector more in its no-drag case).
  `tsc --noEmit` clean on both; `npm run build` (Leaderboard), `npm run build` and `npm run build:fixture` (Broker P&L) pass.
- Look checks (made-up data, real-size universe, scrollbars shown for the UNI steps):
  - Leaderboard `tests/look/check.mjs`: all 58 steps passed (51 before, F5 on the new class names, and 7 new: UNI1 × 6, UNI2).
  - Leaderboard `tests/look/refine17.mjs`: all 17 steps passed (its server takes the real-size fixture too).
  - Broker P&L `tests/look/check.mjs`: all 204 steps passed (197 before, UF1 and UF2 on the new class names, and 7 new: UNI1 × 6,
    UNI2); its timing guards unchanged in kind (V4 Show 149 ms).
  - UNI1 (each page, 1440 × 900 and 1152 × 650 light and dark, 390 × 844, 360 × 740 dark): 760 px (the window less 16 px on a
    phone), three equal columns with 1 px dividers (one on a phone), no name cut (ellipsis, text past its box, name over its
    count), each list's last row in view whole (±0.5 px), the scrollbar's room kept and at least 4 px from the divider, the
    counts at least 8 px from the bar, the three lists ending on one line (±1 px), nothing between the dialog and the groups
    scrolling, the dialog inside the window, 58 industries and 33 indexes, the "Members as of" note.
  - UNI2 (each page): a tick 40 % down the Industry list keeps its scroll, its node and the focus, "1 picked"; "No match" in
    each group; a narrowing search keeps the dialog's height and starts the list at its top; the tick kept through the
    search; resized to 1096 × 650, 390 × 844, 1384 × 440 (the lists give way: under 255 px) and back to 1384 × 900 (they take
    their room back), the UNI1 measures after each; on Broker P&L a press on a scrollbar and under a list's rows does not
    drag the picker.
  - Red on the old code: the generic measure of `/tmp/claude-0/s/171970430511/scratchpad/uni/scripts/shots.mjs` on the
    base build gave the defects above (Leaderboard 74 names cut, the last row 10 px cut, the bar 12 px from the next ticks,
    the dialog 63 and 180 px past the window; Broker P&L 32 names cut, the phone lists 12 px into a row, the bar at the
    divider); the same measure on the branch gives 0 cut, 0 px (0.1 px on the Index list), 17 px, the dialog inside. The
    no-drag case of UNI2 was run red with `.ugp-list` taken out of `PK_NO_DRAG`; the 1384 × 440 case of UNI2 was red before
    the repeated fit.
- Python (`apps/edge-bff`): `pytest tests/test_leaderboard.py tests/test_broker_pnl.py tests/test_ui_consistency.py
  tests/test_focus_ring.py tests/test_broker_row_look.py tests/test_table_rove.py tests/test_storage_registry.py
  tests/test_seg_selected_dark.py tests/test_decisions_small.py tests/test_page_apps_wired.py`: 121 passed, 47 skipped, 1
  failed in this container only: `test_broker_pnl.py::test_the_returns_file_is_relayed_like_the_others_and_the_name_rule_is_the_publishers`
  imports `apps/terminal-publisher/broker_pnl.py`, which imports `fnstamp` from its own folder (not on the path here; it
  passes with `PYTHONPATH=../terminal-publisher`, 1 passed). No file of that test changed.
- No formula document's fingerprinted file changed (the pickers are dialogs): `LEADERBOARD_FORMULAS.md` and
  `BROKER_PNL_FORMULAS.md` not touched. No new browser storage key. `git diff --check` clean.
- KNOWN SLOP probe (`docs/known-slop/probe/slop_probe.mjs`, `--root` the dialog, `--click` its button, real-size data):
  Leaderboard at 1440, 1152, 390, 360 light and dark: 0 rows after the rule sentence was balanced (before that, 2 `look` rows
  KS-01 sentence-wraps-an-orphan at 390 and 360: "Picks in one group: any of them. Picks in two groups: both." left "both."
  alone, fixed with `text-wrap:balance`); laptop widths 1152-1536: 0 rows; the focus walk (25 Tab presses) at 1440: 0 rows.
  Broker P&L at the same widths light and dark, laptop widths and the focus walk (dark): 0 rows. The same probe on the old
  code with the real-size fixture (`01c0624cd`, a temporary worktree, removed): Leaderboard 151 rows, 3 failing (KS-04
  pop-past-the-screen-y at 1152, 390, 360) and 146 KS-01 text-cut, 2 orphans; Broker P&L 60 KS-01 text-cut. The probe did
  not flag the old lists' cut last rows (its row reading does not take these boxes); the pages' UNI steps measure them.

Pictures (made-up data, not committed), `/tmp/claude-0/s/171970430511/scratchpad/uni/`:
- before: `before-leaderboard-1440-light.png` (the user's case: names cut, bars against the next column, last rows cut),
  `before-leaderboard-1152-light.png` (the dialog past the window's foot), `before-leaderboard-1440-dark.png`,
  `before-leaderboard-390-light.png`, `before-broker_pnl-1440-light.png`, `before-broker_pnl-1152-light.png`,
  `before-broker_pnl-1440-dark.png`, `before-broker_pnl-390-light.png`;
- after: the same names with `after-` (for example `after-leaderboard-1440-light.png`, `after-broker_pnl-1440-dark.png`,
  `after-leaderboard-390-light.png`).

## KNOWN SLOP checklist (the lines that apply)

- Step 0 probe: run on both pickers at 1440, 1152, 390, 360, light and dark, the laptop widths and the focus walk: 0 rows
  (above). Pass.
- KS-38 (mockup parity): no mockup for this item (the brief's design: Broker P&L's frame for both). n/a.
- KS-37 Inter: both pages load Inter from /fonts; the checks wait for `document.fonts.ready`; the shared module fits again
  once the fonts are in. Pass.
- KS-36: the dialog is 760 px at every laptop width; the probe's laptop run: 0 rows. Pass.
- KS-01: no name cut (UNI1 measures every row of the three groups at six sizes on both pages); the rule sentence balanced.
  Pass.
- KS-02: the three lists end on one line (the note's height given from the Index list); a short list after a search keeps its
  room (the dialog does not jump; the room under its rows is the list's own). Pass.
- KS-03: every list's last row in view whole at rest, at every size, after a resize and in a 440 px window. Pass.
- KS-04: the dialog inside the window at every size, after a resize and in a short window (the lists give way). Pass.
- KS-05: fitted again after a resize, at the width its own fit leaves, and after the fonts load. Pass.
- KS-06: ticks in ink (`accent-color:var(--text)`), dark theme followed, the focus walk clean, a muted (zero) row in
  `--text-3` instead of the old `opacity:.5` (which put its text under 4.5:1). Pass.
- KS-07: one module for the picker's body on both pages; each page's frame unchanged. Pass.
- KS-08: nothing drawn over anything: the bar 4 px from the divider and 17 px from the next column's ticks, a name never
  under its count. Pass.
- KS-09: a tick or hover moves nothing (gutter kept; only the ticks and the heads change). Pass.
- KS-10: a tick keeps the list's scroll, node and focus (UNI2). Pass.
- KS-11: a search, a clear and a tick keep the draft picks (UNI2); n/a beyond.
- KS-12: no new state on `<html>`, no storage key; the resize listener removes itself once the dialog is gone. Pass.
- KS-13: a tick replaces no node; the Leaderboard's timing guards in its check pass. Pass.
- KS-21: a search with no match says "No match", not that the data is missing (the Leaderboard's old sentence). Pass.
- KS-23: one home for the body, its words ("n picked", "No match", "Members as of") and its rule; the old copies removed
  (vitest guards: no page rule for the groups, both pages import the module). Pass.
- KS-24: both pages, the page build and Broker P&L's fixture build (its entry imports the CSS), every dialog of the
  Leaderboard's `frame()` (kept in the window), the stock window's strip of Broker P&L (the same `openUniPicker`). Pass.
- KS-29: the measures red on the old build, the no-drag and short-window cases red without their fix (above); vitest in
  CI; the look checks run by their author.
- KS-30: comments in the code; UI_TABLES_LAYOUT.md and KNOWN_SLOP.md wording proposed below.
- KS-14 to KS-20, KS-22, KS-25 to KS-28, KS-31 to KS-35: not touched. n/a.

## Proposed ERRORS entries (range M953-M955)

- **M953 Leaderboard: the Universe dialog cut its names, its last rows and its room, and grew past the window.** Symptom
  (the user 2026-12-18, screenshot: "kamu liat scrollbar sampingnya ada 3", "terlalu dempet"): three columns of about 169 px,
  names cut "Consumer Non-Cy…", "Real Estate Manag…", each column's scrollbar 12 px from the next column's ticks, the last row
  of each column cut; measured on made-up data of the published size: 74 names cut at 1440 px, the last row 10 px cut (6 px on
  a phone), the dialog 63 px past a 1152 × 650 window and 180 px past a phone; a search with no industry said "Industries are
  not in the published files yet". Cause: `leaderboard.css:327` (560 px), `:341-345` (three columns with a 12 px gap, a
  300 px `max-height` box for title and rows, names `nowrap` with an ellipsis), `:348` (160 px on a phone),
  `dialogs.ts:19-25` (centred before the groups were drawn), `:94` (the empty sentence for any empty list). Solution: the
  shared picker body (M955), the dialog centred as drawn and kept in the window on a resize, "No match" for a search;
  commit `87f72171f`. Lesson: a dialog is placed after its content is drawn; a list of names is tried with the longest real
  names at the narrowest column. Classes KS-01, KS-03, KS-04, KS-21.
- **M954 Broker P&L: the Universe picker cut its long names and its phone lists, its scrollbars on the dividers.** Symptom:
  measured on the made-up meta at the published size: 32 names cut with "…" at 1440 and 1152 px, the phone lists 12 px into
  a row, each scrollbar against the divider. Cause: `broker_pnl.css:566` `.un-l` (`nowrap`, ellipsis), `:576` (132 px with
  4 px padding over 28 px rows), `:73` (the list's scrollbar at the section's edge). Solution: the shared body (M955); commit
  `87f72171f`. Lesson: a fixed list height in px is whole rows only for one row height; names that may wrap need the cut
  measured from the rows. Classes KS-01, KS-03.
- **M955 The Universe picker drawn two ways on two pages.** Symptom: the same filter (Sector, Industry, Index) was 560 px on
  the Leaderboard and 760 px on Broker P&L, with different heads, index labels, notes and empty states, and each page's
  defects of its own (M953, M954). Cause: two copies of the markup and the style (`leaderboard/src/dialogs.ts:86-115` with
  `leaderboard.css:341-348`; `broker_pnl/src/controls.ts:184-211` with `broker_pnl.css:559-576`). Solution:
  `apps/edge-bff/shared/uni-picker.ts` and `.css`, one body (760 px, dividers, head rows, the note, names whole, whole rows of
  any height, the scrollbar in its column, a tick that keeps the list) that both pages draw with their own choices and
  frame; vitest guards that no page styles the groups again. Commit `87f72171f`. Lesson: what two pages show alike lives in
  one module both import. Classes KS-23, KS-24.

## Proposed re-check ledger rows

- `fix/refine17-uni-picker-lb` (`87f72171f`; Leaderboard, the Universe dialog), status `waiting`, finding M953 as written
  above, tested by its author with the Leaderboard check's UNI1, UNI2 and F5 steps.
- `fix/refine17-uni-picker-bp` (`87f72171f`; Broker P&L, the Universe picker on the filter bar and the stock window's
  strip), `waiting`, M954, tested by its author with the Broker P&L check's UNI1, UNI2, UF1, UF2 and PP1 steps.
- `fix/refine17-uni-picker-one` (`87f72171f`, tests `55f261415`; both pages), `waiting`, M955: one body, one width, one
  column rule on both pages (the same UNI_RULE in both checks; `leaderboard/tests/uni_picker_styles.test.mjs`).

## Needs from others

1. `UI_TABLES_LAYOUT.md` (main agent):
   - T2, after "Helpers": "Rows of different heights (names that wrap to a second line): `shared/uni-picker.ts` `wholeRows`
     and `fitWhole` cut the list after its last whole row and grow each row by the same few px (at most half its height);
     the fit runs again at the width it leaves (a scrollbar of the box around it that comes or goes changes the wrapping)."
   - T4, at its end: "Lists side by side each keep their scrollbar inside their own column: `scrollbar-gutter:stable` and a
     margin of 4 px from the divider, the figures 8 px from the bar (the Universe picker, round4-u)."
   - Section 5, a row: "Leaderboard and Broker P&L · the Universe picker (Sector, Industry, Index; one module
     `shared/uni-picker.ts`, 2026-12-18) | n/a (a name left, its count right) | yes (rows of any height, `wholeRows`; the
     note's height given from its list so the three lists end on one line; again on a resize and in a short window) | yes
     (the lists end on one line) | each page's `tests/look/check.mjs` UNI1, UNI2 (1440 and 1152 light and dark, 390, 360,
     scrollbars shown, a 440 px window)".
2. `docs/known-slop/KNOWN_SLOP.md` (main agent): examples M953 (KS-01, KS-03, KS-04 "a dialog centred on its empty body",
   KS-21), M954 (KS-01, KS-03 "a fixed list height in px is whole rows only for one row height"), M955 (KS-23, KS-24), and
   their Index rows.
3. Optional, the Terminal's owner: `apps/edge-bff/terminal/src/app/algo/edgeAlgo.ts:291-316` `fitRows` holds the same
   arithmetic for rows of different heights as `shared/uni-picker.ts` `wholeRows` (KS-23). Not changed here (another
   builder's file); a later change may import `wholeRows`.
4. `EXEC.md` register: the item built on this branch (commits above).

## Open (for the user, with context)

1. **The two dialogs' frames.** What it is: the frame around the three groups (title bar, search box, foot). Facts: the groups,
   the width and the column rule are now one on both pages; each frame stayed as the page's other pickers draw it: the
   Leaderboard's "Universe" with a close button, its search 28 px tall and the sentence "Picks in one group: any of them.
   Picks in two groups: both." under the groups; Broker P&L's "Sector, industry and index" with a grip and "Drag to move", a
   32 px search, that sentence as the filter's hover, its Clear as a blue link. Options: A keep each page's frame (as its
   other pickers on that page); B one frame for both (title, search, sentence, buttons), which changes how one of the pages'
   other pickers look next to it.
2. **Rows that grow to end a list on a whole row.** What it is: UI_TABLES_LAYOUT T2 (rows grow at most 1.5 times to fill the
   list exactly). Facts: when the next row of a list is a two-line name, the rows shown grow by up to a few px each (on the
   made-up data the Index rows 32.8 px, the Sector rows 28 px: the Index list is shorter by its "Members as of" note and its
   next row has two lines). Options: A keep (T2, the three lists end on one line); B rows at their own height and each list
   ending up to one row higher than the others (a band of at most 44 px above the foot line in that column).

## Commits

- `01c0624cd` Universe picker fixtures at the published size: 12 sectors, 58 industries, 33 index lists of long made-up names (round4-u)
- `87f72171f` Universe picker: one design for the Leaderboard and Broker P&L, every name whole, every list on a whole row, each scrollbar in its own column (round4-u)
- `55f261415` Universe picker checks: whole names, whole rows, the scrollbar's room, one width and column rule on both pages (round4-u)
- this report
