# REFINE-B report (EXEC-REFINE-17DEC RF3, RF5, RF10, RF17 Terminal divider, RF19, RF20, RF21, RF22, RF23)

Branch `refine17/refine-b`, from `15090ccfa` (the session branch claude/peaceful-allen-ntlwnr; the worktree's own HEAD
`0aab91f67` did not contain it, so the branch was reset to it first). Nothing pushed, deployed or written to a database.
Every page was rendered with made-up data (the pages' fixture builds; made-up Radar files written by a scratch generator
into the git-ignored `radar/tests/fixture/data`) or, for the Terminal, the look checks' exported rows kept in the session
scratchpad (outside Git). Every fix below was tested by its author only.

## Per item

### RF3 Broker P&L: Alt+B leaves the view (done)
- Root cause (verified in the code): every period change cleared the stored zoom (`broker_pnl/src/app.ts:52`, `:61`;
  `windows.ts:44`, `:47`, `:533-536`) and the stored zoom was keyed to the period (`lw.ts:177`, `zk` = first session +
  length), so the redrawn chart opened on the new period's last 63 sessions. Class KS-10 (a redraw that loses the reader's
  place).
- Fix (UD400 "1B"): before the redraw each chart's view is taken by its dates (`lw.ts lwCarry`, pure `src/carry.ts`
  viewDates / carriedRange) and the chart of the same id drawn next opens on those dates; the page's card (`setCustom(...,
  true)`, also through the "too long" Custom popover of an Alt+B pick) and every chart of the open window
  (`setWinPeriod(..., true)`). Period coloured, outside grey as before; "Reset zoom" shows and frames the period in force
  (its default view); the period buttons and Custom open the new period's default view (unchanged). A card whose chart
  draws only its period (`hist:false`, the Close and avg cost card) keeps the same dates on screen, its left edge let go
  (`fixLeftEdge:false`) so the earlier sessions stay where they were, blank (see Open).
- Tests: `tests/carry.test.ts` (4, new); `tests/look/check.mjs` F8 (new: the page's card) and W5 (extended: the stock
  window), both red with the fix removed (`F8: the chart moved`, `W5: the window's chart moved`), green with it.
  `npx vitest run` 175 passed. Full look check: see "Tests".

### RF5 Terminal: "Arti angka ini" closed when the dialog opens (done)
- `terminal/src/app/indicators.ts:1660` `meanShut = !!def.meaning` (was: closed only at 640 px and below). The only dialog
  with the box is `openSettings` (searched: `idlg-mean` appears nowhere else). The row (title and the small grey summary)
  stays; a click opens it. **This changes UD279** ("open each time the dialog opens", R7); UD297's phone rule now holds at
  every width.
- look_check11: "FL02 settings ... starts closed (RF5; UD297 on a phone), its row's summary shown" at 1440, 1152 and the
  phone, then the existing open-state measures after a click.

### RF10 Terminal: X beside the pane's up/down arrows (done)
- `indicators.ts` (the `.ind-move` group): a third button `data-act="del"` (tooltip "Remove", aria-label "Remove <name>")
  calls `userRemove` (the legend's X path: Ctrl+Z brings it back). The room between the drawing toolbar's edge and the
  pane title is 79 px at the narrowest left axis (112 px, `flow.ts`); three 24 px buttons with 2 px gaps (76 px) overlapped
  the toolbar (measured: left 74 vs toolbar edge 85). So the three are drawn 22 px, 2 px apart, each with a 24 px hit
  (`::before`, 1 px round it: the hits meet in the gaps; 24 x 32 on a touch screen, rule 14), and the group is centred
  between the toolbar's edge and the title text (4.5 px each side at the narrowest axis, at most 14 px from the text).
  The arrows shrink with it from 24 to 22 px drawn (same look as each other), and on a touch screen from 30 px drawn to
  22 px with a 24 x 32 hit (30 px buttons no longer fit three abreast).
- look_check11: "RF10: Move up, Move down and Remove on one line, middles within 0.5 px, one look, 2 px apart, 24 px hits
  (32 px tall on a touch screen), clear of the toolbar and the title" and "Remove takes the pane's indicator off and Ctrl+Z
  brings it back" (d1440; the phone for the layout).

### RF17 (Terminal divider) (done)
- `terminal/src/app/grid/grid.css`: `.mc-split:hover,.mc-split.on{background:var(--text);box-shadow:none}`: a 1 px black
  line, the 7 px hit (`::before`) kept. multichart_check: the border under the pointer is `rgb(23,23,23)`, `box-shadow:none`,
  1 px wide, hit >= 7 px, then the existing drag/reload/double-click measures.

### RF19 Terminal multi-chart: Sync as a state, per workspace tab (done)
- Root cause (verified in `terminal/src/app/grid/coordinator.ts` before the change, and reproduced on the stand-in):
  `watch()` (`:288-304`) passed on a change it saw between two 250 ms ticks and kept no lead. Paths that changed a chart
  without such a change: (1) a ticker chosen on chart 1 reloads the page (`search.ts:59`; also `rail.ts:152`, `:201`, a
  layout `layouts.ts:237`) and `last` starts empty; (2) switches restored from `ml.grid` or a layout never synced (no
  `syncNow` on open); (3) a layout restored each chart's ticker (`:445-457`); (4) a new chart took its remembered ticker
  (`:124-130`); (5) `ml.grid` was one value for every workspace tab (`:33`, `:60`); (6) charts behind a maximised one were
  not watched (`:77`) and a request was dropped after five tries without a word (`:296`). Interval had the same gaps; Time and
  Date range were not re-applied after a build. Reproduction (`multichart_sync_check.mjs` on the old grid code): 6 of 7
  path items red (path 1 search, path 2 open with Symbol/Interval/Date range, path 3 layout, path 4 new chart, path 5 tabs).
  Class KS-11 (a view state not held or re-keyed when its subject changes) and KS-24 (one path fixed, the siblings left).
- Fix: `grid/syncState.ts` (pure): one lead (ticker, timeframe): chart 1's at every build (every reload of chart 1 is
  either its own choice or the grid passing on another chart's), the user's change in any chart (`watch`, and a chart frame
  reloaded on its own ticker in the frame's `load`), the selected chart when a switch is turned on. `asksFor` holds every
  chart of the arrangement (hidden ones too) to it each tick, chart 1 last; `startOf`/`frameSrc` start a (re)loaded chart on
  it (`ts=1` makes the address's timeframe win in `cell.ts`); Time/Date range align a chart built or shown again
  (`align`); a request not taken in five tries is told in a toast ("Chart 2 could not switch to W for Sync across charts.
  Choose it in that chart, or turn the switch off.", closes with its x) and not asked again for that lead; `ml.grid` keeps
  each workspace tab's state under `tabs` (the shell frame's `data-tab`, the 8 newest), the last written at its top (the
  Terminal alone and a tab with none read it, as before). No new storage key. Every reload path (search, Watchlist panel,
  Alerts panel, layouts, the tab's address) goes through the grid's start (the lead from `symbolNow`), so `search.ts` and
  `rail.ts` needed no change.
- Tests: `tests/data/multichart_sync.test.ts` (15, new: need/asksFor/startOf/readGrid/writeGrid/tabOf, one case per
  path); `verification/terminal_api/terminal_look/multichart_sync_check.mjs` (new, 10 browser items: paths 1-6 incl. two
  workspace frames, Date range on open and after Maximise, the toast) PASS; red on the old code as above.

### RF20 Radar Cards: gap above the first row (done)
- Measured (made-up Radar files, every filter, 1440 and 1280): with Met All or Fully met the first card touched the
  Candidates head (0 px); under Partly met it stood 38 px below (the `.rcsep` band 26 px + 12 px row gap). The grid of
  the Cards view is `.rcg` (`radar.css:973`); `.cgrid` (`:766`, named in EXEC) is not used anywhere. Fix: `.rcg` opens with
  `--rcsep-band` (band + row gap, from tokens) whenever it does not open with the band; `.rcsep` line height fixed to
  `--lh-base`. After: 38 px in every Met choice, every filter, both widths. The Table view's first row sits under its column
  heads in every Met choice (unchanged).
- RF1/RF2's open gap checked in the browser: at every scroll position from the stick point on (4 px steps), nothing of
  the page shows in the 20 px band above the stuck preview card, above the stuck head, or between them (Cards and, with
  longer made-up lists, Table); the probe's sticky band (KS-36) is clean too. No change needed.
- Tests: `npx vitest run` 8 passed, 1 skipped; check3 RB-1/RD-1/RD-2 (1440-360), RD-4, RD-9, RD-12 ok on the made-up files.

### RF21 the 14" sweep (done for the pages listed; Alerts not applicable)
Measured with the KNOWN SLOP probe (KS-36 rows, KS-04, KS-01, KS-08 and the sticky bands) at every width 1152-1536 px in
32 px steps with 1280 and 1366, less the shell's 56 px rail, 100% zoom. Found and fixed at the layout level:
- Terminal Flow Timeline head (the user's example; root cause `.flow-head{flex-wrap:wrap}` with `.flow-filters{margin-left:
  auto}`, `terminal.css:309`, `:315`): filters alone on a second line at the right (1184-1376), the chevron alone at the left
  of a second line (1408-1472). `flow.ts fitFlowHead` (chart and asset heads): one line where it fits with 16 px to spare,
  else two designed lines (title, figures, chevron / the filters from the left), three on a phone (title and chevron /
  figures / filters). Measured after: one line at 1152 (the panel is a drawer there) and from 1536 px, two lines at
  1184-1472, every line from the head's left edge, chevron on the first line; a locked chart keeps one line.
- Terminal right panel: Top brokers' and the Foreign x Domestic map's Top N + board rows wrapped the board alone to the far
  right at every width up to 1440 (the 280 px panel under a 1400 px window; the rows need 258 px, `#accBoard,#fdBoard
  {margin-left:auto}`). One line, the Top N buttons sharing the rest via a container query on the row, the board at the
  right (R3).
- Terminal legend vs the chart's notes (1H): "No broker data yet ..." and the candle's change were drawn over "1H history
  from ..." at 1184-1366 (KS-08, L5). The legend ends before the notes' stack (`--tfn-w`), its line wrapping between its
  parts (R19).
- Radar Candidates head (the user's example; root cause `radar.css:851` `@container (min-width:1220px)` put the controls
  beside the title whatever they needed, `.ct-r{flex-wrap:wrap;justify-content:flex-end}`): Met, Table/Cards, search at the
  right and Sort alone on a second line (1280-1504). `app.ts fitCtHead`: one line where both fit, else the controls under
  the title from the left. The stuck head's band: clean at every width on the made-up lists (also on the old code: the rows
  showing between the controls and the column heads on the user's screen were not reproduced with made-up data).
- Broker P&L: in the row of three (wider than 1380 px) the 620 px cost card stacked its chart over its list and the 452 px
  row hid the list from its third row (1384-1480 px). `cards.ts renderTrap` lets the card span the row there (`tc-full`),
  decided from its width in the row of three. Picture: `/tmp/claude-0/s/171970430511/scratchpad/rb/sweep/broker_pnl_page_1440.png`.
- Screener: the results filter's words cut at 1184-1248 ("Filter these results"): the results pane is the container its
  footer's `@container` rules read, so its own column rules there never applied and the filter sat in a 110-126 px column.
  The filter and the tools now span the five base columns (184 px at least).
- Watchlist, Backtest, the shell (its Monitor, the one-file preview): no KS-36 row, no sticky band letting rows through,
  nothing past the screen. Alerts: `apps/edge-bff/alerts` holds only CONTRACT.md (the page is not built yet): not
  applicable.
- Judged, not changed: Broker P&L table heads wrapping to two lines (the page's design, `app.ts` `nb()` keeps a date on one
  line "when its head wraps"); the Screener builder head's two lines start 12 px apart as boxes, their drawn icon and tab
  text 2 px apart (the toggle's padding); KS-08 rows inside a modal window against the page behind it and inside the
  shell's answer under its opaque action bar (the probe does not see z-order); the preview banner of the shell.
- Found, not fixed (not a laptop-width defect, not my file): Terminal Statistics subtitle `#statsRange` ("241 sessions · 09
  Dec 2025 – 10 Dec 2026") ends in "…" at every width with both panels open (KS-01 on a figure; `stats.ts:281`, mono 10.5
  px in a 280 px panel). See "Needs from others".

### RF22 standards into the tools (done)
- `docs/known-slop/probe`: `measure.mjs` kinds `control-row-lines-apart` (a wrapping control row whose flex lines, read by
  overlapping heights, start at different left edges) and `control-group-split` (a segmented control, a radio group, a tab
  list or a labelled control on more than one line; a chip or button list is not a group); `slop_probe.mjs stickyBands`
  (`sticky-head-lets-rows-through`: the band from the scroll box's top to the stuck head's bottom, and what the head holds
  below it, read twice at 40 and 80 px past the stick point; at least 12 changed pixels on 2 rows; pixels, not hit-testing,
  since a covering band can be a pseudo-element the pointer goes through) and `--widths laptop`; `fixture.html` section
  `ks36` (wrong and right), `selftest.mjs` entry, picture `screenshots/ks36-laptop-rows-and-sticky-heads.png` (45 KB, crop
  of the fixture). KNOWN_SLOP.md KS-36 names the kinds and links the picture (the Index left to the main agent).
- `.claude/skills/edge-design-system/SKILL.md` widths line: the laptop widths per L5/L9 and the probe command.
- Tests: `node docs/known-slop/probe/selftest.mjs`: every planted slop found, every right side clean;
  `pytest scripts/tests/test_known_slop.py`: 5 passed.

### RF23 Terminal "Daily" badge removed (done)
- `main.ts` (the panel title), `app/flow.ts:196` and `app/assets.ts:431` (the Flow Timeline heads); the `.flow-daily` rule
  removed; the info tips keep the daily note (`DAILY_NOTE`). Measured before/after (1280 and 1440, right panel open): on 1H
  the panel title was pushed to y -0.5..15.5 with its date line at 32.5..45.5 (the badge on a line of its own); after,
  7.5..23.5 and 24.5..37.5, as on D, inside the 46 px head band level with the toolbar's.
- look_check11: "RF23 ... no Daily badge on 1H; Broker activity's title (one line) and date line where they are on D ...
  the Flow Timeline's title as on D" (s1280, d1440).

## Tests (commands and results)
- `cd apps/edge-bff/terminal && npm run build` ok; `npx vitest run tests/data`: 69 files, 622 passed.
- `node verification/terminal_api/terminal_look/look_check11.mjs OUT DATA` (scratchpad data, final build 12f59430a): PASS.
  (An earlier run of this branch failed "locked broker: the head ink centred" 12 / 21 px: the Flow head kept two lines on a
  locked chart; fixed in 12f59430a. A run in between showed "UD188 fd Y axis / refresh (d1152)" once; the same build's next
  run and the base build passed it: timing.)
- `node verification/terminal_api/terminal_look/multichart_check.mjs OUT DATA`: PASS.
- `node verification/terminal_api/terminal_look/multichart_sync_check.mjs OUT DATA`: PASS (10 items); old grid code: 6 red.
- `cd apps/edge-bff/broker_pnl && npm run build` ok; `npx vitest run`: 15 files, 175 passed (incl. carry.test.ts 4);
  `node tests/look/check.mjs` (full): every step ok but SN2 and V1, which read the scatter and the Stocks table at their
  1384 px places on the page; with the cost card spanning its row there (tc-full) both now bring their part on screen first
  (f02f4e453; both passed on the old layout, the measures unchanged): SN2, V1, V2, F8, W5 ok; F8 and W5 red without the RF3
  fix. Final full run (f02f4e453): all 129 steps passed.
- `pytest scripts/tests/test_broker_pnl_formulas_doc.py` 5 passed (the page's files are not fingerprinted);
  `apps/edge-bff`: `pytest tests/test_storage_registry.py tests/test_focus_ring.py tests/test_ui_consistency.py` 81 passed.
- `cd apps/edge-bff/radar && npx tsc --noEmit` ok; `npx vitest run`: 8 passed, 1 skipped; `node tests/look/check3.mjs`
  (CHECK_ONLY RB-1, RD-4, RD-9, RD-12) on made-up files: all passed.
- `cd apps/edge-bff/screener && npx vitest run`: no failure (the long real-price suites ran to the end); smoke and visual
  suites not run (CSS of the results footer only).
- `node docs/known-slop/probe/selftest.mjs`: pass; `pytest scripts/tests/test_known_slop.py`: 5 passed.
- `git diff --check`: clean.

## KNOWN SLOP checklist (what I built)
- KS-36: pass after the fixes (the sweep above; Watchlist, Backtest, shell clean). KS-37: not touched (pages already load Inter).
- KS-01: pass for the new and changed parts (RF10 labels, Flow head, Screener filter fixed); `#statsRange` fail, open (not mine).
- KS-02: pass (the Top N rows fill their row; the Flow head's chevron on the first line; Broker P&L row spans).
- KS-03: Broker P&L cost card's cut list fixed (dbcb6d69f). KS-04: no sideways scroll at any laptop width on the swept pages.
- KS-05: the fit functions run again at every new width and when their words change (ResizeObserver, MutationObserver).
- KS-06: the new X button takes the group's look (no blue); the divider black, no shadow. KS-07: the X uses the group's
  button and the Terminal's X icon. KS-08: Terminal legend vs notes fixed (595b73b80).
- KS-09: the move group shows on pane hover without moving anything (absolute); an Alt+B pick no longer moves the chart.
- KS-10: RF3 is this class (fixed e8a239061). KS-11: RF19 is this class (fixed 7387b0cad). KS-12: no new key (ml.grid's
  shape grows a `tabs` part; its STORAGE description should say so, see Needs). KS-13: the head fits measure a handful of
  boxes per resize. KS-23/KS-24: RF19 every path, RF3 page and window, RF23 both heads, RF21 chart and asset heads.
- KS-29: the new tests were run red against the old code (RF19 browser check 6 red; Broker P&L F8 and W5 red).
- KS-30: CHART_INTERACTIONS.md C19 and UI_TABLES_LAYOUT.md T12 still say "not yet in the code: RF17" for the Terminal
  divider, and L9 "the probe's kind for it comes with RF22" (see Needs). KS-31: open parts listed below.
- KS-14 to KS-22, KS-25 to KS-28, KS-32, KS-33: not applicable (no figures, data, access or mockups changed).

## Proposed ERRORS entries
- **M860 Terminal multi-chart: Sync Symbol and Interval left the charts apart (EXEC-REFINE-17DEC RF19).** Symptom: Symbol on,
  chart 1 BBRI D, chart 2 ANTM 15M (the user's screenshot). Cause: `grid/coordinator.ts` `watch()` passed on changes seen
  between two ticks and held no state; six paths changed a chart without such a change (above). Solution: one lead held at
  every tick over every chart of the arrangement, charts started on it, per-tab `ml.grid`, a toast for a request not taken
  (7387b0cad). Lesson: a sync switch is a state to hold after every build, not an event to forward; list every path that
  changes the synced value (reloads included). Classes KS-11, KS-24.
- **M861 Broker P&L: a period picked with Alt+B re-zoomed the charts (RF3).** Cause: the period change cleared the stored
  views and the views were keyed to the period. Solution: views carried by their dates over an Alt+B pick (e8a239061).
  Lesson: a choice that changes the subject (here the period) keeps the reader's view unless the user decided otherwise.
  Class KS-10.
- **M862 Terminal Flow Timeline head wrapped apart at laptop widths (RF21).** Cause: `flex-wrap:wrap` with a right-pushed
  filter group; checked only at 1440 and 1152. Solution: `fitFlowHead` one/two/three designed lines (595b73b80, 12f59430a).
  Lesson: a head with right-pushed groups gets a designed break, measured at every laptop width. Class KS-36.
- **M863 Radar Candidates head wrapped apart at laptop widths (RF21).** Cause: a container breakpoint (1220 px) put the
  controls beside the title whatever they needed. Solution: `fitCtHead` by the head's own need (dbcb6d69f). Class KS-36.
- **M864 Terminal right panel: Top N and the board wrapped the board alone to the far right (RF21).** Cause: 258 px needed in
  a 251 px row (the 280 px panel under 1400 px), `margin-left:auto`. Solution: one line, the Top N buttons sharing the rest
  (595b73b80). Class KS-36.
- **M865 Broker P&L cost card hid its list at 1384-1480 px (RF21).** Cause: the 620 px card in the row of three stacked its
  chart over the list inside the fixed 452 px row (`overflow:hidden`). Solution: the card spans the row there (dbcb6d69f).
  Lesson: a mode chosen by the card's width must fit the height the row gives it. Classes KS-03, KS-05.
- **M866 Screener results filter cut at 1184-1248 px (RF21).** Cause: the results pane is the container its own
  `@container` rules read, so its column rules there never applied. Solution: the children span the base columns (dbcb6d69f).
  Lesson: a container query never styles the container itself. Class KS-01 (and KS-29: the rule looked tested).
- **M867 Terminal legend drawn under the chart's notes on 1H at 1184-1366 px (RF21).** Cause: the legend had no right edge;
  the notes' stack sits top right. Solution: the legend ends before the notes (595b73b80). Class KS-08.
- **M868 Radar Cards: the first row of cards touched the Candidates head under All and Fully met (RF20).** Cause: `.rcg`
  had no top padding; only the Near misses band gave room. Solution: the band's height as the grid's top padding when the
  grid does not open with the band (273d19fe5). Class KS-02 (blank space and spacing kept by one case only).
- **M869 Terminal Statistics subtitle cut at every width with both panels open (found by the RF21 sweep; open).** "241
  sessions · 09 Dec 2025 – 10 Dec 2026" in mono 10.5 px ends in "…" in the 280 px panel (`stats.ts:281`). Proposed: shorter
  dates there (e.g. "09 Dec 25") or Inter tabular numbers for the side titles; owner of stats.ts. Class KS-01.

## Proposed re-check ledger rows
- Fixes, status `waiting`, tested by their author only: `fix/refine17-RF19` (7387b0cad; where: Terminal beta and live,
  multi-chart), `fix/refine17-RF3` (e8a239061; Broker P&L), `fix/refine17-RF20` (273d19fe5; Radar), `fix/refine17-RF21-terminal`
  (595b73b80, 12f59430a), `fix/refine17-RF21-pages` (dbcb6d69f, f02f4e453: Radar head, Broker P&L cost card, Screener filter).
- Features, status `to_check`: `feature/refine17-RF5` (304d02806), `feature/refine17-RF10` (304d02806),
  `feature/refine17-RF17-terminal` (304d02806), `feature/refine17-RF23` (304d02806), `feature/refine17-RF22` (f0315eb41,
  252e40787: the probe kinds, the laptop widths).

## Needs from others
1. `apps/edge-bff/shared/edge-session.ts` STORAGE, key `ml.grid`: its `what` gains "each workspace tab's own under `tabs`"
   (no new key), then `node shared/build-shell.mjs` and `static/edge-session.js`.
2. `CHART_INTERACTIONS.md` C19 and `UI_TABLES_LAYOUT.md` T12: drop "not yet in the code: EXEC-REFINE-17DEC RF17
   (`terminal/src/app/grid/grid.css:18`)" for the Terminal divider (done in 304d02806; the Corporate Actions column border is
   REFINE-A's). L9: "the probe's kind for it comes with RF22" is done (`--widths laptop`, the three kinds). `CHECKLIST.md`
   KS-36 line may name `slop_probe.mjs --widths laptop`.
3. KNOWN_SLOP.md Index rows for M860-M869 with the classes above; ERRORS_AND_SOLUTIONS.md entries; RECHECK ledger rows; EXEC.md:
   RF5 changes UD279 (record it), RF3/RF19/RF20/RF21/RF22/RF23 done.
4. The design system's claude.ai copy (`.claude/skills/edge-design-system/README.md` step 3) after the SKILL.md widths line.
5. `apps/edge-bff/terminal/src/app/stats.ts:281` (M869).
6. `verification/terminal_api/intraday_live_check.py:105` still reports `daily_tags` (now always 0): harmless, may go.

## Open
- RF3 on the Close and avg cost card (it draws only its period's candles): after an Alt+B pick its view keeps the same
  dates, so the sessions before the new period show blank until "Reset zoom"; showing them grey there would change the
  card (not asked). Picture: `/tmp/claude-0/s/171970430511/scratchpad/rb/bp/rf3_page_after.png`.
- RF19: the settings of charts 2-4 (`mc.<k>.`: indicators, each chart's own timeframe while Interval is off) are still
  shared by every workspace tab; only `ml.grid` became per tab (the EXEC item names `ml.grid`).
- RF10: the pane arrows shrank from 24 to 22 px drawn (30 to 22 px on a touch screen, hit 24 x 32) to fit three in the room.
- RF21: the Radar sticky band and the rows-through-the-head symptom were not reproduced with made-up data (old and new
  code clean); the beta (real lists) is the check.
- RF21 moved the Broker P&L page at 1381-1480 px from three cards in a row to the cost card on its own row (the layout it
  already had under 1380 px) wherever the cost card would stack its chart over its list; the user may prefer another
  answer for that width (a shorter list in the row of three).

## Commits (branch `refine17/refine-b`, from 15090ccfa)
- 304d02806 EXEC-REFINE-17DEC RF5, RF10, RF17 (Terminal divider), RF23: Terminal look items
- 7387b0cad EXEC-REFINE-17DEC RF19: Sync across charts held as a state; the grid's state per workspace tab
- e8a239061 EXEC-REFINE-17DEC RF3: Broker P&L, a period picked with Alt+B leaves the charts where the reader had them
- 273d19fe5 EXEC-REFINE-17DEC RF20: Radar Cards, the first row of cards below the head by the Near misses band's height
- f0315eb41 EXEC-REFINE-17DEC RF22: the KS-36 probe kinds and the laptop widths in the design system
- 595b73b80 EXEC-REFINE-17DEC RF21: the Terminal at the laptop widths (Flow Timeline head, right panel rows, legend and notes)
- dbcb6d69f EXEC-REFINE-17DEC RF21: Radar, Broker P&L and Screener at the laptop widths
- 252e40787 EXEC-REFINE-17DEC RF22: KS-36 probe refinements from the RF21 sweep
- 12f59430a EXEC-REFINE-17DEC RF21: the Flow Timeline head's one line measured by its parts' widths
- f02f4e453 EXEC-REFINE-17DEC RF21: Broker P&L look check SN2 and V1 bring their part on screen
- (this report)

Scratch tools used (session scratchpad, not in Git): the sweep runner `/tmp/claude-0/s/171970430511/scratchpad/rb/sweep.mjs`,
the made-up Radar files generator `/tmp/claude-0/s/171970430511/scratchpad/rb/radar_fake.mjs`, the RF19 reproduction
`/tmp/claude-0/s/171970430511/scratchpad/rb/rf19_probe.mjs`.
