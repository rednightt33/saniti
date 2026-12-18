# ROUND4-T report: RF26, RF27, RF28 and the Terminal's part of RF30 (branch `refine17/round4-t`)

Builder ROUND4-T, 2026-12-18. The user's go of 2026-12-18 for EXEC-REFINE-17DEC round 4 ("Sesuai, bangun semua"; register
UD463 A, UD464 B, UD465 B, UD466). Base `15d9ab836` (branch `claude/peaceful-allen-ntlwnr`). Nothing pushed, deployed or written
to a database; no market data in Git (the BBRI export in the scratchpad was only read by the browser checks; the screenshots
are listed, not committed). Files touched: `apps/edge-bff/terminal/**` and `verification/terminal_api/terminal_look/look_check11.mjs`
only, plus this report. "Verified" below means read in the code and measured in the browser on the starting commit's build
(a side worktree of `15d9ab836`, built the same way); "suspected" is said where it is not.

## RF26 (UD463 A): the indicator, compared-asset and alert dialogs as floating windows (done)

- **What was there (verified on `15d9ab836`).** The three dialogs sat on `.idlg-back` (`terminal.css:691`: `position:fixed;
  inset:0; z-index:100; background:rgba(0,0,0,.28)`), so the chart behind took no pointer, and were `aria-modal="true"`
  (`indicators.ts:1836`, `assets.ts:276`, `alertDialog.ts:123`). The indicator and asset dialogs were already moved by their
  head (`app/draggable.ts`, since 2026-11-01, keeping 80 px of the head on screen; measured: the indicator dialog moved −240,
  +84 px by its title), so EXEC's "tidak bisa digeser" held for the alert dialog only. A click on the grey layer: the
  indicator's applied (the user 2026-11-08), the asset's discarded, the alert's closed while untouched (ERRORS I-11).
- **Built: one mechanism, `src/ui/floatDialog.ts`.**
  - No grey layer: the host `.idlg-back` stays (the page's "a dialog is open" checks keep working: the live rebuild waits,
    the page's keys stay the dialog's) but gets `.idlg-float`: `background:none; pointer-events:none`, the dialog
    `pointer-events:auto` with a 1 px edge drawn as a ring of its shadow (`box-shadow:0 0 0 1px var(--border),var(--shadow-lg)`,
    as `.fw` windows have a 1 px border; a real border took 2 px and wrapped "Average of the last (sessions)" on a phone,
    caught by look_check11 and fixed in `4e17716e2`). The chart behind is hovered, zoomed with the wheel and dragged while a
    dialog is open, and the dialog's live changes are seen on it.
  - Moved by its title bar with the whole dialog kept inside the window (`draggable.ts` `keep:'all'`, `clampShift`), also
    after a window resize and when the dialog grows (another tab: a ResizeObserver); larger than the window, its top left
    (the title) stays in view.
  - Ok, Cancel, ×, Esc (= Cancel) and the focus as before (each dialog's own: the focus starts in the dialog and returns to
    the gear or the opener). Not `aria-modal`; the Tab cycle inside the dialog is kept (the page's keys pause while one is
    open).
  - A plain click outside (a press and release within 4 px on what lies under the dialog: not a drag, a wheel or a hover)
    keeps each dialog's rule of its old grey layer: indicator applies (Ok), asset discards, alert closes while untouched. A
    press on a layer above the dialog (its lists `.cs-pop`/`.al-pop`, its ticker search, the calendar: what stands above the
    host's z-index) is the dialog's. A press outside with a colour box open closes the box only (checker S-7):
    `ColorBoxHost.pressOutside` replaces `backdropDown`/`swallowClick`.
  - One at a time: another indicator's gear while one is open applies the open one first (one with invalid inputs stays and
    the other does not open); a second alert dialog is not opened while one holds changes (the open one takes the focus).
  - Multi-chart grid: a chart frame's floating dialog (and its lists) may stand over another chart's cell; the pointer over
    them goes to that frame (`grid/coordinator.ts` `floatingAt`). Without it the part of chart 2's dialog over chart 1 could
    not be pressed (verified: the check below fails on the old coordinator, the dialog stays at x 510).
- **Every `.idlg-back` user** (`tests/data/float_dialog.test.ts` locks the list): indicator settings, compared-asset settings,
  alert dialog: all three float. **The modal boxes stay modal** (not `.idlg-back`): `ui/dialogs.ts` `askName`/`confirmBox` and
  `app/layouts.ts:361` (a name or a yes/no question the page waits for, `.lay-back`), `app/search.ts` (Search markets,
  `.gp-backdrop`) and `app/indMenu.ts` (the Indicators menu): each asks one thing and the page acts on the answer.
- Files: `src/ui/floatDialog.ts` (new), `src/app/draggable.ts`, `src/app/indicators.ts`, `src/app/assets.ts`,
  `src/app/alertDialog.ts`, `src/app/colorPicker.ts`, `src/app/grid/coordinator.ts`, `src/styles/terminal.css`.

## RF27 (UD464 B): the right rail in Full screen and in the maximised pane (done; ERRORS M942)

- **Current behaviour, verified on `15d9ab836` before building.** Full screen: the rail stayed at the right edge (44 px) and its
  Broker activity icon opened the panel inside Full screen (`ml-full` kept): that part held. The maximised pane (double
  click): `terminal.css:1887` `.workspace.chart-max .side.right, #brokerPanel, .side-rail {display:none !important}` hid the
  rail with the whole right column (measured 0 × 0), and at 1100 px and below the toolbar's drawer button stayed in view
  while the same rule hid its drawer. Leaving Full screen was not coherent (`ui/fullscreen.ts:33-55`): it put the panels'
  stored choices back as they were at its entry, so a panel opened from the rail stayed open while `ml.broker.collapsed`
  said folded (a reload folded it); and the next life in Full screen (a timeframe switch, a reload, ERRORS M679) took the
  rail's opening for "open before Full screen", folded it, and leaving then opened a panel that was folded before.
- **Built: one mechanism, `src/ui/panelHold.ts`, for both states.** A state folds its panels through their own buttons (Full
  screen: Statistics, the right panel, the Flow Timeline; the maximised pane: the right panel); the rail stays; a rail icon
  (or the drawer button, or the shell's Statistics button) opens a panel inside the state; folding it gives the state back.
  Leaving opens what was open before and keeps open what the user opened meanwhile ("was or open now"); while the state
  lasts the stored choices keep their value before it, and take the user's opening when it ends, so the screen and a reload
  agree. A panel opened inside a state is named in that state's key (`ml.full` "1r", `ml.chart.max` "price|r"), so the next
  life in the state opens it again. Both states at once: the right panel waits until both have ended. The maximised pane's
  hold starts after the page's start (`queueMicrotask`: a kept pane is given the chart before the right panel's buttons are
  wired, `main.ts:236-241`). CSS: the maximised pane keeps the rail column when the rail exists (live), the drawer shows at
  1100 px.
- Files: `src/ui/panelHold.ts` (new), `src/ui/fullscreen.ts`, `src/app/indicators.ts` (setMax, the key), `src/styles/terminal.css`.

## RF28 (UD465 B): the visible candles fill 30 % of the price pane (done)

- One home: `src/data/priceRoom.ts` (`PRICE_FILL = .3`; the room above and below split 8 : 22 as the 70 % fit's, i.e.
  `ROOM = { top:(1-F)*.08/.3, bottom:(1-F)*.22/.3 }` of the pictures the user chose). Used by the candles and the main line
  (`chart.ts`, also in a multi-chart cell: the same page) and by **a compared asset on its own scale** (`assets.ts`; the own
  scale's margins set to 0 and the same provider): it is drawn over the candles to compare shapes, and at 70 % it would look
  2.3 times as volatile as the candles beside it. **The right axis keeps its margins** (`chart.ts:49`, 8 % / 22 %): it is shared
  by a compared asset on "Right axis" and Broker Inventory's lots lines (another unit, `indicators.ts:936`), which the user did
  not ask to squeeze (question Q3).
- **The axis stops at 0 in Price** (judgement inside B, question Q2): the room below the candles is 1.7 times their range, so a
  stock that more than doubled in view (ANTM over a year, 1,500 to 4,800) would read prices down to about −4,100. Returns are
  not held. On the fixture (BBRI D) the fill is 30.8 % with the axis at 0; the label spacing (`ui/priceAxis.ts`, 1.8) is
  unchanged (labels every 200 at 1440 × 900, every 250 at 1366 × 657); a drag on the axis still stretches it and a
  double-click gives this fit back (measured).
- Checks that read the axis range or label steps, run: `smooth_nav.mjs` (12 checks: the glides of the auto-fitted axis),
  `countdown_box_check.mjs`, `fling_check.mjs`, `multichart_check.mjs`, `tests/priceAxis.test.ts`: pass unchanged.
  look_check11's box-codes step read only the first 4 Inside Bar labels: with the candles at 30 % all 4 touched a candle
  beside them at 1440 px (a box drawn over is not read), so it reads up to 12 (`85cc69036`; its ink rule unchanged).

## RF30, the Terminal's part (UD466): no footer, the library's logo in the chart (done)

- The footer "Charts by TradingView" (`index.html:279-282`, `.foot` 28 px) is gone and its grid row with it
  (`html.fit .shell{grid-template-rows:minmax(0,1fr)}`). The chart library's attribution logo (its mark, its link
  `https://www.tradingview.com/?utm_medium=lwc-link&utm_campaign=lwc-chart&utm_source=<host><path>`, its title "Charting by
  TradingView", 35 × 19, 10 px in from the left and the bottom: the library's own) stands at the price pane's bottom left,
  or in the pane a double-click maximised; one per price chart (a multi-chart cell has its own). `tests/data/attribution.test.ts`
  holds the mark, link, title, place and size equal to the installed lightweight-charts.
- **Why `attributionLogo: true` did not show it, and why the page places it** (verified on the Terminal's build: the option
  turned on at run time and the panes changed): the library puts its logo in the LOWEST pane only (lightweight-charts 5.2.1
  `PaneWidget._internal_setState`, dist line 9634: the last pane widget gets the `AttributionLogoWidget`) and draws it again
  only when the panes change. With an indicator pane it left the price pane for the bottom pane; that pane folded (40 px), the
  pane's title row covered it (the point at its middle was the row); the price pane maximised, it hung out of a 2 px pane. No
  other `applyOptions` turns it off (`chart.ts:38` was the only `attributionLogo`), no Terminal CSS hides it, the grid's cells are
  pages of their own. That the user's shell frame showed nothing for this reason (its chart had an indicator pane, folded or
  not) is suspected, not measured in the shell. So the library's switch stays off and `src/app/attribution.ts` draws its mark
  in the price pane's plot cell (`IPaneApi.getHTMLElement()` row, its plot cell), placed again after every layout of the panes.
- **The frame taking the room (ROUND4-S hides the shell's menu and tabs on the Terminal).** Measured at 1366 × 657, 1440 × 900
  and 1152 × 720: the page opened 56 px narrower and 48 px lower and then grown to the window lays out as a page opened at
  that size (the chart's and its wrap's boxes equal to the pixel, the toolbar one 46 px row, the rail at the right edge, the
  logo in place, no sideways scroll), with the Flow Timeline folded and open. Inside EDGE (`?in=edge`, Statistics folded) no
  control of the Terminal starts within 4 px of the frame's left edge (the drawing tools from x = 4) or top edge (the toolbar
  from y = 5.5).
- **A consequence to decide (Q4):** the Flow Timeline starts folded on a frame under 650 px (`flow.ts:756-757`, U1, for a user
  who never chose). With the tabs hidden the 14" frame grows from 609 to 657 px, past that line: a new user's Terminal there
  opens with the Flow Timeline (chart 404 px tall instead of 486). Users who folded it (the user's own screenshots) keep it
  folded. Not changed: a design value.
- Files: `src/app/attribution.ts` (new), `src/app/chart.ts`, `src/app/context.ts`, `src/app/indicators.ts` (placeLogo after the
  panes' layout), `index.html`, `src/styles/terminal.css`.

## Found in passing

- **ERRORS M943 (fixed, `78a8c2676`):** the chart's menus (`.dr-menu`: the right-click menu, the drawing tools' groups, z-index
  12, `terminal.css:605`) lay under lightweight-charts' resize handle of a pane border (9 px, `z-index:50`, dist line 8683): an
  item over a border could not be pressed. `alerts/rail_check.mjs` hit it once the footer's 28 px moved the panes ("Add alert on
  horizontal line…" timed out: the handle took the click); on the starting commit the menu missed the border by chance. Now
  60, as `.dr-menu.ind-menu`. rail_check then gives the starting commit's results line for line.
- **Pre-existing, not fixed (same results on `15d9ab836`):** (1) known-slop probe KS-34 FAIL: `#symSearch` (Search markets
  shrunk to its icon) off its badge's middle by −2.9 px at 1152 px with the right panel open (proposed ERRORS M944, open: its
  `padding:0 8px 0 10px` and the hidden text's 8 px gap push the icon left; `terminal.css:624`); (2) `flupdate_check.mjs` M761
  (phone): the Flow Timeline's Reset is not on the screen (`"reset":{"in":false}`); (3) `rail_check.mjs` M845: "the pane line's
  alert reads the pane's series (FL34 Level)…" fails. (2) and (3) are fixed ERRORS entries whose checks fail on the base:
  for the main agent to re-open or re-check.

## Proposed ERRORS entries (range M942-M946)

- **M942 — Terminal: the right panel across Full screen and the maximised pane (RF27, UD464 B).** Symptom: in the pane
  maximised by a double-click the right rail was gone (and at 1100 px the drawer button opened nothing visible); a panel
  opened from the rail in Full screen was folded again by a timeframe switch, stayed open after leaving while its stored
  choice said folded (a reload folded it), and leaving could open a panel folded before Full screen. Cause:
  `terminal.css:1887` hid the right column in `chart-max`; `ui/fullscreen.ts:33-55` restored the stored choices of its entry and
  recomputed `was` from them at every life (M679). Solution: `ui/panelHold.ts`, one hold for both states (above). Status:
  fixed on the branch (`889307a35`, `cfe327aa4`, CSS in `889307a35`), tested by its author only. Lesson: a state kept across
  lives keeps what the user did inside it, not only that it is on.
- **M943 — Terminal: the chart's menus under the pane borders.** Above. Status: fixed on the branch (`78a8c2676`), tested by its
  author only. Lesson: a page layer that must be pressed stands above the chart library's own handles (z-index 50).
- **M944 — Terminal: Search markets' icon off its box's middle when the box shrinks to it** (pre-existing, KS-34, open; see
  above). Owner: a later Terminal round.

## Proposed re-check ledger rows

- `feature/refine17-RF26` to_check — the three dialogs float (no grey layer, not aria-modal), dragged by the title and kept
  whole inside, the chart behind hovered/zoomed/dragged; each dialog's click outside; one at a time; a grid frame's dialog over
  another chart; modal boxes still modal. Commits `0291f3054`, `4e17716e2`.
- `feature/refine17-RF27` to_check — the rail in Full screen and the maximised pane, opening and folding inside the state,
  leaving, the next life, the drawer at 1100 px. Commits `889307a35`, `cfe327aa4`.
- `feature/refine17-RF28` to_check — 30 % fill, the 0 floor, the own-scale asset, the right axis unchanged. Commit `e83734180`.
- `feature/refine17-RF30-terminal` to_check — no footer, the logo's place in every pane state and in a grid, the relayout when
  the frame grows, the frame edges. Commit `b70631bb9`.
- `errors/M942` waiting (fix `889307a35`, `cfe327aa4`); `errors/M943` waiting (fix `78a8c2676`).

## Known-slop checklist (what applies)

- [KS-01..08, 34, 35] probe `node docs/known-slop/probe/slop_probe.mjs <stand-in>/terminal-app/?in=edge --terminal`: the page at
  1440, 1366, 1152, 390: 0 FAIL (2 look rows: "Search markets" text cut at 1366, the phone's flow filters' blank: both on the
  base too); the alert dialog (`--click '#alertBtn' --root '.al-dlg'`, 1440/1366/1152/390): 0 FAIL (4 look rows: "Add condition"
  row's blank, the design); Full screen with the Watchlist opened from the rail (1440/1366/1152): 1 FAIL KS-34 `#symSearch`
  — pre-existing, identical on `15d9ab836` (M944). Pass for what was built.
- [KS-38] mockup parity: the logo stands where the mockup's p1.png shows it (the price pane's bottom left, over the volume) at
  the library's size and offsets (35 × 19, 10 px in; measured in the page, not against the mockup's pixels); the hide/pin is
  ROUND4-S's; the 1:1 comparison in the shell is the main agent's (not done here).
- [KS-37] Inter: unchanged pages' fonts (the Terminal loads Inter; no new text face). Pass.
- [KS-36] control rows at laptop widths: the toolbar one row at 1366/1440/1152 grown (look_check11 RF30); the probe's row kinds
  found nothing. Pass.
- [KS-01] "Average of the last (sessions)" wrapped on a phone by the dialog's first 1 px border: fail, fixed in `4e17716e2`.
- [KS-04] every dialog whole inside the window after drags and a resize (look_check11 RF26, three dialogs). Pass.
- [KS-05] measured at the first size and after a resize (RF26 narrowed window; RF30 grown frame). Pass.
- [KS-06] no new selected/focus marks (the rail's existing `.on`). n/a.
- [KS-08] layers: the dialog over the chart, the menus over the pane borders (M943, fixed). Pass after the fix.
- [KS-09] a hover or zoom behind a dialog: the dialog is fixed and its box is not re-laid by the chart; not measured as a
  separate step. n/a for the rest (no card or chart part moves on a pick).
- [KS-10] the focus after Ok/click-outside is the gear (look_check11 RF26: "FL03:cfg"); Esc likewise. Pass.
- [KS-11] states across changes: the maximised pane/Full screen across a timeframe switch keep the user's panel (vitest
  `fullscreen.test.ts`, look_check11 RF27). An indicator removed from its legend row while its dialog is open: the press
  on the row is a click outside, so the dialog applies and closes before the row's click runs (by design, not a separate
  test). Pass.
- [KS-12] no new `<html>` class; no new storage key (`ml.full`, `ml.chart.max` keep their keys; their values gain the
  letters of the user's panels); `tests/test_storage_registry.py` 93 tests with focus_ring and ui_consistency: pass.
- [KS-23, KS-24] one home each: the fit (`priceRoom.ts`), the hold (`panelHold.ts`), the floating dialog (`floatDialog.ts`), the
  logo (`attribution.ts`); every sibling path listed: the three dialogs (test lists the makers), both states, every price fit of
  the candle pane, every chart of a grid. Pass.
- [KS-29] each new test fails on the code before its fix: the RF27 vitest cases (4 fail on the old `fullscreen.ts`), the grid
  dialog check (fails on the old coordinator), the logo/footer and fill tests (the old code has the footer and 70 %). Pass.
- [KS-13..22, 25..28, 30..33] figures, access and records: n/a (no data, figure, right or record changed; records are the main
  agent's).

## Needs from others

1. **ROUND4-S, the edge rule (proposed; the Terminal side measured above).** The shell reads the pointer in the Terminal
   frame's document (`onAllDocuments`) and reveals:
   - the menu when the pointer is within **4 px of the frame's left edge** (`clientX <= 3` in the frame), the tab strip within
     **4 px of its top edge** (`clientY <= 3`), after a short dwell (the shell's choice, e.g. 200 ms);
   - **never while a pointer button is held** (`e.buttons !== 0`): a chart pan, an axis stretch, a drawing, a dialog or window
     drag, the Flow Timeline's grip or Statistics' resize handle may pass the edge;
   - Terminal guarantee (look_check11 "RF30 the frame grown", inside EDGE with Statistics folded): no control starts within
     4 px of those edges (drawing tools from x = 4, toolbar from y = 5.5). With Statistics open its section heads and the Flow
     grip reach x = 0 and Statistics' resize handle y = 0; they are pressed or dragged, not rested on, so the dwell and the
     button rule keep them usable.
   - While the menu or the tabs lie over the frame (no relayout) the Terminal is not resized; pinned or unpinned it is, and it
     lays out again as a page opened at that size (measured at the three sizes). The Statistics button is the shell's inside EDGE (EXEC-NAV-LEFT M412): with the menu hidden
     it is reached by revealing the menu.
2. **Main agent, records:** ERRORS M942-M944 and the ledger rows above; KNOWN_SLOP index rows: M942 (KS-11, a state across
   lives), M943 (KS-08, a layer under the library's handle), M944 (KS-34); RECHECK.md; EXEC RF26-RF28/RF30 status; the
   pending questions Q1-Q4 into the register.
3. **Main agent, documents (not in my files):** `CHART_INTERACTIONS.md` C15's exception list or a line of its own: "the
   Terminal's indicator, compared-asset and alert dialogs are floating windows (no grey layer, moved by the title, the chart
   behind usable, a plain click outside keeps each dialog's rule); the modal boxes (a name, a confirmation, Search markets,
   the Indicators menu) stay modal" and RF28's fit ("the Terminal's price pane: the visible candles fill 30 %, the axis stops
   at 0 in Price; a compared asset on its own scale too"); `UI_TABLES_LAYOUT.md` L7 (a dialog is at most the window's height:
   the floating dialog also kept whole inside after a drag and a resize) and its compliance table.
4. **ROUND4-S or the main agent, `shared/edge-session.ts` STORAGE** (optional, words only): `ml.full`'s `what`: "full screen on
   ('1'), with the letters of the panels opened in it ('r', 's')"; `ml.chart.max`'s: "… ('price' or 'ind:N', then '|r' when the
   right panel was opened in it)". `apps/edge-bff/tests/test_storage_registry.py` DYNAMIC: the row
   `('terminal/src/ui/fullscreen.ts', 'k')` no longer matches a call (the keys moved to `ui/panelHold.ts`, written literally);
   it can go.
5. The fixture's manual 1:1 check with the reference page (`terminal/tests/visual/compare.mjs`, not in CI) now differs by the
   reference's footer band (28 px): expected.

## Questions for the user (with context)

- **Q1 (RF26, the compared asset's dialog).** The three dialogs now float, so the chart behind can be clicked while one is open.
  A plain click outside keeps what a click on the old grey layer did: the indicator's dialog applies (your rule of 2026-11-08),
  the alert's closes only while nothing was changed, but the compared asset's (IHSG beside BBRI) **discards** its changes. With
  the chart clickable, a click on the chart while adjusting an asset's colour or style throws the change away. Options: A keep
  (discard, as now); B apply, as the indicator's dialog. Needed before the beta deploy.
- **Q2 (RF28, the floor).** At 30 % the room below the candles is 1.7 times their range, so a stock that more than doubled in
  view (ANTM over a year, 1,500 to 4,800) would show prices down to about −4,100 on its axis. Built: in Price the axis stops at 0
  (the candles then fill a little more than 30 %, BBRI 30.8 %); Return can go below 0. Options: A keep the floor; B no floor
  (exactly 30 %, negative prices on the axis).
- **Q3 (RF28, the right axis).** A compared asset on "Own scale" now fills 30 % like the candles; one on "Right axis" keeps 70 %,
  because that axis is shared with Broker Inventory's lots lines, which would be squeezed too. Options: A keep; B the right axis
  at 30 % too (the lots lines with it).
- **Q4 (RF30, the Flow Timeline's first fold).** The Flow Timeline starts folded for a user who never chose when the Terminal's
  frame is under 650 px tall. On a 14" laptop (1366 × 768, 657 px of window) the frame was 609 px with the tab strip and becomes
  657 px with the strip hidden, so a new user's Terminal there opens with the Flow Timeline (the chart 404 px tall instead of
  486). Options: A keep 650; B 700 (the same windows fold as when the strip was shown); C read the browser window's height.

## Tests run

- Terminal vitest: `npx vitest run` — 108 files, 1862 tests, pass (the starting commit: 105 files, 1840); new:
  `tests/data/price_room.test.ts` (6), `tests/data/attribution.test.ts` (4), `tests/data/float_dialog.test.ts` (7),
  `tests/data/fullscreen.test.ts` (+5, 7 in all).
- `npm run build` (tsc, public and lab builds): pass.
- `node verification/terminal_api/terminal_look/look_check11.mjs OUT DATA` (DATA the scratchpad's `look`): PASS, with the 14 new
  round-4 checks (RF26 × 3, RF27 × 3, RF28 × 2, RF30 logo, RF30 grid, RF30 frame × 4); the starting commit's build: PASS (my
  first run failed two of its old checks, both fixed: the FL07 phone label, `4e17716e2`, and the box-codes sample, `85cc69036`).
- On the final build (`78a8c2676`): `multichart_sync_check.mjs` PASS (24 items); `multichart_check.mjs` PASS; `smooth_nav.mjs`
  PASS (12 checks); `flupdate_check.mjs` one FAIL, M761 phone, identical on the starting commit (output compared);
  `verification/terminal_api/alerts/rail_check.mjs` 39 PASS and one FAIL (M845), line for line the starting commit's.
  On the build of `85cc69036` (the two later commits touch neither the axis nor a drag): `countdown_box_check.mjs` PASS,
  `fling_check.mjs` PASS.
- Not run: the shell's browser tests on the Live harness (no Postgres started): the shell's hiding and pins are ROUND4-S's;
  the Terminal was checked on the look checks' stand-in, inside EDGE by `?in=edge`.
- edge-bff pytest: `tests/test_storage_registry.py tests/test_focus_ring.py tests/test_ui_consistency.py` 93 passed;
  `tests/test_3f_public_bundles.py tests/test_3f_lab_pages.py` 1 passed, 36 skipped (the other pages are not built here).
- Known-slop probe: as in the checklist.
- Screenshots (made-up data, not committed): `/tmp/claude-0/s/171970430511/scratchpad/r4t/look_r4/look11_rf26_dialog.png`,
  `look11_rf27_full_rail.png`, `look11_rf27_max_rail.png`, `look11_rf28_d1440.png`, `look11_rf28_l1366.png`,
  `look11_rf30_logo.png` (same folder).

## Branch and commits

Branch `refine17/round4-t`, on `15d9ab836`:
- `e83734180` Terminal RF28 (UD465 B): the price pane's auto-fit makes the visible candles fill 30 % of the pane
- `b70631bb9` Terminal RF30 (UD466): the footer "Charts by TradingView" goes; the library's attribution logo stands at the price pane's bottom left
- `889307a35` Terminal RF27 (UD464 B, ERRORS M942): the right rail opens its panel inside Full screen and inside a pane maximised by a double-click
- `0291f3054` Terminal RF26 (UD463 A): the indicator, compared-asset and alert dialogs become floating windows
- `4e17716e2` Terminal RF26: the floating dialog's 1 px edge is a ring of its shadow, not a border
- `85cc69036` look_check11: round 4 of EXEC-REFINE-17DEC (RF26, RF27, RF28, RF30's Terminal part), 14 new checks
- `cfe327aa4` Terminal RF27: the panel hold reads and writes the panels' stored choices by their literal keys
- `78a8c2676` Terminal ERRORS M943: the chart's menus stand above the library's border between two panes
- the commit of this report (the last one)
