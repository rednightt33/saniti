# EDGE Broker P&L prototype: click audit

Subject: `verification/broker_pnl/prototype/edge-broker-pnl-final.html` (2,536 lines; page script lines 1149–2534; Lightweight Charts v5.3.0 inlined at line 1139–1148).
Method: the page was opened in Chromium (Playwright 1.63, `/opt/pw-browsers/chromium`, `--no-sandbox`), viewport 1440×900, deviceScaleFactor 1, fixture mode (seeded synthetic data from `fixtureSnapshot()`, 43 stocks, 250 sessions to Tue 1 Dec 2026, 50 broker-sides). Google Fonts was blocked; the only console error in every normal run is that blocked font request. Every behaviour below was either exercised in the browser (marked **seen**) or read from the code (marked **code**), with line numbers into the HTML file. State was read through `window.EdgeBrokerPnl._test.state()` / `.views()` / `.result()`.
Audit scripts and 60+ screenshots are in the session scratchpad, not in the repository: `/tmp/claude-0/-home-user-saniti/69134002-63a3-50cf-b627-09d8a66d6a07/scratchpad/bp_audit/` (`s01_overview.js` … `s11_reg.js`, raw results `s0*.json`, screenshots in `shots/`).

Companion docs read first: `prototype/broker-pnl-data-mapping.md`, `broker-pnl-qa-report.md` (§2 feature inventory), `broker-pnl-backend-handoff.md`, `broker-pnl-backend-requirements.md`, `chart-hover-crosshair-zoom-handoff.md`.

---

## 1. Page layout overview

Screenshot of the default state: `shots/01_main_default.png` (full page: `shots/01_main_full.png`).

| Region | Position at 1440×900 | Content | Code |
|---|---|---|---|
| Rail (left, fixed, 56 px) | x 0–56 | Brand "E", 8 page buttons with hover tooltips, Broker P&L (active, `#navBpl`), theme button `#thm` at the bottom | HTML 1122–1135, CSS 690–703 |
| Frozen header `.frz` (sticky, z 20) | y 0–189 | Title "Broker P&L", subtitle, header pills (right); filter bar (card `.tb`, two rows) | `renderMain` 2401–2402, `pills` 1423, `toolbar` 1427, CSS 859 |
| Row "Charts" (collapsible ribbon on the left) | y 189–641 | Three cards side by side: "Close and avg cost" `#trap` (660 px wide), "Who holds the inventory" `#invc` (314 px), "Depth vs size" `#depth` (314 px) | 2403–2408 |
| Row "Stocks" (collapsible ribbon) | y 657– | Stock table `#mt` (left, 1006 px) and side panel `#pv` (right, 296 px; width `PW` 232–380 recomputed from the table's natural width, 2428–2430). Height = window height minus frozen header (2425–2427), table scrolls inside its card | 2409, `mainTable` 1686, `sidePanel` 1955 |
| Overlays (created on demand) | fixed | Floating window `.fw` (z 1201) + backdrop `.fw-bd` (z 1190); full-page stock window `.fw.fw-full`; picker `.pk` (z 40, inside the filter bar); menus / custom-date popover / rename box `.bgm` (z 10050); group selection bar `#bgbar` (z 10040, bottom centre); Alt+B overlay `.rs-ov` (z 1300) and toast `.rs-t` | 1986–2000, 1448, 2211, 2223, 2255, 2271, CSS 965/988/989/1095/751 |

Key KPI tiles: a `kpiHtml()` function exists (1670–1685) but is **never called**; the page shows no KPI tiles (see §4, D-06).

Card contents at default (3M, all filters, selected MDKA):
- **Close and avg cost** (`renderTrap` 1805): header ticker · name · expand icon, subtitle `sector · industry · period · filter text`, close and period change at right. Left: Lightweight candlestick chart (small mode: no legend, no lots pane, only the period drawn) with one dashed cost line per listed broker row; a 28 px strip of grey connector lines from each line's right end to its row; right: a list of up to 8 holders (Broker, Behaviour, Lots, %, Avg; sortable). Footer: line-colour key and "8 of 25 holders · 22 underwater".
- **Who holds the inventory** (`renderInv` 1914): at this card width (< 700 px) the stacked layout `ibd vst`: SVG stacked area of lots held per session (top 4 holders + "Other N") with the close as a line on a right axis, legend toggles, then a sortable list of all holders, footer "25 holders · 12M lots · click to select".
- **Depth vs size** (`drawScatter` 1511): log-Y scatter, one dot per stock with an underwater (or in-profit) broker-side, dashed medians, red-tinted "deep and large" corner, up to 8 labels; Reset zoom button top-right (hidden at full view).
- **Stock table**: 11 sortable columns plus a chevron column; title "Stocks", subtitle with row count and period; footer note and "Dummy data".
- **Side panel**: ticker, name, close, change; hero "Loss" with a sparkline; Underwater, Depth, Nearest cost; "How brokers traded the move" four tiles; "Top net buyer and seller" two tiles; buttons "Open X detail" and "Open in Terminal".

Full-page stock window (`FWDRAW.stock` 2343; `shots/08_stock_window_default.png`, `08_stock_bar_detail.png`): header title `TICKER · Name` and `sector · industry · period`, close ×; toolbar row (Stock switcher, Broker picker, read-only Calculation period, note); left column: section title "Big buy and sell days on the price" with three checkboxes, Lightweight chart with candles (whole history, grey outside the period), a "Group net lots per session" histogram pane and cumulative line; right column (695 px default): "Broker P&L in X" table (top) and "Brokers × last 10 sessions" matrix (bottom), with a horizontal divider between them and a vertical divider on the column's left edge.

Other windows (centred 1240×780, draggable by the header; `shots/07_*.png`): "Close and avg cost · X" (chart + broker-side table), "Who holds the inventory · X" (chart + per-session table), "Depth vs size" (scatter with quadrant plates + stock table with search).

State storage: the page uses **no** `localStorage`, `sessionStorage`, IndexedDB or cookies (0 occurrences in the script; storage empty after every run). All state lives in module variables for the life of the page. The URL is read only for `#/stock/X` (and `?data=external|fixture`), and the hash is then replaced by `#/`.

---

## 2. Interaction inventory

Columns: **Element** = selector or how to find it. **Effect** = what changes on screen. **State** = what is kept (all in memory unless said). **Data** = snapshot fields read. "seen" = exercised in the browser; "code" = read only.

### 2.1 Shell, header, status

| ID | Area | Element | Action | Effect | State | Data | Code | Ev. |
|---|---|---|---|---|---|---|---|---|
| BP-I01 | Rail | `.rail button[data-tip]` (EDGE, Overview, Watchlist, Monitor, Terminal, Backtest, Screener, Radar) | hover / click | Hover: CSS tooltip with the `data-tip` text to the right. Click: nothing (no handler) | – | – | 1123–1130, CSS 703 | seen |
| BP-I02 | Rail | `#navBpl` (Broker P&L) | click | `location.hash='#/'` → `hashchange` → `route()` → `render()` (no window) | hash `#/` | – | 2460, 2453 | seen |
| BP-I03 | Rail | `#thm` (tooltip "Dark theme") | click | Toggles `html.dark`, full `render()`: all colours, both Lightweight charts rebuilt with dark tokens (`shots/03_dark_theme.png`). Tooltip stays "Dark theme" in dark mode. Not reachable while a window is open (backdrop covers the rail) | class on `<html>` only, not persisted | – | 2459 | seen |
| BP-I04 | Header | `.head .pill` ×3–4: "Dummy data"/"External data", "Prices to Tue 1 Dec", "Broker data to Tue 1 Dec", "N data note(s)" | hover | No click handler. `title` tooltip: Dummy = "Seeded synthetic preview data, not market data"; External = `meta.dataVersion`; data notes = one line per note (short history, stocks skipped, first 12 validation warnings) | – | `meta.source/synthetic/dataVersion/priceAsOf/brokerAsOf`, validation warnings, `RES.skipped`, `perShort()` | 1423–1425 | seen (`shots/09_data_notes_pill.png`) |
| BP-I05 | Header | `.es-bar` banner + Retry | click Retry | Shown when a new payload failed validation or a refresh failed while data is on screen ("… still showing the data as of 2026-12-01. Retry"); Retry → `requestData('retry')` | `APP.status/error` | – | 2450–2452, 2410 | seen (`09_invalid_banner.png`) |
| BP-I06 | Page | Status card `.es-card` (no data on screen) | click Retry | States: "Waiting for data" (external mode, nothing supplied), "Loading data…" with skeleton, "The data could not be loaded" + message + Retry (provider present), "No stocks in the data" + notes. Retry → `requestData('retry')` | `APP.status` | – | 2444–2448 | seen (`09_external_*.png`) |

### 2.2 Filter bar (all filters recompute every card, the table, the side panel and an open window)

| ID | Area | Element | Action | Effect | State | Data | Code | Ev. |
|---|---|---|---|---|---|---|---|---|
| BP-I07 | Period | `.seg[data-f="per"] button[data-v]` (20D, 1M, 3M, 6M, YTD) | click | `F.per` set, `render()`. Table headers become "Close <last date>" and "Price <period>"; every figure recomputed over the new window. Measured: 20D = 20 sessions (4 Nov–1 Dec), 1M = 21, 3M = 63 (4 Sep–1 Dec, default), 6M = 126, YTD = 239 (from 1 Jan). The segment gets class `chg` when not 3M. Selected window days (`FWBAR`) are kept by date | `F.per` | `sessions` | 1180–1187, 1491 | seen |
| BP-I08 | Period | `button[data-v="CUS"]` "Custom" | click | Opens date popover `.cusp` under the button (focus in From): From/To `<input type=date>` limited to session 1 … last session, hint about Alt+B, Cancel / Apply. Pre-filled with `F.cus` if one exists, else the last 21 sessions. Apply: From snaps forward to the next session, To back to the previous session (Sat 3 Oct → Mon 5 Oct, Sun 15 Nov → Fri 13 Nov); reversed dates are swapped; a range shorter than 3 sessions is widened to 3 (20 Nov → 20–24 Nov); first session ≥ index 1. Then `setCus` clears all stored chart views (`LWZ`, `TZ`) and renders; button title becomes "5 Oct 2026 – 13 Nov 2026 · click to change, or press Alt+B …", labels read "5 Oct – 13 Nov". Apply with an empty field does nothing (no message). Cancel, Escape and an outside click close it | `F.per='CUS'`, `F.cus={s,e,sd,ed}` (indices + ISO dates) | `sessions` | 2252–2262 | seen (`02_custom_popover.png`) |
| BP-I09 | Show | `.seg[data-f="st"]` All / Underwater / In profit | click | Filters broker-sides by status and switches the "mode": All and Underwater use underwater figures, In profit uses gain figures (scatter title "Gain vs size", x/y axis titles, tooltip labels, default sort direction). Rows: 43 / 38 / 39 | `F.st` | `activity.netLots/avgPrice`, `close` | 1355, 1389–1395, 1414 | seen (`02_show_inprofit.png`) |
| BP-I10 | Behaviour | `.seg[data-f="beh"]` All / Add on dip / Sell on dip / Add on rally / Sell on rally | click | Keeps only broker-sides whose dominant behaviour equals the choice. Rows: 43 / 43 / 37 / 41 / 33. If the selected stock leaves the table, the first row becomes selected | `F.beh` | `netLots`, `avgPrice`, `close` | 1381–1382 | seen |
| BP-I11 | Investor | `.seg[data-f="typ"]` All / Domestic / Foreign | click | Keeps broker-sides with `investorType` D or F | `F.typ` | `activity.investorType` | 1346 | seen |
| BP-I12 | Client | `.seg[data-f="cls"]` All / Institution / Individual | click | Keeps broker-sides with `clientType` I or R (null never matches I or R) | `F.cls` | `activity.clientType` | 1347 | seen |
| BP-I13 | Broker | `.pkb[data-pk="brk"]` ("All brokers") | click | Opens picker `.pk` (dialog, 520 px): search box (focused; matches code or "Domestic/Foreign"), "Select all" / "Select all shown" checkbox with count, list of 50 broker-sides (code tag coloured by side), right pane "Added brokers · n" with × per item and Clear, footer Cancel / "Apply · n" ("Apply · all" when none). Apply → `F.brk`, render; button text "AK-F, YP-F" (≤2) or "n brokers", class `chg`. Cancel, Escape (focus back to the button) and outside click discard the draft. Filter text in card subtitles changes ("… · AK-F, YP-F"). Rows with 2 brokers: 27 | `F.brk` (keys `CODE-D/F`) | `activity.broker+investorType` | 1442–1474, 1488–1493 | seen (`02_broker_picker.png`, `02_broker_filter_applied.png`) |
| BP-I14 | Ticker | `.pkb[data-pk="tk"]` ("All tickers") | click | Same picker for tickers, plus sector chips with counts ("All sectors 43", "Basic Mat. 9", … 11 chips); search matches ticker or company name inside the chosen sector. Apply → `F.tk`; button "6 tickers" | `F.tk` | `stocks.ticker/name/sector` | 1442–1474 | seen (`02_ticker_picker_energy.png`) |
| BP-I15 | Accumulation | `.seg[data-f="acc"]` Any / Net buy ≥ 6% / Bought on weakness / Steady buying (each with a `title`) | click | Keeps stocks passing the test (formulas §3, F-11). Rows: 43 / 33 / 21 / 23. Stocks with no or gapped `tradedValue` never pass the first three | `F.acc` | `tradedValue`, `close`, `netLots`, `avgPrice` | 1351, 1413 | seen |
| BP-I16 | Filter bar | `#rst` "Reset filters" | click | Shown only when any filter other than Period differs from default (1428). Resets every filter but keeps the period | `F` | – | 1494 | seen |
| BP-I17 | Filter bar | any segment group | – | A group whose value differs from default gets class `chg` (visual marker) | – | – | 1426 | seen |

### 2.3 Collapse ribbons

| ID | Area | Element | Action | Effect | State | Code | Ev. |
|---|---|---|---|---|---|---|---|
| BP-I18 | Charts row | `.crl[data-c="charts"]` (vertical ribbon "Charts 3") | click | Hides the three cards; ribbon reads "3 cards hidden · click to show"; charts are not drawn. Click again restores | `COLL.charts` | 2393–2396, 2411–2412 | seen (`03_charts_collapsed.png`) |
| BP-I19 | Stocks row | `.crl[data-c="stocks"]` ("Stocks 43") | click | Hides the table and side panel ("43 stocks hidden · click to show") | `COLL.stocks` | 2411, 2418 | seen (`03_both_collapsed.png`) |

### 2.4 Stock table `#mt` and side panel

| ID | Area | Element | Action | Effect | State | Data | Code | Ev. |
|---|---|---|---|---|---|---|---|---|
| BP-I20 | Table | `#mt th.sort[data-k]` (t, ss, last, chg, netL, netF, corr, gCost, gDist, unr, uw) | click | Sorts all rows; ▲/▼ on the active header. First click: text columns (Ticker, Sector) ascending; Unrealized P&L ascending (largest loss first) in All/Underwater mode; every other column descending; clicking the active column reverses. Default (no click): Unrealized P&L, ascending in All/Underwater, descending in In profit. Missing values sort as: Net ÷ value 0, Corr. −9, Avg cost 0, Close vs cost +9; Underwater sorts by nUW/held. No keyboard access (no tabindex) | `SORT {k,dir}` | figures §3 | 1702–1703, 2421 | seen |
| BP-I21 | Table | `#mt tbody tr[data-t]` (any cell but the chevron) | click | `SEL` = ticker, `render(true)`: row gets `.on`, side panel, "Close and avg cost" card and "Who holds" card switch to the stock, the stock's dot in the scatter becomes the dark selected dot (r 5) and is always labelled; inventory selection and hidden legend items are cleared (2415). Page scroll position kept | `SEL` | – | 2422, 2415 | seen (`03_row_click_BBCA.png`) |
| BP-I22 | Table | row hover | hover | CSS row highlight; chevron icon darkens | – | – | CSS | seen |
| BP-I23 | Table | `td.chv` (chevron, title "Open X detail") | click | Opens the full-page stock window for that ticker (BP-I62). `SEL` is **not** changed (side panel keeps the previous stock) | `FW` | – | 2422 | seen |
| BP-I24 | Table | empty state row: "No stocks match these filters. Reset filters" (`#rst2`) | click link | `resetF()` with no keep: every filter **and the period** back to default (3M) | `F` | – | 1706, 2423 | seen (`02_empty_state.png`) |
| BP-I25 | Table | – | – | There is no search box on the main table (`F.q` exists in `DEF` but nothing sets it). Search exists only in pickers and windows | – | – | 1325 | code |
| BP-I26 | Side panel | `#openD` "Open X detail" | click | Opens the stock window for `SEL` | `FW` | – | 2424 | seen |
| BP-I27 | Side panel | "Open in Terminal" button | click | Nothing (no handler) | – | – | 1974 | seen |
| BP-I28 | Side panel | whole panel | – | Read-only; `aria-live="polite"`. Narrow variant (`PW<256`) shrinks the hero and sparkline | – | §3 F-30…F-36 | 1955–1976 | seen |

### 2.5 Scatter card "Depth vs size" / "Gain vs size" (`#sc`, `drawScatter` 1511–1632)

| ID | Element | Action | Effect | State | Code | Ev. |
|---|---|---|---|---|---|---|
| BP-I29 | plot area | hover | Two dashed crosshair lines; chips on the Y axis ("Rp 4.04B") and X axis ("−12.9%") at the tick-label anchors; tick labels under a chip hidden (2 seen). Cursor `crosshair` (full) / `grab` (zoomed) | – | 1593–1600, `axHover` 1726 | seen (`04_scatter_hover.png`) |
| BP-I30 | dot (≤ 14 px) | hover | Tooltip: company name, ticker, "Underwater loss"/"Paper gain", "Avg depth"/"Avg gain" (1 dp), "Broker-sides" n; cursor `pointer` | – | 1597–1600 | seen (`04_scatter_dot_tip.png`) |
| BP-I31 | left of plot / below plot | hover | Cursor `ns-resize` (Y zone) / `ew-resize` (X zone); crosshair hidden | – | 1592–1594 | seen |
| BP-I32 | anywhere over the chart | wheel | Zooms both axes around the pointer (up ×0.84, down ×1.18; span 3–100 %; 8 ms throttle); page never scrolls. Reset zoom appears; note "11 of 38 stocks in view"; labels that do not fit are ringed and counted ("1 label hidden (ringed)") | `ZST.sc {key,x0,x1,y0,y1}` | 1606–1612 | seen (`04_scatter_zoomed.png`) |
| BP-I33 | plot, zoomed | drag | Pans both axes (3 px threshold, cursor `grabbing`, pointer capture); release does not click. At full view a drag does not pan (but see D-04) | `ZST` | 1613–1626 | seen |
| BP-I34 | Y zone / X zone | drag | Y: drag up stretches (span × e^(dy/120)) around the window middle; X: drag right stretches (× e^(−dx/120)). Ticks rebuilt (e.g. "−8%", "−6%") | `ZST` | 1620–1623 | seen |
| BP-I35 | Y zone / X zone | double-click | Resets that axis only | `ZST` | 1629 | seen |
| BP-I36 | `#scReset` "Reset zoom" (abs. top 13 px right 16 px) | click | Full window on both axes; button hides | `ZST` | 1628 | seen |
| BP-I37 | dot | click | `SEL` = ticker, page re-renders, zoom window kept (same key) | `SEL` | 1627 | seen |
| BP-I38 | expand icon `.fwx[data-fw="depth"]` | click | Opens the "Depth vs size" window (BP-I61) | `FW` | 2390 | seen |

The zoom window resets when the set of plotted stocks, the mode or the full range changes (key, 1522–1523).

### 2.6 Card "Close and avg cost" (`#trap`, `renderTrap` 1805–1854)

| ID | Element | Action | Effect | State | Data | Code | Ev. |
|---|---|---|---|---|---|---|---|
| BP-I39 | `.fwx[data-fw="trap"]` | click | Opens the "Close and avg cost" window (BP-I59) | `FW` | – | 2390 | seen |
| BP-I40 | list row `.lr[data-k]` (or a collapsed group row) | hover | Row `.on`; its cost line turns navy 2 px, other lines fade to α .2; price label on the left axis in the side colour (Domestic purple, Foreign red) and a tag with the broker code at the line's right end; its grey connector darkens, others fade. Leave restores | – | `activity`, `close` | 1845–1848, `lwChart.show` 2126 | seen (`05_trap_row_hover.png`) |
| BP-I41 | `.lr` | click (no modifier) | Pins / unpins this broker for this stock: yellow highlighter under the line, tag stays, row `.pin`; a pinned line is kept inside the price autoscale. Pins are per ticker and survive switching stocks (seen: GR-F pin back on MDKA after visiting NCKL). Shared with the stock window and the cost window | `PINS.b` (Map ticker → Set) | – | 1849–1852, 2301–2305 | seen (`05_trap_pinned.png`) |
| BP-I42 | header `[data-s]` Broker / Behaviour / Lots / % / Avg | click, Enter, Space | Sorts the visible rows (text keys ascending first, numbers descending first; again reverses). Default Avg ▼ | `TSORT` | – | 1802, 1817, 1742 | seen |
| BP-I43 | chart (Lightweight, small card) | wheel / drag / price-axis drag | Library zoom / pan; Reset zoom button appears; the view is stored per ticker+period (`LWZ['MDKA:p:s']`) only when it differs from the default, and survives re-renders while the period is the same | `LWZ` | – | 2098–2104 | seen |
| BP-I44 | chart | Shift + wheel | Pans along time by max(1, 8 % of span) bars (caught before the library) | `LWZ` | – | 2102 | seen |
| BP-I45 | chart `.lw-rs` "Reset zoom" | click | Default view (last 63 sessions of the period + 5 bars right offset), price autoscale on, stored view deleted | `LWZ` | – | 2104 | seen |
| BP-I46 | chart | click | Nothing in the card (no `onPick`); pins unchanged | – | – | 2160 | seen |
| BP-I47 | `.lr` | Ctrl/⌘-click | Toggles the broker in the group selection; row `.gsel`; group bar appears (BP-I86). Does not pin. Shift-click does nothing | `GSEL` | – | 2246, 1852 | seen |
| BP-I48 | `.lr` / `.lgh` | right-click | Context menu (BP-I85) | – | – | 2247, 2244 | seen |
| BP-I49 | group row `.lgh` (user groups only in the card) | click body / click ▸ | Body: pin/unpin the group's lots-weighted average line (dashed 2 px, group colour, tag with the group name). ▸: collapse/expand; a collapsed group is one row and one thick line at the group average, freeing rows for more holders (budget of 8 row heights) | `PINS.g`, `GCOL 'trap:cN'` | – | 1814–1820, 2244 | seen (`05_group_collapsed.png`) |

### 2.7 Card "Who holds the inventory" (`#invc`, `invChart` 1870–1913, `renderInv` 1914–1942)

| ID | Element | Action | Effect | State | Data | Code | Ev. |
|---|---|---|---|---|---|---|---|
| BP-I50 | `.fwx[data-fw="inv"]` | click | Opens the inventory window (BP-I60) | `FW` | – | 2390 | seen |
| BP-I51 | plot | hover | Crosshair + three chips (lots "775K", close "1,031", date "13 Nov"); tooltip listing each visible layer's lots at that session ("GR-F 952K … Other 21 4.9M"), placed left/right of the pointer and below Reset zoom when visible. Cursor `pointer` over a top-4 layer. Tooltip hidden while a broker is selected or when every layer is hidden | – | `netLots`, `avgPrice`, `close` | 1904–1910 | seen (`06_inv_hover.png`) |
| BP-I52 | layer | click | Selects that broker: its layer opacity .9, others .12, "Other" .4; list row `.on`; class `tz-picked`. Click the same layer or empty plot → clear. A selected broker outside the top 4 replaces the 4th layer | `INVSEL` | – | 1861–1867, 1911 | seen (`06_inv_layer_selected.png`) |
| BP-I53 | legend `.lgt[data-lk]` (4 brokers, Other, Close) | click | Toggles that layer (`aria-pressed`); a hidden layer is drawn as zero; hiding Close removes the right-axis ticks, its title and its chip. Cleared when another stock is selected | `INVHIDE` | – | 1922–1923, 1941, 2415 | seen (`06_inv_legend_off.png`) |
| BP-I54 | list row `.ilr` | click, Enter | Toggles the selected broker (same as a layer click) | `INVSEL` | – | 1939 | seen |
| BP-I55 | list headers Broker / Lots held / Share / Avg cost / Close vs cost | click, Enter, Space | Sort (`ISORT`, default Lots ▼). Share sorts identically to Lots | `ISORT` | – | 1857–1859, 1940 | seen |
| BP-I56 | plot / axis zones | wheel; Shift+wheel; drag; axis drag; double-click axis; Reset zoom | Wheel inside a zone zooms dates only at the pointer (×0.84/×1.18; min 4 sessions); Shift+wheel or sideways swipe pans 8 % of span; drag (zoomed) pans dates and both Y axes; left/right axis drag stretches that axis (min 4 price units on the right); bottom drag stretches dates; double-click resets one axis; Reset zoom (top-right of plot) resets all. Outside the zones the wheel scrolls the page (seen: scrollY 0 → 200) | `TZ.inv` (keyed on ticker, period, ranges, hidden items) | – | `tzBind` 1755–1790 | seen (`06_inv_zoomed.png`) |

### 2.8 Floating windows (common shell `fwOpen` 1986–2000)

| ID | Element | Action | Effect | State | Code | Ev. |
|---|---|---|---|---|---|---|
| BP-I57 | `.fw` shell | open / ×, backdrop click, Escape, header drag | Opens centred (1240×780 at 1440×900), focus on the dialog; × (`.fw-x`), a click on the backdrop and Escape close it. Dragging the header moves it (clamped so 80 px stay visible); not for the full-page stock window. Opening a window deletes every stored large-view chart zoom (card zooms `…:s` kept). Window resize re-fits the full-page window and re-renders after 120 ms | `FW` | 1985–2000, 2389, 2458 | seen |
| BP-I58 | window tables `table.fw-tb` | th click / Enter; search input | Sort (text columns ascending first, numbers descending first, again reverses; per-table state). Search filters rows as you type, hides group rows with no visible member, shows "No broker/stock matches “q”"; the query survives a re-sort | `FWS[table]` | 2007–2023 | seen |
| BP-I59 | "Close and avg cost · X" window | open via BP-I39 | Left: Lightweight chart, whole history (grey outside the period), no lots pane, no markers, legend "date · Group net". Right: "Broker-sides in X" table (`posCols`) grouped Underwater / In profit, default sort Potential unrealized ▲. Row hover → line highlight + tag; row click → pin (two-way with chart, shared `PINS`); group row body → pin the status-group average line ("Underwater" tag); ▸ collapses; click a cost line in the chart → pin. Footer "How to read." | `FWS.trap`, `PINS`, `GCOL` | 2313–2320 | seen (`07_trap_window_pinned.png`) |
| BP-I60 | "Who holds the inventory · X" window | open via BP-I50 | Larger inventory chart (legend shown but not clickable; card's hidden layers not applied), own zoom (`TZ.fwinv`). Table "Lots held per session": Session, Total, the 4 top brokers, Other N, Close (63 rows, default Session ▼). Row hover marks that session on the chart (solid line + date chip); click a broker column cell → select that broker (shared with the card, column header highlighted, subtitle "… · GR-F selected") | `INVSEL`, `FWS.inv`, `TZ.fwinv` | 2322–2332 | seen (`07_inv_window_selected.png`) |
| BP-I61 | "Depth vs size" window | open via BP-I38 | Scatter with both quadrant plates above the plot ("DEEP AND LARGE" red outline, "SHALLOW AND LARGE"), own zoom (`ZST.scW`, card zoom unaffected). Table "Stocks with underwater brokers": #, Ticker · name, Sector, Depth, Loss, Underwater; search "Search ticker or name" (matches ticker, name, sector); row click or dot click → `SEL` (window stays open, main table follows); mode switches to "Gain vs size" when Show = In profit | `ZST.scW`, `FWS.depth`, `SEL` | 2334–2341 | seen (`07_depth_window*.png`) |

### 2.9 Full-page stock window (`FWDRAW.stock` 2343–2387, chart `lwChart` 2042–2166)

| ID | Element | Action | Effect | State | Data | Code | Ev. |
|---|---|---|---|---|---|---|---|
| BP-I62 | open paths | chevron (BP-I23), `#openD` (BP-I26), URL `#/stock/TICKER` | Opens full page (no drag). The hash route works at boot and on `hashchange` in fixture mode; it sets `SEL`, opens the window and replaces the hash with `#/`. Lower-case or unknown tickers are ignored (hash left as typed) | `FW`, `SEL` | – | 2453–2457, 2529 | seen (`03_boot_route_BMRI.png`) |
| BP-I63 | toolbar "Stock" `.fw-tj` | click | Ticker switcher popover (search ticker/company, 11 sector chips, current ticker marked, focus in search); pick → window redraws for that stock and `SEL` changes (main table follows). Escape closes it only | `FW.arg`, `SEL` | – | 1476–1487, 2349 | seen (`08b_tick_jump.png`) |
| BP-I64 | toolbar "Broker" `.pkb[data-pk="brk"]` | click | The page's broker picker (BP-I13); Apply changes the page and the window ("Broker and period are the page filters") | `F.brk` | – | 2348–2349 | seen |
| BP-I65 | toolbar "Calculation period" | hover | Read-only: preset name or "Custom", first – last date, "63 sessions"; title explains how to change it | – | – | 2348 | seen |
| BP-I66 | `.lwt[data-k="runs"]` "Big-day arrows" (default off) | click | Toggles one arrow per run of consecutive big group-net days of the same sign, placed on the run's biggest day, label "total lots · n days"; redraws window | `LWMK.runs` | `netLots` | 2079, 2359–2361 | seen |
| BP-I67 | `.lwt[data-k="cum"]` "Cumulative net" (default on) | click | Toggles the cumulative group-net line (own scale) in the lots pane, the "— cumulative (own scale)" pane title and the "Cumulative" part of the legend | `LWMK.cum` | `netLots` | 2088–2090, 2106 | seen |
| BP-I68 | `.lwt[data-k="cost"]` "Cost lines" (default off) | click | Shows every holder's dashed cost line (underwater grey, in profit green). Hovered, pinned and group-member lines are drawn even when off | `LWMK.cost` | `netLots`, `avgPrice`, `close` | 2069, 2130 | seen (`08_stock_costline_pinned.png`) |
| BP-I69 | chart | hover | Library crosshair with axis labels; legend top-left "27 Nov · Group net +66K · Cumulative +6.4M" follows it; over grey history "27 Jul · outside the period"; with no crosshair it shows the last day | – | – | 2106–2108 | seen (`08_stock_crosshair.png`) |
| BP-I70 | chart | wheel, drag, price-axis drag, Shift+wheel, Reset zoom | Library zoom/pan; Shift+wheel pans 8 % (min 1 bar), also into the grey history; Reset zoom returns to the last 63 sessions of the period + 3 bars and re-enables autoscale. View stored under `LWZ[ticker]` only while changed and only while the window stays open | `LWZ` | – | 2098–2104 | seen (`08_stock_history_grey.png`) |
| BP-I71 | lots pane bar | click | Selects that day: bar painted in text colour, matrix column highlighted if within the last 10, popover (340 px) above the lots pane beside the bar: date, "Group net buy/sell ±x lots · close y", top 5 net buyers and sellers with "@ price", hint "Ctrl/⌘-click more bars to add days · Shift-click for a range", ×. Clicking the same single day again (≥ 0.5 s later) clears it | `FWBAR {t, d:[ISO dates]}` | `netLots`, `avgPrice`, `close` | 2142–2160, 2363 | seen (`08_stock_bar_detail.png`) |
| BP-I72 | lots pane bar | Ctrl/⌘-click | Adds or removes that day (title "2 days · 24 Nov, 27 Nov"; footer "Lots summed over the days; price = lots-weighted average of those days"). A second click within ~0.5 s is dropped (library double-click; see D-03) | `FWBAR` | – | 2154, 2159 | seen (`08_stock_bar_detail_2days.png`) |
| BP-I73 | lots pane bar | Shift-click | Adds every day between the last clicked day and this one ("5 days · 18 Nov … 24 Nov") | `FWBAR` | – | 2155 | seen |
| BP-I74 | popover `.bd-x` × | click | Clears the selected days and the popover. Clicks inside the popover do not reach the chart | `FWBAR` | – | 2152, 2158 | seen |
| BP-I75 | chart, a visible cost line | click | Pins / unpins that broker (or group line), row scrolled into view and `.on`; click on empty chart space changes nothing | `PINS` | – | 2160, 2308–2310 | seen |
| BP-I76 | "Broker P&L in X" table (`stockL`) | hover row | Highlights the broker's cost line (tag + axis label) and marks the row in both tables (`.fw-hv`) | – | – | 2369–2370 | seen (`08b_hover_broker_row.png`) |
| BP-I77 | `stockL` | click row; click group row; ▸; th; search "Search broker"; ▾ (`.fw-cx`) | Row: pin/unpin (shared with the card). Group row body: pin the status-group average line ("In profit" tag); ▸: collapse that group in this table only. th: sort (default Avg cost ▼). Search matches broker key and behaviour ("dip" → 22 rows). ▾: collapse the table to its title; the other table takes the height and the divider hides | `PINS`, `GCOL 'stockL:id'`, `FWS.stockL`, `FWSEC.L` | – | 2356, 2370, 2380–2382 | seen (`08b_group_pinned.png`, `08b_collapse_L.png`) |
| BP-I78 | "Brokers × last 10 sessions" (`stockM`) | hover date header | Puts the chart crosshair on that session (legend updates) and highlights the column | – | `netLots`, `avgPrice` | 2180 | seen |
| BP-I79 | `stockM` | hover cell | Card beside the cell: "GR-F · 25 Nov · Lots held +60K · Net traded +60K @ 1,115 · Close 1,120"; crosshair on that session; column highlighted | – | `netLots`, `avgPrice`, `close` | 2175–2182 | seen (`08b_matrix_cell_hover.png`) |
| BP-I80 | `stockM` | click / Ctrl-click / Shift-click cell | Same as clicking / Ctrl / Shift on that session's bar (opens or extends the day popover); Ctrl-click does **not** add the broker to the group selection | `FWBAR` | – | 2183, 2246 | seen (`08b_matrix_selected_days.png`) |
| BP-I81 | `stockM` | hover row; click row; group row click; th; search; ▾ | Row hover highlights the cost line (both tables). Row click: nothing. Group row click: collapse (no pin). Sort per column (default Lots ▼). Search. ▾ collapses the matrix (`FWSEC.M`) | `GCOL 'stockM:id'`, `FWS.stockM`, `FWSEC.M` | – | 2357, 2370 | seen |
| BP-I82 | horizontal divider `.fw-split` | drag; double-click; ↑/↓ | Shares the height between the two tables (15–85 %); double-click 50/50; arrow keys ±5 %. Kept across redraws | `FWSPLIT` | – | 2374–2378 | seen |
| BP-I83 | vertical divider `.fw-vsplit` (left edge of the table column) | drag; double-click; ←/→ | Table column width between 420 px and (width − 420 px); the chart redraws after release; double-click → 695 px; ← widens by 40, → narrows by 40 | `FWCOL` | – | 2383–2386 | seen (`08b_vsplit_dragged.png`) |

### 2.10 Alt+B period picker

| ID | Element | Action | Effect | State | Code | Ev. |
|---|---|---|---|---|---|---|
| BP-I84 | any price chart (`[data-rs]`: card, cost window, stock window) | Alt+B | Starts on the chart under the pointer, else on the open window's chart, else on the first visible chart; ignored with Ctrl/⌘ or while focus is in an input. An overlay covers the plot (price axis excluded); a dark toast "Drag, or click the first and the last day" + Cancel. Hover shows a date line with a "d Mon yyyy" tag; drag (or click first, click last) draws a band and reads "12 Oct 2026 – 2 Nov 2026" (after the first click "… · click the last day"). Result → custom period (BP-I08 rules), page and window update. Escape, Cancel and a click outside close without change; Escape does not close the window behind it. **The date read is offset, see D-01** | `F.per`, `F.cus` | 2263–2290, 2111–2112 | seen (`08_altb_overlay.png`, `08_altb_dragging.png`, `08_altb_on_card.png`) |

### 2.11 User groups

| ID | Element | Action | Effect | State | Code | Ev. |
|---|---|---|---|---|---|---|
| BP-I85 | broker row (card list, cost window table, Broker P&L, matrix) | right-click | Menu `.bgm` at the pointer. On a broker: "Group n brokers" (n ≥ 2), "Remove X from “name”" (if in a user group), "Clear selection (n)", hint "Ctrl/⌘-click more brokers to group them" (n < 2). Right-clicking a broker that is not selected replaces the selection with it (bar appears). On a group header: "Rename group", "Ungroup “name”" (user groups), "Collapse/Expand group". Escape or outside click closes | `GSEL` | 2223–2241 | seen (`05_context_menu_row.png`) |
| BP-I86 | `#bgbar` (bottom centre; above windows) | Group / Clear | "n broker(s) selected"; Group disabled below 2 ("Select at least 2 brokers"); Clear empties the selection | `GSEL` | 2211–2215 | seen (`08b_group_bar_over_window.png`) |
| BP-I87 | Group (bar or menu) | click | New group `cN` named "Group N" holding the selected broker-sides (removed from any other group), pinned on every stock, selection cleared, rename box opens at the bar | `BG.custom`, `PINS.g` | 2216 | seen (`05_group_rename_box.png`) |
| BP-I88 | rename box `.bgm input` (max 24) | Enter / Escape | Enter saves (empty keeps the old name) and re-renders; Escape cancels | `BG.custom[].name` | 2217–2220 | seen |
| BP-I89 | menu "Ungroup" / "Remove X from …" | click | Deletes the group (members return to Underwater / In profit) / removes one member (group deleted when empty). The group pin disappears with the group | `BG`, `PINS.g` | 2235–2236, 2303 | seen |
| BP-I90 | group appearance | – | User groups are listed first, then Underwater, In profit; broker-sides with no lots left are not listed in grouped tables. Colour is fixed: user groups navy, Underwater red, In profit green; there is no colour control. User groups apply to every stock (keys are broker-sides) | – | 2197–2208, 2295 | seen (`05_group_created.png`, `08b_group_in_window.png`) |

### 2.12 Keyboard and global behaviour

| ID | Key / event | Effect | Code | Ev. |
|---|---|---|---|---|
| BP-I91 | Escape | First match wins: Alt+B overlay (capture) → menu / custom-date popover / rename box (capture) → open picker or ticker switcher (closes it, focus to its button) → open window (closes it). The day popover has no Escape of its own (Escape closes the window) | 2266, 2241, 1473, 1486, 2389 | seen |
| BP-I92 | Alt+B | BP-I84 | 2265 | seen |
| BP-I93 | Enter / Space | Sorts card-list headers; Enter sorts window table headers and selects an inventory list row; Enter confirms a rename | 1742, 2019, 1939, 2220 | seen |
| BP-I94 | ↑ ↓ / ← → | Move the horizontal / vertical divider when focused | 2378, 2386 | seen |
| BP-I95 | document click | Closes pickers, menus and the Alt+B overlay; a click on any `.fwx` opens its window | 1489, 2241, 2290, 2390 | seen |
| BP-I96 | window resize; web-font load | Re-render (120 ms debounce); full-page window re-sized; after fonts load the page re-renders to re-measure columns | 2458, 2531 | code + seen |

### 2.13 Empty and edge states reached

| State | How reached | What shows | Ev. |
|---|---|---|---|
| No stocks match | Show In profit + Sell on rally + Foreign + Individual + Net buy ≥ 6% (6M) | Table row "No stocks match these filters. Reset filters"; cost card "No stock selected"; inventory card heading only, no message; scatter "No positions match these filters."; side panel "No stock selected · Pick a row in the table."; Stocks ribbon count 0 | seen (`02_empty_state.png`) |
| Holder list empty for a stock | broker filter leaving no holders | cards: "No broker-side holds stock from this period with these filters." (1811, 1919) | code |
| Stock window, no positions under filters | broker filter KZ-D on TLKM | Window still draws the chart with "Group net 0 · Cumulative 0" and empty tables; "No positions with these filters" appears only when the stock is skipped for missing prices (2344) | seen (`08b_window_no_positions.png`) |
| Short history | payload with 40 sessions | Period cut to 39 sessions, pill "1 data note" (title "Only 39 sessions of history: the period is cut to them") | seen |
| Close only, no traded value, external source | payload without open/high/low/tradedValue, `meta.source:'external'` | Pill "External data"; card chart draws a close line (`lw-closeonly`); Net ÷ value and Corr. show "—" | seen (`09_close_only_no_tv.png`) |
| Invalid payload with data on screen | `EdgeBrokerPnl.load({schemaVersion:'2.0'…})` | Banner, previous data kept (BP-I05) | seen |
| External mode | `?data=external` | "Waiting for data"; failing provider → error card + Retry; pending provider → "Loading data…" skeleton; fixture generator never called (0 calls) | seen |

---

## 3. Computed figures

Core: `compute(detailT)` (1352–1420), memoised per data version + selected ticker + filters (`MEMO`, max 9 entries). Period: `perRange()` (1184) gives `s0` (first session, ≥ 1) and `E` (one past the last); `W = E − s0`. Lots are in lots; Rp values multiply by 100 shares per lot. "Group" = the broker-sides left by the filters.

### 3.1 Per broker-side (inside `compute`, 1365–1397)

| # | Figure | Formula as the code does it | Lines |
|---|---|---|---|
| F-01 | Lots held `inv`, avg cost `avg` | Walk sessions s0…E−1 starting at 0 (no opening inventory). Buy (n > 0): `avg = (avg·inv + px·n)/(inv+n)`, `inv += n`. Sell (n < 0): `m = min(−n, inv)`, `inv −= m`; when inv reaches 0, avg = 0. Sells beyond holdings are ignored | 1371–1372 |
| F-02 | Potential realized `real` | Σ over sells of `m·(px − avg)·100` | 1372 |
| F-03 | Buy / sell lots and averages | `buyL`, `buyV=Σn·px`, `sellL`, `sellV`; `buyAvg=buyV/buyL`, `sellAvg=sellV/sellL` | 1371–1372, 1384 |
| F-04 | Behaviour `beh` | Value `abs(n)·px·100` bucketed by direction × day type (up day = close ≥ previous close): dip buy `bD`, dip sell `sD`, rally buy `bU`, rally sell `sU`; label = largest bucket (ties: dipadd, dipsell, rallyadd, rallysell order). Sides with no buys and no sells in the period are skipped | 1374, 1378–1381 |
| F-05 | Status `st` | `uw` if inv > 0 and last close < avg; `pf` if inv > 0 and last ≥ avg; else `flat` | 1379 |
| F-06 | Potential unrealized `unreal`; `%` | `inv·100·(last − avg)`; `pct = last/avg − 1` (NaN when inv = 0) | 1383, 1385 |
| F-07 | Lots held per session `invS` | inv after each session (only for the selected ticker) | 1376 |
| F-08 | Daily net value `gnet` | `n·px·100` per session | 1373 |

### 3.2 Per stock (aggregate `agg`)

| # | Figure (where shown) | Formula | Lines |
|---|---|---|---|
| F-09 | Close (table "Close <date>", side panel, card headers) | `last = close[E−1]` | 1360, 1692 |
| F-10 | Price change (table "Price <period>", headers) | `last / close[s0−1] − 1` (close of the session before the period) | 1362 |
| F-11 | Accumulation filter | net: `netF ≥ 0.06`; weak: `chg < 0 && netF ≥ 0.03`; steady: `netF > 0 && upShare ≥ 0.60` | 1351, 1413 |
| F-12 | Group net lots (table) | Σ(buyL − sellL) over status-matching sides | 1395, 1694 |
| F-13 | Net ÷ value (table) | `netV / Σ tradedValue[s0..E−1]`, `netV = Σ gnet`; NaN ("—") if tradedValue is absent, negative/missing on any session, or sums to 0 | 1400 |
| F-14 | Corr. (table) | Pearson correlation of daily return `close[d]/close[d−1]−1` with `gd[d]/tradedValue[d]` over sessions with tradedValue > 0; NaN unless ≥ 20 such sessions and both variances > 0 | 1402–1403 |
| F-15 | Avg cost (table) | `gCost = Σ inv·avg / Σ inv` over holding, status-matching sides | 1395, 1401 |
| F-16 | Close vs cost (table, with red/green cell tint `min(1, abs(x)/0.3)·14 %`) | `last / gCost − 1` | 1401, 1698 |
| F-17 | Unrealized P&L (table) | `unr = Σ unreal` over holding, status-matching sides; "—" when nobody holds | 1395, 1699 |
| F-18 | Underwater (table "x of y" + red bar) | `nUW` of `held = nUW + nPF` (status counts are over all filter-matching sides, regardless of Show); bar width nUW/held | 1391–1398, 1700 |
| F-19 | Underwater loss / paper gain (`val`) | uw mode: `uwLoss = Σ unreal` of underwater sides; pf mode: `pfGain = Σ unreal` of in-profit sides | 1391–1394, 1408 |
| F-20 | Depth / gain % (`dpt`) | `depth = uwLoss / uwCost` (uwCost = Σ inv·100·avg of underwater sides); `gainPct = pfGain / pfCost` | 1404–1405, 1410 |
| F-21 | Nearest cost (side panel) | `nearest = min avg` over underwater sides; shown with `nearest/last − 1` | 1391, 1406 |
| F-22 | Domestic / foreign split `vD`, `vF` | loss (or gain) of D and F sides separately | 1392, 1394, 1411 |
| F-23 | `upShare` | share of period sessions with Σ gnet > 0 | 1399 |
| F-24 | Stock shown | `(Show=All ? held > 0 : n > 0)` and ticker filter and accumulation test | 1414 |
| F-25 | `series` (per session count of positions underwater or in profit) | used only by the unused KPI sparkline | 1386–1388 |

### 3.3 Other components

| # | Figure | Where | Function (lines) | Formula |
|---|---|---|---|---|
| F-26 | Scatter point | Depth/Gain vs size card and window | `drawScatter` 1514–1518 | stocks with `n > 0`, finite `dpt`, `val ≠ 0`; x = `dpt·100`; y = `log10(abs(val))`; full window x `[min·1.08, 0]` (uw) or `[0, max·1.08]` (pf), y `[max(floor(min), ceil(max)−4), ceil(max)]`, ≥ 2 decades |
| F-27 | Scatter medians | dashed lines | 1524 | value at index `floor(n/2)` of the sorted x (and y) of all plotted points |
| F-28 | Dot shade | scatter | 1549 | red mix `25 + 70·(dpt / min dpt)` % (uw); grey in pf |
| F-29 | Scatter tooltip | dot hover | 1599 | name, ticker, `val`, `dpt` (1 dp), `n` |
| F-30 | Side panel "Loss" hero | side panel | `sidePanel` 1963 | `uwLoss` (always, also in In profit mode; D-05) |
| F-31 | Loss sparkline | side panel | `lossSpark` 1949–1954 | per session Σ over the stock's listed sides with inv > 0 and close < avg of `inv·100·(close − avg)` (inventory walk repeated) |
| F-32 | Underwater / Depth | side panel | 1964–1965 | `nUW of held`; `depth` |
| F-33 | Behaviour tiles | side panel | 1958, 1970 | per behaviour: count of holding sides with that dominant behaviour, and how many of them are underwater |
| F-34 | Top net buyer / seller | side panel | `topTile` 1945–1947 | net = `buyL − sellL` per side; buyer = largest positive net with `buyAvg`; seller = most negative with `sellAvg` |
| F-35 | Card list rows | cost card | `renderTrap` 1809, 1815 | holding sides sorted by `abs(unreal)`, top 8, cut further until rows fit 8 row heights (group rows 28 px) |
| F-36 | Group row (lots, avg, %, unrealized, realized) | cost card, windows | `bgAgg` 2206 | `inv = Σ inv` (holders); `avg = Σ inv·avg / inv`; `pct = last/avg − 1` (last recovered as `avg₀·(1+pct₀)`); `unreal = Σ`, `real = Σ` |
| F-37 | Cost line start | all price charts | `costCross` 1796 | last (fractional) session where the close crossed or touched the cost; if never, the session where it came closest; line drawn from there to the last day |
| F-38 | Group average line | price charts | `grpLine` 2296 | `bgAgg` avg over member sides with inv > 0, from `costCross` |
| F-39 | Inventory layers | inventory card/window | `invSplit` 1861, `invChart` 1871–1874 | top 4 holders by inv (selected broker forced in), "Other" = Σ rest; each layer `max(0, invS[i])`; Y full range `niceR(0, max stack)`, right axis `niceR(min close, max close)` |
| F-40 | Inventory list | card | `renderInv` 1920, 1927 | Lots held `inv`; Share `inv / Σ inv` (0 dp); Avg cost; Close vs cost `pct` |
| F-41 | Inventory window table | window | 2326–2328 | per session: Total (Σ layers), each top broker, Other, Close |
| F-42 | Group net lots per session `gnl` | stock window histogram, legend, markers, popover | `lwChart` 2045 | Σ `netLots[d]` over the stock's sides listed in `r.positions` (filter- and status-matching) |
| F-43 | Big day | bar colour, arrows | 2046, 2085 | `abs(gnl) ≥ 0.25·max(abs(gnl))` in the period; bar α .85 (big) or .35 |
| F-44 | Cumulative net | lots pane line, legend | 2088 | running Σ gnl from the period's first session |
| F-45 | Big-day arrows (`runs`) | price pane | 2079 | consecutive big days of the same sign merged; arrow on the largest abs(gnl) day; label `fK(Σ) · k days` |
| F-46 | Day detail popover | stock window | `showDet` 2143–2151 | title date or "N days · …"; group net = Σ gnl over picked days; close (or first → last); per side `n = Σ netLots`, price = `Σ abs(net)·px / Σ abs(net)`; top 5 positive and top 5 negative n |
| F-47 | Matrix cell | Brokers × last 10 sessions | 2352–2355 | `invS[i] − invS[i−1]` for the last `min(10, W−1)` sessions; heat `min(1, abs(Δ)/max abs(Δ))·22 %`; group row = Σ of members; "Lots" = inv |
| F-48 | Matrix tooltip | cell hover | `stockMxWire` 2175–2176 | Lots held Δ; Net traded `netLots[d] @ avgPrice[d]`; Close `close[d]` |
| F-49 | Broker P&L table | stock window, cost window | `posCols` 2189–2191 | Behaviour, Lots `inv`, Avg cost, `%`, Potential unrealized `unreal`, Potential realized `real` |
| F-50 | Depth window rank `#` | depth window | 2337 | rank by `val` (ascending in uw, descending in pf) |
| F-51 | Footers / counts | cards, windows | 1837, 1932, 2316, 2356–2357 | "ROWS of held holders · nUW underwater"; "holders · Σ lots"; "x broker-sides · nUW underwater"; "held holders · nUW underwater"; matrix "· n holders" |
| F-52 | Header pills | header | `pills` 1423–1425 | as-of dates formatted `Wkd d Mon`; data notes count = warnings + (skipped ? 1 : 0) + (period cut ? 1 : 0) |
| F-53 | KPI tiles (not rendered) | – | `kpiHtml` 1670–1685 | Stocks underwater = rows with n > 0 "of 43"; loss Σval "on Σcost"; positions Σn / Σheld + sparkline of `series`; average depth Σval/Σcost; added on dips Σ `dipAddUW` by Σ `nDipAddUW`; foreign share vF/(vD+vF) |

Formatters: `fRp` (1163: T 2 dp, B/M 1 dp, else integer, signed), `fK` (1712: ≥10M → 0 dp M, ≥1M 1 dp, ≥10K 0 dp K, ≥1K 1 dp), `fPct` (1162: ±, 0 for |v| < 0.005 %), `fPx` (1160), minus sign U+2212; NaN prints "—".

---

## 4. Defects and oddities (not fixed)

| ID | Severity (auditor's view) | Finding | Evidence |
|---|---|---|---|
| D-01 | High (wrong result) | **Alt+B picks dates about 6 sessions later than the candles under the pointer.** `_rs.dAt` and `_rs.xOf` (2112) convert with `coordinateToLogical(cx − box.left)` / `box.left + logicalToCoordinate(..)` but the library's time coordinates start after the left price axis (58 px here); `_rs.rect` (2111) and `placeTags` (2117) do add the axis width. Effect: the drawn band sits under the candles the user drags over, but the label and the resulting custom period are shifted by axis width ÷ bar spacing. | Pointer on the 30 Oct candle (crosshair legend "30 Oct") reads "9 Nov 2026" in the overlay; dragging over the 2 Oct–23 Oct candles produced the custom period 12 Oct – 2 Nov (`s08a.json` altbHoverDate / altbResult; `shots/08_altb_dragging.png`) |
| D-02 | Low (visual) | Day-detail popover is placed without the price-axis width (2151 uses `x + G`, not `x + G + axis width`): for a bar in the left half it starts 46 px left of the bar and covers it; for the right half it sits ~70 px away instead of 12 px | bar at x 198 → popover x 152 (`08b_bar_left_popover.png`); bar 27 Nov at ~675 → popover right edge 605 |
| D-03 | Medium (known) | A second click on the lots pane within ~0.5 s is swallowed as a library double-click: quick Ctrl-clicks drop a day, and quickly clicking the same bar again does not clear it. The documented fix (`subscribeDblClick`) is not in the code | `s08a.json` barCtrlQuick / bar1again; handoff §2F |
| D-04 | Medium | Scatter: a press-drag-release at full view (no pan possible) is treated as a click at the release point and selects the nearest dot (SEL changed to MBMA). The `__noClick` guard is only set when a drag starts, and no drag starts at full view (1615) | `s04.json` dragAtFull |
| D-05 | Medium (labelling) | Side panel hero is always "Loss" = `uwLoss`, also when Show = In profit (sparkline is loss too); in-profit figures never reach the side panel | `s02.json` st_pf pvHero "Loss−Rp 245.3B"; 1963 |
| D-06 | Info | Dead code: `kpiHtml` (KPI tiles), `drawRank` (Top Movers), `drawLines`, `costLines`, `HL`, the `select[data-f]` binding (1492), `F.q`, the `TZ.trap` state set by `renderTrap` (1829, the card chart is Lightweight), marker modes `dots/top/band/rug` (never reachable from the UI). The feature inventory's "stock table search" does not exist on the main table | `grep` counts: each function referenced once (its definition) |
| D-07 | Low | "Open in Terminal" and the 8 other rail page buttons have no click handlers | 1974, 1123–1130 |
| D-08 | Low | Theme is not persisted and its tooltip/label stays "Dark theme" in dark mode; the button is unreachable while a window is open | 2459; `s03.json` theme |
| D-09 | Low | Route `#\/stock\/([A-Z]+)` (2454) rejects lower case and tickers with digits, dots or hyphens that the contract allows (`RX.ticker` 1246); the hash is replaced by `#/` and a closed window leaves no URL trace; handled only in fixture boot and on `hashchange` | `s03.json` routeLower / routeBad |
| D-10 | Low | Cost window subtitle says "30 broker-sides" but the grouped table lists 25: sides with no lots left (and their realized P&L) are hidden in every grouped table, and group-row realized totals omit them | `s07.json` trapTable vs 25 rows; 2205, 2316 |
| D-11 | Low (a11y) | Main table rows and headers are not focusable (no tabindex, no key handlers), unlike the card lists and window tables | `s03.json` rowTabIndex −1 |
| D-12 | Low | Empty states are uneven: the inventory card shows only its heading with no message when no stock is selected; the side panel says "Pick a row in the table" when the table has no rows; the stock window under a filter with no positions draws a zero chart instead of a message | `02_empty_state.png`, `08b_window_no_positions.png` |
| D-13 | Low | Custom date popover: Apply with an empty field silently does nothing; after returning to a preset the popover pre-fills the old custom range (`F.cus` is never cleared) | `s02.json` cusEmpty, rstKeepsPer |
| D-14 | Low | Right-clicking a broker that is not selected replaces the current Ctrl-selection with that broker and shows the group bar as a side effect of opening the menu; a member row's menu has no "Collapse group" | `s05.json` ctxMenuMember / barAfterRightClick |
| D-15 | Low | Inconsistencies between twin controls: the chevron opens the stock window without changing `SEL`, the switcher inside the window does change it; matrix row click does nothing while Broker P&L row click pins; hiding layers in the inventory card is not applied in the inventory window, whose legend is not clickable | `s03.json` chevron; `s08b.json` clickM; 2324 |
| D-16 | Low (lifecycle) | The chart registry holds one more chart than the screen: the previous render's card chart is only removed at the start of the next render (`lwSweep` runs before `renderMain` replaces the DOM) | `s11_reg.js`: registry 2 vs 1 in DOM, 3 vs 2 with a window |
| D-17 | Low (layout, below target width) | At 1000 px wide the inventory card shrinks to 104 px, the depth card breaks, the page scrolls sideways (scrollWidth 1024) and the console reports `<rect> attribute width: A negative value is not valid ("-48")`. At 1280 and 1440 there is no sideways scroll | `shots/09_main_1000.png`; `s09.json` errs; `s10_1280.js` |
| D-18 | Info | Inventory list "Share" sorts identically to "Lots held" (`IK.share = p.inv`), as expected but redundant | 1859 |

---

## 5. Not exercised, and why

- **Real backend and provider timing**: the "refreshing" banner (stale data while a provider answers) flashes too fast with the synchronous fixture provider to capture; provider timeout (20 s) and out-of-order answers were not run. Loading, waiting, error + Retry and the invalid-payload banner were.
- **Mac ⌘ key, touch and pen input**: only Ctrl and a mouse were used; the code treats ⌘ as Ctrl (2159, 2246).
- **Library internals of Lightweight Charts** (price-axis drag scaling, kinetic scroll, the library's own double-click reset): only wheel zoom, drag, Shift+wheel and Reset were checked; the rest is library default.
- **The wide layout of the inventory card** (card ≥ 700 px, chart and list side by side, 1921): at 1440 and 1280 the card is 314/232 px, so only the stacked layout appears.
- **Window header drag of the full-page stock window**: disabled in code (1996).
- **Marker modes `dots`, `top`, `band`, `rug`** and the `cost`/`only`/`extra` paths other than those used by the card and windows: not reachable from the UI.
- **Group colour**: there is no control to change it.
- **Screen readers, Safari, Firefox**: not tested (headless Chromium only).
- **Clicking a cost line in the "Close and avg cost" window**: tested in the stock window only; both use the same `onPick` path (2318, 2365).
- **Very large payloads**: only the fixture (43 stocks, 250 sessions) was used.
