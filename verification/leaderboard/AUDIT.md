# EDGE Leaderboard prototype (Flow · Participants · Nego + Cash Transaction): click audit

Asked by the user on 2026-12-07: "inspect the HTML, read handoff dll, cek setiap button, Inspect HTML, cek interaksi, data
apa yang di tunjukan pada setiapnya." This is the inventory of a prototype the user wants built as a new EDGE page. Nothing
here is built, deployed or changed; the prototype was not edited. The database mapping is done separately.

Subject: `EDGE_Leaderboard_flow-participants-nego.html` (2,127,232 bytes, 4,057 lines; 6 December 2026, contract version
"1.2 (extract)"), with its five companion files: `backend-handoff.md`, `data-mapping.md`, `calculation-spec.md`,
`requirements-register.md`, `leaderboard-flow-data-contract.json`. They live in the session scratchpad
(`/tmp/claude-0/-home-user-saniti/69134002-63a3-50cf-b627-09d8a66d6a07/scratchpad/leaderboard_in/`), not in Git.

What the file holds:
- HTML line 4: a JSON block `edge-pack-data` with 9 HTTP responses recorded from `edge-bff-dev.up.railway.app`
  (auth config, auth session, favicon, models, preferences, overview index, `overview-series`, `overview-meta`,
  `overview-day-2026-11-17`).
- HTML lines 6–111: the "EDGE Reference Pack" offline shim that answers `fetch` from those recordings.
- HTML line 2245: `window.SX` (the overview files: series, meta, day, industry map) and the app `LB_BOOT(SX, SRC)`.
- HTML lines 3964–4058: the data boundary `window.EdgeLeaderboard`.

Method: the page was opened only in Chromium (Playwright 1.63, `/opt/pw-browsers/chromium-1243`, `--no-sandbox`,
`file://`, context `offline: true`, every http(s)/ws request aborted). Viewport 1440×900 at device scale 1, plus
390×844, 768, 1024, 1280 and 1920 for layout checks. The page's scripts were never run in Node. To read the code, the
two inline scripts were copied out as text and formatted with `prettier --parser babel --print-width 140` (parsing only):
- `L####` = a line of `lb_src/script4.pretty.js` (the app, 7,174 lines);
- `B###` = a line of `lb_src/script5.pretty.js` (the data boundary, 363 lines).

Every behaviour below is marked **seen** (exercised in the browser) or **code** (read only). State was read through
`EdgeLeaderboard.getContext()`, `EdgeLeaderboard.status()` and `EdgeLeaderboard._test.app().state()`.

Evidence stays in the scratchpad, not in Git. The screenshots show real market data from the recorded overview files
(the design system: real market data never goes into Git), and together they are 17 MB.
- Scripts: `/tmp/claude-0/-home-user-saniti/69134002-63a3-50cf-b627-09d8a66d6a07/scratchpad/lb_scripts/`
  (`s01_overview.mjs` … `s20b_labels.mjs`, helpers `h.mjs` and `dump.mjs`, Python `sx_inspect.py` and `sx_custom.py`).
- Raw results: the same folder, `s01.json` … `s20b.json`.
- Screenshots: `/tmp/claude-0/-home-user-saniti/69134002-63a3-50cf-b627-09d8a66d6a07/scratchpad/lb_audit/` (98 PNG files).
  A screenshot is cited below by its file name only.

Counts:
- 97 interactions in the inventory (§2, LB-I01 … LB-I97), 95 of them exercised in the browser (2 read from the code).
- 20 panels (f1–f6, p1–p6, sp-net, sp-cons, b1–b6), 16 expand windows (§1.4) and 2 dialogs (Brokers, Universe).
- 31 defects (§6).
- 10 questions for the user (§7).

---

## 1. Page structure

### 1.1 Regions (1440×900, `01_flow_default.png`)

| Region | Position | Content | Code |
|---|---|---|---|
| Header `.head` | y 0–131 | Title "Leaderboard" and a one-line purpose ("Candidates to study, not buy or sell signals"). Three pills: "Prices to Tue 17 Nov" (green), "Broker data to Mon 9 Nov" (amber), and the source pill `#lbsrc` ("Preview · dummy where marked"; in backend mode "Backend data" or "Backend data · N panel(s) waiting"). A date button "Tue 17 Nov · Close" with a chevron (`#datebtn`), and a primary button "Open in Screener" (`#scrbtn`). | HTML body; `head()` L2855 |
| Tabs `.bar1 .tabs` | y 147–187 | Flow · Participants · Nego + Cash Transaction (underline tabs with icons). | HTML body; `showTab` L2914, cached version L6895 |
| Filter bar `#tabx` (`.fgs`) | y 199–249, sticky under the tabs | Built per tab from the tab's own bar plus the shared Liquidity and Universe controls (`tabx()` L2612). Flow and Participants show Investor, Brokers, Broker class, Liquidity, Universe. Nego shows Board, "Per stock, at least", Brokers, Broker class, Liquidity, Universe. | L2612, `whoBar` L4275, `blkBar` L5148 |
| Cards | from y 265 | Flow: a 3-column grid, f1 f2 f4 / f3 f5 f6 (453×487 px each). Participants: two columns of 2×3 cards (p1 p2 / p4 p5 / p3 p6) plus a right column of two tables (sp-net, sp-cons). Nego: a 3-column grid, b1 b2 b4 / b6 b3 b5. | `ORDER` L1464, `WHO_RENDER` L4342, `BLK_RENDER` L5189 |
| Overlays | fixed | Expand window `.fw.lbw` (z 1201) over a dimmed backdrop `.fw-bd`; pickers `.pk` (Brokers, Universe); a stock tooltip `.ovx-tip` that follows the mouse. | L2988, L4452, L5711, L6619, L2946 |

The page scrolls inside `#view` (scroll height 1,297 px for Flow, 1,943 for Participants, 1,421 for Nego at 1440×900);
the document itself does not scroll. Hidden in the markup and never shown: `.bar1 .meta` "Regular board · 20 per side"
(`display:none`) and `select#secf` (`hidden`; the code still writes the sector into it).

There is no rail and no theme button: the file is the page alone. It forces the light theme at load
(`document.documentElement.dataset.theme='light'`, HTML line 1898).

### 1.2 Filter bar

| Control | Tabs | Choices (default) | Scope |
|---|---|---|---|
| Investor (`wf-inv`) | Flow, Participants | All, Foreign, Domestic (default Foreign). All is disabled while Brokers = All and Broker class = All; its title is "All investors through all brokers nets to zero: pick Chosen brokers or a broker class first". | One shared state `WHO` for Flow and Participants. In Flow it changes f1, f2 and f4 only. |
| Brokers (`wf-brk`) | Flow, Participants | All, Chosen (default All). Chosen opens the Brokers dialog; once applied, the button reads "Chosen +n". | `WHO.brk`, `WHO.sel` |
| Broker class (`wf-cls`) | Flow, Participants | All, Institution-heavy, Retail-heavy (default All). A class click switches Brokers back to All (R-25). | `WHO.cls` |
| Board (`bf-board`) | Nego | Nego + Cash, Nego, Cash (default Nego + Cash) | `BLK.board` |
| Per stock, at least (`bf-floor`) | Nego | Any, Rp 1B, Rp 10B (default Rp 1B): the minimum non-regular value of a stock in the window. | `BLK.floor` (not b1) |
| Brokers (`bf-brk`) | Nego | All, Chosen (own list, separate from Participants) | `BLK.brk`, `BLK.sel` |
| Broker class (`bf-cls`) | Nego | All, Institution-heavy, Retail-heavy. A crossing counts when its buyer **or** its seller is in the class. Disabled in backend mode when `ext.brokers.cls` is missing. | `BLK.cls` |
| Liquidity (`#gate`) | all | "> Rp 500M" (default; 428 of 833 stocks), "> Rp 5B" (168 of 833). It filters on the 20-day average value traded; the button title gives the counts. | global `STATE.gate` |
| Universe (`#unib`) | all | Opens the Universe dialog: Sector (12), Industry (58), Index (0, with a message). The button shows "All stocks", one or two names, or "n picks". | global `STATE.uni` (and `STATE.sec` when exactly one sector is picked) |

Global state shared by every tab: Liquidity, Universe, the Custom date range (`CUST`, one range for all cards and all
tabs) and the selected stock (`STATE.sel`).

### 1.3 Panels (defaults; figures in §3)

| Tab | Id | Title | Kind | Window control (default) | Expand |
|---|---|---|---|---|---|
| Flow | f1 | Top net foreign buy / sell | Map (treemap, default) or Table, 10 per side | 1D, 5D, 1M, Custom (1D) | yes |
| Flow | f2 | Foreign buy ÷ sell | ranked bars, log scale, 10 per side | 1D, 5D, Custom (1D) | yes |
| Flow | f4 | Net foreign vs price | scatter, with search and zoom | none (5D fixed) | yes |
| Flow | f3 | Top 3 buyers vs top 3 sellers | ranked bars with level tags | 1D, 5D, 10D, Custom (5D) | yes |
| Flow | f5 | Concentrated net buying | ranks 1–10 and 11–20 | 1D, 5D, 1M, Custom (1D) | yes |
| Flow | f6 | Institution vs retail | ranked bars | 20D, 5D, Custom (20D) | yes |
| Participants | p1 | Net flow per session | tiles 1D/5D/1M, bars, running-total line, IHSG line | Sessions 20, 60, 120 (60) | yes |
| Participants | p2 | Foreign / Domestic / (blank) sector rotation | dumbbell per sector | 1D, 5D, 1M, Custom (5D) | yes |
| Participants | p3 | Net flow by sector | sector rows with a percentile dot | 1D, 5D, 1M, Custom (5D) | yes |
| Participants | p4 | Largest net buy and net sell | two ranked lists, 10 per side | 1D, 5D, 1M, Custom (5D) | yes |
| Participants | p5 | Consistency vs strength | scatter, with search and zoom | 5D, 10D, 20D (5D) | yes |
| Participants | p6 | Net buy days, last 20 sessions | 12 rows × 20 cells | Order: Buy days, Sell days (Buy days) | yes |
| Participants | sp-net | Group net per stock | table, all stocks of the universe | none | **no** |
| Participants | sp-cons | Most consistent buying | table | none | **no** |
| Nego | b1 | Non-regular value per session | tiles 1D/5D/1M, stacked bars, IHSG line | Sessions 20, 60, 120 (60) | yes |
| Nego | b2 | Largest non-regular value | ranks 1–10 and 11–20 | 1D, 5D, 1M, Custom (5D) | yes |
| Nego | b4 | Every crossing | table | 1D, 5D, 1M, Custom (5D) | **no** (button `display:none`) |
| Nego | b6 | Foreign: non-regular vs Regular board | two diverging bars per stock, 12 rows | 1D, 5D, 1M, Custom (5D) | yes |
| Nego | b3 | Non-regular value vs own history | scatter, with search and zoom | 5D, 1M, Custom (5D) | yes |
| Nego | b5 | Premium and discount crossings | table | 1D, 5D, 1M, Custom (5D) | **no** (button `display:none`) |

Notes written under a card title (`.fnf`, orange): f3, f5 and f6 show "Not changed by Investor, Brokers or Broker class".
p1 shows "Whole market · not changed by Liquidity" (only when no Universe pick is active). p2 and p3 show "Shows every
sector · Universe picks are highlighted". b1 shows "Session totals · not changed by Per stock, at least". f1 and p1 show
"All brokers: domestic net = − foreign net in every stock" under Domestic. Every card has a footer that gives its basis.

### 1.4 Expand windows, dialogs, tables and charts

| Window | Layout at 1440 | Left | Right | Footer |
|---|---|---|---|---|
| f1, f2, f3, f5, f6 | 1,386–1,392 × 840, side by side | The card's chart with 20 per side, plus the card's window control and Custom dates | "Whole universe in rank order": a rank chart of every stock with a value, which can be hovered, clicked and dragged to a range; then a sortable table of the 40 listed stocks with a search box | "How to read" and "Example" |
| f4 | 916 × 852, stacked | Large scatter | Table of 40 stocks (horizontal scroll 872 in 862 px) | same |
| p1 | 1,037 × 835 | Large chart | Table per session: Session, Net, Share of value %, Group buy | "How to read" and "Basis" |
| p2 | 1,340 × 835 | Dumbbell; a sector click lists its stocks | Line chart of the sector's stocks, then a table: Ticker, Sector, Close, 1D, Net last nD, Net previous nD, Change, Net ÷ value | same |
| p3 | 1,166 × 836 | Sector rows | Table: Ticker, Sector, Close, 1D, Net nD, Net ÷ value | same |
| p4 | 1,334 × 835 | Two lists, 20 per side | Table: #, Side, Ticker, Sector, Close, 1D, Net nD, Net ÷ value, Pctl vs own 252 | same |
| p5 | 1,268 × 836 | Large scatter | Table: Ticker, Sector, Close, 1D, Buy days of n, Net nD, Net ÷ value nD (274 rows) | same |
| p6 | 771 × 848 | Grid with 24 rows | Table: Ticker, Sector, Close, 1D, Buy days of 20, Streak (+ buy / − sell), Net 1M, Net ÷ value 1M | same |
| b1 | 1,089 × 840 | Large chart | Table per session: Session, Nego, Cash, Regular value, Non-regular % | same |
| b2, b3, b6 | 1,079–1,081 × 852 | Large chart | One shared 11-column table: Ticker·name, Sector, Close, 1D, Nego + Cash value, Crossings, Share of value %, × own 1Y avg, Price vs close, Foreign net (non-reg), Foreign net (Regular) | same |

All windows open centred with a 140 ms fade (`animation: fwIn .14s`; `prefers-reduced-motion` turns the backdrop's
animation off). Focus goes
to the dialog. ×, a backdrop click and Escape close the window, and the focus returns to the expand button (**seen**).
Windows are not draggable.

Dialogs (`.pk`, `role=dialog`, `aria-modal=false`): Brokers (560×430, `09_brokers_dialog.png`) and Universe (600×477,
`14_universe_dialog.png`). Both open centred and can be dragged by the header.

### 1.5 State and storage

The page uses no `localStorage`, `sessionStorage`, IndexedDB or cookies (none in the app or boundary scripts; the pack
shim reads `localStorage['edge-pack-hold']` only). All state lives in memory: `STATE`, `WHO`, `BLK`, `CUST`, the sort
lists and the zoom windows. A tab is drawn again only when something it reads has changed (`tabSig` L6849).
`getContext()` returns `{tab, sector, gate, selected, who, blk, group}`. It does not return the Universe picks
(`STATE.uni`) nor the Custom range (see D-06).

---

## 2. Interaction inventory

Columns: **What it does** = what changes on screen and what follows it; **State** = what is kept; **Ev.** = seen or code.

### 2.1 Header and tabs

| ID | Element | Action | What it does | State | Ev. |
|---|---|---|---|---|---|
| LB-I01 | Pills "Prices to …", "Broker data to …" | hover | Native tooltips "Closes, returns, EMA flags" and "Foreign flow and broker summary (Regular board)". No click. | – | seen |
| LB-I02 | Source pill `#lbsrc` | hover | Preview: "Recorded overview files + seeded dummy for broker groups, OHLC bars and non-regular trades". Backend: "Values come from the backend (SX + ext). Panels without their data say which data they wait for." Text and colour follow `status()`: info, warn (partial), neg (error). | – | seen |
| LB-I03 | `#datebtn` "Tue 17 Nov · Close" ▾ | click | **Nothing**: no handler, no menu, no `aria-haspopup`. D-14. | – | seen |
| LB-I04 | `#scrbtn` "Open in Screener" | click | **Nothing**: no handler, no navigation. D-14. | – | seen |
| LB-I05 | Tab Flow / Participants / Nego + Cash Transaction | click | Switches the panel and the filter bar. A tab whose inputs have not changed is shown from cache (26–50 ms); otherwise it is drawn (81–119 ms the first time). The global filters stay. | `STATE.tab` | seen |
| LB-I06 | Tabs | ArrowLeft / ArrowRight | Nothing: `role=tab` without arrow keys, `aria-controls` or `role=tabpanel` (D-21). Tab and Enter work. | – | seen |

### 2.2 Filter bar

| ID | Element | Action | What it does | State | Ev. |
|---|---|---|---|---|---|
| LB-I07 | Investor Foreign / Domestic | click | Participants: every panel is recomputed for the group. Domestic = −foreign per stock (with notes on f1 and p1); p2 is retitled "Domestic sector rotation". Flow: f1, f2 and f4 follow, and their words change ("Top net domestic buy / sell", "Domestic buy ÷ sell"); f3, f5 and f6 do not change. | `WHO.inv` | seen (`09_who_domestic.png`, `09_flow_domestic.png`) |
| LB-I08 | Investor All | click (when enabled) | Only with a class or Chosen brokers (e.g. "All investors · institution-heavy brokers only"). Setting the class back to All forces Investor back to Foreign (`brkOne` L6939). | `WHO.inv` | seen |
| LB-I09 | Brokers Chosen | click | Opens the Brokers dialog (LB-I17). A second click while it is open closes it. | – | seen |
| LB-I10 | Brokers All | click | Back to all brokers. The chosen codes stay in memory and reopen pre-ticked. | `WHO.brk` | seen |
| LB-I11 | Broker class Institution-heavy / Retail-heavy / All | click | Recomputes the group. If Brokers was Chosen, Brokers switches to All (R-25). In Flow, f1, f2 and f4 get " · Foreign investors · all brokers · institution-heavy brokers only" appended to the subtitle. | `WHO.cls` | seen |
| LB-I12 | Board (Nego) | click | Nego + Cash / Nego / Cash: every b-panel, its titles and its footers follow. Cash 5D in the recording: 3 stocks, 3 crossings. | `BLK.board` | seen |
| LB-I13 | Per stock, at least (Nego) | click | Any / Rp 1B / Rp 10B: b2–b6 keep only the stocks with at least this much non-regular value in the window (b4: 50 / 48 / 29 crossings). b1 does not change, as its note says. | `BLK.floor` | seen |
| LB-I14 | Brokers Chosen (Nego) | click | Opens the Brokers dialog for Nego (own list). A crossing counts when its buyer or seller is chosen (YP + CC → 12 crossings). Independent of Participants. | `BLK.sel` | seen (`13_blk_chosen.png`) |
| LB-I15 | Broker class (Nego) | click | A crossing counts when its buyer or seller is in the class. It switches Brokers to All. Disabled in backend mode without `ext.brokers.cls`, with the title "Needs the broker class of each broker from the backend". | `BLK.cls` | seen |
| LB-I16 | Liquidity "> Rp 500M" / "> Rp 5B" | click | Every panel of the tab is recomputed (except p1 and b1 market series without a Universe pick); an open window is redrawn too. | `STATE.gate` | seen |

### 2.3 Dialogs

| ID | Element | Action | What it does | State | Ev. |
|---|---|---|---|---|---|
| LB-I17 | Brokers dialog | open | Search box (focused), "Select all" with "25 brokers", a list of codes coloured by side with the words Domestic / Foreign, the right pane "Added brokers · n" with × per code and Clear, and a footer "Domestic / Foreign: dummy" (preview) or "from the crossings" (backend without `type`), Cancel, "Apply · n" or "Apply · all". | draft `P` | seen |
| LB-I18 | Brokers search | type | Filters by code (and by name when `ext.brokers.name` is sent). "Select all" ticks the shown rows only (label still "Select all"); the box turns indeterminate on a partial pick. | – | seen |
| LB-I19 | Brokers Apply | click | With picks: Brokers = Chosen "+n", Broker class = All, everything redraws (227 ms). With none: Brokers = All. In backend mode a group the data does not carry fires `need` (LB-I88). | `WHO.sel` / `BLK.sel` | seen |
| LB-I20 | Brokers Cancel, Escape, outside pointer-down | – | Closes without applying; Escape and Cancel give the focus back to the Chosen button. | – | seen |
| LB-I21 | Dialog header | drag | Moves the dialog (clamped to the window). | position | seen |
| LB-I22 | Universe dialog | open | Search; Sector (12, counts in the current Liquidity universe); Industry (58, sorted by count, greyed at 0); Index (0, "Index member lists are not in this data yet …"); "Picks in one group: any of them. Picks in two groups: both."; footer "n of M stocks match", Clear, Cancel, Apply. | draft `P` | seen (`14_universe_dialog.png`) |
| LB-I23 | Universe checkboxes | tick | Live count. Financials + Energy = 93 of 428. Adding the industry Specialty Retail = 0 of 428, and Apply is disabled (R-26). | – | seen (`14_universe_zero.png`) |
| LB-I24 | Universe Apply | click | Sets the global universe: every tab follows; the selection is cleared; the button reads "Financials, Energy". A single sector also becomes `STATE.sec`. | `STATE.uni` | seen |
| LB-I25 | Universe search / Clear / Cancel / Escape / drag | – | As the Brokers dialog. "bank" leaves only "Banks". | – | seen |

### 2.4 Flow cards

| ID | Element | Action | What it does | State | Ev. |
|---|---|---|---|---|---|
| LB-I26 | f1 Map / Table | click | Treemap (tile size = the absolute net) or ranked rows. The card is rebuilt (33 ms). | `STATE.view.f1` | seen |
| LB-I27 | Card window buttons (f1, f2, f3, f5, f6) | click | The card is rebuilt for the window (33 ms) and the subtitle changes. **The orange "Not changed by …" note of f3, f5 and f6 disappears** (D-13). | `STATE.w[id]` | seen |
| LB-I28 | Custom (f1, f2, f3, f5, f6) | click | Shows From / To date fields with "n sessions · history is dummy". The default is the last 10 price sessions (3 Nov → 17 Nov). Every card with Custom uses the same range. | `CUST` | seen |
| LB-I29 | Custom From / To | change | Snaps to sessions. An end date on a weekend goes to the session before. A start after the end becomes end − 1. An empty start jumps to 22 Aug 2025 (297 sessions) (D-19). From's max is 16 Nov, To's max is 17 Nov, beyond the broker data (D-09). Only the cards on Custom are redrawn. | `CUST` | seen |
| LB-I30 | A row (`.lbr[data-t]`, `role=button`, `tabindex=0`) | hover | Tooltip with ticker · name and sector · industry. No figures (by design, "r7"). | – | seen |
| LB-I31 | A row | click / Enter / Space | Selects the stock (toggle). Every card that lists it highlights the row (`.pk`), and the list gets a `has` class. All cards of the tab are redrawn (39 ms). **After Enter the focus falls to `body`** (D-21). | `STATE.sel` | seen |
| LB-I32 | f1 treemap tile (`g.dt`) | hover / click | Tooltip as LB-I30; a click selects. The tile is not focusable. | `STATE.sel` | seen |
| LB-I33 | Expand icon `.fwx` (f1–f6) | click / Enter | Opens the window (67 ms) (§1.4, LB-I73 …). | `STATE.win` | seen |

### 2.5 Scatter charts f4, p5, b3 (shared zoom code `zAttach` L1931)

| ID | Element | Action | What it does | State | Ev. |
|---|---|---|---|---|---|
| LB-I34 | Plot | hover | Dashed crosshair with chips on both axes (e.g. "−15.5%", "+1B"); the tick labels under a chip hide. Cursor crosshair. | – | seen (`04_scatter_plot_hover.png`) |
| LB-I35 | Dot | hover | Tooltip. f4: ticker · name, sector · industry. p5: "BBCA · …", "5 of 5 sessions a net buyer", "Net 5D +Rp 1.16T (+16.8% of value)". b3: "… Nego + Cash Rp 61.9B · 1.4% of its value · 0.1× its own average 5D window of the past year". Cursor pointer. | – | seen |
| LB-I36 | Dot | click | Selects the stock (as LB-I31). | `STATE.sel` | seen |
| LB-I37 | Plot | wheel | Zooms both axes at the pointer; the page does not scroll (scrollTop 0 → 0). "Reset zoom" appears. | zoom window | seen |
| LB-I38 | Plot, zoomed | drag | Pans; a release after a drag does not select. A drag at full view does not select either. | zoom window | seen |
| LB-I39 | Plot | Ctrl + drag | Draws a box and zooms to it (R-16). Labels appear for more dots (f4: 33 labels for 43 dots in view; p5: 25 for 136; b3: 19 for 20). A Ctrl + drag that starts outside the plot selects page text (D-24). | zoom window | seen (`04_scatter_ctrl_box_zoomed.png`, `20_p5_box2.png`) |
| LB-I40 | X or Y axis zone | drag / double-click | Stretches that axis (cursor ew-resize / ns-resize); a double-click resets that axis. | zoom window | seen |
| LB-I41 | "Reset zoom" | click | Full view; the button hides. In p5 it covers a label in the top-right corner (D-24). | zoom window | seen |
| LB-I42 | Search box "Search ticker or name" | type + Enter | Marks the match (bold label; zooms out to it if it is outside the view). Not found: red field with the title "No stock on this chart matches “ZZZZ”". Escape clears. It does not select. | `ZQ[id]` | seen (`04_scatter_search.png`) |

### 2.6 Participants cards

| ID | Element | Action | What it does | State | Ev. |
|---|---|---|---|---|---|
| LB-I43 | p1 Sessions 20 / 60 / 120 | click | Redraws the chart and its date axis (120 → back to 18 Jun). | `WHO.w.p1` | seen |
| LB-I44 | p1 chart | hover | A grey vertical line and a tooltip "Wed 26 Aug · Net −Rp 201.1B · Running total −Rp 605.2B · IHSG 6,406". No zoom: the wheel scrolls the page. | – | seen (`12_p1_card_hover.png`, `s21.json`) |
| LB-I45 | p2 sector row | hover | Tooltip "Industrials · Last 5D +Rp 441.5B · previous 5D +Rp 57.1B · change +Rp 384.4B · 26 stocks · 14.2% of the sector's value traded". | – | seen |
| LB-I46 | p2 / p3 sector row (card) | click | **Sets the global Universe to that sector** (the Universe button reads "Industrials"; Flow and Nego follow; p1 becomes "Universe view: sum of the picked stocks, daily split dummy"). Clicking the same sector again clears it. | `STATE.sec`, `STATE.uni` | seen (`10_who_sector_clicked.png`) |
| LB-I47 | p2, p3, p4 window buttons (1D, 5D, 1M, Custom) | click | Redraws the card (p3 99 ms); Custom shows the date fields (the shared range). | `WHO.w` | seen |
| LB-I48 | p3 row | hover | "Industrials · 26 stocks · net +Rp 498.6B · 8.0% of the sector's value traded · percentile vs its own last 252 10D custom windows". | – | seen |
| LB-I49 | p4 row | hover / click / Enter | Same as LB-I30 and LB-I31; the selection shows in p4, sp-net, sp-cons and p5. | `STATE.sel` | seen |
| LB-I50 | p5 window 5D / 10D / 20D | click | Changes the x range (0–5, 0–10, 0–20) and the y basis. | `WHO.w.p5` | seen |
| LB-I51 | p5 chart | hover / zoom / search / click | As LB-I34 … LB-I42. | – | seen |
| LB-I52 | p6 Order Buy days / Sell days | click | Sorts by buy days or by sell days (with Sell: "BTPS · 20 of 20 · Sell 20d · −Rp 70.2B"). | `WHO.w.p6` | seen (`10_p6_sell.png`) |
| LB-I53 | p6 cell | hover | Native `title` only, e.g. "Tue 13 Oct: net buyer". The row hover shows the stock tooltip. | – | seen |
| LB-I54 | p6 row | click | Selects the stock. | `STATE.sel` | seen |
| LB-I55 | sp-net / sp-cons search | type | Filters as you type. No match: "No stock matches “zzzz”." | `SPOTS[key].q` | seen |
| LB-I56 | sp-net / sp-cons header | click / Enter / Space | Multi-column sort: first click descending for numbers (ascending for text), again reverses, a third time removes; up to 3 levels with "Sorted by … · Clear sort". 67 ms. | `SPOTS[key].SK` | seen |
| LB-I57 | sp-net / sp-cons body | scroll | Adds 60 rows at a time as you near the end (403 → 427 rows). Rows are never removed (D-12). | – | seen |
| LB-I58 | sp-net / sp-cons row | click / Enter | Selects the stock (highlighted in p4, sp-net, sp-cons and p5). | `STATE.sel` | seen (`10_spnet_selected.png`) |
| LB-I59 | sp-cons columns | resize | The optional columns appear only when the card is wide enough: Sector ≥ 760 px, Buy days 60 ≥ 600, Acc. days 20D† ≥ 540, Buy days 5 ≥ 480. At 1440 (453 px) only Ticker, Buy days 20, Streak and Net 1M show; at 1920 (613 px) Buy days 5 and Acc. days 20D† appear. | – | seen (`16_who_1920_fixture.png`) |
| LB-I60 | Expand `[data-pw]` p1–p6 | click | Opens the window (93–169 ms) (§1.4). | `WHO.win` | seen |

### 2.7 Nego + Cash cards

| ID | Element | Action | What it does | State | Ev. |
|---|---|---|---|---|---|
| LB-I61 | b1 Sessions 20 / 60 / 120 | click | Redraws the chart. | `BLK.w.b1` | seen |
| LB-I62 | b1 chart | hover / wheel | Hover: "Mon 19 Oct · Nego Rp 847.3B · Cash Rp 177.7M · 4.2% of all value traded · IHSG 4,997". Unlike p1, b1 is a zoomable date chart: wheel up zooms the dates in (60 → 50 sessions) and shows "Reset zoom"; wheel down at full view does nothing and the page does not scroll (D-24). | zoom window | seen (`s21.json`, `s21b.json`) |
| LB-I63 | b2, b4, b5, b6 window 1D / 5D / 1M / Custom; b3 5D / 1M / Custom | click | Redraws the card (67 ms). Custom uses the shared range, counted on broker dates (D-09). | `BLK.w` | seen |
| LB-I64 | b2 row | hover / click | Stock tooltip; selects. | `STATE.sel` | seen |
| LB-I65 | b4 search "Search ticker or broker" | type | Filters the crossings by ticker or broker code (YP → 5 rows, antm → 2). | `BT.b4.q` | seen |
| LB-I66 | b4 header | click | Multi-column sort (Value ↓ puts the 6 Nov ANTM Rp 2.50T crossing first). Default: newest first, then the largest. | `BT.b4.SK` | seen |
| LB-I67 | b4 row | click | Selects the ticker; it is highlighted in b2, b4 (both of its rows), b3 and b5. No tooltip on the rows. | `STATE.sel` | seen |
| LB-I68 | b4 F / D chips | hover | Native title "Foreign" or "Domestic". | – | seen |
| LB-I69 | b6 row | click | Selects. | `STATE.sel` | code |
| LB-I70 | b3 chart | hover / zoom / search / click | As LB-I34 … LB-I42. | – | seen |
| LB-I71 | b5 search / header / row | type / click | As b4 (default sort: premium, highest first). | `BT.b5` | seen |
| LB-I72 | Expand `[data-bw]` b1, b2, b3, b6 | click | Opens the window (93–109 ms). b4 and b5 have the button in their markup with `display:none` (D-15). | `BLK.win` | seen |

### 2.8 Expand windows

| ID | Element | Action | What it does | State | Ev. |
|---|---|---|---|---|---|
| LB-I73 | Window control (window buttons, Custom dates) | click / change | The window and its card change together (the card subtitle and pressed button follow). | `STATE.w` / `WHO.w` / `BLK.w` | seen |
| LB-I74 | Table header | click / Enter / Space | Multi-column sort as LB-I56 (63 ms). A note "Sorted by Net ÷ value ↓, then Close ↓ · Clear sort" appears with two levels or more. | `win.SK` | seen |
| LB-I75 | Table search | type | Hides the rows that do not match. With no match the message reads `No stock matches “”.` (the query is missing, D-18). | `win.q` | seen |
| LB-I76 | Table row (`tabindex=0`) | click / Enter / Space | Selects the stock (row `.sel` in the window, `.pk` in the card). | `STATE.sel` | seen |
| LB-I77 | Rank chart (f1, f2, f3, f5, f6) | hover | A marker with ticker and value ("BSDE +Rp 177.2M"). | – | seen |
| LB-I78 | Rank chart | click | Selects the nearest stock. | `STATE.sel` | seen (`06_win_f1_dist_click.png`) |
| LB-I79 | Rank chart | drag | Selects a range: band "70 stocks"; the table switches to "Stocks in the selected range · range KKGI → BLUE · Clear range". | `win.rng` | seen (`06_win_f1_dist_range.png`) |
| LB-I80 | "Clear range" | click | Back to the 20 per side. | `win.rng` | seen |
| LB-I81 | p2 / p3 window: sector row | click | Lists that sector's stocks on the right ("Stocks in Other · net last 5D · 3 stocks"). It does **not** change the global Universe, unlike the same click on the card (D-23). | `WHO.wsec` | seen |
| LB-I82 | p2 window: stock line chart | hover | "TRUE · PT Triniti Dinamik Tbk · −Rp 9.0M". | – | seen |
| LB-I83 | p1 window chart | hover | As LB-I44 ("Mon 19 Oct · Net −Rp 2.28T · Running total −Rp 19.89T · IHSG 4,997"). | – | seen |
| LB-I84 | ×, backdrop, Escape | – | Closes; the focus returns to the expand button. | – | seen |
| LB-I85 | Tab key inside a window | – | Moves through the window's controls and rows (25 presses stayed inside; no explicit focus trap in the code). | – | seen |

### 2.9 Keyboard and global

| ID | Element | Action | What it does | Ev. |
|---|---|---|---|---|
| LB-I86 | Tab order | Tab | datebtn, scrbtn, 3 tabs, the filter buttons, Universe, then each card: expand, view, window, rows. Treemap tiles and scatter dots are skipped. | seen |
| LB-I87 | Window resize | – | `renderTab()` and the open window are redrawn on every `resize` event, without a debounce (L3427). | code |

### 2.10 `window.EdgeLeaderboard` (results in §5)

| ID | Call | Ev. |
|---|---|---|
| LB-I88 | `on(event, fn)` for status, ready, error, context and need; it returns an unsubscribe function | seen |
| LB-I89 | `validate(input)` | seen |
| LB-I90 | `load({sx?, ext})` | seen |
| LB-I91 | `status()` | seen |
| LB-I92 | `setProvider(fn, {timeoutMs})` and `refresh()` | seen |
| LB-I93 | Error panel: Retry | seen |
| LB-I94 | Error panel: "Show preview data" | seen |
| LB-I95 | `useFixture()` | seen |
| LB-I96 | `getContext()` / `setContext(c)` | seen |
| LB-I97 | `dispose()` | seen |

---

## 3. Figures per panel

Conventions of the page: Rp with T/B/M, a signed figure uses U+2212; a ratio is written "10.1×"; a percentage has one
decimal. "1M" means 20 sessions throughout (it matches `day.market.periods["1M"]`, 13 Oct → 9 Nov = 20 broker sessions).
The universe of a stock panel = stocks with a 20-day average value above the Liquidity cut, within the Universe picks.

Sources:
- **SX** = the recorded overview files (real data).
- **dummy** = seeded synthetic numbers (`rng` / `gauss`); a dummy daily series is anchored so its last 1/5/20-session
  sums equal the recorded 1D/5D/1M values (`dly` L160).
- **ext.** = the proposed backend sections of the contract.

### 3.1 Flow

| Panel | Figures shown (card · window) | Units | Periods | Preview source | Backend source | Not covered by the docs |
|---|---|---|---|---|---|---|
| f1 | Card: ticker, net (signed Rp), tag "x% of value"; header "Total ±Rp" = the sum of the 10 shown tiles (the window shows 20, so its totals differ: +845.2B vs +806.9B). Window: #, Side, Ticker·name, Sector, Close, 1D return, Net foreign, Net ÷ value, Value 5D, Tag; a rank chart of the universe ("217 buy · 13 at 0 · 197 sell"). | Rp, % | 1D, 5D, 1M, Custom | net: SX `day.stocks.fnet_1d/5d/1m` (real); Custom: dummy daily | SX; Custom `ext.daily.fnet`; a group: `ext.groups[k].stocks.n1/n5/n20` (+ `daily.fnet`) | "Net ÷ value" divides by **20D average value × sessions**, not the real window value (an estimate; the code's status chip "Ratio: value traded ≈ 20D avg × sessions" is never shown). "Value 5D" = 20D average × 5. "Total" is the shown tiles only. |
| f2 | Card: ticker, ratio (bar on a log scale), tag = net Rp; stocks with buy + sell ≥ Rp 1B only. Window: + Foreign buy, Foreign sell, Net, Value 5D, Tag; rank chart ("118 buy > sell · 2 at 1× · 118 sell > buy"). | ×, Rp | 1D, 5D, Custom | gross: **dummy** (20D avg × U(0.03–0.31) + max(net, 0)); net real | `ext.stocks.fbuy_1d/fsell_1d/fbuy_5d/fsell_5d`; Custom `ext.daily.fgross` + `daily.fnet` | Domestic and every broker group: gross **invented by the page in backend mode too** (D-02). |
| f3 | Card: ticker, score (signed, 1 dp), level tag Big Acc / Acc / Neutral / Dist / Big Dist (FL24 lines ±6 / ±10). Window: + Top brokers (= the score), Imbalance, Top 3 buyers, Top 3 sellers, Value 5D, Tag. | % of total buy | 1D, 5D, 10D, Custom | all **dummy** | `ext.stocks.top3_score_1d/5d/10d`, `top3_buyers/sellers`; Custom `ext.daily.tb3` (mean of the daily scores) | "Imbalance" = score ÷ 50, clamped to ±1 (L1493), but the window text says "(B − S) ÷ (B + S)". The buyer and seller lists are the 5D lists shown under every window (D-17). |
| f4 | Scatter: x = net foreign 5D (symmetric log), y = 5D return, dot size = 20D average value; green = 20 largest buyers, red = 20 largest sellers, grey = the rest; about 12 labels. Window table: #, Side, Net 5D, Net ÷ value, Return 5D, Value 20D avg, Value 5D, Tag. | Rp, % | 5D only | SX `fnet_5d`, `r5d`, `size` (real) | same; a group: `ext.groups[k].stocks.n5` | data-mapping says f4 carries "tag z/persentil" from `foreign_z5/pctl5`: it does not, the tag is net ÷ value. The 5D net (3–9 Nov) and the 5D return (10–17 Nov) do not overlap in the recording (D-01). |
| f5 | Card: ranks 1–10 and 11–20, score CR3 − 3/k (2 dp), tag "Pctl N" (rank within its group of buyer count k; k ≥ 10 only). Window: + Buyers k, CR3 (%), Pctl, Foreign 5D, Value 5D, Tag. | share, count | 1D, 5D, 1M, Custom | all **dummy** (5D / 1M derived, Custom interpolated on log n) | `ext.concentration["1"/"5"/"20"].k/cr3`; Custom: **never available** (no "c" window in the contract) → waits | `ext.stocks.buyers_1d` / `cr3_1d` are read but shown nowhere in backend mode. The 5-group percentile is the page's own computation. |
| f6 | Card: ticker, score (signed, 1 dp), no tag. Window: + Top inst. broker, Its share (%), Value 5D. | % of total buy | 20D, 5D, Custom | all **dummy** | `ext.stocks.inst_retail_20d/5d`, `inst_top_broker`, `inst_top_share`; Custom `ext.daily.ir` | The contract does not say which window "inst_top_broker" is for; the page shows it under every window. |

### 3.2 Participants (the group = Investor × Brokers × Class)

"Real" in preview = Foreign or Domestic with all brokers and all classes (from SX). Every other group is **dummy** in
preview and `ext.groups[groupKey]` in backend mode (key `inv|brk|topN|codes|cls`, e.g. `f|sel||YPPD|all`).

| Panel | Figures shown | Units | Periods | Preview source | Backend source | Not covered by the docs |
|---|---|---|---|---|---|---|
| p1 | Tiles: net 1D, 5D, 1M. Bars: net per session (green / red); navy running total (right axis); IHSG (left axis). Hover: date, net, running total, IHSG. Window table: Session, Net, Share of value %, Group buy. | Rp, % | 20, 60, 120 sessions (broker dates, to 9 Nov) | `series.flow.foreign_buy − foreign_sell` (real); with a Universe pick, the sum of the stocks' dummy daily split | `series.flow`, or `ext.groups[k].market.net/share/buy`; with a Universe pick, `ext.daily.fnet` summed by **position** (L6176, D-01) | The footer and "How to read" promise a percentile of the 1/5/20-session sums: it is computed (L3822) and never shown (D-16). |
| p2 | Per sector: latest-window net (dot and value) and the previous window (grey dot). Hover adds the change, stock count and % of the sector's value. Window: the stocks of a clicked sector (Net last, Net previous, Change, Net ÷ value) and their line chart. | Rp | 1D, 5D, 1M, Custom | latest window: real sums; **previous window: dummy** (unmarked: the footer says "Recorded") | `ext.daily.fnet` (×−1 for Domestic) or `ext.groups[k].daily.fnet` | – |
| p3 | Per sector: net, net ÷ the sector's value, a percentile dot and number. | Rp, %, 0–100 | 1D, 5D, 1M, Custom | net real; percentile dummy (marked "Sector percentile: dummy") | net from the group's stocks; percentile from the daily series (blank under 60 comparisons) | – |
| p4 | Two lists, 10 per side: net, bar, tag net ÷ value. Window: + Pctl vs own 252. | Rp, % | 1D, 5D, 1M, Custom | net real; **"Pctl vs own 252" dummy and unmarked** (`x.fp`, L343) | SX, or `ext.groups[k].stocks.n1/n5/n20`; pctl `ext.stocks.foreign_pctl5` or `groups.stocks.pctl5` | data-mapping does not list the p4 percentile column. |
| p5 | Scatter: x = sessions with group net > 0 in the window (jittered), y = net ÷ value; quadrant labels. Window table: Buy days of n, Net nD, Net ÷ value nD. | count, % | 5D, 10D, 20D | 5D / 20D net real, daily split dummy (marked) | daily series | 10D has no recorded anchor: entirely dummy in preview. |
| p6 | 12 stocks × 20 cells (green = net buyer that session); Buy days "20 of 20", Streak "Buy 20d", Net 1M. Window: + Net ÷ value 1M, streak signed. | count | last 20 sessions | daily split dummy (marked); Net 1M real | daily series | The date labels are broker dates (13 Oct … 9 Nov), but the cells come from the series aligned to price dates (D-01). |
| sp-net | Ticker·name, [Sector], [Net 1D], Net 5D, Net 1M, Net ÷ value 5D; subtitle "427 stocks · net per stock · Foreign investors · all brokers · Value traded > Rp 500M (20D avg)". | Rp, % | fixed | as p4 | as p4 | – |
| sp-cons | Stocks with a positive group net over 1M: Ticker·name, [Sector], Buy days 20, [Buy days 5], [Buy days 60], Streak, [Acc. days 20D†], Net 1M; most buy days first. | count, % | fixed | daily split dummy; Acc. days dummy (marked †) | daily series; Acc. days "—" | The † note still says "dummy" in backend mode (D-29). |

### 3.3 Nego + Cash Transaction (every panel reads one event list)

| Panel | Figures shown | Units | Periods | Preview source | Backend source | Not covered by the docs |
|---|---|---|---|---|---|---|
| b1 | Tiles 1D / 5D / 1M: value, "% of value" = NR ÷ (NR + Regular turnover), pctl among the previous 252 same-length sums. Stacked bars Nego (navy) and Cash (amber), IHSG on the right axis. Window table: Session, Nego, Cash, Regular value, Non-regular %. | Rp, % | 20, 60, 120 sessions | events **dummy** (4,042 events); Regular turnover real (`series.flow.turnover`) | `ext.nonreg.events`; `series.flow.turnover` | The tile pctl is not in data-mapping. Sessions before the first stored event count as zero (D-20). |
| b2 | Ranks 1–20: value, bar, tag "Share of value" = v ÷ (v + 20D avg × sessions). Window: the 11-column table. | Rp, % | 1D, 5D, 1M, Custom | dummy | events; SX `size` | Regular value is an estimate (20D average × sessions), stated in the footer. |
| b3 | Scatter: x = NR share of the stock's value, y = × the stock's own average window over the past 252 sessions (log), a 5× line; navy and labelled above 5×. | %, × | 5D, 1M, Custom | dummy | events (needs ≥ 1 year of history) | No minimum history (D-20). |
| b4 | Date, Ticker, Board, Value, [Price], vs close, Buyer + F/D, Seller + F/D, [Foreign Buy/Sell/Both]; "48 crossings"; newest first. | Rp, % | 1D, 5D, 1M, Custom | dummy | events | **Price** = the latest close × (1 + premium), not the crossing's price (D-08). The contract has no price field. |
| b5 | Ticker, [Cross price], [Close], Premium / discount (value-weighted), Value, Daily value (20D avg), Nego + Cash ÷ daily; "42 stocks". | %, Rp, × | 1D, 5D, 1M, Custom | dummy | events | **Cross price** = the latest close × (1 + weighted premium) (D-08). The premium is blank for the whole stock when one event lacks it. |
| b6 | 12 stocks with the largest absolute NR foreign net: NR foreign net (bar + Rp), Regular foreign net (bar + Rp), Direction Same / Opposite. | Rp | 1D, 5D, 1M, Custom | NR side dummy; Regular side real (`day.stocks.fnet_1d/5d/1m`; Custom: dummy daily) | events; SX `fnet_*`; Custom `ext.daily.fnet` | data-mapping says "Sisi Regular board dari SX series.flow": per stock it actually comes from `day.stocks.fnet_*`. |

Broker side and class (Brokers dialog, F/D chips, Broker class): `ext.brokers.type` (or `side` / `foreign`); without it,
the majority of the crossings' foreign flags; in preview a seeded dummy (30 % foreign). Class from `ext.brokers.cls`;
dummy in preview (40 % institution, 40 % retail); in backend mode without it, the Nego class buttons are disabled
(`brkMetaInit` L6536). Participants' Broker class in preview only scales the dummy (`brkClsShare`).

### 3.4 Contract fields no panel reads, and SX fields these tabs do not use

- Read, but shown nowhere: `ext.stocks.foreign_z5` and `ext.groups[k].stocks.z5` (no panel draws a z);
  `ext.stocks.buyers_1d` and `cr3_1d` in backend mode (f5 reads `ext.concentration`).
- Not read: `ext.index` (marked PROPOSED, "not read yet"), `ext.bars` and the technical `ext.stocks` columns (marked
  not needed), the `groupKey` "top" form (Top N is no longer offered; `whoBar` still builds the controls and drops them,
  L4275).
- SX fields these tabs do not use for any figure: `series.sector`, `series.above_ema50/200`, `series.breadth_n`,
  `series.index.LQ45`, `day.index`, `day.volatility`, `day.breadth`, `day.intraday`, `day.market.turnover*`,
  `day.stocks.above_ema50/200` (only to shape the dummy), `day.stocks.fnet_3m` (read into `fr3m`, never shown),
  `meta.sectors`, `meta.periods`.
- Each of these figures is the page's own computation and is in neither data-mapping nor calculation-spec:
  - "Net ÷ value" and "Value 5D" from `size × sessions`;
  - f3 Imbalance;
  - f5 Pctl;
  - p1 Share of value % and Group buy (their window columns, from `ext.groups[k].market.share/buy`);
  - p2 Change;
  - p4 Pctl vs own 252;
  - b1 tile pctl;
  - b2 Crossings count;
  - b4 Price and the Foreign Buy / Sell / Both column;
  - b5 Cross price, Close and Daily value;
  - b6 Direction.

---

## 4. Real and dummy figures in preview, and how the page marks them

Real (from the recorded overview of 17 Nov, broker data to 9 Nov): closes, 1D / 5D / 1M returns, 20-day average value,
the foreign net per stock for 1D / 5D / 1M / 3M, the market foreign buy, sell and turnover per session (294 sessions to
9 Nov), IHSG, sectors and industries. The panels and parts built only from these figures:
- f1 at 1D / 5D / 1M;
- f4;
- the f2 net tag;
- p1, p3 net, p4 and sp-net for Foreign or Domestic with all brokers and all classes;
- the latest-window values of p2;
- the Net 1M columns;
- b1's Regular value;
- b6's Regular side.

Dummy: every gross foreign buy and sell (f2); every broker figure (f3, f5, f6); every Custom window; every daily split
(p2's previous window, p5, p6, sp-cons, the p3 percentile, the p1 universe view); every broker group other than Foreign
or Domestic with all brokers; the stock z and percentile; every Nego / Cash event; the broker list (25 dummy codes),
their sides and classes; Acc. days 20D.

How the page marks them (scan of every text node and title, `s07.json`):
- The header pill "Preview · dummy where marked", always.
- Participants and Nego: each footer ends with "Recorded: …" or "Dummy: broker rows", "Sector percentile: dummy",
  "daily split: dummy" or "Dummy: Nego / Cash rows". The window footers repeat it as "Basis". Custom date fields say
  "history is dummy"; sp-cons uses † with a note; the Brokers dialog says "Domestic / Foreign: dummy".
- **Flow: no mark at all.** f2's gross, f3, f5 and f6 (all dummy) and f1, f2 and f4 under any broker group (dummy) carry
  no word "dummy" in the cards or the windows. The code defines a status chip per card (`status`, `S_NEED("… dummy")`,
  L1171–1176), but `STS()` is only used to choose the footer text (L2588); the chips are never drawn (D-03).
- Unmarked elsewhere: p2's previous-window dot (the footer says "Recorded"), the p4 window's "Pctl vs own 252", p5 at 10D.

In backend mode the page swaps the word "dummy" for "backend" in text nodes (L6464). This gives copy such as "Sector
percentile: backend" and "Daily split per stock: backend" (D-29).

---

## 5. `window.EdgeLeaderboard` and backend mode (`s15.json`, `s16.json`)

| Call | Result |
|---|---|
| Keys | `version` ("1.0", while the contract is 1.2), `validate`, `load`, `refresh`, `useFixture`, `setProvider`, `getContext`, `setContext`, `on`, `status`, `dispose`, `_test` (`exportExt`, `app`, `listeners`, `waiting`). 11 document/window listeners registered. |
| `_test.exportExt([['f','all','inst'],['d','all','ret']])` | 293 ms. 43.3 MB of JSON: bars 18.4 MB (not needed by these tabs), daily 18.8 MB, groups 5.0 MB for 2 groups, nonreg 0.71 MB (4,042 events), stocks 0.36 MB, concentration 0.06 MB. `brokers` carries `code` only (no `type` or `cls`). `daily.fnet` covers 829 tickers × 300 price sessions. |
| `validate({ext})` | ok, no warnings. |
| `validate` with broken data | Caught: a short `ext.stocks` column; `cr3_1d` outside 0–1; an unknown ticker or a bad board in `nonreg`; `ext.schema` 2. A weekend event date is only a warning. **Not caught** (each `ok:true`): `concentration[w].cr3 = 7`; `inst_top_share = 250`; `prem_pct = "x"`; `buyer_foreign = "yes"`; a string inside `daily.fnet`; an unknown ticker as a `daily.fnet` key; `brokers.type` shorter than `code`; `top3_buyers` as a string; `groups[k].stocks.z5` shorter than `t`; an unknown ticker in `groups[k].stocks.t`; `validate({})` and `validate(null)` (fall back to the recorded SX). D-05. |
| `load({ext})` | `{ok:true, waiting:[]}` in 430 ms; pill "Backend data" (info). Parity: the top-5 rows of f1–f6 are identical to the preview. |
| `load` with `daily`, `concentration`, `nonreg` and `groups` removed | `state:"partial"`; pill "Backend data · 11 panel(s) waiting" (warn); waiting = f5, p2, p5, p6, sp-cons, b1–b6. Each panel names its data, e.g. "Waiting for backend data · daily fnet per stock (ext.daily)". f1 waits only on Custom. f4 is drawn. |
| Brokers Chosen in backend mode without a provider | `need` event `{group:"f\|sel\|\|YP\|all"}`; f1, f2, f4 and every p-panel show "Waiting for backend data · this broker group (ext.groups)"; the status stays "ready". |
| `load` with `cr3_1d[0] = 3` | `{ok:false}`; the whole view (header, pills, tabs) is replaced by "Backend data could not be shown · The data did not match the Leaderboard contract … · ext.stocks.cr3_1d must be a share 0–1 · Retry · Show preview data" (`15_error_panel.png`). The status keeps the old `waiting` list. |
| Retry with no provider | Loads the same invalid data again: the same error. |
| "Show preview data" | Back to the preview (`state:"ready", mode:"fixture"`), but on the default **Flow** tab: the tab and filters from before the error are lost (D-07). |
| `setProvider` that never answers, `timeoutMs` 400 | During the wait the pill reads "Loading backend data…"; then the error panel says "Request timed out after 0.4s", **under the same heading "did not match the Leaderboard contract"** (D-07). |
| Two `refresh()` calls in a row | The first answer is dropped (`{stale:true}`); the second is loaded. |
| Provider answering `need.group` | It was asked `f\|sel\|\|YPPD\|all`; the group was merged and the page redrawn with no waiting panel. |
| A group request while a `refresh()` is pending | **The refresh answer is dropped and the status stays "loading"** (D-04). |
| `dispose()` | Listeners 11 → 0; `state:"disposed"`; windows, pickers and the tooltip removed; the view back to its empty skeleton. `useFixture()` afterwards boots the page again. |
| `getContext()` after a Universe pick of two sectors, then `load()` | The Universe falls back to "All stocks" (D-06). |

---

## 6. Defects and oddities (not fixed)

| ID | Severity (auditor's view) | Finding | Steps and evidence |
|---|---|---|---|
| D-01 | High (wrong figures with real data) | **Broker dates and price dates are mixed.** In the recording prices end on 17 Nov and broker data on 9 Nov; 6 price sessions (10–17 Nov) have no broker data. The contract aligns `ext.daily.*` to `series.dates` (price dates), and the page reads every daily series up to the price date `E`: Custom sums (`cSum` L202), buy days, streak and the 20/60-session segments (L3595), the derived z (`fzOf` L521), p2 (L3839). p1's universe view maps broker session j to price session `E − (FE − j)` (L6176), a shift of 6 sessions. With an honest payload (`daily.fnet` null after 9 Nov): no stock gets a z; sp-cons shows "0 stocks" with no reason; p6 prints "null of 20" and "Sell 0d"; p2's "last 5D" is Rp 0 for every sector; f1 Custom adds the nulls as 0 and still shows a figure. In preview the same mix shows as: p6 labels broker dates over price-date cells; f4 plots the net of 3–9 Nov against the return of 10–17 Nov; the f1 window shows the 17 Nov "1D" return next to the 9 Nov net; Custom fields accept dates up to 17 Nov. | `s16.json` align; `16_align_null_after_broker_date.png`; `sx_custom.py` output (r5d 10–17 Nov vs fnet_5d 3–9 Nov) |
| D-02 | High (rule R-04) | **Backend mode shows figures the page invents.** f2 for Domestic: gross = V1 − foreign, with V1 = max(20D avg, fb, fs) × 1.15 (L5887). f2 for any broker group: gross = 20D avg × max(0.02, 0.4 × a guessed group scale) + max(net, 0) (L5899). Seen in backend mode with group `f\|all\|\|\|inst`: PTRO "2.57×", buy Rp 20.8B, sell Rp 8.1B, although `ext.groups` carries no gross figure (`market: net/share/buy`, `stocks: t/n1/n5/n20/z5/pctl5`). No mark on the card. The handoff says "Mode backend tidak pernah memakai dummy". | `s15.json` flowDomBackend; `s16.json` extF2inst, groupKeys |
| D-03 | High (preview honesty) | **Flow's dummy figures carry no mark** (§4): f2's gross, f3, f5, f6, and f1/f2/f4 under a broker group. The status chips exist in the code but are never drawn. Also unmarked: p2's previous window, the p4 "Pctl vs own 252" column, p5 at 10D. | `s07.json` (Flow: only the header pill) |
| D-04 | Medium | Provider race: `needGroup` bumps the shared sequence number (B271), so a group request made while a `refresh()` is pending drops the refresh answer and leaves `state:"loading"` with the pill "Loading backend data…". The group answer is merged into `last` (the older payload). A group answer without the group returns silently (B278): the panels wait forever and no error is emitted. | `s15.json` race: `{stale:true}`, state "loading" |
| D-05 | Medium | `validate` checks less than the handoff says ("tipe angka; rentang share 0–1; ticker yang dikenal"). Not checked: number types in `daily`, `concentration` and the `nonreg` fields; the share range of `concentration.cr3`; the 0–100 range of `inst_top_share`; the length of the `brokers` arrays; `top3_*` shape; `groups` z5/pctl5 lengths and tickers; unknown `daily` tickers. A string inside `daily.fnet` passes and is then used as a number. | §5 table; `s15.json` validateBad |
| D-06 | Medium | The Universe picks (several sectors, any industry) are lost on `load()`/`refresh()`: `getContext()` has `sector` only, `set()` restores `sector` only. R-12 says "Konteks … bertahan". The Custom range is not in the context either (it survives a reload only because the app module keeps it, not through the API). | `s14.json` reload, reload3 |
| D-07 | Medium | Error state. The panel always says "The data did not match the Leaderboard contract", also for a timeout or a network error. It replaces the whole page, so the pill "Backend data failed" named in the handoff is never visible. The status keeps the previous `waiting` list. "Show preview data" returns to the default Flow tab: the tab and filters on screen before the error are lost (only a context saved by an earlier reload comes back). | `15_timeout_panel.png`; `s15.json` invalid, showPreview; `s19.json` errCtx |
| D-08 | Medium | b4 "Price" = the latest close × (1 + the crossing's premium) and b5 "Cross price" = the latest close × (1 + the weighted premium) (L6234, L6273), but the premium is against the **same-day** close. For a crossing of an earlier day the price is wrong, and the footer calls it "crossing price". | code; columns visible only above 600 / 560 px (D-15) |
| D-09 | Medium | Custom means two different windows. Default 3 Nov → 17 Nov = 10 price sessions in Flow and Participants (6 of them after the broker data), but 4 broker sessions (4–9 Nov) in Nego (`FLc` L4166), while Nego labels it "10D custom" (`WLAB` uses the price-session count, L209). | `s13.json` b2_c; `sx_custom.py` |
| D-10 | Medium (layout, at the target width) | b6 at 1440: value labels wrap to two lines (36 px high) and overlap the next row ("−Rp / 301.6B", "+Rp 113.8M"); the header "NEGO + CASH FOREIGN NET" wraps. R-14 says no overflow at 1440. | `13_b6_overlap.png`, `08_blk_scroll_600.png`; `s13.json` b6overlap |
| D-11 | Medium (layout) | Sideways scroll inside `#view`: at 390 px in Participants (409 px) and Nego (423 px), at 768 px in Participants (777 px); the card window control overflows. At 390 the sticky filter bar takes about 290 of 844 px, the tabs wrap to two lines, and b1's tile values wrap ("Rp / 254.8B"). The f4 window table scrolls 10 px sideways at 1440. | `18_390_who_scrolled.png`, `18_390_blk.png`; `s18.json`; `s06.json` f4 hscroll |
| D-12 | Medium (performance, §6.1) | A view change rebuilds every card of the tab: selecting a stock replaces the f4 scatter SVG, the f2 list, the p5 SVG and the b3 SVG (`redrawAll` L2826; node identity fails, PAGE_PERFORMANCE rule 3). Participants view changes exceed the 100 ms budget. The tables only append rows (no windowing). `resize` re-renders without a debounce. | `s17.json` |
| D-13 | Low | The orange notes vanish after a card's own Window change: f3, f5 and f6 lose "Not changed by Investor, Brokers or Broker class" (seen); f1 loses the Domestic mirror note by the same path (code). `wireCard` (L2797) re-renders the card without `ncbMark` (L6956). | `s02.json` f3_1 notes [] |
| D-14 | Low | Dead controls: the date button (chevron, looks like a menu) and "Open in Screener" do nothing. Dead code: `whoBar`'s chosen chips and Top N controls (built, not returned), `WHO.pop` / `BLK.pop` popovers, `kpis()` (no `#kpis`), `LV.fp`, `x.kp`, `fr3m`, the hidden `.meta` "20 per side" (the cards show 10) and `#secf`. | `s04.json` dateClick, scrClick |
| D-15 | Low | Columns that cannot be seen at 1440: sp-net Sector and Net 1D; sp-cons Sector, Buy days 5, Buy days 60 and Acc. days 20D; b4 Price and Foreign; b5 Cross price and Close. They are dropped below a width threshold, and these four cards have no expand window (b4 and b5 hide theirs). | LB-I59; `s13.json` b4_fwx/b5_fwx "none" |
| D-16 | Low | p1 promises a percentile (footer: "pctl = rank of the last 1 / 5 / 20-session sum among the previous 252"; "How to read": "A percentile of 90 means …"); neither the card nor the window shows one (computed at L3822, then discarded). | `s12.json` p1winTiles |
| D-17 | Low | f3: the Top 3 buyers and sellers are the 5D lists, shown unchanged under 1D, 10D and Custom. "Imbalance" is score ÷ 50 clamped, not the (B − S) ÷ (B + S) its text states. In preview the same broker can be both a top buyer and a top seller (WMUU: YP in both; `pick3` L338). | `06_win_f3.png`; `s06.json` f3.first |
| D-18 | Low | Window search with no match reads `No stock matches “”.`: the message is written at draw time with the old query (L3340). | `s06.json` searchNone |
| D-19 | Low | Custom date fields: an emptied start silently jumps to 22 Aug 2025 (297 sessions); "1 sessions"; a start after the end is moved without a word. | `s06.json` winCustom* |
| D-20 | Low | b1 and b3 history: every window before the first stored event counts as zero (L4707), so with a short event history "× own 1Y avg" is inflated and the percentiles are low. There is no minimum and no "—". | code; ties to Q5 |
| D-21 | Low (a11y) | The focus falls to `body` after Enter or Space selects a row (the row is rebuilt). Tabs have no arrow keys, `aria-controls` or `tabpanel`. Treemap tiles and scatter dots cannot be reached with the keyboard (the scatter search helps). Chart SVGs have no role or label. Pickers use `aria-modal=false` with no focus trap. No `aria-live` for the status. Drawn targets are 22–28 px at 390 px. | `s05.json`, `s19.json` a11y, `s18.json` targets |
| D-22 | Low (design system) | The page forces the light theme and ignores `edge-auth-monitor-theme`. With `data-theme=dark` the tokens switch, but the chart literals (`#f2f2f2`, `#d4d4d4`, `#17348c`) stay light (`19_dark_attempt.png`). Company names "Pt …" are not shown as "PT …" (AADI, DKHH, YUPI). The p6 window streak uses an ASCII "-20". Selected rows use `.sel` / `.pk`, not `tr.on`. | `s19.json` |
| D-23 | Low | The same sector click means two things: in the p2/p3 card it sets the global Universe (Flow and Nego change too); in the p2/p3 window it only lists the sector's stocks. | LB-I46, LB-I81 |
| D-24 | Low | A Ctrl + drag that starts outside the plot zone selects page text instead of zooming. "Reset zoom" covers the labels in the top-right corner of a zoomed scatter. The two per-session charts behave differently: b1 zooms with the wheel and swallows a wheel-down at full view (the page does not scroll under the pointer), while p1 has no zoom. | `20_p5_box.png`, `20_p5_box2.png`, `s21.json`, `s21b.json` |
| D-25 | Info (privacy) | The HTML carries the recorded `/api/v1/auth/session` answer of edge-bff-dev (authenticated, a login and a username, an owner key, a 26-character CSRF token, plan and access fields) and `/api/v1/preferences` (watchlist id, model choice), served by the pack shim. No values are copied here. The file should not travel beyond the user; the built page does not need any of it. | `edge-pack-data` responses 2 and 5 |
| D-26 | Info | One console error on every load: `file:///favicon.svg?v=20261103 net::ERR_FILE_NOT_FOUND`. No page errors in any run. The prototype made no network request (every run `req: []`). | every `s*.json` log |
| D-27 | Info (docs vs code) | data-mapping: f4 "tag z/persentil" (not shown); "Index column hidden until present" (shown with a message); b6 Regular side "from series.flow" (from `day.stocks.fnet_*`). The contract `version` is 1.2, the API says "1.0". `exportExt` sends `brokers.code` only, so a parity replay disables Nego's Broker class. | §3 |
| D-28 | Info | f5 Custom can never be filled in backend mode: the page asks `ext.concentration["c"]`, which the contract does not define (windows 1/5/20). Not stated in data-mapping. | NEED L2692; `s15.json` |
| D-29 | Low | Backend wording: replacing "dummy" with "backend" gives "Sector percentile: backend" and "Daily split per stock: backend"; the sp-cons note still says "† dummy" while the column shows "—". | `s15.json` whoBackend; `s16.json` spconsBackend1920 |
| D-30 | Low | f1's "Total ±Rp" is the total of the tiles shown (10 in the card, 20 in the window: +806.9B vs +845.2B), but it reads like the total of all net buying. | `s06.json` f1.chartHeads |
| D-31 | Low | Hover help is uneven: the p6 cells use native titles only; the b4 rows have no tooltip; the Flow rows show only who the stock is, not the figures. | LB-I53, LB-I67 |

### 6.1 Speed against `PAGE_PERFORMANCE.md` (real stock count: 833; Nego events dummy: 4,042)

Measured in the page from the click to two animation frames, median of 3–5 runs, 1440×900 (`s17_perf.mjs`).

| Action | Budget | Measured | Verdict |
|---|---|---|---|
| Flow: select a stock (all cards redrawn) | view ≤ 100 ms | 39 ms | ok, but rebuilds the charts (rule 3 fails) |
| Flow: Map / Table; card window; Custom | view ≤ 100 ms | 33 ms | ok |
| Flow: open a window; sort in a window | view ≤ 100 ms | 67 ms; 63 ms | ok |
| Flow: Liquidity; Investor; Broker class | local filter ≤ 250 ms | 55; 58; 51 ms | ok |
| Tab Flow → Participants, first time; back to Flow (cached); Participants again | view ≤ 100 ms | 119; 26; 50 ms | first open over budget |
| Tab to Nego, first time | view ≤ 100 ms | 81 ms | ok |
| Participants: select a stock | view ≤ 100 ms | **147 ms** | over; p5 SVG rebuilt |
| Participants: p3 window; table sort; open the p5 window | view ≤ 100 ms | 99; 67; **117 ms** | p5 window over |
| Participants: Investor; Broker class; Liquidity; sector click | local filter ≤ 250 ms | 133; 136; 134; 129 ms | ok |
| Nego: Board; Per stock; Broker class; Liquidity | local filter ≤ 250 ms | 66; 83; 83; 82 ms | ok |
| Nego: select a stock; b2 window; b4 sort | view ≤ 100 ms | 86; 67; 33 ms | ok, b3 SVG rebuilt |
| A Chosen group answered by the provider (reload of the whole page) | worker filter ≤ 1 s | `load()` 430 ms with the 43 MB export | ok here; the real payload over a network was not measured |

Long tasks: 113 and 119 ms during an Investor change on Participants. DOM: 9,075 nodes (Participants 5,504). Load:
DOMContentLoaded at 574 ms for the 2.1 MB file.

---

## 7. Questions for the user

### Q1. "Acc. days 20D" in the table "Most consistent buying"

- **What it is.** On the Participants tab, the table "Most consistent buying" lists the stocks the chosen group bought
  over the last month, with "Buy days 20" (in how many of the last 20 sessions the group was a net buyer), "Streak" and
  "Net 1M". The prototype has one more column, "Acc. days 20D" (accumulation days), whose meaning was never written down
  (calculation-spec, open decision 1).
- **The facts.** In the preview the column is a made-up percentage close to Buy days 20 (e.g. MAPA 20/20 → "100%"),
  marked †. With backend data it shows "—". It only appears when the card is at least 540 px wide: at 1440 px it is
  hidden, at 1920 px it shows.
- **Why decide now.** The backend cannot compute a figure without a definition, and an unexplained column next to "Buy
  days 20" invites confusion.
- **Options.**
  - (A) Drop the column: Buy days 20 already answers "on how many days did they buy".
  - (B) Define it as the days where the group was a net buyer **and** the price closed up (buying into strength).
  - (C) Define it as the days where the group's net buy was at least a set share of the stock's value that day (e.g.
    5 %), so small buying days do not count.
- **Recommendation.** A for the first build; B or C later if you want a stricter measure.

### Q2. Who keeps the broker class list (institution-heavy / retail-heavy / mixed), and the Domestic/Foreign side of each broker?

- **What it is.** "Broker class" (Flow, Participants, Nego) and the f6 card "Institution vs retail" sort brokers by the
  clients they usually serve. The Brokers dialog also colours each code Domestic or Foreign (calculation-spec, open
  decision 2).
- **The facts.** The prototype has only 25 dummy codes, with a class and a side drawn at random. The contract asks the
  backend for `ext.brokers.cls` and `ext.brokers.type`. Without them, the Nego class buttons are disabled and the side
  is guessed from the crossings.
- **Why decide now.** f6 and three filters depend on the list. A wrong list moves every institution-vs-retail figure,
  and changing it later changes the history.
- **Options.**
  - (A) A list you approve, kept as a dated file in the repository, reviewed on a fixed date (e.g. every quarter).
  - (B) Derived from data with a stated rule, if the database holds the client type per broker transaction (the Broker
    P&L work reads an investor type and a client type per broker side; the database mapping agent can confirm).
  - (C) A mix: derived by the rule, then reviewed by you.
- **Recommendation.** C, with each change dated so old figures can be explained.

### Q3. How the "Chosen" broker groups reach the page

- **What it is.** Brokers → Chosen lets anyone pick any set of broker codes. Each set is a new group whose figures
  (per session, per stock, per day) must be computed (calculation-spec, open decision 3).
- **The facts.** The prototype asks the host for each new group (`need` event → provider) and then rebuilds the whole
  page. With the exported payload one group weighs about 2.5 MB. The request path has a defect (D-04: a group asked
  during a reload freezes the status on "Loading").
- **Why decide now.** The page rules say a page reads prepared files or a worker, never the database per click
  (PAGE_PERFORMANCE rule 1).
- **Options.**
  - (A) A worker that holds the broker summary in memory and computes a group on request (as the Broker P&L worker
    does), with a cap on the number of codes.
  - (B) Pre-computed files for a fixed menu of groups only (no free choice).
  - (C) Free choice limited to one broker at a time, pre-computed per broker.
- **Recommendation.** A, within the 1-second worker budget.

### Q4. When to send the daily series that the "Custom" window needs

- **What it is.** "Custom" lets the user pick two dates on f1, f2, f3, f5, f6 and several Participants and Nego panels.
  It needs a figure per stock per session: foreign net, gross buy, the top-3 score and the institution-retail score
  (calculation-spec, open decision 4).
- **The facts.** Exported from the preview, these four series weigh 18.8 MB for 833 stocks × 300 sessions (the handoff
  says about 22 MB in total); the foreign net alone is about 4.7 MB. f5 Custom has no data path at all (D-28). One
  Custom range is shared by every card and tab, and it counts different sessions in Nego than elsewhere (D-09).
- **Why decide now.** It sets the size of the first load and the backend's work.
- **Options.**
  - (A) Send the foreign net at once and the other series only when Custom is chosen.
  - (B) Send everything at once.
  - (C) Keep Custom only on f1 and the Participants panels, and drop it from f2, f3, f5 and f6.
- **Recommendation.** A, plus a decision on f5 (drop Custom there, or ask the backend for a concentration figure per
  range).

### Q5. How far back the Nego / Cash crossings must be kept

- **What it is.** "Non-regular value vs own history" (b3) and the b1 percentiles compare today's Nego + Cash value with
  the stock's own past year (calculation-spec, open decision 5).
- **The facts.** The page treats every window before the first stored crossing as "no crossings" (D-20). With only a
  few months stored, the "× own 1Y average" would be too high and the percentiles too low, without a warning.
- **Why decide now.** It decides what the backend stores and whether b3 can ship at launch.
- **Options.**
  - (A) Keep at least one year plus the longest window (about 275 sessions) before b3 is shown, and show "—" below that.
  - (B) Keep everything from the start of the broker data.
  - (C) Show b3 with whatever history exists, with a note "history from <date>".
- **Recommendation.** A; B if storage allows.

### Q6. Which date the flow figures are "as of" when broker data is older than prices

- **What it is.** The header shows two dates: "Prices to Tue 17 Nov" and "Broker data to Mon 9 Nov". Every foreign or
  broker figure stops on 9 Nov, while returns and closes run to 17 Nov.
- **The facts.**
  - f4 compares the net of 3–9 Nov with the return of 10–17 Nov.
  - The Custom range goes to 17 Nov.
  - The daily series are aligned to price dates. When the backend sends no value for 10–17 Nov, z-scores, buy days and
    sp-cons disappear and p6 prints "null of 20" (D-01).
- **Why decide now.** The contract's alignment rule has to be fixed before the backend builds the daily arrays.
- **Options.**
  - (A) Every flow figure and daily array follows broker dates, and a flow card's returns are taken over the same
    broker window, with "as of 9 Nov" on the card.
  - (B) The page waits until both dates match and shows the older complete day.
  - (C) Keep the mix, with a warning on each card.
- **Recommendation.** A.

### Q7. Gross buy and sell for Domestic and for broker groups (card "Foreign buy ÷ sell")

- **What it is.** f2 ranks stocks by buy ÷ sell. With Investor = Domestic, or with any broker group, the page needs the
  group's gross buying and selling per stock.
- **The facts.** The contract sends gross figures for foreign investors only. For Domestic the page builds them from
  an invented total (20-day average value × 1.15); for groups from a guessed share of the value. It does this in
  backend mode too, unmarked (D-02).
- **Why decide now.** Without a source the card shows numbers that are not data.
- **Options.**
  - (A) The backend sends gross buy and sell per stock for each group (and Domestic = the stock's real value traded
    minus the foreign gross).
  - (B) f2 shows "Foreign only" and waits for any other filter.
  - (C) Hide f2 when the filter is not Foreign.
- **Recommendation.** A for Domestic: it is exact (domestic buy = the stock's value traded − foreign buy, domestic sell =
  value traded − foreign sell), provided the value traded per stock and session is available (the database mapping can
  confirm). B for groups until a worker can compute them (Q3).

### Q8. The date button and "Open in Screener" in the header

- **What it is.** Two header buttons: "Tue 17 Nov · Close ▾" and "Open in Screener".
- **The facts.** Neither does anything in the prototype (D-14). The date button looks like a menu.
- **Why decide now.** The build needs either a behaviour or a removal.
- **Options.**
  - (A) The date button picks an earlier published day (the overview publishes one file per day; the broker figures
    would need the same); "Open in Screener" opens the Screener with the current universe and filters.
  - (B) Remove both for the first build.
  - (C) Keep the date as a plain label, without a menu, and remove "Open in Screener".
- **Recommendation.** C for the first build, A later.

### Q9. Columns that only appear on wide screens

- **What it is.** Four cards are plain tables without an expand window: "Group net per stock", "Most consistent
  buying", "Every crossing" and "Premium and discount crossings".
- **The facts.** At 1440 px they drop columns to fit: Sector, Net 1D, Buy days 5/60, Acc. days, the crossing Price,
  the Foreign column, Cross price and Close. These columns cannot be seen anywhere at that width (D-15).
- **Why decide now.** It is a layout decision for the build.
- **Options.**
  - (A) Give these four cards an expand window like the others.
  - (B) Let the tables scroll sideways inside the card.
  - (C) Drop those columns.
- **Recommendation.** A.

### Q10. How the preview should mark made-up figures

- **What it is.** The prototype mixes real overview data with made-up figures. The header pill says "dummy where
  marked".
- **The facts.** Participants and Nego say so in their footers. The Flow tab says nothing on f2's gross, f3, f5, f6,
  or on any broker group (D-03).
- **Why decide now.** The prototype is what reviewers look at before the backend exists. A reader can take f3–f6 for
  data.
- **Options.**
  - (A) A small "dummy" chip on each card that has made-up figures (the code already has these chips, unused).
  - (B) Keep only the header pill.
- **Recommendation.** A. It matters for the prototype only: the built page never shows dummy figures.

---

## 8. Not exercised, and why

- **A real backend and network timing.** No endpoint exists. Backend mode ran on the preview's own export and on
  payloads built by the test scripts (§5).
- **Touch, pen and a screen reader.** Only a mouse and a keyboard were used, in headless Chromium. The 44 px hit areas
  under `pointer: coarse` were not checked.
- **Safari and Firefox.** Not tested.
- **The pack's `edge-pack-hold` loading state.** It is part of the offline shim, not of the page.
- **A full keyboard focus-trap cycle in windows and pickers.** 25 Tab presses stayed inside a window; wrap-around at
  the end was not reached.
- **Every window of every card under every filter.** Each window was opened at defaults, and the Flow windows were
  also opened under Domestic and a broker class.
- **The tests the handoff names** (`tests/run_tests.py`, INT/PAR/LIF/CON/GAT/DER/VIS ids). That file is not among the
  inputs, so the register's "Done" statuses were checked by hand against the behaviour above, not by re-running them.
