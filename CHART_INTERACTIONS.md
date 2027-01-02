# EDGE chart interactions: the standard

The user, 2026-12-10 (EXEC-UD188-PANELS): "1A 2A 3A -> buat dokumen standard I think bahwa setiap chart yang applicable harus
ada feature ini, nanti dibuat sekaligus eksekusi perbaikan ini", then "Oke, bangun di branch. Untuk dokumen, kamu buat aja
standar interaksi chart dan standar UI table dan tata letak. Ensure dokumen ini ketika nanti kita deploy, di-push ke main,
hal ini harus juga dibaca oleh agent ketika dia melakukan desain." It collects what the user asked for chart by chart
(the Institutional vs Retail panel and window, the Broker inventory, the Foreign × Domestic map, Broker P&L's Depth vs
size) into one rule set, so a new chart is built with it and an old one is measured against it.

Every agent reads this file, with `UI_TABLES_LAYOUT.md`, before it designs or changes a chart, a panel, a window or an
HTML mockup of EDGE (`AGENTS.md`, Mandatory workflow; `.claude/skills/edge-design-system/SKILL.md` rule 15). The design
system's `reference/charts.md` gives the look of a chart (colours, lines, ticks, formats); this file gives how it
answers the pointer. A rule is checked by a browser step that measures the page, never by eye.

## 1. What the viewer can do on a chart

- Point at it: two dashed lines cross at the pointer and the axes show the values there in dark chips.
- Scroll on it: it zooms where the pointer is. Drag it: it moves. Drag an axis: that axis stretches or narrows, in
  both directions, from the first view too. Double-click an axis: that axis goes back. The reset control: everything
  goes back.
- Click a point or a day: it stays marked, with its values on the axes, and the table that lists it shows it.
- A chart of two panes reads as one: one line through both, one mark on the clicked day, no gap between them.
- Pick a range of days (where the chart offers it): Alt+B and a drag, or a held left button dragged across the days (the
  user chooses which, chart by chart, C14); the range stays marked and what the chart's side shows adds up over it.

## 2. The rules

The shared module is `apps/edge-bff/shared/chart-zoom.ts`: `dateZoom` (a chart over dates, its value axes on the left
and optionally the right), `scatterZoom` (two value axes), `axHover` (the crosshair and its chips), `dateView` and
`scatterView` (the view kept per chart while its data stays the same), `zoomSync` (the reset control follows a drawing made
outside a gesture). A chart that can zoom uses it; it does not write its own gestures.

**C1. Hover: crosshair and axis chips.** Inside the plot, two dashed 1 px lines (`3 3`, `--text-3`) cross at the pointer.
Each axis shows the value under the pointer in a 16 px dark chip (`axHover`): the Y chip's text ends on the y labels'
right edge, the X chip sits on the x labels' row, held inside the plot at its ends; a tick label under a chip hides while
the chip is there (on the Terminal's indicator panes also under a last-value badge and under the fold chevron, ERRORS M1411:
`app/indicators.ts` `clearTicks`). A day's label on a date axis names its month ("2 Apr", never a bare "2"). On a point (within 12 px), the lines and chips read that point's values. When the pointer leaves the
plot nothing stays drawn. A tooltip (`.ctip` or the page's own) is optional; where it shows signed figures they are
green (up) or red (down). The Terminal's right-panel map has no tooltip on its points (EXEC-RP-LOOK R7): the chips read
them.

**C2. Zoom.** The wheel inside the plot zooms at the pointer: a date chart its dates only, a scatter both axes; the page
does not scroll under it, and the wheel outside the plot (over the card's title) scrolls the page. Shift + wheel moves
along the dates of a date chart and keeps the span. The narrowest view is 3 % of the default view's span (a date chart
also its `min`, the Terminal 4 sessions). Zooming out, a date chart's wheel stops at the dates of its data (a Terminal
panel may so show more dates than the main chart; the refresh icon brings it back); a scatter's wheel stops at its default
view, or at what is shown when an axis was stretched wider by a drag.

**C3. Pan.** A drag inside a zoomed or stretched plot moves it; a drag never counts as a click (the release selects
nothing). At the default view a drag in the plot does nothing (no selection either). A chart whose plain drag picks a range
(C14, method B) moves instead with Shift + drag, a sideways scroll (a trackpad, or Shift + wheel) and a thin scrollbar under
its date axis (`dateScrollbar`: a 2 px track, a 4 px thumb, 6 px under the pointer; drag the thumb, or click the track to
centre the view there); there Shift + drag moves the plot at the default view too, when the data reaches beyond it.

**C4. Axis stretch, from the first view.** A drag down a value axis widens it, a drag up narrows it (a drag left on a
scatter's x axis widens it), from the default view as from any other: the default view is not the end of an axis. A
value axis may stretch three of the default's spans beyond it in either direction (`STRETCH = 3`, `widen`); the dates of a
date chart never go past the data. A chart passes `home` when its default view is not its full window (the Terminal's
panels: the main chart's dates); without one the full window is the default and the module adds the room (UD188, the
user: "Kemana fitur ini?" when a drag did nothing at the first view).
The Terminal's price pane (RF48, UD512 A, the user 2026-12-19, from pictures of FORE 1H after a reset with the candles filling
30 %, 50 % and 70 %: "Go with 70%"; it had been 30 % since RF28, UD485 B, 2026-12-18, and the user found it flat: "chartnya jadi
gepeng semua ... ideally harusnya kelihatan lah secara struktur"): its default view fits the visible candles and main line (grid
cells too) and a compared asset on its own scale into 70 % of the pane, 8 % above and 22 % below (`terminal/src/data/priceRoom.ts`),
the axis stopping at 0 in Price (UD494 asked); the right axis shared with the lots lines keeps 70 % too (UD495 asked); a
double-click on the axis gives this view back. The label spacing is the axis's own rule (`terminal/src/ui/priceAxis.ts`, at least 30 px between labels, RF46, UD509). The Terminal's settings dialogs (indicator, compared asset, alert) float over the chart (RF26, UD483
A): no grey layer, moved by the title, the chart behind hovered, zoomed and dragged while one is open; the boxes that ask one
thing (a name, a confirmation, Search markets, the Indicators menu) stay modal.

**C4a. Whole axis labels.** A price axis draws whole labels only: a label its pane would cut at the top or the bottom edge
is left out, as TradingView's axis does, and a chart under a toolbar starts a little below its line (the Terminal 8 px). Every
chart takes it from `apps/edge-bff/shared/lw-axis.ts` (lightweight-charts `entireTextOnly`); `tests/test_chart_whole_labels.py`
fails on a `createChart` without it (RF39, the user 2026-12-19, ERRORS M998).

**C5. Getting back.** A double-click on an axis gives that axis its default back. The reset control gives every axis its
default back and hides at the default view. It is the module's: the text button "Reset zoom" on the pages' cards and
windows, the refresh icon (↻) in the Terminal's right panel (there "back to the main chart's view"). It sits at the plot's
top right corner, 4 px in, or, where that corner holds a label (a quadrant's name), in the band above the plot with its
right edge on the plot's (`resetAbove`); it never covers a label or a figure. A repaint redraws only the chart's drawing:
the host keeps the module's control (ERRORS M642: a box wiped on every repaint lost "Reset zoom" for good). A click on
an axis belongs to the axis: it never reaches the chart's own click (the module stops it).
The Terminal's charts open as they were left (the user 2026-12-24, UD609 A, ERRORS M1094; `terminal/src/data/viewKeep.ts`,
`app/keptView.ts`): each saved layout, chart of the grid, ticker and timeframe keeps its own dates and its price axis when it was
set by hand, on the account, the 200 looked at last. A view with the newest candle in it follows new candles, one in the past
stays on its dates; an axis no candle stands in any more fits itself. Never zoomed, a chart opens on the default view; the reset
(Alt + R, the timeframe pressed again, a double-click on the dates) gives the default back and forgets the kept view. A panel
opened or a window resized is no zoom: the candles keep their width, and a kept view holds as many as show in the new room
(ERRORS M1108: it opened with the candles of the wider room, each narrower). The axes of the panes below and the right axis always fit themselves.
Exception the user set (EXEC-CHART-PATTERNS PS-R4, CP64, 2026-12-18: "di fill ada tulisan reset zoom. Ini tidak perlu ada.
Fungsi reset zoom kita bisa pindahkan dengan cara mengklik area chart, klik kanan, dan akan muncul pop-up tulisan reset chart
view", then "Pattern Scan saja"): the Pattern Scan chart has no "Reset zoom" button. A right-click on it, a press held 550 ms
on a touch screen, or the ContextMenu key or Shift+F10 on the focused chart opens its menu, drawn as the Terminal's
(`terminal.css` `.dr-menu.ctx`, `.dr-mi`): "Reset chart view" (Alt + R) and, on a flag, pennant or tight flag, "Reset to
EDGE target" with EDGE's target, off while no pole start of the person's is kept; ↑ ↓ Home End move between its items,
Esc or Tab closes it and gives the focus back to the chart. Alt+R anywhere on the page and 0 on the focused chart give the
default view back too, gliding (C15); a double-click on an axis stays as above. The module draws no control there
(`dateZoom` `resetControl: false`) and the page calls `zoomReset(host)`; every other chart keeps its control.

**C6. Selection, marked and linked.** A click on a point (or a day) selects it; the selection stays marked while the
pointer is away: a point with the crosshair and both axis chips at its values (Broker P&L's Depth vs size, card and window, the Foreign ×
Domestic window), a day with a dotted line on a light yellow band (`rgba(250,204,21,.3)`) through every pane. Where a
table lists what the chart draws, the two are linked both ways (`UI_TABLES_LAYOUT.md` T6): a row clicked marks its item;
an item clicked selects its row and brings it into view; a row under the pointer marks its item lightly. A clicked day
drives what the chart's side shows (its brokers, with "Back to the period").

**C6a. How a selection looks (EXEC-UI-CONSISTENCY, the user 2026-12-12).** A click on a chart item selects and marks it
in place and selects its table row (decision "3A"); it opens no popover and never navigates by itself. Where the old
popover held "Open in Terminal" (Sector · Rotation · Stock momentum quadrant, Sector · Overview · market map, Overview ·
Market map), an "Open TICK in Terminal" button stands in the panel's title row while a stock is selected. A selected
treemap tile has no border or ring, only a shadow ("tanpa tanda, tapi shadow saja": HTML `box-shadow:0 3px 10px
rgba(0,0,0,.32)`, SVG `drop-shadow(0 3px 5px rgba(0,0,0,.32))`, `.6` in dark, the tile on top). Exceptions the user set:
the Leaderboard's Participants "Consistency vs strength" and Nego + Cash "Non-regular value vs own history" scatters
show no selected mark on their card ("buat selected state tanpa response apapun for now"); the Sector pair matrix cell,
the Rotation timeline's week column and the Rotation compass cards keep their rings ("Yang lain
leave as is"); a selected Radar candidate card has no ring since the user 2026-12-15 (EXEC-TERMINAL-REFINE R12: "Cards juga
selected state jangan ada border hitam, cukup shadow pop up"): its border line goes and the soft shadow `--shadow` (the
Terminal's `--sel-shadow`) lifts it, under the pointer too (`radar/tests/look/view.mjs` R12). A selected scatter dot (the user 2026-12-12, UI-ENHANCE-BATCH: "opsi 2",
"Option A — Garis berhenti di titik"; the standard for every scatter since the user 2026-12-13: "juga untuk selected state
opsi 2 untuk scatterplot tadi juga masukan", "1A"): filled in ink (`--text`, a 1.5 px `--surface` ring), a dashed line
from each axis to the dot and none past it, its values held as chips on both axes while the pointer is away (`axHover`); a
new scatter with a selection draws it so: the ink dot at the point's own size, drawn once, with no larger dot, halo or ring
under or around it and the point's name no bolder than the other names (EXEC-TERMINAL-REFINE R14, the user 2026-12-15: "sector
analysis tidak boleh ada kotak merahnya Ketika selected state - harus sama seperti modul broker PNL Net foreign vs price", the
Leaderboard's chart of that name; the Sector cards' Momentum and stock momentum quadrant drew a larger coloured dot, and a halo,
round the ink one; `sector/tests/look/zoom_hover.mjs` R14). The Sector Rotation map is the exception, card and window alike
(UD288 B, the owner 2026-12-16: "288 = B"; the owner's rule for its window, 2026-12-13: "its card's own selected state
(quadrant colours, chosen sector large and bold with a strong tail, others faded), no opsi 2"): its chosen sector's head is
9 px in its sector colour (`--sec-<name>`; UD422 B for the window 2026-12-17, UD433 B for the card 2026-12-18), its name
bold, its tail and weekly points 2 px in that colour, the other sectors faded in their quadrant's colour (heads 28 %, tails 10 %),
and it has no ink dot, no dashed guides and no axis chips; one rule for both (`sector/src/cards/rot.ts` `ROT_SEL`, read by
`xv-rot.ts`; `zoom_hover.mjs` UD288 B compares the card with its window). The colour is one rule for both
(`cards/rot.ts` `rotFill`): a chosen sector in its sector colour (the window's legend chips too), the others in their
quadrant's colour; the quadrants' tints unchanged. The quadrants' hues are one palette for the card, its window, both
compasses and the window's tags and scatter (`sector/src/quad-colors.ts`, Weakening `--amber-500`; UD450 B f, ERRORS M939). A
window opened from a card that highlights several sectors opens with every one of them chosen, each in its colour (UD449 B,
the user 2026-12-18: "B: jendela terbuka dengan semua sektor yang disorot di kartu"; `xv.ts` `pickOf`, `Card.hi`). On the Leaderboard's Net foreign vs price (card and window), the Consistency vs
strength and Non-regular value windows, and Broker P&L's Depth vs size; the scatters that keep another mark until they are
next changed are listed in section 5. A zoomed scatter of a window with a table lists only its stocks in view ("N of M stocks in
the chart's view"), as Depth vs size. The Leaderboard's rank chart ("Whole universe in rank order"): the wheel zooms its
ranks, the value axis follows the bars in view, the hover's ticker and rank stand on the rank axis below the plot (C1
chips), no bar under it; Shift + wheel or a sideways swipe moves along the ranks by the pixels turned, the span kept (C2;
EXEC-TERMINAL-REFINE R13, the user 2026-12-15: "shift + scroll = horizontal scroll"; it zoomed out before); Reset zoom or a
double-click on the rank axis gives the whole universe back. Click again or Esc clears a selection, except where a panel
always has one item chosen. Hover stays lighter than the selection and never draws a dark border.

**C7. Panes.** The panes of one chart share their dates (a zoom or a move of one moves all), touch with no gap or divider
between them, and share one hover line drawn the full height of every pane with no break; the clicked day's mark runs
through all of them. Each pane has its own value axis and chips; the X chip sits on the date axis (the bottom pane).

**C8. A panel that follows another chart.** A small panel beside the main chart (the Terminal's right panel) shows the
main chart's dates while it is not zoomed, and follows when the main chart moves. Zoomed or stretched, it keeps its own
view with a one-line note, until the refresh icon (or a double-click on its axes) gives it back. A panel's chart ends at
its data's last date and says so ("Broker data to 09 Nov 2026 · the chart shows prices to 23 Nov 2026"). The first
drawing is the following state: no refresh icon, no zoom note. It follows the crosshair too (the user 2026-12-11: "hover
state ke main chart, tidak ada X dan Y axis dan horizonal di inventory vs institutional. Harusnya seperti broker
inventory"): wherever the crosshair is led from (the main chart, another chart synced with it, another panel), the panel
draws the dashed vertical line and the date chip of that day; the panel under the pointer adds the horizontal line and its
value chip and moves the main chart's crosshair. Panels listen to one channel that every source announces on (the
Terminal: `ctx.onCross`, `flow.ts`), never to one chart's own event: a crosshair set from code fires none.

**C9. Axes.** A value axis is drawn as a line with tick labels and light grid lines at nice steps (1, 2, 2.5, 5 × 10ⁿ);
at the default view a chart keeps its own step and labels, zoomed or stretched it takes the window's (`winTicks`;
`atAxis` tells the default view exactly). Axis titles say the unit. A tick label never sits under another label.
One axis has one unit (ERRORS M1102): on the Terminal's main chart the right axis belongs to the first shown indicator with a unit of
its own; an indicator in another unit, or a compared ticker, takes a scale without labels, and its legend row gives its values.
A date on the time axis stands under its own day: a line, a picked day or an event out of view has no label there, and two dates
closer than their labels stand side by side, each whole (`terminal/src/data/axisPills.ts`, ERRORS M1108). An event of the future
(an announced dividend, a meeting) stands past the last candle at its own distance in sessions, never on the last candle (M1098).

**C10. Labels on the plot.** A label of a point (a ticker, a date, "now") takes the first of several places around its
point that covers no other point, no label placed before it and no fixed name (a quadrant's), inside the plot; one that
fits nowhere is left out and counted in the chart's note. A request for labels on one surface (a window) is gated to that
surface (ERRORS M643).
On a phone the legend stays inside the price pane (it scrolls when it is longer), a pane's name keeps at least a third of its row
with its actions behind "…", and the chart's note takes a line of its own above the legend (ERRORS M1103, M1108).

**C11. Controls are not drawn again by a view change.** A zoom, a move, a hover or a selection redraws the chart's
drawing only; the panel's controls, its table and the page stay (`PAGE_PERFORMANCE.md` rule 3). A layer that depends
on the selection is drawn from the same series as the rest of the chart (ERRORS M641: the big-day arrows stayed the whole
group's while the lots pane followed the broker clicked).

**C12. Touch and keyboard.** The user 2026-12-30 ("Kerjakan 6 dulu", to "Chart bisa digeser dengan jari di HP? Ini aturan bersama
semua chart EDGE"): a finger does on every chart of the module what it does on the Terminal's main chart.
- One finger **sideways** moves the view, and a quick one lets it glide on (C3, C15); on the dates' axis it stretches them (C4).
- **Two fingers** zoom what is between them: the dates of a date chart, both axes of a scatter (C2).
- A finger that **rests a moment** first (240 ms, the Terminal's own) takes the crosshair along and leaves the view.
- A **tap** shows the crosshair there and keeps it, also when the tap chose a line, a dot, a day or a broker and the chart, or its whole card, was drawn again.
- On the Terminal on a phone a tap up to 20 px beside a **drawing** chooses it, and its name with **Remove** stands at the foot until something else is tapped (the user 2027-01-01: "Klik
  horizontal line should appear option untuk remove. Ini berlaku untuk semua drawing"); a drawing an alert reads asks first, as everywhere. The timeframe at the foot, **held**, shows the timeframes in a
  strip: the finger up is a longer one, down a shorter one, and letting go takes it ("D, kalau di hold kemudian di fingertipnya dinaikin diturunin, akan merubah time frame").
- **Up and down in the plot is the page's scroll**, always. Where there is nothing to move (the whole of it is in view) a slide reads, as before.
- A finger **up or down on a value axis** stretches it, as the mouse does (C4), and **two taps** on an axis give it back (C5), on every chart that zooms (the user 2026-12-31: "y axis tidak
  bisa ke kecilin/ besari", then "chart lainnya samakan juga"; ERRORS M1890). The page does not scroll from a value axis: it scrolls from the plot and from beside the chart.
- **A lightweight-charts chart** (the Terminal's main chart, the Flow Timelines, Broker P&L's stock chart; `apps/edge-bff/shared/smooth-nav.ts`): once a value axis is set by hand, a finger up
  or down in the plot moves the prices too, unless the page or a window around the chart scrolls.
- Not by a finger: a Ctrl box, a range picked by a drag (C14 B: the
  slide moves, as Shift + drag). The Leaderboard's rank chart keeps its own: a slide picks a range of ranks.
A chart that offers a menu by a held finger (Pattern Scan, the Strategy Monitor's Indicators tab) opens it at 550 ms, while the finger is still.
Module: `fingers` in `chart-zoom.ts`, bound by `dateZoom` and `scatterZoom`; a page adds nothing, but a chart that keeps an automatic value axis of its own ends it in `byHand`. Checks:
`verification/charts/finger_check.mjs` (every chart of six pages), `terminal_look/finger_check.mjs`, `verification/charts/axis_finger.mjs`; section 4.

A chart that offers arrow keys (Sector's Breadth) moves and zooms by them as by the gestures. A tap that also picks a line or a dot
draws the chart again and the crosshair comes back at the tapped point (SECTOR-QA-20261214 F-05). The Sector expand
windows' date charts take the focus: ← → move the dates by a tenth of the view, + − zoom at its middle, 0 gives the full
view (E-09, `apps/edge-bff/sector/src/xv.ts` `lineChart`). On a touch screen a long press (half a second, the finger still) does
what Ctrl or Cmd + click does where a part compares or adds: the Sector expand windows and the Rotation cards (the user
2026-12-14, UD244 "3A"; `sector/src/ui.ts` `initLongPress`, parts marked `data-cmp`; check `windows.mjs` XW-16).

**C14. Picking a range of dates.** The user, 2026-12-11 (EXEC-IR-TIDY): "Juga fungsi ALT + B dan Hold kiri dan drag (ini
suruh saya pilih saja nanti ketika saya mau ini di applied)". Two methods:
- **A. Alt + B.** The key (or a "Select on chart" control) starts a picking mode: a layer takes the pointer, a drag or a
  click on the first and the last day picks them; Esc or the hint's Cancel stops (the Terminal's main chart,
  `terminal/src/app/rangeSelect.ts`; the right panel's Custom → Select on chart). The chart neither pans nor zooms while
  picking. Where a window has the method, Alt + B picks on the window's chart while the window is in front.
- **B. Hold and drag.** Holding the left button in the plot and dragging across days picks them; a press and release on
  one day stays the day's click (C6); Esc while dragging cancels. The plot then moves as C3 says (Shift + drag, a sideways
  scroll, the thin scrollbar). The module does it: `dateZoom` with `pick` (start, move, end, cancel), so a press on an axis
  stays the axis's (C4) and the release never reaches the chart's click.

**One day, marked at once: Alt + S** (the user 2027-01-01, UD1164: "seperti fungsi ALT H di termianl yang mana meremark hanya 1 tanggal"; mockup "Sesuai, bangun"; on the beta, the chat's lab module `terminal/src/app/lab/chat/`).
As Alt + H places its line, the key marks the candle under the pointer without a click: a dashed 1 px line in C14's blue (`#0070f3`) through every pane, its name (S1, S2 ...) in a blue tag at the top of the prices and its date as a blue
pill on the time axis. The same key on a marked day takes it off: one press one mark, that of the very candle, else of those whose line stands on it (a month holds several days) the one made last; a candle inside the band of a longer mark is marked by itself (ERRORS M2020). Ten a ticker at most, each keeping its name when another goes; kept in that browser until taken off, seen with the chat folded too, and on every chart of its ticker where several stand side by side, whichever is in front. A week's candle marks its week, a candle of
minutes or hours its whole day, a coin's candle its own time. The names stand clear of the legend's rows and of each other, over the candles; the cards of an answer stand over the lines. It changes nothing in the right panel, and the period of
Alt + B stands beside the marks as B. Pressed while a question is typed it marks too where the pointer is over the chart; while anything else is typed it does nothing. No key, no mark: not on a phone.

Which method a chart takes is the user's choice: when a chart is given a range pick, the agent asks the user, with the two
methods, before building it, and records the answer. Either way, while dragging a blue band (`rgba(0,112,243,.1)`, its
edges `rgba(0,112,243,.6)`) and a line with the range's dates and sessions ("06 – 25 Aug 2026 · 14 sessions") show; after
the release the range stays marked through every pane (the Terminal's main chart: its first and last day stand on the time axis
as pills like the crosshair's, blue with white text and the year, "15 Dec '25"; the user 2026-12-24: "tambah pill", UD611 A), what the chart's side shows (its table) is summed over the range,
and the reset control (C5) or "Back to …" clears it together with the zoom. Chosen so far: the Terminal's main chart, A;
the Institutional vs Retail window, B (the user 2026-12-11: "bukan alt b, tapi klik kiri tahan"); the Leaderboard's rank chart,
B on ranks instead of dates (its drag since 2026-12-07; until 2026-12-27 its grey mark went with the release, ERRORS M1470). On it
the range stays as the band and two blue pills on the rank axis, the first and the last stock with their ranks ("KDTN · #105"),
which never touch each other nor stand on a tick label; the table follows while the drag moves; Clear range takes the mark away;
Reset zoom keeps it (it is no part of the view), and a window or a filter that ranks other stocks there lets it go (the user
2026-12-26, of three options in `verification/leaderboard/mockups/`: "B").

**C15. Smooth: every chart that zooms (the standard).** The user, 2026-12-12, with the guide "Chart Statik dengan Zoom
Scroll dan Geser Time Series yang Halus": "kita akan aplikasikan ini pertama-tama di terminal terlebih dahulu. Yang di-copy
dari sini adalah interaksinya saja. Smoothness"; 2026-12-13: "Ini sudah alright, masukan ke page interaction MD", "kita sebut
interaksi ini smooth", "1A" (a standard: every chart that zooms takes it, a new chart included) and "2A" (in the shared
modules, so every chart that uses them takes it at once). The view never jumps to the end of a gesture: it chases its target
frame by frame with exp(-dt/tau) (tau 70 ms, the same feel at 60 Hz and at 144 Hz), and nothing runs while nothing moves.
- **The wheel** zooms at the pointer in a glide (18 % a notch, a trackpad's small steps in proportion; each turn adds to where
  the glide is going, so a fast wheel goes as far as its turns); Shift + wheel and a sideways scroll move along the dates by
  the pixels turned (C2); Ctrl + wheel (a trackpad pinch) zooms at a capped speed.
- **A drag** follows the pointer without lag and, released while moving (within 80 ms of its last move), glides on and slows
  down (friction 4.5 per second); released after a stop, it stays (C3: only a zoomed or stretched view pans).
- **Ctrl (Cmd) + drag** draws a box in C14's blues; the dates and the values inside it (a scatter: both axes) fill the view in
  a glide. A Ctrl-click (a box under 8 px) stays a click.
  **A chart that holds drawings** (the Terminal's price chart with its indicator panes, the Flow Timeline, an asset's Flow
  Timeline) follows TradingView instead (the user 2026-12-23, EXEC-REFINE-23DEC D13, UD519 A, UD537 "ok"): Ctrl (Cmd) + drag
  selects every drawing that has any part in the box (an ink dashed box, so it reads apart from the blue zoom box), Delete
  removes them, a drag of one moves them all, Esc or a press on empty space lets go; the box zoom is **Shift + drag** there.
  The choice is one over every chart it reaches (ERRORS M1021): let go, removed (Delete, the toolbar's trash, the menu), taken
  back by one Ctrl+Z and moved together (`terminal/src/app/drawChoice.ts`). A press on a drawing, inside a filled rectangle too,
  belongs to that drawing: a box starts beside it.
  Every other chart keeps Ctrl + drag as the box zoom. In the code: `shared/smooth-nav.ts` `pickBox`,
  `terminal/src/app/pickBox.ts` (which drawing a box holds), `terminal/src/app/drawings.ts` `pickDrawings`.
- **An axis**: a drag stretches it at once (C4); a double-click glides it back (C5); the reset control glides every axis back.
- **A value axis the chart fits itself** (`dateZoom` `autoY`) stays automatic on a wheel, a drag and a throw: only the dates move,
  and the axis follows what is in view until the person stretches it or draws a box (ERRORS M1021). **A box on lines counted from
  the view's first date** (cumulative lines) chooses its dates and the axis fits them; a box on prices keeps the prices inside it
  (`boxed`).
- **An auto-fitted value axis** (lightweight-charts) glides while the view moves, 50 ms both ways (each series' range; the user
  2026-12-13 "B" after the mockup of options A, B, C: the guide's 160 ms while narrowing left an indicator pane's bars short
  for about a second after a zoom in, e.g. FL53 EDGE Frequency Analyzer).
- **With reduced motion** (the system's setting) a zoom, a box or a reset is there at once and nothing glides on.
- A press stops a glide where it is; a range set by the page (a timeframe, a synced chart, new data) is taken as the view.
Where it lives: `shared/chart-zoom.ts` (`dateZoom`, `scatterZoom`: every hand-drawn chart of the Terminal's right panel
and windows, Market Overview, Sector Analysis, Broker P&L, Leaderboard; Ctrl box on every scatter, `box: false` turns it
off), `shared/smooth-nav.ts` (the lightweight-charts charts: the Terminal's main chart, Flow Timeline and asset Flow
Timelines, Broker P&L's "Close and avg cost"), and the Leaderboard's rank chart (its own wheel glide). A new chart that
zooms uses one of them, never its own variant. Exceptions the user set: a double-click in the Terminal's plot maximises the
chart or a pane, which stays maximised after a timeframe switch, a live candle's rebuild and a reload until a double-click
or Esc gives the panes back (`ml.chart.max`, ERRORS M754, the user 2026-12-15) (the guide's "double-click resets" is the date axis, Alt+R and the right-click menu there, which glide
back; the user 2026-12-13 "4A - leave as is"); a drawing pressed or a drawing tool armed takes the press (ERRORS M422);
Alt+B picks without moving the chart (C14 A); a C14 B chart's plain drag picks a range (Shift + drag moves and glides); touch
stays with the page or the library. Checked by `verification/terminal_api/terminal_look/smooth_nav.mjs` (N1-N12),
`fling_check.mjs` (the crosshair stays at the pointer during a glide), the pages' look checks (their zoom steps wait for
the glide), the arithmetic by `terminal/tests/data/smooth_nav.test.ts` and `sector/tests/chart-zoom.test.ts`.

**C15a. Smooth scatter (opsi B; the standard for a scatter).** The user, 2026-12-13, after the mockup
`EDGE_proposal_smooth_scatter.html` (left the beta, right the proposal): "Catat kita akan pakai opsi B ya untuk scatterplot",
the targets "ok catat dulu" (EXEC.md EXEC-SMOOTH-SCATTER), go 2026-12-14: "Sync with main, proceed.". On top of C15:
- **A zoom, a Ctrl box, a double-click on an axis and Reset glide 350 ms with an ease-out** (cubic), instead of the 70 ms
  chase; each wheel turn starts a new glide from where the view is to where the turns lead (`scatterZoom` `ease: EASE_MS`).
  A throw (C15) keeps its friction.
- **The grid moves with the points and the axis numbers fade:** a tick that enters the axis fades in, one that leaves fades
  out (its alpha chases its goal with exp(-dt/140)), so a change of step never jumps. The numbers fade only while the view
  moves; a drawing for new data or a selection puts them in place at once, as does reduced motion.
- **The points grow a little as the view zooms in:** radius × (zoom)^¼ of the default view, never past 7 px (a point
  already larger keeps its size), and a label keeps its distance from the larger point.
- **Drawn on a canvas** (`shared/smooth-scatter.ts` `smoothDraw`: the grid, the numbers, the points, the trails, the labels,
  the quadrant shading and names, the selected point). The svg above the canvas keeps only what a pointer, a keyboard or a
  screen reader reaches: the crosshair and the axis chips (C1), the selected point's guides and chips (C6a), and on a card
  whose points are focusable (Sector) each point as a transparent target with its role, name, hint and keys. Hover, click,
  the table links and the opsi 2 mark stay as they were.
- **Where:** the eight scatters of EXEC-SMOOTH-SCATTER, card and window each: Terminal Foreign × Domestic (panel and window),
  Broker P&L Depth vs size, Leaderboard Net foreign vs price (f4), Consistency vs strength (p5), Non-regular value vs own
  history (b3), Sector Momentum, Rotation map and Stock momentum quadrant (the Sector windows' `xv.ts` `scatterChart`, which
  the Pair matrix Beta window shares). Line and bar charts keep C15 (outside this decision). A new scatter draws through
  `smoothDraw` and binds `scatterZoom` with `ease: EASE_MS`.
- **Checks:** a canvas has no elements to read, so a browser check reads `host.__drawn` (the points with their tags, the
  texts with their fonts, the ticks with their opacity; `sector/tests/look/drawn.mjs` measures their boxes) and waits for
  `[data-fade]` as for `[data-glide]`.

**C13. Size.** A chart draws at its box's size and draws again when the box changes (a window resized, a panel
opened); a chart drawn before its box took its size is drawn again (`UI_TABLES_LAYOUT.md` L3).
A price axis that takes another width (longer labels after a filter, a value badge, one digit more) is no change of the box and
nobody's move: the dates in view stay and the candles take the difference, on the charts that follow too (`terminal/src/app/holdAtAxis.ts`,
`kept_view_check.mjs` 10; ERRORS M1198: the first candles left the view, and a total over the visible candles changed by itself).

**C16. Legend hover: spotlight (the standard).** The user, 2026-12-13, choosing from ten options
(`EDGE_options_legend_hover.html`): "8 aja". Pointing at a legend item draws its series thicker on the chart and fades the
other series (to about 15 %) and the other legend items (to 40 %); leaving the legend restores them all. The hovered item
itself only darkens its text: no background, no border, no shadow, no pill (the white pill with a shadow was a button's
generic hover leaking into a legend). A click still hides or shows the series (decision 10). A legend of colour keys that
names no series (a heat or treemap scale) has no spotlight. It reaches the series on the right axis too (IHSG beside
breadth). Where it holds now: the Sector Analysis expand windows (EXEC-SECTOR-WINDOWS, `apps/edge-bff/sector/src/xv.ts`
`legend`, guarded by `tests/look/windows.mjs` XW-10) and the Terminal's Broker inventory, panel and window (EXEC-TERMINAL-REFINE
R3, 2026-12-15: a chip, a window row or a line spotlights its broker; `apps/edge-bff/terminal/src/app/invSpot.ts`, guarded
by look_check11 R3); the other legends (`shared/legend.ts`, Opsi 1 grey fill today) follow
on the user's word (SW5 1: "the Sector windows only for now"). The click of decision 10 holds in the Sector windows since
SECTOR-QA-20261214 B-09 (one rule in `xv.ts`: a window's own items first, × removes a compared sector; any other item
naming a series hides or shows it, the last shown stays, a colour key is no button; the plot keeps its room). Since
EXEC-REFINE-17DEC RF13 (the user 2026-12-17, UD402 "3A ... garis 4 warna maksimal tidak dipakai"), a click on a sector in a
Sector window highlights it (the others fade), Ctrl/Cmd+click adds or removes one, a click on empty space clears; Esc clears
a picked stock first, then the highlight, then closes the window; each sector keeps its own colour (`--sec-<name>`, UD401),
with no limit on the coloured lines there (`sector/src/xv.ts`, `eda4d2258`, `66a77311d`; look `tests/look/refine17.mjs`).

**C17. Live movement.** A mark that follows a live price moves to its new value by a glide of 250 ms that slows at its
end (cubic ease-out; the user 2026-12-11, of ten movements shown side by side: "Opsi 2 ya"), never by a jump, a bounce
past the value or a flash. Only the drawing glides: the figures beside it (the axis label, the legend, the indicators,
the statistics) read the real value at once, and on the way the mark stays between its old and its new value (a wick
never ends inside its body). A new bar grows from its open. The mark jumps instead when the viewer asked for less
motion (`prefers-reduced-motion: reduce`), when the tab is hidden, and for a bar that is not the newest. The duration is
one constant (`GLIDE_MS`, `apps/edge-bff/terminal/src/data/liveMotion.ts`); a frame of the glide takes at most 8 ms, and a move of less than a pixel is drawn once, at its end (ERRORS M1703). A
price written outside a chart that follows the live one (EDGE's tabs; the user 2026-12-26, of ten ways shown side by side: "Nomor 8") changes digit
by digit: only the digits that changed roll one step, up for a rise and down for a fall, in the direction's colour for 0.9 s; the text is the
real price at once and the box never moves (`apps/edge-bff/shared/roll-price.ts`).

**C18. Countdown to the candle's close.** While the newest candle is live, the time until it stops changing stands under
its price on the axis, in one box with it and in its colour (the user 2026-12-11, with a picture: "boleh tambahkan juga
detik ... ini detik to candle close"), sized as TradingView's (the user 2026-12-14: "size wise dan ukuran, bisa samakan seperti trading view punya? retain existing colour"): the second line directly under the price at an axis label's height, the box as wide as the wider of the two labels at the plot's side of the axis, not the axis's full width: `53:35` below an hour, `05:53:35` from an hour on, one step a second. A label the page draws is the library's primitive label: it keeps the tick's room with no tick drawn and 2 px more above and below (fs x 21/12 tall), so the box counts both and stays one box when the countdown has hours and is wider than the price (ERRORS M751, the user 2026-12-15; `countdown_box_check.mjs`, 4H and 15M on the left axis). The box is drawn over the axis's tick labels and under the labels (lightweight-charts' normal layer), 3 px past the wider label, so no tick label shows on it (ERRORS M762); the countdown shows 00:00 for the candle's last second, then goes. It counts to
the bar's end on the exchange's clock, which the data source gives (the worker's `end_s`, from the exchange's trading
hours), plus the feed's delay, so it reaches zero when the candle on the screen is final. It follows the label as the
price glides (C17). There is none for a closed candle, for a candle whose end or delay is not known, and for a candle the
feed's bar does not end (a weekly or monthly candle). A second of it draws no candle again and takes at most 8 ms. The
price label itself stands at the NEWEST candle's price, in that candle's colour, wherever the chart is dragged (ERRORS
M681; the user 2026-12-14, UD235-5: "ya" to "the axis label always the live price with its countdown, also scrolled
back"): with the live candles on, the page draws the price label, the countdown and the series' title tag itself
(`app/liveBar.ts` CloseLabel), because the library's own label shows the last VISIBLE bar. A newest price outside the
visible price range is not drawn (as the library's label).

**C19. Borders between charts and the legend line of a multi-chart Terminal.** The user, 2026-12-14 (UD247 "2A", UD246,
UD249 "1A 2B", changed by UD251; EXEC-TERMINAL-MULTICHART decisions 5 and 6):
- A border between two charts is dragged to make the charts beside it larger or smaller; a chart stops at 120 px. Under the
  pointer and while dragged it is a 1 px black line without a shadow (TradingView's border in blue was the model; the user
  first chose "Kita bordernya warna hitam saja dengan shadow", then on 2026-12-17, UD404, the same line as a table's
  resizable column border, UI_TABLES_LAYOUT.md T12: "ya - masukan page interaction md nanti kita sbg design standard untuk
  kolom yang bisa dirubah gapnya"; in the code since EXEC-REFINE-17DEC RF17, `terminal/src/app/grid/grid.css`, `304d02806`); a
  double-click makes that row or column of charts equal again.
- A border between two panes of one chart (the close above the brokers in the Broker inventory window, any chart of
  stacked panes) is the same thing for rows (the user, 2026-12-17, EXEC-FEATURE-ADD-17DEC FA6: "Ini kalau kita klik, maka
  fungsinya sama seperti melebarkan atau mengecilkan kolom. Cuma bedanya ini row"): it can be grabbed over the window's
  whole width, the value axis included; under the pointer and while dragged it is the same 1 px black line without a shadow
  (T12 of `UI_TABLES_LAYOUT.md`), the pointer a row-resize cursor; the drag gives one pane more height and the other less
  (each keeps a least share); a double-click gives the default shares back; the tooltip and the crosshair stay away while
  the pointer is on it. The same holds for the border between a chart and the table under it (the user, 2026-12-17: "berlaku
  jg untuk broker table"): in a window of fixed height the drag gives the chart more height and the table less, or the
  reverse, the table scrolling inside its box; a double-click gives the default back; a folded table hides the border and
  the chart takes the table's room. The
  shares are kept per arrangement in the browser (`ml.grid`) and in a saved layout's grid (`sizes`).
- Each chart's legend line ends with the hovered candle's change against the candle before it, signed and coloured
  ("+15 (+0.53%)"), on every chart and timeframe. Chart 1 says "Main" as a badge, white on black, without the legend's
  white halo (UD251: the halo made the letters glow).
- The Session lines switch (UD251, the user 2026-12-14, replacing UD249 2B): none on the toolbar; each chart on 5M, 15M or
  1H has its own in its legend line right after the date, with one chart or several, so the figures after it never move
  it. None on 4H (its lines are drawn only zoomed in, so a switch there seemed broken), D, W or M.
- Code: `terminal/src/app/grid/arrange.ts` (`tracks`, `dragShares`, `bordersOf`), `coordinator.ts`, `app/flow.ts` (`put`),
  `app/chart.ts` (`legendSessionSwitch`). Check: `verification/terminal_api/terminal_look/multichart_check.mjs`.

**C20. A line split by investor type: its badge and its stroke.** The user, 2026-12-17 (EXEC-FEATURE-ADD-17DEC FA5, UD412
"Pakai B4"; then "Badge pakai B4... ini masukan ke page interaction nanti buat consistency"): where a broker's line is split
into its Foreign and Domestic clients (Broker Inventory on the price chart, the Broker inventory panel and window, any later
chart that splits a series by investor type), the Foreign (or Both) line is solid in the broker's own colour and its
end badge is filled with that colour, its text white or dark (the ink, #171717), whichever reads the higher contrast on its
fill (UD427 A, the user 2026-12-17: dark text on the light palette colours, white on the dark ones; at least 4.5:1, design
system decision 12, wherever either can: of the palettes only #d6409f reaches neither, the ink 4.35:1, asked as UD437); the
Domestic line is dashed in a lighter shade of the same colour and its
badge is filled with that lighter shade, dark text (contrast at least 4.5:1, design system decision 12). The lighter shade
may not equal another broker's colour of the palette on the same chart. The badge reads the broker's code and the side
("AK·F", "AK·D"); one line for all clients reads the code alone. In the code for Broker Inventory · Price Chart (EXEC-FEATURE-ADD-17DEC
FA5: the rule in `terminal/src/data/brokerAgg.ts` `splitEntries`, `splitName`, `splitShade`, drawn by `app/flowIndicators.ts`
and `app/indicators.ts`; look_check11 "FA5") and the Broker inventory window (FA6: `app/invWindow.ts`, the same
`splitShade` since `e6347d7a8`, ERRORS M872); the right panel's chips do not split. The text rule's one home is
`terminal/src/data/brokerAgg.ts` `badgeInk`, read by `app/indicators.ts` (the axis badges and the code tags of FL23, FL51,
FL52) and `app/invWindow.ts` (the window's end badges, an inline style: a fill attribute loses to the window's
`.iw-svg text` rule, ERRORS M890). Checked as drawn: look_check11 FA5 and FA6 (pixels).

**C21. The indicator legend on the price chart, and a pane's title.** The user, 2026-12-25 (UD655; mockups `mkfont`), after seeing
the denser legend of UD649 on the beta ("yang ini terlihat aneh"): "10 px oke", "24 px OK", "Bangun dengan 60%". Where a pointer
hovers (a mouse):
- the words and figures of the price chart's legend are 10 px, a row is 20 px tall and stands 24 px from the next;
- a row lies on its own white veil, 86 %; a hidden indicator's veil is 60 %, so its pale words are readable and the candles
  behind them stay in sight (as TradingView's). Its figures and switches stay on its row;
- a row under the pointer shows its buttons and filters at the row's height, so no row moves. Only a row whose filters do
  not fit the legend's width wraps them under it (1152 px with four filters), as before.
A touch screen keeps its rows (its buttons are 30 px; a tap needs the room, design system rule 14).

An indicator's own pane (ERRORS M1149; "ini adalah column chart warna hijau, tapi dia seperti tertutup background warna abu-abu
tipis"): its title row is as wide as the pane, so the row has no veil: the name, the figures and the row's buttons each have
their own (86 %), and nothing pale lies over the bars beside them. Its words are 10 px with a mouse.
As a chart opens the drawing fills its pane (UD657, ERRORS M1150; the user, 2026-12-25: "banyak space kosong yang sebenarnya bisa
digunakan untuk membuat indikator terlihat lebih jelas", "Bangun pilihan B"): it reaches 8 % under the pane's top, beside and behind
the title's words. It stays under the title row where that row holds filter boxes or more than one line of words, in a chart too
narrow for words and drawing side by side, and for a row of cells. Pointing at a title moves nothing that is drawn: the room is
taken from the row at rest. A margin is kept whatever rebuilds the series: code that sets a pane's margins forgets the measured one
with it. An axis stretched by hand stays as stretched.
What a legend says (the small findings of 2026-12-25, UD813; ERRORS M1407, M1413): a mark reads "Yes" or "No" after its name, never
0.0 or 1.0; a percent has its "%"; the title follows the choices (a z-score is not titled "Percentile", on W and M the words
count weeks and months); an indicator with too little history says "Needs 98 months of history (39 so far)"; a line the user
switched off in Style is not explained at all. On a phone a figure never parts from its name.

A pane's height the user dragged stays with its pane (moved, folded, another pane added or removed, Undo; ERRORS M1411,
`paneShare`); a floating box the user did not drag stays where it is while another is dragged (`boxPin`).

In the code: `terminal/src/styles/terminal.css`, the block EXEC-LEGEND-COMPACT; `app/paneRoom.ts` (the one rule), applied by
`app/indicators.ts` `placeRow`. Checked as drawn: look_check11 "legend (w1440, w1152)", "pane title", "pane room" and the block UD813.

**C22. Adding a broker to an indicator's own list: one list, from its legend row and from its box.** The user, 2026-12-25
(UD651: "opsi nambah broker disini (di loaders juga)", "opsi tuk add broker", "opsi tuk add broker lewat this box juga"; "1B",
"2A"; mockup `mk25`). An indicator that holds a list of brokers the user can add to (Broker Inventory on the price chart,
Loaders) offers it in two places that open the same list:
- its legend row: a plus in a circle, the last of the row's own buttons before Remove, named "Add broker";
- its box: a button "Add broker" with a dashed outline in the list's foot (something to add, not a row of figures), its
  left edge on the rows' line marks; an empty Broker Inventory says "No broker on this list yet." and shows the same button.
The list is the Flow filters' broker list (the search by code or name, the dot of the broker's class, code and name, two
columns), placed by L7 of UI_TABLES_LAYOUT.md under the button it was opened from. A broker on the indicator's list is ticked;
a tick adds it, a tick taken away takes it off; the list stays open for the next one and follows its button when the box is
drawn again; Enter ticks the first broker shown, Escape or a press elsewhere closes it and the focus returns to the button.
Each tick is one step of the chart's undo.
- Broker Inventory: a ticked broker is one of the user's (no A of Auto-pick: the rule never takes it off); the count reads
  the brokers on the list of the most it holds (10), and a full list shuts the others.
- Loaders: the list the rule makes (Top N) stays as it is; a ticked broker gets its own row under "Added by you" with the
  figures the rule would give it and its cost line while Cost lines is on, and a × that takes it off again; at most 5.
  A broker the rule already lists is not listed twice. One whose net over the period is exactly 0 reads 0 lots and no cost.
- A plain click on a broker in the right panel (Top brokers, Broker summary): when the price chart's Broker Inventory
  already draws that broker, its line is highlighted there (both lines when split by client); when it does not, the broker is
  added to it, as before; with no Broker Inventory on the chart nothing is added to the chart (Ctrl+click adds the
  indicator, UD514 A). Escape clears the panel's own lock first, then the chart's highlight.
In the code: `terminal/src/ui/brokerAdd.ts` (the list), `app/indicators.ts` (`addBrokerOf`, `Ind.brokerPicked`),
`app/flowIndicators.ts` (`addBroker` of each definition, `extraOf`, `withExtraRows`), `data/invPick.ts` (`holdsBroker`,
`tickBroker`). Checked: `tests/app/add_broker.test.ts`; as drawn, look_check11 "Add broker in the legend row" and
"Add broker in the boxes". Since 2026-12-26 (UD658) such a click acts on Loaders too: a broker it does not list joins it under
"Added by you", one it lists is highlighted there. Net accum and Net dist choose among the brokers Auto-pick added; a broker
the user put on Broker Inventory is always drawn.

**C23. One indicator, several views: Loaders.** The user, 2026-12-26 (UD658: "Jadi akan ada 4 tab. Yang pertama adalah tab
existing"; "Terbuka, bangun semua"; mockup `mockup_loaders_4_tab_v3`). The views are tabs in the indicator's box and the
same choice in its Settings; they draw the same rows, whose figures never change with the view:
- **Lines:** each broker's running average, as before. **Profile + days:** the net lots of each broker per price, the net buyers'
  bars from the period's first day, the net sellers' from its last; at the chart's foot (the lowest 13 %) each day's net, green
  and up what was bought, red and down what was sold (the candles' two colours), the day's largest in the darker tone and the
  rest in the lighter; no broker's colour there, the day's card says who. The volume is not drawn while they are.
  **Profile + zone:** the bars, and a band from the lowest to the highest average of the loaders and of the sellers with their
  joint average as a dashed line. **Zone only:** the bands alone. In the last three the loaders wear warm colours,
  the sellers cool ones, the brokers the user added greens.
- **The brokers' colours** (the user 2026-12-26, UD660: "warnanya benar-benar sulit untuk dibaca. Across broker"; "Pakai
  Usulan 1", mockup `mockup_loaders_warna`; ERRORS M1196). Two brokers of a side are told apart by hue: the first five colours
  of a side stand 14 or more apart (OKLab, times 100), 8 or more to a colour-blind eye; a list of five or fewer takes no
  other. Bars are drawn in the full colour with a 1 px gap between two brokers. A broker keeps its colour while it is listed,
  over another period, Top, timeframe or ticker (`data/loadersView.ts` `holdColors`, the rule of `data/brokerColors.ts`). A
  new set of colours on any chart is measured the same way before it ships (`tests/data/loaders_views.test.ts`, "the brokers'
  colours").
- **Groups:** the brokers picked with Ctrl/Cmd+click become one with a right-click and "Group" (by touch a held finger picks a
  broker and opens the menu; the menu key works on a row's button). A group is one row and one drawing: its lots added, its
  average weighted by lots, a colour of its own; a broker drawn in a group is not drawn again beside it. At most 3.
- **An eye** on the loaders, on the sellers and on each group takes that one off the chart; its rows stay in the box.
- **The picked period** is shaded orange (Broker Inventory's is blue); "Hide overlay" takes the shading away, its first and last
  day stay marked. Alt+B gives its period to Loaders as to Broker Inventory, and changes nothing else.
- A name with its average stands beside the period without a line of its own; a zone's and a group's stands on its dashed line.
- A bar, a band and a day answer the pointer with a card, one thing first: a day's lists its brokers, each with its colour,
  what was bought in green from the most, a rule, what was sold in red from the most; a bar's says whose it is, its lots large
  in green or red, the price, then the number of days with the first and the last, and the average (UD660); a click on a broker's bar highlights it, as its row does.
In the code: `terminal/src/data/loadersView.ts` (the figures), `app/loadersPaint.ts` (the drawing), `app/flowIndicators.ts`
(`loadersBox`, `lvOf`), `ui/boxMenu.ts`. Checked: `tests/data/loaders_views.test.ts`; as drawn,
`verification/terminal_api/terminal_look/loaders_views_check.mjs`.

## 3. How a chart uses the module

```ts
import { axHover, dateView, dateZoom, zoomSync, type DWin } from '../../shared/chart-zoom.ts';
const F: DWin = { x0: 0, x1: n - 1, y0, y1 };                 // the full window (the default view unless `home` says)
const z = dateView('my-chart', dataKey, F);                    // kept while dataKey stays
const paint = () => { host.querySelector(':scope > svg')?.remove(); /* draw for z, then */ ax = axHover(svg, [L, R]) };
dateZoom(host, { view: () => ({ z, F }), svg: () => svg, plot: () => ({ L, R, T, B }), paint, hover, leave, reset: 'Reset zoom' });
zoomSync(host);                                                // after a drawing outside a gesture
```
- Tick labels carry `data-ax="yl"`, `"yr"` or `"x"` (the chips hide the ones they cover).
- The default view other than the full window: `home` (date charts: a function; scatters: a window), with `F` then the
  limits (three spans beyond the default, as the Terminal's panels).
- A corner label: `resetAbove: true`.
- A range picked by a held drag (C14, method B): `pick: { start(mx), move(mx), end(mx), cancel() }`; the plot then moves
  with Shift + drag; `dateScrollbar(el, { view, set })` (`set` keeps the window inside the dates with `clampWin`) draws the thin scrollbar under the date axis.
- A chart's own "default" rule (`atDefault`/`toDefault`, Sector's Breadth) tells the default view exactly, not "at least as
  wide as the data" (an axis stretched wider is not the default).
- A chart that offers its reset elsewhere (the user's exception, C5: Pattern Scan's right-click menu): `resetControl: false`
  draws no control, and `zoomReset(host)` does what its click does (`toDefault`, the glide).
- An open right edge, as the Terminal's main chart (EXEC-CHART-PATTERNS F3, the user 2026-12-17: "pure kayak di bagian
  terminal"): `openRight: { last, keep }` lets a pan, a throw, the wheel or a box move the dates past the data into empty
  sessions without end while at least `keep` (3) of the data's sessions stay in view; `F.x1 - F.x0` is then the widest span
  (`clampOpenRight`). Off by default. A `toDefault` that returns a window makes Reset glide there (C15); one that returns
  nothing moves the chart itself, as before.

## 4. Checks

A mark drawn on a chart as a badge with an icon (the alarm mark of a drawing or a pane's line that has an alert) follows
`UI_TABLES_LAYOUT.md` L8: the icon in the badge's middle within 1 px, across and down (the user 2026-12-17, ERRORS M851).

An indicator's form (its Plot choice) is looked at on an intraday chart as well as a daily one: the candles keep their gaps and the form
draws in its pane (`verification/terminal_api/terminal_look/strip_intraday_check.mjs`, the user 2026-12-27, ERRORS M1500).

A new or changed chart adds browser steps to its page's look check for C1-C5 at least (the model: Sector's
`apps/edge-bff/sector/tests/look/zoom_hover.mjs` A1-A10, run on seven charts in light and dark), and C6-C8 where they apply
(`verification/terminal_api/terminal_look/look_check11.mjs`, the UD188 block; Broker P&L `tests/look/check.mjs` DS1,
DS2, ZA1; Leaderboard ZA1). The module's arithmetic has unit tests (`apps/edge-bff/sector/tests/chart-zoom.test.ts`).

C12 is tried on every chart a page can draw from made-up data, with the browser's own touch input at 390 px: `verification/charts/finger_check.mjs`
(Sector, Broker P&L, Overview, Leaderboard, Pattern Scan, the Indicators tab; every tab and window), `terminal_look/finger_check.mjs` (the Terminal's
three small charts, panel and window) and the Strategy Monitor's `check.mjs` part finger. A new page adds itself to the first; one chart is tried by
`fingerCheck(page, selector)` of `verification/charts/finger.mjs`.

C17 is measured frame by frame by `verification/terminal_api/terminal_look/live_check.mjs` (the glide's frames, its
length, the slowest frame, every drawn value between the old and the new one, the axis label on the real price, no
glide under reduced motion, a new candle growing from its open); its arithmetic has unit tests
(`apps/edge-bff/terminal/tests/data/live_motion.test.ts`). C18 is measured there too (the text against the bar's end and
the delay, one box with the price label read from the pixels, none for a closed bar or a bar without an end, the cost
of a second). A failure is fixed or reported to the user, never skipped.

## 5. Where it holds (2026-12-10; 2026-12-12 EXEC-UI-CONSISTENCY; 2026-12-13 EXEC-SMOOTH-ALL: C15 smooth on every chart that zooms, C6a opsi 2 on every scatter with a selection; 2026-12-14 EXEC-SMOOTH-SCATTER: C15a on the eight scatters)

2026-12-12: C1 chips and `.ctip` on the Overview's IHSG and Sector Performance, the Radar's Stocks found per day and
preview, the Sector's Rotation IHSG strip, the Screener's Stock vs IHSG, the Backtest's result charts and the
Leaderboard's window rank chart; C6/C6a: chart picks scroll their row into view (Leaderboard, Broker P&L, Sector stock
quadrant), click popovers gone (Sector, Overview) with "Open TICK in Terminal" in the title row, treemap selection a
shadow; legends above and toggling on every multi-series chart listed in ERRORS M657. The rows below keep their
2026-12-10 wording where nothing else changed.

"Module" = the chart binds `dateZoom` or `scatterZoom`, so C2-C5 hold by the module (C4 for every one of them since
UD188, `home` or not). LW = lightweight-charts, whose own gestures and axis labels serve (C2-C5 partly; no `axHover`
chips). "—" = the chart has no such interaction.

| Page · chart | Zoom, pan, stretch, reset (C2-C5) | Hover chips (C1) | Selection marked and linked (C6) | Panes (C7) |
|---|---|---|---|---|
| Terminal · main price chart, Flow Timeline, asset Flow Timelines | LW drawn, the mouse by `terminal/src/app/smoothNav.ts` (C15); Ctrl/Cmd + drag selects the drawings in the box, Shift + drag is the box zoom (C15, D13); no reset control (the timeframe pressed again, Alt+R, a double-click on the date axis); it opens as it was left (C5, D27; `kept_view_check.mjs` 1-5), never zoomed on the dates the reset gives, 252 sessions on 1D and 104 weeks on 1W, whatever width the chart takes while it is built (ERRORS M1080) | LW labels; a drawing, its alert's mark and every price under the pointer stand on the axis shown, on candles and on the Line chart, and in a pane whose first line is off (ERRORS M1032; `look_check11.mjs` "UD546 A") | — | separate charts with a synced crosshair; the Flow header breaks the line |
| Terminal · I68 Chart Patterns on the price chart (lab on the beta; EXEC-CHART-PATTERNS F4, CP80, CP82 2026-12-18: mockup v1 `verification/pattern_scan/mockup_i68_drawing_v1.html`, "Pakai rekomendasi"; CP84, CP85 2026-12-19: mockup `verification/pattern_scan/mockup_i68_hide_v1.html`) | the main price chart's (LW, C15); a pattern wholly outside the view is not drawn. C2-C5 axis (CP84 (1), the user 2026-12-19: "A. Sumbu dilebarkan sampai target", "A — Pakai aturan A2"): the auto-fitted price axis takes the targets of the active patterns whose breakout bar is in view, nearer first, while the range spans at most 1.3 times the candles' in view (the Pattern Scan page's rule; `app/cpDraw.ts` `cpAxis`), merged into the price series' own fit, so it keeps the series' room and glides (C15); hidden and ended patterns never widen it; a price axis the person stretched stays theirs (the auto-fit only reads it); a farther target keeps the axis, its dotted line running to the plot's edge, "Target ↑" (↓) waiting there 6 px before the target's x | LW labels; the pointer on a pattern lifts it (area 22 %, the others faded, their labels hidden) with a card (name and direction, stage, Breakout, Target and Invalidation with their % from the close); CP85: another pattern takes the hover only once the pointer rests on it 250 ms, off a pattern it stays while the pointer moves and 220 ms after it rests (the way to the Hide button); the card goes under the pointer where it would cover the button | C6 (CP85, the user 2026-12-19: "unselected adalah kalau user klik area chart patternya lagi"): a click marks it (C6a), shows its target even when it ended ("Target if broken" for one that never broke out: CP88 B) and mutes every other pattern (grey, faint, no labels, no target: the user 2026-12-19 "warna lain harus termute"), only a click on the marked pattern clears it (Esc too), a click on another marks that one, a press dragged over 5 px is no click (C3); CP92 (the user 2026-12-20): a click outside every pattern clears it (before: kept), Ctrl (⌘) + click adds or removes one, Lock beside Hide keeps one selected (a padlock in its name, saved with the chart), the pointer finds a pattern on its labels, its shape, then its box (the smallest where they overlap), an ended pattern's target thin and grey with no label. CP93 B (2026-12-20): the hover shows the card only (no lift, no fading, no buttons); Hide and Lock stand by the selected pattern's name. The Hide control (CP85 (1) A, (2) A, (3) B): the hovered or marked pattern's Hide button (26 px, an eye with a stroke and "Hide", its tooltip "Hide this pattern from the chart · signals and alerts stay on") stands still at the end of its name label; Hide takes the drawing off (its outputs and alerts stay), clears the mark, shows "<name> hidden · Undo" at the plot's foot for 5 s; the legend's "N hidden" opens the list (Show, Show all; Esc or a press outside closes it), saved with the chart per ticker and timeframe by the pattern's key (`app/cpHide.ts`). Its labels (name, points, "Target") placed by C10: a point's name under its low or over its high first, the name above the pattern's first point and a step up (30, 60 px) where a label is, never above the chart; the target labels keep clear of the chart's notes (top right); where nothing is free the name keeps its place, over another label: an exception to C10 (the user 2026-12-19, CP84 (2): "B. Dibiarkan menimpa (seperti sekarang)"), the legend at the top left included (CP90 (3) B: "tidak bergeser"). A continuation wave or a tight flag (CP89) is lines only, its target a dotted leg to its level, "Target" at the leg's end, found by the pointer near its lines (`app/cpDraw.ts`; `tests/calc/chart_patterns_paint.test.ts`, `chart_patterns_hide.test.ts`; browser `verification/terminal_api/terminal_look/i68_hide_check.mjs`) | — |
| Terminal · multi-chart, charts 2-4 (every build, by the plan's right since EXEC-SYNC-15DES SY6; EXEC-TERMINAL-MULTICHART) | each chart is a Terminal of its own: as the main price chart; Sync Time and Date range carry a pan or zoom of the chart moved to the others | LW labels; Sync Crosshair draws the crosshair on the others at the bar holding that time, its horizontal line at the value under the pointer (the user 2026-12-15, ERRORS M755: never the bar's close; as the axis shown reads it, on the Line chart too, ERRORS M1032); a chart in the other unit (Price against Return) or a pointer over an indicator pane gives the vertical line only, its horizontal line put above the pane (the chart's cursor options untouched), and the pointer leaving the chart it led clears the others (ERRORS M759); each chart writes the figures of the candle under the line, and the newest again when it goes (ERRORS M1726) | the selected chart framed 2 px `--text`; the toolbar acts on it | each chart its own |
| Terminal · deviation bands of a broker price line (FL17, FL18, FL19, FL42, FL43, FL44; EXEC-REFINE-23DEC D25, 2026-12-23, mockup option A) | the main price chart's (LW, C15) | the legend reads Upper and Lower after the line's value | dashed 1 px ink edges (dashes of 4, gaps of 3), a light fill whose colour and opacity are set in Style; off until "Deviation bands" is switched on | — |
| Terminal · band candles (lab on the beta; EXEC-REFINE-23DEC D26, 2026-12-23, mockup V1 with label 2): every indicator with an upper and a lower line on the price chart | the main price chart's (LW, C15): the candles themselves take the colours, one band at a time; the volume bars, the drawings and the axis are untouched | pointing at a candle that left the band shows its distance to it in a one-line label of its colour, below its low or above its high, moved inside the chart at an edge; a click keeps that label with its candle through a pan and a zoom, Ctrl/Cmd+click keeps another too, the same click or Esc lets go, nothing is saved (D28, UD610 A; `kept_view_check.mjs` 6) | grey inside, blue left the band and came back, orange went on, dark grey not judged yet; the switch is on the legend row after the name and in Style | — |
| Terminal · price chart's Loaders cost lines and Broker Inventory · Price Chart lines (FL51, FL52; EXEC-FEATURE-ADD-17DEC FA1-FA5, 2026-12-17) | the main price chart's (LW, C15); the legend's pick icon and each box's Select on chart pick a period with the range tool (C14, as Alt+B); Alt+B's own pick is Broker Inventory's and (UD658) Loaders' period too, beside the right panel's (ERRORS M1028); Loaders' other views, C23 | LW labels; each line's code at its end and FL52's value on a badge of its colour on the axis (C20: a split Domestic line dashed, its badge in the lighter shade, dark text) | a click on a box row highlights its line (the others faded, its badge alone on the axis), Ctrl/Cmd+click adds, a second click or Esc clears (one set for both boxes and FL23); the hint under each box says so. A click on a line itself, within 6 px, or on its code does the same, the nearest line where they cross (D29, the user 2026-12-24: "klik line maka meng highlight juga"; `kept_view_check.mjs` 7) Since 2026-12-25 (C21, C22): the legend rows 20 px apart, a hidden indicator's row its name only; Add broker from the legend row and from each box; a plain click on a broker in the right panel highlights its line when Broker Inventory or Loaders already draws it (else adds it, UD658) | Loaders' eyes: the loaders, the sellers, each group (C23) |
| Terminal · Flow Timeline's EDGE algo lines (lab on the beta, FUTURE_PLAN EDGE-ALGO-FLOW, 2026-12-15) | the Flow Timeline's own (LW, C15): the lines are series of that chart on their own scale (`edge`, no axis); summed again from the first candle in view when it changes (look_check11 "EDGE algo view change"); on a phone (up to 640 px) the legend's list is folded into one row, its lines' marks and their count, and a press opens it for the page's life (UD810, the user 2026-12-25: "Legenda bisa dilipat"; look_check11 "EDGE algo legend's fold") | LW labels; each line's value at the pointer in the legend (look_check11 "EDGE algo legend") | — | — |
| Terminal · EDGE algo marks A4, A5, A6, A7 and A6's cost (lab, UD309, 2026-12-16) | the charts' own (LW): the marks are markers of the Flow Timeline's anchor series (one per episode or valley, each kind its shape and colour), set again only when a choice or the file changes; A6's cost is a series of the price chart on its own scale (`left`, dots on its marked sessions, as a return on a return chart) | the legend gives A4's z, A6's cost and member count on a marked session, A7's move, else the marks in view (look_check11 "EDGE algo A4, A6, A7 on") | — | — |
| Terminal · a coin's perpetual contract, DV01-DV17 (lab, EXEC-ASSET-DERIVATIVES, 2026-12-27) | the price chart's own panes (LW, C15); Plot draws every figure as bars or as a line: bars of a level start at the lowest value in view and are green above the chosen reference line, grey not, signed bars stand on zero, a line is one colour; DV10 and DV15 stand their four parts on zero, stacked; green is longs and buyers, red shorts and sellers in every pane; DV12 (next row) and DV17 draw on the price (DV17 bubbles as FL57's); each pane names its colours at its bottom left (`.ind-keys-box`), clear of the bars, and its × or the setting Colour legend puts them away | the legend reads the candle under the pointer, what the figure says in a sentence, with "unusual" where it is (DV08: the ratio and its usual; DV10: each part's own figure, not the height of the bars under it; DV15: futures and spot by name); the newest value on the axis; the band's edges name no value | — | the price chart's |
| Terminal · Futures & Spot Loaders, DV12 (lab, EXEC-ASSET-DERIVATIVES, 2026-12-27) | Loaders' drawing (app/loadersPaint.ts) with longs, shorts and spot buyers in place of brokers, the profile at the left alone, stacked. A period is picked with Alt+B, the box's switch or the legend's icon, to the candle on an intraday chart; its end is written as the last minute that counts, never the next day's 00:00. Hover: a card per bar (who, how much, at which price, when) and per candle at the foot. A click on a bar or a row highlights (Ctrl adds, Esc clears), the eye hides one. The box opens at the side that leaves the period in sight. Look check: `derivatives_check.mjs`, path "the loaders of a period" (its figures computed again there, the same on 15m, 1h and 4h) | — | — | the price chart's |
| Terminal · Institutional vs Retail panel | module, `home` (follows the main chart), ↻ | yes, tooltip; follows the crosshair (C8) | — | — |
| Terminal · Institutional vs Retail window | module, `home` (the period), per pane; C14 B: a drag picks a range, Shift + drag, a sideways scroll and the scrollbar move; Reset in the readout line | yes, no tooltip (the pane titles and the readout line read the day); X chip on the bottom pane | clicked day: band + dotted line through the three panes; picked range: blue band; the tables follow both; a broker row does not mark the chart | yes, three |
| Terminal · Broker inventory panel | module, `home`, ↻ | yes; follows the crosshair (C8) | — | — |
| Terminal · Broker inventory window (EXEC-FEATURE-ADD-17DEC FA6, 2026-12-17, the final mockup; replaced R5's) | module per pane (C4 both value axes, C15), its own view (the whole history by default, it no longer follows the main chart's view), Alt+B or Select on chart picks a period: the table counts it and the lines start from 0 at its first day, the view stays (EXEC-REFINE-23DEC D4); the header's Line | Candle draws the price as an area or as candles (D22); Reset zoom | yes, with a switch to hide the tooltip; the crosshair synced with the main chart both ways (C8) | a chip, a row or a line pointed spotlights its broker (C16); a pill click locks it, shared with the right panel (RF11) | yes, two (the close as an area without grid, the brokers), the border between them and the one above the tables dragged as rows (C19); end badges C20 |
| Terminal · Foreign × Domestic map panel | module, `home`, ↻ above the map, C15a (canvas) | yes, no tooltip (R7) | — | — |
| Terminal · Foreign × Domestic window | module, `home`, Reset above the map, C15a (canvas) | yes | point ↔ row both ways; a click selects the point the hover names at that pixel, the nearest within 12 px (`fdMap.ts` `fdNearest`, one rule for both; ERRORS M1460; look step "UD188 map window", `tests/data/fd_split.test.ts`); the selected point as opsi 2 (C6a) | — |
| Terminal · Stats (drawdown, volatility, relative performance, distributions) | — | line and tooltip, no chips | — | — |
| Broker P&L · Depth vs size card | module, Ctrl box, C15a (canvas) | yes, tooltip | dot ↔ row marked; crosshair and chips kept (C6a, since 2027-01-02); no scroll to the row | — |
| Broker P&L · Depth vs size window | module, Ctrl box, C15a (canvas) | yes | row → crosshair and chips kept; dot → row scrolled into view | — |
| Broker P&L · Who holds the inventory (card, window) | module; default view and Reset from the stock's first close when the period starts before it (C5; RF34, `lw.ts closeStart`, ERRORS M989; look step RF34) | yes | layer ↔ list row | — |
| Broker P&L · Close and avg cost, stock window | LW, smooth (C15, `shared/smooth-nav.ts`), own Reset (glides back); the default view from the stock's first close (RF34, ERRORS M989) | LW labels | cost line ↔ row; a picked bar marked in the lots pane only | LW panes; the picked day not marked on the price pane |
| Leaderboard · scatters (card, window) | module, Ctrl box, C15a (canvas) | yes | dot ↔ row marked; no scroll | — |
| Leaderboard · per-session charts (card, windows) | module | yes | — (p1/b1 tables not linked) | — |
| Leaderboard · rank chart (windows) | own wheel zoom with its glide (C15), Shift + wheel and a sideways swipe move along the ranks (C2, R13; `wheelPx`, `clampWin` of the module), Reset zoom, double-click on the rank axis | yes (C6a) | click picks; drag picks a range (C14 B: blue band and pills, kept until Clear range; Escape while dragging gives the one before back) | — |
| Leaderboard · treemap, sector bars | — | line / tooltip | click picks | — |
| Sector · Cumulative return, · stocks, pair ratio, Breadth vs price | module | yes | row → line or marker; no chart click | — |
| Sector · Momentum, stock momentum quadrant | module, C15a (canvas; focusable targets in the svg) | yes | dot ↔ row marked, the selected dot as opsi 2 (C6a, `scat.ts` `sel`); no scroll | — |
| Sector · Rotation map card | module, C15a (canvas; focusable targets in the svg) | yes | dot ↔ row marked, the chosen sector as its window shows it (C6a exception, UD288 B, UD433 B: large head in its sector's colour, bold name, strong tail, the others faded in their quadrant's colour; no ink dot, guides or chips; `cards/rot.ts` `ROT_SEL`, `rotFill`); no scroll | — |
| Sector · Rotation timeline, IHSG strip, Rank change | — | tooltip | click picks | — |
| Sector · expand windows, date charts (Cumulative return, Relative return, · stocks, pair ratio, Breadth vs price; `xv.ts` `lineChart`) | module, C15, the value axis follows the view until stretched | yes | row → line (peek, pick), a line click chooses its sector; the tables recompute for the view | right axis beside the plot (Breadth vs price) |
| Sector · expand windows, scatters (Momentum, stock momentum quadrant, Beta; `xv.ts` `scatterChart`) | module, C15a (canvas), Ctrl box | yes | dot ↔ row, the selected dot as opsi 2 (C6a); the table lists the dots in view; labels never overlap (C10) | — |
| Sector · expand windows, Rotation map and Market map (`xv.ts`) | module; C15a (canvas) on the Rotation map, C15 on the Market map | yes / tooltip | the card's own selected state (map: sectors only, by the card's rule `ROT_SEL`, the chosen ones in their sector's colour, UD422 B; a stock picked in the table is marked there only); a treemap tile picked by its shadow | — |
| Strategy Monitor · chart of a setup or a trade (EXEC-STRATEGY-ENGINE S2, a lab tab, 2026-12-27, on the branch; the agreed mockup v4) | module, C15 (`strategy_monitor/tests/look/check.mjs` gestures: wheel, drag, axis stretch, double-click, Ctrl box, Alt+R and the right-click menu, as Pattern Scan's reset; a glide's median frame 16.7 ms at a 4x slower processor; 28 days in view draw within 40 ms); a running price moves the last candle only, a new candle leaves the view where the person put it | yes (`axHover`), also on the score's own small chart | a click holds a candle; a row chosen in either table shows its chart | yes: one pane per condition with a scale of its own, one date axis and one hover line; a green strip at each pane's foot where its condition holds; a trigger's pane has its number, one that must be active the list's dot; the standby is a yellow ground through every pane with a dashed end, switched off and on beside the legend (UD990, UD991, 2026-12-28); the readings over the candles keep the height of their longest line, so the pointer never moves the chart (ERRORS M1570, the look check's part frames); a strategy of an AI trader (UD1120) opens in its own timeframe, with one shorter and one longer to choose, and its panes keep their own candle times |
| Strategy Monitor · the badges of an open trade's stop and target (EXEC-STRATEGY-ENGINE UD1179, mockup v17, on the beta since 2027-01-02) | as the chart they stand on. A badge with the two small arrows is a handle: it takes the press before the chart's own gestures, so a drag on it moves its price and never the candles, and the price axis stands still while it is held (`strategy_monitor/tests/look/check.mjs` parts levels and levelswide) | on a badge the crosshair goes and its line is thicker; off it the crosshair is back | a press opens the card under the chart on its field; arrow keys move it, Enter goes to the field, Escape puts all back; nothing holds before Save | where the rule has the level stays as a thin dotted line |
| Strategy Monitor · tab Stats: the line of the balance (EXEC-STRATEGY-ENGINE UD1177, mockup v15 A, on the beta since 2027-01-02) | module, C15 for the dates (`strategy_monitor/tests/look/check.mjs` parts stats and statswide): wheel, drag, Reset zoom over it; a double-click on an axis gives that axis back | yes (`axHover`): the percent and the day on the axes, the trade that ended there over it | none: a row of the table over it chooses whose trades are drawn; of Original and Adjusted (UD1179) the one that is not chosen is a dashed grey line beside it | the three small charts under it (distribution, streaks, months) do not zoom; a bar says its trades under the pointer |
| Strategy Monitor · tab Stats, Confidence: the curve of how sure a figure is (EXEC-STRATEGY-ENGINE UD1179, mockup v19, on the beta since 2027-01-03 WIB) | none: the whole curve is always shown (`strategy_monitor/tests/look/check.mjs` parts sure and surewide) | a line under the pointer with the value and the chance that it is worse, in a card (`.ctip`), not on the axis | a row of the list beside it chooses whose curve is drawn and is marked; the range of the row stands over the curve | the mark of the trades' own figure is a full line, break-even a dashed one |
| Strategy Monitor · chart of the picked cell, Indicators tab (EXEC-INDICATOR-BOARD, a lab tab's lab build, on the beta since 2026-12-30; mockup v17) | module, C15 (`strategy_monitor/tests/look/board.mjs` part cells: the wheel glides, drag, the price axis stretched, Ctrl box, Alt+R and the right-click menu as its reset, arrow keys, 0); a live price redraws the picture and leaves the view where the person put it, one that stands at the newest candle goes with it; a finger held for 550 ms opens its menu (as Pattern Scan's); the borders round it are dragged (C19) | yes (`axHover`): the price, each pane's value and the time on the axes, the candle's prices over it | a cell of the table or a row of Latest opens it, a row of Latest at its candle | yes: the indicator's own pane and one for each "Only if also" condition, one date axis and one hover line; the candles the column was extreme on are tinted through all of them |
| Pattern Scan · chart of the chosen pattern (EXEC-CHART-PATTERNS F3, lab on the beta, 2026-12-17; mockup v9 refinements 2026-12-18; layout v3 2026-12-26, CP239 to CP241: the borders beside and under it dragged as C19 says, `src/split.ts`, `check.mjs` SP1; more candles that come while the pointer is on it leave the view, the marked day and the crosshair where they are, IN1; the crosshair is left as it is from a gesture's first event, G2) | module, C15, measured since PS-B2 (2026-12-18, the user: "kamu belum apply smooth dari page interaction MD di chart pattern scan"; `pattern_scan/tests/look/check.mjs` G1): a wheel notch, three notches, a throw, Reset chart view, Alt+R and a double-click on the dates each glide over 30 to 51 frames on one svg with nothing measured while the view moves (before: a new svg and a new hover layer every frame, 448 getBBox calls in one notch's glide, a forced layout four times a frame); at a 4x slower processor a frame takes 5.9-7.6 ms (median) and at most 9-13 ms (before: frames of 28-84 ms, 15 of 18 over 25 ms); since D5 (2026-12-23) candles narrower than 1 px are drawn joined, one stroke for 2, 4 or 8 of them (`model.ts` `joinStep`), so a daily pattern on 15m candles, 5,599 in view, glides at 10.4 ms (median, 4x slower; 24.2 ms before on 3,067, over the budget; G2); reduced motion at once; no frame runs at rest; a badge keeps its place while it stays free (9 hops in a throw's glide before, 1 now); `home` = the pattern's view (D5 of EXEC-REFINE-23DEC, UD516, the user 2026-12-23: "B: Pola mengisi sekitar seperempat lebar chart, minimal 60 candle sejarah": three times the pattern's length of history before its first point, at least 60 candles, or what the stock has, and 0.5 of empty future after the newest bar, on every timeframe; 0.8 of its length before until then; `check.mjs` C0, C0b; PS-R1/PS-R7 2026-12-18: the price axis on every candle of those dates, every point of the pattern with the pole's start and the person's own start, the channel's ends, the breakout and the invalidation, the target when it widens the axis by at most 1.3 times, 10 % room); the right edge open (`openRight`, 3 bars kept); a double-click on the price axis fits every candle in view and follows them (gliding 50 ms) until the axis is stretched; no Reset zoom button (C5 exception, PS-R4): the right-click menu (a held touch, ContextMenu, Shift+F10) with Reset chart view and Reset to EDGE target, Alt+R anywhere, 0 on the chart (`resetControl: false`, `zoomReset`); ← → + − Esc on the focused chart; PS-R2: on a flag, pennant or tight flag the pole's start is a handle (grab cursor, a ring), dragged or [ ] it snaps to a candle's low (high on a bearish pole) before the pole's top and moves the target line only ("Your target"); PS-R5: the Candles switch draws the pattern on 15m, 1h, 4h or 1D candles | yes, the OHLC line follows (none while the handle is dragged: its chip "Pole start X · target A → B"); while the view glides the crosshair stays at the pointer, and its chips and the OHLC line follow once it rests, in a frame of their own (PAGE_PERFORMANCE rule 3, PS-B2); the OHLC line keeps the height of its longest reading, so neither the pointer nor the zoom moves the chart (ERRORS M1570, `check.mjs` C1b) | clicked day: band + dotted line; a table row (click or Enter brings the chart into view, ↑ ↓ keep the page) draws its pattern; badges placed by C10 (the pattern's name, Target, Invalidation never over each other, a point's label or the handle, and clear of the candles where such a place is free, D5, `check.mjs` C10b: by its line, else beside the pattern; one waiting for a level outside the view on that edge's first rows; one that fits nowhere is left out); legend spotlight C16 | — |
| AI Screener · price with support and resistance, foreign net buying a day under it (UD1011, a lab tab, 2026-12-29, on the branch) | — a picture in an answer, some 540 × 280 px (314 × 236 on a phone), of six months or back to the candle of its levels; nothing to zoom | a dashed line through both panes, the day on the axis whole at either end, the day's prices and foreign net buying in a line over the chart; the newest day's without a pointer, and over the axis; a finger too | nothing is chosen in it | yes: price and foreign flow touch, one line, one axis of days; `tests/test_ai_screener_browser.py`, `ai_screener/tests/cards.test.ts` (nothing drawn outside it) |
| AI Screener · one stock's candles with at most three panes of indicators (UD1014, mockup of 2026-12-29, a lab tab; since UD1032 also above the details of every answer of one stock, folded behind "See the chart" on a phone), 15 minutes to a month | — a picture in an answer, as wide as the card, of the newest 60 to 120 candles; nothing to zoom: the Terminal is where a chart is worked with | a dashed line through the candles and every pane, the day (and the hour on short candles) on the axis; the day's prices over the chart, each pane's values in its own head; the newest candle's without a pointer; a finger too | nothing is chosen in it; days the answer is about are marked (UD1152, mockup option 4 of 2026-12-31): a band through the candles and the panes, a number over the candles, the same number in the table under it or before its remark; numbers never lie on one another | yes: the candles and the panes touch, one line, one axis of days, one width; `apps/edge-bff/tests/test_ai_screener_browser.py` (daily and 1 hour, desktop and phone), `ai_screener/tests/panes.test.ts` |
| Terminal · what the AI chat draws on the price chart (UD1034, mockups of 2026-12-29, a lab module, on the beta; since UD1057 of several answers at once, each hidden and shown by its eye): levels and zones, a trend line, the days on which something held, the periods like the days picked (bands over every pane, numbered from the closest); since stage 2 (mockup of 2026-12-30) the big days with a card each, the periods of a broker with their amounts and its average price from there on, the trades of a test as green and red boxes, days in a row as one band; since UD1052 (mockups 1, 2 and 5 of 2026-12-30) the periods of a state of any indicator, green on its high or buying side, red on the other, blue where a side says nothing, on the prices and in that indicator's own pane alone | the main chart's own (LW): the drawing is a layer over it that follows every zoom, drag, stretch and turn of the window | the main chart's; a row of the chat under the pointer makes its line, zone or dot stand out | a press on a row brings its day into view with its dot; dashed until "Keep on chart", which makes each the person's own drawing (`horizontal-line`, `rectangle`, `ray`, an arrow with its number; a period is a rectangle round its candles with its number; a card is a `callout`, a trade a rectangle with its words where they stood, an average a `horizontal-ray`), one step of Undo; a card stands clear of the candles, the legend and the others, goes with its candle while the chart is dragged and does not hop; twelve cards at most, the biggest first, the others what they moved or a dot; "Clear" or the next answer takes them off. Never on another stock's chart. The days picked with Alt+B are told to the chat, from inside it too. Beside a coin (UD1045, mockups of 2026-12-30) the same, its candles picked by their time with the chat's own button (Alt+B there is Futures & Spot Loaders'), a number of three digits in a pill 25 px wide. The calculator (UD1087, mockup of 2026-12-30): its stretches as the numbered bands, all equally faint, a row hovered deeper; the candle of the answer as a dot on the line of its own indicator, in that indicator's pane, with a label ("Lowest 0.73×") put where the fewest candles of that line are under it; an indicator that is not shown has no dot. The days marked with Alt + S (UD1164, C14; mockup of 2027-01-01): dashed lines through every pane, their names at the top, their dates as pills on the time axis | — one layer over the price pane; `verification/terminal_api/terminal_look/chat_check.mjs`, `terminal/tests/app/chat_geometry.test.ts`, `chat_labels.test.ts` |
| AI Screener · the chart of a pattern beside the pointer (UD957, a lab tab, 2026-12-27) | — a picture of 352 × 178 px in a card, nothing to zoom; a click on the row opens Pattern Scan's own chart | none: the card itself follows the pointer over the Pattern column (the Stage column of a narrow table), 60 ms after it rests, and goes with it, with a scroll, a key or a press; no card for a finger | the row under the pointer is marked | — |
| Overview · % Above EMA | module | yes | — | — |
| Overview · Sector Performance | module (since the user 2026-12-13) | yes | — | — |
| Overview · IHSG | — | line and tooltip, no chips | — | — |
| Radar · stocks found per day | — | native title | bar picks a day (keys too) | — |
| Radar · the stock's box, "Radar filters that found …" (UD659) | — | a card per box (name, what the filter looks for, found or not): over the box, under it without room; back on a move after a scroll; by a tap | none: the boxes are to read (the user 2026-12-26: "tidak usah buat di clickable, ini sifatnya untuk memberikan informasi saja") | — |
| Screener · preview candles | LW with scroll and scale off | LW | — | — |
| Backtest · price and signal lanes, equity and drawdown | LW, zoom buttons | LW | trade row → marker | LW panes |
| Backtest · result SVG charts | — | tooltip | — | — |

The inventory of 2026-12-10 (the code read chart by chart) found these gaps against the rules; each is open until its
page is changed next or the user asks for it (EXEC.md EXEC-UD188-PANELS, carried open parts): no zoom or chips on the
Terminal's Stats charts, Overview's IHSG (Sector Performance and the Leaderboard's rank chart zoom since 2026-12-12/13, the Terminal's Broker inventory window since EXEC-TERMINAL-REFINE R5, 2026-12-15);
the lightweight-charts charts use their own axis labels, not the chips; a chart click that marks its row without
scrolling it into view (Broker P&L card, Leaderboard, Sector scatters); no selection mark on Sector's date charts and the
Terminal's inventory panel; the Institutional vs Retail window's broker rows do not mark the chart; the Broker P&L stock
window marks a picked day in its lots pane only; the Terminal main chart and its Flow Timeline are two charts, so their
shared line breaks at the Flow header.

C17 (live movement) and C18 (the countdown) hold on the Terminal's main price chart and on each chart of the multi-chart Terminal (EXEC-TERMINAL-MULTICHART; `verification/terminal_api/terminal_look/multichart_check.mjs`): the newest candle, its volume bar and the main line
(2026-12-11). They hold the same for a coin (EXEC-CRYPTO-PAGES T3; `verification/terminal_api/terminal_look/live_check_assets.mjs`): its day ends at
00:00 UTC, so the countdown runs to that hour, and its badge names its own clock ("Live · updated 14:02:12 UTC"). No other chart of EDGE follows a live price
yet; one that does takes the rule and the constant from the same file.

## 6. Changing this standard

A rule changes with the user's approval, recorded in `EXEC.md` with the user's words; the module, the checks and the
table of section 5 change in the same commit.
