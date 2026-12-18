# FOLLOW3-P report (the user's UD449 B and UD450 B; 2026-12-18)

Branch `refine17/follow3-p`, from `3749c03f9` (claude/peaceful-allen-ntlwnr). No push, no deploy, no Railway, no database.
The shared records (ERRORS_AND_SOLUTIONS.md, EXEC.md, PLAN.md, RECHECK.md, the ledgers, the KNOWN SLOP index,
UI_TABLES_LAYOUT.md, CHART_INTERACTIONS.md) are not edited: their entries and wording are proposed below. Every page was
rendered from its fixture build (made-up data). Every change below was tested by its author only.

## Items

| Item | State | Commits | Files |
|---|---|---|---|
| UD449 B, a window opens with every sector its card highlights | done | `1fbb7083f`, look steps `141f962eb` | `sector/src/ctx.ts`, `src/cards/rot.ts`, `src/windows.ts`, `src/xv.ts`, `tests/follow3.test.ts`, `tests/look/refine17.mjs` |
| UD450 B a, Sector card tables on whole rows (M935) | done (every tab's card tables, the class) | `172ce5cdb` | `sector/src/ui.ts`, `src/app.ts` |
| UD450 B b, Sector card heads on one edge (M936) | done (every card head of the five tabs) | `377e6e0c4` | `sector/src/styles/sector.css`, `tests/follow3.styles.test.mjs` |
| UD450 B c, Broker P&L segmented controls never broken inside (M937) | done (the filter bar and every window strip); one choice left to the user (Open 1, 2) | `4d40ed11e` | `broker_pnl/src/segfit.ts` (new), `src/filters.ts`, `src/controls.ts`, `src/styles/broker_pnl.css` |
| UD450 B d, the lists fit their card on a phone (M938) | done (the cost card's list, which held the 29 px row, and the inventory card's list) | `62bc2bb1a` | `broker_pnl/src/cards.ts`, `src/styles/broker_pnl.css` |
| UD450 B e, no legend chip cut (M938) | done, with a larger defect of the same mechanism found and fixed (the inventory list hidden at 1480-1700 px) | `62bc2bb1a` | as d |
| UD450 B f, one quadrant palette (M939) | done: Weakening `--amber-500` on card, window, compass, tags | `696d43ac4`, `20481c48d` | `sector/src/quad-colors.ts` (new), `src/cards/rot.ts`, `src/xv.ts`, `src/xv-rot.ts` |
| Tests for c, d, e | | `87c814033` | `broker_pnl/tests/ud450.test.ts`, `tests/look/check.mjs` |

### UD449 B (decision; the user: "B: jendela terbuka dengan semua sektor yang disorot di kartu")
- **Before** (verified): `xv.ts` `pickOf` (`3749c03f9` `src/xv.ts:758-760`) seeded a window's highlight from the locked sector only
  (`hl = pin === sel ? [sel] : []`); the Rotation map window added the card's highlighted sectors as compared lines but faded
  (`xv-rot.ts:37` `seedExtra(... rotSel)`), the direction and detail windows not at all (`xv-rot.ts:85`, `:117`, `extra: []`).
- **Now:** a card declares the sectors it highlights together (`Card.hi`; `cards/rot.ts` `rotHi` = `S.rotSel` on the
  Rotation map, direction and detail cards); `windows.ts openWindow` hands them to `openXv`, and `pickOf` (one rule for
  every window with a sector pick) chooses every one of them, adds each to the drawn sectors (its colour), keeps the card's
  order; without a highlight the lock's rule stands. Esc clears the highlight before it closes the window (unchanged).
- **Which windows have the same choice:** all 22 windows take their sector pick through `pickOf`; only the Rotation tab's
  map, direction and detail cards highlight several sectors at once (Ctrl, `S.rotSel`), so only their three windows open with
  several (`rmWin`, `dsWin`, `rtWin`). The stock momentum quadrant card shows one sector and declares none (its window keeps
  the lock's one sector); the other tabs' cards highlight one sector (`S.pin`) and keep the lock's rule.

### UD450 B a (defect M935; root cause verified)
- **Cause:** `sector.css:133` `.tc .tbl-wrap{flex:1 1 0;min-height:0;overflow:auto}`: a card's table takes the flex share its
  card leaves it, and nothing fitted that share to rows; on a phone `sector.css:587` caps five of them at `max-height:420px`.
  Measured on the old code: the Rotation detail 5 px into a row at 1152-1184 px, 18 px at 1216-1920 px (the page alone),
  31 px at 1152 px in the shell, 12 px on phones; and the same class on the other tabs: Sector drill-down 15-32 px, Beta and
  correlation 5-31 px, Breadth by sector 3.8-21 px, Stock detail 7-25 px.
- **Fix:** `ui.ts fitCardTables`: `shared/table-fit.ts fitList` on each card table after the card is drawn (before its
  scroll comes back) and in the next frame (`app.ts renderCard`); rows grow at most 1.5x (the Rotation detail's 36 px rows
  39 px at 1248 px). A table whose rows all fit keeps them; a card drawn in a window is the window's to fit. The fade at the
  foot stays the "more below" cue.

### UD450 B b (defect M936; root cause verified)
- **Cause:** `edge-canonical.css:146` `.card-h .pctl{margin-left:auto}` and `sector.css:63` `justify-content:flex-end`: a
  head whose title and controls did not fit on one line put its controls alone at the right of a second line, and a control
  group that wrapped put its own lines at the right too. Measured (probe, KS-36 control-row-lines-apart): the Rotation map and
  direction heads at 1216-1312 px (100-208 px apart), and 25 more heads of the five tabs at laptop widths and on phones.
- **Fix:** `.tc .card-h .pctl{margin-left:0;justify-content:flex-start}`. The title (`flex:1 1 220px`) grows into a shared
  line, so a one-line head still ends its controls at the card's right edge (checked); a wrapped head starts them at the
  title's edge, and a group that wraps breaks between whole groups on that edge. "One line where it fits" is checked: a
  second line only when the controls do not fit beside the title's 220 px least width.

### UD450 B c (defect M937; root cause verified)
- **Cause:** `spec-v1.2.css:185` `.seg{flex-wrap:wrap}` and `broker_pnl.css:604` (base) `.tb .seg{max-width:100%}` under 760 px:
  on a phone the Behaviour (364 px) and Accumulation (375 px) controls are wider than the bar's room (302 px at 360 px, 332 at
  390, 372 at 430), so their buttons wrapped inside the control, and each group (`filters.ts` `g()`, a wrapping flex row)
  put its label alone above wherever the browser broke it (probe KS-36 control-group-split at 360 and 390 px).
- **Fix:** `segfit.ts fitSegs`, run by `filters.ts wireFilters` after every drawing of a strip (so after a resize too; the
  page bar, the stock window's strip, the windows' tools): a label beside its control where both fit, else above it as a
  column by design (`.g.stk`); a control is one line of whole buttons; too wide, its buttons' padding narrows (9 down to 4 px,
  the gaps 2 to 1 px; 4 px is the Alerts page's phone padding), words unchanged; still too wide, the page's short words where
  it has them (Behaviour: "Dip buy", "Dip sell", "Rally buy", "Rally sell", the words the cost card's list already writes,
  `words.ts BSH`; the full names stay the accessible name and the title; attribute `data-sw`, since `data-s` is the sort
  heads'); as the last resort a sideways scroll in its line, the side with more choices faded, the chosen one in view.
- **Result:** 390 px: both controls whole on their full words (Behaviour 5 px padding, Accumulation 4 px); 360-375 px:
  Behaviour on its short words, Accumulation (labels served by `catalog/broker_pnl_criteria.json`, which the page does not
  shorten) scrolls with its fade (Open 1); 412-430 px: full words; laptops unchanged (checked: no group fitted).

### UD450 B d (defect M938; root cause verified)
- **Which list:** the 29 px past the screen at 360 px is the cost card's list ("Close and avg cost", `#trap .ls`, its Avg
  column), not the inventory's (FOLLOW2-P's "Noticed" named the inventory card at `cards.ts:449`); the inventory's list had
  the same mechanism (its "vs cost" past its card at 360-375 px, its rows scrolling 4 px sideways at 390 px). Both fixed.
- **Cause:** the cost card's list (base `cards.ts:294-297`, `:315`): columns of fixed px (each its widest cell) with 16 px gaps,
  the list `Wd - 32` wide on a phone: 389 px of cells in 294 px; the inventory's (base `:449-456`, `:466`): six columns of
  `minmax(widest,1fr)`, the gaps narrowed to 2 px at most, still 34 px over at 360 px.
- **Fix:** gaps narrow first, then columns give way: the cost card's Behaviour (a filter of the page too), then Lots
  (`TRAP_GIVE`); the inventory's Share (Lots held over their total), then Corr. (`INV_GIVE`); the broker, its average cost and
  the close against it always stay. Under the chart the cost list shares its free width between its columns (no blank at its
  right). 360-390 px: the cost card drops Behaviour (gaps 16 px), the inventory drops Share (gaps 2-8 px); 412-430 px: every
  column. Open 2 asks about the order.

### UD450 B e (defect M938; root cause verified; wider than the probe saw)
- **Cause:** `broker_pnl.css:204` `.icol{flex:none}` with no width (base `cards.ts:458`): the chart's column took its legend's
  one-line width (twelve chips of the 849 stocks' broker-sides, 789 px at 1504 px), so the card's edge cut "XI-F" (the probe's
  2 px) and hid "Other 6" and "Close" whole; and it pushed the whole list out of the card: at page widths of about 1480-1700 px
  (the inventory card 700-760 px, side by side since base `:437` `narrow = clientWidth < 700`) the list was 0 px wide outside
  the card, with the default data too (measured on the old code: list at x 934-934 in a card ending at 764), and the chart
  and list ran 242-302 px past the card's foot; under the chart (1440 px) the list cut its third row by 16 px. A fixed
  58/42 split (base `:442`) could not hold the list's 420 px of columns anyway (261-281 px).
- **Fix:** the column has its chart's width and its legend wraps inside it; the list goes beside the chart only where its
  columns (measured) fit beside a chart of at least half the card, else under it as at 1440 px; beside, it takes the card's
  height left and scrolls in it; it ends on its last whole row (`fitList(ilb, { rows: '.ilr' })`, which also mends the
  list under the chart: it cut its third row at 1440-1600 px). With these fixtures the card is under 970 px at every width, so
  the list is under the chart at 1480-1700 px now (Open 3); the beside layout is checked with the card forced to 1000-1300 px.

### UD450 B f (defect M939; design decision)
- **Cause:** three palettes written separately: the card's `cards/rot.ts:14` `QC` (Weakening `--amber-400`), its tint `:16`
  and compass `:279`; the window's `xv.ts:33` `QC` and its scatter's `:625` (`--amber-500`); the window compass `xv-rot.ts:25`
  (`--amber-400`).
- **Fix:** `quad-colors.ts` holds the four hues once (`QUAD_HUE`, `QUAD_CORNERS`, `angHue`); the card, its tints, both compasses,
  the window's tags, map and scatter read it; the windows' CSS marks (`sector.css .xv-ql.q2`, `.xv-qbg .q2`) already used
  `--amber-500` and a test keeps them equal.
- **Kept `--amber-500` (#d9890e), why:** contrast of a mark (WCAG 1.4.11 wants 3:1): on the light card 2.79:1 (on its tint 2.64)
  against `--amber-400`'s 2.03 (1.92), the nearest of the two to 3:1; on the dark card 6.78 against 9.32, both well above; the
  palette scale has no dark override, so both themes use the same value. And `--amber-400` is Energy's own sector colour
  (UD419): since UD422/UD433 a chosen Energy head took exactly the card's Weakening hue; now they differ. The sector colours
  (UD419) are not touched (UD448 A).

## Tests run (on the branch head, fixture builds)
- vitest after `npm run build`: Sector 186 passed (21 files; new `follow3.test.ts` 10, `follow3.styles.test.mjs` 2);
  Broker P&L 181 passed (16 files; new `ud450.test.ts` 6). `tsc --noEmit` clean on both.
- Red on the old code (the new tests copied into a worktree of `3749c03f9`): Sector 7 of 9 assertion tests fail (the 2 that
  pass guard the unchanged lock rule); Broker P&L 6 of 6 fail (with the missing modules stubbed so the assertions run).
- Look checks:
  - Sector: `refine17.mjs` 23/23 (16 + 7 new: UD449; UD450 a, b in the shell 1152-1920 px, the page alone 1208-1592 px, the
    phones, after a resize; f light and dark), `windows.mjs` 16/16, `zoom_hover.mjs` 13/13, `round2.mjs` 17/17, `check1.mjs`
    29/29, `check2.mjs` 30/30, `check3.mjs` 16/16, `select_hover.mjs` 4/4, `v11.mjs` 17/17. The 7 new steps fail on the old
    build (all 7: map window chose 1 of 3 sectors; rotB 31 px into a row at 1152; rsA head lines at 573/687; card Weakening
    rgb(245, 166, 35)).
  - Broker P&L `check.mjs`: all 197 steps (158 before + 39 UD450; commit `87c814033` says 42, it is 39). On the old build 32
    of the 39 fail; the 7 that pass there are the guards (laptops unchanged, the window strip at 1152 px, the lists at 412-430
    px). Timing guards unchanged: V3 pick 58 ms, sort 96, rail 36, top 15 (< 100); V4 Show 189 ms (< 250).
- Python: `apps/edge-bff` `pytest tests/test_sector.py tests/test_sector_colors.py tests/test_ui_consistency.py
  tests/test_focus_ring.py tests/test_storage_registry.py tests/test_seg_selected_dark.py tests/test_decisions_small.py
  tests/test_broker_pnl.py tests/test_broker_pnl_criteria.py`: 133 passed, 51 skipped (`test_sector_colors.py` caught a
  sector hex in a comment of `quad-colors.ts`: fixed in `20481c48d`). `scripts/tests` `test_known_slop.py`,
  `test_sector_formulas_doc.py`, `test_broker_pnl_formulas_doc.py`: 13 passed; `sector_formulas_doc.py --check`,
  `broker_pnl_formulas_doc.py --check`: OK (no fingerprinted file changed). `git diff --check`: clean.
- KNOWN SLOP probe (`slop_probe.mjs --widths 360,390,1152..1536 (32 px steps, 1280, 1366),1920 --tabs 0 --no-sticky`, the page
  alone), failing rows before -> after:
  - Sector Overview 6 -> 0; Relative strength 65 -> 7; Rotation 33 -> 0 (light and dark); Pair matrix 39 -> 13; Breadth 111
    -> 25. Left: the page's own scroll box read as a list (`div#view.page` KS-03, on the old code too), the Weekly excess
    heatmap at 1216 px (KS-08, Noticed 1), the Breadth table's designed two-line head "Δ EMA50 1W" (KS-01 label-wraps 2 px,
    on the old code too).
  - Broker P&L default 122 -> 103 (light and dark the same), 849 stocks 124 -> 104. Left: the Stocks table's designed two-line
    heads (KS-01 label-wraps 2 px, FOLLOW2-P "Noticed") and the page's scroll box (KS-03 `main#view`). Gone: every KS-36,
    KS-04 and the "XI-F" KS-01.
- Screenshots (fixture data, not committed): `/tmp/claude-0/s/171970430511/scratchpad/follow3-p/shots/` before-rot-1248.png and
  after-b-rot-1248.png (Rotation heads and detail table), after-b-rot-390.png, after-b-rs-1440.png (one-line heads keep their
  controls right), before-bp-390.png and after-c-390.png, after-c-360.png (the filter bar), before-d-trap-360.png and
  after-d-trap-360.png (the cost list), before-d-360.png and after-d-360.png (the inventory list), before-e-1504.png and
  after-e-1504.png (the inventory card), rs-1216.png (Noticed 1).

## KNOWN SLOP checklist (the lines that apply)
- Step 0 probe: run on both pages at the widths above, before and after (above). Fail rows left: pre-existing and outside
  these items (named above). Pass for what this work drew.
- KS-38 (mockup parity): no mockup for these items (UD449 is a rule, UD450 layout fixes): n/a.
- KS-37 Inter: both pages load Inter from /fonts; the checks wait `document.fonts.ready`. Pass.
- KS-36: Sector card heads at every laptop width (shell and alone) and phones; Broker P&L strips at 360-430 px and laptops,
  the stock window's strip; probe: no KS-36 row left on either page. Pass.
- KS-01: no chip cut (e), no button text cut, short words with full names (c). Pass.
- KS-02: the cost list under its chart shares its free width; Sector rows grow to fill their share. Pass.
- KS-03: every Sector card table and the inventory list end on a whole row at rest and after a resize. Pass (the page's own
  scroll box rows are the probe reading a page, not a list).
- KS-04: nothing past the card or the screen at 360-430 px; the inventory list inside its card at 1152-2560 px; the scroll of
  a segmented control has its cue. Pass.
- KS-05: measured after a resize (Sector 1440 -> 1216 -> 1440; Broker P&L 360 -> 430). Pass.
- KS-06: dark theme followed (f in both themes; c in dark; probe dark on Rotation and Broker P&L). Pass.
- KS-07: the shared `fitList` (Sector cards, inventory list), one strip fit (`fitSegs`) for every strip, the page's existing
  short words (BSH). Pass.
- KS-08: nothing new drawn over anything (the scroll fade is a mask). Pass.
- KS-09: no zoom or hover changed. n/a.
- KS-10: a short-word choice keeps working and its focus key holds (`data-v` stays); not measured beyond the existing V1/T11
  steps, which pass.
- KS-11: the window's highlight (UD449) ends with Esc before the window closes (step "UD449"). Pass.
- KS-12: no new storage key, no state on `<html>`. n/a.
- KS-13: Broker P&L V3/V4 timing guards pass (above). The Sector page has no timing step; `fitCardTables` adds one fit per card
  table per drawing.
- KS-14 to KS-22: no figure changed. n/a.
- KS-23: one rule each: `pickOf` with `Card.hi`, `QUAD_HUE`, `fitCardTables`, `fitSegs`. Pass.
- KS-24: siblings: all 22 windows (pickOf), every card table and head of the five tabs, every strip (page bar, stock window,
  windows' tools), both lists (cost and inventory), the compasses, tints, tags and CSS marks of the quadrants. Pass.
- KS-29: every new test red on the old code (above). The look checks are run by their author; vitest and Python in CI.
- KS-30: comments in the code; UI_TABLES_LAYOUT.md, KNOWN_SLOP.md and CHART_INTERACTIONS.md wording proposed below.
- KS-25 to KS-28, KS-31 to KS-35: not touched. n/a.

## Proposed ERRORS entries (range M935-M939)
- **M935 Sector Analysis: card tables ended inside a row (UD450 B a).** Symptom: the KNOWN SLOP probe's KS-03 last-row-cut on
  the Rotation detail (`[data-card=rotB] .tbl-wrap`) 5 px at 1152-1184 px and 18 px at 1216-1920 px (found by FOLLOW2-P
  2026-12-18, its Open 4); measured: 31 px at 1152 px in the shell, 12 px on phones, and the Sector drill-down, Beta and
  correlation, Breadth by sector and Stock detail tables 3.8-32 px. Cause: `sector.css:133` `.tc .tbl-wrap{flex:1 1 0}` (a flex
  share nothing fitted to rows) and `sector.css:587` (a 420 px cap on a phone). Solution: `ui.ts fitCardTables` (shared
  `fitList`) after each drawing of a card and in the next frame; commit `172ce5cdb`. Lesson: a list in a flex share is fitted
  where every card is drawn (one call in the page's card renderer covers every card of every tab). Class KS-03.
- **M936 Sector Analysis: a card head's controls alone at the right of a second line (UD450 B b).** Symptom: probe KS-36
  control-row-lines-apart on the Rotation map and direction heads at 1216-1312 px (FOLLOW2-P Open 4) and 25 more heads at
  laptop widths and on phones. Cause: `edge-canonical.css:146` `.card-h .pctl{margin-left:auto}` and `sector.css:63`
  `justify-content:flex-end`. Solution: `margin-left:0; justify-content:flex-start` on `.tc .card-h .pctl` (the title grows
  into a shared line); commit `377e6e0c4`. Lesson: a group pushed right by `margin-left:auto` stays at the far side when the
  row wraps; let the item before it grow instead, so one line still ends at the right. Class KS-36.
- **M937 Broker P&L: the filter bar's segmented controls broke inside on a phone (UD450 B c).** Symptom: probe KS-36
  control-group-split at 360 and 390 px, Behaviour and Accumulation 2-3 px (FOLLOW2-P "Noticed"); measured: Accumulation at
  430 px too. Cause: `spec-v1.2.css:185` `.seg{flex-wrap:wrap}`, `broker_pnl.css` `.tb .seg{max-width:100%}` under 760 px,
  controls of 364-375 px in rooms of 302-372 px. Solution: `segfit.ts fitSegs` from `wireFilters` (label above as a column,
  padding 9 -> 4 px, the page's short words, a scroll with its fade as the last resort); commit `4d40ed11e`. Lesson: a
  control wider than its row needs a designed fallback, never the browser's wrap. Class KS-36.
- **M938 Broker P&L: the cost and inventory lists past their card; the inventory legend's column pushed its list out of the
  card (UD450 B d, e).** Symptom: probe KS-04 Avg 29 px past a 360 px screen (the cost card's list; named as the inventory's
  by FOLLOW2-P) and KS-01 "XI-F" cut 2 px at 1504 px with 849 stocks; measured: the inventory's "vs cost" past its card at
  360-375 px, its rows 4 px sideways at 390 px; at page widths of about 1480-1700 px the inventory list 0 px wide outside its
  card (the default data too), "Other" and "Close" hidden, the card's body 242-302 px past its foot, and the list under its
  chart cutting its third row by 16 px at 1440 px. Cause: fixed px columns with 16 px gaps (base `cards.ts:294-297`), six
  `minmax` columns over a 2 px gap floor (base `:449-466`), `.icol{flex:none}` without a width (`broker_pnl.css:204`, base
  `cards.ts:458`), a 700 px threshold and a fixed 58/42 split for the side-by-side layout (base `:437`, `:442`). Solution: gaps
  then columns give way (TRAP_GIVE, INV_GIVE), the chart's column as wide as its chart, the side-by-side layout from the
  measured columns, the card's body bounded and the list on whole rows; commit `62bc2bb1a`. Lesson: a box sized by its content (`flex:none`) takes its
  widest child's one-line width: give it the width of what it holds; decide a two-column layout from the columns' measured
  widths. Classes KS-04, KS-01, KS-03.
- **M939 Sector Analysis: the Weakening quadrant's hue differed between the Rotation card and its window (UD450 B f).**
  Symptom: card `--amber-400`, window `--amber-500` (FOLLOW2-P "Noticed"), though UD288 B ties them to one look. Cause: three
  palettes written apart (`cards/rot.ts:14`, `:16`, `:279`; `xv.ts:33`, `:625`; `xv-rot.ts:25`). Solution: `quad-colors.ts`,
  Weakening `--amber-500`; commits `696d43ac4`, `20481c48d`. Lesson: what a card and its window must draw alike lives in one
  module both import. Class KS-23.

## Proposed re-check ledger rows
- `feature/refine17-ud449` (`1fbb7083f`; Sector Analysis, the Rotation tab's windows), status `to_check`, finding: "UD449 B: a
  Rotation map, direction or detail window opened from a card with several highlighted sectors opens with every one chosen,
  drawn in its colour, their stocks in the table; one highlighted sector opens alone; without a highlight the lock's rule;
  the stock quadrant window keeps one sector; Esc clears the highlight before closing".
- `fix/refine17-ud450a` (`172ce5cdb`; Sector), status `waiting`, finding M935 as written above, tested by its author with the
  refine17 "UD450 B a, b" steps.
- `fix/refine17-ud450b` (`377e6e0c4`; Sector), `waiting`, M936.
- `fix/refine17-ud450c` (`4d40ed11e`; Broker P&L), `waiting`, M937.
- `fix/refine17-ud450de` (`62bc2bb1a`; Broker P&L), `waiting`, M938.
- `fix/refine17-ud450f` (`696d43ac4`, `20481c48d`; Sector), `waiting`, M939.

## Needs from others
1. `UI_TABLES_LAYOUT.md` section 5 (main agent):
   - split the row "Overview, Sector cards, Watchlist, Screener, Backtest tables": add "Sector · card tables (every tab) | not
     measured | yes (`ui.ts` `fitCardTables`: `fitList` after each drawing of a card and in the next frame; UD450 B a, ERRORS
     M935) | n/a | `tests/look/refine17.mjs` "UD450 B a, b" (1152-1920 px in the shell and alone, the phones, after a resize)";
   - add "Broker P&L · the cost card's and the inventory card's lists (UD450 B d, e) | the free width shared (`minmax`) | yes for
     the inventory (`fitList` on `.ilb`) | n/a | `check.mjs` "UD450 d", "UD450 e"";
   - L9, after its rules: "A card head whose controls do not fit beside its title puts them on a second line from the title's
     edge; the title grows into a shared line, no `margin-left:auto` (Sector, UD450 B b, M936). A strip's segmented control is
     never broken inside: its label beside it or above it as a column, its padding narrowed, the page's short words, then a
     scroll in its line with its fade (Broker P&L `segfit.ts`, UD450 B c, M937)."
2. `docs/known-slop/KNOWN_SLOP.md` (main agent): examples M935 (KS-03, a flex share fitted in the card renderer), M936 and M937
   (KS-36), M938 (KS-04, KS-01, KS-03: a `flex:none` column sized by its legend's one line), M939 (KS-23), and their Index rows.
3. `CHART_INTERACTIONS.md` C6a, the Rotation map paragraph: "the quadrants' hues are one palette for the card and its window
   (`sector/src/quad-colors.ts`, Weakening `--amber-500`; UD450 B f)".
4. `EXEC.md` register: UD449 and UD450 built on this branch (commits above).
5. Memory note "feedback-sector-subpanel-windows" (read from memory in this task), item 5 or 11: a window opened from a card
   that highlights several sectors opens with all of them chosen (UD449 B, 2026-12-18). The main session may add it.

## Open (for the user, with context)
1. **Broker P&L, Accumulation on a phone under about 390 px.** What it is: the filter bar's Accumulation choice (Any, Net buy
   ≥ 6%, Bought on weakness, Steady buying), whose labels come from the criteria file edge-bff serves
   (`catalog/broker_pnl_criteria.json`, the page writes none of them). Facts: the four need 375 px at their normal padding and
   332 px at the least (4 px); a 360-375 px phone has 302-317 px. So there it scrolls sideways in its own line, the hidden side
   faded, the chosen one in view; at 390 px and wider it shows whole. Options: A keep the scroll; B give each criterion a short
   label in the criteria file (for example "Net ≥ 6%", "On weakness", "Steady"), shown only where the full ones do not fit
   (a change of the file, its start check in edge-bff and its contract: not this builder's files).
2. **Broker P&L, words and columns that give way on a phone (choices made inside UD450 B c, d).** Facts: under about
   368 px (so on a 360 px phone) the Behaviour choice shows "Dip buy, Dip sell, Rally buy, Rally sell" (the words the "Close
   and avg cost" list already uses; the full names stay in the tooltip and for screen readers). Where a list does not fit:
   the cost card's list leaves out Behaviour first, then Lots; the inventory leaves out Share first (it is Lots held over
   their total), then Corr.; at 360-390 px that is Behaviour and Share. Options: A keep; B other words or another order (say
   which).
3. **Broker P&L, the inventory card between about 1480 and 1700 px.** What it is: the "Who holds the inventory" card when it
   is 700-970 px wide. Facts: before, it put its chart beside a list that was in fact pushed out of the card (invisible); now
   the list goes under the chart there, as at 1440 px, which leaves the 430 px card a 160 px chart and two whole rows of the
   list (it scrolls). The list goes beside the chart only from a card of about 970 px (its columns need about 450 px).
   Options: A keep; B a taller card at those widths so the list shows more rows; C beside, with a chart narrower than half
   the card.
4. **Sector, the Rotation map window's quadrant names and tints (seen while unifying the hue, not changed).** Facts: the card
   writes its corner names (LEADING, WEAKENING ...) in the darker tag colours (`--amber-tag` etc., readable as text) and tints
   its quadrants at 7/8/6/6 %; the window writes them in the quadrant hue itself (WEAKENING 2.6:1 on the light window) and
   tints at 6/6/5/5 %. Options: A keep; B the window as the card (tag colours for the names, the card's tints).

## Noticed (pre-existing, not changed)
1. Sector, Relative strength tab at 1216 px (the page alone): the probe's KS-08 text-over-text on six figures of the Weekly
   excess return heatmap: the heatmap opens scrolled to its newest week, and its first week's cells pass under the sticky
   sector column (picture rs-1216.png). The same on the old code; the sticky column covers them by design.
2. Both pages: the probe reads each page's own scroll box (`div#view.page`, `main#view.page`) as a list with a cut row (KS-03).
   It is the page, not a list.

## Commits (branch `refine17/follow3-p`)
- `1fbb7083f` UD449 B: a Sector window opens with every sector its card highlights chosen (Card.hi, one rule in pickOf)
- `172ce5cdb` UD450 B a: every Sector card table ends on its last whole row (the shared fit, after each drawing)
- `377e6e0c4` UD450 B b: a Sector card head's controls that take a second line start at the title's edge
- `696d43ac4` UD450 B f: one quadrant palette for the Rotation cards and their windows (Weakening --amber-500)
- `141f962eb` Sector look check: UD449 B and UD450 B a, b, f as browser steps
- `4d40ed11e` UD450 B c: Broker P&L, a filter strip's segmented control is never broken inside (segfit.ts)
- `62bc2bb1a` UD450 B d, e: Broker P&L, the cost and inventory cards' lists fit their card; the inventory legend wraps in its column
- `87c814033` Broker P&L tests: UD450 B c, d, e (vitest and look-check steps)
- `20481c48d` quad-colors.ts: no hex value in its note (test_sector_colors.py: no page code writes a sector's colour)
- (this report)
