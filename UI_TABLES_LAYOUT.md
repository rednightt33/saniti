# EDGE tables and layout: the standard

The user, 2026-12-10 (EXEC-UD188-PANELS): "Untuk dokumen, kamu buat aja standar interaksi chart dan standar UI table dan
tata letak. Ensure dokumen ini ketika nanti kita deploy, di-push ke main, hal ini harus juga dibaca oleh agent ketika dia
melakukan desain." It answers what the user had to point out by hand on the Institutional vs Retail and Foreign × Domestic
windows: "kenapa gap kolom di kotak ini tidak sama?", "you always leave a blank space seperti yang saya kotakin?",
"Institutional 5, retail 5. Tapi bisa di scroll down each", "Ini ada kotak hitam. Saya minta dibuang saja", "jangan ada
gap", and a window that broke when it was resized ("I thought sudah di QA, kenapa ini masih terjadi ya?").

Every agent reads this file, with `CHART_INTERACTIONS.md`, before it designs or changes a table, a list, a panel, a
window or an HTML mockup of EDGE (`AGENTS.md`, Mandatory workflow; `.claude/skills/edge-design-system/SKILL.md`). The
design system (`.claude/skills/edge-design-system/`) gives the look (tokens, `.tbl`, 36 px rows); this file gives the
measured rules that the look alone does not guarantee. A rule here is checked by measuring the rendered page, never by
eye: a screenshot that "looks fine" is not a check.

## 1. What the viewer must see

- The columns of a table read as evenly spaced: the space between the end of one column's text and the start of the
  next is the same across the row.
- A list shows whole rows. No row is cut at its foot, at any window size.
- No empty space is left beside or under a list that sits next to a chart: the list ends where the chart ends.
- Long lists scroll inside themselves; the scrollbar shows when the pointer is over the list. The page never scrolls
  sideways.
- What is selected is marked in place (row and chart together) and brought into view.
- Nothing is drawn outside its card or window, and nothing decorative (a black box, a divider, a gap between two panes
  of one chart) stands where the content does not need it.

## 2. The rules

Each rule says how to meet it and how it is checked. "Helper" names the shared code in
`apps/edge-bff/shared/table-fit.ts` (pure arithmetic tested in `apps/edge-bff/terminal/tests/data/table_fit.test.ts`).

**T1. Equal gaps between columns.** The first column (a name or a date) reads from the left, the other columns
(figures) from the right. Every column is at least as wide as its widest cell; the width left over goes into the gaps so
that a typical row (each column's median text width) shows the same gap between every two neighbouring columns.
- Helper: `equalGaps(table)` after the table is in the page and at its final width (again on resize); a table that writes its
  own column widths takes the arithmetic, `gapExtrasLR` or `gapSpread` (EXEC-REFINE-23DEC D18: a text column right after a
  figure takes its share as room on its left). A table whose columns read from the left, the middle and the right in any order
  takes `evenTable(table, width, { sides })` (EXEC-REFINE-23DEC UD540 A, 2026-12-24): it measures every cell, asks of two
  neighbouring columns only the room one row needs (not the widest text of two different rows), gives the free width to the
  narrowest gaps first (`evenGaps`), and sets the paddings on the columns (`shared/even-gaps.css`, imported by the page), so a
  row drawn later stands right as well. Two tables with the same columns one under the other are given together and share
  their widths. A page that draws a part of a long list measures its rows itself and takes `evenCols` or `roomsOf` with
  `evenGaps` and `setGaps` (Corporate Actions, Pattern Scan).
- A column that is drawn, not written (a bar of steps, a small chart), takes the room the others leave: `evenTable`'s `fill: { col, gap, min }` (UD991, 2026-12-28). The gaps then stand at `gap`, one that needs more keeps what it needs, and the
  drawn column has the rest; under `want` the `cap` column (a name) gives way first. `evenTable` leaves no column out: a table wider than its box after it (its width is on the table) is drawn again by the page with fewer columns,
  as many as stand whole, never at a fixed width of the window (Strategy Monitor `COLS`, ERRORS M1561).
- The head shares its column's edge: a figure's head is right-aligned with its figures, sorted or not (the sort mark stands
  in the room after it, T9, which `evenGaps` keeps with `after`), and a head wider than its figures breaks onto two lines at a
  space, so it never makes one gap wider than the others (the Pattern Scan keeps its heads on one line, CP77: there a gap its
  head sets is wider and takes no free width). Checked on every table mockup before it is sent (the user, 2026-12-23: "judul kolom total
  belum fully di tengah, dan jarak antara kolom ... tidak sama"; KNOWN SLOP KS-40).
- Too narrow for equal gaps (the widest cells fill the box): the columns stay as wide as their widest cell and the table says
  so (`data-tight` on the Leaderboard's), never a cut cell.
- Right: the gaps of the median row differ by at most 1 px. Wrong: free width given to the last column only, or
  `width:100%` with automatic layout (the browser spreads the slack by content, so short columns get wide gaps).
- Check: measure the text (a Range over each cell's contents), not the cells; compare the gaps of the median row. A
  column of buttons (a "+" or ✓, its header marked `data-action`) holds no text and is left out; tables drawn on one column
  grid (the Institutional vs Retail window's two broker lists) are measured as one; a cut name ("…") is measured as shown
  (its box, not its whole text).

**T2. Whole rows.** A list that scrolls shows only whole rows: its height is its header plus a whole number of rows.
Rows may grow a little (at most 1.5 times their natural height) to fill the space exactly.
- Helpers: `fillList(list, height)`, `capList(list, k)` (a stacked, narrow layout: at most k rows), `rowFit` (the
  arithmetic).
- Wrong: a fixed `max-height` in px (174 px cut the fifth row of the Institutional vs Retail list), or a list that
  takes `flex:1` of whatever is left (its height is not a multiple of the row height).
- The list box's own borders are not a row's room: the helpers add them (`listMetrics` `fr`; EXEC-IR-TIDY, a bordered list
  cut its last row by 1 px). Nor is a sideways scrollbar: a list that scrolls both ways takes the bar's height off its room
  (a desktop browser draws the page's 4 px bar; headless Chromium hides it, so a check shows it with
  `ignoreDefaultArgs: ['--hide-scrollbars']`; Corporate Actions, UD426 A, ERRORS M895, M897).
- A list whose room its layout gives (a flex share, a split the viewer drags, a window resized) takes `fitList(list)`
  after each drawing and each change of that room: the room as laid out, then `fillList`; a list whose rows all fit keeps
  them. A list that draws only the rows in view (spacer rows) names its rows and sizes them itself (`fitList(list, { rows,
  setRow, total })`, the Leaderboard's tables). EXEC-TERMINAL-REFINE R24, R28 (2026-12-16): the sizes are read as the
  browser lays them out (rendered boxes, not `offsetHeight`, which rounds a 21.5 px header to 22), the first row of a
  border-collapse table counted with its half of the header's border, a grown row put on the layout's 1/64 px grid (k rows
  of an off-grid height add up to less than k times it: a sliver of the next row showed), the list ending on the foot of its
  last whole row, and a window that is still scaling in measured once it rests.
- Check: the bottom of the last row in view minus the bottom of the list is at most 0.5 px and at least −0.5 px.

**T3. No blank space beside a chart.** A column of lists beside a chart is as tall as the chart column. Several lists
share that height: each gets what its rows need, the short ones first, the rest evenly (Institutional 5 rows and
Retail 5 rows, each scrolling its own).
- Helpers: `shareLists(lists, availableHeight)`, `shareHeights` (the arithmetic).
- Layout: the grid row does not stretch an empty cell (`align-items:start` on the two-column grid), and the chart's
  height is the one both columns follow.
- Check: the side column's bottom equals the chart column's bottom within 1 px; nothing overflows the window body.

**T4. Scroll inside, scrollbar on hover.** A list with more rows than fit scrolls inside itself (`overflow:auto` on
the list, never on the page). Its scrollbar is thin and shows while the pointer is over the list (the `.ir-tscroll`
pattern in `apps/edge-bff/terminal/src/styles/terminal.css`); on touch the list scrolls as usual.

**T5. Selected row.** A selected row is marked (`tr.on` in the design system, `.sel` in the Terminal's windows) and,
when it was chosen from somewhere else (a chart, a search), scrolled into view: two rows under the header, gliding over a
short way and jumping over a long one (more than two list heights).
The look is the design system's one (`tr.on`: `--pick`, 6 % blue, and a 3 px `--text` ribbon on the left edge) on every
page but the Terminal (EXEC-UI-CONSISTENCY decision 8, the user 2026-12-12: "8 OK"); rows are 36 px (30 px compact in
a narrow panel) under a sticky 36 px header.
- Helpers: `scrollToRow(list, index)` (uniform rows); the Broker P&L window's `fwReveal` (rows of any height).

**T6. Row and chart linked both ways.** Where a table lists what a chart draws: a click on a row marks its item on the
chart with the crosshair and the axis chips (`CHART_INTERACTIONS.md` C6); a click on the item in the chart selects its row
and brings it into view (T5); a row under the pointer marks its item lightly.

**T7. Columns and numbers.** Text columns left, figures right, tabular digits (`font-variant-numeric: tabular-nums`), a
sticky header (36 px in the design system), the up and down colours only on signed figures. A column's header aligns as
its figures do.

**T8. Nothing decorative where it is not needed.** No black or shaded box around a list unless it groups something; no
divider between two panes of one chart (the panes touch, `CHART_INTERACTIONS.md` C7); a section title is text, not a
filled bar.

**T9. Sortable headers.** The user, 2026-12-11 (EXEC-IR-TIDY): "update chart interaction to include sortable icon, sortable
feature (Both only 1 and multiple, multiple is the default)". A table whose rows the viewer compares sorts by a click on
its headers. The rule of the Leaderboard's tables is the reference (`leaderboard/src/model.ts` `sortClick`); the shared
helper is `apps/edge-bff/shared/table-sort.ts` (`sortClick`, `sortRows`, `sortNote`).
- **The icon.** A sorted column shows ▼ (highest first, or Z to A) or ▲ after its label, in the header's ink; with two keys
  or more each mark carries its rank (▼1, ▲2). An unsorted sortable header shows no mark; it takes the pointer cursor and
  the darker ink under the pointer. The column keeps room for the widest mark (" ▼3"), so a click never moves the columns
  (T1). `aria-sort` says ascending, descending or none; Enter or Space on a focused header sorts as a click.
- **Multiple, the default.** A click adds the column to the order (at most three; figures highest first, names A to Z), a
  second click turns it round, a third takes it out. With two keys or more every column counts (UD250, the user
  2026-12-14: "ketika kita klik sort yang kedua, tidak ada reaksi di tablenya, while seharusnya dia juga take into account
  kolom kedua"; "Coba opsi A dulu"): each row takes its rank in each key's column in that key's direction (equal values
  share a rank, a missing value ranks last), the ranks are added and the rows go from the smallest sum up; equal sums by
  the keys in order, then the table's own tie rule. The old rule (the second key only breaks exact ties, as Excel's "then
  by") left a table sorted by a figure that never ties standing still. A line under the table's title names the order:
  "Ranked by Net ↓ + Share ↓ · Clear sort". One code: `shared/table-sort.ts` `orderRows`; a page gives only its one-key
  comparison (how a value is read, where a missing one goes).
- **Single.** A click on another column replaces the order (one key), a second click turns it round, a third gives the
  table's default order back. A table takes single only when the user asks for it for that table.
- The rank sums above are for the columns the reader clicked. A table's own order goes by its keys in turn: the first decides, the
  next one only parts equal values (`shared/table-sort.ts` `orderInTurn`, ERRORS M1097: "Buy days" put 4 of 5 days over 5 of 5).
- A sort key whose column left the table goes with it, and is never named "Column" (ERRORS M1107).
- The table's default order shows its mark from the start; tables shown together for one thing (the two broker groups of
  the Institutional vs Retail window) follow one order.
- Check: a click on each header gives the order its mark says (the first rows compared), the columns' left edges do not
  move, and the third click gives the default back.

**L1. A window's columns.** A window with a chart and a table puts them side by side at desktop widths: the chart takes
the room it needs (a map is a square as tall as the body allows), the table column follows its height (T3). Below about
620 px the two stack, the chart first, the lists capped to a few whole rows (T2, `capList`).

**L2. Inside the window.** A window's body scrolls when its content is taller than the window (`overflow:auto`), and
nothing is painted outside the window (ERRORS M640: the Institutional vs Retail window drew past its foot).

**L3. Resize.** Every fit above (gaps, whole rows, shared heights, the chart's size) runs again when the window or the
panel changes size (a `ResizeObserver` or the window's own resize hook), not only when it opens. Check at the first size
and after a resize.

**L6. One window.** Every expand window of a page (not the Terminal's) is `apps/edge-bff/shared/expand-window.ts`
(EXEC-UI-CONSISTENCY decision 4, the user 2026-12-12: "4 OK"): a modal over the dimmed page, moved by its title band,
resized from its corner (L3 on every size), closed by ×, Esc or a click on the dimmed page, the focus kept inside and
given back to the button that opened it; the expand button is the `#i-expand` icon at the right of the card's title.
`apps/edge-bff/tests/test_ui_consistency.py` refuses a page that builds its own frame, its own sort rule (T9) or its own
number formats (design system rule 7, `shared/fmt.ts`).

**L7. A pop over the page.** A list, a picker or a small window that opens from a button (a filter's list, a dialog's
list, the Flow Timeline's By type, box A's "+ Add broker", the Add broker list of an indicator's legend row and box: CHART_INTERACTIONS.md C22) is placed by one rule, `apps/edge-bff/terminal/src/ui/floatPlace.ts`
in the Terminal: fixed over the page, under its button where it fits whole, else above where it fits whole, else on the
side with more room cut to it (its rows scroll, its buttons stay), kept inside the window at every width, placed again
when its rows change or the window scrolls or resizes, and its focus never scrolls the page (ERRORS M760, check round
agents_20261215-flupdate-r1). A dialog is at most the window's height, its body scrolling (ERRORS M761). Check:
`verification/terminal_api/terminal_look/flupdate_check.mjs`.
- A floating dialog (the Terminal's settings dialogs, RF26) is kept whole inside the window after a drag, a resize and its own
  growth (`terminal/src/ui/floatDialog.ts`, `draggable.ts` `keep:'all'`). Check: look_check11 RF26.
- No text leaves its card, pop, chip or badge (the user, 2026-12-17, on the Broker inventory mockup's "+ EDGE pick" menu whose
  descriptions ran past its card: "jangan sampai ada teks yang keluar dari cards, ini masukkan ke page interaction, dan slope
  MD"): a pop is as wide as its longest line allows within the window, and a longer line wraps inside it (a title on one
  line, its description under it); a label in a chip or a badge is measured and the chip or badge grows to hold it. Check:
  every text box inside a card, pop, chip or badge ends inside that box's content edge at every width (KNOWN SLOP KS-04).

**L8. An icon in a badge sits in its middle, both ways.** The user, 2026-12-17 (the alarm mark of a drawing with an alert,
3 px right of its circle's middle, ERRORS M851): "masukkan ke page interaction bahwa apabila icon ada di dalam badge, maka
harus dipastikan alignment horizontally dan vertically". An icon alone in a badge (a box of at most 48 px drawn as a shape:
a circle or a rounded box with a fill, a border or a shadow; a selected rail button; a mark on a chart; a toast's or a
window's close) has the middle of what it draws within 1 px of the badge's middle, across and down, in every state the
badge is drawn (a hover or a selected fill included).
- How: the badge centres its one child (`display:grid; place-items:center`) with no padding of its own (`padding:0`: a
  button keeps the browser's own padding, 1 px 6 px in Chromium, unless it is reset) and the icon's drawing is centred in its
  viewBox (a glyph drawn off its viewBox's middle is moved, not the box).
- Right: the Terminal's chart mark `.dr-alarm` with `padding:0`, a 12 px icon in an 18 px circle. Wrong: the same mark with
  the button's own padding (the icon 3 px right, M851); an icon whose drawing sits 1.4 px right of its viewBox's middle in a
  selected rail button (the shell's Monitor, M851).
- Check: the known-slop probe, kind `icon-off-centre-in-badge` (`docs/known-slop/probe/measure.mjs`, KS-34): each SVG
  shape's box on the screen (half its stroke around it) against the badge's box; more than 1 px off on either axis fails.
  A page's look check runs it with the badge's states drawn (a mark on a chart, a selected button, an open toast).

**L4. Spacing.** Gaps on the 4/8 px rhythm of the design system; equal gaps between equal things (the columns of a grid,
the cards of a row); a section's title, its chart and its note on one left edge.

**L5. Widths.** 1440, 1152, 390 and 360 px (design system), every width from 1152 to 1536 px in 32 px steps with 1280 and
1366 (laptops of 14" and 15.6" at 100% zoom, L9; the user 2026-12-17), and the window sizes a user drags to: no sideways
scroll, no control cut, no text over another.

**L9. Laptop widths: a control row breaks only between whole groups, and a sticky head covers what scrolls under it.** The
user, 2026-12-17 (EXEC-REFINE-17DEC RF21, on the Radar's Candidates head and the Terminal's Flow Timeline head seen on a 14"
screen at 100% zoom): "Bad alignment", "Nanti sembari jalankan EXEC cek lagi ada yg spt ini atau tidak", "Ini harus
dimasukan ke page interaction dan SLOP MD to ensure tidak kejadian lagi di design2 selanjutnya".
- A row of controls (a card's or a pane's head: title, figures, segments, search, selects, sort) that does not fit on one
  line breaks only between whole groups, and the lines it makes keep one alignment: no group alone at the right of an
  otherwise empty line, no line that starts at another edge than the line above it. Where the groups do not fit, the row
  breaks where it was designed to (for example the filters as one second line under the title, from the left; a group that
  folds into a menu), never wherever the browser happens to wrap.
- A page's filter bar (its filters side by side, with the buttons at its end) is one line on every laptop and desktop, from 1152 px
  up (the user 2026-12-27, on the Screener's: "Ini jangan sampai tumpang tindih atas bawah begini ya", ERRORS M1511): where it has
  less room what is in it gives way, in a designed order (a link that stands elsewhere too, an ornament, the arrows, a word beside an
  icon, a count told elsewhere, and the words of the end buttons last, their icon and a hint left); no button goes under another. A tablet has whole
  columns, a phone two. Reference: `screener2/src/styles/menus.css`; check: `gates.cjs still`, `tests/test_screener2_browser.py`.
- A sticky head (a card head, a column head, a control bar) covers the whole band between itself and the top of its scroll
  box at every width, however many lines it takes: no row of the list shows between its controls and its column heads, nor
  above them.
- Check: every width of L5 from 1152 to 1536 px, light and dark: the lines of each control row (how many, their left and
  right edges, the blank space on each) and, scrolled, no text of the list inside a sticky head's band (KNOWN SLOP KS-36).
  Measured by `node docs/known-slop/probe/slop_probe.mjs <page> --widths laptop` (kinds `control-row-lines-apart`,
  `control-group-split`, `sticky-head-lets-rows-through`; EXEC-REFINE-17DEC RF22, `f0315eb41`, `252e40787`). EXEC-REFINE-17DEC
  RF21 measured Terminal, Radar, Broker P&L, Watchlist, Screener, Backtest, the shell, Sector, Leaderboard, Overview,
  Corporate Actions and Admin and fixed what it found (ERRORS M862-M869, M855); the Alerts page did not exist yet.
- A head that holds a text that varies (a count) and a control is measured with its longest text at the narrowest width of
  its panel; the text gives way (a shorter form, the full one read aloud and in its title), not the control (Corporate
  Actions History, UD436 B, ERRORS M885).
- A card head whose controls do not fit beside its title puts them on a second line from the title's edge; the title grows
  into a shared line, no `margin-left:auto` that leaves them alone at the right (Sector, UD450 B b, ERRORS M936). The
  same rule holds on a phone.
- A strip's segmented control is never broken inside: its label beside it or above it as a column, its padding narrowed,
  the page's short words (the full ones as its title and accessible name), then a scroll in its line with its fade and the
  chosen one in view (Broker P&L `src/segfit.ts`, UD450 B c, ERRORS M937). The design system's `.seg{flex-wrap:wrap}` and
  `.card-h .pctl{margin-left:auto}` stay; a page whose control or head does not fit gives it a designed fallback.

**L10. One typeface: Inter, on every page and every mockup.** The user, 2026-12-17 (on the mockups of EXEC-REFINE-17DEC
RF24: "Remember font harus INTER-- masukan jugananti ke page interaection dan SLOP MD"): every EDGE page loads Inter
(`apps/edge-bff/static/fonts/`, the design system's rule 1) and every HTML mockup sent to the user carries Inter itself
(the woff2 of that folder embedded as a data URI, since a mockup file has no server), so no text falls back to the system
font. Check: in the browser `document.fonts.check('12px Inter')` is true and a font face named Inter has status `loaded`
before the screenshot (KNOWN SLOP KS-37).

**T10. Heat tables are tiles.** The user, 2026-12-13 (EXEC-SMOOTH-ALL: "SS1 ... Rapihkan", "3 - buat seperti module sector
analysis - tab overview - panel sector x horizon"): a table whose cells carry a heat colour draws them as tiles, as Sector ×
horizon does: 2 px of the card's colour between two cells every way, 4 px corners, no row line across them, no line under
the header; the first column stays on the card's edge (a 1 px border in `--surface` round each heat cell with
`background-clip: padding-box`, not `border-spacing`, which would move the table off the edge and scroll it 2 px sideways).
Where it holds: Sector Analysis · Overview · Sector × horizon (its grid), Breadth · Breadth heatmap table.

**T11. One Tab stop per table.** The user, 2026-12-14 (UD245 "4A", on every EDGE page; SECTOR-QA-20261214 G-11: a window's
70 stock rows were 70 Tab stops): a table whose body rows take the focus is one stop in the Tab order. Tab enters it on its
current row (the row the focus was on last, else its first) and the next Tab leaves it; ↑ ↓ move between its rows, Home and
End go to its first and last, Page Up and Page Down by the rows in view; a windowed list scrolls to draw the next row. Enter,
Space and clicks stay the page's, and a page's own arrow keys come first.
- Helper: `shared/table-rove.ts`, imported by every page entry (`apps/edge-bff/tests/test_table_rove.py`); a page writes its
  rows with `tabindex="0"` as before and needs nothing else.
- Check: `sector/tests/look/windows.mjs` XW-15 (two ↓ reach the third row, Tab leaves the table, Shift+Tab comes back to it).

**T12. Resizable columns: the whole border, and only where the user approved.** The user, 2026-12-14 (UD248, on the
Corporate Actions page: "Harusnya kalau bordernya dibesar atau dikecilkan dengan cara meng-hold seluruh kolom dari atas
sampai bawah instead of kolom header saja", then "3A --> masukan ke page interaction, tapi hanya table yang kolomnya bisa di
resize dan harus berdasarkan persetujuan user apabila respective table kolomnya mau di apply bisa di resize (tidak semua
table kolomnya applicable tuk di resize)"):
- A table's columns are resizable only where the user approved it for that table; the list below (section 5, "resizable
  columns") names them. A table without that approval has fixed columns (T1 sets its gaps).
- On such a table a column's width is changed by dragging its border anywhere over the table's visible height, the header
  included, not by a handle in the header alone. Under the pointer and while dragged the border is a 1 px black line
  without a shadow (the user, 2026-12-17, UD404: "ya - masukan page interaction md nanti kita sbg design standard untuk
  kolom yang bisa dirubah gapnya so i dont have to repeat again", replacing UD248's soft shadow, which the user found "terlalu
  tebel ... dan ada shadow"); the multi-chart Terminal's borders between charts look the same (CHART_INTERACTIONS.md C19); a
  double-click gives the column its default width back; a drag never sorts. In the code since EXEC-REFINE-17DEC RF17
  (`shared/col-borders.css`, `61f4a63f6`; the Terminal divider `304d02806`; ERRORS M873).
- Helper: `shared/col-borders.ts` (and `.css`): one layer of handles in the table's scroll box, sticky at its top, on each
  column's right edge as the header cell is drawn.
- Check: `corp_actions/tests/look/check.mjs` C4 (the border dragged among the rows, far below the header; its look under
  the pointer; the double-click).
- The drag never lags (ERRORS M972, the user 2026-12-19: "geser besarin/ kecilin kolom bit laggy", then "masukan ini ke page
  interaction dan slop, untuk pastikan tidak terjadi lagi"): `shared/col-borders.ts` applies the pointer's last move once per
  animation frame (never on every move, never losing the last one at the release); the page reads the other columns' widths
  once at `onStart` and refits its rows at `onEnd`, not on every move (PAGE_PERFORMANCE.md rule 3). Check:
  `corp_actions/tests/look/check.mjs` M972 (60 moves at a 4x slower processor: at most one long task in two moves, at most
  25 ms of layout and style per move).

## 3. How a page uses the helpers

```ts
import { capList, equalGaps, fillList, scrollToRow, shareLists } from '../../shared/table-fit.ts';
// after the window's body is drawn at its size, and again on resize:
lists.forEach(l => equalGaps(l.querySelector('table') as HTMLTableElement));   // T1
if (narrow) lists.forEach(l => capList(l, 5));                                  // T2, stacked
else shareLists(lists, chartColumn.getBoundingClientRect().height - headsAbove); // T2 + T3
```
Examples in the code: the Institutional vs Retail window (`apps/edge-bff/terminal/src/app/instRetail.ts`, `fitSide`) and
the Foreign × Domestic window (`apps/edge-bff/terminal/src/app/popout.ts`, the map and its table).

A table whose middle columns hold text (a sector, an industry, a quadrant) uses `gapExtrasLR` (`apps/edge-bff/shared/table-fit.ts`, from `sector/src/xv.ts` since EXEC-CHART-PATTERNS F3):
a left-aligned column's slack widens the gap after it, a right-aligned one's the gap before it, a gap no column owns (a figure,
then a text) keeps its padding; the text is measured line by line (`textWidth`: a block inside a cell by its text, a badge or a
swatch by its box), in the table's own pixels while its window scales in. EXEC-SECTOR-WINDOWS, 2026-12-13.

## 4. Checks

A new or changed table or window adds browser steps to its page's look check that measure, at two sizes and after a
resize: the median row's gaps (T1), the last row's cut (T2), the side column's bottom against the chart's (T3), the
window body's overflow (L2) and no sideways scroll (L5); a new or changed badge with an icon is measured by the known-slop
probe's `icon-off-centre-in-badge` in each state it is drawn (L8). Work drawn from a mockup the user agreed is compared
with it side by side, its structure first, and the pictures are sent to the user before its deploy (the user 2026-12-18;
`docs/known-slop/KNOWN_SLOP.md` KS-38). The pure arithmetic has unit tests
(`apps/edge-bff/terminal/tests/data/table_fit.test.ts`). A failure is fixed or reported to the user, never skipped.

## 5. Where it holds (2026-12-10; 2026-12-12 EXEC-UI-CONSISTENCY)

2026-12-12: T9 through `shared/table-sort.ts` on every sortable table (multiple; Corporate Actions too since UI-ENHANCE-BATCH 8, its columns' widths draggable, over the table's whole height since 2026-12-14, T12), T5
`tr.on` and 36/30 px rows on every page but the Terminal, L6 the shared window on every expand window (Leaderboard,
Broker P&L, Sector); guarded by `apps/edge-bff/tests/test_ui_consistency.py`.

| Table or list | T1 gaps | T2 whole rows | T3 no blank | Measured by (T9: sortable, which mode) |
|---|---|---|---|---|
| Terminal · Institutional vs Retail window, broker lists | yes | yes | yes | look_check11 IR steps (UD188, EXEC-IR-TIDY); T9 multiple |
| Terminal · Foreign × Domestic window, session table | yes | yes | yes | look_check11 FD steps (UD188) |
| Terminal · EDGE algo Members window, Followers, Absorbers and Style switch tables (lab on the beta, FUTURE_PLAN EDGE-ALGO-FLOW, 2026-12-15: the broker's name inside the member's cell, so one column reads from the left; fewer columns in a narrow window) | yes (`shared/table-fit.ts` `equalGaps`) | yes (`fillList`, after each drawing and resize) | yes (the first open fits the window to its rows) | look_check11 "EDGE algo Members" steps (1440, 1152, 390; after a resize) |
| Terminal · EDGE algo Members window, Corr. break (A4), Below cost (A6) and Valley (A7) tables (lab, UD309, 2026-12-16: one tab per mark that is on; the tabs become a list of choices when they do not fit the window; the members named under each session, two in a narrow window, six in a wide one) | yes (`equalGaps`) | yes (rows of different heights: the rows that fit whole, each given the same extra, at most half its height, `edgeAlgo.ts` `fitRows`) | yes (as above) | look_check11 "EDGE algo Members, A4, A6, A7" steps (1440, 1152, 390; with BUMI's parts for A4) |
| Terminal · the price chart's Loaders box and Broker Inventory box (FL51, FL52; since 2026-12-25, UD651: the list's foot is the Add broker button, a dashed outline with its left edge on the rows' line marks, not a row of the list, so sorting and the row measures leave it out; Loaders lists the user's own brokers under "Added by you"; EXEC-FEATURE-ADD-17DEC FA3-FA5, 2026-12-17: rows grouped Top N loaders / net sellers and Net accum / Net dist / Flat; a row highlights its line; the hint under the table takes the box's width and never sets it, L7) | yes (8 px cell padding, the Loaders table's) | yes (C1207-J04: a capped box ends under a whole row) | yes (the box is its content's size; no blank space right of the table, natural and dragged to 415 px) | look_check11 "inv" and "FA1"-"FA5" steps (the hint inside the box, each phrase whole, its last line not one or two words alone; the checkbox row one line); EXEC-REFINE-23DEC (2026-12-23): every column sorts, the Mute column too (D21, T9 multiple), the gaps equal by `equalGaps`, a box follows its rows and a dragged height is only a limit (D7), a line's × beside its name (D9); UD658 (2026-12-26): Loaders' box has a row of four tabs under its head, a row of checkboxes (Broker labels, Hide overlay) and the user's groups as rows that fold, sorted among themselves above the brokers; `loaders_views_check.mjs` measures one text start, the tabs whole on one line and no sideways scroll at 1440 and 390 px |
| Terminal · right panel, Broker summary: the net buyers and the net sellers (EXEC-REFINE-23DEC UD540 A, 2026-12-24, ERRORS M1031) | yes (`evenTable` over the two tables together: their columns stand under each other, 49 to 55 px between every two, it was 40 to 76; again when the panel opens or changes its width) | n/a (five rows, or ten with Show top 10) | n/a | `look_check11.mjs` "UD540 A" |
| New tab · the search's results (`shared/workspace-tabs.ts`, `static/index.html` `.ws-res`; ERRORS M1176, 2026-12-26) | n/a (rows of a list, not columns) | yes (six whole rows of 58 px at rest, at most eight found) | n/a (as high as its rows) | `apps/edge-bff/tests/test_new_tab_search_browser.py` |
| Terminal · the ticker search's list, where the instruments are of more than one market (EXEC-CRYPTO-PAGES T2, 2026-12-25: the markets as pills at its head) | n/a (rows of a list, not columns) | yes (T2: eight whole rows at rest, fewer whole rows in a window too short, never a cut one; the list drawn 60 rows at a time, ERRORS M1151) | n/a | `verification/terminal_api/terminal_look/look_check_assets.mjs` B2, B3, B6 (360, 390, 520 px and a 560 px high window: the pills and the grouping over nothing, every line from one edge, the foot inside the window), E1, E3 |
| Terminal · the right panel's other tables | not measured | not measured | n/a | — |
| Terminal · right rail's Watchlist panel (Symbol, Last, Chg, Chg%) and Alerts panel (list and Log), EXEC-TERMINAL-ALERTS A6, 2026-12-17 | not measured | not measured (the list scrolls in the panel) | n/a | `verification/terminal_api/alerts/rail_check.mjs` (the rail at the right edge, each panel from its icon and back to the rail, rows drawn, the title's count against the plan's limit, the foot on one line, no sideways scroll, at 1440 and 1152; at 1024 and 390 no column for the rail and the drawer 404 px with the rail); look_check11 for the Broker activity panel beside it; T9: the Watchlist header sorts one column at a time (single) |
| Alerts page · Alerts table and Log table (EXEC-TERMINAL-ALERTS A8, 2026-12-17; the design system's `.tbl`, 36 px rows or two-line rows of the name and what it watches) | yes (the shared `.tbl` padding) | yes (the page scrolls; the table scrolls sideways inside its card on a phone) | yes (fits again on a resize) | `verification/terminal_api/alerts/page_check.mjs` (1440, 1152, 390, 360 dark: no sideways scroll of the page, rows at least 36 px, the bulk bar, the menu and the dialogs inside the window); T9: every header of the Alerts table sorts (multiple, `shared/table-sort.ts`); laptop widths 1096-1536 px (the page alone and in the shell), light and dark, 6 and 42 alerts: the probe, 0 failing (overdue RF21, 2026-12-18) |
| Terminal · side panels, the Broker inventory chips and every section's head (EXEC-TERMINAL-REFINE R26, UD293, 2026-12-16: three equal chip columns where three of the widest chip fit, else two, Auto-pick in a column; a hint that does not fit beside its title on the line under it, never "…") | yes (equal columns, 4 px gaps, filling the row) | n/a | yes (the columns fill the row) | look_check11 "R26" (panels of 260, 280, 316, 400, 480 px, a 1152 px screen with both panels, the phone's drawer at 390 and 360, after a drag from 480 to 280) |
| Terminal · box A (settings dialog, Flow Timeline By type) and its "+ Add broker" list (EXEC-FL-UPDATE; L7) | yes (32 px rows, 44 px on touch; the list's brokers in two columns of 26 px rows, 40 px on touch, EXEC-TERMINAL-REFINE R9) | yes (the list whole in the window, its rows scroll) | yes (placed again on a change) | `flupdate_check.mjs`, look_check11 B7 and "R9 box A list rows" (ERRORS M760, M761, M768) |
| Every other add-broker list (EXEC-TERMINAL-REFINE R9, option 1: class dot, code, grey name cut with "…"): the shared Brokers window (Broker P&L, Leaderboard; one column, Domestic and Foreign per row), the Screener's broker picker (two columns; its typed list one column), the Backtest's broker field, the Leaderboard's Nego Brokers picker (two columns), and (UD287, the owner 2026-12-16) Broker P&L's stock window menu (Brokers, Add to the layers: broker-sides "BK-D", two columns in a 640 px panel, the added list one column, the lots held in the row's hover) | yes (28 px rows, the shared `shared/broker-row.css`) | yes (each list scrolls inside its window; Broker P&L's list 4 + 9 × 28 px, stacked 4 + 6 × 28) | yes (grid rows at their height, `align-content:start`) | `verification/terminal_refine/broker_rows_check.mjs` (1440, 1152, 390, light and dark), `apps/edge-bff/tests/test_broker_row_look.py` |
| Broker P&L · page table (the Stocks table; R15's 1 px rule over its heads, `check.mjs` R15) | not measured | yes (`app.ts` `fitTable`: `fitList` in its windowed form, `total` and `setRow`, the spacers following; after each drawing, sort and the row opened; UD441 A, ERRORS M898) | n/a | `check.mjs` "UD441" (1152-1536 px and the phones, light and dark, scrollbars hidden and shown, 849 stocks, at rest and at the end of the scroll), `check.mjs` R15 |
| Broker P&L · window tables (the stock window's two, the cost, inventory and depth windows; EXEC-TERMINAL-REFINE R24, 2026-12-16) | not measured | yes (`fitList` after each drawing, on a change of the room: the split dragged, Enlarge table, a fold, a resize; and after a search or a group opened or closed; they cut their last row by 4-34 px before) | n/a | `check.mjs` R24 (1440, 1152, 390: at first, the split dragged, enlarged, a group toggled) |
| Leaderboard · window tables (every window, EXEC-TERMINAL-REFINE R24, 2026-12-16) | yes (`gapSpread` after `fitCols`, again once a new width rests; EXEC-REFINE-23DEC D18, `check.mjs` G1) | yes (`fitList` with the table's own row height for its spacers, after each order, search and change of the room; they cut their last row by 2-34 px before) | n/a | `check.mjs` R24 (1440, 1152, 390, after a sort and a resize); T9 multiple |
| Leaderboard · panel tables | yes (as the windows; a card too narrow for whole columns with equal gaps takes a denser type first, `table.ts` `DENSE`: 10 px heads, then 11 px figures, then on a phone narrow paddings; the Foreign table whole and equal from 360 to 1920 px, the rows of Nego + Cash from 1366 px, sideways scroll with a fade below that) | yes since R24 (the same table code as the windows) but not measured by a step | yes | `check.mjs` G1 (1152, 1280, 1366, 1440, 1536, 1920, the windows of b2, b4, b5, b6) |
| Sector · the 22 expand windows' tables (`apps/edge-bff/sector/src/xv.ts` `table`) | yes (text left, figures right: `gapExtrasLR`) | yes (a list that scrolls grows its rows, at most 1.5×, to whole rows: `fitRows`, after each drawing and resize; SECTOR-QA-20261214 A-06, D-05, ERRORS M692) | n/a | `tests/look/windows.mjs` XW-2 to XW-4 (T2 in XW-2/3), XW-8; T9 multiple, the Market map and Drill-down trees (industries under their sector) and the pair matrix heads too since EXEC-REFINE-17DEC RF7/RF12/RF14 (`tests/look/refine17.mjs`) |
| Terminal · Broker inventory window tables, Net accum and Net dist side by side, stacked when they do not fit (EXEC-FEATURE-ADD-17DEC FA6) | yes | yes (the box ends on a whole row, 1152 × 720 included; ERRORS M871 b) | yes | look_check11 "FA6"; T9 multiple; selected row `tr.on`; × on hover; EXEC-REFINE-23DEC D4, D22 (2026-12-23): the window opens as wide as the chart area, the tables stand in one column beside its Line or Candle chart, one under the other where the window is narrow |
| Terminal · floating windows' heads (`ui/floatwin.ts`): the shared head (the window's tools, pin, Back to panel, close at 14 px) on every window but the Broker inventory window, which has its final mockup's two (Pop in and Close, 16 px, stroke 1.6, no pin; UD442 B, 2026-12-18) | n/a | n/a | n/a | look_check11 "UD442 B" (the buttons, the icons in their buttons' middle at rest and hovered, Pop in, the other windows' heads); `floatwin_head.test.ts` |
| Corporate Actions · the Events table (UD426 A, 2026-12-17; EXEC-REFINE-23DEC D14, 2026-12-23: at least 1,228 px wide so Value, Remarks and Event are read whole; the event's second line shows whole parts only) | yes (EXEC-REFINE-23DEC UD540 A, 2026-12-24, ERRORS M1031: `evenCols`/`evenGaps` over every event in the list, 160 of a longer one with the longest texts; 46 px between every two columns on a 1440 px screen, it was 14 to 100; where the page is narrower the gaps close together before the table scrolls, so Status stays in the box from 1181 px on; a column the user widened keeps its width; a phone lists cards) | yes (`app.ts` `fitRows`: the room less the sideways scrollbar, `fillList`; after each drawing and change of its room; ERRORS M895) | n/a | `corp_actions/tests/look/check.mjs` "UD540 A" (the gaps, nothing cut, a sort moves no column: 1384, 1440, 1864 px, light and dark), "UD426" (1152-1536 px, light and dark, scrollbars hidden and shown; after a fold, a narrower window, the search note, a widened column); T9 multiple; T12 resizable |
| Sector · card tables (every tab; UD450 B a, ERRORS M935) | not measured | yes (`ui.ts` `fitCardTables`: `fitList` after each drawing of a card and in the next frame) | n/a | `tests/look/refine17.mjs` "UD450 B a, b" (1152-1920 px in the shell and alone, the phones, after a resize) |
| Broker P&L · the cost card's and the inventory card's lists (UD450 B d, e, ERRORS M938) | the free width shared (`minmax`); gaps narrow, then columns give way in a set order | yes for the inventory (`fitList` on `.ilb`) | yes (no blank at the list's right) | `check.mjs` "UD450 d", "UD450 e" (360-430 px, 1152-2560 px, 849 stocks) |
| Radar · Candidates table (UD488 A, ERRORS M981, M967, M970: wider than its card with real lists) | not measured | not measured | n/a | sideways cue `radar/src/app.ts` `sideCue` (the fade on the side with more columns, none at the end), the stuck head's copied heads opaque with painted bands and aligned after a sideways scroll; `radar/tests/look/check3.mjs` UD488 A, M967 (made-up wide rows `?data=wide`) |
| Leaderboard and Broker P&L · the Universe picker (Sector, Industry, Index; one module `shared/uni-picker.ts`, RF31, ERRORS M973-M975) | n/a (a name left, its count right) | yes (rows of any height, `wholeRows`; the three lists end on one line; again on a resize and in a short window) | yes | each page's `tests/look/check.mjs` UNI1, UNI2 (1440 and 1152 light and dark, 390, 360, scrollbars shown, a 440 px window); its frame one module since UD497 B (`shared/uni-frame.ts`, 2026-12-19, ERRORS M988: head 40 px that moves it, search 32 px, the rule under the groups, Clear, Cancel and Apply one set; each page's look check UNI3) |
| The EDGE left menu (every page; RF33, UD490 A, UD1024 A, ERRORS M969, M1669) | n/a (a list of buttons) | n/a | yes (every icon 40 px from the next, the pages and the group under them alike, at every height; what does not fit scrolls between the logo and that group, which stay: no system scrollbar, a soft shadow at the end with more buttons and a thin bar while the pointer is over it, T4; the tooltips and the account menu drawn outside it, L7) | `tests/test_terminal_room_browser.py` "the menu scrolls on a short window" (1366 x 657, 1152 x 720, 1920 x 1080, light and dark); its right edge on the Terminal drags 56-240 px like the right panel's edge (7 px, double-click back, T12; the drag measured as PAGE_PERFORMANCE rule 3) |
| Watchlist · the table view (EXEC-REFINE-23DEC UD540 A, 2026-12-24, ERRORS M1031) | yes (`evenTable`: 41 px between every two columns on a 1440 px screen, it was 22 to 135; heads wider than their figures on two lines, the sort mark in the room after the label; at 1152 px the columns fit the box, the gaps at what the texts need; on a phone it scrolls sideways) | not measured (the page scrolls, the table shows every row) | n/a | `watchlist/tests/look/check.mjs` (1440, 1280, 1152, 390 px, light and dark; two sorts move no column, each mark whole; the KNOWN SLOP probe); T9 multiple |
| New Screener (EXEC-SCREENER-SIMPLE, a mockup on made-up data, 2026-12-25) · results table and the Add window's list | yes (`old_refined_mockup/interactive/columns.ts`: 58 px at 1440, 43 at 1366, 70 at 1152, the same after three sorts and a resize; the sort's mark stands after the head and moves no column) | yes (the table ends under a whole row; the window's first view too, its rows sharing the room left) | n/a | `verification/screener/new_screener/gates.cjs` look (1440, 1366, 1152, 390); T9 multiple, T11 |
| Overview, Screener, Backtest tables | not measured | not measured | n/a | — |
| New Screener · the stocks (EXEC-SCREENER-SIMPLE stage 3, a lab tab, 2026-12-26: a stock's code over its name, then figures; a head of two lines where a condition's name is long; a column dragged to another place; one Tab stop, T11; since 2026-12-26 three usual columns, 5 days, the line of 30 days and Volume, which give way one after the other, hidden, where the table would scroll sideways or its gaps could not be equal; a column a person chose never does: with one the table scrolls sideways under the boxes, the eye and the stock, which stay (UD1031, 2026-12-29; the Columns menu, a gear in the head of a figure); the detail stands under the table up to 1,275 px of the page; a head keeps a sign with its word, ERRORS M1262) | yes (`screener2/src/columns.ts` on `shared/table-fit.ts`: the room left over goes between the columns from Stock on) | yes (the box is as tall as whole rows, at most to the window's end) | yes (no taller than its rows; the builder and the detail end with it) | `verification/screener/new_screener/gates.cjs` `rows`, `look`, `ends`, on the page's own sources; T9 multiple |
| New Screener · Add a condition (the same day: the rows of the current Screener's window; the groups are its table of contents; an indicator's length, "SMA length", stands with the value, UD926) | yes (a grid of five columns, each part on its column's edge and the row's middle) | yes (the first view ends under a whole row) | yes | `gates.cjs` `rows`, `checks.cjs` `arrows`, `tf` |
| AI Screener · the stocks of an answer (UD929, UD931, a lab tab, 2026-12-27: the Screener's heads that sort; the first 8 or 6 stocks, "Show all" the rest; columns give way in a fixed order where the card is narrow; since 2026-12-29 (UD1033, ERRORS M1689) the logo gives way nowhere: closer together, then a long head in two lines, then sideways under the first column, which stays, as where columns were asked for; the row of buttons is one line down to 360 px) | yes (`ai_screener/src/page.ts` `gaps`, measured 9.4 to 66 px, each table's own equal within 0.1 px, at 7 widths from 360 to 1300 with four kinds of answer; the widths come from the longest cell of every stock, so a sort moves no column: 0.0 px) | yes (no box of its own: the rows stand in the conversation) | yes (as tall as its rows) | Playwright on the page's build with the service on real figures, 2026-12-27; T9 multiple, single in a card under 700 px, where the places of several keys do not fit in the gap. Its heads stand in the middle, over the middle of their figures, which keep one right edge (the user 2026-12-27: "Supaya middle atau align center"; ERRORS M1485): this table's own, by the user's word |
| AI Screener · all the rows of an answer, the expand window behind "Show all" (UD947, 2026-12-27: whole-row list with a sticky head, a search in the title band, the first column in line with the title) | yes (`ai_screener/src/list.ts` `gaps`; measured once, the widths kept while it scrolls) | yes (`fitList`, again after each search, order and resize) | n/a | `apps/edge-bff/tests/test_ai_screener_browser.py` (1440 and 390 px) |
| AI Screener · an answer that is a table (UD989 phase 2, UD1001, mockup v5, 2026-12-28, on the branch): figures by sector; stocks through time, the months of the year: a plain sheet like Excel's colour scale (the user: "kartun banget [...] Dibuat kayak versi Excel", "Kita pakai biru dan merah"): the colour fills the cell, square, lines of 1 px, a grey head, blue above nothing and red below, stronger with the size; what is unusual: two tables on one set of columns | yes: `list.ts` `gaps` and `align`; a sheet's days are one width (within 0.1 px, `page.css` `.hm`) | yes (rows in the conversation; in the window whole rows, `fitList`) | yes; a narrow card shows the last 2 or 3 weeks, the window all of them, scrolled under a stock that stays | `apps/edge-bff/tests/test_ai_screener_browser.py` (sheet at 1440 and 390 px, small and large card, window), `ai_screener/tests/tables.test.ts`; the slop probe on 16 real answers at 1440, 1152, 390 and 360 px. At 360 px logos give way before a code touches a figure |
| AI Screener and the Terminal's chat · an answer of the calculator (UD1087, mockups of 2026-12-30): 2 to 4 columns, rows of 32 px, the row of the answer with a blue edge and a tone; a bar before the figure where they are compared, which gives way first in a narrow place; over a chart 11.5 px rows with the number of the band | yes: equal gaps, measured (13 to 36 px), the first at the left edge and the last at the right | five rows, "Show all N" the rest in place (over 12 rows it scrolls in its box under a head that stays); over a chart six | yes: 360, 390 and 1152 px, both themes, nothing cut; a part of the question is a button 26 px high (22 over a chart) with a menu of 28 px rows, 44 px under a finger | `apps/edge-bff/ai_screener/tests/measure.test.ts`, `apps/edge-bff/tests/test_ai_screener_browser.py`, `verification/terminal_api/terminal_look/chat_check.mjs` |
| AI Screener and the Terminal's chat · the brokers of each stock by name (UD1089, mockup of 2026-12-30): a broker's code over its amount in one cell, right-aligned under heads that end where the figures end; rows of 42 px with the company's name, 38 px without, 37 px in the chat; the stock stays in view where the table scrolls | yes: equal gaps, measured (34 px beside the names, 16 px without) | the rows there are, to 40 | yes: 360, 390 and 1440 px and the chat; what has no room is reached by scrolling sideways | `apps/edge-bff/ai_screener/tests/panes.test.ts`; sortable, by the amount |
| AI Screener and the Terminal's chat · the one table (UD1092, 2026-12-30, on the beta since 2026-12-31): the table of figures side by side with other rows: sectors, days, months, brokers; the first column named for what a row is, a stock's head (logo, code, last) over rows that are all of one stock; how many stocks a row is of stands last, so the figure asked for is the one in view in a narrow place; a long second line of a head is said shorter ("up as IHSG fell") and gives up "average", the chip says both in full; dates and words left or centred, figures right-aligned as there | yes: equal gaps, measured (as figures side by side: `list.ts` `even`) | the rows there are, to 40, 12 and then "Show all" | yes: 360, 390 and 1440 px, both themes; what has no room is reached by scrolling sideways | `apps/edge-bff/ai_screener/tests/panes.test.ts`; its look is the existing table's, no mockup of its own (the user: "tabel biasa polosan") |
| AI Screener and the Terminal's chat · a row of the one table opened (UD1154, mockup A of 2026-12-31): a mark before its name turns, its stocks stand under it on a tone of their own, logo and code indented to the name, 36 px (in the window of all rows 42 px as every row); the count's column is empty for them | yes: the columns of the table they stand in, measured again with them | the card grows; in the window they are rows of the list, which counts the table's own rows alone | yes: 390 and 1440 px, no sideways scroll of the page | `apps/edge-bff/tests/test_ai_screener_browser.py`, `ai_screener/tests/panes.test.ts` |
| AI Screener and the Terminal's chat · a row of the calculator opened (UD1159, mock-up "Detail dengan klik" of 2027-01-01): an arrow before the first cell of every row turns on the one that is open, which takes the selected tone; its days, weeks or months stand under it on a tone of their own, each figure under what was asked; the brokers behind it in one line, or of a percent a line each with a bar; 25 px (rows 32), in the chat 21 px (rows 22) | yes: a part of a row has every cell of its table and is measured with it; the brokers' line goes over the whole row; where it is narrow the bars give way first (28 px at least) | the card grows, no scrolling of its own | yes: 315, 390 and 1440 px, nothing beside the box | `apps/edge-bff/tests/test_ai_screener_browser.py`, `test_ai_screener_beside_chart.py`, `ai_screener/tests/inside.test.ts` |
| AI Screener · figures side by side (UD1013, mockup of 2026-12-29, a lab tab, on the branch): at most 12 columns, the logo of every stock (the user: "ini janga lupa LOGO.. WAJIB"), the timeframe beside every indicator, an average price in three columns under one head | yes: every column is as wide as its content and the room left over is shared out evenly (`list.ts` `even`); no column and no logo gives way | yes | yes: what does not fit is scrolled sideways under the first column, which stays, in the table alone and never the page. The brokers of one stock (the user, on the mockup beside the build: "untuk broker saya lebih suka pakai versi yang kiri / also liat tanda panah 1.. itu bordernya tebal sendiri lagi"; "jangan kau lupa logo"): the stock's logo, name and price over the table, a broker in one line of 34 px, a head that ends where its figures end, one thin line between all rows | `apps/edge-bff/tests/test_ai_screener_browser.py` at 1440, 1040, 800, 390 and 360 px (logos loaded, badges, gaps) |
| Terminal · the tables of the AI chat (UD1034, mockups of 2026-12-29 and the user's field "A", a lab module, on the beta): levels (line, price, from last, note, ×), marked days (number and day, that day, five days later), brokers of the days picked, in the mirror rows of Broker activity (code and figure outside, bars meeting in the middle), periods like the days picked (number and dates, in it, days later) with the shown indicators of both under them, stocks that look so now (logo, last, 1 day, a column for each indicator); since stage 2 the big days (move, times a usual one, who, net), a broker's periods (net, average price, the price in it), a test's cases under a bar of how they ended, days in a row (days, lowest, five days later); beside a coin (UD1045) levels with a row "Then", the price between them, big candles (move, liquidated, net taker), marked candles (the figure, 24h later), figures now (now, average of 20, higher than), and over a test's cases its win rate, average win, average loss and profit factor, of a stock too; since UD1052 the periods of a state (days, its furthest figure, five days later, a green or red number) and the indicators a word may mean (name with a blue dot where it is on the chart, what it reads, how often; rows of 32 px, each a button, by the keyboard too) | yes: figures stand right under their heads, the first column takes the rest; under 300 px (a laptop's panel is 279) the note gives way, and of the tables of stage 2 the column that is least missed, of a state's periods the number of days | yes: 22 px, as Broker activity; six days, "Show all" the rest in place | yes: letters of 12, 11.5, 11 and 10.5 px alone (the dots' numbers 7 and 8.5), one left edge of 12 px, nothing cut from 260 to 520 px (stage 2: 279 to 420) and in the drawer of 1000 and 390 px; suggestions are pills as the AI Screener's (the user: "Maybe dibuat seperti yang ada di AI scanner aja") | `apps/edge-bff/tests/test_ai_screener_beside_chart.py`, `verification/terminal_api/terminal_look/chat_check.mjs` (with the KNOWN SLOP probe inside the frame) |
| Terminal · the bar and the list of what the AI chat drew (UD1057, mockup of 2026-12-30, a lab module, on the branch): a bar of 36 px over the conversation ("Drawings, 1 of 3 shown", an eye, an arrow), opened a card over it with a line for each answer that drew and for each that was kept: a mark in its colours, the name in full, how much and when, an eye and a cross | no columns: the eyes and the crosses stand under each other at the right edge, the names from one start edge | yes (`beside-chart.ts` `bar`: the last line in view is whole, the others are scrolled) | n/a: a card over the conversation, as tall as its lines, 320 px at most | `apps/edge-bff/tests/test_ai_screener_beside_chart.py`; `verification/terminal_api/terminal_look/chat_check.mjs` (in the panel, no text cut) |
| AI Screener · the cards of one stock, of a topic and of a test of the past (UD1011, mockups of 2026-12-29 and the user's "B", on the branch): rows of 30 to 34 px, two lists side by side in a wide card, a bar where it says something | yes: a list is as wide as its content (`.kx.fit`) or half the card; a test's table gives its bar the room the others leave (`cards.ts` `fitBar`, gaps equal within 2.5 px) | yes (rows in the conversation) | yes: the chart is as tall as the list beside it (1.5 px); the layout follows the width of the card, not of the window (a small card on a wide screen) | `apps/edge-bff/tests/test_ai_screener_browser.py` at 1440 px in the small and the large card and at 390 px |
| AI Screener · the search history (UD938, 2026-12-27: a column of 272 px at the left of the chat, one line of 34 px a conversation, 44 px under a finger; over the chat under 960 px) | no columns (a question that ends in "…", its logos at the right edge) | yes (`ai_screener/src/history.ts` `fit`: a line and a day's name are one height, the last line in view cut by 0.00 px at 1440, 1280 and 390 px with 346 lines) | yes (as tall as the chat beside it) | Playwright on the page's build inside the shell, with edge-bff, its database and the service on real figures, 2026-12-27; the page has no head of its own (the user: "hapus yang saya kotakin hitam") |
| Strategy Monitor · Setups, one bar of steps per signal (EXEC-STRATEGY-ENGINE UD991, mockup v9, 2026-12-28, on the branch; before it a heat table with a column per condition) | yes (`evenTable` with `fill`: 18 px, the bar takes the rest); without "Waiting for", then without "Time left", where they do not stand whole beside the names and the steps (the Buy pill then takes the score's place); the row's switch "Trade" last (UD1005), over the chosen setup's list where "Time left" has no room either | yes: up to six rows whole, then a list of whole rows (at least 4) whose height does not follow the row chosen, so a click moves nothing; a setup with many conditions takes the score's room first, then its conditions scroll; after a resize the list stands on whole rows again | yes: the feet of both columns level | `strategy_monitor/tests/look/check.mjs` parts widths (steps, words and rows whole, the sort's mark clear of the next head, 11 widths from 1152 to 1536), kinds (ten conditions at six window sizes, the card, a phone), room (its card at 24 widths and both ends of the border, two sort marks, panes), hands (order, keyboard, a finger, a screen reader), switches (UD1005: every row's switch whole under its head at nine widths, the off rows' words at 4.5:1, the keyboard, a refusal, a phone), frames (UD993: the timeframe under each step's name, inside it and at 4.5:1 on every colour, a column of them in the list, the legend in two lines at most) and words; the slop probe at every laptop width; UD1120 (2026-12-31): fifteen rows of the AI traders' strategies, conditions of one candle as one joined step, a filter by strategy, a strip of figures of the past over the conditions whose height the table keeps free also for a row without them (part added) |
| Strategy Monitor · tab Stats, All / Past / Paper (EXEC-STRATEGY-ENGINE UD1177, mockup v15 A, on the beta since 2027-01-02; on the Trades tab too, and in navy and burgundy instead of green and red by the user's choice of 2027-01-02, mockup v18 D) | yes (`evenTable`); in a card under 560 px without what the charts below say as well (average win and loss, the streak) | yes: three rows, always whole | yes: a view keeps the height of the one before, so nothing over it moves | `strategy_monitor/tests/look/check.mjs` parts stats and statswide (twelve sizes, both themes, 4 to 400 trades: nothing cut, over an edge or on another) |
| Strategy Monitor · the card that adjusts an open trade (EXEC-STRATEGY-ENGINE UD1179, mockup v17, on the beta since 2027-01-02) | two fields side by side, each under its name on one start edge, one under the other in a card under 430 px | over the lower panes of the chart, at most 190 px high from 1152 px on; under 1010 px it stands in the page under the chart | yes: the page and the chart keep their place when it opens | `strategy_monitor/tests/look/check.mjs` part levelswide (ten sizes, both themes: nothing cut, out of the card or over another control, with a refusal too) |
| Strategy Monitor · tab Thesis, when it gets out (the same, mockup v16, on the beta since 2027-01-02) | the sentence takes the rest, the figures stand right; in a card under 460 px the sentence goes under the name | yes: every row whole, the text scrolls in the card | yes | the same check, part thesis (the ten texts at eight sizes, both themes) |
| Strategy Monitor · Indicators (EXEC-INDICATOR-BOARD, a lab tab's lab build, mockup v17 of 2026-12-29, on the beta since 2026-12-30): a row per ticker, a column per indicator and timeframe, tiles (T10) with 7 px corners as the user's screenshot. By the user's words of 2026-12-29 the picked cell alone is filled in full with white figures (dark grey where it has no colour), nothing changes under the pointer, a ticker's own setting is a blue chip with white figures. Figures of the files, before the live ones are here, are grey and uncoloured; a ticker whose price or futures figures stopped has a small ring at its name, explained under the table while there is one. Without a pointer a finger held for 550 ms opens the menus and the three dots stand on the picked column alone. The figure in a cell takes no press, the cell does (ERRORS M1799). Since 2026-12-30 (on the branch, not on the beta yet; the user: "magnet[ude]nya juga harus represent seberapa jauh dia keluarnya") a coloured cell writes the figure of the candle it was farthest out of its band on, how long ago (9c), in the form chosen by a right-click (Value, SD, Percentile, Ratio), its colour in six steps from the limit to three times it; an uncoloured one is grey; the table's name over it opens the saved layouts | n/a: a column is as wide as its longest figure in its form needs, 76 to 124 px at least and 160 at most (142 to 190 with the last close), a table wider than the card scrolls beside its fixed first column | yes: a longer table ends on a whole row (1.5 px) | yes: the list and the chart under it share top and foot (1 px) | `strategy_monitor/tests/look/board.mjs` part widths (2000, 1440, 1366 dark, 1152, 1024 dark, 800, 390), part phone (390x664 and 360x640 with touch), part fresh (what it says without live figures), parts forms and layouts; titles sort, multiple (T9); while sorted, rows change places only when the pointer is off the table |
| Strategy Monitor · Indicators, Latest and the 24h map (the same tab) | yes (the name takes the rest; "Price since" gives way under 470 px, the name goes on two lines under 400) | yes: rows share the height | yes | the same check, part lists; Latest sortable, multiple; its first column is the candle's opening time; while files are read both say so, never "nothing" |
| Strategy Monitor · Open trades, Closed, Orders, Against the backtest (the same page) | yes (`evenTable`) | yes (`fitList`, again after a resize and a dragged border) | yes | the same check; Closed and Orders sortable, multiple |
| Strategy Monitor · the coins of "Add to Setups" (EXEC-STRATEGY-ENGINE UD1120, mockup v13, 2026-12-31; built and shut until its phase, FUTURE_PLAN STRATEGY-ADD-WINDOW) | yes (ten columns; where they do not fit the table scrolls sideways inside its frame, never the page) | yes: the window takes its height, the table scrolls inside it under 720 px of height | yes: the figures right, words left | `check.mjs` part addwin (whole at 1152, 1440 and 390, the buttons always in sight); the coins that hold first; a coin nobody counted says "Counting…" in its own row |
| Pattern Scan · Patterns table (EXEC-CHART-PATTERNS F3, lab on the beta; since the layout v3 of 2026-12-26, CP239: beside the chart, as tall as its card leaves it (T3), the columns its width holds and "All columns" in the one window (L6), its filters in its head, the name line dropped before a pattern's name is cut, the room of the last head's sort mark counted with its gap, `check.mjs` L1, T1, HD1, MF1; as built 2026-12-17: four text columns, then figures; over 160 rows only the rows in view drawn; mockup v9 2026-12-18: no line under its title in the default order, PS-R11; a row clicked or Enter brings the chart into view, the arrow keys move inside its box and never the page, PS-R6; a filter that leaves fewer rows keeps the page and the control used where they were on the screen, the page holding the height its scroll needs until it scrolls up, PS-B1 2026-12-18; CP77, the user 2026-12-18 "Diperbaiki sekarang": every head on one line with the room of the widest sort mark as the browser draws it, " ▼3" in a sorted head's weight (it was 16 px kept for a 20 px mark: a sorted head was cut); the whole heads where the columns fit the box with them (a page of about 1,490 px or more), else the shorter heads To go, To go, Fails at, Age, Value, Vol, whose whole names their titles and the notes line under the table say) | yes (UD540 A, 2026-12-24, ERRORS M1031: `roomsOf`/`evenGaps`, the room between two columns from the rows that need it, the sort mark in the gap after its head: at a 1440 px screen 36 px between ten of the fourteen columns, it was 6 to 84; the Pattern column's gap is what the longest pattern's name leaves on a typical row; before it `gapExtrasLR`, a text cut with "…" measured as shown, by its box or its cell's; a gap wider than the others is set by its head or its widest figure and took no free width; CP77: at 1440 and 1152 px screens and every laptop width the columns fit the box, no sideways scroll: where they do not, the name line under the ticker gives way to 120 px, the cells' padding to 4 px, the name line to 72 px, the pattern's name to 160 px, then the same at the dense size of 12 px (a 1152 px screen), each cut with "…" and whole in its cell's title; EXEC-REFINE-23DEC D14 (2026-12-23): the size that shows more of the pattern's name is taken, so a name is read whole at 1200 px and wider and cut only below; the widths come from every row of the list, not from the rows drawn, so a sort or a scroll cuts no cell; a head's text ends on its figures' edge, the mark beside it; on a phone the table scrolls sideways in its box, heads on one line) | yes (5 to 12 rows of 44 px under its head) | n/a | `pattern_scan/tests/look/check.mjs` T1 (the columns fit the box at 1440 and 1152), HD1 (each head on one line and whole at every laptop width as a screen and as a page, 390, 360, dark, three columns sorted; the whole heads at 1600, the shorter ones with their titles and notes at 1384 and 1096), T9, T11, RV1, SO1, B1 (1440, 1152, 390, 360, dark); T9 multiple |
| Pattern Scan · Patterns × timeframe (the heatmap; since the layout v3 of 2026-12-26, CP238 to CP240: under the chart, a bar of all timeframes a row, a timeframe's head filters, the tile under the pointer in full colour, its filters moved to the list's head, `check.mjs` HM1; before that: tiles T10, families opened on a click, an open family's sub-patterns hung from it by a tree line, ├ and └ at the last, CP91 A, the user 2026-12-20 "opsi A", mockup `verification/pattern_scan/mockup_matrix_hierarchy_v1.html`, measured in H1; CP94, the user 2026-12-20 "Grid-nya dihapus saja": no line over its head, the line under the ▲▼ row kept; CP95: the timeframe toggles then Strict | Loose (the detection profile, at once; before: All | Textbook); 15m, 1h, 4h, 1D since mockup v9; a count filters the table, PS-R9; CP77: its filters on two designed lines, the timeframe and quality toggles then the three selects sharing the line under them, two to a line and the third under them on a phone, the Sector select went alone to a second line; its title row and the chart's keep their buttons on the title's line and put the note, the count or the dates, under them when they do not fit one line, L9, `src/headrow.ts`; the chart's legend and the Candles switch on one line, the legend's items wrapping in their part, the switch under the legend on a phone; the filter bar's distance selects and Reset one group, on the second line together at a 1152 px screen, each label over its control on a phone; CP76: its note `#mNote` names a timeframe the publication does not serve) | n/a (tiles) | yes (`fitList` in the panel's room, after each drawing, a resize, and a change of the list's own height when its filters wrap) | yes (the panel's height is the chart's) | `check.mjs` T1 (T2 of the heatmap), H1, H2, B1 (a count clicked keeps the page and the count in place, PS-B1), KR1 (CP77: the chart's title row, the legend and Candles, the heatmap's title and filters, the table's title, the filter bar and its groups, the Screen toggles and the header: each row's lines from one left edge, a group never split, Reset never alone on a line; every laptop width as a screen and as a page, 390, 360, dark, eight rows chosen in turn), S3 (CP76); T9 multiple |
| Pattern Scan · Pattern menu, the list of the filter bar (in the list's head since 2026-12-26, it and More kept 8 px inside the window at any width, `src/app.ts` `popIn`; EXEC-REFINE-23DEC D6, the user 2026-12-23: "pindah ke atas tulisan select all dan only one": Select all and Only one over the list, in view while it scrolls, first in the Tab order; a choice keeps the focus and the list's scroll) | n/a (ticks, no figures) | yes (group heads and patterns, `src/app.ts` `patRows`) | n/a | `pattern_scan/tests/look/check.mjs` PM1, PM2 (1440, 1152 dark, 390) |
| Terminal · I68 Chart Patterns settings, the Patterns list (lab; EXEC-CHART-PATTERNS T-R1, T-R2, 2026-12-18, mockup v2: the families' ticks in two columns, 30 px rows, 40 px on touch, after the dialog's rows) | n/a (ticks, no figures) | not measured (the dialog's body scrolls, as every settings dialog; L7) | n/a | `verification/terminal_api/terminal_look/i68_settings_check.mjs` (1440, 1152, 390, 360: inside the window and its body, labels on one column, controls on one edge, each column's boxes on one x, each box in the middle of its line) |
| New Screener (`apps/edge-bff/screener2`) · columns of words in the results table (UD1173, 2027-01-01, on the branch) | not measured | not measured | n/a | T7 in a browser at 1760 and 390 px: head and words share their left edge to the pixel, figures keep their right one; the gear of a word column stands in the gap before its head; sorted both ways, a stock without one last |
| Screener · results table, the Market cap column of Add column (EXEC-MCAP M5-4, 2026-12-14; the default table unchanged) | not measured | not measured | n/a | `tests/smoke/m54_market_cap.mjs` (the column after Avg value, its cells, its sort T9 shared); T1/T2 wait for the Screener's page-wide audit (EXEC-UD188-PANELS) |
| Terminal · Indicators window (Add indicator), the indicator list (EXEC-TERMINAL-REFINE R7: a Flow row's line is its own sentence of at most 95 characters, whole: one line on a desktop, wrapped on a phone, never cut) | n/a | not measured | n/a | look_check11 "Indicator list" (the line whole at 1440, 1152 and a phone) |
| Terminal · multi-chart arrangement menu (every build, by right since EXEC-SYNC-15DES SY6; EXEC-TERMINAL-MULTICHART): the picker's rows of arrangements; an arrangement above the plan's number carries the lock mark inside its button, its icon where it is on the other rows | yes (16 px number column, 36 × 30 buttons, 4 px gaps) | yes | yes | `multichart_check.mjs` (every button the same size, 6 columns in line, icons centred); `multichart_rights_check.mjs` (locked rows: the same size, the icon in the same place, the mark inside the button); `look_check11.mjs` (the locked arrangement button's mark in the middle of the button) |

**L8, icons in badges (2026-12-17, the probe's KS-34 kind):** measured on the Terminal (the chart, the alert dialog, the
right rail with the Watchlist and Alerts panels open, the alarm marks of a drawing and of a line on an indicator's pane), the Broker inventory window's head (its Pop in and Close, at rest and hovered, 1440 and 1152; look_check11 "UD442 B", UD442 B 2026-12-18), the
shell's rail (every button drawn selected) and the Alerts page (its tables, the Log, the settings dialog, 1440 to 360).
Off-centre before the fix: the Terminal's alarm mark `.dr-alarm` (3 px across) and the shell's Monitor icon when selected
(1.4 px across), both fixed in `fe9e81e8` (M851) and measured since: `verification/terminal_api/alerts/rail_check.mjs` (every alarm
mark, chart and pane) and `apps/edge-bff/tests/test_shell_badges.py` (every rail button drawn selected). Every other badge
measured is within 1 px.

**Enlarge table (where a window's right panel holds a chart above its table):** "Enlarge table" by the table's search gives
the table the whole right panel and then reads "Show chart"; the left panel stays; kept while the window is open, not after
it closes; a window without a chart above its table has none (the user 2026-12-13, the Sector windows' checklist, item 4;
EXEC-TERMINAL-REFINE R17, the user 2026-12-15). Where: every Sector expand window with a chart (`sector/src/xv.ts`); the
Leaderboard's seven rank windows, f1, f2, f3, f5, f6, p4, b2, whose right panel holds "Whole universe in rank order" above
the table (`leaderboard/src/windows.ts` `rankWin`; the other Leaderboard windows put their chart beside the table; check
`leaderboard/tests/look/check.mjs` R17 at 1440, 1152, 390). Broker P&L's stock window, whose right panel holds two tables
under each other beside the chart (EXEC-TERMINAL-REFINE R16, the user 2026-12-15: "enlarge table on both of these table"):
each table has its own "Enlarge table"; pressed, that table takes the right panel and the other folds to its title (the
tables' own fold), the chart stays, and the button reads "Show both" (both words in the button: it keeps one width); "Show
both" or unfolding the other gives both their places back (`broker_pnl/src/windows.ts` `splitters`; check
`broker_pnl/tests/look/check.mjs` R16).

**Resizable columns (T12), approved by the user table by table:** Corporate Actions · the events table (UI-ENHANCE-BATCH
item 9, 2026-12-12; whole-height borders UD248, 2026-12-14). No other EDGE table has resizable columns (read 2026-12-14:
the other drag handles of the pages, the Screener's and Backtest's panes, the Terminal's side panel, the Sector windows' and
Broker P&L's splits, resize panes, not columns).

"Not measured" is not a failure found, only a check not yet run. A table enters this list as measured the first time its
page is changed after 2026-12-10, or when the user asks for a page-wide audit (the open item in `EXEC.md`,
EXEC-UD188-PANELS).

## 6. Changing this standard

A rule changes with the user's approval, recorded in `EXEC.md` with the user's words; the helpers and the checks change
in the same commit, and the table of section 5 says which pages the change reaches.
