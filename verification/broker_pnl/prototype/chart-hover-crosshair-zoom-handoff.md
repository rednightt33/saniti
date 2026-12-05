# Chart interaction handoff v2: hover, crosshair, zoom, pan and selection

Source of truth: `edge-broker-pnl-final.html` (EDGE Broker P&L), 4 Dec 2026. Every behaviour below was read from that file's code and checked in a real browser (Chromium, 1440×900). The 29 acceptance tests in §6 all pass.

v1 of this document (3 Dec) covered only hand-drawn SVG charts. Since then the price charts moved to TradingView Lightweight Charts, and a zoom model for date charts was added. v1 told the reader to switch off a library's own crosshair. **That rule is withdrawn for Lightweight Charts**: see Track 2.

---

## 0. How to use this document (read first)

Pick the track that matches each chart in the target project. Do not mix the tracks on one chart.

| Chart in the target | Track | Sections |
|---|---|---|
| Any hand-drawn SVG chart with axes (no chart library) | **Track 1** | 1A crosshair and axis chips; 1D tooltip; 1E state rules |
| … that is a scatter with two numeric axes (log Y allowed) | Track 1 | + **1B** scatter zoom / pan |
| … that has a date X axis (line, area, stacked area; 1 or 2 Y axes) | Track 1 | + **1C** date-chart zoom / pan |
| A price / time-series chart built with **TradingView Lightweight Charts v5** | **Track 2** | 2A–2H |
| A chart built with another library (ECharts, Chart.js, …) | Track 1 | Turn off the library's crosshair, tooltip and zoom. Implement Track 1 on top of the library's pixel ↔ value conversion. |

Keep the constants, formulas, event order and boundary rules. If the target uses other names, map the names only. Colours are design tokens (`var(--text)`, `var(--surface)`, …): map them to the target's tokens and keep the roles.

---

## Track 1: hand-drawn SVG charts

### 1A. Free crosshair and axis hover chips (every SVG chart with axes)

**What the user sees**
- The crosshair is drawn only while the pointer is inside the **plot box**. Over axis labels, titles or legends nothing is drawn.
- Two dashed lines follow the pointer pixel by pixel: one vertical (plot top → bottom) and one horizontal (plot left → right).
- Each axis shows a **chip** with the value under the pointer. This includes a right Y axis when there is one.
- The chip is the **hover state of the tick label**. It uses the same anchor, row and text alignment as that axis's tick labels, and only the styling changes (dark filled box, light text). It never floats beside the mouse.
- A tick label that the chip overlaps is hidden while the chip is shown, and comes back when the pointer leaves.
- No dots are added on lines for the crosshair.

**Anchor contract**

| Axis | Tick label | Chip text |
|---|---|---|
| Left Y | `x = plotLeft − 6`, `text-anchor: end`, baseline `tickY + 3.5` | same x and anchor, baseline `pointerY + 3.5` |
| Right Y | `x = plotRight + 6`, `text-anchor: start`, baseline `tickY + 3.5` | same x and anchor, baseline `pointerY + 3.5` |
| X | baseline under the plot (`plotBottom + 15`), `text-anchor: middle` (first / last date ticks: `start` / `end`) | `x = pointerX`, same baseline, `middle`; clamped, see below |

X chip clamping: if the centred chip would start left of `plotLeft`, re-anchor it with `start` at `plotLeft`. If it would end right of `plotRight`, re-anchor it with `end` at `plotRight`.

**Constants**

| Item | Value |
|---|---|
| Crosshair lines | `stroke: var(--text-3)`, width 1, `stroke-dasharray: 3 3` |
| Chip text | 10.5px, weight 500, `fill: var(--surface)` |
| Chip box | text bbox + 4px each side, height 16px, centred on `baseline − 3.5`, `rx 3`, `fill: var(--text)` (inverts in dark mode) |
| Hide rule | hide a tick label of the **same axis** whose bbox, widened 2px each side, intersects the chip box |
| Layer | one `<g pointer-events="none">` appended last to the SVG |
| Tick labels | must carry `data-ax="yl" | "yr" | "x"` |

**Value under the pointer**
- Linear axis: `v = lo + (plotBottom − my) / plotHeight × (hi − lo)` (Y). For X, use `x0 + (mx − plotLeft) / plotWidth × (x1 − x0)`.
- Log Y (stored as log10): `10 ^ (y0 + (plotBottom − my) / plotHeight × (y1 − y0))`.
- Date X: the line stays at `mx`, and the chip text is the **nearest session's date**, `i = round(x0 + (mx − L)/(R − L) × (x1 − x0))`, clamped to the data. Here `x0`, `x1` are the visible window (§1C).
- Chip text uses the axis's own formatter. Minus sign is U+2212.

**Drop-in code** (identical to the reference page):

```js
const SVGNS = 'http://www.w3.org/2000/svg';
function axHover(svg, xr) {           // xr = [plotLeft, plotRight] for X-chip clamping
  const g = document.createElementNS(SVGNS, 'g'); g.setAttribute('pointer-events', 'none'); svg.appendChild(g);
  const ticks = [...svg.querySelectorAll('text[data-ax]')];
  const mk = (tag, a, before) => { const e = document.createElementNS(SVGNS, tag); for (const k in a) e.setAttribute(k, a[k]); before ? g.insertBefore(e, before) : g.appendChild(e); return e; };
  const hit = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  const clear = () => { g.innerHTML = ''; ticks.forEach(t => t.style.visibility = ''); };
  return { hide: clear, show({ lines = [], dots = [], chips = [] }) {
    clear();
    lines.forEach(([x1, y1, x2, y2]) => mk('line', { x1, y1, x2, y2, stroke: 'var(--text-3)', 'stroke-width': 1, 'stroke-dasharray': '3 3' }));
    dots.forEach(([cx, cy]) => mk('circle', { cx, cy, r: 3, fill: 'var(--text)', stroke: 'var(--surface)', 'stroke-width': 1.5 }));   // optional, unused on the reference page
    chips.forEach(c => {              // c = {ax:'yl'|'yr'|'x', x, y(baseline), a:text-anchor, t:text, bg?:colour}
      const t = mk('text', { x: c.x, y: c.y, 'text-anchor': c.a, 'font-size': 10.5, 'font-weight': c.bg ? 600 : 500, fill: c.bg ? '#fff' : 'var(--surface)' }); t.textContent = c.t;
      let b = t.getBBox();
      if (c.ax === 'x' && xr) { if (b.x < xr[0]) { t.setAttribute('x', xr[0]); t.setAttribute('text-anchor', 'start'); } else if (b.x + b.width > xr[1]) { t.setAttribute('x', xr[1]); t.setAttribute('text-anchor', 'end'); } b = t.getBBox(); }
      const rc = { x: b.x - 4, y: c.y - 3.5 - 8, width: b.width + 8, height: 16 };
      mk('rect', { x: rc.x, y: rc.y, width: rc.width, height: rc.height, rx: 3, fill: c.bg || 'var(--text)' }, t);
      ticks.forEach(k => { if (k.dataset.ax !== c.ax) return; const q = k.getBBox(); if (hit(rc, { x: q.x - 2, y: q.y, width: q.width + 4, height: q.height })) k.style.visibility = 'hidden'; });
    });
  } };
}
```

Create a new `axHover` every time the SVG is redrawn (for example after every zoom step), because the tick labels change.

### 1B. Scatter zoom and pan (two numeric axes, log Y)

**Geometry (reference values)**
- Plot box: `L = 62`, right margin `10`, `T = 8` (`32` when quadrant name plates sit above the plot), bottom margin `42`.
- Data: X = close vs average cost in %, Y = log10(|value in Rp|).
- Full window `F`:
  - X: underwater mode `[min × 1.08, 0]`; in-profit mode `[0, max × 1.08]`.
  - Y: `y1 = ceil(max)`, `y0 = max(floor(min), y1 − 4)`, at least 2 decades.
- At full view a value below `y0` is drawn on the bottom edge.

**Gestures**
- **Wheel** anywhere over the chart container: up zooms in (`× 0.84`), down zooms out (`× 1.18`). Both axes zoom, and the point under the pointer stays fixed. The page never scrolls while over the scatter (`preventDefault` always). Events closer than 8 ms apart are ignored.
- **Pan:**
  - Only while zoomed. Press and move more than 3 px; the cursor becomes `grabbing` and both axes move with the pointer.
  - The shift is measured from the window captured at pointer-down, never compounded.
  - At full view a drag in the plot does nothing.
- **Axis zones:**
  - Y zone: left of the plot, within plot height. Cursor `ns-resize`. Drag up stretches Y (`span × exp(dy/120)`) around the window's middle.
  - X zone: below the plot, within plot width. Cursor `ew-resize`. Drag right stretches X (`span × exp(−dx/120)`).
  - Axis drags work at full view too, but can never exceed the full window.
- **Double-click an axis** resets that axis only. The **Reset zoom** button resets both.
- **Limits:** span between 3% and 100% of the full span per axis. The window is shifted back inside the data, keeping its span.
- **Click:** a click on a dot (within 14 px) selects that stock. A press that turned into a drag never counts as a click: a `__noClick` guard is set on release and cleared on the next press. After the page re-renders for the selection, the zoom window is kept.

**Window maths** (unchanged from v1):

```text
f = deltaY > 0 ? 1.18 : 0.84
newS = clamp(span × f, 0.03 × fullSpan, fullSpan)                  (per axis)
anchor X: ax = x0 + spanX × rx        x0' = ax − newSx × rx;        x1' = ax + newSx × (1 − rx)
anchor Y: ay = y1 − spanY × ry        y0' = ay − newSy × (1 − ry);  y1' = ay + newSy × ry       (ry from the top)
clamp: span ≥ full → full; a0 < f0 → shift right; a1 > f1 → shift left
```

**Drawing inside the window**
- Grid and ticks are rebuilt for the window. Points outside it are not drawn, and lines and dots are clipped to the plot (`clipPath`).
- X ticks use `niceStep(span, 4)`. Decimals follow the step: 0 for a whole step, 1 if `step × 10` is whole (2.5 → `−12.5%`), else 2. Zero is labelled `0%`, other values are signed (`+` / `−`).
- Y ticks are whole decades inside the window. If fewer than 2 fit, use the 1–2–5 steps. If still fewer than 2, use 4 evenly spaced values. Labels read `Rp 1B`, `Rp 2.5B`, `Rp 63.9B` (≤ 3 significant digits).
- Medians (dashed `var(--ov-base)` lines) are computed from **all** points, never only the visible ones. The zoom is a view window, not a filter.
- Point labels:
  - Candidates are the 8 largest |value| in view plus the selected point.
  - Try 8 positions in this order: right-up, left-up, above, below, right-down, left-down, right-high, left-high.
  - Skip a position that leaves the plot or hits another label or dot.
  - A point that cannot be labelled gets a ring (r 5.5, 1.2 px `var(--text)`) and is counted.
- Note under the chart, only for things the chart cannot show by itself:
  - Zoomed: `N of M stocks in view`.
  - Unlabelled points: `K label(s) hidden (ringed)`.
  - Otherwise empty.
- Quadrant names:
  - Large view (window): two name plates above the plot, the key quadrant outlined in red. They stay visible while zoomed.
  - Small card: no plates.
- **Reset zoom** is absolutely positioned (card: top 13 px, right 16 px), hidden at full view, and never shifts the layout.
- Cursor at rest: `crosshair` at full view, `grab` when zoomed, `pointer` over a dot.

**Zoom state:** one window per chart container (`ZST[containerId] = {key, x0, x1, y0, y1}`), so the card and the large view zoom independently. `key = mode + visible tickers + full window`. A new key (filters changed) resets that chart to full.

**Sizing:** the SVG `width` and `height` equal the container's measured size, and so does the `viewBox`. The note is written after measuring and may wrap, so measure again. If the size changed, redraw once at the new size, guarded against loops.

**Interaction code:** keep v1's handlers (`clampWin`, `setWin`, `onwheel`, `zone`, `onpointerdown/move/up`, `onclick` with `__noClick`, `ondblclick`), with these differences:
- `onmousemove` returns early while dragging.
- Outside the plot it hides chips and tooltip and sets the zone cursor.
- On release the cursor is cleared (`''`), and the next mousemove sets the right one.

### 1C. Date-chart zoom and pan (date X axis, left Y, optional right Y)

Used on the reference page for "Who holds the inventory": a stacked area of lots held per broker (left axis) with the close price as a line (right axis).

**State**
- `z = {x0, x1 (session index), y0, y1 (left axis), r0, r1 (right axis, optional)}`.
- `F` = full window: `x = [0, n−1]`, `y = [0, niceHi(maxStack)]`, `r = niceRange(close)`.
- One `z` per chart id. Its key = ticker + period start + n + full ranges + hidden legend items. When the key changes, the chart resets to full.

**Plot box and zones** (reference: `L = 60`, `R = width − 60`, `T = 8`, `Bt = height − 38`)

| Zone | Where | Cursor |
|---|---|---|
| plot | inside `[L, R] × [T, Bt]` | `crosshair` full / `grab` zoomed / `pointer` over a clickable layer |
| y | `L − 48 ≤ mx < L`, within plot height | `ns-resize` |
| r | `R < mx ≤ R + 48`, within plot height (only with a right axis) | `ns-resize` |
| x | below the plot, up to 24 px, within `[L, R]` | `ew-resize` |
| outside | anything else | default; **the wheel scrolls the page normally** |

**Gestures**
- **Wheel inside any zone** (`preventDefault`, 8 ms throttle) zooms **dates only**: `f = 1.18 / 0.84`, anchored at the pointer's X fraction. Y and the right axis are untouched.
- **Shift + wheel**, or a sideways swipe (`|deltaX| > |deltaY|`), moves along time by `8% × span`; the span stays the same. Wheel down / right shows later dates.
- **Drag in the plot** (zoomed only, 3 px threshold): X moves with the pointer, and both Y axes also move by `dy / plotHeight × span`.
- **Drag on an axis zone:**
  - y or r: up stretches that axis (`× exp(dy/120)`) around its middle.
  - x: right stretches dates (`× exp(−dx/120)`).
- **Minimum spans:** `x ≥ max(3% of full, 4 sessions)`, `r ≥ max(3%, 4 price units)`, `y ≥ 3%`. Maximum: the full window. The window is shifted back inside the data.
- **Double-click an axis** resets that axis. **Reset zoom** (absolute, top `T + 4`, right `width − R + 4`) resets all axes. It is visible only when some axis is zoomed.
- A drag never counts as a click (`__noClick` guard, as in 1B).

**Ticks**
- Y ticks: at full view, keep the agreed step, so the unzoomed chart looks exactly as designed. When zoomed, use `niceStep(span, 4)`.
- Date ticks: always three, the first, middle and last whole session inside the window, anchored `start`, `middle`, `end` at `L`, `X(mid)` and `R`.
- Content is clipped to the plot.

**Hover**
- Crosshair lines plus chips: left (lots), right (close, only while the close line is shown) and X (nearest session date).
- Tooltip: the value of every visible layer at session `i`. Placement:
  - `left: 0` first, then measure.
  - Put it at `mx + 8`, or at `mx − width − 8` in the right half; clamp to `[L, R − width]`.
  - `top = T`, or `T + 30` while Reset zoom is visible.
- The tooltip is hidden while a broker is selected, or when every layer is hidden.

**Selection and linking**
- Clicking a broker's layer selects it, and clicking it again clears it. The selected layer gets fill-opacity `.9`, the others `.12`, and the remainder layer ("Other") is not selectable.
- Legend items toggle layers and the close line. Hiding the close also removes the right-axis ticks and chip.
- `mark(i)` lets another component (a table column hover) show a solid 1 px vertical marker plus the X chip at session `i`. It hides when `i` is outside the window.

**Reference implementation:** `tzState`, `tzFull`, `tzClamp`, `tzTicks`, `tzDates` and `tzBind(host, {z, F, g:{L,R,T,Bt}, min, paint, rs, hover, leave, click})`, plus `tzSvg`, which replaces only the SVG so that the Reset button and tooltip survive repaints. Port them unchanged.

### 1D. Tooltip rules (all Track 1 charts)
- Measure after `left: 0; display: block`. Measuring at the old position can squeeze the box.
- The tooltip stays inside the plot and never covers a chip. Y chips sit outside the plot horizontally, and the X chip sits below it.
- `pointer-events: none`.

### 1E. Shared state rules
- Zoom is a view window over the full data and never filters it. Counts, medians and totals come from all data.
- Every chart keeps its own window. The window survives re-renders (for example after a selection) and resets only when the data or filters behind the chart change (its key). Loading a new data snapshot clears every stored view.
- No slider, brush or selection rectangle, and the SVG is never scaled.

---

## Track 2: TradingView Lightweight Charts v5 (price charts)

Do **not** add Track 1A on top: the library's own crosshair and axis labels are the hover state here.

### 2A. Chart options
- `crosshair.mode = Normal` (free crosshair with the library's axis labels).
- `leftPriceScale` visible, no border; `rightPriceScale` hidden. `grid.vertLines` hidden.
- `timeScale.fixLeftEdge = true`, `fixRightEdge = false`, `rightOffset = 3` (small card: `5`).
- `layout.attributionLogo = true`. Keep the TradingView logo; in a small card move it to the bottom-left so it does not cover the last candles.
- Font: the page font. Size 11, or 10.5 in a small card.
- Candles only when the data has open / high / low. Otherwise draw a close `LineSeries`, and the legend says "close only (no open/high/low in the data)". Never invent OHLC.
- Optional second pane: group net lots as a histogram (big days solid `.85`, others `.35`) and the cumulative net line on its own overlay scale.
- Wheel zoom and drag pan on the plot, and drag on the price axis, are the **library defaults**: do not override them.

### 2B. Default view, stored view and Reset
- Opens on the **last 63 sessions of the period** (the whole period if shorter): `from = L0 + max(0, n − 63) − 0.5`, `to = L0 + n − 1 + rightOffset`. `L0` is the logical index of the period's first bar; it is non-zero when earlier history is drawn, in grey, before the period.
- Apply the default view three times: at once, on the next animation frame, and at 250 ms. Range changes before 250 ms are layout, not user zoom.
- "Full" means `|from − default.from| < 1.5` and `|to − default.to| < 1.5`.
- **Store only a view the user changed:** on every visible-range change after 250 ms, delete the store if the view is full, otherwise store `{k: periodStart + ':' + n, r: range}` under `ticker (+ ':p' when only the period is drawn) (+ ':s' for a small card)`. A stored view is reused only when `k` still matches.
- Opening the large view clears the stored large-view entries (it always opens on its default view). The small card keeps its own entry.
- **Reset zoom** shows whenever the view is not full. It sets the default range, re-enables price-axis autoscale and deletes the stored view.

### 2C. Shift + wheel
Capture `wheel` on the chart container (`{capture: true, passive: false}`) before the library sees it. With Shift: `preventDefault`, `stopPropagation`, then move both ends by `max(1, span × 0.08) × sign(deltaY || deltaX)`. Without Shift, let the library zoom.

### 2D. Legend (replaces a tooltip)
- Top-left, inside the price pane, after the price axis: `date · Group net ±x · Cumulative ±y`.
- It follows `subscribeCrosshairMove`. With no crosshair it shows the last day. On a bar outside the period it shows `date · outside the period`.
- Pane titles and the rotated axis titles are placed from the library's real pane rows (its layout table), measured after layout.

### 2E. Cost lines: hover and selected states
- Each holder's average cost is a dashed 1 px `LineSeries` from the session where the close last crossed that cost (`costCross`) to the last day.
- Colour by status: underwater `--gray-500`, in profit `--up`, both at alpha `.75`.
- These lines are excluded from autoscale (`autoscaleInfoProvider: () => null`), so they never stretch the price axis. A "Cost lines" toggle shows or hides them; the hovered or selected line is always shown.
- **Hover** (a table row, or the line):
  - The line turns `--navy`, 2 px; the others drop to alpha `.2`.
  - A price-axis label shows its price, through `createPriceLine({lineVisible:false, axisLabelVisible:true, title:''})`. The label colour is the side colour (Domestic `--side-d`, Foreign `--side-f`) or the group colour, with white text.
  - A **tag** with the broker code sits at the line's right end: 18 px high, 6 px padding, radius 3, 11 px weight 600, white on the same colour.
  - Tags are sorted by Y and stacked at least 20 px apart. They are pushed up if they would pass the bottom of the price pane, and hidden when their line is outside it.
- **Group key:** the group's own lots-weighted average line, dashed 2 px in the group colour, with its tag. Member lines go to navy alpha `.45`.
- **Selected** (click a row or a line; click again to clear, two-way with the table):
  - A highlighter series sits under the line: solid, 7 px, `rgba(255,212,0,.6)`.
  - The selected line is put back into autoscale (`priceRange = {min: avg, max: avg}`), so it is never off-screen.
  - When the hover ends, the selected state is shown again.
- Tags and connectors are repositioned on every visible-range change (`subscribeVisibleLogicalRangeChange` → `requestAnimationFrame`).

### 2F. Net-lots bars: click and multi-day
- In the lots pane:
  - Click a bar to pick one day; clicking the same single day again clears it.
  - Ctrl / ⌘-click adds or removes a day.
  - Shift-click adds every day from the last one clicked.
- Picked bars are painted `--text`.
- A detail popover (340 px wide) appears beside the last picked bar (to its left past the middle), above the lots pane. It shows the date or "N days · …", group net, the close, the top 5 net buyers and sellers, and a hint, with a × to close. Clicks inside the popover do not reach the chart.
- **Known library limit (verified):** a second click on the canvas within about 0.5 s is taken as a double-click, so Lightweight Charts does not report it as a click. Quick Ctrl-clicks therefore drop the second day. Fix: also `subscribeDblClick` and route it to the same handler. This is not done on the reference page yet.

### 2G. Cross-component hover
A table that lists sessions (column header or cell hover) calls `mark(i)` → `setCrosshairPosition(close[i], time[i], priceSeries)` plus the legend for day `i`. When the hover leaves, it calls `clearCrosshairPosition()`.

### 2H. Alt+B: pick the calculation period on the chart
- Alt+B (not with Ctrl / ⌘, and not while typing in an input) starts the picker on the chart under the pointer, else on the open large view, else on the first visible chart.
- An overlay covers the plot area (price axis and time axis excluded), with the hint "Drag, or click the first and the last day" and a Cancel button.
- Drag across, or click the first day and then the last. A band and two lines follow the pointer, and the text reads `d Mon yyyy – d Mon yyyy`.
- The result becomes a custom period, snapped to sessions. Escape or Cancel closes the picker without a change.

---

## 4. Constants at a glance

| | Scatter (1B) | Date chart (1C) | Lightweight (2) |
|---|---|---|---|
| Wheel | zoom both axes at pointer, always captured | zoom dates at pointer, only inside chart zones | library zoom |
| Shift + wheel | (same as wheel) | pan dates 8% | pan dates `max(1, 8%)` bars |
| Zoom factor | 1.18 / 0.84 | 1.18 / 0.84 | library |
| Min span | 3% | 3% (x ≥ 4 sessions, r ≥ 4) | library |
| Drag in plot | pan both axes (zoomed only) | pan dates and both Y (zoomed only) | library pan |
| Axis drag | `exp(±d/120)` | `exp(±d/120)`, three axis zones | library price-axis scaling |
| Reset | button + double-click per axis | button + double-click per axis | button |
| Drag threshold / click guard | 3 px / `__noClick` | 3 px / `__noClick` | library |
| View stored | per container, until the data key changes | per chart id, until the data key changes | per ticker and period, only when changed |

## 5. Must not appear
Sliders, brushes or selection rectangles · a page scroll while a chart handles the wheel · a scaled (stretched) SVG · a layout shift when Reset appears · a crosshair chip positioned from the mouse like a tooltip · invented OHLC candles · Track 1A drawn over a Lightweight chart.

## 6. Acceptance tests (all PASS on the reference page, 4 Dec 2026)

**Scatter (1A + 1B)**
- SC-01 Two dashed crosshair lines. The Y chip's right edge is at `plotLeft − 6`, and its centre is at the pointer Y (±1 px).
- SC-02 A tick under the chip is hidden. After leaving the plot nothing is hidden and nothing is drawn.
- SC-03 Cursor `ns-resize` in the Y zone and `ew-resize` in the X zone.
- SC-04 Wheel up zooms both axes, the page does not scroll, Reset shows, and the note reads "N of M stocks in view".
- SC-05 A drag while zoomed pans (cursor `grabbing`), and the release does not select anything.
- SC-06 A plain click on a dot selects it, and the zoom is kept after the re-render.
- SC-07 Double-clicking the Y axis resets Y only.
- SC-08 Repeated wheel down stops at full: Reset hidden, cursor `crosshair`.
- SC-09 At full view, a drag in the plot moves nothing.
- SC-10 Dragging right on the X axis stretches X, and step labels keep their decimals (e.g. `−12.5%`).
- SC-11 The SVG size equals the container size (±1 px).

**Date chart (1A + 1C)**
- TZ-01 Hover shows three chips (left, right, date).
- TZ-02 The wheel zooms dates only, Y and the right axis stay unchanged, the page does not scroll, and Reset shows.
- TZ-03 Shift + wheel moves along time with the same span.
- TZ-04 The right-axis zone shows `ns-resize`, and dragging up stretches only the right axis.
- TZ-05 Double-clicking the right axis resets that axis only.
- TZ-06 Reset returns every axis to full and hides itself.
- TZ-07 Outside the chart zones the wheel scrolls the page.
- TZ-08 Clicking a layer selects the broker, and the tooltip stays hidden while it is selected.

**Lightweight (2)**
- LW-01 The card opens on its default view, with nothing stored and Reset hidden.
- LW-02 Shift + wheel pans and the span stays equal to the default span (`n − 1 + rightOffset + 0.5 − max(0, n − 63)`). Reset shows.
- LW-03 Reset deletes the stored view and hides itself.
- LW-04 The legend follows the crosshair.
- LW-05 Hovering a broker row shows one tag with its code.
- LW-06 A plain wheel zooms, and the view is stored per ticker.
- LW-07 The large view opens on its default view while the card keeps its own zoom.
- LW-08 Clicking a bar opens the day detail. A Ctrl-click (more than 0.5 s later) adds a second day ("2 days · …").
- LW-09 Alt+B starts the picker, and Escape cancels it.

The runnable script is `chart_tests.py` (Playwright). Its selectors are EDGE-specific; adapt them for the target, but keep the checks.

## 7. Instruction block for another AI

> Implement the chart interactions in this document. First classify every chart in the target (§0). Apply Track 1 (1A + 1D + 1E, plus 1B for scatters and 1C for date charts) to hand-drawn or non-Lightweight charts, and Track 2 to TradingView Lightweight Charts. Never put Track 1A on a Lightweight chart.
>
> Map identifiers (containers, plot box, scales, formatters, select handlers, tokens) to the target code. Do not change constants, formulas, anchors, clamp rules, zone sizes, event options, pointer capture, the `__noClick` guard, the view-storage rules or the default views.
>
> The axis chip is the hover state of the tick label, never a mouse-positioned tooltip. Zoom is a view window and never filters data. Do not add sliders, brushes or selection rectangles. Do not redesign the charts or refactor unrelated code.
>
> When done, run every acceptance test in §6, report each as pass or fail, and name any target constraint that prevents exact parity.
