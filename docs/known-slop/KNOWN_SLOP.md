# KNOWN SLOP: what checkers found, by class

The user, 2026-12-15 (EXEC-TERMINAL-REFINE R2): "tadi sempet beberapa akali pengecekan oleh sub agents, dan memang ada
beberapa temuan yang tidak terbantahkan. Untuk temuan2 tersebut, kita dokuemntasikan ... Arahnya adalah ketika lets say AI
done sudah buat sesuatu, (if user requests) main agents can refer to this document first untuk checking KNOWN SLOP dan
berdawarkan KNOWN SLOP ini maka main agent akan benchmark apakah slop2 ini ada di sesuatu yang baru di build tadi. Sebelum
masuk ke main checking oleh subagents. Dokumen ini harus selalu di update to avoid that same slop happens." Then: "kalo bisa
SS dll juga buat referensi, kode juga dll". Defaults UD284 (the user's go of 2026-12-15, "Go gelombang 1").

A **slop** is a defect a checker (a sub-agent check round, a re-check, an auditor) or the user found and that was
confirmed; a **class** is one mechanism behind many of them. This file holds every class seen so far, with what it looks
like, why it happens, how to catch it with a measurement, its examples (ERRORS ids, re-check ledger keys), code and
pictures. How to use it and how to add to it: `README.md`. The checks to run on new work: `CHECKLIST.md`. The probe that
measures the UI classes on any page: `probe/slop_probe.mjs`.

Sources: `ERRORS_AND_SOLUTIONS.md` (the entries found or confirmed by a checker, their "Class" lines) and
`verification/records/recheck_ledger.json` (one row per finding, keyed by its run and finding id). The index at the end
names every checker-found ERRORS entry and every checker ledger row without an ERRORS entry, with its classes;
`scripts/tests/test_known_slop.py` fails when one is missing. Entries found by the user or by CI are cited where they show
a class ("also found by the user").

Contents: A. Layout and look (KS-01 to KS-09) · B. Interaction and page state (KS-10 to KS-13) · C. Figures and data
(KS-14 to KS-22) · D. One rule in many places (KS-23, KS-24) · E. Access, accounts and services (KS-25 to KS-28) ·
F. Tests, records and process (KS-29 to KS-31) · G. What the owner is sent (KS-32) · Index.

The widths of every UI check: 1440, 1152, 390 and 360 px (design system), the Terminal's right panel at 316 px, and the
window sizes a user drags to (`UI_TABLES_LAYOUT.md` L5). A screenshot that "looks fine" is not a check: every class below
names what to measure.

## A. Layout and look

### KS-01 Text cut, wrapped or squeezed at a narrow width

- **Looks like.** A figure ends in "…" ("+15...."), a column head is cut ("Net ÷ valu…", "Cons…"), a label or a button's
  words fold onto two lines ("By type" wrapped), a sentence leaves one word alone on its second line ("its mean" under
  "−0.3 SD from"), a field squashed to 17 px, a placeholder cut ("Search ticker or nam"), a legend cut hard at a cell's
  edge ("No broker data yet (throu|").
- **Why.** The text was measured against no width: a fixed column or cell width whatever its label (44 px matrix columns),
  `white-space:nowrap` with no `max-width` in a narrower box than it was made in (a multi-chart cell), a flex item that may
  shrink below its content, one long label that widens a table past its window, a layout made at one width (a prototype at
  1440) and never measured at 316 or 360 px.
- **Detect (measured).** `probe/slop_probe.mjs` rows `text-cut`, `text-clipped`, `text-clipped-by-its-box`, `label-wraps`,
  `placeholder-cut`, `sentence-wraps-an-orphan` (look) at the four widths and the panel's own width (316 px: `--root` the
  panel); `text-clipped-by-its-box` only for a text partly drawn: one a box hides whole (the chips of a row clamped to one
  line beside its expand button, a row scrolled out of its list) is not cut (EXEC-TERMINAL-REFINE R23: the Screener's
  preset row gave 46-51 such rows at every width). Pages' own checks: `apps/edge-bff/leaderboard/tests/look/check.mjs` L1 (no figure cut, ERRORS M625),
  `apps/edge-bff/sector/tests/look/round2.mjs` step 7 (no clipped column above phone width), Terminal
  `verification/terminal_api/terminal_look/look_check11.mjs`.
- **Examples.** M1927 (a table made with prices of five digits, then a coin of eleven: a column cut and two prices in one; a window with four rows, then nine: draw the longest figures and the most rows the page can get), M1835 (a sentence short enough for a phone, but not beside the button another kind of pane has), M802 (the Terminal's chips in three fixed columns at a 280 px panel, a hint ending in "…"), M767 (A9-08: the multi-chart legend cut at the cell's edge), M768 (A10-02, A10-03: search fields squashed to
  17 px), M761 (A6-06: "By type" wrapped on a phone), M694 (matrix heads cut, 44 px columns), M693, M687, M578 (one
  industry name widened both aligned tables to 1080 px in a 1020 px scroller), M575 (BD-2, MX-1: distances cut "+104…"),
  M580 class 4 (a label measured against no width), M942 (Pattern Scan's heads: 16 px kept for a sort mark drawn 20 px
  wide, and the heads measured in an empty canvas font string, the default 10 px; a sorted head was cut); ledger `check/C1207/C1207-D01` ("+15...."), `C1207-E04`, `C1207-E07`,
  `C1207-F09`, `C1207-H08`. Also found by the user: M410 (37 names cut with "…" at 1440 px), EXEC-TERMINAL-REFINE R1 (the
  Institutional vs Retail headline wrapped at 316 px, 2026-12-15), and the same wrap in R1's own options before they were
  sent.
- **Code.** M767, `apps/edge-bff/terminal/src/styles/terminal.css:350` (fix `e5ddf77f`): the note had `white-space:nowrap`
  and no width limit; now it gives way with an ellipsis inside a narrow chart:
  ```css
  .flow-tip .flow-nodata-tip{display:inline-block;max-width:calc(var(--mc-w, 100vw) * .4);overflow:hidden;text-overflow:ellipsis;vertical-align:bottom}
  ```
  M694, `apps/edge-bff/sector/src/xv-pm.ts:66`: "each column as wide as its sector's code" (was 44 px whatever the label).
  M580 RD-1, `apps/edge-bff/radar/src/styles/radar.css:1056`: `.ct-head{grid-template-columns:minmax(0,1fr)}`, where `1fr`
  (= `minmax(auto, 1fr)`) took the 429 px min-content of a no-wrap hint in a 358 px card.
- **Picture.** ![KS-01: a headline that wraps, a head cut with an ellipsis, a button label on two lines; right: one line each](screenshots/ks01-text-cut-or-wrapped.png)

### KS-02 Blank space beside controls, lists or a chart

- **Looks like.** A row of choices stops halfway and leaves the rest of the row empty (the stacked Rolling days and Display
  rows of the Institutional vs Retail panel at 316 px), a column of lists ends above the chart beside it, a band of nothing
  under a search field, a fixed footer that eats 110-140 px of a phone screen.
- **Why.** Controls stacked with a fixed label column (78 px) whose leftover width nobody fills; a grid row that stretches
  an empty cell; a list with a fixed height in px beside a chart whose height follows the window.
- **Detect (measured).** Probe rows `blank-right-of-controls` and `blank-under-a-column` (look: the main agent judges each
  against the layout the user chose). `UI_TABLES_LAYOUT.md` T3: the side column's bottom equals the chart column's within
  1 px (look_check11 IR steps for the Institutional vs Retail window).
- **Examples.** Ledger `check/C1207/C1207-H11` (the "How to read" footer, 110-140 px of a 792 px phone screen). Also found by
  the user: EXEC-TERMINAL-REFINE R1 (2026-12-15: "Kalau kamu lihat yang saya kotakin, hitam, itu ada blank"), M406 (an empty
  band under "Search indicators to add"), and the remarks that made `UI_TABLES_LAYOUT.md` ("you always leave a blank
  space", 2026-12-10), M1150 (an indicator's pane: half of it kept free for a one-line title; look_check11 "pane room").
- **Code.** EXEC-TERMINAL-REFINE R1, at `5114e633`: `apps/edge-bff/terminal/src/app/instRetail.ts:126-130` `stackCtls`
  stacks the two rows when they do not fit side by side, and `terminal.css:1989-1992` gives each stacked row a 78 px label
  (`.ir-ctls.stacked .ir-lab{flex:0 0 78px}`), so the rest of the row stays empty and grows with the panel. The user's
  choice (UD277): the figures as cards in that column instead of the headline. The rule for lists: `UI_TABLES_LAYOUT.md`
  T3 (`shared/table-fit.ts` `shareLists`, `align-items:start` on the two-column grid).
- **Picture.** ![KS-02: two stacked rows of choices with the right half empty; right: labels above, the row filled](screenshots/ks02-blank-beside-controls.png)

### KS-03 A scrolling list that cuts its last visible row

- **Looks like.** The last row in view shows its top half (3-29 px hidden, 34 of 36 px at a phone width), a box opens with 2
  of its 3 rows and a scroll bar.
- **Why.** The list's height is a number of px (`max-height:174px`) or `flex:1` of whatever is left, not the header plus a
  whole number of rows; the list's own borders are counted as row room.
- **Detect (measured).** Probe row `last-row-cut` (every scroll box with rows: the bottom of the last row in view against
  the box's bottom, ±0.5 px, `UI_TABLES_LAYOUT.md` T2). `apps/edge-bff/sector/tests/look/windows.mjs` XW-2/XW-3.
- **Examples.** M973, M974 (a list of a fixed px height is whole rows only for one row height; rows that wrap are cut from their measured bottoms, `shared/uni-picker.ts` `wholeRows`), M803 (the Leaderboard's and Broker P&L's window tables in a flex share of the window, 2-34 px of the last row cut), M804 (the shared fit read rounded offsets: one row too few, a sliver of the next), a border added to a scroll box takes height from a fixed-height list and cut its last row by 1 px at 390/360 (EXEC-TERMINAL-REFINE R15, first version `e782d0fb5`, caught by the probe and replaced by an inset line in `15fd10aed` before the merge), rows of different heights (the members named under each session) given the first row's stretched height by `fillList`, which assumes one row height, so a 200 px row grew by half and left blank bands inside the rows (EDGE algo A6 tab, UD309, found by its builder in the browser before the commit; `edgeAlgo.ts` `fitRows` now fits rows of different heights whole, each given the same extra), M692 (Sector windows' lists, `flex:1`), M727 (Pair matrix at 390 px, 4 px, open), M935 (every Sector card table in a flex share of its card, 3.8-32 px cut;
  fitted once in the page's card renderer, so every card of every tab), ledger
  `check/C1207/C1207-J04` (the Loaders box on a shorter window). Also found by the user: M628 (Loaders box, 2 of 3 sellers
  shown), M612 (the broker picker of a settings dialog, two rows visible).
- **Code.** M692, `apps/edge-bff/sector/src/xv.ts:384` `t.fitRows` (rows grow at most 1.5 times to whole rows after each
  drawing and resize); the shared arithmetic `apps/edge-bff/shared/table-fit.ts:36` `rowFit`, `:105` `fillList`, `:145`
  `capList`, and `:123` `fitList` for a list whose room its layout gives (EXEC-TERMINAL-REFINE R24, R28: the Leaderboard's
  and Broker P&L's window tables took a flex share and cut their last row by 2-34 px; an off-grid row height and a header
  read with `offsetHeight` left a sliver of the next row).
- **Picture.** ![KS-03: a list cut through its fourth row; right: the header plus four whole rows](screenshots/ks03-last-row-cut.png)

### KS-04 Drawn outside its box, past the screen, or hidden in a scroller without a cue

- **Looks like.** A pop opens downward past the window and its Clear / Done cannot be reached, a dialog taller than a phone
  with Ok off screen, the page scrolls sideways on a phone, table columns sit off the card's right edge with nothing saying
  so, a window's tables drawn over the page after a resize, a scroll bar that never shows.
- **Why.** A pop placed by its own code (under its button, once) instead of the page's one placement rule; a dialog with no
  height limit; a grid track of `1fr` that takes its content's min-content; a fixed-width table beside fixed panels; an
  inner scroller with no fade or cue.
- **Detect (measured).** Probe rows `page-scrolls-sideways`, `outside-the-screen-x`, `pop-past-the-screen-y` (open the pop
  or dialog first: `--click`). `verification/terminal_api/terminal_look/flupdate_check.mjs` (By type and "+ Add broker"
  whole in the window at 1440 × 900, 1152 × 720 and a phone; FL52's dialog on a 360 × 740 phone). `UI_TABLES_LAYOUT.md` L2,
  L5, L7.
- **Examples.** M938 (a chart column with `flex:none` and no width took its legend's one-line width and pushed the
  Broker P&L inventory list out of its card at 1480-1700 px; the cost list 29 px past a 360 px screen), The "+ EDGE pick" menu of the Broker inventory mockup, whose descriptions ran past its card (found by the user 2026-12-17, EXEC-FEATURE-ADD-17DEC FA6, fixed in the mockup before the build: two lines per choice; rule `UI_TABLES_LAYOUT.md` L7). M788 (the Terminal's legend line `nowrap` 92-122 px past a phone screen), M789 (the Flow Timeline's legend cut by an overflow-hidden shell at 360 × 740, no scroller), a window's first height taller than a 720 px screen (EXEC-TERMINAL-REFINE R5, caught by the probe before the commit), a table of four columns wider than its window once the window was dragged to 300 px (EDGE algo A6 tab, UD309, caught by look_check11's step after a resize before the commit: a tiny window drops the price column), M760 (By type opened downward, bottom 1242-1306 on a 900 px window), M761 (filters past the phone screen, a
  dialog of 844 px on a 740 px phone), M688 (body overflowed between 700 and 1300 px), M586 (V-1 the Remarks and Status
  columns off screen at laptop widths; V-2 a hidden inner scroller), M575 class 2 (a table wider than its card, no cue),
  M576 (OV2-1), M580 (RD-1: the Radar filter page scrolled 72-102 px sideways), M558 (the colour box off the screen), M408
  (U3); ledger `check/C1207/C1207-D02`, `C1207-J02`, `example-mode/wf_ce647f0d-9a8/view-layer-shell-radar-scrollbar-hidden`.
  Also found by the user: M640 (the Institutional vs Retail window's tables drawn over the page), M446, M362.
- **Code.** M760: one rule, `apps/edge-bff/terminal/src/ui/floatPlace.ts:15` `floatAt` (fixed over the page, under its
  button where it fits whole, else above, else the side with more room, cut to it, placed again on a change). M761,
  `terminal.css:695` (fix `e5ddf77f`):
  ```css
  .idlg{max-height:calc(100dvh - 16px);display:flex;flex-direction:column}
  .flow-filters{flex-wrap:wrap;justify-content:flex-end;min-width:0;max-width:100%;row-gap:6px}
  ```
- **Picture.** ![KS-04: a list opened under its button runs past the screen's foot; right: placed above, whole](screenshots/ks04-pop-past-the-screen.png)

### KS-05 Fitted once, to the screen, or measured on the wrong box

- **Looks like.** A window right at opening and broken after a resize, a layout that changes with the screen while its
  container is what changed, a check that passes while the page's own scroll box overflows, rows drawn only for the first
  31 rows of a table that never scrolls.
- **Why.** The fit ran at opening only (no `ResizeObserver`), used the viewport (`@media`) instead of the container, read
  the document while the page scrolls inside `#view`, measured a sticky element at its pinned place, or a chart read its
  box before its legend and font arrived.
- **Detect (measured).** Measure at the first size and again after a resize (`UI_TABLES_LAYOUT.md` L3); read every scroll
  box, not the document (`apps/edge-bff/radar/tests/look/view.mjs`); for a chart, its box after the fonts load.
- **Examples.** M921 part 1 (the Pattern Scan heatmap fitted its rows on the window's resize only: a wrapped filter row cut
  its last row), M688 (`fit` decided the narrow layout once, at opening), M619 (row windowing assumed its own box scrolls:
  `.fw-r .fw-tab{flex:1}` beat `height:520px`), M580 class 1 (a page's own scroll box not measured), M575 class 1 (a chart
  sized before its box settles), M408 (U2 a sticky heading measured; U3, U8 the screen's width, not the container's), M1080 (the
  Terminal's opening dates set at a width that was not the last: about 450 candles on a maximised chart, 252 after Reset; a pane's
  room measured on its legend before the values gave it a second line). Detect it: the opened view equals the view after Reset.
- **Code.** M619, `apps/edge-bff/leaderboard/src/styles` narrow block (fix `57faca31`): the table box grew to its full height
  and never scrolled while `table.ts` `paint()` redrew only on the box's own scroll.

### KS-06 A colour or mark for a state the design system does not have

- **Looks like.** A blue border on a selected or open button ("EDGE algo" in a mockup), a blue focus ring, the browser's
  native blue checkbox, a black outline around a clicked tile, an ink fill for a toggle that should be raised white, a
  double focus mark (an outline and a ring together), white text on a mid-green tile below 4.5:1, a dark theme that keeps
  light grey dots, a page that does not follow the dark theme, dark cards the same tone as their page (M999: card 1.05:1, line
  1.31:1 on the page; measured by `apps/edge-bff/tests/test_dark_theme_tokens.py`, design system rule 15).
- **Why.** A mockup's or a page's own CSS (or the browser's default) instead of the system's state: rule 2 (selected:
  `.on`, a shadow, no border), rule 8 (a field's focus: the border goes, the soft shadow), rule 11 (the Terminal's selected
  state: `--sel-shadow`), rule 12 (contrast 4.5:1), rule 13 (focus: one neutral grey ring, never blue). The spec's
  checkbox is ink (`input[type="checkbox"]{accent-color:var(--text)}`, `spec-v1.2.css:140`); a page or mockup without the
  spec gets the browser's blue. A later rule of equal weight can undo a shared one (two `outline:none` resets after the
  focus rule, M576).
- **Detect (measured).** Probe rows `blue-state-line`, `native-checkbox-colour` (the browser's own), `native-checkbox-blue` (an
  accent a page sets to a blue), and the Tab walk's `blue-focus-mark`,
  `double-focus-mark`; run it light and `--dark`. `apps/edge-bff/tests/test_focus_ring.py` (no blue in any focus rule),
  `apps/edge-bff/tests/test_ui_consistency.py` (no dark border on a field's focus or a selected tile; `test_native_controls_are_ink`:
  every `accent-color` a page writes is the ink, and every kind of native control a page draws has an ink rule),
  `verification/edge_states/round2_focus_contrast.mjs` (focus, contrast, touch on every page but the Terminal); the Terminal: the Terminal block of `apps/edge-bff/tests/test_focus_ring.py` and look_check11 R25 (UD292).
- **Examples.** M768 (A10-02 a double focus ring and black text in box A's search, A10-06 By type on as an ink fill), M576
  (BD2-1 ring resets, BD2-2 up/down inks on a tint), M580 (SB-2 white text on mid heat steps, asked UD87); ledger
  `check/C1207/C1207-D06` (dark theme dots), `C1207-J05` (the Terminal has no dark theme). Also found by the user: the blue
  border of the "EDGE algo" button and the native blue checkbox in the R7 mockup (EXEC-TERMINAL-REFINE, 2026-12-15: "masukan
  soal temuan warna ini ke slop MD nanti"), M570 (the Backtest and Screener drew a field with their own blue or grey line),
  M658 (a black outline around a clicked sector), M1425 (a black border on every filter changed from its default; `test_ui_consistency.py` `test_a_changed_filter_draws_no_dark_line`), M706 (the "Main" badge's letters glowed), M782 (a window-wide `:focus-visible` ring that also reached the Brokers window's search field), M785 (the Sector cards drew a coloured ring, halo and bold name under the shared ink dot of a selection), M790 (blue keyboard rings in the Terminal: the Reset zoom and Auto-pick marks first, then about 30 more controls, among them the pane fields' blue box and the Flow info marks; closed in full in wave 3 with one focus token and one rule, `fe9ce1da8`). Also found by a builder: the Screener's flow multi-select drew the browser's blue checkbox (`screener/src/styles/screener.css:1640` `.msel .mopt input{accent-color:var(--blue)}`, EXEC-TERMINAL-REFINE R22; ink since wave 3, guarded by `test_native_controls_are_ink` and the probe's `native-checkbox-blue`, which the probe's `native-checkbox-colour` alone had not caught: it read only an accent left `auto`).
- **Code.** M768, `apps/edge-bff/terminal/src/styles/terminal.css:1898` (fix `e5ddf77f`):
  ```css
  /* before */ .btp-q:focus{border-color:transparent;box-shadow:var(--shadow, var(--sel-shadow))}   /* plus the page's outline */
  /* after  */ .btp .btp-q:focus,.btp .btp-q:focus-visible{outline:none;border-color:transparent;box-shadow:var(--sel-shadow)}
  ```
  The focus colour: `.claude/skills/edge-design-system/assets/edge-canonical.css:43-50` (`--focus-ring` grey, transparent
  after a pointer).
- **Picture.** ![KS-06: a blue border on a selected button and native blue checkboxes; right: the soft shadow and ink checkboxes](screenshots/ks06-state-marks.png)

### KS-07 A control, word or format of its own beside the shared one

- **Looks like.** A new segmented control unlike the dialog's pill, "Both" in one picker and "F+D" elsewhere, a window
  that calls one horizon "5D" in its rail and "1W" in its heads, one sector named "Tech" on the left and "Stocks in
  Technology" on the right, market cap written "4.60T" here and "Rp 4.60T" there, a chart without the shared hover and
  crosshair, "click" on a touch screen, a repeated badge name.
- **Why.** The new part was drawn from its own classes and words instead of the shared module (`shared/fmt.ts`,
  `shared/table-sort.ts`, `shared/expand-window.ts`, `shared/legend.ts`, `shared/touch-words.ts`, the Terminal's
  `.seg-pill` and its `x` icon).
- **Detect (measured).** `apps/edge-bff/tests/test_ui_consistency.py` (a page's own number formats, sort rule or window
  frame refused), `apps/edge-bff/tests/test_touch_words.py`; for a new control, compare its computed size, radius, font and
  states with the shared one's on the same page (M768's checkers measured row 34 px against 32, radius 10 against 8).
- **Examples.** M1509 (the box that asks a visitor to sign in: a window, a card in the page and a strip, each with its own words, shape and button; one function and one style now, compared by the browser's computed values), M792 (the Terminal's `idr` wrote rupiah in full beside the compact `rupiah`, widening the shared right axis), M784 (the Leaderboard rank chart kept its own wheel handler and missed the shared module's Shift + wheel), M768 (box A and the Screener picker drawn with their own styles and words), M760 (a pop placed by its own
  code), M699 (B-11, H-09: one thing named two ways; H-07 an ASCII hyphen for a minus), M576, M578 (mouse words on a touch
  screen, UD81), M568 (a repeated badge name); ledger `check/C1207/C1207-D09`, `C1207-E02`, `agents_20261215-mcap/E-05`.
  Also found by the user: M657 (the pages showed the same thing in different ways: sort marks, selected states, windows,
  number formats, search focus).
- **Code.** M768, `terminal.css` (fix `e5ddf77f`): box A's own `.btp-seg` replaced by the dialog's pill
  (`.seg-pill.btp-seg{height:26px;border-radius:7px;flex:none}`) and its text `x` by the legend's remove icon (`.btp-x svg`).

### KS-08 One thing drawn over another

- **Looks like.** "Reset zoom" over a quadrant's name, stock names over other dots, a treemap name wider than its tile,
  axis tick labels over each other, a grey tick label showing over the live price box, a chart's tooltip hidden behind its
  window, an empty-state text over a panel's title, the Loaders box opening under another box, a control the keyboard
  reaches hidden under a scroll fade.
- **Why.** A control placed inside a plot that also holds names; labels placed avoiding other labels only (not dots, tiles,
  chips); a shape drawn in a layer under what it must hide (lightweight-charts paints bottom views, tick labels, normal
  views, then labels); an overlay's z-index chosen without the host's own layers.
- **Detect (measured).** Probe row `text-over-text` (text boxes of two elements that overlap by more than 2 px, each cut
  first to the boxes that clip it: its own and its ancestors' overflow, so a row scrolled out of its list and the lines a
  clamp with its overflow hidden cuts are not counted, while a clamp whose overflow is visible paints its later lines and
  is counted; EXEC-TERMINAL-REFINE R23).
  `verification/terminal_api/terminal_look/countdown_box_check.mjs` (the live label), the Sector check scripts (0 names on
  a dot over 11 sectors at four widths, M578). A list over a plot (M1143, the Terminal's indicator legend): look_check11 "legend" reads each row's height and
  pitch, its words' size, its veil's colour, shown and hidden, and whether a row under the pointer moves another; "pane title" (M1149)
  reads that a pane's title row has no veil of its own and its words have.
- **Examples.** M1834 (a level's name under another level's line; mended first by moving it away from what it names), M1149 (the veil of a pane's title row, as wide as the pane, over the bars that rose into it), M1143 (the Terminal's legend: a band as wide as the row over the candles, 30 px a row, the figures of hidden indicators), M787 (the FL51/FL52 boxes at z 60 over the Terminal's windows at 50-59), M783 (the design system's signal matrix: `minmax(0,1fr)` columns narrower than their one-word heads at 390/360), M697 (Reset zoom covered LEADING and other names), M690 (labels over dots, tiles and axis chips), M762 (tick M829 (the Terminal's history note and hourly badge at one place, seen once the hourly candle reached visitors).
  labels over the live box), M767 (A9-09 the fold chevron over the axis's top label), M699 (B-01 tooltip behind the window,
  A-04 the selected tile under its neighbours' shadow), M578 (quadrant names on a dot on phones), M576 (44 px touch areas
  overlapping), M580 class 3, M408 (U1 the Loaders box under the pane separators); ledger `check/C1207/C1207-D08`,
  `C1207-E06`, `C1207-F10`, `C1207-H01`, `C1207-J01`.
- **Code.** M697, `apps/edge-bff/sector/src/xv.ts:687`: the window scatters pass `resetAbove: true` to `scatterZoom`, a 30 px
  band above the plot holds the button. M762, `apps/edge-bff/terminal/src/app/liveBar.ts:237`: the box drawn in the axis's
  normal layer, over the tick labels, as wide as the labels as drawn.
- **Picture.** ![KS-08: Reset zoom drawn over the plot's corner name; right: a band above the plot holds it](screenshots/ks08-control-over-names.png)
  ![KS-08 as the probe measures it: left, a label over a row the list shows and a clamp whose overflow is visible painting its third line over the next text; right, rows scrolled out of the list and the lines a clamp cuts, not drawn and not counted](screenshots/ks08-clipped-text.png)

### KS-09 A part whose size follows the view or a selection moves the layout

- **Looks like.** A card grows from 39 to 65 px of foot while the viewer zooms and the chart shrinks 264 → 238 px; a button
  1 px wider when open moves its neighbours.
- **Why.** Text that follows the view (the dates shown, an in-view count, a hint) sits in the flow of the card; an open mark
  (underline, border) adds to the button's size.
- **Detect (measured).** Read the chart's and the card's boxes before and after a zoom, a hover and a pick: no move over
  0.5 px (`PAGE_PERFORMANCE.md` rule 3, `CHART_INTERACTIONS.md` C11).
- **Detect (a control row).** Put the row in every state a person can (each filter chosen, cleared, counts of one and three digits) at every laptop width and compare each control's place with the first state: `verification/screener/new_screener/gates.cjs still` (M1241: 1,206 moves, then 0).
- **Examples.** a section hint that changed place as the chart glided (EXEC-TERMINAL-REFINE R26, caught by its builder before the commit, `cf211f0da`), a wrapping legend line whose height followed the hovered reading and moved the rows under it (EXEC-TERMINAL-REFINE R19, caught by look_check11 before the commit), M698, M1150 (a pane's room taken from its title row while its buttons showed: the bars moved under the pointer), M1570 (the readings over the candles took a second line on an older candle, or on one that joins several bars: the chart 20 px lower on two pages); ledger `check/C1207/C1207-J03`.

## B. Interaction and page state

### KS-10 A redraw that loses the reader's place

- **Looks like.** After a pick the keyboard focus falls to `<body>`, Tab leaves a window's focus trap, the content jumps
  137 px, the first click after typing is lost, a whole card (canvas, table, rail) rebuilt for one selection.
- **Why.** Every drawing replaced its markup, the focused node with it; virtual rows replaced under the focus; the browser's
  scroll anchoring; a field's `change` (blur) redrew the row and replaced the button under the pointer.
- **Detect (measured).** After each choice: `document.activeElement` is still the control (or its row), `scrollTop` and the
  content's top unchanged (`overflow-anchor:none` where needed); node identity kept (`PAGE_PERFORMANCE.md` rule 3; the
  page's look check guards). `apps/edge-bff/sector/tests/look/windows.mjs` XW-15 (Tab in and out of a table).
- **Examples.** M2099 (a stock's card drawn whole for each choice in it: to its top and without the focus, on five screens; the card then keeps the place of what was pressed). M1799 (the Indicators tab: a cell writes its figure anew several times a second, and a press that began on what is gone by its end is no click; 4 of 24 presses of 90 ms did nothing, without an error: what is pressed has to be the part that stays, `pointer-events: none` on the figure), M1533 (H4: the scroll read after the list's height was cleared; H5: the focused row gone at every new candle), M928 (Pattern Scan: a filter that left few rows made the page shorter and the browser clamped the scroll, so the clicked heatmap count jumped up), M689 (Enter on a dot sent the focus to BODY), M696 (a pick rebuilt the whole card), M580 class 2 (RD-4,
  RD-9, RD-10), M408 (U5), M768 (the redraw dropped the focus), M558 (a colour pick dropped the focus); ledger
  `check/C1207/C1207-D04`, `C1207-D05`, `C1207-E03`, `C1207-F05`, `C1207-H07`.
- **Code.** Shared: `apps/edge-bff/shared/table-rove.ts:27` (one Tab stop per table, T11), `shared/focus-in-view.ts:15`
  `keepFocusClear` (only the keyboard's focus moves a scroller; M580's own regression: a press moved it too).

### KS-11 A view state not ended or re-keyed when its subject changes

- **Looks like.** Removing the maximised indicator leaves "maximised" on (no legends, Esc dead) or maximises the next pane;
  changes in a settings dialog after its first pick are lost; a window's tables keep the old zoom's sessions after the
  chart changes its subject; a click on a dot does nothing after a zoom; other charts keep a crosshair after the pointer
  leaves; the selected stock lost on every period change; a window's choice leaks to the page; a renamed line keeps its old
  label.
- **Why.** The state is held by a position its owner can change (a pane index), bound to an object its owner replaces
  (`inst.params` replaced by `freezeTokens`), kept per key without a reset, read from the hover state a press clears, or
  synced without its end event.
- **Detect (measured).** For each state: remove, reorder or replace its subject and read the state back; leave the chart and
  read the other charts' crosshair; change the period and read the selection.
  `verification/terminal_api/terminal_look/flupdate_check.mjs` (M758, M763 steps).
- **Examples.** M1470 (the Leaderboard's rank chart kept a picked range as two positions: another window put other stocks under it or broke the panel, and its mark went with the mouse button), M920 (Pattern Scan: a chosen row's subtitle, legend, figures and steps kept the previous row's while its
  candles loaded or were refused: they were written by the drawing, not by the choice), M786 (Broker inventory colours read by the broker's place in the list, so a removal shifted them), M758, M763, M759, M685, M686, M637, M575 (keys and quick picks racing), M558 (Reset and Customize forgot the
  category), M699; ledger `check/C1207/C1207-H02`, `C1207-H06`, `C1207-I02`, `C1207-I04`.
- **Code.** M758, `apps/edge-bff/terminal/src/app/indicators.ts:533-538` (fix `e5ddf77f`): "the maximised pane is held by
  its owner" (`maxBy`; `maxPaneNow()` reads the owner's pane index now, an owner gone ends it).

### KS-12 Page or browser state not registered with its guard, set once, or not cleared

- **Looks like.** A new class or CSS variable on `<html>` that no test says whether a new page life rebuilds or carries
  (CI red, M781); a second render that stops at "Cannot read properties of null"; after sign-out the next person inherits
  the last account's data; a raised plan's preferences lost; a visitor reads the ended account's browser state; lab files
  left in the browser cache.
- **Why.** One-time DOM changes inside a render that runs again; per-user state stored per browser; a new storage key or
  `<html>` state added without its entry in the registry its guard reads.
- **Detect (measured).** `apps/edge-bff/terminal/tests/data/life.test.ts` (every `<html>` state decided: rebuilt or
  carried), `apps/edge-bff/tests/test_storage_registry.py` with `apps/edge-bff/shared/edge-session.ts` `STORAGE` (every
  browser key `browser` or `user`), a second render in the page test, sign out and sign in as another account in the
  browser test. A page that builds itself again: elements, listeners and memory after a garbage collection, once after a few
  builds and once after many (`verification/terminal_api/terminal_look/ticker_switch_check.mjs` path 8, M1091: 41 MB a build;
  M1174: 80 MB, by a listener of `shared/seen.ts` that a fix of the same day had added). A module that keeps an element of the page and no reset is
  read from the code by the same `life.test.ts` (M1193: a list that opened nothing after a change of timeframe).
- **Examples.** M311, M473, M490, M477 (C1 M1, C2 #2/#3), M478 (C2 #2/#3), M506, M518 (SHELL-1); ledger
  `check-3c/wf_02484734-f40/C3-6`, `a2-3e/wf_0f14e7f0-edd/SHELL-1`, `SHELL-2`,
  `wf_c72ae04c-a73/round:SERVE-2/SERVE-4/CAT-5`. Also found by CI: M781 (`--mc-w` on `<html>` without its life decision).
- **Code.** M781, `apps/edge-bff/terminal/tests/data/life.test.ts:137` `REBUILT` (fix `83496c21`):
  ```ts
  '--mc-w': 'chart 1\'s cell width in a grid (app/grid/coordinator.ts place, ERRORS M767): the new life\'s grid.life clears S.key, so the next frame sets it again',
  ```

### KS-13 Work redone where it could be kept, windowed or passed through

- **Looks like.** A chip redraws 957 rows; a selection rebuilds every card; a period change takes 255-498 ms against a
  250 ms budget; a relay parses and re-gzips 25-30 MB answers on its event loop; a registry check runs 25 minutes; a
  window sorts its whole window on every bar; per-ticker logo requests on every scroll. A chart smooth while the price stands
  stops under the pointer each time a price comes, longer with every indicator added (M1703).
- **Why.** A view change that redraws everything instead of the nodes that show it; long lists not windowed; a relay that
  rebuilds a trusted answer instead of passing its bytes; an O(N·n) window; files read that the loading rule does not list. A live
  update built as the first drawing run once more: the whole history given again for one candle, every part in one piece, parts that
  do not read what changed, options set that are so already. It looks right and tests well, for nobody moves the pointer meanwhile.
- **Detect (measured).** `PAGE_PERFORMANCE.md` budgets and checks (timing and node identity in the page's look check);
  count nodes replaced per interaction; the time of the CI step.
  A drag (a column border, a splitter, an edge): count the long tasks and the layout and style time per pointer move at a 4x
  slower processor (`corp_actions/tests/look/check.mjs` M972); a handler that sets a width and reads layout per move, or refits
  every row on each, is this class: gather the moves into one update per frame, measure the still parts at the start, fit at the end.
  A press: count the layouts the browser made for it (`Performance.getMetrics` `LayoutCount`, the same check's M1089): more than a
  handful means a width or a height was read between two writes. A press that waits for a file: is the file known before it (the row
  or the tab under the pointer)? Then it is read ahead (PAGE_PERFORMANCE.md rule 7).
  A drag that sets a CSS variable on a parent: read `RecalcStyleDuration` a move; an inherited variable gives every node under it a new style,
  so a variable only the parent's own layout reads is registered `@property ... inherits:false` (M1240: 47 to 5.5 ms a move).
  A move of the pointer: count what a library reads per move (wrap the chart series' `data()`): a third-party tool that asks for the
  whole series each time is this class, however small its own drawing (M1109: 435 copies of 6,103 candles in 30 moves). A tab switch:
  the hidden pages' own layouts count too, and what they draw by a stream or a clock (M1171: count it in a tab that is not shown;
  it must be 0). An opening: count the reads its request waits for one after the other (M1170).
  Live figures: move the pointer to and fro while an update comes every second, with six indicators and the real number of candles, and
  read the frames (`verification/page_load/moving_figures.mjs`, for any page): none over 100 ms. Either of the two standing still
  shows nothing. The rule and the table of causes and cures: PAGE_PERFORMANCE.md rule 13 (M1703: 750 ms to 50-83).
- **Examples.** M1703 (every live price drew each indicator's 10,000 points again: the pointer stood up to 0.75 s), M1109 (the drawing tools' copies, now one until the series changes), M1089 (Corporate Actions: one period press laid the table of 200 rows out 32 times, now 7), M1086 (another ticker loaded the whole page again), M1087, M1088 (a row's chart, a tab's file asked for only at the press), M1012 (the Terminal's Chart Patterns scanned every candle again on the page's main thread at each timeframe switch and live change, 0.4-0.6 s on intraday; now a computation measured at a frame or more runs in a Web Worker), M972 (a column drag applied every pointer move and refitted every row on each; now once per frame and the rows at the end), M929 (Pattern Scan: every glide frame built a new svg and measured the crosshair's labels, 448 getBBox in one wheel notch), M696, M620, M714, M743, M619, M638 (controls rebuilt on every view change), M558 (L-1 a window sorted anew on
  every bar); ledger `check/C1207/C1207-F06`, `C1207-H03`, `C1207-H04`, `C1207-H05`, `C1207-H12`.
- **Code.** M1703, `apps/edge-bff/terminal/src/app/indicators.ts` (fix `25fc40ce0`), run at every live price:
  ```ts
  // before: 10,000 points for one that changed, and options that were so already
  pt.series.setData(points); pt.series.applyOptions({ visible: vis });
  mine.forEach(inst => recompute(inst));                     // all of them in one piece
  // after (app/seriesPoints.ts, app/firstView.ts)
  setPoints(pt.series, points); setOptions(pt.series, { visible: vis });
  betweenFrames(walk);                                       // one, then a frame for the pointer, then the next
  ```

## C. Figures and data

### KS-14 A missing or empty input made into a number, or stopping the whole

- **Looks like.** `NaN` in a polyline; SMI 0 on a bar that lost its high; net 0 for a stock with no trade; "Rp 0" and "No
  broker data" for a locked dataset; "Send null a new code?"; a whole daily run stopped by one malformed value; a chart
  that draws nothing because one list was refused.
- **Why.** A formula's "no movement" branch gives a number where the input is missing; a sum over an empty window returns
  0; a locked or refused file read as an empty one; a guard around the fetch but not the parsing.
- **Detect (measured).** A poison probe (a field of some bars set to missing: the Screener generator's), an empty view, a
  view past the last data date, a refused file, in the unit tests and the page check.
- **Examples.** M1824 (a count of 0 on a week chart where four of five signs had no 300 candles), M1825 (a percentile of a series that is mostly zero: 8 cents "unusual"; try a limit on the quietest coin), M791 (FL19/FL20's internal `_noPos` array counted as a value by the broker-free probe), M565, M713, M735, M744, M732, M747, M634, M719, M725, M487, M515 (F1); ledger `check/C1207/C1207-A05`,
  `C1207-C03`, `C1207-F02`, `C1207-F03`, `C1207-F04`, `C1207-I03`, `3f/SERVE-4`, `3f/SERVE-8`,
  `phase4/wf_9a01b336-48e/actions-3`, `wf_c72ae04c-a73/round:CRIT-1`.

### KS-15 Floating point and rounding read as exact

- **Looks like.** A flat price reads "Oversold" (WT1 −66.67); "0.00T" for a bound under 0.01T; "1000B" for Rp 999.6 B;
  "0.000×"; a 0 net counted below a percentile; 0-lot float dust counted as a holder.
- **Why.** A ratio of two quantities both 0 in exact arithmetic; an EMA seeded by a plain sum over a constant; exact
  comparisons where the reference compares with a tolerance (or the reverse); a unit chosen on the unrounded value;
  rounding twice.
- **Detect (measured).** Flat-price and decimal-price fixtures; the round trip of each printed figure (the printed value
  read back gives the same unit); ties and zeros in rank tests.
- **Examples.** M710, M733, M734, M741, M721, M636, M586 (D-3 figures rounded twice); ledger `check/C1207/C1207-A01`,
  `C1207-B02`, `C1207-D10`, `C1207-G01`, `C1207-G03`.

### KS-16 An index or date list from one source used on another

- **Looks like.** A window's chart drawn on the page group's dates (60 bars on 41 dates); a window that shows n + 1
  sessions; a share that divides a filtered value by the whole market; sessions counted from price days.
- **Why.** An index taken in one numbering and read in another; numerator and denominator from different sets.
- **Detect (measured).** Compare the window's series length and first date with its own date list; recompute a figure from
  one set.
- **Examples.** M618, M566 (B2-1), M695 (E-03), M636 (off-by-one in Relative), M742; ledger `check/C1207/C1207-A06`,
  `C1207-B04`, `C1207-C04`, `C1207-G02`.

### KS-17 A port that departs from its reference formula

- **Looks like.** ENTER LONG missing for 13 bars after a hole where TradingView's `ta.sma` skips it; a crossover counted 10
  times where TradingView counts 9.
- **Why.** The reference's rules for missing values, tolerance and start bars not copied (Pine's `ta.*` built-ins).
- **Detect (measured).** The same synthetic bars run in TradingView and in the repo, compared bar by bar (the rc1215
  checkers' method).
- **Examples.** M734, M741, M744, M745, M746.

### KS-18 A value that knows data from after its date

- **Looks like.** A higher-timeframe bar known before the session ended; an example "as of 30 October" built from members
  first recorded 10 November; a stored result naming a later date served to visitors.
- **Why.** Point-in-time not kept at a step outside the Backtest's gate (the gate covers the registries it is derived from).
- **Detect (measured).** Cut the data at t and compare (`apps/backtest-worker/tests/lookahead.test.ts`, AGENTS.md "Backtest
  look-ahead gate"); a dated output refuses any later date (`apps/terminal-publisher/examples.py`).
- **Examples.** M1792 ("Only if also" of the Indicators tab: a 5-minute candle judged by the hour's figure as it was at the hour's end; the longer candle is made again as it stood, `apps/edge-bff/terminal/src/app/lab/board/coin.ts` `stood`), M731, M527; ledger `example-mode/wf_33a88511-3e1/capture-publisher-1`, `records-promotion-1`,
  `guest-exposure-4`.

### KS-19 An assumption about the source data the data does not keep

- **Looks like.** A Nego price 2x the close (the broker basis changed 30 sessions before the ex date); market cap halved for
  a quarter after a split; placeholder dates (0001-01-01) stored as dates; codes of other instruments taken as stocks; the
  client address read as Railway's edge node.
- **Why.** A rule read from one example of the data (the basis changes on the ex date; a code not in the list is a stock;
  the edge appends the client's address last).
- **Detect (measured).** Read the whole range, not a window around the expected event; bound dates to the instrument's
  possible range at the loader; classify codes by the reference list's own classes.
- **Examples.** M617, M724, M586, M512; ledger `check/C1207/C1207-A03`, `C1207-G04`.

### KS-20 A cache key or fingerprint that leaves out what the value depends on

- **Looks like.** A Screener run answers 500 after a rebuild with the same snapshot id; a stamp that does not change when a
  called function does; a series keeps its old value after a republish; two principals share one catalog copy; a saved EMA
  loses its colour (a migration decided the form by id).
- **Why.** The key hashes part of the inputs; a change detector compares rows, not content; a cache keyed by identity whose
  content changes in place.
- **Detect (measured).** Change each input alone and read whether the key changes (the stamp tests of the publisher).
- **Examples.** M951 (a reading kept for a running week under a stamp without the clock: a holiday-ended week lost; a
  transform's result carried over a gap instead of its Flow input; a state saved without the definition it was read
  under), M718, M717, M749, M736, M567, M564, M490, M522, M526, M482 (C2 F2); ledger `recheck-r1/R1-5`,
  `wf_c72ae04c-a73/round:R1-5`, `3f/TR-10`.

### KS-21 A figure or label that does not say what it is, or says something else

- **Looks like.** A legend reads lots as a return; a title names an investor type the list ignores; a beta from 29 daily
  returns shown as a full-window figure; a dash with no reason; a filter that always gives 0 stocks without saying why; a
  subtitle without its date; a tooltip that names the cum date of another day; a search that searches less than it shows.
- **Why.** The words were written for the first case and not read again for each choice the control offers.
- **Detect (measured).** For each choice of each control, read the title, legend, unit and empty state against the
  figure's definition.
- **Examples.** M2091 ("adjusted" on a trade that was put back where its rule has it: a word about now, read from what once happened; after an action that undoes another, read every place the first one changed), M1842, M1843, M1853 ("0.19 ATR above resistance" of a price below it; a resistance under the price; the level of the next candle named on the running one: a level is held against the price beside it), M1826 ("shorts crowded" while 65 % of the accounts were long: write beside each word the inequality it stands for, and look for a candle where the word is false), M1575 ("Buy signal" for signals of both sides), M1569 ("Stochastic" for EDGE Stochastic, beside a Stochastic RSI: compare a short name with the whole list it comes from), M1557 (boxes named "Buy A" and "Condition 2" without their indicator), M1533 (H1: the page worded a decision the server had taken otherwise), M809 (the Backtest card showed 250, the run filled 59: built on a helper's path, not the run's), M636, M764, M691, M699 (H-06, H-05, B-13), M742, M575 class 3 and 5, M576 class 4, M580 (RD-5), M586;
  ledger `check/C1207/C1207-D11`, `C1207-D12`, `C1207-D13`, `C1207-E05`, `C1207-E08`, `C1207-H09`, `C1207-H10`,
  `agents_20261215-mcap/D-04`, `E-03`, `live-site/wf_0799ce99-16e/visitor:F4`.

### KS-22 An input not checked where it enters, or a guard around the wrong step

- **Looks like.** A decimal comma read ten times larger; Min and Max fields disagree with the range applied; a typed list in
  a 96 px field with its problem not shown; a 2,000-deep request answers 500; a non-string id makes the catalog raise.
- **Why.** The value is checked where it is read, not where it is written (or the reverse); the guard wraps the fetch, not
  the parsing; a field kept from a simpler form the input outgrew.
- **Detect (measured).** Fuzz each field (comma, nesting, wrong type, out of range) and read the refusal.
- **Examples.** M1533 (H2: a comma read as the decimal point, "10,000" saved as $10: a field that takes a large amount reads thousands and writes back what it read), M635, M720, M766, M524, M725, M709, M730, M497, M486, M480 (C1 F1); ledger `3f/CAT-1`, `3f/CAT-7`, `3f/CS-3`,
  `wf_c72ae04c-a73/3f:W2`, `phase4/wf_9a01b336-48e/support-3`.

## D. One rule in many places

### KS-23 One rule or figure written in two places

- **Looks like.** The Backtest refuses a typed broker list the Screener accepts; a window's Days differ from its card's;
  "Avg price" against "Close" does not give the premium beside it; one plan limit answered with different codes.
- **Why.** The rule (a broker list's form, a day count, a figure) was copied per validator or per window instead of read
  from one module.
- **Detect (measured).** Name the rule's one home; grep for a second implementation; feed both paths the same input.
- **Examples.** M1460 (which point the pointer is on, twice in one chart: the hover read the nearest point, the click the topmost of the points' invisible circles, so 29 of 180 clicks selected a neighbour; the look check stepped around it for a day), M953 (the server's hour and the shell's 10 minutes deciding whether one firing is shown), M792 (two rupiah formatters in the Terminal), M757, M764, M765, M695, M759 (two owners of one option), M566, M485, M575 (D-2 a count from another
  source), M699 (each window wrote its own), M558, M477, M939 (the Rotation card and its window each wrote the four quadrant hues;
  Weakening differed); ledger `check/C1207/C1207-A04`, `C1207-F07`, `C1207-I01`.

### KS-24 A change or gate on one path, the sibling paths left out

- **Looks like.** A lab or locked item hidden from one bundle and still in the Web Worker's; a capability checked on the
  Terminal path but not on the page file; a contrast colour added to one draw kind; a filter that reads one place of a
  definition.
- **Why.** The change was made where the case was seen, not where the value is read or shown (AGENTS.md "Findings and
  fixes", rule 1: done means every part).
- **Detect (measured).** List every path that draws or reads the same value (bundles, workers, routes, draw kinds) and test
  each; a coverage test that derives the paths (`apps/edge-bff/terminal/tests/lab/coverage.test.mjs`).
- **Examples.** M1858 (a share's indicator came with the name of a coin's, and the menu, which found one by its name, refused the coin's), M1084 (the sign-in's landing page became the last tab; the site's own address asks the same question, and drew that page's
  empty place with the tabs hidden: open every address that asks where to land, the bare one first, `test_site_address_browser.py`), M1032 (a hidden series moved to a scale of its own for the axis' sake; the drawings, the shared crosshair and a
  pane's drawings still read prices through it), M784 (Shift + wheel pans every zooming chart of the Leaderboard but the rank chart, which keeps its own wheel), M488, M489, M520, M521, M523, M518, M552, M636, M637, M730, M747, M635, M480, M481, M482, M506, M522, M527;
  ledger `3f/L1`, `3f/B1`, `3f/TR-1`, `a2-3e/wf_0f14e7f0-edd/TL-1`, `example-mode/wf_ce647f0d-9a8/guest-exposure-1`. Also found by CI: M820 (the data sets' exception read by the two scans, not by the lab-build gate). Found by the user: M1320 (two readers of one chart pattern split by a length: the first stopped at the threshold "because the other takes over", the other refused the shape, and nobody showed it), M1500 (candle keys turned into numbers on one of the chart library's two ways to make a series: `apps/edge-bff/terminal/src/data/chartTime.ts`, check `strip_intraday_check.mjs`).

## E. Access, accounts and services

### KS-25 Account security counted, keyed or judged wrongly

- **Looks like.** A stranger who knows a login locks the owner out; limits read before the password check and counted after
  it; an answer that tells whether an account exists; last-admin checks at the present moment only.
- **Why.** A limit keyed by a public identifier; read and write of a counter not in one step; a state confirmed against a
  value read earlier.
- **Detect (measured).** Parallel requests against one login; a second client's view of the same limit.
- **Examples.** M494, M495, M496, M497, M507, M517, M519, M536, M512, M477, M478, M506, M515; ledger
  `a2-3e/wf_90d1d0d6-db9/ATK-1` and the other rows of that run, `recheck-r1/R1-16`, `phase4/wf_9a01b336-48e/actions-1`.

### KS-26 Refusals that reach the person as codes, raw relays or wrong words

- **Looks like.** `CAPABILITY_REQUIRED` on screen; a 403 read as a session failure; a visitor told to upgrade; a worker's
  reason dropped; "try again" for a refusal.
- **Why.** An error contract keyed on the status code; one fixed sentence per code; a relay that passes another service's
  answer as it is.
- **Detect (measured).** Every refusal path in the browser test reads its words (`apps/market-ai-orc/app/user_texts.py` for
  the backend's).
- **Examples.** M471, M483, M484, M485, M504, M532, M481, M480, M513, M477, M506; ledger `check/C1207/C1207-C02`,
  `check-3c/wf_02484734-f40/C3-9`, `a2-3e/wf_0f14e7f0-edd/3E-CW-1`.

### KS-27 Two sites, services or settings judged by one side's view

- **Looks like.** The live site offers the beta's AI Monitor; one site's loops judge the other's rows by its own switch; a
  Railway reference variable keeps an old key until its consumer redeploys; a healthcheck on a fixed port; an expired key
  nobody is told about.
- **Why.** Shared stores and settings read with one site's or service's assumptions; configuration evaluated once.
- **Detect (measured).** `python3 scripts/railway_reference_consumers.py`, `railway config plan`; a start of each site on
  the shared database; an image's files, not the checkout's: `node scripts/check_image_imports.mjs --stages
  apps/edge-bff/Dockerfile` (the page build stages, M919) and `apps/<worker>/tests/image-imports.test.ts` (M405).
- **Examples.** M919 (a page build judged by the whole repository, not by the files its Docker stage copies), M491, M505, M498, M526, M289, M308, M545, M492, M486, M513, M477, M480; ledger
  `live-site/wf_0799ce99-16e/ops:F2`, `shared:SH1`, `wf_c72ae04c-a73/deploy-compat`.

### KS-28 Personal data, secrets and history kept or shown where no record names them

- **Looks like.** An exception's text with an email in the logs; a secret printed to a tool's output; a plaintext first
  password in the process environment; audit rows rewritten by a deletion; secrets in `repr(Settings)`.
- **Why.** Framework logging bypasses the app's redaction; a command that prints what it reads.
- **Detect (measured).** Grep logs and outputs for the shapes of secrets; read a secret only with a command that does not
  print it (AGENTS.md "Security").
- **Examples.** M500, M493, M501, M499, M574, M478; ledger `live-site/wf_0799ce99-16e/accounts:ACC-6`,
  `recheck-r2/R2-25`, `phase4/wf_9a01b336-48e/support-2`.

## F. Tests, records and process

### KS-29 A test or CI check that does not hold what it claims

- **Looks like.** A suite wired into no workflow; a coverage guard that counts a folder as run when a step mentions its
  name; a test file that cannot be parsed and passes silently; a check that reads a fixed list of places; a page test
  stubbed with an answer the real route never sends; a flaky browser test.
- **Why.** The test was written to pass, not to fail on the defect; nobody ran it against the old code.
- **Detect (measured).** Every new test fails on the code before its fix (a mutation: remove the fix, watch it go red), and
  a workflow runs it (`apps/edge-bff/tests/test_cdb_ci_coverage.py`).
- **Examples.** M980 (a test that read the dark rule's text but did not prove the rule wins over a page rule with an id), M809 (a change tested on a helper's path, `seriesOfRef` with raw parameters, while the run fills numbers first), EXEC-TERMINAL-REFINE R23 (the KNOWN SLOP probe counted as text over text the rows scrolled out of a list,
  59 rows in the Broker P&L stock window at 1440, and the lines a clamp hides, the Screener card's summary; found by the
  wave-1 and wave-2 builders S3 and S6; its text boxes are now cut to what is drawn, fixture pair `ks08b`), M795 (the look-ahead gate varied the Reference line's look-backs with the line Off), M785 (the Sector look check read the new ink dot's presence, never the old coloured ring's absence under it), M502, M726, M417, M728, M509, M510, M541, M546, M525, M534, M523, M716 (a tripwire whose only way to pass
  was to re-record its record); ledger `3f/TR-4`, `3f/B2`, `example-mode/wf_33a88511-3e1/tests-ci-5` and the rest in the
  index.

### KS-30 Records and documents that contradict the code

- **Looks like.** A status appended to a heading while the body says otherwise; a document's line pointer left on a moved
  line; prose that still names the old weights; a count in a document that the file does not hold.
- **Why.** The record was updated where the change was written, not where the same fact is told.
- **Detect (measured).** `scripts/tests/test_record_status.py`, `apps/screener-worker/tests/onboarding_pointers.test.ts`,
  the `*_formulas_doc.py --check` generators; grep the old fact across the repository.
- **Examples.** M805 (a service README still asked for a green CI before an upload the user's rule lets go), M793 (a token label and a comment kept "4 + 3" after the pick became 3 + 2), M503, M508, M722, M723, M737, M748, M711, M729, M549, M586 (B-2), M638; ledger `check/C1207/C1207-A02`,
  `C1207-B03`, `C1207-F08`.

### KS-31 A finding closed with parts open, or work outside the user's decision

- **Looks like.** "84 of 87" counted by id while parts stayed open; an account deletion action entered a plan the user
  never decided; a round's own steps in the wrong order (the release record made before the fixes).
- **Why.** Ids counted instead of parts; an action built because it seemed implied.
- **Detect.** AGENTS.md "Findings and fixes" rules 1-4: count parts, ask the user, enter open parts in the register.
- **Examples.** M544, M535, M638 (A5-1).

## G. What the owner is sent

### KS-32 Review material the owner's viewer cannot use

- **Looks like.** An interactive HTML mockup that cannot be clicked in the owner's viewer (twice on 2026-12-15); a mockup
  whose own CSS draws states the design system does not have (KS-06).
- **Why.** The viewer the owner reads in runs no scripts; the mockup was not built on the design system's style sheets.
- **Detect.** Send a static picture with every mockup (a PNG and a one-page HTML holding only images, no script), made from
  the design system's CSS; run the probe on the mockup before sending it.
- **Examples.** EXEC-TERMINAL-REFINE R2 (2026-12-15: "HTML interaktif yang tidak bisa diklik di penampil user (dua kali)";
  since then a static picture goes with every mockup). No ERRORS entry.
## H. Page load

### KS-33 A first paint that the person's rights then change

- **Looks like.** On opening a page the ticker, panels or buttons of a holder of everything (or of the last account, or a
  fixed default ticker) show while the page loads, and seconds later the page switches to what this person holds: another
  ticker, a panel gone, a pane locked, lock marks and buttons appearing (M821: "Loading MAPI" with the Flow Timeline and
  the Broker activity panel, then BBCA with "Broker data Locked" and no broker panel).
- **Why.** The page paints from its shipped markup, the browser's kept state or a fixed default before it knows the
  principal's rights, and applies the rights only when its data is drawn; a frame reads the session again instead of
  taking the shell's answer, so the rights come later still.
- **Detect (measured).** Open the page in Chromium as a visitor, a Free and a Paid principal (fresh, and with the panel
  folds of another account kept); record every element that depends on the rights (the ticker text, each panel's shown,
  hidden or locked state, the lock marks, the timeframe buttons) from the first paint to the drawn data: none may change
  after it was first painted, and the rights' state is painted within the page's budget of the rights answer. Read the
  requests: one session read per load (the shell's). The Terminal's guard: `apps/edge-bff/tests/test_rights_first_paint_browser.py`
  (a recorder in the frame's document, every animation frame and DOM change from the first painted frame).
- **Examples.** M821 (the Terminal on the live site, 2026-12-17, found by the user). M1007 (the same mechanism with the browser's
  own settings instead of the rights: the folded "Broker activity" label, the Flow Timeline open, no Alert or Layout button, then
  the icon rail, the folded Flow Timeline and the buttons once the chart was drawn; the user, 2026-12-19). Detect it the same way:
  the Terminal's guard records these parts too (`CHROME` in `test_rights_first_paint_browser.py`).
  M1080 (the user, 2026-12-24: the same page again, for what that list did not name: a maximised chart opened with the Flow
  Timeline's empty header, the Alerts panel opened as Broker activity, sample text of the shipped markup): take the states to
  record from the list of kept view keys, never from the parts seen last time. Its fix paints nothing early at all: the page is shown
  once, when it is built from everything kept (`terminal/src/app/firstView.ts`); a screen recording of a reload holds the ring,
  then one picture. The same recording found a word of the class the fix itself had brought: "Loading earlier broker data"
  for a tenth of a second behind a picture that was right without it, now said only after 600 ms (`sayWhenLate`).
- **Code.** M821, `apps/edge-bff/terminal/src/main.ts` `paintRights` (fix `30e36616`): the rights drawn in one step that
  the first paint and the built page share, so the two cannot differ:
  ```ts
  function rightsOf(M: MarketData): Rights {
    return { symbol:M.symbol, bond:!!M.fixedIncome, locked:M.lockedData || [], brokerLater:!!M.later };
  }
  ```

### KS-34 An icon not in the middle of its badge

- **Looks like.** The clock in the round alarm mark of a drawing with an alert sits to the right of the circle's middle
  (M851: 3 px in an 18 px circle); an icon in a selected rail button drawn a little to one side (the shell's Monitor,
  1.4 px). The user, 2026-12-17: "icon jamnya tidak fully center di dalam lingkaran?" and the rule ("apabila icon ada di
  dalam badge, maka harus dipastikan alignment horizontally dan vertically", `UI_TABLES_LAYOUT.md` L8).
- **Why.** A badge that is a `<button>` keeps the browser's own padding (1 px 6 px in Chromium) unless it is reset, so a
  small badge's content box is narrower than its icon and the icon overflows to one side; or the icon's own drawing is off
  its viewBox's middle, so a box that is centred still shows it aside. The box is checked, not what is drawn.
- **Detect (measured).** The probe's `icon-off-centre-in-badge`: for an icon alone in a box of at most 48 px drawn as a
  shape (rounded, with a fill, a border or a shadow), the middle of its drawn shapes (each SVG shape's box on the screen,
  half its stroke around it) against the badge's middle; more than 1 px off on either axis fails. Run it with each state of
  the badge drawn (a selected button, a mark on a chart, an open toast).
- **Examples.** M851 (the Terminal's `.dr-alarm`; the shell's Monitor icon selected).
- **Code.** M851, `apps/edge-bff/terminal/src/styles/terminal.css` (fix `fe9e81e8`): the mark centres its one child and has no padding of its own:
  ```css
  .dr-alarm{width:18px;height:18px;display:grid;place-items:center;padding:0;border-radius:9px;/* ... */}
  ```
- **Picture.** ![KS-34: a 12 px clock 3 px right of its 18 px circle's middle; right: in the middle, padding 0](screenshots/ks34-icon-off-centre-in-badge.png)

### KS-35 An internal code shown where the person reads words

- **Looks like.** The alert dialog's Message field reads "{{ticker}}, {{interval}} Close Crossing 3,440" and its buttons
  "{{close}}" (M850, the user: "di alert box masih ada tulisan {{}}?"); the Alerts page names an alert "Indicator · I63"
  instead of "Alpha · Alpha Stochastic" (M841).
- **Why.** The page shows what the server stores or the code keys on (a template the server fills, a registry id) because
  the form edits that value directly, or because the table that turns the key into words leaves some keys out (the lab
  items of a public build).
- **Detect (measured).** The probe's `template-code-shown`: a `{{name}}` in a text, a field's value or its placeholder. An
  id: read every label a page derives from a registry with the lab items on (the beta's admin) and off, against the
  registry's names.
- **Examples.** M850 (the Terminal's alert dialog), M841 (the Alerts page's names of lab indicators).
- **Code.** M850, `apps/edge-bff/terminal/src/app/alertModel.ts` (fix `fe9e81e8`): the dialog shows the template in words, each
  placeholder its example value or its word; the editor shows each as a chip named in words, and what is sent stays the
  template (`app/alerts.py` `message_of` fills it when the alert fires):
  ```ts
  export const messageWords = (t: string, examples: Partial<Record<Placeholder, string>>): string =>
    messageParts(t).map(x => 'p' in x ? (examples[x.p] || PLACEHOLDER_WORDS[x.p]) : x.text).join('');
  ```
- **Picture.** ![KS-35: a message field with {{ticker}} and a {{close}} button; right: the message in words, Close 4,310](screenshots/ks35-template-code-shown.png)

### KS-36 A layout measured only at the listed widths: control rows that wrap apart and sticky heads that let rows through on a laptop

- **Looks like.** On a 14" laptop at 100% zoom (a width between 1152 and 1536 px) a head's controls wrap wherever the browser
  breaks them: one group alone at the right of a line, the next line starting at the left, half-empty lines (the Radar's
  Candidates head: Met, Table/Cards, search and All stocks on one line at the right, Sort alone on a second, the legend on a
  third); a sticky head grown taller than the room painted behind it, so rows of the list show between its controls and the
  column heads; a bar of title, figures and filters that drops its filters to a right-aligned line of their own (the
  Terminal's Flow Timeline head).
- **Why.** Pages are measured at 1440 and 1152 px and the phone widths, not in between; a flex row with `flex-wrap` and
  `margin-left:auto` groups breaks at whatever width the content meets; a sticky head's covering band is sized for the one
  line of controls it had when it was built.
- **Detect (measured).** Open the page at every width from 1152 to 1536 px in 32 px steps, with 1280 and 1366, at 100% zoom:
  for each control row read how many lines its children occupy and each line's left and right edges against the row's
  content box (every line starts at the same edge, no line holds one group pushed to the far side, a break falls only
  between whole groups); scroll each list under its sticky head and look for any text box of the list inside the band
  between the head's top and the scroll box's top (none). `UI_TABLES_LAYOUT.md` L5 and L9. The probe's kinds for it
  (EXEC-REFINE-17DEC RF22): `control-row-lines-apart` (a wrapping row of controls whose lines start at different edges),
  `control-group-split` (a segmented control, a radio group, a tab list or a labelled control on two lines) and
  `sticky-head-lets-rows-through` (the band from the scroll box's top to a stuck head's bottom changes its pixels while
  the list scrolls under it, read twice at 40 and 80 px past the stick point); `--widths laptop` runs every width above,
  and `--shell` each again as a page inside the shell sees it (the screen less the 56 px rail: M943's "Expand all" and
  Reset broke only at a 1152 px screen, a 1096 px page, which the screen widths alone missed). Not caught yet: a line that
  starts at the row's edge but holds one item alone (Reset alone on a second line, M943), which the page's own check
  measures (open item, EXEC-CHART-PATTERNS). Its pair: `probe/fixture.html` section `ks36`, picture
  `screenshots/ks36-laptop-rows-and-sticky-heads.png`.
- **A page's filter bar is one line on every laptop and desktop.** The user, 2026-12-27, on the Screener's bar whose Reset and Save
  screen stood under More on a laptop: "Ini jangan sampai tumpang tindih atas bawah begini ya", then "Masukkan ini ke slop MD".
  Where a bar has less room, what is in it gives way, in an order that was designed; nothing goes under it: a link that stands
  elsewhere as well, an ornament, the arrows of the lists, a word beside an icon, a count that is told elsewhere, and the words of
  the buttons at its end last (their icon stays then, with a hint; the user: "jadi kaya screenshot terlampir", of the bar with every
  word in it). Two lines, in whole columns, only on a tablet and a phone. **Detect:** the probe's kind
  `filter-bar-on-two-lines` (six controls or more side by side on two lines from 1152 px up; a look, for a bar of many choices may
  be two lines by the user's word); the page's own check counts the lines at each laptop width. Its pair: `probe/fixture.html`
  section `ks36b`. Code: `apps/edge-bff/screener2/src/styles/menus.css` (`.fgr` and the container widths under it).
- **Picture.** ![KS-36: a control row that wraps apart, a group split, a head that lets rows through; and the rule](screenshots/ks36-laptop-rows-and-sticky-heads.png)
  ![KS-36: a filter bar whose last buttons go under the others; and the rule, one line](screenshots/ks36b-filter-bar-on-two-lines.png)
- **Examples.** Found by the user 2026-12-17 (EXEC-REFINE-17DEC RF21: the Radar's Candidates head on a 14" screen, and the
  Terminal's Flow Timeline head); its ERRORS entry is written with the fix. M936 (Sector card heads: `.pctl{margin-left:auto}`
  left the controls alone at the right of a second line; the title now grows into a shared line), M937 (Broker P&L's
  Behaviour and Accumulation controls wider than a phone's bar broke inside; `segfit.ts` narrows, shortens, then scrolls),
  M943 (Pattern Scan: the chart's "Open … in Terminal" and the heatmap's "Expand all" alone at the right of their own line,
  Reset and the Sector select alone on a second line, the Stage group split on a phone; `headrow.ts` keeps a title's button
  on its line and puts the note under them, the selects share a line, the distance selects and Reset are one group).

### KS-37 Text in a font other than Inter

- **Looks like.** A mockup or a page whose text is drawn in the system font (Arial, Helvetica, Segoe UI, DejaVu) because
  Inter was named in the CSS but never loaded: the letters are wider or narrower than on EDGE, figures no longer line up
  as tabular digits, and a layout measured on it differs from the real page.
- **Why.** `font-family: Inter, …` only names the font; a mockup file opened from disk or in a viewer has no `/fonts/`
  to load it from, so the browser falls back without a sign.
- **Detect (measured).** In the browser before any screenshot: `await document.fonts.ready`, then
  `document.fonts.check('12px Inter')` is true and a `FontFace` named Inter has status `loaded`; a mockup embeds
  `apps/edge-bff/static/fonts/inter-latin-wght-normal.woff2` as a data URI (`UI_TABLES_LAYOUT.md` L10).
- **Examples.** Found by the user 2026-12-17 on the static mockups of EXEC-FEATURE-ADD-17DEC FA6 (they named Inter without
  loading it). No ERRORS entry (a mockup, no page shipped).

### KS-38 A build that departs from the mockup the user agreed

- **Looks like.** The built page or window is close to the agreed mockup but not the same: a control drawn with the page's
  own older component (a bordered segment where the mockup has a grey track with the chosen one raised white), a smaller
  or lighter table head, a list item on two lines where the mockup has one, a sentence that wraps where the mockup keeps it
  on one line, a swatch colour the mockup does not show. Each alone looks small; together the page is not the one the user
  approved.
- **Why.** The builder reuses the page's existing components and tokens and checks the build against the rules, not
  against the mockup; a mockup drawn at a width the real page does not give (the EDGE shell's 56 px rail left out) hides
  a wrap until the real page shows it.
- **Detect (measured).** Before the deploy of anything drawn from an agreed mockup (the user 2026-12-17: "Sebelum nanti kau
  deploy, pastikan secara visual dan interaksi yang kamu sudah build 1:1 atau sama dengan mockup yang tadi sudah kita
  agree"): render the mockup and the build at the same screen width, the build inside the shell's frame; put the two
  screenshots side by side; read the computed size, font size, weight, colour, background, border and radius of each
  control both have; open each list and pop in both; run every interaction the mockup's notes list on the build and record
  pass or fail. A difference is fixed, or kept only with the user's decision named.
  The structure first (ERRORS M911): before any control's style, lay the two screenshots over each other and list every
  row, label and block one has and the other has not (a label column, a row, a box, a divider, a field split in two, a link
  drawn as a button); a check that walks a list of controls finds only the controls it lists.
- **The pictures go to the user (the user 2026-12-18: "Sebelum kamu deploy, saya minta screenshot hasil pengecekan
  disandingkan dengan mockup yang tadi sudah kita agree ... terutama ketika user meminta agar apa yang sudah di-build dan
  mockup harus disandingkan 1:1 agar sama visually").** When the user asks that a build and its mockup be the same 1:1,
  the check's side-by-side pictures (each box of the mockup beside the build in the same state, at the same width, open
  lists included) are sent to the user before the deploy question, with the list of what still differs. A report without
  the pictures is not the check. `probe/side_by_side.mjs` lays them out (one picture per box: the mockup at the left, the
  build at the right, the same scale, what is the same and what still differs under them); the page's own script takes the
  shots (the alerts': `verification/terminal_api/alerts/mockup_pairs.mjs`, its notes in `mockup_pairs_notes.json`).
  The reference of each part is the latest mockup the user agreed for it, whether or not it was attached to the request:
  list every agreed mockup of the work first, and read a box another mockup replaced ("menggantikan …", a proposal not
  chosen) in its successor (ERRORS M918: the right Alerts panel laid beside the replaced box 11).
- **Examples.** ERRORS M899 (EXEC-FEATURE-ADD-17DEC FA6 window, EXEC-REFINE-17DEC RF15 tiles); ERRORS M911 (the Terminal's
  alert dialog: its controls changed to the mockup's, its layout left as it was: a label column with controls at the right,
  two source fields, the rows Operator, Drawing and Name, a bordered Add condition, no divider; the user's screenshot); ERRORS M923 (the check
  of M899 compared controls and the first 1,500 characters of text, so a foot note, insets, dividers and pop notes still differed); M1067 (a
  mockup redrew two windows that exist, from memory, instead of mounting the page's own code; the user: "tidak 1:1"); M1142 (two of five
  indicator panes drawn in the engine's cycle colours: the build was compared with the mockup for its numbers and settings, not pane by pane for its colours).

- 2026-12-29, the user, twice about one table ("ini janga lupa LOGO.. WAJIB", then "jangan kau lupa logo"; "untuk broker saya lebih suka pakai versi yang kiri"): the table of a stock's brokers was built with rows of two lines and
  centred heads where the mockup had one line and heads at the right, and its stock had no logo anywhere, for its rows are brokers. The comparison was made by eye for the kind of table, not row by row for each. **Check:** each mockup beside its own
  build at one width: height of a row, the edge a head stands on, every line's weight; and of every answer that names a stock, one logo of it at least (`tests/test_ai_screener_browser.py` `one_line_each`).

### KS-39 A cost or resource setting trusted without a measurement of its outcome

- **Looks like.** A service set to sleep when idle that never sleeps; the application's log shows no request, so it looks
  idle, while its memory stays held for days.
- **Why.** The setting is checked by its cause (the worker stops its own polling, nobody calls it) and not by its outcome
  (the platform put it to sleep); the log leaves out the requests that keep it awake (health and readiness probes).
- **Detect (measured).** For every service with `sleepApplication: true` in `.railway/railway.ts`, the platform's memory
  metric has gaps (asleep) over a quiet night; where it has none, its network flows name what reached it.
- **Examples.** M940 (screener-worker awake 16-18 Dec; the same finding as M925, which another session classed KS-27: a request every 30 s from the Railway host's own gateway, not in the
  worker's log); M1715 (edge-bff at 870 MB two days after its start: each scheduled scan parsed in the server left about 200 MB; read its memory by the minute beside its schedule); M2077 (0.2 s measured on a disk of its own, 14 s on a volume over a network: count the pieces a question reads, and measure it where it runs); M1122 (deploys of the beta started the sleeping workers: the old edge-bff closed connections it had kept to them).

### KS-40 Columns with uneven gaps, or a head that does not stand on its figures' edge

- **Looks like.** In one table some columns stand 14 px apart and others 80 px: a wide empty strip beside two columns that
  almost touch, so the eye does not follow a row; a head starts left over figures that end right, or ends 3 px beside them;
  a figure and the text column after it read as one ("+Rp 8.7BOpposite").
- **Why.** The widths are written by hand, or shared out as percentages of the box, while the content of each column has its
  own width; the room left over goes into one column instead of the gaps; a head carries the room of its sort mark, so its
  text is pushed off the edge its figures share. A mockup made with a few made-up rows hides it, the real figures show it.
- **Detect (measured).** From the rows as drawn: per pair of neighbouring columns the median empty room between one cell's
  content and the next one's; the largest and the smallest gap differ by at most 1.5 px where the table has the room
  (`UI_TABLES_LAYOUT.md` T1; `shared/table-fit.ts` `gapSpread`), and where it has not, the narrowest gap still reads (6 px or
  more). The head's text, without its sort mark and its ⓘ, ends (figures) or starts (texts) on the edge its cells share,
  within 1 px. Measured again after a sort by three columns and after a scroll: the widths come from every row of the list,
  not from the rows drawn when they were measured. The probe's kinds: `column-gaps-uneven` (a fact to judge: a gap more than
  24 px wider than another), `head-off-its-figures` (more than 2 px off).
- **Code.** Before: `<col style="width:18%">` per column, `.ar{margin-left:3px}` for the mark in the flow. After: the
  columns measured, the room left over shared by `gapSpread(widths, medians, left, room, …)`; the mark in a zero-width box
  inside the cell's padding, so the head's text keeps the figures' edge. Since UD540 A (2026-12-24) one call for a table of any
  mix of sides: `evenTable(table, width, { sides })`. Two traps it answers: the widest text of a column and the widest text of
  the next one stand in different rows, so the room they need together is asked per row (`roomsOf`); two tables with the same
  columns one under the other are measured as one, or their columns do not line up.
- **Picture.** ![KS-40: uneven gaps and a head off its figures; and the rule](screenshots/ks40-uneven-columns.png)
- **Examples.** The first mockup of the Leaderboard's Nego + Cash tables (EXEC-REFINE-23DEC D18, the user 2026-12-23: "Cuma
  perlu dipastikan aja alignment, jarak antara kolom harus rapi… Masukkan ini ke slot MD juga nanti"); M1017 (the page's
  tables before the fix, and the Pattern Scan's heads 3 px beside their figures); M1669 (a column of icons: the left menu's
  pages 34 px apart, the group under them 40, on a window too short for both); M1067 (the Screener mockup's results
  table left `width:100%` with automatic layout: a wide strip after Stock).

### KS-41 A window opened from an object that forgets the object

- **Looks like.** "Add alert on Buy VWAP · Rolling" opens a box whose lists hold every other indicator on the chart, whose
  first condition is not the one a person wants from that line, and which asks for the band numbers that are already set on
  the chart ("ini mabok, karena artinya user mesti inget spek bands indikator").
- **Why.** The opener passes one id and the window falls back to its general defaults: the lists are built from the whole
  page, the first choice is one for every object, and a setting known only to the drawing never reaches the window.
- **Detect (measured).** For each kind of object the window can be opened from: open it there and read its first choices, its
  lists and its numbers. The lists hold that object and what it is compared with; the first choice makes sense for it (a
  price against a price line); every number the object already has is filled in, says where it comes from, and follows it.
  Opened from a neutral place (a toolbar button) the lists are complete. `verification/terminal_api/alerts/from_indicator_check.mjs` does it for 29 indicators.
- **Examples.** M1035 (the Terminal's alert box, found by the user 2026-12-24).

### KS-42 Colours of a set that cannot be told apart, or that belong to a place

- **Looks like.** Five brokers in five browns, five more in five greys: the legend names them, the chart does not ("warnanya
  benar-benar sulit untuk dibaca. Across broker"). Or the same broker is yellow this month and brown the next.
- **Why.** The set was chosen by eye as steps of one hue, drawn half transparent, and given out by index (`COLORS[j]`), so the
  colour says "third in the list".
- **Detect (measured).** Every pair of the set at the largest number shown by default, in OKLab times 100: 15 or more, 8 or
  more as a red-blind and a green-blind eye sees it, and 10 or more from the colours that mean something else on the same
  chart (the candles' green and red). Then change the period, the sort and the count: each thing keeps its colour. The probe
  cannot do it: it does not know which colours are one set. `apps/edge-bff/terminal/tests/data/loaders_views.test.ts` ("the
  brokers' colours") is the pattern to copy.
- **Fix.** Hue first, light and dark second; the colour held by the thing (`data/brokerColors.ts`); what only says more or less,
  bought or sold, takes that meaning's own colour, not the thing's.
- **Examples.** M1196 (Loaders, found by the user 2026-12-26).

### KS-43 Two lines drawn as one thick line

- **Looks like.** One line of a table is twice as thick as the others: under its last row, where a bar of buttons or a foot begins, or under its head once the list is scrolled ("yang 1 itu bordernya lebih tebal dari yang lain", the user 2026-12-28).
- **Why.** Two neighbours each draw the line between them: the last row its own foot line and the bar its top line; a sticky head its foot line and the row that stops under it its own. Between two rows of a table with collapsed borders they fall together, so only the ends show it. A rule of the design system (`td{border-bottom}`) under a page's own
  (`td{border-top}`) does it as well.
- **Detect (measured).** From the pixels, not from the boxes: a collapsed border lies half outside its cell and is drawn on whole pixels. A run of 2 or 3 pixel rows in the colour of the page's one-pixel lines, 60 px or longer, that no element draws alone. At the top and at the end of every scrolling list, at one device pixel. The probe's kind:
  `two-lines-as-one` (`slop_probe.mjs` `thickLines`).
- **Code.**
  ```css
  /* before */ td{border-bottom:1px solid var(--border)}   .foot{border-top:1px solid var(--border)}
  /* after  */ .foot{position:relative;box-shadow:0 -1px 0 var(--surface),0 -2px 0 var(--border)}   /* covers the last row's own line wherever between two pixels it falls;
                                                                                                    a sticky head: 0 1px 0 surface, 0 2px 0 border */
  ```
- **Picture.** ![KS-43: a last row's line on the line of the bar under it; right: one line](screenshots/ks43-two-lines-as-one.png)
- **Examples.** M1550 (the AI Screener's answers and its window of all stocks; Corporate Actions, Pattern Scan on a phone and the Leaderboard found by the probe the same day); M1572 (a row nobody sees, `visibility:collapse`, draws its line all the same where borders collapse: give its cells `border:0`).

### KS-44 A part of what was asked is dropped, or read narrower, and the answer does not say so

- **Looks like.** "RSI below 30 in the last 5 days" answered for today; "net buying of broker YP" answered with the foreigners'; "higher high on 1h, stochastic below 40" with the stochastic on daily candles ("Ini tadi stokastiknya di AI pakai time frame daily instead of 1 jam", the user 2026-12-28).
- **Why.** The reader of a form (a page's request, a model's answer, a tool's input) takes the fields it knows a use for and leaves the others without a word; or a rule about what words mean is written by its author from one case.
- **Detect (measured).** Without knowing the question: write each field on each kind of thing it can stand on, and compare the request with and without it. The same request and no refusal is this class (`apps/screener-table/tests/said.test.ts` "every field of a condition, on every filter there is, is used or refused"). A rule of words is tried on
  the user's own sentences.
- **Code.**
  ```ts
  /* before */ n: f.st ? 1 : c.within ?? 5                                   // a time said of a state is lost
  /* after  */ if (!uses(f, 'within') && given(c.within)) refuse(...)        // used, or refused with the way out
  ```
- **Examples.** M1555 (146 numbers, 66 lines, 39 states, 34 patterns; a broker on 187 filters), M1556, M1559 (one setting named twice), M1567 (ten days asked, one looked at).

### KS-45 Silence taken for "all is well": an old value read as now, a notice written down as sent, a state that says "on" while nobody works

- **Looks like.** An alert "Active" while its prices stopped an hour ago; one that fires on yesterday's close because Redis still answers; a candle closed by the clock while its feed was away; "sent" beside a notification no browser showed; an engine that starts again every minute and is called healthy.
- **Why.** The code asks whether an answer came, not how old it is or whether it arrived; the state shown is the wish (it is switched on) and not the work (it was read).
- **Detect (measured).** Stop each source while the thing runs (its writer, not only its server), wait past its rhythm, and read what the page, the log and the watcher say. A page that says the same as before is this class. For a notice: refuse the browser's permission, end the mail or Telegram unsent, and read the log.
- **Code.**
  ```ts
  /* before */ const last = await redis.read(key);                           // answers for hours after its writer died
  /* after  */ const heard = await heardOf(redis, key, field, now);          // now - heard > two rhythms: not the present, and it is said
  ```
- **Examples.** M1899 (two engines read one coin, the living one's candle was taken for both: a state belongs to the source, not to what it is about), M1897 (candles alive, futures figures dead, "Live"), M1902 ("linked" beside messages that never came), M1928 (a price told five minutes after it stood: compare the moment, not the value alone), M1848 (a breakout read two sources and followed one: with the futures figures standing still it never saw the price cross its level; each source of a pane is moved alone), M1836, M1837 (an alert whose data came a day late, or whose firing was only written down, stayed silent for good), M1762 (360 firings on a frozen price), M1767, M1783, M1774, M1779.

### KS-46 Decoration that says nothing: a look that reads as made by an AI

- **Looks like.** A card with a coloured strip along its top or its left that follows the rounded corners; three cards of one width with the same parts in the same places; a grey pill around a plain name; every figure in bold; a footer that fills a gap with what is known already.
- **Why.** Asked for a card, a model reaches for what most cards on the web have. Each part is harmless; together they look like every other page, and the reader doubts the figures with them.
- **Detect (measured).** For each coloured line, fill, pill and weight of a new part: take it away and ask what the reader no longer knows. Nothing: it goes. In the sheet: a side of a box with a line of its own (`border-top: 3px`, `inset 0 3px 0`) whose colour a word inside already says.
- **Code.**
  ```css
  /* before */ .card.buyers { box-shadow: inset 0 3px 0 var(--up); }        /* the strip says what the name says */
  /* after  */ .card.buyers .name { color: var(--green); }                  /* the colour stands on the word, as in the list */
  ```
- **Not this class.** A mark that is the only sign of a state (the ink bar of a selected row or tab).
- **Examples.** M2098 (the figures over the list of Flow recap, mockup v6; the user: "strip hijau dan merahnya terlalu terlihat AI made").

## Index

Every ERRORS_AND_SOLUTIONS.md entry found or confirmed by a checker, with its classes. "Found or confirmed by a checker"
is what `scripts/tests/test_known_slop.py` reads: a row of `verification/records/recheck_ledger.json` with a run names the
entry, or the entry's heading names a check round, a re-check, a checker, an auditor, a test-out or a checker's run id
(agents_…, wf_…, CHK…, SECTOR-QA-…, C1207, ca-check). One row per entry; an entry that holds many findings has every class
they show. A new such entry adds its row here, in id order, in the same task (README.md).

### ERRORS entries

| ERRORS | What | Classes |
|---|---|---|
| M289 | EXEC-MU-RUNTIME: terminal-api got a Railway healthcheck without `PORT` while its port is fixed | KS-27 |
| M308 | Pencarian web selalu gagal: web-governor memakai kunci OpenRouter lama dari deploy 2026-10-18 | KS-27 |
| M311 | Terminal Broker panel: the second render stopped at "Cannot read properties of null (reading 'closest')" | KS-12 |
| M328 | RVOL shows two settings its calculation does not read (open) | KS-21 |
| M408 | UI audit 2026-11-08: 27 frontend defects found by five auditors | KS-04, KS-05, KS-08, KS-10 |
| M417 | Screener smoke run did not start since 2026-11-08 (a quote in a step name); five steps fail once it runs | KS-29 |
| M450 | Broker prices as traded beside prices adjusted for a split or a rights issue (the Terminal's Broker Inventory window; open) | KS-19 |
| M471 | Every EDGE front-end reads any 403 as a CSRF or session failure | KS-26 |
| M473 | Sign-out leaves account data in browser storage | KS-12 |
| M477 | EXEC-MU-ACCOUNTS Phase 0: findings of the independent checkers C1 and C2 | KS-12, KS-23, KS-25, KS-26, KS-27 |
| M478 | EXEC-MU-ACCOUNTS Phase 1: findings of the independent checkers C1 and C2 | KS-12, KS-25, KS-28 |
| M480 | EXEC-MU-ACCOUNTS Phase 2: findings of the independent checkers C1-C3 | KS-22, KS-24, KS-26, KS-27 |
| M481 | EXEC-MU-ACCOUNTS Phase 3a: findings of the independent checkers C1-C3 | KS-24, KS-26, KS-30 |
| M482 | EXEC-MU-ACCOUNTS Phase 3b: findings of the independent checkers C1-C3 | KS-20, KS-24, KS-29 |
| M483 | EDGE relayed terminal-api's own answers as they were: its 401 read as a sign-out, its 429 had no wait, its JSO… | KS-26 |
| M484 | Refusals reached the person as codes or fixed sentences: the Monitor showed `CAPABILITY_REQUIRED`, the workers… | KS-26 |
| M485 | One plan-limit concept answered with different codes and numbers: caps 422, the queue 429, `PLAN_EXPIRED` neve… | KS-23, KS-26 |
| M486 | Entitlement values broke their wire or their readers: catalog values out of terminal-api's range, no proof the… | KS-22, KS-27 |
| M487 | Under Phase 3c the free plan's Terminal drew nothing, not even BBCA | KS-14 |
| M488 | Gates placed on one path while the same values reach the person by another: a seeded capability no route reads… | KS-24 |
| M489 | The account preference store served and stored a tab's saved items without that tab's capability | KS-24 |
| M490 | Browser state did not follow a change of plan or of user: cached paints of an earlier plan, a shell that never… | KS-12, KS-20 |
| M491 | Two websites on one database: each site's loops and start-up judged the other's rows by their own switch, code… | KS-27 |
| M492 | Background loops: readiness read once at start, maintenance sharing a try and a transaction with the queue, lo… | KS-27 |
| M493 | Operational tables without purge or index: outbox rows naming an address kept for ever, its hot reads scanning… | KS-28 |
| M494 | Authentication limits keyed or counted wrongly: answers that told whether an account exists, limits anyone cou… | KS-25 |
| M495 | Password work: verifiers below OWASP's cost, and every password check on the thread pool all database calls sh… | KS-25 |
| M496 | Credential state replaced or confirmed against a value read earlier: re-enrolment dropped the confirmed factor… | KS-25 |
| M497 | Registration and sign-in input rules: a fresh cookie orphaned the browser's registration, two bounds for one e… | KS-22, KS-25 |
| M498 | Service identities and credentials: a reserved owner key accepted for `EDGE_OWNER`, the main Orc key kept on o… | KS-27 |
| M499 | Browser security headers and account pages: inline scripts in the shell's policy, no form-action, no HSTS, coo… | KS-28 |
| M500 | Personal data reaching places no record named: exception text with names in the log, every visitor's address s… | KS-28 |
| M501 | Database guards and history: column privileges passed every grant guard, a user deletion rewrote audit rows, c… | KS-28, KS-29 |
| M502 | Tests and CI that did not hold what they claimed: suites wired into no workflow, walks scoped by hand, members… | KS-29 |
| M503 | Records that contradicted the code, the decisions or themselves | KS-30 |
| M504 | 3c check, the Terminal relay: refusals before identification judged as a version mix, cut refusals shown as br… | KS-26 |
| M505 | 3c check, two sites on one database: the live admin capped and sharing the beta's owner row, a shared worker s… | KS-27 |
| M506 | 3c check, visitors without an account: a client-written forwarded line chose the visitor key, a visitor read t… | KS-12, KS-24, KS-25, KS-26 |
| M507 | 3c check, account flows: a stranger could close both the sign-in and its way back, the unlock missed an accoun… | KS-25 |
| M508 | 3c check, records, CI and migrations: a contract row left "to build", rollback floors missing, a lock test in… | KS-29, KS-30 |
| M509 | CI: edge-bff's suite never ran in GitHub after the fix round, because the runner's OS moved past the pinned Pl… | KS-29 |
| M510 | edge-bff's browser tests fail on GitHub's runner, a different few each run, while every local run passes them | KS-29 |
| M512 | The client address was Railway's edge node: every visitor would have been one client | KS-19, KS-25 |
| M513 | The live checker before the switch-on: 11 findings confirmed, none refuted | KS-26, KS-27 |
| M515 | The live checker after the switch-on: 2 medium findings confirmed and fixed, the lows fixed or put to the user | KS-14, KS-25, KS-29 |
| M517 | A stranger who knows an account's login or address could spend the owner's allowances: the lock, the code emai… | KS-25 |
| M518 | 3e's ultracode checker: a locked asset still asked for, a raised plan's preferences lost, a dead broker button… | KS-12, KS-24 |
| M519 | With both ways of the second factor locked, the MFA page offered the authenticator code again | KS-25, KS-29 |
| M520 | The Screener catalog sent the admin-only Flow versions to every principal with the Screener | KS-24 |
| M521 | The Screener worker named the admin-only Flow versions' parameters to sessions without the right | KS-24 |
| M522 | On the live site the admin and an account without screener.preset could share one copy of the Screener catalog | KS-20, KS-24 |
| M523 | 3f's ultracode checker: the Web Worker files unfiltered, the comparison lag outside the filter, CI blind to mo… | KS-24, KS-29 |
| M524 | The Screener worker's rights check overflowed the stack on a deeply nested request: 500 instead of 422 | KS-22 |
| M525 | The image built the Backtest page without terminal/tsconfig.json, so the page it ships was not the page CI tes… | KS-29 |
| M526 | Saved screens kept a validation made under a wider context when only the rights differed; the live site lists… | KS-20, KS-27 |
| M527 | The free plan's `<tab>.example` grants did nothing and a visitor met locked pages: the example mode was not bu… | KS-18, KS-24 |
| M532 | An account without chart drawings is told "Chart drawings is not part of your EDGE plan" as soon as it opens t… | KS-26 |
| M534 | The two-user route walk watched only the rows kept by an owner key: an account's rows kept by its user id (its… | KS-29 |
| M535 | An account deletion action entered the Phase 4 plan although the user never decided that one is offered | KS-31 |
| M536 | The Phase 4 checker's 18 confirmed findings: an admin page acting with no known actor, a sign-in through the a… | KS-25 |
| M541 | CI edge-bff: the admin sign-in test from /backtest counts the backtest page's 404 | KS-29 |
| M544 | Verified checker findings left unsolved when the work moved to the next phase | KS-31 |
| M545 | The OpenRouter key expired on 2026-11-22: the beta's AI and the web governor refused since 03:55 UTC, and nobo… | KS-27 |
| M546 | A flaky admin-page browser test: `/backtest-app/` answered 404 in about half the runs | KS-29 |
| M549 | The test-out of items 1-3 of 2026-11-23: the guide, the lab lift and the registration window | KS-29, KS-30 |
| M552 | The check of steps 2-3 (preview, lab Flow): 20 findings, 18 fixed, 2 asked or carried | KS-24, KS-29 |
| M558 | Checker round of the lab Pine indicators before their beta release: 60 findings, two fix rounds | KS-04, KS-10, KS-11, KS-13, KS-23, KS-29, KS-30 |
| M564 | The Terminal's EMA lost its saved colour, width and offset on every load and every timeframe switch | KS-20 |
| M565 | Statistics: "<polyline> attribute points: Expected number, "0.0,NaN …"" when IHSG has no close on the chart | KS-14 |
| M566 | Re-check round 2 of the price-distortion release: a trade's flags on the run calendar's bar, a badge on rights… | KS-16, KS-23 |
| M567 | An events file was not republished when a corporate action's content changed without a new row, date or load t… | KS-20 |
| M568 | Re-check round 3 of the price-distortion release: effective windows measured on a sample of the split sizes an… | KS-07, KS-29, KS-30 |
| M574 | A page checker printed the value of `BACKTEST_WORKER_KEY` to its tool output while reading the owner's login | KS-28 |
| M575 | Sector Analysis check 1: 52 findings of five page checkers on the beta | KS-01, KS-04, KS-05, KS-11, KS-21, KS-23 |
| M576 | Sector Analysis check 2: 27 findings of five checkers on the visual round 2 | KS-04, KS-06, KS-07, KS-08, KS-21 |
| M578 | The limits left by check 2, UD80, UD81, and the agent's own quick check of the 21 fixes | KS-01, KS-07, KS-08 |
| M580 | Check 3: 31 findings of five checkers on EXEC-RADAR-VIEW and Sector V11-V13 | KS-01, KS-04, KS-05, KS-06, KS-08, KS-10, KS-21, KS-29 |
| M586 | Check ca-check1 of the Corporate Actions page: 51 findings of four checkers (visual, interactions, data integr… | KS-04, KS-15, KS-19, KS-21, KS-30 |
| M617 | Broker basis: a split whose broker lots changed basis more than 21 days before its ex date was read as "same"… | KS-19 |
| M618 | Leaderboard: the sp-net/sp-cons window chart drew the window group's series on the page group's dates | KS-16 |
| M619 | Leaderboard: the expand-window tables drew only the first ~31 rows below about 900 px; scrolling showed an emp… | KS-05, KS-13 |
| M620 | Edge-bff re-parsed and re-gzipped every private worker answer on its event loop (Leaderboard groups, Broker P&… | KS-13 |
| M634 | UD185 right panel Institutional vs Retail: a view after the last broker date broke the window, and five smalle… | KS-14 |
| M635 | UD185 FL34 STD band and the Flow number fields: Enter stopped applying, a decimal comma read ten times larger,… | KS-22, KS-24 |
| M636 | UD185 FL57 Group Activity Bubbles (lab): its legend read lots as a return, an off-by-one in Relative, a bubble… | KS-15, KS-16, KS-21, KS-24 |
| M637 | UD186 reference lines: the contrast did nothing over FL34's STD band, a renamed line kept its old label, and s… | KS-11, KS-24 |
| M638 | Check round CHK1210 A5: the release record not made again after the fixes, the section rebuilt its controls on… | KS-13, KS-30, KS-31 |
| M668 | A split the source applies late is written over the last sessions only: two scales in one price history (PRDA 2026-12-18, pulled again 2026-12-24; the intraday guard open) | KS-19 |
| M684 | Sector Analysis initial check SECTOR-QA-20261214: 101 findings, how they were sorted | KS-01, KS-03, KS-08, KS-10, KS-11, KS-21 |
| M685 | Sector Analysis (K1): a window's tables kept the old zoom's sessions after the chart changed its subject | KS-11 |
| M686 | Sector Analysis (K2): a click on a window scatter did nothing after a zoom | KS-11 |
| M687 | Sector Analysis (K3): the right table's head squeezed | KS-01 |
| M688 | Sector Analysis (K4): expand windows on resize and at middle widths | KS-04, KS-05 |
| M689 | Sector Analysis (K5): the keyboard focus dropped to the page | KS-10 |
| M690 | Sector Analysis (K6): labels over dots, tiles and axis chips | KS-08 |
| M691 | Sector Analysis (K7): the windows did not say that a sector's return is a weighted basket, nor which weights | KS-21 |
| M692 | Sector Analysis (K9): window lists cut their last visible row | KS-03 |
| M693 | Sector Analysis (K10): window subtitles not cut on phones | KS-01 |
| M694 | Sector Analysis (K11): matrix headers cut | KS-01 |
| M695 | Sector Analysis (K12): Breadth windows | KS-16, KS-23 |
| M696 | Sector Analysis (K13): a selection or a choice rebuilt whole cards; the Breadth tab redrew 957 rows on every c… | KS-10, KS-13 |
| M697 | Sector Analysis (K14): "Reset zoom" covered quadrant names and labels | KS-08 |
| M698 | Sector Analysis (K15): a card changed its height while the viewer zoomed, pointed or picked | KS-09 |
| M699 | Sector Analysis (SECTOR-QA-20261214, K16): small defects of the expand windows and cards, one by one | KS-01, KS-07, KS-08, KS-11, KS-21, KS-23 |
| M709 | Screener: a percent level (I65's band, SMA x (1 +- %)) is not a "price level" for the close-vs-level forms | KS-22 |
| M710 | Alpha Stochastic: a flat price read as WT1 about -68 ("Currently Oversold") from rounding | KS-15 |
| M711 | CI red on the session branch `8f716711` (screener-worker job): a line pointer of SCREENER_ONBOARDING.md after… | KS-30 |
| M713 | Alpha SMI Multitimeframe: the SMI stayed 0 on bars that lost their high, low or close | KS-14 |
| M714 | CI red on the session branch `dfb0d589` (Backtest look-ahead gate, job screener-and-backtest-page): the Screen… | KS-13 |
| M716 | The Backtest tripwire has no approval path for a Screener core change, so every such change fails it and sessi… | KS-29 |
| M717 | The publisher's stamps fingerprinted a database function by its own body only, so a change inside a function i… | KS-20 |
| M718 | screener-worker: a rebuild with the same snapshot id retired the snapshot in use, so every Screener run answer… | KS-20 |
| M719 | screener-worker: an invalid optional file (the market-cap file) stalled the refresh instead of being left out | KS-14 |
| M720 | Screener market cap: the Min and Max fields could disagree with the range applied | KS-22 |
| M721 | Screener market cap: a filter bound under 0.01T read "0.00T" and the compact numbers kept the unit of the unro… | KS-15 |
| M722 | Documents and catalog texts still named the traded-value weights, and the premise that DOSS has no TradingView… | KS-30 |
| M723 | The Overview map draws 808 of the 820 stocks that have a size: a stock without a Feature 01 row that day has n… | KS-30 |
| M724 | Market cap history: a wrong share-count period of 10-50 % (and exactly 50 %) between agreeing neighbours was k… | KS-19 |
| M725 | One malformed TradingView value would stop the whole daily price run: `attach_market_values` guarded the fetch… | KS-14, KS-22 |
| M726 | The CI coverage guard counted `market-python-sandbox` as run while CI ran 2 of its 60 test files | KS-29 |
| M727 | Sector Pair matrix window at 390 px: the pair list's last visible row is cut by 4 px | KS-03 |
| M728 | The Screener's main smoke (`tests/smoke/smoke.mjs`) fails 11 of its steps on the branch and on its base alike,… | KS-29 |
| M729 | CI red on main `b65aada9` (job screener-worker): two SCREENER_ONBOARDING.md line pointers did not follow the S… | KS-30 |
| M730 | Screener: a universe metric filter that reads Alpha SMI Multitimeframe on an intraday timeframe filtered out e… | KS-22, KS-24 |
| M731 | Screener and Terminal: on an intraday chart or screen, a stock without its last bars of a session made a highe… | KS-18 |
| M732 | Terminal: the reference lines of an indicator disappeared when its first line was hidden or empty (Alpha SMI M… | KS-14 |
| M733 | Alpha Stochastic: a flat price with decimals read WT1 ±66.67 ("Oversold") | KS-15 |
| M734 | Alpha ports compared floats exactly where Pine compares with a tolerance: SMI (I64, I67) and ATR Score (I66) o… | KS-15, KS-17 |
| M735 | Alpha SMI (I67, I64): the K-1 bars after a bar without its high or low read SMI 0 instead of no value | KS-14 |
| M736 | `probeMtf` returned the stand-in times made at a shorter length when its dates array grew in place | KS-20 |
| M737 | SCREENER_ONBOARDING.md: pointers without a symbol kept their line numbers while the code moved under them | KS-30 |
| M741 | Released indicators read rounding residue on a flat price with decimals, and the released Pine ports compared… | KS-15, KS-17 |
| M742 | Screener: a daily test whose indicator reads an intraday frame cut to its newest bars counted only what the fr… | KS-16, KS-21 |
| M743 | Screener: the SMI window of Alpha SMI Multitimeframe cost O(N·n) in `k_length`, so the registry check in CI gr… | KS-13 |
| M744 | Alpha KAMA (I58): ENTER LONG and SHORT were missing for 13 bars after the KAMA had a hole, where TradingView's… | KS-14, KS-17 |
| M745 | Alpha Volatile (I54): the rolling decile started 10 bars after TradingView's | KS-17 |
| M746 | The Pine ports compared the script's built-in crossovers with Pine's float tolerance, where TradingView's ta.c… | KS-17 |
| M747 | Terminal: the guides of an indicator disappeared when none of its lines was shown with values (RSI with its li… | KS-14, KS-24 |
| M748 | SCREENER_ONBOARDING.md: the pointer test passed a pointer without a symbol, and a symbol found only in a comme… | KS-29, KS-30 |
| M749 | Screener worker: a series of Alpha SMI Multitimeframe kept its old value after an intraday file was republishe… | KS-20 |
| M757 | Typed broker lists: the Backtest worker refused every one; the Screener accepted unknown brokers | KS-22, KS-23 |
| M758 | Terminal: a maximised pane held by its index | KS-11 |
| M759 | Terminal multi-chart Sync Crosshair: leaving a chart left the others' crosshair; the Arrow cursor got a line b… | KS-11, KS-23 |
| M760 | Terminal pops placed once or never: By type and box A's add list ran off the screen | KS-04, KS-07 |
| M761 | Terminal on a phone: the Flow filters past the screen, a dialog taller than the screen | KS-01, KS-04 |
| M762 | Terminal live label: tick labels over the box, a row read as a second box | KS-08 |
| M763 | Terminal settings dialog: changes after FL23's or FL52's first pick were lost | KS-11 |
| M764 | FL57: the title named an investor type a typed chosen list ignores (TEMPORARY rule copy) | KS-21, KS-23 |
| M765 | FL23/FL52: a saved group list drew beside the rule's auto-added brokers | KS-23 |
| M766 | Backtest: a typed broker list in a 96 px text field, its problem not shown | KS-01, KS-22 |
| M767 | Terminal multi-chart cells: the legend cut hard at a cell's edge and the fold chevron over a narrow axis's top… | KS-01, KS-08 |
| M768 | box A, the By type control and the Screener picker: look, words and keys apart from the Terminal and the desig… | KS-01, KS-06, KS-07, KS-10 |
| M782 | the shared Brokers window's search field showed the grey keyboard focus ring (Broker P&L, Leaderboard) | KS-06 |
| M783 | design system signal matrix: column heads drawn over each other at 390 and 360 px | KS-01, KS-08 |
| M784 | Leaderboard rank chart: Shift + wheel zoomed instead of moving along the ranks | KS-07, KS-24 |
| M785 | Sector Analysis card scatters: an extra coloured ring, halo and bold name under the selected ink dot | KS-06, KS-29 |
| M786 | Terminal Broker inventory: removing a broker gave the next broker its colour | KS-11 |
| M787 | Terminal: the FL51/FL52 indicator boxes drawn over the floating windows | KS-08 |
| M788 | Terminal on a phone: the chart's legend line ran past the screen | KS-01, KS-04 |
| M789 | Terminal at 360 × 740: the Flow Timeline's legend cut by the page's frame | KS-04 |
| M790 | Terminal: blue keyboard focus rings on the chart's Reset zoom and the Auto-pick marks | KS-06 |
| M791 | FL19 and FL20: the legend's "Top 3 hold no net position" note never showed | KS-14 |
| M792 | Terminal: the right axis widened by rupiah written in full below Rp 1B (two rupiah formatters) | KS-07, KS-23 |
| M793 | Terminal: a growing broker list's token read "Auto: 4 movers + 3 net sellers" while the code picks 3 + 2 | KS-21, KS-30 |
| M794 | Screener smoke `f4_timeframes.mjs`: a card sometimes offers no timeframe after the base moves to 15m | KS-29 |
| M795 | Backtest look-ahead gate: a number shown only with another parameter's choice was varied with that choice off | KS-29 |
| M796 | Backtest page: a Flow indicator's capped baseline shown on the card but not sent, so the run computes another number | KS-21, KS-23 (premise found false 2026-12-16; the defect is M809) |
| M799 | Screener: the Flow parameters' multi-select drew the browser's blue checkbox | KS-06, KS-29 |
| M800 | Backtest page: Reference line conditions of FL08, FL21 and FL37 "not offered", judged by the Screener's 60-session window | KS-21, KS-24 |
| M801 | KNOWN SLOP probe: text a box does not draw counted as visible | KS-29 |
| M802 | Terminal right panel at 280 px: a Broker inventory chip's value cut, Auto-pick past the panel, section hints ending in "…" | KS-01, KS-04 |
| M803 | Leaderboard and Broker P&L windows: tables cut their last row at the box's foot | KS-03 |
| M804 | `shared/table-fit.ts` counted one row too few and left a sliver of the next row | KS-03, KS-15 |
| M805 | A backtest-worker upload waited for CI, against the user's rule that no deploy waits for CI | KS-30 |
| M806 | The terminal logins' script would refuse the publisher's login once the EDGE algo migration grants it its refresher role | KS-24 |
| M807 | Terminal: a pane indicator's open "Filters" button had a blue border on a phone | KS-06 |
| M808 | Terminal colour list: the keyboard focus on the selected swatch was not seen | KS-06 |
| M809 | Backtest page: a Flow card showed a baseline of 250 while its run computed 59 | KS-21, KS-23, KS-29 |
| M821 | Terminal: "Loading MAPI" with the Flow Timeline and the Broker activity panel, then BBCA with broker data locked | KS-33, KS-12 |
| M825 | EDGE algo page: legend over the lines, two lists open, legend and Members window not following the view, cut subtitle, name parted from its value, blank under a short tab, grey line with nothing drawn, gated pick named | KS-01, KS-02, KS-08, KS-09, KS-11, KS-21 |
| M826 | EDGE algo: a +22,418 % return from a right issue's wrong terms and a price glitch entered the correlations | KS-19, KS-22 |
| M827 | EDGE algo records: catalog NULL rules, a hysteresis test on the wrong predecessor, stale header sizes | KS-29, KS-30 |
| M828 | EDGE algo rule questions: A6 marks half the falls not a third, old broker data out of balance, marks without a chosen pick | KS-19, KS-30 |
| M829 | Terminal: the history note and the hourly badge drawn over each other at the chart's top right | KS-08, KS-24 |
| M830 | Terminal on a phone: the intraday note over the time axis's labels | KS-08, KS-04 |
| M835 | Chart pattern engine, first build: a state on the catch-up clock hid a change, a rule applied at one moment of a pattern's life, a causality check that compared only the fields its author named | KS-18, KS-24, KS-29 |
| M836 | Chart pattern engine before the final test: a validator listing keys by hand, a length limit counted from another bar, an anchor with another point's knownAt, a mark's rule not applied to the next family, a tie-break that read a name | KS-18, KS-22, KS-23, KS-24 |
| M841 | The Alerts page names an alert on a lab indicator by its id, under the wrong kind, on the beta | KS-35 |
| M850 | The alert dialog shows the message's template codes ({{ticker}}) instead of words | KS-35 |
| M851 | The alarm mark's clock sits 3 px right of its circle's middle | KS-34 |
| M853 | Sector Analysis window trees and pair matrix could not be sorted | KS-24 |
| M854 | Market Overview: the Market map picker offered no sector | KS-24 |
| M855 | Leaderboard tiles and window table heads of their own beside the design system's | KS-23 |
| M856 | Sector Analysis: a grey band on the chosen column read as a sort box | KS-06 |
| M857 | Leaderboard: a sort note on its own line beside an empty slot | KS-02 |
| M858 | Dark theme: the selected button of a segmented control could not be seen on most pages | KS-06, KS-23 |
| M859 | Sector colours followed position or order, not the sector; picked stocks took sector colours | KS-23, KS-24 |
| M860 | Terminal multi-chart: Sync Symbol and Interval forwarded events instead of holding a state | KS-11, KS-24 |
| M861 | Broker P&L: a period picked with Alt+B re-zoomed the charts | KS-10 |
| M862 | Terminal Flow Timeline head wrapped apart at laptop widths | KS-36 |
| M863 | Radar Candidates head wrapped apart at laptop widths | KS-36 |
| M864 | Terminal right panel: Top N and the board wrapped the board alone to the far right | KS-36 |
| M865 | Broker P&L cost card hid its list at 1384-1480 px | KS-03, KS-05 |
| M866 | Screener results filter cut at 1184-1248 px: a container query aimed at its own container | KS-01, KS-29 |
| M867 | Terminal legend drawn under the chart's notes on 1H at 1184-1366 px | KS-08 |
| M868 | Radar Cards: the first row touched the Candidates head under All and Fully met | KS-02 |
| M869 | Terminal Statistics subtitle cut at every width with both panels open (kept by the user, UD432 D) | KS-01 |
| M870 | Broker inventory window: the close stopped short of the broker lines without saying why | KS-14 |
| M871 | Broker inventory window build: axis stretch, cut row, mark past the screen, note wrap, badges past the pane, dates past the data | KS-03, KS-04, KS-08, KS-09, KS-14 |
| M872 | Two rules for one Domestic shade (the price chart's box and the Broker inventory window) | KS-23 |
| M873 | The resizable column border and the Terminal divider drew a 3 px line with an 8 px glow | KS-06 |
| M874 | CI red after the deploy: a mouse word outside tap() in a new Sector legend; six reds of two other executions met on main | KS-24, KS-29 |
| M875 | Workspace tab ids repeated across windows and after a reload | KS-24 |
| M876 | A duplicated workspace tab opened on the shared settings, not its source's | KS-24 |
| M877 | A tab with no own ml.grid entry followed the tab that wrote last | KS-24 |
| M880 | Terminal Loaders with Show Sellers listed sellers and drew no lines for them | KS-24 |
| M881 | FL52's legend said "No value" where its lines had values | KS-21 |
| M882 | The Loaders legend ran past the window once the sellers had lines | KS-04 |
| M883 | look_check11's view-move steps passed without moving the view | KS-29 |
| M884 | `Indicators.values()` named slot b10 "b10" | KS-24 |
| M885 | Corporate Actions: the History panel's head broke onto two lines | KS-36, KS-01 |
| M890 | Broker inventory window: a CSS rule overrode the SVG text fill, every end badge's text grey | KS-06, KS-29 |
| M891 | White text on the light palette colours of a line's end badge | KS-06 |
| M892 | Live and asset checks read the removed Broker inventory window and panel classes | KS-24, KS-30 |
| M893 | The alert dialog offered outputs the alert-worker cannot read, refused at Save | KS-24, KS-23, KS-26 |
| M894 | Five edge-bff tests kept the shape before another execution's decided change | KS-24, KS-29 |
| M895 | Corporate Actions: the Events table's last row cut inside its sideways scroller | KS-03, KS-05 |
| M896 | Corporate Actions: Period ranges across two years ended in "…" | KS-01, KS-29 |
| M897 | `shared/table-fit.ts` left a sideways scrollbar out of a list's frame | KS-03, KS-05 |
| M898 | Broker P&L page: the Stocks table box cut its last row (every size at the real data size) | KS-03, KS-05 |
| M899 | The Broker inventory window and the Leaderboard tiles departed from the agreed mockups in five details | KS-38, KS-07 |
| M900 | The alert engine read some conditions differently from the chart | KS-14, KS-16, KS-17 |
| M901 | Firings that were lost, misdated or never arrived | KS-22, KS-24 |
| M902 | Alert notices repeated in every tab, worded apart, or silent about a broken live source | KS-21, KS-23 |
| M903 | The alert dialog's Save and Create changed what the person did not change | KS-11, KS-15, KS-22 |
| M904 | The alert dialog's keyboard, narrow layout and words | KS-01, KS-07, KS-21 |
| M905 | Removing an indicator deleted the alerts of its pane's lines without asking | KS-24 |
| M906 | The Terminal's right rail showed an old Log, a tooltip on the wrong icon, a Restart that fails, stale live prices | KS-10, KS-11, KS-21 |
| M907 | The Alerts page: filters, bulk actions, the Log's period and paging, and its way to the chart | KS-11, KS-21, KS-22 |
| M908 | Outputs the alert dialog offered that no alert could be made on | KS-22, KS-24 |
| M909 | Alert emails on the beta, and two rules of sending the person decides | KS-27 |
| M910 | The rail's Log and the expiry rule after the fixes of M906 | KS-11, KS-20, KS-24 |
| M911 | The Terminal's alert dialog was not the agreed mockup (its structure) | KS-38 |
| M912 | Notification settings opened after a delay on the Alerts page (read on the click) | KS-13 |
| M913 | Choosing an alert sound played nothing (a native select with no sample) | KS-07 |
| M914 | The alert engine after the fixes of M900, M901 and M908 | KS-16, KS-22, KS-24 |
| M915 | Alert delivery after the fixes of M901, M902 and M909 | KS-11, KS-22, KS-24 |
| M916 | The alert dialog after the fixes of M903, M904 and M905 | KS-10, KS-24, KS-26, KS-38 |
| M917 | The Alerts page after the fixes of M907 | KS-10, KS-11, KS-21, KS-38 |
| M918 | The right Alerts panel compared with a superseded mockup box, and not the agreed panel | KS-38 |
| M919 | The Alerts page imported a Terminal source its Docker build stage does not copy; the beta's image build stopped | KS-24, KS-27 |
| M920 | Pattern Scan: the chart kept the previous row's texts while a new row's candles loaded or were refused (found by the user) | KS-11 |
| M921 | Pattern Scan: the heatmap's last row cut when its filter row wrapped; the page moved under the table's arrow keys | KS-05, KS-10 |
| M923 | The 1:1 check before a deploy missed differences from the agreed mockups: text, insets, dividers, list rows | KS-38, KS-07, KS-03 |
| M924 | Leaderboard p1 card's 1D figure cut at 1440 px | KS-01, KS-05 |
| M925 | The screener-worker set to sleep has not slept since a date nobody measured: the sleep judged by its own poll, not by the platform | KS-27 |
| M926 | CI red on `main`: a lab item's id in the shared shell's storage key, and a test passing an int where a time span is read | KS-29, KS-24 |
| M927 | The lab item I68's key (`chart_patterns`) in the shell and every public bundle through a storage key's name (the same finding as M926 (1, 2)) | KS-24 |
| M928 | Pattern Scan: a heatmap count or a filter at the foot threw the page up (the page shortened by the filter) (found by the user) | KS-10 |
| M929 | Pattern Scan: the chart not smooth: every glide frame rebuilt the svg and measured its labels (found by the user) | KS-13, KS-30 |
| M930 | Terminal tabs still open in another window lost their settings: the store pruned by recency, not by which tabs exist | KS-24, KS-11 |
| M931 | Copies of several duplicated tabs took their sources' later settings | KS-11, KS-24 |
| M935 | Sector Analysis: every card table in a flex share ended inside a row | KS-03, KS-24 |
| M936 | Sector Analysis: a card head's controls alone at the right of a second line | KS-36, KS-24 |
| M937 | Broker P&L: segmented controls wider than a phone's bar broke inside | KS-36, KS-01, KS-24 |
| M938 | Broker P&L: the cost and inventory lists past their card; a legend's one-line width pushed a list out | KS-04, KS-01, KS-03, KS-24 |
| M939 | Sector Analysis: the Weakening quadrant hue written twice, different on card and window | KS-23, KS-24 |
| M940 | screener-worker never slept for 37 hours: a request every 30 s from the Railway host, not in its log (found by the user) | KS-39 |
| M941 | I68: keyless bars named b0..b10 sorted b10 before b9, the engine refused them | KS-16 |
| M942 | Pattern Scan: table heads wrapped or cut: the sort mark's room assumed (16 px for a 20 px mark), the heads measured in an empty canvas font, the columns wider than the box at laptop widths | KS-01 |
| M943 | Pattern Scan: control rows broken apart (a title's button alone at the right of its own line, Reset and the Sector select alone on a second line, a group split on a phone), two of them only inside the shell's width | KS-36 |
| M944 | CI red: a guide's line pointer into `config.py` left behind by a change above it; its test in another service's suite | KS-24 |
| M945 | A test's "before" state held by a 0.5 s timer that raced the app's start on CI | KS-29 |
| M946 | The Flow Timeline opened folded on three lines at every width: an auto margin counted as needed width | KS-05 |
| M947 | A look check step that failed once in two runs of the same build (the map axis' double-click) | KS-29 |
| M948 | The alert worker recomputed every alert at every live bar, Flow alerts included; 10,000 alerts took 26-28 s a reading | KS-13 |
| M951 | The alert engine: a holiday-ended week lost, an Above By on a Flow line repeating the day before's distance, an edited alert keeping its old reading | KS-20, KS-24 |
| M952 | The alert worker: a hanging source stretched a cycle, a stall and an unreadable worker never told, firings dropped without a count | KS-39, KS-29 |
| M953 | Alert delivery: two windows for one decision, a schedule's end minute, a process's own page mark, a queued email read as sent | KS-23, KS-27, KS-21 |
| M954 | The Alerts page and panel: a Log keeping rows that left its period, following a firing late, hiding that more fired | KS-24, KS-11 |
| M955 | The alert dialog: a focus key shared by two conditions, a line's label twice in a name | KS-11, KS-07 |
| M956 | CI red: a new capability without the count test, a page's import walk reading a comment as an import | KS-24, KS-29 |
| M957 | CI red: a panel's counts formatted with toLocaleString beside the Terminal's shared formatter | KS-07 |
| M958 | I68: the reversing base patterns' box drawn from the wrong anchor, a strip apart from its breakout line | KS-24 |
| M959 | Chart patterns: a pattern that never broke out shows a target and invalidation measured on the bar that ended it (found by the user) | KS-21 |
| M961 | Pattern Scan: the Pattern menu cut at the filter bar's edge, a popover inside a panel that clips its content (found by the user) | KS-04 |
| M962 | Pattern Scan: the scheduled scan checked for a stored result, then claimed outside that check; two instances scanned one version twice (CI) | KS-22 |
| M963 | Terminal: the chart's menus under the chart library's pane-border handles | KS-08, KS-24 |
| M964 | Terminal: Search markets' icon off its box's middle when the box shrinks | KS-34 |
| M965 | Two fixed Terminal entries whose checks fail on a later commit (M761, M845) | KS-29 |
| M967 | Radar: the copied table heads off their columns after a sideways scroll | KS-11, KS-05 |
| M968 | The left menu's selected ribbon sized by a button that shrinks with the window | KS-01, KS-36 |
| M969 | The left menu runs past the bottom of a short window | KS-04, KS-36 |
| M970 | A masked (see-through) copy of a sticky head let rows show through | KS-36 |
| M972 | Corporate Actions: a column border drag laid out the whole table several times per pointer move | KS-13, KS-24 |
| M973 | Leaderboard: the Universe dialog cut its names and last rows, centred on its empty body and grew past the window | KS-01, KS-03, KS-04, KS-21 |
| M974 | Broker P&L: the Universe picker cut long names and its phone lists (a px height whole only for one row height) | KS-01, KS-03 |
| M975 | The Universe picker drawn two ways on two pages | KS-23, KS-24 |
| M976 | Terminal: a pick of a period on the chart left pop-out windows and other floating surfaces over the chart (each caller stepped aside or not) | KS-24, KS-23 |
| M977 | Terminal alert dialog: a pane line's series named with its indicator's whole title after a change of titles | KS-24 |
| M978 | A phone check of "on the screen" that no longer matched a panel that scrolls | KS-29 |
| M979 | Terminal: the Statistics panel's range text cut at its default width | KS-01 |
| M980 | A page rule outranked the system's dark selected-segment rule (Backtest condition window); dead light-only rules left | KS-06, KS-23, KS-29, KS-24 |
| M981 | Radar Candidates table cut at the card's edge on real lists, sideways scroll without a cue | KS-04 |
| M982 | Terminal in a tab: Alt+T opened a new tab instead of arming the trend line (one key bound by the shell and the page) | KS-23 |
| M983 | The account menu's items without an icon broke into one word a line | KS-01, KS-07 |
| M984 | Three browser tests broken by a hidden menu since round 4 | KS-24, KS-29 |
| M987 | Sector: a window drew its quadrant names and tints from its own values, its words in the hue below 4.5:1 | KS-23, KS-06 |
| M988 | The Universe dialog's frame built by each page | KS-23, KS-07, KS-36 |
| M989 | Broker P&L charts opened on the stretch before a stock's first close | KS-02 |
| M990 | Terminal: a new layout shows the drawings of the layout before it (their owner, ticker or layout, never decided) | KS-11 |
| M991 | The live site's older code can orphan the beta's alerts on a layout's drawings (rows given a new meaning) | KS-27 |
| M992 | A browser test of the admin page failing by timing on main too (the reference requests' 503 caught by its watch) | KS-29 |
| M993 | Terminal: the right panel lost or restored wrongly across Full screen and the maximised pane | KS-11, KS-24 |
| M994 | CI red once: a timeout test's next job held to the same 1-second limit on a slow runner | KS-29 |
| M995 | A drawing with an alert offered Add alert again on right-click and Alt+A (found by the user) | KS-24 |
| M996 | An alert's worker state dropped by edge-bff's edit guard and never sent again | KS-22 |
| M997 | CI red: a document's line pointer into the Screener registry moved by a change whose targeted tests left out the pointer check | KS-30, KS-29 |
| M998 | Terminal: the top price label cut by or touching the toolbar's border (no whole-label rule on its charts) | KS-07, KS-04 |
| M999 | The dark theme's cards barely stood out from their page on every page (the surfaces never measured) | KS-06, KS-23 |
| M1000 | A browser check of the alerts left red by a behaviour change it was not run with (Alt+A now edits a line's alert) | KS-29, KS-24 |
| M1001 | The Terminal look check, run without its data folder, waited 30 s for a window that could not open and blamed the page | KS-29 |
| M1002 | The Terminal's Alerts panel not told of the page's own alert changes (up to a minute stale) | KS-24 |
| M1003 | A drawing's alarm mark left at the old height after the price scale settled | KS-05 |
| M1004 | The Alerts page's Mark all read drawn as text beside a bordered Export CSV (found by the user) | KS-07 |
| M1005 | CI red: line pointers into edge-bff's main.py moved by another session's change (M997 again) | KS-30, KS-29 |
| M1006 | The Terminal's 15M chart not smooth: a view-following line, total and legend made on every frame, in hidden parts too, and a pop-up scan every 250 ms (found by the user) | KS-13, KS-24 |
| M1007 | The Terminal opened with the shipped defaults (rail, buttons, Flow fold, logo), changed to the browser's settings once the chart was drawn (found by the user) | KS-33 |
| M1008 | Chart 1 of a grid drawn 8 px into the chart below: a chart-box change not carried to the grid | KS-24, KS-08 |
| M1009 | I68 closed a continuation wave's two correction points into a triangle and shaded the move into two-line patterns: shapes the price did not draw (found by the user) | KS-21 |
| M1010 | The I68 browser check kept the price pane's old 70 % fit by hand; RF28 made it 30 %, three axis checks red on `main` | KS-29 |
| M1011 | Two bundle tests kept the icons' version as eight digits by hand; RF47 made it `20261219b`, the Screener's red on `main` | KS-29 |
| M1012 | The Terminal froze 0.4-0.9 s on 1H, 15M and 5M at a timeframe switch and at every live price change: Chart Patterns scanned the whole history again on the main thread (found by the user) | KS-13 |
| M1013 | I68 slid a name into the plot for a pattern wholly outside the view (the M960 clamp); the Hide button with it (found by the user) | KS-04 |
| M1014 | EDGE's open tabs gone after a sign-out and a new sign-in: the browser's copy was the only one (found by the user) | KS-12 |
| M1015 | An alert opened its ticker, not the layout that holds its drawing, in three places (found by the user) | KS-24 |
| M1016 | Texts and figures cut on seven pages, some only after a sort or at 1152 px (found by the user and the audit asked for) | KS-01, KS-05 |
| M1017 | Uneven column gaps in the Leaderboard's Nego + Cash tables, heads 3 px beside their figures in the Pattern Scan, a header button under a sticky bar's band (found by the user and the main agent) | KS-40, KS-08 |
| M1018 | The Alerts page read an indicator's group from its name's first word; the rename to EDGE broke it (found by the main agent) | KS-23 |
| M1019 | Terminal: boxes that kept their first height, a × that removed two lines, icons off their middle, a pick that zoomed (found by the user and the main agent) | KS-05, KS-11, KS-34 |
| M1020 | Pattern Scan: the first view too close, the chart outside the shared navigation (found by the user) | KS-07 |
| M1021 | A choice of drawings let go, removed and undone per chart; the wheel, a box and an automatic axis of the shared charts; a table that built every cell for its widths (found by checkers) | KS-02, KS-04, KS-13, KS-24 |
| M1022 | An alert sent drawing settings the worker refuses; an alert opened in a layout of several charts replaced another chart (found by checkers) | KS-24 |
| M1023 | A period picked in days answered by weekly and monthly candles; boxes, labels, a window and legend rows placed by the parent's size (found by checkers) | KS-01, KS-03, KS-04, KS-08, KS-21, KS-24, KS-30, KS-36 |
| M1024 | The Leaderboard's Foreign card cut at 1,280 and 1,366 px, uneven gaps, a sort mark that did not say the order (found by checkers) | KS-01, KS-24, KS-40 |
| M1025 | Texts and rows still cut or covered on nine pages; a joined candle whose hover read one bar (found by checkers) | KS-01, KS-04, KS-08, KS-21, KS-24 |
| M1026 | An alert on 35 of 47 offered Flow indicators refused at Save: the page's drawing settings met the worker's check, and the contract test sent empty settings | KS-26, KS-29 |
| M1027 | The alert dialog's red refusal stayed after the field was corrected | KS-11 |
| M1028 | Alt+B's period reached the right panel, not the Broker Inventory lines on the chart (found by checkers) | KS-24 |
| M1029 | Another device's chart could be saved under the open layout's name after a sign-in (found by the main agent while building UD538 A) | KS-24, KS-33 |
| M1030 | An alert on a Flow line kept a start date before the first broker day, unlike its title, and the dialog did not say the date is fixed (found by the main agent) | KS-24 |
| M1031 | Uneven gaps in four older tables; Corporate Actions' Status cut at the table's edge on 1,181 to 1,224 px pages (found by the main agent) | KS-01, KS-40 |
| M1032 | On the Line chart a drawing stood, and was stored, at a wrong price: it read the scale a hidden series is parked on; the shared crosshair and a pane's drawings too (found by the main agent; fixed) | KS-24 |
| M1033 | The beta answered 503 to sign-in and saving for 75 seconds while a broker round read a whole table (found by the main agent; open) | KS-27 |
| M1034 | The alert box cut an indicator's name and settings, its lists scrolled sideways, a word stood twice (found by the user) | KS-01 |
| M1035 | An alert opened from an indicator listed the others, opened on the wrong side and asked for band numbers the chart holds (found by the user) | KS-41 |
| M1036 | The alert box offered comparisons that mean nothing or are refused at Save; an edited alert said "once a day" (found by the main agent) | KS-23, KS-26 |
| M1037 | The access CONTRACT's deletion and recipient tables did not name the Telegram tables and `t.me`; red in CI, unread (found by the main agent) | KS-30 |
| M1067 | Screener mockup: two windows redrawn by hand were not the page's own, and the results table's gaps were uneven (found by the user) | KS-38, KS-40 |
| M1080 | The Terminal opened on the Flow Timeline's empty header, Broker activity and sample text, then changed to the kept view (found by the user); its opening dates and a legend's room measured at a size that was not the last | KS-33, KS-05 |
| M1082 | Two look checks read a neighbour: a rounded bar under the pointer, the next label's colour as white text (found by the main agent; fixed) | KS-29 |
| M1083 | On a phone the note "No broker data yet" beside an indicator's name ends in "No broke…" (found by the main agent; open) | KS-01 |
| M1084 | EDGE opened at the site's own address, signed in, showed an empty page: the page drawn and the page the tabs follow were two answers (found by the user) | KS-24, KS-23 |
| M1085 | A browser test read without its library stopped the generated-files check; six line pointers of a document stale; a test kept asking what a page no longer does (found by CI) | KS-29, KS-30 |
| M1086 | Another ticker in the Terminal loaded the whole page again, so the rule made for an opening (shown once, complete) held the candles back at every pick (found by the user) | KS-24, KS-13 |
| M1087 | A row picked in the Screener emptied the chart, waited a fixed 120 ms and asked for what could have been prepared (found by the user) | KS-13 |
| M1088 | A Leaderboard tab asked for its file only at the press (found by the main agent; a stock on Broker P&L and Pattern Scan still does: UD141) | KS-13 |
| M1089 | Corporate Actions laid its table out 32 times for one period press, over the budget (found by the main agent) | KS-13 |
| M1090 | The Terminal built again in place ended an observer that belongs to the whole page: the grid no longer noticed a menu or window opened in chart 2 (found by the main agent) | KS-24, KS-12 |
| M1091 | Every timeframe switch of the Terminal kept the ended page in memory: 71 to 564 MB after twelve (found by the main agent) | KS-12 |
| M1092 | Eleven steps of the Screener's smoke fail on every version; it is not run in CI (found by the main agent) | KS-29 |
| M1093 | A ticker or timeframe built in place ended what EDGE's shell listens for in the Terminal's frame: its "Show tabs" button was gone (found by the main agent on the beta) | KS-24, KS-12 |
| M1094 | The Terminal forgets the zoom: a chart closed and opened again shows its default view (found by the user on the beta) | KS-10, KS-12 |
| M1095 | A drag of the Terminal's chart wrote two unchanged legends and read the page's sizes after them on every frame (found by the main agent after the user's question on lag) | KS-13 |
| M1096 | A setting changed in the last second before a tab closes was written over by the account's older copy (found by the main agent) | KS-12 |
| M1097 | Leaderboard: rank sums under words that promise an order, a broker given the whole Nego row, one empty stock blanking a sector, a ratio of 0 breaking the bars (found by a checker, 2026-12-24) | KS-21, KS-14, KS-08, KS-01 |
| M1098 | Terminal: a coming dividend on the last candle, a weekly month that was not a month, "updated" at the hour the page opened (found by a checker, 2026-12-24) | KS-21, KS-14 |
| M1099 | Sector and Overview: a rank without a return, "Net buy" over a net sale, a stray separator (found by a checker, 2026-12-24) | KS-14, KS-21, KS-01 |
| M1100 | Broker P&L: brokers that sold out missing from the past, small figures drawn at the floor, an axis with another figure's name (found by a checker, 2026-12-24) | KS-18, KS-21, KS-04 |
| M1101 | An indicator added in one Terminal tab erased by another tab's save (found by a checker, 2026-12-24) | KS-11, KS-12 |
| M1102 | Terminal indicators: two units on one axis, "5D" that was five candles, an index read as a stock, reversed or unsaid starts (found by a checker, 2026-12-24) | KS-21 |
| M1103 | Terminal on a phone and in a grid: the legend over the chart, pane names gone (found by a checker, 2026-12-24) | KS-08, KS-01 |
| M1104 | Watchlist and Pattern Scan: an error hidden by a good word, a filter that did nothing, a wrong first date (found by a checker, 2026-12-24) | KS-21, KS-24, KS-06 |
| M1105 | Radar: the days counted every stock while the list showed one index (found by a checker, 2026-12-24) | KS-24, KS-14 |
| M1106 | Alerts and addresses: "1.25e+11" in a message, a refused read nobody saw, raw code at a wrong address (found by a checker, 2026-12-24) | KS-21, KS-24 |
| M1107 | Backtest and Screener: the lenient luck test, no trades shown as zero, conditions that hid half their settings, a ghost sort key (found by a checker, 2026-12-24) | KS-31, KS-14, KS-21, KS-35, KS-11, KS-01 |
| M1108 | Terminal chart: BUMI and Enter opened BBSS, dates of lines out of view, a kept view that came back different (found by a checker, 2026-12-24) | KS-04, KS-10, KS-08, KS-21 |
| M1109 | The candles copied at every pointer move, hidden pages laid out again, whole tables written for a few rows (found by a checker, 2026-12-24) | KS-13 |
| M1110 | "1M" of a suspended stock covers months on the Overview, the Leaderboard and the Watchlist (kept by the user, the words added) (found by a checker, 2026-12-24) | KS-21, KS-19 |
| M1111 | PRDA's share count divided by its split ratio instead of multiplied (the row corrected, the loader's guard open) (found by a checker, 2026-12-24) | KS-19 |
| M1112 | 21 funds counted in the Radar's Broad and Liquid cuts (found by a checker, 2026-12-24) | KS-19 |
| M1113 | The lists "IHSG", ISSI, MBX and DBX described as they were before BEI took the HSC stocks out of its indices (found by a checker, 2026-12-24) | KS-19 |
| M1114 | A bearish tight flag that fails before it breaks out (open) (found by a checker, 2026-12-24) | KS-21 |
| M1115 | A Terminal leaving after a sign-out could write the last account's zoom back (found by the CI, 2026-12-24) | KS-28, KS-12 |
| M1116 | The relay walk had no sample of a new address; a test of the account's tabs red at its first try (found by the CI, 2026-12-24) | KS-29, KS-12 |
| M1117 | A history pulled again after a split did not reach the sector figures: a fall of an industry that did not happen (2026-12-24) | KS-19 |
| M1118 | A published history carried forward and never compared with its source: five stocks on their old price scale after a split (2026-12-24) | KS-20, KS-31 |
| M1119 | An alert's chart without its layout or on another timeframe: one late write read as another device's change (found by the CI, 2026-12-25) | KS-20, KS-12 |
| M1120 | A setting's write without an answer never sent again (found by the CI, 2026-12-25) | KS-12 |
| M1121 | A CI job that grew to its time limit and was ended unfinished (2026-12-25) | KS-29 |
| M1122 | A deploy of the beta wakes the sleeping workers: kept connections closed at shutdown (found from the user's question) | KS-39 |
| M1140 | Four line pointers of a guide stale after a file grew by three lines (found by the CI, 2026-12-25) | KS-30 |
| M1142 | Two indicator panes in the engine's cycle colours, not the mockup's (found by the user on the beta, 2026-12-25) | KS-38 |
| M1143 | The Terminal's indicator legend took the chart: 30 px a row on a white band, a hidden indicator keeping its figures (found by the user, 2026-12-25) | KS-08 |
| M1149 | A pale box over the bars of an indicator's pane: the veil of its title row lay across the whole pane, and a changed plot lost the title's room (found by the user, 2026-12-25) | KS-08 |
| M1150 | An indicator opened flat in the lower half of its own pane: 46 px kept free for a title of 24 px; pointing at the title moved the bars 5-6 px (found by the user, 2026-12-25); two sections of the look check knew only the public build | KS-02, KS-09, KS-29 |
| M1151 | The Terminal's search drew its whole list on every keystroke: 157-243 ms at 962 rows (found by its author measuring at the real size, 2026-12-25) | KS-13 |
| M1152 | A bond's page kept an empty 24 px events rail under its chart (found by its author, 2026-12-25) | KS-02 |
| M1153 | Terminal: a new Historical Volatility on D after W annualized with the weekly chart's 52 (found by its author, 2026-12-25) | KS-11 |
| M1154 | The search's market pills ran under the grouping toggle at 360 and 390 px (found by its author with the longest name, before any deploy, 2026-12-25) | KS-08, KS-36 |
| M1155 | A second publisher with its own, shorter list of the bucket's passing codes: one canceled read ended its run (M263 again; found by its author in the first scheduled run, 2026-12-25) | KS-23, KS-24 |
| M1156 | A cron schedule written in a file the platform does not read: the job ran once and never by the hour (found by its author, 2026-12-25) | KS-39 |
| M1157 | The Terminal's look check read codes under a longer label as empty boxes, and asked the public build for a lab indicator (seen on every run of 2026-12-25; the user asked for the fix) | KS-29 |
| M1158 | After a clean merge a generated file (the chart pattern engine's identity) was of neither tree: the page knew another engine than the worker ran (found by its author reading back a deploy, 2026-12-25) | KS-23, KS-29 |
| M1159 | A migration's new foreign key broke the test of a third service on the same database, whose code had not changed (found by the CI, 2026-12-25) | KS-24 |
| M1160 | terminal-api answered 503 on one canceled bucket read; the stock publisher's list of passing codes (M1155's class in the two other services; found from the user's question, 2026-12-25) | KS-23, KS-24 |
| M1161 | A coin added to a stock's chart had the whole live stream refused, the stock's prices with it (found by its author, 2026-12-25) | KS-24 |
| M1162 | Another market's intraday bars matched to the chart by the text of their own clock: seven hours off, and a flat line at 4H (found by its author, 2026-12-25) | KS-16 |
| M1163 | The live prices' look check red on every run for three lines the page had outgrown (found by its author, 2026-12-25) | KS-29 |
| M1164 | A guide's line pointers stale again after an edit of two other services (M1141, M1144; found by the CI, 2026-12-25) | KS-29 |
| M1165 | A coin's price cut at two decimals, the shares' rule: UNIUSDT 4.38 beside the source's 4.379 (found by the user, 2026-12-26) | KS-24, KS-21 |
| M1166 | A pair published with its exchange before it ("BINANCE:BTCUSDT"): the stand-in held a shape nobody publishes (found by its author, 2026-12-26) | KS-29, KS-35 |
| M1167 | A coin's tab and its Recently opened entry without its logo: the page knew the new kind of instrument, the shell around it did not (found by the user, 2026-12-26) | KS-24 |
| M1168 | An alert's chart without the alert's layout on a slow machine, after M1119's fix: a save that answered late took the new layout's place (found by the CI, 2026-12-26) | KS-12, KS-20 |
| M1169 | A test that failed when the step it checks took under half a second (found by its author, 2026-12-26) | KS-29 |
| M1170 | Every opening of a Terminal tab waited for one more file from the bucket's region since a second shelf was added (found by the user, 2026-12-26) | KS-24, KS-13 |
| M1171 | Tabs not shown kept drawing their live prices: changing and opening tabs grew slower with every coin tab (found by the user, 2026-12-26) | KS-13 |
| M1172 | An opening waits now and then for the database's disk under its audit row (found by its author, 2026-12-26) | KS-13 |
| M1173 | A ticker that comes back was read anew, and the first opening of each waited for its file list from the bucket's region (found by the user, 2026-12-26) | KS-13 |
| M1174 | A listener for "the page is seen again" kept every ended build of the Terminal: 80 MB a change of ticker (found by its author, 2026-12-26) | KS-12 |
| M1175 | A coin's tab lost its price and its change from 10 % on: the tab was as wide as a share's name needs (found by its author, 2026-12-26) | KS-05, KS-01 |
| M1176 | The search of a new tab was a copy of the Terminal's: no coin, "Undefined" for a sector, a cut last row (found by its author, 2026-12-26) | KS-23, KS-03 |
| M1177 | The cleaner of the Postgres memory stopped when another database's job got an hourly schedule: its guard counts every cron of the project (found from the user's question, 2026-12-26) | KS-27, KS-24 |
| M1190 | The volume bars rose to four fifths of the price chart once the volume was hidden and shown again: the helper that parks hidden series ended its scale (found by the user, 2026-12-25) | KS-08, KS-24 |
| M1191 | A floating box taller than its room stood half a row above the box beside it: centred on the height before its cut (found by its author, 2026-12-26) | KS-09 |
| M1192 | A new view right in its default picture and wrong in the states it inherits: another timeframe, a neighbour's highlight, a split name, the keyboard (found by its author, 2026-12-26) | KS-24, KS-16, KS-21, KS-10 |
| M1193 | Add broker, a menu and a list made once opened nothing after a change of ticker or timeframe: the module kept an element of the page that had ended (found by its author, 2026-12-26) | KS-12 |
| M1194 | A browser check that no CI job runs stopped at a pattern its made-up data no longer gives, and reported nothing (the main agent, 2026-12-26; open) | KS-29 |
| M1195 | A tooltip that a scroll puts away and that only comes back once the pointer has left its tag (found by its author, 2026-12-26) | KS-11 |
| M1196 | Loaders' brokers in five browns and five greys, given out by place (found by the user, 2026-12-26) | KS-42 |
| M1197 | The backend tests of main cancelled by each next push for two hours, red unseen; two tests that listed the lab tabs one by one (found by the agent, 2026-12-26) | KS-29 |
| M1198 | A total over the visible candles changed by itself: a price axis that widened with its labels moved the dates, and the Flow Timeline handed that on as a move (B3-F1) | KS-13, KS-21 |
| M1199 | The smaller defects of the check round of 2026-12-26: shortcuts while writing, a list that offers what is there already, a word or a width for the common case only, a state named by what is missing, one address and one expiry read in two ways, rows apart on a phone | KS-01, KS-05, KS-21, KS-22, KS-24, KS-36 |
| M1240 | A mockup shown before the checklist: whole table written at each press, a drag's width inherited by every node, settings broken in a group, a touch area over the page, a hidden Try again (found when the user asked for the check, 2026-12-25) | KS-13, KS-36, KS-04, KS-08 |
| M1241 | A box ticked in a filter bar went to another row: buttons as wide as their text, a Reset that comes and goes (found by the user, 2026-12-26) | KS-09 |
| M1242 | A blank band between a table's last row and its foot: the box as tall as the window, not as its rows (found by the user, 2026-12-26) | KS-02, KS-05 |
| M1243 | A mockup that carried and ran a whole engine at each opening, 1.9 MB; and a gate whose selector found nothing passed (found by the user, 2026-12-26) | KS-13, KS-29 |
| M1244 | A window whose rows stood on their top edge, with words where menus belong and groups that did not follow the list, beside one on main that had it right (found by the user, 2026-12-26) | KS-38, KS-40 |
| M1245 | At 125% zoom a line of the rows showed over a staying head (found by the author, 2026-12-26) | KS-36 |
| M1246 | A setting that changed nothing, and a count read in billions of rupiah by a unit rule written in seven places (found by a sub-agent and the author, 2026-12-26) | KS-21, KS-23 |
| M1247 | Menus that could not be scrolled to their last item: a listener fitted the list anew while it scrolled (found by the user, 2026-12-26) | KS-10, KS-03 |
| M1248 | A card kept at the window's height, empty under its last part, after the one beside it was put right (found by the user, 2026-12-26) | KS-02, KS-24 |
| M1249 | A page audited late: 50 Tab stops in a table, both fields marked wrong for one, a phone's rows unfilled, menus with the wrong role (found by the author's audit asked by the user, 2026-12-26) | KS-10, KS-01, KS-06, KS-07 |
| M1256 | Logos drawn at the size of their files over the table; a check that ran without the service that brings them (found by the user, 2026-12-26) | KS-04, KS-29 |
| M1257 | The new Screener's calculation: a short file used again for good, a table that cannot go stale by its own word (check round, 2026-12-26) | KS-14, KS-27, KS-29 |
| M1258 | A choice that took another page's default (foreign trades only), a missing cap read as 0, a tie of rounding read as a crossing | KS-14, KS-15, KS-21, KS-23 |
| M1259 | One state kept for two things: the table shown and the screen being changed; Enter beside a Remove button | KS-11, KS-10, KS-14, KS-20 |
| M1260 | "Distance to middle" that is a place in the band, an average that is an exponential one, two columns with one head | KS-21, KS-07 |
| M1261 | A list saved whole from two places: the later save took the earlier screens away | KS-11, KS-12, KS-22 |
| M1262 | Widths between the listed ones, a finger, a wheel and the keys never tried; choices cut that read alike | KS-01, KS-04, KS-05, KS-10, KS-36 |
| M1263 | A switch of two choices broken into two lines by the words beside it; a menu's width lost to a heavier rule | KS-01, KS-04 |
| M1265 | A black line around the open filter's box, a mark no other chosen thing in EDGE has (the user, 2026-12-27) | KS-06 |
| M1301 | Chart patterns: a candidate that expires while its rules fail is listed as an expired pattern of its type and picked over a twin whose rules hold (the picking confirmed by re-check rc1 and fixed, M1325; the listing open) | KS-24, KS-21 |
| M1320 | Chart patterns: a pause of 21 bars or more that is no level box was shown by neither continuation reading (a hand-over at a threshold, found by the user) | KS-24 |
| M1325 | Chart patterns: a reading that ended hides a living one of the same structure, in every family; the case tool called the hidden one "held" (found by the main agent and re-check rc1, 2026-12-25) | KS-24, KS-29 |
| M1326 | Chart patterns: a leaning pause longer than 60 bars shown by neither continuation reading (found by the user and re-check rc1, 2026-12-25) | KS-24 |
| M1327 | Chart patterns: a continuation confirmed that no bar had shown (found by re-check rc1, 2026-12-25) | KS-24 |
| M1328 | Chart patterns: a box continuation's line drawn at the pole's end before its breakout, not at its level; the galleries drew the same (found by re-check rc1, 2026-12-25; fixed, on the beta) | KS-21, KS-23 |
| M1329 | Chart patterns: at the hand-over a breakout can be lost, a top can give two signals, one move several open boxes (found by re-check rc1, 2026-12-25; fixed, on the beta) | KS-24 |
| M1330 | Chart patterns: decisions of the user built for one continuation reading only, or switched off (found by re-check rc1, 2026-12-25; open) | KS-24, KS-31 |
| M1331 | Chart patterns: answers recorded as another letter or on another picture move a box limit (found by re-check rc1, 2026-12-25; the two that moved a limit fixed with the user's new answers) | KS-19, KS-31 |
| M1332 | Chart patterns: the limits script can stop itself, its guards have weak tests, the internal chance table was stale (found by re-check rc1, 2026-12-25; partly open) | KS-22, KS-20, KS-29 |
| M1333 | Pattern Scan would draw a box line nobody agreed; saved per-pattern choices lost with new ids (found by re-check rc1, 2026-12-25; the line hidden, on the beta, the ids open) | KS-38, KS-11 |
| M1334 | Chart patterns: no check guards a living pattern's figures against later bars; the probe covers less than reported (found by re-check rc1, 2026-12-25; the guard, the counts and the probes done) | KS-29, KS-18 |
| M1335 | Chart patterns: records and documents that differed from the code or the evidence (found by re-check rc1, 2026-12-25; partly open) | KS-30 |
| M1336 | Pattern Scan: a point's label could be struck by a boundary line (found by the main agent, 2026-12-25; fixed, on the beta) | KS-08 |
| M1337 | Chart patterns: a waiting pattern's pole and target changed on its breakout bar (found by the main agent, 2026-12-25; fixed, on the beta) | KS-21 |
| M1338 | Pattern Scan: after a deploy of a changed engine the old engine's stored scans still count as fresh (found by the main agent, 2026-12-25; fixed, on the beta) | KS-13, KS-29 |
| M1339 | Chart patterns: the refined engine takes about twice the time a stock (found by the user, 2026-12-25; fixed, on the beta) | KS-13 |
| M1340 | Chart patterns: the sideways channel draws its lines at the farthest wicks and misses most channels the eye sees (found by the main agent, 2026-12-25; fixed, not deployed) | KS-19 |
| M1341 | Chart patterns: a sideways box that breaks down counts its middle crossings otherwise than one that breaks up (found by the main agent, 2026-12-26; fixed, never deployed) | KS-24 |
| M1342 | Chart patterns: one sideways channel is shown twice, the second time with its line pulled up by the first try at a breakout (found by the user, 2026-12-26; fixed, not deployed) | KS-19 |
| M1343 | Chart patterns: the first bar of a sideways box, and the touch that becomes the breakout, count as swings (found by the user, 2026-12-26; fixed, not deployed) | KS-19 |
| M1401 | Trade Flow Price Gap on a weekly or monthly candle that holds a split mixes two share bases (agents_20261225-tf-r1, 3 findings) | KS-16, KS-19 |
| M1402 | The Terminal's broker-lot Flow indicators mix pre-split broker lots with post-split prices (the mechanism of M450, wider than the Broker Inventory window of UD619) (agents_20261225-tf-r1, 3 findings) | KS-19, KS-24 |
| M1403 | Trade Flow conditions on sessions the trade flow does not cover are silently empty in the Screener and the Backtest (agents_20261225-tf-r1, 4 findings) | KS-14, KS-16, KS-21 |
| M1404 | The Screener's 60-session window: Unexplained Move and Up-Day Net differ from the Terminal, a limit skipped, conditions not offered, wording (agents_20261225-tf-r1, 8 findings) | KS-04, KS-16, KS-21, KS-23, KS-24 |
| M1405 | An indicator's look: a saved style keeps the old look after a colour fix, cycle colours by position, legend and Style tab colours that disagree with the drawing (agents_20261225-tf-r1, 15 findings) | KS-06, KS-21, KS-23, KS-24, KS-38 |
| M1406 | A failed or refused data load is told as "no data" and is not asked again; a timeframe change asks for the trade flow files again (agents_20261225-tf-r1, 5 findings) | KS-13, KS-14, KS-21, KS-26 |
| M1407 | No value, or nothing at all, without its reason (too little history, an index, a hidden output, a hand-picked group) (agents_20261225-tf-r1, 12 findings) | KS-14, KS-16, KS-21, KS-23 |
| M1408 | Historical Volatility reads another figure after a timeframe change: the shared registry is changed and not restored (agents_20261225-tf-r1, 1 findings) | KS-12, KS-21 |
| M1409 | Reset in the Broker Inventory settings empties the indicator until the view changes (agents_20261225-tf-r1, 2 findings) | KS-11 |
| M1410 | Narrow widths in the Terminal: legend names and figures cut, a row action off the screen, the Ok button outside the settings dialog (agents_20261225-tf-r1, 16 findings) | KS-01, KS-04 |
| M1411 | Things drawn over one another on a pane (chips, badges, labels, the fold arrow) and small interaction slips (agents_20261225-tf-r1, 17 findings) | KS-07, KS-08, KS-12, KS-23 |
| M1412 | Indicator settings that do nothing, round with a false reason or accept crossed values (agents_20261225-tf-r1, 11 findings) | KS-21, KS-22, KS-23 |
| M1413 | Names, units and number formats that do not say what the figure is (agents_20261225-tf-r1, 16 findings) | KS-07, KS-15, KS-21, KS-22 |
| M1414 | One session without a trade count empties Ticket Size Ratio for every later candle (latent) (agents_20261225-tf-r1, 2 findings) | KS-14 |
| M1415 | Access and alerts around a lab item: the alerts path does not check the indicator, lab names in public answers and bundles (agents_20261225-tf-r1, 10 findings) | KS-24, KS-27, KS-29, KS-30 |
| M1416 | The publisher's trade flow step: a failed step deletes files still named, the state says more than was published, the stamp and verify miss changes (agents_20261225-tf-r1, 7 findings) | KS-20, KS-29 |
| M1417 | IDX_Stock_Flow_Daily: partial days in its first five months, one fetch time on every row, catalog and schema records (agents_20261225-tf-r1, 5 findings) | KS-19, KS-30 |
| M1418 | The Backtest around Trade Flow: broker-lot warnings on a run that reads no broker lots, thin parts of the gate, sensitivity steps, a self-test outside CI (agents_20261225-tf-r1, 4 findings) | KS-24, KS-29 |
| M1419 | Records and documents behind the code after the Trade Flow release; two CI jobs of main red after another session's push (agents_20261225-tf-r1, 9 findings) | KS-29, KS-30 |
| M1420 | Two notes a user cannot read: a Screener refusal that is not drawn, a settings note under its field's border (the main agent) | KS-08, KS-24, KS-26 |
| M1422 | Pattern Scan: the second stock clicked in the list waits for its chart (found by the user, 2026-12-26) | KS-13 |
| M1423 | The new Pattern Scan layout: a menu cut on a phone, a hovered count in the wrong colour, a sort mark past the edge, a card that grows as its candles come, a crosshair that stays (the main agent) | KS-04, KS-05, KS-09, KS-11, KS-38 |
| M1424 | The new Pattern Scan page against the architecture of a page's load: a request too long for the click's door, work done twice at an opening, a border drag over its budget, prices read from the database at every request, the engine's identity left behind (the main agent, at the user's ask) | KS-13, KS-20, KS-30 |
| M1425 | Pattern Scan: a filter that differs from its default in a black border and bold words, the browser's lists beside the page's buttons (the user, on the beta) | KS-06, KS-07 |
| M1426 | Pattern Scan: a level's label on the candles although a free place is a few rows on, or after a change of size (the main agent's look check) | KS-08, KS-11 |
| M1427 | Pattern Scan and Alerts: the settings icon a circle with rays, a sun (the user, on the beta) | KS-07 |
| M1428 | Pattern Scan: a running screen with one small percentage and no result before the last timeframe ended (the user, on the beta) | KS-21 |
| M1429 | Pattern Scan: the Liquidity filter without its value, cut by longer words beside it (the main agent, on the user's picture) | KS-01, KS-05 |
| M1430 | Pattern Scan: a Loose Screen refused at its end by a size bound made for another worker, unsaid in the log (the main agent, reading back the user's Screen) | KS-39, KS-24, KS-26 |
| M1431 | The database login's script did not know a new table (the main agent) | KS-24, KS-29 |
| M1432 | A tight flag breaks out upwards on a new low, its invalidation above its entry (agents_20261226-cp-consistency-r1) | KS-23, KS-14 |
| M1433 | A screen left by its page: one failing timeframe ends the scans of the others (agents_20261226-cp-consistency-r1) | KS-24, KS-29 |
| M1434 | Pattern Scan: Strict or Loose highlighted over the other profile's patterns (agents_20261226-cp-consistency-r1) | KS-11, KS-21 |
| M1435 | Pattern Scan's server: a screen of the publication before, a slot that is never run again, old candles kept (agents_20261226-cp-consistency-r1) | KS-20, KS-24 |
| M1436 | Loose misses triples that Strict shows (agents_20261226-cp-consistency-r1) | KS-23 |
| M1437 | The same pattern read otherwise when mirrored, a continuation nobody was shown, one top reported twice (agents_20261226-cp-consistency-r1) | KS-15, KS-23 |
| M1438 | Terminal, Chart Patterns: target labels on each other and under the chart's note, a removed pattern in the help, and two checks that no longer ran (agents_20261226-cp-consistency-r1) | KS-08, KS-29, KS-30 |
| M1439 | Pattern Scan: the line under a sorted list cut, labels on candles on a narrow chart, Reset alone on a line, three smaller ones (agents_20261226-cp-consistency-r1) | KS-01, KS-05, KS-08, KS-10, KS-36 |
| M1440 | Records and derived files behind the code: the pattern documents, the engine's identity, two registries (agents_20261226-cp-consistency-r1) | KS-20, KS-24, KS-30 |
| M1460 | A click on a map point selected its neighbour: the hover read the nearest point, the click an invisible circle larger than the dot | KS-23 |
| M1465 | The stock list is read as complete and nothing adds a new listing: BUAT, ANDA and WSKT were in no page, and the broker round dropped their rows with only a log line | KS-19 |
| M1466 | The price tool refused an unchanged history: a volume of the source differed by a fraction of a share between two answers | KS-15 |
| M1467 | A result worked out again that looks as before: the page did not say it had screened again, and the AI was not told what a person took off (the user, 2026-12-27) | KS-21, KS-11 |
| M1468 | "A or B, and C", "not" and "in any Radar list" changed into what the form can hold, eight times of 90 without a word (the user, 2026-12-27) | KS-21, KS-22 |
| M1470 | Leaderboard's rank chart: the picked range lost its mark at the release, and named other stocks or broke the window when the ranking changed | KS-11 |
| M1471 | Feature 02 "in about a minute": timed without its delete, which reads the whole 15 GB table; in the real round 17 minutes | KS-13, KS-39 |
| M1472 | One sector index with a new member made the round read ten years of broker rows for all 76 indexes | KS-13 |
| M1473 | The Terminal's index broker files kept the figures from before a round that rewrote older dates only (agents_20261227-data-r1) | KS-20, KS-24 |
| M1474 | Terminal: a period's end past the broker data, days of 2023 without their year, a month's return over 43 months (agents_20261227-data-r1) | KS-16, KS-21 |
| M1475 | Catalog texts behind the code: "no automatic worker" for tables every round computes (agents_20261227-data-r1) | KS-30 |
| M1476 | "Foreign net 5D" counts the stock's own days and only the returns said so; Pattern Scan's time in the reader's clock (agents_20261227-data-r1) | KS-21, KS-24 |
| M1477 | Intraday candles on another scale than the daily ones, around a split (agents_20261227-data-r1) | KS-19 |
| M1478 | A stock back after 3.5 years: "5D" figures and patterns that reach over the suspension (agents_20261227-data-r1) | KS-16, KS-21 |
| M1484 | An example drawn before the list of logos came kept its initials (the user, 2026-12-27) | KS-12 |
| M1485 | A head of three lines beside those of two, a blank band over the short ones, and a logo lower than its code (the user, 2026-12-27) | KS-01, KS-02, KS-34 |
| M1498 | "Semua radar" after a screen read as a new question, its conditions gone without a word (the user, 2026-12-27) | KS-21, KS-22 |
| M1500 | Net Flow Streak as Strip on an intraday chart: the candles pushed apart, its pane empty (the user, 2026-12-27) | KS-24 |
| M1504 | A question of its own after a screen weighed for up to 60 s, and an earlier condition kept: one rule said in two ways (the user, 2026-12-27) | KS-21, KS-22 |
| M1505 | A field's letters 16 px beside 13 px, on a phone and in a narrow window (the user, 2026-12-27) | KS-07 |
| M1509 | The box that asks to sign in, in three shapes and five sentences (the user, 2026-12-27) | KS-07 |
| M1510 | A part of a question left out, and the sentence that said so replaced by another (the user, 2026-12-27) | KS-21, KS-24 |
| M1511 | The Screener's Reset and Save screen under More on a laptop, on the way to one line (the user, 2026-12-27) | KS-36 |
| M1514 | "Sessions back" looked for 5 candles back alone, and a name of the program in the answer's note (the user, 2026-12-27) | KS-21, KS-35 |
| M1521 | A candle known in part shown as the whole candle: a partial sum under the day's name (crypto audit, 2026-12-27) | KS-14, KS-24 |
| M1522 | A day's change measured against the close of two days before, every morning (crypto audit, 2026-12-27) | KS-16, KS-21 |
| M1523 | Data that stood still under "Live": five paths that asked whether the messenger lives (crypto audit, 2026-12-27) | KS-14, KS-24 |
| M1524 | One period read from other rows on other timeframes, unsaid (crypto audit, 2026-12-27) | KS-16, KS-23 |
| M1525 | A funding rate and a "none liquidated" nobody had written down (crypto audit, 2026-12-27) | KS-14, KS-19 |
| M1526 | A day's file that never comes would have ended the corrections (crypto audit, 2026-12-27) | KS-19 |
| M1527 | Sentences that said something else than the figure beside them (crypto audit, 2026-12-27) | KS-21 |
| M1531 | The Strategy Monitor's server: a dead engine nobody was told of, figures that changed after the fact | KS-12, KS-21, KS-24 |
| M1532 | The strategy engine: a condition named by the wrong road, one ticker that starved the others, a typing error that ran as another setup | KS-21, KS-22, KS-24 |
| M1533 | The Strategy Monitor's page: "buys" of a signal not taken, 10,000 saved as 10, the fourth condition cut, a failed read never asked again, the focus and the scroll lost | KS-01, KS-03, KS-06, KS-10, KS-11, KS-21, KS-22 |
| M1535 | The daily and 4-hour candles of a coin's first years are not its exchange's (crypto audit, 2026-12-27) | KS-23 |
| M1537 | Nobody was told when the daily price job did not run (crypto audit, 2026-12-27) | KS-29 |
| M1539 | A strategy message with no linked Telegram was dropped in silence, and the page did not say so | KS-21, KS-24 |
| M1544 | The Screener's fields 16 px beside 13 px on a phone: M1505 on the page it had not been searched on (its author, 2026-12-28) | KS-07 |
| M1550 | A line twice as thick as the others under a table: two lines side by side (found by the user, 2026-12-28) | KS-43 |
| M1555 | A time, a broker or a distance said in a question is dropped without a word | KS-44 |
| M1556 | The timeframe named once taken for one condition only (found by the user, 2026-12-28) | KS-44 |
| M1557 | A box that names the event and not the indicator, in a table shaped for the first four strategies (found by the user, 2026-12-28) | KS-21, KS-19 |
| M1558 | The probe took a colour-mixed ground for none and failed a head that was right | KS-29 |
| M1559 | A setting named twice in one figure is read as the last one, without a word | KS-44 |
| M1560 | One legal shape of a setup that crashed the engine, a row with another chain's stop, words that contradicted their state (check round, 2026-12-28) | KS-21, KS-23, KS-24, KS-15 |
| M1561 | The Setups table wider than its card, rows that moved under the pointer, two averages in one colour, Long and Short unsaid (check round, 2026-12-28) | KS-04, KS-05, KS-08, KS-09, KS-10, KS-36, KS-42 |
| M1562 | A setups file that took wrong entries, and wrong changes no test noticed (check round, 2026-12-28) | KS-19, KS-22, KS-29, KS-30 |
| M1563 | A moved stop or target applied to the prices from before the decision | KS-18 |
| M1564 | One figure that cannot be traded froze a whole account and every AI's page; a missing funding rate read as 0 | KS-14, KS-22 |
| M1565 | A text for the AI that calls a drawn band unusual, names no direction, and drops an argument it does not know | KS-21, KS-18, KS-44 |
| M1566 | A trade's chart that stays as it was when it was opened; a total of the newest 200 rows | KS-11, KS-21 |
| M1567 | "In the last so many days" of net buying by type of broker is answered by the newest day alone, without a word | KS-44 |
| M1568 | A hover raised one series over another and hid its colour: opened shorts read as opened longs (the user, 2026-12-28) | KS-08 |
| M1569 | "Stochastic" can be read as Stochastic RSI; the figure is EDGE Stochastic's | KS-21 |
| M1570 | The chart moved 20 px as the pointer went over its candles: the Strategy Monitor's at 1040 to 1280 px, Pattern Scan's zoomed out at every width | KS-09 |
| M1571 | "Above a line in the last N days" counts a day on which the two were equal | KS-44 |
| M1572 | A line of two pixels above "Show all": a hidden row of the table still drew its line, after M1550 | KS-43 |
| M1574 | A message said that paper buys, and nothing told that it did not | KS-21 |
| M1575 | "Buy signal" for signals that may sell short (the user, 2026-12-28) | KS-21 |
| M1576 | "How many days in three months" is answered with months | KS-44 |
| M1577 | The sentence above a table says the opposite of its figures | KS-21, KS-16 |
| M1578 | "From the last answer" is said of a screen that finds other stocks | KS-21 |
| M1579 | A test of net buying is set beside other years, and a past day answers of stocks and figures it did not have | KS-18, KS-16, KS-14 |
| M1580 | The Screener's round keeps 1.6 GB after it fails, and 150 MB of documents while it calculates | KS-39 |
| M1581 | A stock that has not traded for months, or whose price holds a split, stands in the answers as today's | KS-21, KS-14 |
| M1582 | Words of a question read as other days, another ratio or data that is not there | KS-44, KS-21 |
| M1583 | One broker's single day in every stock could be had by taking one stretch from another | KS-24 |
| M1584 | A line that held some days ago is told with today's distance | KS-21 |
| M1585 | A question about the stocks of the last answer is asked back, or narrows them without a word | KS-44 |
| M1588 | "Kapan BBCA turun lebih dari 2%?" is refused, though the change of each day is there | KS-24 |
| M1589 | The Screener page's browser tests did not start: the engine in one file did not find a file it read by its place | KS-24 |
| M1590 | What moves the IHSG is told by full market cap, which is not how the IHSG is weighted | KS-21, KS-19 |
| M1591 | A version put back answers a kept conversation of the newer one as something else | KS-44, KS-16 |
| M1594 | A question about one stock is answered with "Sebut kode sahamnya" though it names it | KS-14, KS-26 |
| M1595 | A question the AI Screener could not answer is gone: not in the history, and unknown to the next question | KS-44, KS-10 |
| M1596 | The card of a topic puts a figure at one edge and its name at the other | KS-02, KS-40 |
| M1597 | The connector refuses a field by a name the caller did not write | KS-26 |
| M1598 | A timeframe that is named is left out in silence, and no card says which one it was read on | KS-44, KS-21 |
| M1599 | A question about BUAT is answered with BUKA | KS-14, KS-41 |
| M1600 | "Near its support" takes every stock that has long fallen through it | KS-21, KS-44 |
| M1601 | A table by the day adds up fewer days than its note says | KS-21, KS-16 |
| M1602 | The break-even share of a target and a stop is held against the wrong share | KS-21 |
| M1603 | A test of the past in the stocks of LQ45 does not say that the list is today's | KS-18, KS-21 |
| M1604 | What a card does not have is asked of it, and the same card comes back without a word | KS-44 |
| M1605 | An everyday word of the market ("akumulasi") is answered with "not there" | KS-26 |
| M1606 | A part of the bar of a target and a stop cut in its middle, and another share than the sentence says | KS-01, KS-15 |
| M1607 | Patterns are told by the hour of their scan, not by the day of the prices they read | KS-19, KS-21 |
| M1608 | Aggressive buying and selling has a day of its own, and no answer says it | KS-19, KS-21 |
| M1609 | What worked and what did not: a trait a signal has no figure for counts as 0 | KS-14 |
| M1610 | Days on which a condition could not yet be known count as days without it | KS-14, KS-18 |
| M1611 | A test between two days is told as "since" the first, and the length told is one nothing was held for | KS-21 |
| M1612 | A field written in another kind than it takes is dropped in silence, and another question is answered | KS-44, KS-22 |
| M1613 | What nobody foresaw reaches the caller as "Internal server error"; no call has an end; the tools have no fields while the engine is away | KS-26, KS-22 |
| M1614 | A reopened conversation leaves things out without a word: conditions past the tenth, keys of a request, questions before the sixth | KS-12, KS-21 |
| M1615 | A conversation that was deleted comes back when an answer to it was still on its way | KS-12 |
| M1616 | The proof that a public bundle holds no lab item fails on the file of the cards | KS-29 |
| M1617 | After a table is sorted by a head, "yang paling atas" is the first row of before | KS-11, KS-44 |
| M1618 | With every condition taken off, the next question brings them back | KS-11, KS-44 |
| M1619 | Conditions taken off and not yet screened: the next question speaks of stocks that were never shown | KS-11 |
| M1620 | Of conditions "one after the other" the first cannot be taken off | KS-26 |
| M1621 | After "RSI itu apa?" the next question has lost the screen above | KS-11, KS-44 |
| M1622 | The first sector of a table is not known to the next question | KS-44 |
| M1623 | A stock that has not traded for months or years is read as today's | KS-19, KS-21 |
| M1624 | "Rp 0, None" where foreigners did trade | KS-15 |
| M1625 | A stock back from a suspension: its age is counted from its return, and its weekly, monthly and past figures over the gap | KS-24, KS-16 |
| M1626 | A split the prices do not carry is not told: PRDA reads as a fall of 84% | KS-19 |
| M1627 | The average others are held against counts stocks that have stopped or whose price is torn | KS-24 |
| M1628 | "52 weeks", "1 year" and "1 month" on other candles count that many candles | KS-21, KS-16 |
| M1629 | "+374.9% in 21 days" of a stock that did not trade for months | KS-21 |
| M1630 | Stocks too young for a figure leave a screen without a word | KS-44 |
| M1631 | Tests of the past wait in one line without an end, and a weekly or past-day question waits behind them | KS-13, KS-39 |
| M1632 | The dollars set for a day do not hold | KS-39 |
| M1633 | A question asked between a table and its broker sums leaves the dictionary a day short | KS-20 |
| M1634 | A past-day question answers 500 when the broker sums are replaced under it | KS-13 |
| M1635 | `/health` says ok while the broker sums or the daily prices are not there or not brought up to date | KS-27, KS-26 |
| M1636 | "Minggu lalu" is counted from the newest prices, not from the day the person asks | KS-16 |
| M1637 | "Minggu ini" is answered with last week's broker data and nothing says so | KS-44, KS-21 |
| M1638 | Figures as computers write them: -9.32e-14, None, "True on 0 of the 0 trading days" | KS-15, KS-26, KS-35 |
| M1639 | Foreign and broker figures do not say that they are of the regular market | KS-21 |
| M1640 | A pointed question about one stock gets the general card | KS-44 |
| M1641 | A stock with no trade at all is "the lowest" or "bought most" with 0 | KS-14 |
| M1642 | A price chart 38 pixels high beside two levels | KS-09, KS-04 |
| M1643 | "MA200 BBCA di berapa?" is told its support and resistance | KS-44 |
| M1644 | Cards cut at their right edge at common widths: "-0.5%" reads "-0" | KS-01, KS-36, KS-05 |
| M1645 | In a small panel the day of the broker figures is hidden: those of 23 December stand under "That day" of the 28th | KS-01, KS-21 |
| M1646 | "Today" is said of broker figures of an earlier day and of a past day | KS-21 |
| M1647 | Refusals name fields the caller does not have: "Send sh 0" | KS-26, KS-35 |
| M1648 | 21 days beside one another at 800 pixels: "+323+283+251" | KS-01 |
| M1649 | Wrong kinds answer 500, weekly counts answer 500, and one long word holds the service for 2.7 seconds | KS-22, KS-24 |
| M1650 | A round killed for memory says "code null" and leaves its files in billed memory | KS-26, KS-39 |
| M1651 | Small words of the answers: the average alone, days without a year, English commas, "the first 1 stocks", two bases of a distance | KS-21, KS-23 |
| M1652 | Small readings of the chart: no year on a chart of years, "foreign -0.0B", names on one another, nothing on a tap, half rupiah on the axis, the support's candle not in the picture | KS-08, KS-21, KS-15 |
| M1653 | When the file of the cards does not come, what stands under the card is lost too, and earlier answers stay broken | KS-24 |
| M1654 | "Ask again" after a failure asks without the chosen context | KS-11, KS-44 |
| M1655 | Suggestions that drop the stock or change the language, and a focus lost with the button pressed | KS-26, KS-10 |
| M1656 | Names people use are refused: "RSI" in explain, IHSG beside stocks, the average "of IHSG", a stock of a company's name | KS-26, KS-21 |
| M1657 | "Saham gocap" finds nothing while about a hundred stocks trade under Rp 50 | KS-26 |
| M1658 | One broker's single day in a hundred stocks, and a table of a stock's brokers, can be pulled through the connector | KS-31, KS-24 |
| M1659 | The live site's engine is watched by nobody since the beta has its own, and prices that stop coming raise no alarm | KS-27 |
| M1660 | A price day with a part of the market is taken as whole; the rest is said not to have traded | KS-19 |
| M1661 | The publisher reads all 3,484 intraday series again on every run after the day's load: about 6 of its 8 minutes, nothing written | KS-13 |
| M1662 | A line that decides no figure makes the whole table be calculated again: 15 minutes, 3.2 GB of 4 | KS-20, KS-39 |
| M1663 | On the live engine's 5 GB volume the newer engine would throw away every stock's file at each round | KS-27, KS-39 |
| M1664 | "Foreign only" of Nego and Cash share counts buying alone, and of top buyers minus sellers divides by foreign buying | KS-17 |
| M1665 | The AI Screener's answers go out without the check of a plan or its number of stocks, and the stocks left out of a screen pass that number | KS-24 |
| M1666 | Support and resistance on 1-hour, 4-hour and 15-minute candles came without a chart, and one or a few figures of a stock stood in a bare table | KS-44 |
| M1667 | The test of the services' watch patterns red on main: a file the new Screener's engine is built from was not in its list | KS-24 |
| M1668 | The brokers of a stock stood without the stock's logo, in rows of two lines and with one thicker line, unlike the agreed mockup | KS-38 |
| M1669 | The left menu's page icons 34 px apart, the icons under them 40, on a window too short for both (the user, 2026-12-29) | KS-40 |
| M1670 | Who bought was read narrower than asked: "tiap broker" refused twice, "asing lewat broker apa" told of every client, a broker or a condition beside it dropped; OBV and the like could not be drawn | KS-44, KS-26 |
| M1671 | The connector's rule on a named broker could be got round: two stretches a day apart, a second stock beside twelve brokers, a table of groups naming 104 stocks | KS-24, KS-22 |
| M1672 | Two periods under one label: "10 days" by clients, of several brokers, by investor or on a past day were the market's, all others the stock's own | KS-21, KS-23 |
| M1673 | From January a longer question about a stock would be answered from the few days a shorter one had read | KS-20 |
| M1674 | After a chart or a table "itu timeframe berapa?" was answered with the screen before it, and what cannot be answered ended there | KS-11, KS-26 |
| M1675 | What fails or goes missing behind the Screener was not told, or with another failure's reason; and the publisher read every series' whole history again each load day | KS-26, KS-13, KS-20 |
| M1676 | A test of the past counted days on which nobody could buy, and "any day" from before a signal could exist | KS-18, KS-21 |
| M1677 | The month a stock rose most often was one of two equals, and only one was named | KS-21 |
| M1678 | A note named days the figures are not of, and broker data of one day was joined with prices of another without a word | KS-21, KS-44 |
| M1679 | Supertrend "2,807% below": a line under nothing taken for a price | KS-14 |
| M1680 | The new chart and table left out what every other card says: that a stock stopped, that its price is torn, that a week goes on, why a place is empty, which line a figure is of | KS-24, KS-21 |
| M1681 | The page: names over figures, "0" for what is not nothing, heads cut with their timeframe, two lines of a pane without a name, and five smaller ones | KS-08, KS-15, KS-01, KS-10, KS-42 |
| M1682 | `edge-bff-pages` red once on main: one test read a file another test had planted in `terminal/src` and taken away | KS-29 |
| M1683 | A ranking stood in a column without its broker beside conditions on others: "Net buying (CC)" and "Net buying" | KS-21, KS-24 |
| M1684 | A stock back after a pause had a broker signal "today" that was 18 days old, and figures of broker data beside a screen did not say their last day | KS-21, KS-24 |
| M1685 | "Foreign flow per sektor minggu ini" on a Monday was "cannot", and "minggu ini" of institutions one day; four smaller ones of the last 30 questions | KS-44, KS-26, KS-21 |
| M1686 | The last day of the broker data was told twice in one answer | KS-21 |
| M1687 | The AI Screener cannot add a column: "tambahkan 5 days change" became a condition, "saham2 tsb" 5 of 10 stocks, and "tambahkan kolom 5 days change" was not read at all | KS-44, KS-26 |
| M1688 | "Keluarin chartnya bisa?" was answered with "di luar yang bisa dijawab: chart", though one stock can be drawn (the user, 2026-12-29) | KS-26 |
| M1689 | On a phone two long heads took the logo from every row of a list; then a code lay under the first figure at 360 px | KS-24, KS-08 |
| M1691 | A page imported a file of another page that its image did not copy: the deploy failed | KS-24, KS-29 |
| M1692 | A period counted by the chart's candles: weeks for five days, "24h" of three hours, rows between two candles lost (audit of five, 2026-12-29) | KS-16, KS-23 |
| M1693 | Weeks before the data read 0 and NaN; an axis tick read as a minus (audit of five, 2026-12-29) | KS-14, KS-08 |
| M1694 | "Exact" said of a sum that is not, and limits of the data not told (audit of five, 2026-12-29) | KS-21 |
| M1695 | Rows of a contract without a price candle dropped from every sum (audit of five, 2026-12-29) | KS-16 |
| M1702 | Five tests red on `main` for a day: lists not told of new files, test files sharing one database (the agent in CI, 2026-12-29) | KS-24, KS-29 |
| M1703 | A live price made every indicator draw its whole history again: the pointer stood still up to 0.75 s (the user, 2026-12-29) | KS-13 |
| M1715 | A server that stays up reads 18 MB of JSON itself and keeps what the reading took: 200 MB a scan (the user, 2026-12-30) | KS-12, KS-39 |
| M1717 | The futures' Reference line without the contrast colour of the stocks', and nobody told (the user, 2026-12-30) | KS-24, KS-44 |
| M1721 | A figure told as the chart's own, worked out anew from a shorter list of settings than the chart's (its length alone) | KS-23, KS-44 |
| M1722 | An indicator left out of a comparison without a word, and a past day answered with today | KS-44 |
| M1724 | A shortened file held to be enough by each setting alone: a signal some candles back was missing and read as none | KS-14 |
| M1726 | Several charts with Crosshair sync: the line stood on one day in the other chart and its figures were of another (audit of three, 2026-12-30) | KS-23, KS-14 |
| M1727 | A reading that had stopped coming stood as the current one on 4h, D, W and M (audit of three, 2026-12-30) | KS-14, KS-24 |
| M1728 | A candle that was never measured was called "wajar", and an orange bar "luar biasa" without saying to which side (audit of three, 2026-12-30) | KS-21, KS-15 |
| M1729 | Late live figures were told only when something else had the page written again (audit of three, 2026-12-30) | KS-14, KS-24 |
| M1730 | The funding rate of a year was half or twice as high around a change of the payment interval (audit of three, 2026-12-30) | KS-16, KS-23 |
| M1731 | One file Binance left out held back a coin's official figures for four days, and nobody was told (audit of three, 2026-12-30) | KS-24, KS-14 |
| M1732 | The day FTX fell read as one of the calmest days for liquidations (audit of three, 2026-12-30) | KS-14, KS-21 |
| M1733 | The button that folds a pane stood over its newest figure and hid the unit (audit of three, 2026-12-30) | KS-08 |
| M1734 | Names, titles and explanations of the futures indicators that said less, or another thing, than the figure (audit of three, 2026-12-30) | KS-21, KS-24 |
| M1736 | A day of the month, or a count of days back, taken for the length of an indicator | KS-44 |
| M1737 | A list fast on a warm disk that blocked the server for 18 seconds on its cold one | KS-39 |
| M1738 | "Ritel beli" read the institutions: a word that names an indicator without the setting that makes it that | KS-44 |
| M1739 | "Positive" of a figure never below nothing took every stock of the market | KS-21 |
| M1740 | A chat opened again marked other days than it did: the days and candles it was asked on were not kept | KS-24 |
| M1741 | A field the model's form does not have was told to it; it went without a word and the number left meant another thing | KS-44, KS-24 |
| M1743 | Phrases of everyday language stood in the list of traders' words, so a plain question was read as jargon | KS-44 |
| M1747 | The settings a figure was worked out with and those its words named came from two sources: a mark, a list, a coin | KS-21, KS-44, KS-23 |
| M1748 | Traders' words led to the other side or to a neighbour of what they mean; a model's second try was not held | KS-44, KS-24 |
| M1749 | "Selain", "kemarin", numbers in words, codes in small letters and counts went missing without a word | KS-44 |
| M1750 | A number that was replaced was told only by the model's goodwill; a fault of the program was told to the model as its own | KS-44, KS-22 |
| M1751 | "SMA 35 above SMA 35", a touch that is a close, an extreme of one side under two chips | KS-21, KS-23, KS-24 |
| M1752 | Days picked on the chart were used by one kind of answer and not by the next | KS-44, KS-24 |
| M1753 | The number that is drawn told as the number there is; data that ends earlier, and a side, not told | KS-14, KS-21, KS-44 |
| M1754 | A dead button, a wait without an end, a wrong timeframe named for a file that did not load, a second table | KS-11, KS-24, KS-26 |
| M1755 | A limit on what is typed and none on what is sent; the model's sentences stood as EDGE's | KS-22, KS-26 |
| M1762 | An alert fired on an old candle, and a frozen price rang for hours | KS-45 |
| M1763 | An edited or resumed alert was deaf for the rest of its candle, and an old hit was written under its new name | KS-20 |
| M1764 | One coin without files silenced the others; about 300 pairs ended the engine | KS-14, KS-39 |
| M1765 | Longer futures alerts were judged on the open interest of the 5 minutes before | KS-14, KS-19 |
| M1766 | A weekly or monthly futures alert counted the running week into the closed one | KS-16 |
| M1767 | An alert nobody was reading stood there as "Active", and the watcher was silent | KS-45 |
| M1768 | A drawn line was read at another height than the chart shows it, or not at all | KS-17 |
| M1769 | Alerts that could never fire were accepted; the level of a running total moved with the files | KS-22, KS-19 |
| M1770 | "3 candles ago" read as "in the last 3 candles", "at least 9 candles ago" not to be asked | KS-44 |
| M1771 | An average price for a whole sector answered with "cannot"; foreign clients of brokers read as a buyer beside them | KS-44, KS-35 |
| M1772 | Prices of cheap coins were written 0, or as the same number | KS-15, KS-21 |
| M1773 | Open chart of a coin's alert did nothing; a message's link opened the timeframe used last | KS-23, KS-41 |
| M1774 | Of alerts that fired together one was announced; "sent" was written for notices nobody got | KS-45 |
| M1775 | The Alerts page called every futures condition "Futures figure" | KS-35, KS-21 |
| M1776 | A price typed 97.500 became another number without a word | KS-22, KS-44 |
| M1777 | The alert window offered what the engine does not do, and left unsaid what decides whether an alert arrives | KS-21, KS-24 |
| M1778 | In a grid the Alert button and Alt+A made the alert on chart 1 | KS-41, KS-24 |
| M1779 | Nothing said that the pinned alert engine and the page had moved apart | KS-45, KS-27 |
| M1780 | Every alert on a futures indicator made in the window was refused by the server | KS-29, KS-24 |
| M1781 | A price that touched its level between two readings, and came back, was never alerted | KS-45, KS-19 |
| M1782 | Setting a chart to another unit rewrote the alerts and kept their numbers | KS-24 |
| M1783 | While the price feed was away the clock closed candles with half their trades | KS-45, KS-18 |
| M1785 | "Which broker bought most of a sector's stocks" answered with "cannot", the figures being there | KS-44 |
| M1786 | "Paling banyak dibeli" without "asing" as soon as the days stood before it | KS-21 |
| M1787 | The model was told how to fill the form and nowhere what the data is; two rules contradicted each other | KS-44, KS-23 |
| M1790 | Positions counted from hours where the rule stands on 5 minutes: another figure in every timeframe (audit of five, 2026-12-30) | KS-17 |
| M1791 | A bar drawn under zero read as a small figure: the largest came last (audit of five, 2026-12-30) | KS-21 |
| M1792 | A condition on longer candles read the whole candle while it was still open (audit of five, 2026-12-30) | KS-18 |
| M1793 | A slow reading beside fast ones left three columns empty in the first minutes of every candle (audit of five, 2026-12-30) | KS-14, KS-24 |
| M1794 | A figure coloured by the limit of another figure, and a sentence that left a condition out (audit of five, 2026-12-30) | KS-21, KS-23 |
| M1795 | "Live" beside figures of the morning: age measured only from what had come (audit of five, 2026-12-30) | KS-14, KS-21 |
| M1796 | One step above a first setting asked for whole charts of 11 coins; the stream opened anew with every file (audit of five, 2026-12-30) | KS-13, KS-39 |
| M1797 | On a phone: a list under its own choices, a menu no finger opens, a chart below the screen (audit of five, 2026-12-30) | KS-08, KS-04 |
| M1798 | "Nothing was extreme" while it loads, a figure of other candles unsaid, a number quietly replaced (audit of five, 2026-12-30) | KS-21, KS-22 |
| M1799 | A press lost because the figure under it was written anew while it lasted | KS-10 |
| M1800 | The crosshair gone after a tap that also chose something: the browser's own mousemove after a touch taken for a mouse | KS-10 |
| M1801 | A window opened from the phone's panel lay under that panel, unseen | KS-08 |
| M1804 | "Industri telekomunikasi" read as one of two telecommunication industries | KS-44 |
| M1805 | A table's note counted to a day after its figures end | KS-21, KS-23 |
| M1806 | "Kapan AK beli unusual?" told as not there: the word was held to an indicator that knows no single broker | KS-44 |
| M1807 | The declared Railway configuration behind the live one: applying it would delete the beta's engine | KS-23 |
| M1808 | A question of how low a figure went between two crossings: no kind of answer has a place for it | KS-44 |
| M1809 | A sequence of events screened over 20 days or over 5, and "divergence" as one of two figures, by the wording alone | KS-44 |
| M1810 | "Net sell" told as open to four readings where the question names the seller | KS-21 |
| M1811 | The side a question asks for read as the other side it names | KS-44 |
| M1812 | An answer that was cut off taken before a whole one still being written, because it came first: the question then told as one that cannot be answered | KS-24 |
| M1813 | A thing to take off called by its name on the page, and another taken off: the reader knew it by the name of its form | KS-44, KS-21 |
| M1814 | An average price over shares of before and after a split, the status that said so not read | KS-21, KS-24 |
| M1815 | What one answer can show refused beside another; a table that cannot be put in the order of its own column | KS-24, KS-44 |
| M1816 | Three brokers asked for by name, a sum without a name shown | KS-44 |
| M1817 | A ranking by a figure every stock of the list has the same of | KS-21 |
| M1818 | "Cannot" for a week the broker data does not reach yet: the model told of the gap and not of the way out | KS-26 |
| M1819 | "Asing lewat YP" told and drawn of all of YP's clients: a setting one of two sources does not know | KS-44, KS-24 |
| M1820 | "Rp 2,156 triliun": one of the two marks of a number turned to Indonesian | KS-21, KS-07 |
| M1821 | Two figures of opposite signs held against each other: no answer after 51 s, for "minus" is true of all of them; a condition added to a list refused by its form | KS-44, KS-26 |
| M1822 | The day's money looked at in one step and booked in a later one: 30 questions at once found it unspent | KS-22 |
| M1823 | "Paling sering beli" answered with who bought most, without a word | KS-44, KS-21 |
| M1824 | Exhaustion wrote 0 where nothing could be counted | KS-14, KS-21 |
| M1825 | A liquidation of eight cents was "unusual" on a quiet coin | KS-14, KS-19 |
| M1826 | Exhaustion said more than it had read: "shorts crowded" while most accounts were long | KS-21, KS-45 |
| M1827 | An alert silent when a sign could not be told just before the mark | KS-45, KS-26 |
| M1829 | The first answer over a chart without its sentence, the model's line on top, until a file had come | KS-09, KS-24 |
| M1830 | Two checks of main red for most of a day: a commit made on live alone, a key left in a list | KS-29, KS-31 |
| M1833 | A breakout that ended on the very candle another began was not told, nor counted | KS-24, KS-14 |
| M1834 | The name of the next resistance stood under a broken level's line and tick, or under a badge | KS-08 |
| M1835 | On a phone the sentence of a share's three panes was cut in the middle of a figure | KS-01 |
| M1836 | A day whose second file came after the next day's was never read | KS-45, KS-14 |
| M1837 | An alert only written down held back the real one | KS-45 |
| M1838 | A coin's alert made while a candle ran rang at once for the candle before | KS-45, KS-21 |
| M1839 | An alert of a price and a day's figure was taken for one on a line | KS-24, KS-21 |
| M1840 | An alert's email told "Value: 1, Compared with: 0.5" | KS-35 |
| M1841 | "Weak ones before it" counted breakouts whose strength could not be known | KS-14, KS-21 |
| M1842 | "0.19 ATR above resistance" of a price that was below it | KS-21 |
| M1843 | A resistance below the price (V2) | KS-21 |
| M1844 | "No usual move to compare with yet" after years of data | KS-21, KS-14 |
| M1845 | Exactly half an ATR was away or not by the rounding of a sum | KS-15 |
| M1846 | "Retest failed" of a price that never left its level | KS-21 |
| M1847 | A day without broker rows counted as a day without trades | KS-14 |
| M1848 | The breakout of a running candle followed the futures figures, not the price | KS-45, KS-24 |
| M1849 | A retest still waited for had the colour of "this support is not there" | KS-21 |
| M1850 | "So is the price beside it." in an alert window without a price beside it | KS-21 |
| M1851 | The colour legend's close button stood alone on a second line | KS-36 |
| M1852 | A share's count drawn in 15 px when three panes stand together | KS-02 |
| M1853 | The next resistance named on a running candle was the one of the candle after it | KS-16, KS-21 |
| M1854 | Three indicators on the Terminal that the Screener, the AI and the connector knew nothing of | KS-24, KS-29 |
| M1855 | A ranking asked for beside its own event, so no stock was left; a refusal that named another cause | KS-22, KS-26 |
| M1858 | Three indicators of a coin that could not be added: the window found an indicator by its name, and a share's has the same one | KS-24, KS-29 |
| M1859 | Names beside rows larger than the title, and pushed onto the row of another | KS-02, KS-21 |
| M1860 | Two lines of the AI's rules called a thing not there that another line teaches | KS-23, KS-30 |
| M1861 | A number said of each sector read as one of the stocks; a limit written beside the figure left out without a word | KS-22, KS-44 |
| M1862 | A list of lab items read by another page, unknown to the guard that stands in the Terminal's tests | KS-24, KS-29 |
| M1863 | "Median" answered with an average, "minimal 10" with more than ten, "tampilkan sahamnya" with the same table again | KS-22, KS-44 |
| M1871 | One class name for a row of a window and for words only a screen reader hears: the rows 1 by 1 pixel | KS-24, KS-29 |
| M1872 | Every value of the past held for every rule: the process out of memory at some fifty | KS-13 |
| M1874 | The score of an hour ago made with a candle that still ran then | KS-18 |
| M1875 | A chart asked first took the signals from the table's answer | KS-20 |
| M1877 | On a touch screen the mark of the open tab stood over its word | KS-08 |
| M1878 | Brokers can be ranked by net buying alone, though the loss of each is kept | KS-24 |
| M1879 | One timeframe for all conditions of a mark; daily read on the chart's own candles without a word | KS-24, KS-44 |
| M1880 | The figure asked for stands out of sight and the sentence tells another | KS-21, KS-44 |
| M1881 | A check that compares with the table above made it with the new question, and refused a right answer | KS-22 |
| M1882 | Buttons under a table in the other language, or that change nothing, or lead elsewhere than they say | KS-21, KS-23 |
| M1883 | A note written before the program put the answer right, shown against its own table; brokers named beside one another as columns with the same heads | KS-21, KS-24 |
| M1884 | A migration grants two tables, and the login script's list was left as it was | KS-24 |
| M1885 | Six browser tests of the phone's look never ran in CI | KS-29, KS-24 |
| M1886 | A test failed on what a test of another file had left | KS-29, KS-23 |
| M1889 | A rule of the prompt forbids what the program can do since, so the first answer is "cannot" | KS-23 |
| M1890 | No axis of a lightweight-charts chart could be stretched by a finger | KS-24, KS-29 |
| M1891 | On a tall phone the Terminal's price column was wide again | KS-05, KS-29 |
| M1892 | A trade of a strategy off the table: its name a code, its prices 0.00 | KS-14, KS-35 |
| M1893 | One entry price in a message for two strategies that went in at two; no message with a time | KS-21, KS-24 |
| M1894 | An order filled at its own price where the price had jumped over it | KS-23 |
| M1895 | The conditions of a row over each other on a low laptop window | KS-08, KS-36 |
| M1896 | A close judged on a figure whose feed still asked for it | KS-27 |
| M1897 | Futures figures that stopped, shown as today's beside candles that go on | KS-45 |
| M1898 | Two reasons for a signal without a trade that nobody was told | KS-24, KS-45 |
| M1899 | "Runs again" said of a dead engine because another one reads the same coin | KS-27, KS-45 |
| M1900 | A switch turned while one engine was silent erased the settings of its setups | KS-20, KS-24 |
| M1901 | An entry read hours late taken as a trade | KS-24 |
| M1902 | A signal's message given up after two and a half minutes, beside "linked" | KS-45 |
| M1903 | Two versions of one strategy with a trade each on one coin | KS-24 |
| M1904 | An answer that took longer than the wait thrown away and asked for again; a slow engine holding the other up | KS-13 |
| M1905 | A migration's grants missing from the list of what the login may reach | KS-24 |
| M1906 | A past counted with trades that overlap, beside an account that never holds two | KS-23 |
| M1907 | A trade no longer followed where its entry candle is missing from the data | KS-19 |
| M1908 | A pause between a signal and its entry that did not stop the purchase | KS-24 |
| M1909 | A close judged on another coin's candle of before | KS-24, KS-45 |
| M1910 | A rule's "one trade a coin" that Paper never read | KS-24 |
| M1911 | A signal gone before its entry, bought all the same | KS-24 |
| M1912 | A declined signal that waited for another's price | KS-24 |
| M1913 | An entry hours after its signal on a quiet coin | KS-23 |
| M1914 | One broken row that stopped every strategy | KS-14 |
| M1915 | Rows gone, a message lost and a taken-off strategy bought when something came back | KS-20, KS-45 |
| M1916 | A message id made of names | KS-20 |
| M1917 | A coin two engines read, shown as the stopped one has it | KS-27, KS-45 |
| M1918 | A stop told when its candle closed | KS-45 |
| M1919 | Two measures of R side by side | KS-23 |
| M1920 | The risk an AI chose, read by nobody | KS-24 |
| M1921 | EDGE's own absence, told by nobody | KS-45 |
| M1922 | A press lost to a redraw | KS-10 |
| M1923 | A table measured anew for every letter typed | KS-13 |
| M1924 | A limit of coins measured on an older build | KS-39 |
| M1925 | A limit checked in another transaction than the write | KS-22 |
| M1926 | Words made for one strategy told of all | KS-21, KS-35 |
| M1927 | A window and tables made with four rows and prices of five digits, then nine rows and a coin of eleven: rows over each other, two prices in one | KS-01, KS-08 |
| M1928 | An entry known when its candle opened and told when it closed, five minutes later | KS-45 |
| M1930 | One engine asked for what two know | KS-27 |
| M1931 | No candle at all, left out of the search for the engine behind | KS-45 |
| M1932 | A signal judged by the other engine | KS-27 |
| M1933 | A feed that stopped, told as a market that did | KS-45 |
| M1934 | Remembered before it was written, the third of three | KS-24, KS-45 |
| M1935 | One moment for all figures of a contract | KS-21 |
| M1936 | None left, told as back | KS-45 |
| M1937 | A stand-in without an end | KS-45 |
| M1938 | A message key without its moment | KS-20 |
| M1939 | A share sent after its limit | KS-23 |
| M1940 | A drag cut by a redraw | KS-10 |
| M1942 | A question for the bullish patterns of a stock on 15m and 1h was answered with its whole card, daily and bearish ones too | KS-44 |
| M1943 | A text chosen in an older answer was sent without that answer, and the question was answered from the newest list | KS-41, KS-44 |
| M1944 | One broker's foreign clients at a loss: refused in a list of stocks, though the table by broker has the same figure | KS-24 |
| M1945 | A refusal that holds out a question which is refused as well | KS-26 |
| M1946 | Trade flow known to the calculator and not to the test of the past; the refusal does not say so | KS-24, KS-26 |
| M1947 | A word of an indicator's own name taken for a stock (EDGE Support/Resistance, the stock EDGE) | KS-24 |
| M1948 | How far an indicator moved answered with how far the price moved, without a word | KS-44 |
| M1949 | A right answer of the model is turned away by a rule of the program, and the one written in its place is not checked | KS-23 |
| M1950 | A card as wide as its head, its table as wide as its words: the lines of the rows end short of the edge | KS-02 |
| M1951 | The side said beside a word ("... band bawah", "breakout ke bawah") read by nobody | KS-24 |
| M1952 | A stretch of time the question names, left out by the form and told otherwise in the note | KS-24 |
| M1953 | The panel that was asked for missing under its candles, and nothing said | KS-24 |
| M1954 | A figure under the name of four, without which of them it is | KS-24 |
| M1955 | "The largest days": the newest were marked | KS-24 |
| M1956 | A conversation that waits for a file only one kind of its answers needs | KS-09, KS-24 |
| M1960 | A question about one stock answered with a list it is not on | KS-24 |
| M1961 | A page test that holds the page to seconds, red on a slow machine | KS-29 |
| M1962 | A share of money at a loss written with a plus, as if it had risen | KS-21 |
| M1963 | A test whose questions together pass what one person may ask in 10 seconds, on a quick machine only | KS-29 |
| M1964 | After a small rights issue or bonus the Screener told nearly every buyer at a loss | KS-24 |
| M1965 | The chat beside the chart told Trapped Buyers 50 points too low | KS-21 |
| M1966 | An alert on Trapped Buyers with "Selected brokers" and none chosen was taken and stayed silent | KS-45 |
| M1967 | The foreign and domestic alerts of Trapped Buyers were offered by a setting that is not read | KS-24 |
| M1968 | Trapped Buyers waited for a file it does not read | KS-19 |
| M1969 | Choosing "Foreign vs domestic" on the chart let an alert on Trapped Buyers fall behind | KS-24 |
| M1970 | Trapped Buyers was counted again at every live price, for nothing | KS-13 |
| M1971 | The chat ignored where the person lets the full colour begin | KS-23 |
| M1972 | An empty Trapped Buyers said "nothing to measure here" where it lacked history | KS-21 |
| M1973 | A form refused where only one thing can be meant | KS-24 |
| M1974 | A question back that takes the broker and the length out of the question | KS-44 |
| M1975 | Three months asked, 21 days looked at, and nothing said | KS-44 |
| M1976 | A week told with the sum of 20 days | KS-21 |
| M1977 | The reason of a refusal thrown away for a general line | KS-26 |
| M1978 | A question after an answer forgets its figures or its periods | KS-44 |
| M1979 | A new indicator missing from the window it is added from: its family was none of the list's, and a check that presses the rows there are sees none missing | KS-24, KS-29 |
| M1987 | A line that began on a later candle than its swing: the candle was looked up again by its price, and prices repeat | KS-16, KS-23 |
| M2010 | Three months written in a condition and told since 2025, without a word | KS-44 |
| M2011 | The words of a part stand over the border of its box where the chat is narrow | KS-04 |
| M2012 | A row that is opened says other figures than the row; an explanation of another stock, type of broker or year than it names; Rewind and Branch where the history holds other questions than the page | KS-44 |
| M2013 | The AI's instructions teach one thing twice and differently; a word means another thing by its spelling | KS-23 |
| M2014 | Nearly every longer answer of the AI asked for twice, by a limit that was never measured again | KS-39 |
| M2015 | The connector's limit held EDGE's own page too: three days answered with five | KS-24 |
| M2017 | A check left out because another seemed to hold the same, and a suite grown up to its time limit | KS-29 |
| M2018 | A question that narrows the marks above answered as a new one: the first condition gone; the days of one stock knew no order of events | KS-44, KS-24 |
| M2019 | Whether a question is new or goes on settled by lists of words, in the rules and in the program | KS-44 |
| M2020 | Sixteen defects of questions that go on and of Alt+S: a condition compared by a list of fields, a mark's name read without the word before it, one case of several built | KS-44, KS-24 |
| M2021 | One state kept in two forms, and "within" read as two things: a link that is missing, or gives 1 of 17 days | KS-23, KS-44 |
| M2022 | Two steps in a row were drawn as one candle | KS-21, KS-20 |
| M2023 | A step met by its second alternative was shown, drawn and stored with the figures of the first | KS-24 |
| M2024 | Right after its signal a row said that the trigger had passed | KS-21 |
| M2025 | That an SMI cross did not happen was written as if it had | KS-21 |
| M2026 | The count of a strategy could come from an engine that does not know its rule | KS-24 |
| M2027 | A mistake in the entry of a strategy's file was taken without a word | KS-22 |
| M2028 | The way back of the ten strategies would have left their open trades unwatched | KS-30 |
| M2032 | A missing figure could let a signal through that came too late | KS-14 |
| M2033 | A question over the period just picked answered of the marks taken off before it | KS-44 |
| M2034 | A question read in part handed to the model as if whole: it thinks to the end of its room and is asked again | KS-44 |
| M2035 | A record named a commit of the session branch, which `main` never holds | KS-29 |
| M2036 | "Which patterns are there" of two stocks answered as a filter: a column took numbers alone, and one stock was gone | KS-44 |
| M2037 | A new question answered over the stocks of the list above it: two parts of one form denied each other, and nobody held them together | KS-44 |
| M2038 | The columns a person chose on the Screener page never came: the sender named the parts it passes on, and a part added later was not among them | KS-44 |
| M2039 | A split stock 64% under what its brokers paid: lots of before and after the split added together, in the one reader that did not ask for their basis | KS-19, KS-24 |
| M2040 | A change made by hand in an answer lived in the open page alone: loaded again, gone back to or branched, the answer was the old one | KS-12, KS-24 |
| M2041 | The stocks of a table taken off by hand, and with them the mark that leaves out stocks that stopped trading | KS-24, KS-44 |
| M2042 | A condition changed by hand to the top 3, its two columns still of the top 6 | KS-24 |
| M2043 | A Saturday told as the last day of the broker data, which goes on for a month | KS-21 |
| M2051 | The page said "Signal already given" before any signal | KS-21 |
| M2052 | The marks of "in the last 7 candles" stood on a candle on which the condition did not hold | KS-16 |
| M2053 | The chart of a trade drew the liquidations of the other side under the mark of its signal | KS-24 |
| M2054 | Five ways in which "Now", "Needs", "Waiting" and "Time left" said something else than the rule | KS-21, KS-15 |
| M2055 | Triggers that have to begin on the candle of the signal were told as conditions that only have to hold | KS-21 |
| M2056 | Two moments between a signal and its trade in which Paper bought what it should leave out | KS-24 |
| M2057 | A stop touched in a five-minute candle the publication lacks was missed | KS-24, KS-19 |
| M2058 | Four small faults of the way in for a strategy from a file | KS-22, KS-26, KS-30 |
| M2059 | The last condition of a long list was cut where the list scrolls | KS-03 |
| M2060 | RP Saat BTC Kuat was judged on an old candle of BTC when the new one had not come | KS-45 |
| M2061 | A strategy could signal one candle late where the figure of the candle before was missing | KS-14 |
| M2062 | A figure of the contract that never came stood on the page as the one of the hour before, and nobody was told that the close was not judged | KS-45, KS-14 |
| M2069 | An alert of the price against Buy VWAP · Anchored was saved, shown as active, and never read | KS-45, KS-29 |
| M2070 | The alert engine held every stock's broker data all day for alerts that read it once | KS-39 |
| M2071 | Another view of the same figures ended an alert's following, and a message said so wrongly | KS-21 |
| M2073 | An alert on a line drawn in a pane was compared with a figure the pane does not draw, or at another height | KS-41, KS-24 |
| M2074 | No line could be drawn in the pane of an indicator whose first line is off | KS-24 |
| M2077 | What brokers paid read the disk in thousands of small pieces: a blink on the agent's machine, 14 seconds on the service's volume over a network | KS-39, KS-13 |
| M2078 | A column of the RSI of 10 candles stood under "RSI 9", and went to the Screener as the RSI of 9: the reader of a figure's name knew its choices, not the number beside them | KS-21, KS-24 |
| M2079 | PPGL stood in the Screener page's list and not in the answer in words: whether an undecided split lies within the days was judged by the days asked for in one place and by the first day with a deal in the other | KS-21 |
| M2080 | A past asked for while the worker had just started was counted on 300 days and passed for all of it | KS-45, KS-14 |
| M2081 | On a phone two words of a strategy's card ran together | KS-01 |
| M2082 | One question for the top brokers read 24,542 small pieces of the disk while nobody else was answered (18.6 s), and what it read stood as 0.9 GB of memory for 17 minutes | KS-39, KS-13 |
| M2083 | The connector's instructions named the loaders' line, which the connector refuses: one text for two readers, one of whom has less | KS-24, KS-23 |
| M2084 | "The menu could not be opened. Try again." on a page older than the site, whose file was gone for good | KS-26, KS-27 |
| M2085 | The names beside the loaders' line were those of the day before, where prices and broker data end on one day: one reading told three columns and kept the names of its last step | KS-21, KS-23 |
| M2087 | The Heatmap of Liquidation Levels counted all levels again at every change of the price scale, and drew them as a thousand pieces a frame: a zoom held a slow computer up 135 ms; the first cure was told as enough on one run | KS-13, KS-29 |
| M2088 | The list of who may read a coin's contract ended one indicator early; the test that holds it had been skipped without a database and read as passed | KS-24, KS-29 |
| M2089 | At 360 px the legend of Liquidation Levels had no room for its two distances: looked at with one day's figures, at 390 px | KS-01 |
| M2091 | A trade put back where its rule has it was still called "adjusted" | KS-21 |
| M2092 | A chip's menu waited for the way to the service and back at each press, and twice after each choice, though all of it was known before | KS-13 |
| M2093 | The menu of MACD in rupiah: ten numbers with a unit that is none, six without theirs, two rows or choices of one name; a column of MACD rounded to 0 | KS-21, KS-07 |
| M2094 | A card began with the last choice of its filter and the AI's menu with the first; candles offered that are always refused; starting numbers that pick nothing out; settings that change nothing | KS-21, KS-23 |
| M2098 | A card with a coloured strip along its top reads as made by an AI (the user, 2027-01-03) | KS-46 |
| M2099 | A choice in a stock's card pulled the card to its top (the user, 2027-01-03) | KS-10 |

### Checker findings with no ERRORS entry

The rows of `verification/records/recheck_ledger.json` whose run is a checker's and that name no ERRORS entry, by key
(run plus finding id), under their class. A new such row adds its key here in the same task.

- **KS-01**: `check/C1207/C1207-D01`, `check/C1207/C1207-D07`, `check/C1207/C1207-E04`, `check/C1207/C1207-E07`, `check/C1207/C1207-F09`, `check/C1207/C1207-H08`, `agents_20261223-refine-r1/A2-F9`
- **KS-02**: `check/C1207/C1207-H11`
- **KS-03**: `check/C1207/C1207-J04`
- **KS-04**: `example-mode/wf_ce647f0d-9a8/view-layer-shell-radar-scrollbar-hidden`, `check/C1207/C1207-D02`, `check/C1207/C1207-J02`
- **KS-06**: `check/C1207/C1207-D06`, `check/C1207/C1207-J05`
- **KS-07**: `check/C1207/C1207-D09`, `check/C1207/C1207-E02`, `agents_20261215-mcap/E-05`, `agents_20261226-cp-consistency-r1/E3-3`, `agents_20261226-cp-consistency-r1/E3-4`
- **KS-08**: `check/C1207/C1207-D08`, `check/C1207/C1207-E06`, `check/C1207/C1207-F10`, `check/C1207/C1207-H01`, `check/C1207/C1207-J01`
- **KS-09**: `check/C1207/C1207-J03`
- **KS-10**: `check/C1207/C1207-D04`, `check/C1207/C1207-D05`, `check/C1207/C1207-E03`, `check/C1207/C1207-F05`, `check/C1207/C1207-H07`
- **KS-11**: `check/C1207/C1207-H02`, `check/C1207/C1207-H06`, `check/C1207/C1207-I02`, `check/C1207/C1207-I04`
- **KS-12**: `check-3c/wf_02484734-f40/C3-6`, `a2-3e/wf_0f14e7f0-edd/SHELL-1`, `a2-3e/wf_0f14e7f0-edd/SHELL-2`, `example-mode/wf_33a88511-3e1/pages-shell-example-no-reread`, `example-mode/wf_33a88511-3e1/pages-shell-backtest-panel-state`, `wf_c72ae04c-a73/round:SERVE-2/SERVE-4/CAT-5`, `round-2026-11-22/round:C3-6`
- **KS-13**: `check/C1207/C1207-F06`, `check/C1207/C1207-H03`, `check/C1207/C1207-H04`, `check/C1207/C1207-H05`, `check/C1207/C1207-H12`, `agents_20261224-all-r1/A1-F4`, `agents_20261230-screener-audit3/process-12`
- **KS-14**: `3f/SERVE-4`, `3f/SERVE-8`, `phase4/wf_9a01b336-48e/actions-3`, `wf_c72ae04c-a73/round:CRIT-1`, `check/C1207/C1207-A05`, `check/C1207/C1207-C03`, `check/C1207/C1207-F02`, `check/C1207/C1207-F03`, `check/C1207/C1207-F04`, `check/C1207/C1207-I03`, `agents_20261230-coin-alerts-audit/A5-2-F8`
- **KS-15**: `check/C1207/C1207-A01`, `check/C1207/C1207-B02`, `check/C1207/C1207-D10`, `check/C1207/C1207-G01`, `check/C1207/C1207-G03`
- **KS-16**: `check/C1207/C1207-A06`, `check/C1207/C1207-B04`, `check/C1207/C1207-C04`, `check/C1207/C1207-G02`
- **KS-18**: `example-mode/wf_33a88511-3e1/guest-exposure-4`, `example-mode/wf_33a88511-3e1/capture-publisher-1`, `example-mode/wf_33a88511-3e1/records-promotion-1`
- **KS-19**: `check/C1207/C1207-A03`, `check/C1207/C1207-G04`
- **KS-20**: `recheck-r1/R1-5`, `3f/TR-10`, `wf_c72ae04c-a73/round:R1-5`
- **KS-21**: `live-site/wf_0799ce99-16e/visitor:F4`, `check/C1207/C1207-D11`, `check/C1207/C1207-D12`, `check/C1207/C1207-D13`, `check/C1207/C1207-E05`, `check/C1207/C1207-E08`, `check/C1207/C1207-H09`, `check/C1207/C1207-H10`, `agents_20261215-mcap/D-04`, `agents_20261215-mcap/E-03`, `agents_20261226-cp-consistency-r1/E4-1`, `agents_20261230-screener-audit3/figures-10`
- **KS-22**: `3f/CAT-1`, `3f/CAT-7`, `3f/CS-3`, `phase4/wf_9a01b336-48e/support-3`, `wf_c72ae04c-a73/3f:W2`, `agents_20261230-coin-alerts-audit/A5-3-F13`, `agents_20261230-coin-alerts-audit/A5-5-F9`, `agents_20261230-screener-audit3/abuse-2`, `agents_20261230-screener-audit3/abuse-6`
- **KS-23**: `check/C1207/C1207-A04`, `check/C1207/C1207-F07`, `check/C1207/C1207-I01`
- **KS-24**: `a2-3e/wf_0f14e7f0-edd/TL-1`, `a2-3e/wf_0f14e7f0-edd/TL-2`, `3f/SERVE-1`, `3f/SERVE-3`, `3f/L1`, `3f/L3`, `3f/L5`, `3f/L7`, `3f/L8`, `3f/L9`, `3f/L10`, `3f/CAT-2`, `3f/CAT-6`, `3f/B1`, `3f/B3`, `3f/B7`, `3f/TR-1`, `3f/TR-2`, `3f/TR-9`, `3f/TR-13`, `3f/CS-1`, `3f/CS-4`, `3f/CS-5`, `3f/TRC2-5`, `example-mode/wf_ce647f0d-9a8/guest-exposure-1`, `example-mode/wf_ce647f0d-9a8/guest-exposure-3`, `example-mode/wf_ce647f0d-9a8/guest-exposure-4`, `wf_c72ae04c-a73/phase4:page-tests-records-6`, `wf_c72ae04c-a73/round:CRIT-3`, `wf_c72ae04c-a73/round:SERVE-3`, `wf_c72ae04c-a73/example-mode:wf_ce647f0d-9a8/guest-exposure-2`, `round-2026-11-22/round:TR-2-B3`, `agents_20261223-refine-r1/A5-F7`, `agents_20261223-refine-r1/A5-F4`, `agents_20261223-refine-r1/A1-F7`, `agents_20261223-refine-r1/A1-F3`, `agents_20261223-refine-r1/A4-F5`, `agents_20261223-refine-r1/A6-F5`, `agents_20261230-screener-audit3/process-15`
- **KS-25**: `recheck-r1/R1-16`, `recheck-r2/R2-37`, `live-site/wf_0799ce99-16e/accounts:ACC-5`, `live-site/wf_0799ce99-16e/shared:SH3`, `a2-3e/wf_90d1d0d6-db9/ATK-1`, `a2-3e/wf_90d1d0d6-db9/ATK-2`, `a2-3e/wf_90d1d0d6-db9/ATK-3`, `a2-3e/wf_90d1d0d6-db9/CW-1`, `a2-3e/wf_90d1d0d6-db9/CW-2`, `a2-3e/wf_90d1d0d6-db9/A2C-1`, `phase4/wf_9a01b336-48e/gates-2`, `phase4/wf_9a01b336-48e/actions-1`, `phase4/wf_9a01b336-48e/actions-2`, `phase4/wf_9a01b336-48e/deploy-2`, `wf_c72ae04c-a73/a2-3e:CW-2`, `round-2026-11-22/round:R1-16`
- **KS-26**: `check-3c/wf_02484734-f40/C3-9`, `a2-3e/wf_0f14e7f0-edd/3E-CW-1`, `3f/CAT-3`, `example-mode/wf_33a88511-3e1/guest-exposure-6`, `example-mode/wf_33a88511-3e1/pages-shell-ended-plan-example`, `wf_c72ae04c-a73/round:L2-CAT-3`, `check/C1207/C1207-C02`
- **KS-27**: `recheck-r1/R1-2`, `recheck-r2/R2-36`, `live-site/wf_b98c2b6c-166/site:S1`, `live-site/wf_b98c2b6c-166/site:S2`, `live-site/wf_0799ce99-16e/accounts:ACC-4`, `live-site/wf_0799ce99-16e/visitor:F3`, `live-site/wf_0799ce99-16e/shared:SH1`, `live-site/wf_0799ce99-16e/shared:SH2`, `live-site/wf_0799ce99-16e/ops:F2`, `live-site/wf_0799ce99-16e/ops:F3`, `live-site/wf_0799ce99-16e/ops:F6`, `live-site/wf_0799ce99-16e/ops:F7`, `live-site/wf_0799ce99-16e/ops:F8`, `live-site/wf_0799ce99-16e/ops:F11`, `phase4/wf_9a01b336-48e/actions-4`, `wf_c72ae04c-a73/round:SH1`, `wf_c72ae04c-a73/deploy-compat`
- **KS-28**: `recheck-r2/R2-25`, `live-site/wf_0799ce99-16e/accounts:ACC-6`, `live-site/wf_0799ce99-16e/ops:F10`, `phase4/wf_9a01b336-48e/support-2`
- **KS-29**: `live-site/wf_b98c2b6c-166/data:D1`, `live-site/wf_b98c2b6c-166/switchon:S1`, `3f/SERVE-5`, `3f/SERVE-6`, `3f/L4`, `3f/L11`, `3f/B2`, `3f/B6`, `3f/B8`, `3f/TR-3`, `3f/TR-4`, `3f/TR-5`, `3f/TR-6`, `3f/TR-7`, `3f/TR-8`, `3f/TR-12`, `3f/BUN2-1`, `3f/BUN2-2`, `3f/BUN2-3`, `3f/BUN2-5`, `3f/CS-2`, `3f/TRC2-2`, `3f/TRC2-3`, `3f/TRC2-6`, `3f/TRC2-7`, `3f/TRC2-10`, `3f/CRIT-2`, `example-mode/wf_33a88511-3e1/tests-ci-4`, `example-mode/wf_33a88511-3e1/tests-ci-5`, `example-mode/wf_33a88511-3e1/records-promotion-2`, `example-mode/wf_ce647f0d-9a8/guest-exposure-5`, `example-mode/wf_ce647f0d-9a8/tests-records-4`, `example-mode/wf_ce647f0d-9a8/tests-records-7`, `phase4/wf_9a01b336-48e/actions-5`, `phase4/wf_9a01b336-48e/deploy-1`, `phase4/wf_9a01b336-48e/page-tests-records-1`, `wf_c72ae04c-a73/example-mode:wf_ce647f0d-9a8/view-layer-shell-storage-order-test-misses-reexport`, `agents_20261215-beta/B1-02`, `agents_20261215-beta/B3-04`
- **KS-30**: `live-site/wf_b98c2b6c-166/switchon:S2`, `live-site/wf_b98c2b6c-166/switchon:S5`, `live-site/wf_0799ce99-16e/ops:F1`, `live-site/wf_0799ce99-16e/ops:F5`, `3f/TR-11`, `3f/W3`, `3f/BUN2-6`, `3f/TRC2-8`, `3f/CRIT-3`, `phase4/wf_9a01b336-48e/page-tests-records-5`, `wf_c72ae04c-a73/3f:TRC2-8`, `check/C1207/C1207-A02`, `check/C1207/C1207-B03`, `check/C1207/C1207-C05`, `check/C1207/C1207-F08`, `agents_20261215-beta/B5-08`
- **KS-39**: `agents_20261227-crypto-audit/agent3-A3-6`
- **KS-44**: `agents_20261228-screener-r1/dialogue-9`, `agents_20261230-futures-audit/A3-1-F9`, `agents_20261230-screener-audit3/figures-9`
- **KS-45**: `agents_20261230-coin-alerts-audit/A5-1-F9`
