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
the chip is there. On a point (within 12 px), the lines and chips read that point's values. When the pointer leaves the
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

**C5. Getting back.** A double-click on an axis gives that axis its default back. The reset control gives every axis its
default back and hides at the default view. It is the module's: the text button "Reset zoom" on the pages' cards and
windows, the refresh icon (↻) in the Terminal's right panel (there "back to the main chart's view"). It sits at the plot's
top right corner, 4 px in, or, where that corner holds a label (a quadrant's name), in the band above the plot with its
right edge on the plot's (`resetAbove`); it never covers a label or a figure. A repaint redraws only the chart's drawing:
the host keeps the module's control (ERRORS M642: a box wiped on every repaint lost "Reset zoom" for good). A click on
an axis belongs to the axis: it never reaches the chart's own click (the module stops it).

**C6. Selection, marked and linked.** A click on a point (or a day) selects it; the selection stays marked while the
pointer is away: a point with the crosshair and both axis chips at its values (Broker P&L's depth window, the Foreign ×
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
the Rotation timeline's week column, the Rotation compass cards and the Radar candidate cards keep their rings ("Yang lain
leave as is"). A selected scatter dot (the user 2026-12-12, UI-ENHANCE-BATCH: "opsi 2", "Option A — Garis berhenti di
titik"): filled in ink, a dashed line from each axis to the dot and none past it, its values held as chips on both axes;
on the Leaderboard's Net foreign vs price (card and window), the Consistency vs strength and Non-regular value windows,
and Broker P&L's Depth vs size. A zoomed scatter of a window with a table lists only its stocks in view ("N of M stocks in
the chart's view"), as Depth vs size. The Leaderboard's rank chart ("Whole universe in rank order"): the wheel zooms its
ranks, the value axis follows the bars in view, the hover's ticker and rank stand on the rank axis below the plot (C1
chips), no bar under it; Reset zoom or a double-click on the rank axis gives the whole universe back. Click again or Esc clears a selection, except where a panel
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

**C10. Labels on the plot.** A label of a point (a ticker, a date, "now") takes the first of several places around its
point that covers no other point, no label placed before it and no fixed name (a quadrant's), inside the plot; one that
fits nowhere is left out and counted in the chart's note. A request for labels on one surface (a window) is gated to that
surface (ERRORS M643).

**C11. Controls are not drawn again by a view change.** A zoom, a move, a hover or a selection redraws the chart's
drawing only; the panel's controls, its table and the page stay (`PAGE_PERFORMANCE.md` rule 3). A layer that depends
on the selection is drawn from the same series as the rest of the chart (ERRORS M641: the big-day arrows stayed the whole
group's while the lots pane followed the broker clicked).

**C12. Touch and keyboard.** A tap in the plot shows the crosshair there (and keeps it); the page keeps its scroll. A chart
that offers arrow keys (Sector's Breadth) moves and zooms by them as by the gestures.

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

Which method a chart takes is the user's choice: when a chart is given a range pick, the agent asks the user, with the two
methods, before building it, and records the answer. Either way, while dragging a blue band (`rgba(0,112,243,.1)`, its
edges `rgba(0,112,243,.6)`) and a line with the range's dates and sessions ("06 – 25 Aug 2026 · 14 sessions") show; after
the release the range stays marked through every pane, what the chart's side shows (its table) is summed over the range,
and the reset control (C5) or "Back to …" clears it together with the zoom. Chosen so far: the Terminal's main chart, A;
the Institutional vs Retail window, B (the user 2026-12-11: "bukan alt b, tapi klik kiri tahan").

**C15. Smooth navigation (the Terminal's lightweight-charts charts first).** The user, 2026-12-12, with the guide "Chart
Statik dengan Zoom Scroll dan Geser Time Series yang Halus": "kita akan aplikasikan ini pertama-tama di terminal terlebih
dahulu. Yang di-copy dari sini adalah interaksinya saja. Smoothness". The library draws; `terminal/src/app/smoothNav.ts`
takes the mouse from it and moves the view frame by frame (the view chases its target with exp(-dt/tau), the same at 60 Hz
and 144 Hz; the loop runs only while something moves):
- a held left button drags the dates without lag and, released while moving, glides on (FRICTION 4.5 per second); released
  after a stop, it stays;
- the wheel zooms at the pointer in a glide (ZOOM_TAU 70 ms, 18 % a notch; the bar under the pointer stays put, 8 bars at
  the narrowest, a few bars of the data always on screen); Shift + wheel and a sideways scroll move the dates (C2);
  Ctrl + wheel (a trackpad pinch) zooms at a capped speed;
- Ctrl (Cmd) + drag draws a blue box (C14's colours); the dates and the prices inside it fill the view, the prices
  gliding there;
- a drag or a wheel on a price axis zooms it by hand (C4); a drag in a pane then moves that pane's axes set by hand up and
  down; a double-click on the axis gives it back to the auto-fit, gliding from where it stands (C5);
- a drag on the date axis zooms the dates with the right end fixed; a double-click there goes back to the first view;
- an auto-fitted price axis glides while the view moves (each series' range: 50 ms while it widens, 160 ms while it
  narrows) instead of snapping;
- unchanged: a double-click in the plot maximises the chart or a pane (the guide's "double-click resets" stays with the
  date axis, Alt+R and the right-click menu, which glide back); a drawing pressed or a drawing tool armed takes the press
  (ERRORS M422); Alt+B picks without moving the chart (C14 A); touch stays with the library.
The Flow Timeline and the asset Flow Timelines take the same module and follow the chart as before. Checked by
`verification/terminal_api/terminal_look/smooth_nav.mjs` (N1-N12) and `fling_check.mjs` (the crosshair stays at the
pointer during a glide); the arithmetic by `terminal/tests/data/smooth_nav.test.ts`.

**C13. Size.** A chart draws at its box's size and draws again when the box changes (a window resized, a panel
opened); a chart drawn before its box took its size is drawn again (`UI_TABLES_LAYOUT.md` L3).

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

## 4. Checks

A new or changed chart adds browser steps to its page's look check for C1-C5 at least (the model: Sector's
`apps/edge-bff/sector/tests/look/zoom_hover.mjs` A1-A10, run on seven charts in light and dark), and C6-C8 where they apply
(`verification/terminal_api/terminal_look/look_check11.mjs`, the UD188 block; Broker P&L `tests/look/check.mjs` DS1,
DS2, ZA1; Leaderboard ZA1). The module's arithmetic has unit tests (`apps/edge-bff/sector/tests/chart-zoom.test.ts`).
A failure is fixed or reported to the user, never skipped.

## 5. Where it holds (2026-12-10; 2026-12-12 EXEC-UI-CONSISTENCY)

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
| Terminal · main price chart, Flow Timeline, asset Flow Timelines | LW drawn, the mouse by `terminal/src/app/smoothNav.ts` (C15); no reset control (the timeframe pressed again, Alt+R, a double-click on the date axis) | LW labels | — | separate charts with a synced crosshair; the Flow header breaks the line |
| Terminal · Institutional vs Retail panel | module, `home` (follows the main chart), ↻ | yes, tooltip; follows the crosshair (C8) | — | — |
| Terminal · Institutional vs Retail window | module, `home` (the period), per pane; C14 B: a drag picks a range, Shift + drag, a sideways scroll and the scrollbar move; Reset in the readout line | yes, no tooltip (the pane titles and the readout line read the day); X chip on the bottom pane | clicked day: band + dotted line through the three panes; picked range: blue band; the tables follow both; a broker row does not mark the chart | yes, three |
| Terminal · Broker inventory panel | module, `home`, ↻ | yes; follows the crosshair (C8) | — | — |
| Terminal · Broker inventory window | — | line only, no chips | — | — |
| Terminal · Foreign × Domestic map panel | module, `home`, ↻ above the map | yes, no tooltip (R7) | — | — |
| Terminal · Foreign × Domestic window | module, `home`, Reset above the map | yes | point ↔ row both ways | — |
| Terminal · Stats (drawdown, volatility, relative performance, distributions) | — | line and tooltip, no chips | — | — |
| Broker P&L · Depth vs size card | module, Ctrl box | yes, tooltip | dot ↔ row marked; no scroll to the row | — |
| Broker P&L · Depth vs size window | module, Ctrl box | yes | row → crosshair and chips kept; dot → row scrolled into view | — |
| Broker P&L · Who holds the inventory (card, window) | module | yes | layer ↔ list row | — |
| Broker P&L · Close and avg cost, stock window | LW, own Reset | LW labels | cost line ↔ row; a picked bar marked in the lots pane only | LW panes; the picked day not marked on the price pane |
| Leaderboard · scatters (card, window) | module, Ctrl box | yes | dot ↔ row marked; no scroll | — |
| Leaderboard · per-session charts (card, windows) | module | yes | — (p1/b1 tables not linked) | — |
| Leaderboard · rank chart, treemap, sector bars | — | line / tooltip | click picks | — |
| Sector · Cumulative return, · stocks, pair ratio, Breadth vs price | module | yes | row → line or marker; no chart click | — |
| Sector · Momentum, Rotation map, stock momentum quadrant | module | yes | dot ↔ row marked; no scroll | — |
| Sector · Rotation timeline, IHSG strip, Rank change | — | tooltip | click picks | — |
| Overview · % Above EMA | module | yes | — | — |
| Overview · IHSG, Sector Performance | — | line and tooltip, no chips | — | — |
| Radar · stocks found per day | — | native title | bar picks a day (keys too) | — |
| Screener · preview candles | LW with scroll and scale off | LW | — | — |
| Backtest · price and signal lanes, equity and drawdown | LW, zoom buttons | LW | trade row → marker | LW panes |
| Backtest · result SVG charts | — | tooltip | — | — |

The inventory of 2026-12-10 (the code read chart by chart) found these gaps against the rules; each is open until its
page is changed next or the user asks for it (EXEC.md EXEC-UD188-PANELS, carried open parts): no zoom or chips on the
Terminal's Stats charts, the Broker inventory window, Overview's IHSG and Sector Performance, the Leaderboard's rank chart;
the lightweight-charts charts use their own axis labels, not the chips; a chart click that marks its row without
scrolling it into view (Broker P&L card, Leaderboard, Sector scatters); no selection mark on Sector's date charts and the
Terminal's inventory panel; the Institutional vs Retail window's broker rows do not mark the chart; the Broker P&L stock
window marks a picked day in its lots pane only; the Terminal main chart and its Flow Timeline are two charts, so their
shared line breaks at the Flow header.

## 6. Changing this standard

A rule changes with the user's approval, recorded in `EXEC.md` with the user's words; the module, the checks and the
table of section 5 change in the same commit.
