# EDGE page performance: rules, budgets and checks

A living document. The user, 2026-12-06: "page performance ini bukan suatu yang fix, dalam artian pasti akan diupdate
seiring dengan pengkinian atau reperform atau reperformance dalam hal load data di front end. Ini adalah initial starting
point. Untuk kedepannya nanti akan bisa diupdate performance MD supaya ketika load page less than 1 millisecond."

**Architecture reference** (the user 2026-12-11: "update page_performance MD sebagai dokumen reference arsitektur"):
`PAGE_LOAD_ARCHITECTURE.md` is the map these rules are applied on: the steps of a load from the address to the figures,
who answers each, what the browser and the servers keep and for how long, how a read starts with its document, how a
growing file is published in parts, and the checklist of a new page's load. This document says what must hold (rules,
budgets, checks); that one says how the system is built to hold it. A change of how a page loads updates both.

It applies to every EDGE page (`apps/edge-bff/<page>`, the shell and its windows), new or changed. The budgets below are
the **current ceilings** (the slowest each action may be, not a target: a page stays as fast as it is, and a change that
crosses a ceiling fails its guard), measured on the pages that exist; each later round tightens them toward the user's direction
(a page that loads in under 1 ms). A change that makes a page slower than its budget is a defect, recorded in
`ERRORS_AND_SOLUTIONS.md` like any other.

**How an instrument loads fast, from the database to the candles** (the user 2026-12-26; in Indonesian): section 7. The architecture end to end,
what was changed and what it gained, how to find a slow part, the failures and their cures, the tests, and how another site
(edgefinance.id) copies it.

## 1. Budgets (adopted 2026-12-06, the user: "Oke, kalau gitu"; measured 2026-12-06)

Measured on the Broker P&L page at its real size (849 stocks, 3M), Chromium, from the click to the next painted frame
(the page agent's `timing3.mjs`, the look check's V3-V4 guards; ERRORS M597, M599, M601).

| What | Budget now | Measured now | Where it was before the fix |
|---|---|---|---|
| A view change (select a row, sort, fold a panel, open a group, Top N, zoom) | ≤ 100 ms | 14-43 ms | 162-413 ms |
| A filter whose data the page holds (Show, Investor, Universe, Accumulation) | ≤ 250 ms to the new figures, pressed state in the next frame | 82-156 ms | 401-459 ms |
| A filter answered by a worker (Behaviour, Broker) | pending shown at once; ≤ 1 s to the figures | 652 ms (incl. the page's 400 ms wait) | 1,096 ms |
| A period change (a new published file) | ≤ 250 ms | 101 ms | 555 ms |
| A worker answer under load (20 different asks at once; the Leaderboard's Flow tab 0.66 s and 1.0 MB since it asks its groups without the daily series, 1.18 s and 11.2 MB with it, synthetic data, UD951) | all answered, ≤ 2 s | 20 of 20 in 1.41 s | 9 of 20 refused |
| One stock opened for the first time (its files read from storage) | ≤ 2.5 s (open: UD141) | 1.5-2.5 s | 4.0 s |
| The same stock opened again | ≤ 400 ms | 230-310 ms | 212-346 ms |
| A frame of a chart's glide, on **every chart that glides** (C15 of CHART_INTERACTIONS.md: a wheel's zoom, a throw, a reset; adopted by the user 2026-12-18, CP75: "Berlaku untuk semua chart yang beranimasi", "tambahkan aturan ni juga ke page_performance"; first measured on the Pattern Scan chart, EXEC-CHART-PATTERNS PS-B2, 2026-12-18: each animation frame that moved the view, at a 4x slower processor, `pattern_scan/tests/look/check.mjs` G1, the best of three glides) | nine frames in ten ≤ 16.7 ms (one 60 Hz frame), none over 33.4 ms; the same svg; nothing measured while the view moves (rule 3) | median 5.9-7.6 ms, max 9-13 ms (1.2-2.0 ms median at full speed) | max 28-84 ms, 15 of 18 frames over 25 ms; a new svg and hover layer each frame, 448 getBBox in a notch's glide |
| The new Screener (EXEC-SCREENER-SIMPLE stage 3; measured 2026-12-26 on this repository's container: the page, edge-bff and the service on the real table of 862 stocks, `4 processors`, no network between them) | the budgets above: a view change ≤ 100 ms, Screen now ≤ 250 ms with its answer, the first rows ≤ 1 s | first rows 135-167 ms after the document (282 KB on a first visit, 46 KB after it), Screen now 37-50 ms, a sort 13-19 ms (100 rows: 31-40 ms), the Add window 26-45 ms | new |
| The Terminal: a drag or a wheel zoom of a chart, every frame (lightweight-charts; EXEC-REFINE-17DEC RF44, ERRORS M1006, the user 2026-12-19: "15M layoutnya lag"; measured on the beta's data, the user's layout of two charts, AALI D and 15M with Sync Crosshair, at a 4x slower processor; `view_work_check.mjs` W1-W5 counts the work per frame on the fixture) | the glide-frame budget above; no work that follows the view while it moves (it is made at rest, and only where it shows) | 15M drag median 16.7 ms, nine in ten within 33.4 ms (not yet 16.7: open item below), max 66.6 ms, no long task; 15M wheel median 16.7 ms, max 33.4 ms, no long task; 1D drag 0-10 long tasks (the charts' own canvases are the rest) | 15M drag median 33 ms, 63 of 140 over 33 ms, 8 long tasks; 1D drag 42 long tasks (2.4 s), hover 52 |
| The Terminal: the ticker search, a letter typed or a market chosen (EXEC-CRYPTO-PAGES T2, ERRORS M1151, 2026-12-25; the stand-in with lists of the real size, 962 stocks and 493 assets, `look_check_assets.mjs` E1, best of 5) | ≤ 100 ms (a view change) | 49-75 ms at 1,455 rows; the page holds 60 rows until the list is scrolled | 157-243 ms at 962 rows (every row written on each keystroke, each looking its own place up) |
| The Terminal: a timeframe switch, a ticker switch and a live price change (EXEC-REFINE-17DEC RF49, ERRORS M1012, the user 2026-12-19: "15 M 5 M jadi lebih ga smooth dibanding daily/ weekly", "1 jam juga jadi lama"; measured on the beta's data, the user's layout with Chart Patterns, AALI, the processor at normal speed; `view_work_check.mjs` W6/W7 hold the rule on the fixture) | no computation that grows with the candles held on the page for a frame or more: it runs in the Web Worker (rule 9); a live price change no long task | longest block: switch to 1H 172 ms, 15M 140, 5M 116, D 78, W 72; a live change 0 on every timeframe; a 15M ticker switch 212 ms; the Terminal opened again 90 ms | switch to 1H 653 ms, 15M 571, 5M 594, D 253, W 224; a live change 378-434 ms on 1H/15M/5M, 199 on D; a 15M ticker switch 764 ms; opened again 422 ms |
| The Terminal: the pointer going to and fro while a coin's price and futures figures move (UD1044, ERRORS M1703, the user 2026-12-29: "Lagi hover nih kiri kanan, ada harga update, kayak nge-freeze sedikit dan tidak smooth"; 5M, 10,169 candles, a price every second, the figures every 10 s; `derivatives_check.mjs` "a moving price under the pointer") | no frame over 100 ms, nine in ten within 33 ms, on this repository's container (it has no graphics card) | the longest: six futures indicators 50-67 ms, six price indicators 67-83, five heavy ones of EDGE 83; at half the speed 100 ms | 733-750 ms; 150; 267; at half the speed 1,933 ms |
| The shell: a switch to a page kept in a workspace tab (EXEC-WORKSPACE-TABS, beta data, 2026-12-10; every open tab kept since UD202, `933c7edd`, ERRORS M655: hidden pages send nothing, 0 requests in 180 s, and cost the browser about 40 MB per Terminal, 1-6 MB per light page; guard in `tests/test_workspace_tabs_browser.py`) | ≤ 100 ms (a view change) | 18-32 ms; to and from the Terminal, which hides the left menu, 240-315 ms at a 4x slower processor (2026-12-24, ERRORS M1109; it was 475-616, 101-131 ms at full speed: the hidden pages laid themselves out too); a stock and four coins with live prices, one change a second each, at a 4x slower processor: 70 ms median, 143 at the 90th percentile (2026-12-26, ERRORS M1171; it was 669 and 916: the hidden ones went on drawing) | 0.4-1.7 s (the page started again on every visit) |

## 2. Rules

1. **Data comes prepared.** A page reads files the publisher wrote (by sha256, cached by the browser) or answers a
   worker computes from memory (screener-worker, broker-pnl-worker, backtest-worker); a list's live quotes come from
   Redis, each ticker read at most once per 5 s per process whatever the number of pages (`/api/v1/live/quotes`,
   EXEC-TERMINAL-ALERTS A7), and the pages write the new figures in place. It never asks PostgreSQL per user
   request for its figures. A computation over many stocks runs in a worker, not on terminal-api's database
   (EXEC-BROKER-PNL BP-SVC: 9 of 20 refused through PostgreSQL, 20 of 20 answered by the worker).
2. **Independent reads start together; CPU work leaves the request's event loop.** A server route that needs several
   files reads them at once and inflates, builds and compresses in a thread; a finished answer is kept and sent again as
   it is (M601). An answer of more than a few MB is not parsed in the server at all but in a process that ends
   (`app/aside.py`, ERRORS M1715): what the parsing takes is never given back to the system. A page starts at once every file read whose name it can already tell (from the index), not after
   another file answers; a guess not taken is dropped (`apps/edge-bff/shared/early-read.ts`; ERRORS M651 A, the user
   2026-12-11: "ok bangun A B C"). The shell does not wait, before it starts a page, for what that page does not read
   (M651 B: the preferences come in the session answer, the model list is not waited for). A read whose address the
   server can tell when it answers a document is named in that document, so the browser starts it with the document
   instead of after a script ran: the shell's page names its session and configuration reads and the files of the page's
   frame, a frame's document names the index it reads first (only to a session that may read it; the Terminal's first
   reads leave with the shell's own, as its last opening asked them, UD601;
   `apps/edge-bff/app/shell_files.py`, `main.py` `page_app`; ERRORS M653 items 1 and 2, the user 2026-12-11: "A dan B
   bangun"). A new page family gets its hint by registering its index route (`app/pages.py` `routes`), nothing else.
   A file that grows with history is published in parts: the part the first view needs, read with the index, and the
   rest read after the first paint and built in slices; a view the rows held cannot answer says it is loading and shows
   no count or list short (Corporate Actions, `corp_actions-recent` and `corp_actions-older`: M653 item 5).
3. **Two kinds of drawing.** New data (a filter, a period, a file) may redraw what shows it. A view change (selection,
   sort, fold, open, Top N, zoom, hover) updates only the nodes that show it; it never rebuilds the page, the table or a
   chart it did not change (M597). Charts are drawn once per data; a folded panel draws when it opens.
   A change of what the page is about, such as another ticker or timeframe, is a drawing too, not a new load of the page
   (KS-24, ERRORS M1086): the data is read while the old picture stays, then the parts it feeds are built again; only a failure
   loads the page. What a person sees empty in between is a defect (the Screener's chart, M1087).
   One drawing reads the page's measures first and writes after them (ERRORS M1089): a width or a height read between two writes
   makes the browser lay the whole table out again (Corporate Actions: 32 layouts for one period press, now 7). Check: the
   layouts of a press counted in the browser (`corp_actions/tests/look/check.mjs` M1089).
   A glide or a drag of a chart is such a view change on every frame: only the picture moves; an overlay, a hover layer,
   a list or a count that follows the view is kept while it moves and drawn once when it rests (`shared/chart-zoom.ts`
   `viewMoving`, `atRest`), a text width is measured once, and an attribute or a style is written only when its value
   changes (M704). What follows the view is made only in a part that shows: a chart frame of the grid has no Flow Timeline,
   events layer or right panel, a folded panel draws when it opens (ERRORS M1006). A drag sends the crosshair on every frame too: what
   answers the crosshair writes nothing while its candle is the same, and never reads a width or a height after writing; the browser
   says when a size changed (ResizeObserver). Two legends that did took a third of a drag's work (ERRORS M1095;
   `kept_view_check.mjs` 9). A library that asks for the data on every move gets one copy, made again only when the series
   changes (`terminal/src/data/barsOnce.ts`, ERRORS M1109: the drawing tools copied 6,103 candles about 14 times a pointer move).
   A drawing whose pieces grow with what is in sight (a heatmap) is a picture, a point for each candle and step of price, made in tiles, two in a frame at most, and stretched at every drawing; the picture of before stays until the
   next is whole (`terminal/src/app/lab/deriv/liqLevelsPaint.ts`, ERRORS M2087: 84 ms a frame of a zoom at a 4x slower processor, 69 after, 58 without it).
   A page that is hidden keeps its size, so a room that changes under another page does not lay it out
   (`shared/workspace-tabs.ts` `holdWidth`, M1109). Every chart that glides meets the glide-frame budget of section 1 (CP75, the user 2026-12-18: "Berlaku
   untuk semua chart yang beranimasi"): nine frames in ten within 16.7 ms and none over 33.4 ms at a 4x slower processor.
   A drag of a control is such a view change on every frame too (a table's column border, a splitter, a panel's or a
   window's edge or corner; ERRORS M972, the user 2026-12-19 on the Corporate Actions column drag: "masukan ini ke page
   interaction dan slop, untuk pastikan tidak terjadi lagi"): the pointer sends more moves than the screen draws frames, so
   the moves are gathered and the last one is applied once per animation frame; what does not move is measured once when
   the drag starts (the other columns' widths), not on every move; a fit that depends on the end state (rows cut to whole
   rows, a table's width, a list's height) runs once when the drag ends; an observer does not redo in the same frame what
   the drag's update did. Check: the drag over 60 moves at a 4x slower processor, at most one long task in two moves and at
   most 25 ms of layout and style per move (`corp_actions/tests/look/check.mjs` M972). Measured the same way: the Terminal's left menu edge (RF33,
   `tests/test_terminal_room_browser.py`: revealed 0 long tasks and 9-11 ms a move; pinned 6-8 long tasks and about 10 ms, the
   pinned page's room given once at the end, since moving the Terminal's frame every frame measured 24-29 ms a move).
4. **Long lists draw what is visible.** A table or list over about 160 rows draws the rows in view plus a margin, keeps
   the column widths and the scroll height, and keeps the keyboard and the jump search working past the drawn rows
   (M599). A scroll writes only the rows that come and go: the rows that stay keep their elements and the columns their widths
   (ERRORS M1109: the Pattern Scan list wrote 50 rows and every column each frame, 31-42 ms a frame; now 17). A shorter list may draw
   the rows in view first and the others right after that picture, one empty row standing for them (Corporate Actions, 200 rows).
5. **Measure at the real size.** Timings and guards run on data of the production size (for Broker P&L 849 stocks, not
   a 312-stock fixture; the user, 2026-12-06: "take this account di page performance"). A fixture that is smaller than
   production does not prove a budget.
6. **Cache by content.** Published files are addressed by sha256 and cached for good; indexes are `no-store`; a server
   cache is keyed by the content it was built from, so a new publication is never hidden. A file that changes only at a
   deploy is asked for under a name that carries its content hash and kept for good (the shell's scripts,
   `/edge-app.js?v=<hash>`, as the pages' bundles are); the document that names it is revalidated (ETag, a 304 when
   unchanged), never `no-store` (M653 item 1). An answer that is the same for many requests and costs a read elsewhere is
   kept by its content (terminal-api's logo bytes by sha256, M653 item 4) or answered 304 by its ETag (the Backtest's and
   the Screener's catalogs, M653 item 7). The limit of this rule: a session's own JSON answer on an `/api` route is
   `no-store`; the browser may keep only the page files and the answers of `KEPT_BY_BROWSER`
   (`tests/test_two_users_every_route.py`, access_tiers CONTRACT.md), `private, no-cache` with an ETag, and an answer
   joins them only by the user's decision (the catalogs: UD200, "Ok 1").
7. **Prefetch within the quota.** A read that counts against a plan's Terminal quota (tickers and files per hour) is
   not prefetched speculatively; prefetch only what the user is about to open (a pressed row) or what a service account
   reads. A read no plan counts is made before the press (KS-13; ERRORS M1087, M1088, the user 2026-12-24: "Bangun
   keempatnya"): the pointer or the focus resting 40 ms on a row or a tab starts what its press will ask (a pointer that only
   crosses starts nothing), the press takes that same request, and an error of a read made ahead is never shown (the press asks by
   itself). Where one worker or one lane answers, the press comes first: a read made ahead waits, or stops, while a press is
   being answered (`screener/src/preview-ahead.ts`; `leaderboard/src/data.ts` `ahead`).
8. **Numbers in one formatter.** A long table formats its numbers through one shared formatter, not one per cell
   (M599: 36 ms per sort).
9. **Work that grows with the data does not hold the page.** A computation over a page's whole history (an indicator over
   every candle, a pattern scan) that takes a frame (16.7 ms) or more, measured in the viewer's own browser, runs in a Web Worker
   and is drawn when its answer comes; the page keeps answering the mouse meanwhile (EXEC-REFINE-17DEC RF49, UD513 A, the user
   2026-12-19: "jalankan 70% dan perbaikan 15 dan 5 menit ... 1 jam juga"; ERRORS M1012: the Terminal's Chart Patterns held it
   0.55 s at a 15M switch and at every live price change). Decided by the measured time, never by a name
   (`terminal/src/app/offCompute.ts`); a loop over every candle is a plain loop, not a function per element (`data/live.ts`
   `onTheCandles`: 134 ms to about a tenth). Check: the page's work at a switch and a live change counted with its marks
   (`view_work_check.mjs` W6/W7) and measured on the real data (rule 5).
   Work that comes with each live price: rule 13.

10. **What repeats rests while nobody sees the page.** Every open tab of EDGE stays loaded and they share one thread, so a clock,
    a poll or a stream asks `apps/edge-bff/shared/seen.ts`, never `document.visibilityState` (which calls a tab of EDGE that is not
    shown visible): `everySeen` for a poll, `onSeen` to rest and to catch up in one piece when the page is seen again. Check: the
    page in a tab that is not shown, its stream running: it draws nothing, and shown again it is on the newest values
    (`tests/test_tabs_live_browser.py`; ERRORS M1171, the user 2026-12-26).
11. **A request that a person waits for reads nothing it could already hold.** The bucket stands in another region (about 0.45 s a
    read): which publication is current is read in the background (`apps/terminal-api/app/bucket.py` `keep`), for every shelf
    (ERRORS M1170), and so are a publication's file lists (`read_ahead`, M1173). A new source on the path of a page's opening is
    counted in reads and in seconds before it ships.
12. **What was open a moment ago comes back at once** (the user 2026-12-26: "Hampir sekejap ... bukan hanya untuk kripto, tapi juga untuk
    aset saham"). A view that comes back (a ticker, a timeframe) is drawn from what the page holds, and asked again beside it: the
    answer counts the opening, and a newer publication or a right that is gone takes the place of what was drawn. What may be behind
    (a live candle that can have opened since) is waited for, never drawn as the newest. What is held has a limit in bytes and is let
    go in a tab put away (`terminal/src/data/live.ts` `VISITS`). Check: `ticker_switch_check.mjs` paths 8 and 9 (ERRORS M1173, M1174).
13. **A live figure costs what changed, never what is there** (UD1044, ERRORS M1703; the user 2026-12-29: "Lagi hover nih kiri kanan, ada harga update, kayak nge-freeze sedikit dan tidak smooth", and
    "Dokumentasikan reason dan perbaikan ini ... Agar pembuatan page-page selanjutnya hal yang seperti ini diperhatikan"). For every page whose figures move while it is open: a chart, a table, a board, a header with a price.
    **Why it froze:** the page draws, calculates and follows the pointer in one line of work, one after the other. Whatever a live update does holds the pointer for as long; and an update that is cheap once is not when it
    comes every second, for every indicator, over all 10,000 candles. Six indicators held it 0.75 s. What it did, and what is done instead:

    | What the update did | It cost | Instead | In the code |
    |---|---|---|---|
    | gave every line its whole history again, for one new candle | 80-130 ms an indicator, of which the formula was 10 | compare with what is drawn and give the points that differ; all of them only when more than a few do | `terminal/src/app/seriesPoints.ts` `setPoints` |
    | set colours, titles and formats that were so already | 3 ms each: the library measures the pane again and looks for the line under the pointer | set an option only if it differs | `seriesPoints.ts` `setOptions` |
    | refreshed all parts in one piece when one answer came | 250-600 ms at once | one part between two frames; all at once only for the first picture, which is waited for | `firstView.ts` `betweenFrames`, `indicators.ts` `derivApi.again` |
    | refreshed parts that do not read what changed | the futures indicators every 3 s with the price, for nothing | a part is refreshed by its own data, not by every tick | `indicators.ts` `ctx.liveIndicators` |
    | wrote the legends once for every line that got data | as many times as there are lines | once a frame, with the newest | `flow.ts` `underPointer` |
    | made all rows anew, and counted five days where the last candle was asked | 40 and 30 ms | what does not change is kept; a sum is made for the candles asked | `data/derivativeRows.ts` |

    A table or a board is the same: the cell whose figure changed is written, not the row and not the list (rule 3), and several figures of one moment are written in one frame.
    How the cause is found: take the parts away one by one until it is smooth (no price, no indicators, one, six), then a profile of the page with the pointer and the price both moving. A cure is measured alone, then all together.
    What is given in parts must end as the picture drawn from nothing: compare the two, pixel by pixel. Check: section 3, "A live-pointer guard".

## 3. Checks every page carries

- **Timing guards** in the page's look check at the real size: one per row of the budget table that the page has (a
  view change, a local filter, a worker filter, a period change). A guard fails above its budget.
- **Node-identity guards**: a view change keeps the scatter, the table and the charts as the same elements (Broker
  P&L LU1-LU4).
- **A load test** for any worker the page asks (20 different asks at once).
- **A first-paint guard** for a page with parts that depend on what the person holds (KNOWN SLOP KS-33, ERRORS M821):
  opened in the browser as a visitor, a Free and a Paid principal, no such part changes after it was first drawn, it is
  drawn before the data where the page can tell it, and the page reads its session once per load (the shell's answer).
  The Terminal's: `apps/edge-bff/tests/test_rights_first_paint_browser.py`.
- **A glide-frame guard** for every chart that glides (CP75): the page's look check zooms with the wheel, throws and
  resets the chart at a 4x slower processor and fails over the budget of section 1, as `pattern_scan/tests/look/check.mjs`
  G1 does (the frames of the glide timed with `requestAnimationFrame`, the best of three glides).
- **A view-work guard** for the Terminal (`verification/terminal_api/terminal_look/view_work_check.mjs`, ERRORS M1006): a drag
  sets the Flow Timeline's cumulative points and totals no time while it moves and once at rest, none when folded or in a chart
  frame, and the grid reads no frame's pop-ups every 250 ms (counted with the page's performance marks, whatever the data size).
- **A live-pointer guard** for a page whose figures move while it is open (rule 13): the pointer goes to and fro and an update comes every second, with real-sized data and at least six of the parts people put on the
  page. The budget is no frame over 100 ms; `verification/page_load/moving_figures.mjs` measures it on any page, and fails at 200 ms or at a third frame over 100. A still pointer, a still price or an empty chart shows
  nothing. The Terminal's: `verification/terminal_api/terminal_look/derivatives_check.mjs` "a moving price under the pointer", which also holds the page against one opened new.
- Before a release of a page: the timings in its record (RAILWAY_CHANGELOG or the EXEC section) with the date.

## 4. A new page: the checklist

1. Where its data comes from: a published file or a worker (rule 1); its size at production.
2. Its drawing split: what new data redraws, and how each view change updates in place (rule 3).
3. Its long lists windowed (rule 4).
4. Its server routes: parallel reads, CPU in a thread, cached answers (rule 2).
5. Its look check: the timing and node-identity guards at the real size (section 3).
6. The measured numbers entered in section 1 when the page sets a new best or a new kind of action.
7. Its load: the steps of `PAGE_LOAD_ARCHITECTURE.md` section 7 (the index hint by registering its routes, early reads,
   answers kept by content, a growing file in parts), measured as a first visit and a reload.
8. Its live figures, if any move while it is open: what one update recalculates and redraws, written down before it is built (rule 13), and the live-pointer guard in its look check (section 3).

## 5. Open items

- **The Terminal's charts against the glide-frame budget (ERRORS M1006, EXEC-REFINE-17DEC RF44, 2026-12-19).** After RF44 the 15M
  drag at a 4x slower processor has a median of 16.7 ms but nine frames in ten within 33.4 ms, not 16.7 ms, and the 1D chart with
  FL34 and Sync Crosshair a median of 33 ms on hover; what remains is lightweight-charts drawing its canvases (and chart 1's panes
  following chart 2's pointer when Sync Crosshair is on). Owner: the main agent; trigger: the next Terminal performance round or
  the user's next report of a slow chart; the check is the beta measurement of RF44 (scratchpad method in ERRORS M1006).

- **The live-pointer guard on the other pages that follow live figures (rule 13, 2026-12-29).** Measured on the Terminal's main chart, and on the Strategy Monitor's Indicators tab
  (`strategy_monitor/tests/look/board.mjs` part pointer: longest frame 17 ms). Not measured: the AI Trader page (`strategy_monitor/src/ai.ts`, prices by a
  stream), the Terminal with several charts, EDGE's own tabs with a price. No one has reported them slow. Owner: the main agent; trigger: the page's next change, or the user's report.

- **The Terminal's Flow indicators are computed on the page (rule 9; EXEC-REFINE-17DEC RF49, 2026-12-19).** RF49 moved the
  registry indicators that take a frame or more into the Web Worker; a Flow indicator reads the broker data the page holds and is
  still computed on the page (FL34 about 0.007 ms a candle: about 50 ms on AALI's 7,376 5M candles, once at a switch, never at a
  live change). The grid's daily chart with Chart Patterns also still drags heavily at a 4x slower processor (14-66 long tasks a
  drag on the beta's data before and after RF49, a little more with RF48's taller candles on a machine without a graphics card;
  the open item above). Owner: the main agent; trigger: the next Terminal performance round, or a Flow indicator measured at a
  frame or more in a browser's `ml.calc.cost`.
  Measured again on 2026-12-24 (the check A1-F4, the user's layout, ANTM, full speed): the longest block of a switch to 5M 247-303 ms,
  1H 253-272, 15M 196-199, D 148-168 (390-447, 211-386 and 201-345 before the drawing tools stopped copying the candles). A profile
  shows no single cost: the whole chart is built again. The next step is a timeframe switched in place, as the ticker is (UD604).

- **The glide-frame budget on the other gliding charts (CP75, 2026-12-18):** measured on the Pattern Scan chart only. Not
  measured yet: the Terminal's main chart, Flow Timeline and asset Flow Timelines (`smooth-nav`), the hand-drawn charts of
  `shared/chart-zoom.ts` (the Terminal's right panels and windows, Market Overview, Sector Analysis, Broker P&L,
  Leaderboard), the scatters (`smooth-scatter`) and the Leaderboard's rank chart. Owner: EXEC-CHART-PATTERNS; trigger: a
  chart's next change adds its guard, or a measurement round the user approves (asked with CP75's answer).

- **UD141:** a stock opened for the first time takes 1.5-2.5 s (the Terminal bundle and its storage downloads).
- **The look checks do not run in CI** (only vitest does), so the timing guards run when a page is changed locally; a
  CI job for them is a proposal for the user.
- **Freshness while a page stays open:** a page reads the index when it opens; one left open across a publish shows the
  older data until reloaded (the user, 2026-12-06: "No need for now").
- **Real time:** the architecture is batch (scheduled publications), not streaming; see the conversation of 2026-12-06.

- **Broker P&L, a Custom period (check C1207-H03, measured on the beta 2026-12-07):** 2.2-3.0 s to the figures even when
  the broker-pnl-worker already holds the answer, over the 1 s of a worker filter. The cost is the answer's size: every
  broker-side of every stock with its 63 daily values, 25-30 MB of JSON (54,349 rows for 11 Aug - 9 Nov); edge-bff scans
  and gzips it on every request (about 0.3 s), the browser downloads several MB and parses the 30 MB. The page now keeps
  the figures shown, marked pending, while it computes (no "0 stocks"). Proposal for the user: the worker answers the
  per-stock figures of the page's filters for a Custom range (the aggregate's shape, about 0.4 MB), as it does for a
  preset period; it is a new route of the worker, edge-bff and the page.
- **Broker P&L, a period change on the beta (check C1207-H04, 2026-12-07):** a stocks file is 336-375 KB (gzip) and took
  190-230 ms to read from a remote client, so with the page's own 80-100 ms a first read of a period crosses the 250 ms
  budget by the network alone. The page now reads the period's files when its button is pressed (pointerdown, rule 7)
  and keeps the old figures, marked pending, until the new ones are drawn (no empty table, scatter or cards).
- **Broker P&L, a local filter's drawing (check C1207-H05, 2026-12-07, this sandbox, 849 stocks):** the table's sizer
  rows went from up to 34 rows to 2 and its body is no longer drawn twice: the drawing's steps went from about 106 to 81
  ms, Show (look check V4) from 179 to 164 ms. The patch of the table (its HTML parsed, about 45 ms) is the largest step
  left.
- **Page load, from the address to the figures (ERRORS M651, measured on the beta from this sandbox, scratchpad
  `perf/run1.log`, `run_sector.log` before, `run2.log`, `run2_sector.log` after `ae33353c`, 2026-12-11):** warm
  Leaderboard 1.04-1.25 s → 0.85-0.96 s, Sector 1.02-1.04 s → 0.86-0.95 s, Broker P&L 1.01-1.29 s → 1.08-1.10 s (its
  files now start 0.19 s earlier, 975 ms against 1,169 ms); with six or seven workspace tabs Broker P&L 1.54 → 1.27 s,
  Leaderboard 1.43 → 1.16 s. A page's first read after an edge-bff deploy still waits 0.6-1.1 s per file (the server's
  file cache is empty): option C, filling it at start, needs an identity terminal-api counts and was left by the user
  (2026-12-11, "C opsi 3 ok": register UD197). Trigger: weighed again with these numbers (UD197); no budget for a page
  load is set (a proposal for the user). Suspected, not measured: from Indonesia each of the remaining serial steps
  costs about twice this sandbox's 70-90 ms.
- **Load audit (ERRORS M653, the user 2026-12-11: "A dan B bangun, push main digabung nanti"):** items 1, 2, 4, 5 and
  7 built (item 7, the catalogs, by the exception the user chose: UD200); items 1, 2, 7 and the page's half of item 5 on
  the beta since 2026-12-11 (`2b6c51a4`); item 4 and the publisher's half of item 5 wait for the CLI upload of
  terminal-api and the publisher (UD201). Measured before (the beta `ae33353c`, scratchpad `perf/audit1.log`):
  a reload puts 215-226 KB on the network, about 207 KB of it the shell's unchanged files; Corporate Actions is ready
  1.3-1.5 s on a reload with one main-thread task of 162-193 ms; the Radar's first visit makes 102 logo requests of
  0.65-4.9 s. Measured after, in this sandbox only (no network): the Corporate Actions fixture at 19,035 rows shows its
  first rows at 327-338 ms against 372-403 ms for the whole file, and joining the older rows adds no main-thread task over
  50 ms (one task of about 120 ms before the rows were built in slices); the real file splits into 39 KB (543 rows) read
  first and 524 KB read after (560 KB whole). Before and after on one machine (the user 2026-12-11: "Bandingkan before after
  before push to main"; `verification/page_load/README.md`: Chromium with its own cache, the real file, 100 ms added per
  request, medians of five): Corporate Actions shows its rows at 1,217 ms before and 700 ms after on a first visit, 1,034
  and 596 ms on a reload (2,650 and 1,434, 1,946 and 1,038 ms at 220 ms per request); a reload puts 215.2 KB on the
  network before and 6.4 KB after; the page's longest task falls from 145-162 ms to 51-74 ms (none over 50 ms on a
  reload); every row is there at the same time as before (1,048 against 1,217 ms). Measured on the beta after the push
  (`2b6c51a4`, the same `perf/audit.js`, two rounds, `perf/audit_after_all_1.log` and `_2.log`; before: `audit1.log` on
  `ae33353c`, one round): a reload puts 9-20 KB on the network on eight of the ten pages (215-288 KB before), the
  Terminal 87-88 KB (227 KB), Broker P&L 199-362 KB (406 KB, its own data answers); ready on a reload: Market Overview
  543-614 ms (718), Sector 559-790 (804), Corporate Actions 754-1,011 (1,119), Broker P&L 540-542 (933), Leaderboard
  558-563 (728). First visits vary more than the change between rounds (Market Overview 1,233-2,283 ms, Broker P&L
  1,783-2,283 ms against 1,500 before) and are not a result. Corporate Actions still draws from the whole file on the beta
  (its recent part 404) until the publisher is uploaded (UD201); its first-visit gain is measured after that. What that build left (register UD199, the
  user 2026-12-11: "Go with option B"): the first reads of the Screener, the Backtest and the Terminal now start with their
  frame's document too (`0be09280`, PAGE_LOAD_ARCHITECTURE.md section 3; on the beta, the Backtest asked its catalog 32 ms
  after its document arrived and the Screener's catalog only after that answer, and the Terminal its four reference lists
  130-170 ms after). On the beta since `0dffd22f`: the first read starts 3-6 ms after the frame's document (before 32-203
  ms) and is done 100-225 ms after it (before 132-361 ms), for about 10 ms more on the document (ERRORS M653, "UD199 (b)").
  The frame's document still waits for the session (not chosen; since UD601 step 3, 2026-12-24, the Terminal's of a workspace tab
  does not). Items 3 (region), 6 (the Terminal's script) and 8 were not chosen.
- **The Terminal's opening (UD600, UD601; ERRORS M1080, M1081; the user 2026-12-24: "Bangun semuanya").** Measured on the beta's
  answers through a stand-in, before (`9f1244f9`) and after (`9530e2d8`), reloads in turns at 200 ms a request, a screen recording (the
  user's layout on 1D, a container without a graphics card), medians: the chart is built after 876 ms (1,296), the picture is
  complete after 1,731 ms (2,742) and is drawn once (21 to 22 different pictures before); 12 requests to `/api/` (20). The chart is
  first seen 0.2 s later than its first, incomplete picture before (1,526 ms). On the beta since `2d0e8307f`: shown after 1.5 to
  1.9 s in the same container (five reloads), 12 to 14 requests.
  PAGE_LOAD_ARCHITECTURE.md section 2 has the table. A new part of the page's first picture passes `holdView` (an answer it
  waits for) or `drawOnce` (what an answer redraws); one nobody sees at first is drawn by `seenOnly` or `whenShown`.
- **The Screener's browser smoke does not follow its page (ERRORS M1092, 2026-12-24):** eleven steps fail on every version. Owner: the
  main agent; trigger: the next change of the Screener page, or the user's go. Then it runs in CI, as the Backtest's.
- **A page opened in a new tab, in a browser started anew (the user 2026-12-25: "dari titik add tab sector analysis ... sampai dia beres load, berapa lama, dan bisa suggest proses percepatan"; measured, nothing built; proposals asked: EXEC.md UD647).** On the beta
  (`df5cf11e9`), `verification/page_load/first_open.cjs`: from the press on the page's button of the new tab page until nothing is asked or drawn for 0.7 s; a browser started for every run, three runs each, the median. "Kept": the browser's cache from
  an earlier visit; "first": none. "Far": 250 ms added to every request and 20 Mbit/s (the servers are in `sfo`, the readers in Indonesia; an estimate, not a measured line).

  | Page | Near, kept | Far, kept | Far, first | The waits in a row (far, kept) |
  |---|---|---|---|---|
  | Backtest | 0.49 s | 0.74 s | 1.01 s | document, bundle |
  | Sector Analysis | 0.42 | 0.86 | 1.03 | document, index, files |
  | Alerts | 0.56 | 0.86 | 1.49 | document, alerts and log, state |
  | Leaderboard | 0.43 | 0.91 | 1.30 | document, index, files |
  | Radar | 0.50 | 0.94 | 5.0 (83 requests, 77 of them logos) | document, index, files |
  | Overview | 0.46 | 0.95 | 1.00 | document, index, files |
  | Watchlist | 0.58 | 1.11 | 1.19 | document, lists, files |
  | Corporate Actions | 0.78 | 1.16 | 7.2 (119 requests, logos) | document, recent part, older part |
  | Pattern Scan | 0.78 | 1.85 | 1.80 | document, `stored` (1.5 MB at every opening, 0.95 s), 0.3 s of work, bundle |
  | Screener | 0.85 | 1.85 | 2.72 | document, catalogs, run, three previews |
  | Broker P&L | 1.12 | 1.97 | 3.68 | document, index and criteria, meta and returns, stocks, the first stock (323 KB at every opening) |
  | Terminal (the user's layout, ANTM 1D) | 1.8-2.3 | 2.5-2.8 | 5.3 | document, bundle (0.6-0.8 s), then 1.0-1.3 s of building, held until the heavy indicators answered (UD558) |

  The logos of a first visit took 2.1 s (Radar) and 3.1 s (Corporate Actions) near; the far figure of those two may overstate (the throttle queues them). The Terminal in a browser just signed in (no `ml.calc.cost`, the open
  layout read again): 2.6 s near, 3.2 s far; its heaviest work on the page is then the Chart Patterns scan (a CPU profile: `detect` 254 ms, its life cycle 133 ms, the sideways family 90 ms).
  What the figures say: a kept browser pays the distance once per wait in a row (0.27 s each), so three waits are 0.9 s whatever the page draws; two answers are downloaded whole at every opening; only the Terminal is held by its own work.
- **Every page's reads leave with the click (UD647, the user 2026-12-25: "Usulan 1 saja"; PAGE_LOAD_ARCHITECTURE.md section 3a).**
  **On the beta since `ab3dc8c88` (2026-12-25 06:14 UTC, the user: "Ok deploy"), measured there the same day in pairs** (`first_open.cjs`
  with `KEEP=1`, 250 ms added to every request and 20 Mbit/s, a browser that opened the page before; "before" is the same browser with
  the page's kept reads removed right before the press, `NOAHEAD=1`, so the page asks them itself with its document's hints as it did
  until now; the two alternate in one run, three openings each, the median; the account's writes stopped):

  | Page | Before, complete | After, complete (least to most) | Content first seen, before → after | The ring gone, before → after |
  |---|---|---|---|---|
  | Sector Analysis | 0.96 s | 0.58 (0.57-0.59) | 0.97 → 0.59 | 0.39 → 0.39 |
  | Alerts | 0.91 | 0.59 (0.58-0.61) | 0.91 → 0.60 | 0.91 → 0.60 |
  | Leaderboard | 0.95 | 0.67 (0.67-0.72) | 0.34 → 0.34 | 0.38 → 0.38 |
  | Overview | 1.02 | 0.69 (0.66-0.70) | 0.95 → 0.62 | 0.38 → 0.36 |
  | Radar | 1.08 | 0.78 (0.76-0.78) | 1.08 → 0.78 | 1.08 → 0.78 |
  | Watchlist | 1.16 | 0.81 (0.76-0.95) | 0.92 → 0.56 | 0.92 → 0.56 |
  | Broker P&L | 2.16 | 1.31 (1.22-1.35) | 0.89 → 0.62 | 0.89 → 0.62 |
  | Corporate Actions | 1.51 | 1.33 (1.27-1.37) | 0.88 → 0.67 | 0.38 → **1.15** (ERRORS M1146) |
  | Backtest | 1.36 | 1.33 (1.22-1.34) | 0.54 → 0.50 | 0.39 → 0.39 |
  | Pattern Scan | 2.03 | 1.86 (1.80-2.08) | 0.34 → 0.33 | 0.34 → 0.38 |
  | Screener | 1.48 | 1.51 (1.50-1.53) | 0.35 → 0.36 | 0.56 → 0.59 |

  What the figures say: seven pages are complete 0.3 to 0.85 s sooner (one wait in a row where there were three); the Backtest, the
  Screener and Pattern Scan gain little or nothing, as said before the deploy (their long wait is a POST, or 1.5 MB at every opening,
  or the page's own work). Two defects the measurement found:
  - ERRORS M1145: a read the shell sent that the page did not ask (Pattern Scan's logos list, held by the page from its last visit)
    stayed answered and unread for 20 s. Nothing a person sees; it is ended when the page's opening is over now.
  - ERRORS M1146: the ring over a starting page went two painted frames after the frame's load event; with the answers there before
    the page's script runs, each of those frames is a whole drawing of the page, and the ring stood over drawn rows. A first fix
    (`068e9c543`, on the beta since `67cbeefb0`) ended the wait for the load event only. Corporate Actions, read inside the page
    (`ring_trace.cjs`), the ring over rows already drawn, in the middle and at most: 0.41 and 0.53 s before, 0.25 and 0.41 s with the
    first fix (eight openings each), none in ten openings with the second (`745bebb6a`, on the beta since `91184c1d1`; read there after the deploy: none in eight, the ring gone at 0.31 to 0.32 s).
    The table's last column is a poll from outside, which reads the ring late: "at the latest".
  **Not comparable with the table of the morning above:** the machine that measured was another one after a restart (the Terminal's
  pattern scan, code and data unchanged, 254 ms at 03:17 UTC and 420 ms at 06:40 UTC), and a first run of the day ran beside a test
  suite. Read alone it made the Terminal look 0.8 s slower; three builds of the Terminal (`df5cf11e9`, `46785067a`, `ab3dc8c88`)
  on the same exported rows and the account's indicators open in the same time (1.19 to 1.25 s for a third opening, five each), so
  nothing in the Terminal's code slowed it. From now on a before and an after are measured as a pair in one run
  (`verification/page_load/README.md`). Not measured again: a browser's first opening of a page (nothing kept to send: as before), the
  near line, the Terminal (its opening travels its own way, unchanged by UD647).
  The figures before the deploy, on a local stand-in:
  Measured before the deploy with `verification/page_load/ahead_ab.py`: one build, a local edge-bff with made-up publications, 250 ms added to every
  request and 20 Mbit/s, a page opened again from the press until what it shows has rested; "before" is the same build with the page's kept entry
  removed (the document's hints, then the page's own reads). Five openings each, the median (least to most); with the tabs | without them (the shell
  of the live site and of a phone).

  | Page | Before | After, with tabs | After, without tabs | The waits in a row after |
  |---|---|---|---|---|
  | Sector Analysis | 0.83 s | 0.31 (0.31-0.34) | 0.32 (0.31-0.33) | document; index and files with it |
  | Overview | 0.82 | 0.31 (0.31-0.34) | 0.33 (0.32-0.34) | document; index and files with it |
  | Watchlist | 0.81 | 0.31 (0.31-0.33) | 0.33 (0.30-0.33) | document; lists, index and files with it |
  | Screener | 0.55 | 0.34 (0.33-0.35, three openings) | 0.34 (0.32-0.35) | document; catalogs with it; the run and its previews after it (a POST: not sent) |
  | Backtest | 0.63 | 0.41 (0.41-0.43, three openings) | 0.40 (0.40-0.41) | document; catalogs with it |
  | Alerts | 0.82 | 0.56 (0.54-0.57) | 0.55 (0.55-0.58) | document; four reads with it; one read more that this stand-in refuses (404), so it is never kept here |

  What the figures say: a page-file page goes from three waits in a row to one. What they do not say: the size of the real files (a made-up
  publication is small), the time between edge-bff, terminal-api and the bucket, and the pages without a made-up publication here (Leaderboard,
  Radar, Corporate Actions, Broker P&L, Pattern Scan). The Screener's run, Pattern Scan's and the Backtest's `/bundle` and Broker P&L's worker
  questions are a POST and start after the page's script, as before. The first opening of a page in a browser is as before (nothing is kept yet).
  (That trigger, the measurement on the beta after the deploy, is the paired table above; register UD648.)
- **Another ticker in the Terminal, another row in the Screener, a Leaderboard tab, a period of Corporate Actions (ERRORS M1086 to
  M1089; the user 2026-12-24: "Bangun keempatnya"): built, UD604, UD605, UD607.** Before | after, on the beta's data with the page's
  files from the build: the Terminal's new candles on 1D 1.8-2.2 s | 1.2-1.3 s for a ticker not opened before (one of four 2.0, the first)
  and 0.6-0.9 s for one opened before, on 15M 2.0-3.0 s | 1.3-1.5 and 0.7-0.8 s; the Screener's chart 0.23-0.25 s, empty meanwhile |
  0.015 s when the pointer rested on the row or the row is next, 0.11-0.15 s when not, never empty; a Leaderboard tab opened first
  0.36-0.48 s | 0.13-0.18 s; Corporate Actions 3M to 1Y 0.35-0.60 s | 0.12-0.25 s. The Terminal's memory over twelve timeframes
  71 to 564 MB | 71 to 68 MB (M1091). On the beta since `41eca0a91` and measured there again: 0.9-1.3 s, 0.6 s, 1.3-1.6 s, 0.7-0.8 s;
  0.01-0.2 s; 0.14-0.29 s; 0.07-0.24 s; 72 to 69 MB. Work beside the page (rule 9) was looked at for the other pages the same day (longest block at opening):
  Overview 14 ms, Leaderboard 56, Radar 70, Broker P&L 105, Pattern Scan 224, Sector, Watchlist, Screener, Backtest and Alerts none. The two
  largest are drawing, not a computation (a CPU profile: no function over 33 ms), so a worker would not shorten them.
- **Backtest results, opening Returns or Overview (ERRORS M631, measured 2026-12-10):** 109-191 ms on a daily run of
  about 1,000 bars (before EXEC-MULTI-TIMEFRAME F4c as well) and 157-203 ms on a 5m run of 8,400 bars, over the 100 ms of
  a view change; the two tabs build their per-bar series on every open. Left by the user (2026-12-10, "UD182 dan 183
  biarkan": UD182 B). Trigger: measured again and shown to the user when an intraday timeframe of the Backtest is
  promoted to the paid plans; the proposed fix (each tab's series computed once per result, a timing guard for the tab
  opens) stays in M631.
- **The design system's new-page guide** (`.claude/skills/edge-design-system/reference/new-page.md`) does not point here
  yet; that change rebuilds its claude.ai copy (its README) and is done with the next design-system change.

- **Sector Analysis expand windows (EXEC-SECTOR-WINDOWS, 2026-12-13): measured, closed.** Built to rules 3 and 4: a hover, a
  legend or a splitter repaints the chart only; a pick replaces only the rows that changed (the table and its other rows stay
  the same elements); over 160 rows only the rows in view are drawn. Guards in `apps/edge-bff/sector/tests/look/windows.mjs`:
  XW-5 (node identity), XW-8 (windowing) and XW-14, the timings at the production's size (rule 5: made-up files of 954
  stocks, the largest sector 107, `?perIndustry=35`; the production 862): click to the next frame, a pick or a hover 5-34 ms
  (budget 100), a period, a horizon or a compared sector 7-65 ms (budget 250; Momentum with five sectors compared, Relative
  return, Rotation map, Breadth vs price). The beta runs this code since 2026-12-13 (`4b3f1fa7`).
- **Sector Analysis cards (SECTOR-QA-20261214, 2026-12-14; ERRORS M696): a defect found and fixed on the branch.** The
  cards wrote their markup whole on every drawing, and a Breadth chip redraws the tab's cards, among them "Distance to EMA"
  with all 957 stock rows (8,632 nodes): Breadth vs price chips 85-327 ms (budget 250), the Breadth table's view toggle
  87-146 ms (budget 100). Now a drawing keeps the nodes on screen (`sector/src/morph.ts`, rule 3) and that card makes only the
  rows in view (rule 4); re-measured at the production's size: 14-28 ms, no long task. The other cards of the five tabs hold
  8-13 rows. Guard: `windows.mjs` XW-14 times the Breadth cards' chips and toggle and counts the rows brD draws.

- **EXEC-TERMINAL-MULTICHART (lab, 2026-12-14, stand-in `serve.mjs`, Chromium 1440 × 900):** charts 2-4 are the Terminal
  again in frames. One chart: ready 0.3 s, JS heap 15 MB, 3,515 nodes; two: 0.8 s, 18 MB, 4,145 nodes; four: 1.1-1.3 s,
  50-57 MB, 9,117-9,705 nodes. To be measured on the beta after its deploy (the stand-in serves from the same machine).
- **Multi-chart in the public build (EXEC-SYNC-15DES SY6, 2026-12-16, the same stand-in, headless Chromium 1440 × 900 on a
  4-core container, BBRI with its broker data 2018-2026, three loads each, heap read after a forced collection):** one
  chart: every chart drawn at 1.1-1.2 s, JS heap 45 MB, 1,572 elements; two: 2.4-3.0 s, 96 MB, 2,863; four: 4.5-4.8 s,
  182 MB, 5,553. The lab build measures the same (1.1-1.2 s / 2.4-2.5 s / 4.5-5.3 s; 45 / 96 / 182 MB): moving the grid to
  the public build changed no cost. With the price data only (what the default plan holds: no broker, no events): one
  chart 0.2-0.3 s and 9 MB, two 0.5-0.6 s and 25 MB, four 0.8-1.0 s and 42 MB. So the cost of a chart is its broker
  data (each chart reads it for its legend line), not the grid. Requests: one `/bundle` per chart; the files are
  downloaded once and read by the other charts from the browser's copy (15 files for one chart, 17 for four). The public
  bundle grew by 29 kB (1,276 → 1,305 kB; 398 → 409 kB gzip) and its style sheet by 4 kB. Quota (rule 7): the four
  charts of a Free account on one ticker ask `/bundle` four times and read the price cut once
  (`tests/test_tab_states_browser.py`, a guard). The numbers of 2026-12-14 above were taken on other data and are not
  comparable. To be measured on the beta after its deploy.

- **Strategy Monitor (EXEC-STRATEGY-ENGINE S2, a lab tab, 2026-12-27; measured in this sandbox only, not deployed):** its state is prepared by the strategy-worker and held in edge-bff's memory (rule 1); an open page asks it every 5 s, only while it is seen, and draws
  nothing when it did not change (`strategy_monitor/tests/look/check.mjs` lists). A row chosen 7-9 ms, a trade chosen 10, a tab 19-23 ms, the Setups table drawn again for a filter or a sort 28 to 34 ms with 36 signals, each step fitted to its room (130 to 153 ms at a 4x slower processor; to the next frame, on a busy machine, a checker measured 51 to 58 and 173 to 246; UD991, 2026-12-28; budget 100 at full speed); one ticker's state 2.8 kB, its 28 days of candles 76 kB and a setup's panes 22 kB, gzip, read again once per closed candle. `/state` is its hinted first read.
  With the fifteen rows of the AI traders' strategies (UD1120, 2026-12-31, in this sandbox): the state 11.8 kB gzip (3.0 without them), a row chosen 13 ms (24 at most; 57 at a 4x slower processor), the table for another filter 26 ms (114).
  Since 2026-12-31 (ERRORS M1923, the look check's part `many`, this sandbox): with 64 rows on the Setups table (it can hold 60 of the AI traders' and Merah's own) another order, a filter and a search put the same rows in their order and lay nothing out
  again: median 64, 55 and 46 ms (95 to 119 before, most 150). The first change after new figures came lays the table out: 117 ms.

- **Pattern Scan (EXEC-CHART-PATTERNS F3, lab on the beta, 2026-12-17; measured in this sandbox only):** built to rules 1, 3 and
  4: the patterns are the screener-worker's (a POST, its key polled every 0.7 s while it answers 202, the progress in the
  Screen button), the page filters and sorts the rows it holds, a selection changes two rows' marks (the rows stay the same
  elements), a glide or a drag redraws the chart's svg only, over 160 rows only the rows in view are drawn. On a made-up
  market of 900 stocks (about 675 active patterns of 4h and 1D; the publication lists about 912 stocks), Chromium 1384 ×
  900, three runs of `pattern_scan/tests/look/check.mjs` P1: a row selected 6-15 ms (budget 100), the Direction filter
  43-46 ms (budget 250), a sort 29-34 ms (budget 100). The worker's scan and the bars' read are measured on the beta once
  the relay and the worker routes are deployed (CONTRACT.md section 3); no page-load hint yet (its first read is a POST).
  Mockup v9 (2026-12-18; four timeframes, about 1,030 active patterns of 1h, 4h and 1D on the made-up market): P1 a row selected 8-14 ms,
  the Direction filter 41-48 ms, a sort 22-34 ms; the candles come from the stock's published files (CP70 B, rule 6: by
  their sha256 from the browser's file cache), so a chart no longer waits for a sleeping worker; to be measured on the
  beta.
  The layout of mockup v3 and the instant chart (CP238 to CP241, 2026-12-26; same sandbox), built to the rules above:
  - *Rule 7*: a click on another stock to its chart drawn 279 → 6 ms with files made to take 250 ms (`check.mjs` IN1), no file read while the
    list is browsed; the candles of 20 stocks are 28 to 36 KB, 35 rows are asked at an opening.
  - *An opening in the shell*, 200 ms added to every request, `origin/main` b4e298511 against the branch, medians of four, ms from the
    click to the list / to the first chart: a first visit 1,072 / 1,529 → 814 / 1,054; opened again 525 / 970 → 520 / 543; a reload
    1,761 / 2,202 → 1,762 / 1,788. The page's work at an opening is one task of about 90 ms (main 80): it had been two, 205 ms, until the
    columns were chosen before the first drawing and the heatmap's open families were counted, not tried one by one (ERRORS M1424).
  - *Section 7.2, principle 1*: the kept candles are answered from edge-bff's memory (about 1 to 2 KB a stock); the table they are stored in is
    read beside the requests only, after a start and when a newer result is stored.
  - *Rule 3, a drag of a control*: a border between the panels over 60 moves at a 4x slower processor, layout and style a move: 82 →
    16 to 21 ms beside the chart, 46 → 10 ms under it (`check.mjs` SP2): the sizes stand on the two grids, not in an inherited custom property, and
    the list, the heatmap and the filters are fitted once the border rests.
  To be measured on the beta.
  The longer first view (EXEC-REFINE-23DEC D5, 2026-12-23; same sandbox, the made-up market, 1440 px, a 4x slower
  processor, each frame that moved the view, before → after): a wheel's zoom on a pattern of its own timeframe 5.2-7.2 →
  4.8-7.9 ms median, at most 10.1 → 12.2 ms, none over 16.7 ms; the longest daily pattern on 1h candles 12.5 → 9.9 ms
  median, nine in ten 17.7 → 11.4 ms, on 15m candles 24.2 → 10.4 ms median, nine in ten 29.8 → 12 ms (over the budget
  before, with 1,499 and 3,067 candles in view, now 2,448 and 5,599: every candle of the view was drawn, now several share one stroke where a candle has less
  than a pixel, `src/model.ts` `joinStep`; guard `check.mjs` G2); a row chosen at full speed, its bars held, 36.6 → 36.4 ms.

- **The live site against the beta, every page, as Paid and as Free (the user 2026-12-27: "coba lakukan benchmark performance setiap modul, setiap page in terms of loading data dan lain sebagainya. Saya mau performance-nya sama seperti beta atau main. Khususnya untuk baik free ataupun paid user.").**
  Beta (`3507338e1`, then `bc140bce9`; the admin) and live (`5827ebeaf`; two check accounts) in turns on one machine, 250 ms added to every request and 20 Mbit/s, three rounds, the median, seconds until nothing is asked or drawn any more. "Again": the browser has opened the page before.
  A page opened from the new tab page (`first_open.cjs`; the Free pairs have their own beta column):

  | Page | Beta, again | Paid, again | Beta, again (with Free) | Free, again | Beta, first | Paid, first | Free, first |
  |---|---|---|---|---|---|---|---|
  | Overview | 0.68 | 0.44 | 0.68 | 0.80 | 0.68 | 0.43 | 0.69 |
  | Sector Analysis | 0.91 | 0.90 | 0.91 | 0.94 | 1.08 | 1.08 | 1.07 |
  | Watchlist | 1.16 | 1.12 | 1.15 | 0.85 | 2.13 | 1.81 | 0.89 |
  | Terminal | 2.13 | 1.74 | 2.31 | 1.06 | 5.59 | 3.97 | 2.11 |
  | Screener | 1.31 | 1.31 | 1.34 | 0.91 | 3.89 | 3.26 | 0.97 |
  | Radar | 1.30 | 1.25 | 1.27 | 0.96 | 7.95 | 6.03 | 0.95 |
  | Corporate Actions | 1.46 | 1.50 | 1.44 | locked | 10.08 | 8.91 | locked |
  | Broker P&L | 2.05 | 1.94 | 2.05 | locked | 5.04 | 4.09 | locked |
  | Leaderboard | 0.93 | 0.93 | 0.93 | locked | 1.36 | 1.35 | locked |
  | Alerts | 0.88 | 0.85 | 0.89 | locked | 1.46 | 1.16 | locked |
  | Pattern Scan | 2.13 | 2.18 | 2.16 | locked | 4.61 | 3.90 | locked |

  Paid is level with the beta or ahead of it on every page (the furthest behind 0.05 s). Free is level or ahead (Overview 0.12 s behind: the example is one wait more in a row). The Terminal's two are not one layout: the beta's admin has more on the chart. The long first openings (Corporate Actions, Radar) are
  the logos, on both sites. A page opened from its address (`address.cjs`; the live site asks once more who is signed in after the page stands, which is not waited for):

  | Page | Opening | Beta | Paid | Free | Visitor |
  |---|---|---|---|---|---|
  | Overview | again | 1.30 | 1.24 | 1.28 | 1.28 |
  | Overview | first | 2.17 | 2.00 | 1.74 | 1.68 |
  | Screener | again | 1.94 | 1.70 | 1.22 | 1.20 |
  | Screener | first | 4.80 | 4.49 | 1.60 | 1.56 |
  | Terminal | again | 7.02 | - | 1.23 | 1.48 |
  | Terminal | first | 6.32 | - | 2.83 | 2.63 |

  What a page does after it is open (`actions.cjs`, 34 presses on nine pages, both sites with the layout of an account that set nothing): level. Furthest behind on live: Behaviour "Add on dip" of Broker P&L 3.39 against 3.03 s (its spread 2.8 to 4.0 on both), Leaderboard "Nego + Cash" 0.85 against 0.77 s. Ahead: the Terminal's
  timeframes 0.29 to 0.43 against 0.55 to 1.32 s, another stock 1.67 against 2.45 s. The servers behind them, asked over the private network (`two_sites_servers.py`): `/bundle` of 80 stocks 25 ms on live, 36 on the beta (the median; the most 56 and 198), a screen of one condition 12 and 10 ms.
  What was not level: a Paid account was refused at 300 files an hour; 1,500 since 15:40 UTC that day (ERRORS M1508, UD954). Both sites wait 0.5 to 3 s now and then while another job reads the shared database (ERRORS M1172).
  With the user's own layout on both (`LAYOUT=beta`, four rounds, 15:41 to 15:47 UTC, none refused though the account had met the 300 within the same hour), beta then live: a stock opened first 5.44, 4.28 s; another stock 3.74, 2.08; 1H 2.06, 1.97; 15M 2.45, 1.93; daily 0.75, 0.56; the stock before 0.81, 0.62.

## 6. Updating this document

A change of a load step, a hint, a cache or a file's parts also updates `PAGE_LOAD_ARCHITECTURE.md` in the same commit.
Measure on the real size, enter the new number with its date and evidence (a run, a file, an ERRORS entry), and tighten
the budget when a page beats it. A budget is loosened only with the user's approval.
Section 7 changes in the same commit as the code it describes: a step, a number of its table 7.10, a new trap (7.7) or a new test (7.9).
`scripts/tests/test_page_performance_doc.py` fails when the two part.

## 7. Bagaimana sebuah aset dimuat cepat, dari sumber sampai layar

User, 2026-12-26: "Isi dokumennya adalah knowledge yang sudah kamu pakai untuk membuild atau mempercepat proses yang sebelumnya sangat lama menjadi existing proses seperti sekarang. Tes-tes
yang lain, loophole, kegagalan-kegagalan yang ternyata ada troubleshoot-nya. ... MD ini harus bisa mendescribe secara penuh arsitektur atau gambaran bagaimana caranya sebuah aset itu di-load jadi
cepat. Karena nanti kita kan ada website terpisah, which is edgefinance.id. Nah, kita mau arsitekturnya disamakan"; "tidak perlu MD baru. Tapi tetap MD yang ini harus bisa meng-cater seluruh proses
existing yang sudah kamu buat barusan."

Bagian ini berbahasa Indonesia supaya bisa dibaca user. Isinya satu perjalanan utuh: saham atau koin, dari database sampai candle di layar. Bagian 1 sampai 6 tetap aturan umum untuk semua halaman, dan
`PAGE_LOAD_ARCHITECTURE.md` tetap peta pemuatan halaman (kerangka, bingkai, petunjuk awal). Yang sudah tertulis di sana tidak diulang di sini, hanya ditunjuk.

**Cara membaca angka:** "beta" diukur di server beta yang sebenarnya; "uji" diukur di mesin uji dengan harga buatan berukuran sebenarnya dan 200 ms ditambahkan ke setiap permintaan. Angka tanpa keterangan
berasal dari kode.

### 7.1 Gambaran besar

Ibarat restoran: makanan sudah dimasak dan dibungkus sebelum tamu datang. Pelayan hanya memberi nomor rak, tamu mengambil bungkusannya sendiri, dan bungkusan yang tadi sudah diambil masih ada di meja.

```
Sumber harga ──► database ──► penerbit ──► rak berkas ◄──────────── peramban mengambil berkas langsung
 (cron)          Postgres     (publisher)   (bucket)                 │  ▲
                                               ▲ daftar berkas        │  │ alamat berkas (120 detik)
                                               │ dibaca lebih dulu    ▼  │
                                          terminal-api ◄──────── edge-bff ◄──── peramban
                                          (izin, kuota)          (gerbang)      │ 1 permintaan per aset
 Sumber live ──► pekerja live ──► Redis ─────────────────────────► aliran ──────► candle terakhir bergerak
```

| Bagian | Tugas | Kode |
|---|---|---|
| Penerbit saham dan obligasi | Membaca database, menulis berkas siap pakai per aset | `apps/terminal-publisher/publisher.py` |
| Penerbit aset lain (koin) | Sama, di rak kedua `assets/v1` dalam bucket yang sama | `apps/asset-publisher/publisher.py` |
| terminal-api | Menjawab "berkas apa untuk aset ini", memeriksa hak dan kuota, memberi alamat sementara | `apps/terminal-api/app/main.py`, `apps/terminal-api/app/bucket.py` |
| edge-bff | Satu pintu untuk peramban: sesi, hak, meneruskan permintaan, mengalirkan harga live | `apps/edge-bff/app/main.py`, `apps/edge-bff/app/live_prices.py` |
| Kerangka EDGE | Tab, dan mengirim permintaan sebelum halamannya siap | `apps/edge-bff/shared/workspace-tabs.ts`, `apps/edge-bff/shared/opening-ask.ts` |
| Halaman Terminal | Meminta, menyimpan, menggambar | `apps/edge-bff/terminal/src/data/live.ts`, `apps/edge-bff/terminal/src/main.ts` |
| Pekerja harga live | Menulis candle berjalan ke Redis | `apps/idx-redis-worker`, `apps/asset-redis-worker` |

### 7.2 Sepuluh prinsip yang membuatnya cepat

Kalau membangun situs lain, sepuluh hal ini yang harus sama. Bahasanya boleh berbeda, prinsipnya tidak.

1. **Siapkan sebelum diminta.** Tidak ada permintaan pengguna yang membaca atau menghitung harga dari database. Database hanya dipakai untuk izin dan catatan.
2. **Sedikit berkas, bukan banyak berkas kecil.** Yang lama adalah setiap perjalanan, bukan ukurannya. Satu saham dulu 21 berkas dan sekarang 5: 3,15-3,51 detik menjadi 0,94-1,16 detik (M240, uji unduh 2026-10-26).
3. **Nama berkas = sidik isinya (sha256).** Berkas tidak pernah ditimpa. Karena itu boleh disimpan selamanya di peramban, dan data baru tidak pernah tertutup data lama (M250).
4. **Satu permintaan per aset.** `POST /bundle` menjawab semua berkas aset itu, dan pada bukaan pertama juga daftar acuannya, dalam satu transaksi. Lima permintaan dulu saling menunggu satu kunci (M1081).
5. **Orang yang menunggu tidak membaca apa yang bisa dibaca lebih dulu.** Status rak dan daftar berkas semua aset dibaca di latar belakang (M1170, M1173).
6. **Kirim permintaan bersama kliknya.** Yang tidak saling membutuhkan berangkat bersamaan: permintaan data, harga live, dan halamannya (UD601, UD647).
7. **Ganti di tempat, jangan muat ulang.** Ganti aset atau timeframe tidak memuat ulang halaman; grafik lama tetap terlihat sampai yang baru siap (M1086).
8. **Yang tadi dibuka langsung kembali.** Digambar dari simpanan, lalu dicek ke server di belakang layar (M1173).
9. **Yang tidak dilihat beristirahat.** Tab di belakang tidak menggambar apa pun (M1171).
10. **Yang berat dihitung di samping, bukan di layar.** Membuka berkas, memilah data broker, dan indikator berat berjalan di Web Worker (M1012).

### 7.3 Lapis demi lapis

**A. Penerbit: berkas siap pakai.**
- Satu aset punya: `price` (semua tahun harian dalam satu berkas), `broker-archive` ditambah dua tahun terakhir (saham), `events`, dan bar intraday per timeframe dalam dua bagian: `archive` dan `current`.
- Bentuknya JSON per kolom lalu gzip. Per kolom jauh lebih kecil daripada per baris, dan peramban bisa membukanya sendiri.
- Manifest satu aset (`manifest/<KODE>.json`) menyebut setiap berkas: nama, sha256, ukuran, jumlah baris, dan tanggal terakhir.
- **Urutan menulis menentukan benar atau tidaknya:** berkas data dulu, lalu manifest, dan `state.json` paling akhir. Berkas lama masih ada selama itu, jadi pembaca di tengah publikasi tetap mendapat berkas yang utuh untuk satu aset, yang lama atau yang baru, tidak pernah campuran.
- Berkas lama dihapus paling cepat 10 menit sesudah `state.json`, karena masih ada pembaca yang memegang alamat lama.
- Koin berjalan 24 jam, jadi riwayat 5M-nya hampir sejuta candle. Berkasnya dipotong per blok bulan, paling banyak 10.000 candle; grafik membuka satu sampai dua blok, bukan seluruhnya.
- Hanya yang berubah yang ditulis ulang.

**B. Rak berkas: bucket privat, satu wilayah dekat pembaca.** Bucket ada di Singapura, server dan database di San Francisco. Peramban mengunduh langsung dari bucket. Akibatnya server yang membaca bucket butuh sekitar
0,45 detik sekali baca, dan itulah sumber hampir semua jeda yang pernah kita temukan. Aturannya: server tidak membaca bucket saat ada orang yang menunggu.

**C. terminal-api: izin, bukan data.**
- Ia memegang status publikasi (`keep`, dibaca tiap 60 detik oleh jalur sendiri) dan **semua manifest** (`read_ahead`, sekitar 1.460 berkas, sekitar 1 menit sesudah publikasi atau sesudah mulai; yang baru saja diminta orang dibaca
  lebih dulu; yang tidak berubah menurut ETag tidak dibaca ulang). Yang disimpan byte mentahnya, beberapa MB saja.
- Satu izin = satu transaksi: kunci akun, hitung kuota, tulis satu baris catatan, beri alamat yang berlaku 120 detik.
- Transaksi yang hanya menulis catatan tidak menunggu disk database (`tx(records=True)`, M1172). Sesi, kata sandi, dan setelan tetap menunggu.
- Baca bucket yang dibatalkan sesaat diulang di dalam permintaan yang sama (`retried`, M1160).
- Aset atau kelas baru tidak perlu didaftarkan di mana pun: daftarnya diambil dari isi rak.

**D. edge-bff: satu pintu.** Untuk semua permintaan data peramban hanya bicara ke satu alamat, jadi tidak ada kuki atau izin lintas situs; satu-satunya yang lain adalah unduhan dari rak berkas, dengan alamat sementara. edge-bff memakai satu klien HTTP yang dipakai ulang ke terminal-api, memeriksa hak sebelum meneruskan, dan tidak membuka isi berkas. Harga live: satu
pelanggan Redis per proses, dibagikan ke semua aliran yang meminta aset itu.

**E. Peramban: meminta.**
- Kerangka EDGE mengingat apa yang ditanyakan halaman pada bukaan terakhir (`ml.open.ask`) dan mengirimkannya bersama klik. Halaman mengambil jawabannya bila pertanyaannya persis sama; kalau tidak, ia bertanya sendiri. Rinciannya di
  `PAGE_LOAD_ARCHITECTURE.md` bagian 2 dan 3a.
- Harga live berangkat bersama permintaan data, bukan sesudahnya.
- Jawaban 503 ditanyakan sekali lagi sesudah 0,5 detik.

**F. Peramban: menyimpan dan membuka.** Berkas disimpan di IndexedDB menurut sha256, paling banyak 50 MB, yang paling lama tidak dipakai keluar dulu (`terminal/src/data/rack.ts`). Setiap berkas diperiksa ukuran dan sha256-nya sebelum digambar,
dari jaringan maupun dari simpanan. Web Worker membuka dan memilahnya bertahap: harga dulu, lalu broker tahun terakhir, lalu seluruh riwayat broker, lalu events (`terminal/src/data/worker.ts`).

**G. Peramban: menggambar.** Bukaan pertama ditampilkan sekali saja, sesudah lengkap, menunggu paling lama 0,6 detik sesudah grafik jadi (`terminal/src/app/firstView.ts`). Ganti aset lewat satu fungsi (`main.ts` `switchTo`). Indikator yang perkiraannya
lebih dari satu bingkai layar dihitung di Web Worker (`terminal/src/app/offCompute.ts`).

**H. Aset yang kembali dibuka** (`terminal/src/data/live.ts` `VISITS`):
- Disimpan: jawaban `/bundle` dan hasil bukaan berkasnya, paling banyak 8 dan 150 MB per tab, 30 menit sejak terakhir terbukti masih terbaru. Dua yang terbaru selalu disimpan. Chart tambahan di multi-chart menyimpan 2.
- Digambar seketika, dan `/bundle` tetap ditanyakan **satu kali** di belakang layar, supaya kuota dan catatan akses tetap benar.
- Hasil pengecekan: sama, tidak ada apa-apa; ada publikasi baru, digambar ulang di tempat dari jawaban itu; hak sudah hilang, halaman dimuat ulang dan mengatakannya; gagal karena sebab lain, gambar yang ada tetap dipakai.
- Harga live: dipakai langsung bila belum mungkin ada candle baru sejak ditinggal (`liveFeed.ts` `upToDate`). Kalau mungkin ada, grafik menunggu kiriman live, supaya candle lama tidak pernah tampil sebagai yang terbaru.
- Pembanding (IHSG, BTC) dibaca sekali untuk semua aset yang memakainya.

**I. Banyak tab.** Satu aturan "apakah halaman ini dilihat" (`shared/seen.ts`) dipakai semua yang berulang. Tab di belakang menyimpan harga terbaru tanpa menggambar, alirannya ditutup sesudah 1 menit, dan simpanan asetnya tinggal satu. Harga di deretan tab
memakai satu aliran kecil sendiri (`shared/strip-live.ts`), jadi halaman di belakangnya tidak dibangunkan.

### 7.4 Berapa kali menunggu, dan berapa lama

| Keadaan | Yang ditunggu berurutan | Waktu |
|---|---|---|
| Halaman dibuka lagi (peramban sudah kenal) | kerangka, lalu jawaban data | grafik lengkap 1,7 detik; dulu perubahan terakhir 2,7 detik (beta 2026-12-24, 200 ms ditambahkan) |
| Aset pertama kali dibuka | jawaban `/bundle`, lalu unduhan berkasnya | saham 500-610 ms, koin 255-480 ms (uji); server menjawab dalam 17-45 ms (beta, 60 aset); pemakaian nyata 2026-12-26 10:09 UTC: enam ganti aset 33-41 ms, bukaan halamannya 196 ms |
| Aset yang tadi dibuka | tidak ada | saham 63-88 ms, koin 40-65 ms (uji) |
| Pindah tab EDGE | tidak ada | 70 ms pada prosesor 4 kali lebih lambat (uji) |

Aturan praktis: **waktu ≈ jumlah tunggu berurutan × jarak ke server.** Dari Indonesia satu perjalanan ke server sekitar 0,27 detik. Mengurangi satu tunggu lebih berarti daripada mengecilkan berkas.

### 7.5 Dari lambat menjadi cepat: apa yang diubah dan hasilnya

| Tanggal | Perubahan | Sebelum | Sesudah | Catatan |
|---|---|---|---|---|
| 2026-10-26 | 21 berkas per saham menjadi 5; simpanan peramban per sha256 | 3,15-3,51 detik | 0,94-1,16 detik; kunjungan kedua tanpa unduhan | M240 |
| 2026-12-24 | Lima izin per bukaan menjadi satu; permintaan berangkat bersama kerangka | 20 permintaan, kadang 2-4 detik atau gagal | 12 permintaan, satu izin | M1081, UD601 |
| 2026-12-24 | Ganti aset di tempat, bukan memuat ulang halaman | 1,8-2,2 detik | 1,2-1,3 detik; 0,6-0,9 bila pernah dibuka | M1086 |
| 2026-12-26 | Status rak dibaca di latar belakang | jawaban server 0,93-1,35 detik | sekitar 0,1 detik | M1170 |
| 2026-12-26 | Tab di belakang berhenti menggambar | pindah tab 669 ms, membuka tab koin keempat 6,2 detik | 70 ms, 2,8 detik (diukur berpasangan) | M1171 |
| 2026-12-26 | Catatan akses tidak menunggu disk | 16 dari 1.989 di atas 100 ms, paling lama 411 ms | tidak ada; paling lama 18 ms | M1172 |
| 2026-12-26 | Daftar berkas semua aset dibaca lebih dulu | bukaan pertama di server 389-701 ms | 17-45 ms | M1173 |
| 2026-12-26 | Aset yang kembali digambar dari simpanan | saham 507 ms, koin 670 ms | 63-88 ms, 40-65 ms | M1173 |
| 2026-12-27 | Pengunjung dan Free mendapat jalan muat yang sama: petunjuk awal menurut apa yang dibuka pembaca, contoh dipotong sebelum diminta | halaman contoh 1,48-1,70 detik, Terminal pengunjung 1,39 | 0,87-0,90 detik, Terminal 0,88 (uji, bukaan berikutnya) | M1490 |
| 2026-12-26 | Bangunan lama benar-benar dilepas dari memori | bertambah sekitar 80 MB tiap ganti aset | berhenti naik di sekitar 200-285 MB | M1091, M1174 |

### 7.6 Kalau terasa lambat: urutan memeriksa

1. **Lambat di mana?** Log HTTP edge-bff di Railway (RailQL): `http{service=edge-bff path:/bundle}`, kolom `upstream_req_duration`, dalam milidetik. Di atas 300 ms berarti server (langkah 2). Di bawah 100 ms berarti peramban atau jaringan (langkah 3).
2. **Server.** Log terminal-api: `grant_slow` menyebut waktu tiap langkah izin; `manifests_ahead` harus ada sesudah setiap mulai dan setiap publikasi, dengan `failed` 0; `state_read_failed` dan `bucket_retry` berarti rak sedang rewel.
3. **Peramban.** Buka `/terminal-app/?perf=1`: waktu tiap tahap, dan setiap berkas dari `net` atau `cache`. Berkas yang tadi dibuka tetapi tertulis `net` berarti simpanan tidak terpakai.
4. **Hanya saat banyak tab?** Bandingkan satu tab dengan lima tab. Kalau berbeda, ada yang tidak beristirahat (M1171).
5. **Makin lama makin lambat?** Ukur memori sesudah beberapa kali ganti aset (alat di bawah). Naik terus berarti ada bangunan lama yang tertahan (M1174).
6. **Sejak kapan?** Ukur versi sekarang dan versi sebelumnya di mesin yang sama, bergantian. Angka dari dua hari yang berbeda tidak bisa dibandingkan.

Alat ukur:

| Alat | Menjawab |
|---|---|
| `verification/page_load/ticker_switch.mjs` (`time`, 30 detik) | berapa ms sampai grafik tampil: aset pertama kali, aset yang kembali, koin dan saham |
| `verification/page_load/moving_figures.mjs` (dipanggil uji halaman, 12 detik) | apakah kursor tertahan saat angka di halaman bergerak |
| `verification/page_load/ticker_switch.mjs` (`memory`, 30 detik) | berapa MB yang ditahan sesudah setiap ganti aset |
| `verification/asset_door/ud719_live_check.py` | di server yang sebenarnya: bukaan pertama 60 aset |
| `verification/asset_door/ud714_live_check.py` | di server yang sebenarnya: bukaan sesudah lebih dari satu menit sepi |
| `verification/asset_door/commit_wait_check.py` | apakah disk database membuat pencatatan menunggu |
| `verification/page_load/visitor_front.py`, `verification/page_load/visitor_ab.mjs` | halaman untuk pengunjung dan Free, dua versi berpasangan |
| `verification/page_load/measure_ab.py`, `verification/page_load/ahead_ab.py` | halaman EDGE sebelum dan sesudah, berpasangan |

### 7.7 Kegagalan yang pernah terjadi dan obatnya

| Gejala | Penyebab yang terbukti | Obat | Catatan |
|---|---|---|---|
| Data gagal diperiksa saat penerbit berjalan | Berkas ditimpa di nama yang sama; daftar lama menunjuk isi baru | Nama berkas memuat sha256; hapus yang lama belakangan | M250 |
| Unduhan terpotong dilaporkan sebagai data rusak | Kegagalan jaringan dan data rusak diperlakukan sama | Unduhan diulang dua kali; hanya isi yang utuh diperiksa | M251 |
| Seluruh proses penerbit berhenti karena satu permintaan rak dibatalkan | Tidak diulang; lalu daftar "yang boleh diulang" disalin tidak lengkap ke layanan baru | Satu aturan yang sama di tiga layanan, dijaga tes | M263, M1155, M1160 |
| Membuka Terminal gagal atau 2-4 detik saat database sibuk | Lima permintaan menunggu satu kunci akun | Satu permintaan, diulang sekali bila 503 | M1081 |
| Semua bukaan melambat sejak rak kedua ditambah | Status rak dibaca di dalam permintaan, satu per satu | Dibaca jalur sendiri, untuk rak mana pun | M1170 |
| Aset pertama kali dibuka selalu lebih lambat | Daftar berkasnya dibaca dari wilayah lain saat orang menunggu | Dibaca lebih dulu untuk semua aset | M1173 |
| Sesekali satu bukaan 0,5 detik lebih lama | Pencatatan akses menunggu disk | Transaksi catatan tidak menunggu disk | M1172 |
| Ganti aset lebih lambat sesudah aturan "tampil sekali, lengkap" | Ganti aset memuat ulang halaman, jadi ikut membayar aturan bukaan | Ganti di tempat | M1086 |
| Memori naik terus | Bagian yang dibuat ulang mendaftar ke daftar seumur halaman dan tidak pernah keluar | Setiap pendaftaran diakhiri bersama bangunannya | M1091, M1174 |
| Pindah tab makin lambat setiap ada koin | "Terlihat" ditanyakan ke peramban; tab EDGE di belakang tetap dianggap terlihat | Tanyakan `shared/seen.ts` | M1171 |
| Grafik beku 0,4-0,9 detik di timeframe kecil | Indikator memindai semua candle di layar utama | Dihitung di Web Worker bila diperkirakan lebih dari satu bingkai | M1012 |
| Kursor berhenti sampai 0,75 detik setiap ada harga baru | Setiap indikator menggambar ulang seluruh riwayatnya, dan semuanya dihitung sekaligus | Hanya candle yang berubah digambar; bagian lain bergantian di sela dua bingkai (aturan 13) | M1703 |
| Pencarian tersendat saat daftar membesar | Semua baris ditulis ulang tiap huruf | Hanya 60 baris pertama digambar sampai digulir | M1151 |
| Gerakan mouse berat dengan banyak gambar | Pustaka gambar menyalin semua candle tiap gerakan | Satu salinan sampai datanya berubah | M1109 |
| Permintaan yang dikirim lebih awal menggantung 20 detik | Halaman ternyata tidak membutuhkannya | Diakhiri begitu bukaan selesai | M1145 |
| Unduhan yang gagal ditulis "tidak ada data" dan tidak pernah dicoba lagi | "Belum terbit" dan "gagal dibaca" dijadikan satu jawaban, dan kegagalannya ikut disimpan | Dua jawaban berbeda; yang gagal tidak disimpan dan dicoba lagi | M1406 |
| Pengunjung dan akun Free lambat padahal beta cepat | Percepatan diberikan menurut ada tidaknya sesi atau hak penuh; jalan muat contoh tidak pernah diukur | Petunjuk awal menurut yang dibuka pembaca; setiap jenis pembaca diukur | M1490 |
| Halaman menunggu jawaban yang pasti menolak | Bacaan milik akun diminta juga untuk pembaca tanpa haknya | Dijawab di halaman dari hak yang sudah diketahui | M1490 |
| Permintaan yang sama dikirim lagi tiap ganti timeframe | Simpanannya ikut hilang bersama bangunannya | Disimpan selama asetnya dan publikasinya sama | M1406 |
| Harga dan persentase koin hilang dari tab | Lebar tab dihitung untuk nama saham empat huruf | Lebar mengikuti nama | M1175 |
| Layout yang diminta tertimpa layout lama | Jawaban penyimpanan yang terlambat dipakai tanpa memeriksa apakah masih berlaku | Jawaban hanya dipakai bila yang dibicarakan masih terbuka | M1168 |

Pola yang berulang: **perbaikan sering menambah masalah di tempat lain.** M1174 lahir dari perbaikan M1171 pada hari yang sama, karena hanya sebagian pemeriksaan dijalankan. Setiap perubahan di `terminal/src`, sekecil apa pun, menjalankan
`ticker_switch_check.mjs`.

### 7.8 Jebakan saat mengukur

| Jebakan | Akibatnya | Yang benar |
|---|---|---|
| Mengukur tanpa jarak ke server | Semua terlihat cepat; tunggu berurutan tidak kelihatan | Tambahkan 200 ms per permintaan |
| Data uji kecil | Lolos di uji, lambat di data sebenarnya | Ukuran yang sama dengan yang terbit (aturan 5) |
| Satu halaman saja | Beban tab lain tidak terlihat (M1171) | Beberapa tab di kerangka EDGE yang sebenarnya |
| Kursor diam, atau harga diam | Semua terlihat mulus; macetnya hanya muncul saat keduanya bergerak (M1703) | Kursor digeser terus sambil harga berubah tiap detik, dengan enam indikator terpasang |
| Server tiruan tidak punya satu daftar | Daftar yang gagal diminta ulang tiap kali, menambah satu perjalanan palsu | Tiruan menjawab semua yang dijawab server |
| Alat uji memegang elemen halaman | Memori terlihat bocor padahal alatnya yang menahan | Pakai `locator`, bukan `waitForSelector` |
| Mengukur penyimpanan dengan transaksi kosong | Transaksi yang tidak menulis apa pun tidak pernah menunggu disk | Tulis sesuatu yang nyata |
| Satu kali ukur | Kebetulan dianggap hasil | Beberapa kali, sebut median dan yang terburuk |
| Menebak dari satu angka aneh | Pada 2026-12-26 dugaan pertama tentang satu bukaan 0,62 detik keliru; log layanannya menunjuk disk (M1172) | Cari catatan waktu layanan itu dulu |

### 7.9 Tes yang menjaga

| Tes | Yang dijaga |
|---|---|
| `verification/terminal_api/terminal_look/ticker_switch_check.mjs` | ganti di tempat sama dengan memuat ulang; jalur 8 memori; jalur 9 aset yang kembali, publikasi baru, hak yang hilang |
| `apps/edge-bff/terminal/tests/data/asset_door.test.ts` | satu `/bundle` per kunjungan, batas simpanan, bagian yang gagal tidak disimpan |
| `apps/edge-bff/terminal/tests/data/live_candles.test.ts` | harga live menyambung ke harga tersimpan; kapan simpanan live masih terbaru |
| `apps/edge-bff/terminal/tests/data/seen.test.ts` | yang tidak dilihat beristirahat; pendaftaran diakhiri bersama bangunannya |
| `apps/edge-bff/terminal/tests/data/opening_ask.test.ts`, `apps/edge-bff/terminal/tests/data/page_ahead.test.ts` | permintaan yang berangkat bersama klik |
| `apps/edge-bff/tests/test_opening_ahead_browser.py` | setiap permintaan pada bukaan, di kerangka yang sebenarnya |
| `apps/edge-bff/tests/test_tabs_live_browser.py` | tab di belakang tidak menggambar; harga di tab sama dengan label grafik |
| `apps/edge-bff/tests/test_reader_hints.py`, `apps/edge-bff/tests/test_visitor_road_browser.py` | pengunjung, Free dan Paid di setiap tab: petunjuk awal, contoh yang siap sebelum diminta, halaman depan |
| `apps/edge-bff/tests/test_first_reads.py` | halaman tidak membaca di luar pintu bersama |
| `apps/terminal-api/tests/test_state_read.py` | status dan daftar berkas dibaca di latar belakang; publikasi lama tidak tersaji di bawah yang baru |
| `apps/terminal-api/tests/test_grant_commit.py` | hanya catatan yang tidak menunggu disk |
| `apps/terminal-api/tests/test_bucket_retry.py`, `scripts/tests/test_bucket_rule.py` | apa yang diulang, satu aturan di tiga layanan |
| `verification/terminal_api/terminal_look/derivatives_check.mjs` | indikator futures koin: data diminta hanya bila indikatornya ada di grafik, angka live masuk tanpa membangun ulang grafik, gagal baca pulih sendiri |
| `scripts/tests/test_page_performance_doc.py` | bagian ini sendiri: berkas, angka, dan catatan yang disebutnya masih benar |

### 7.10 Angka-angka di kode

Tes membandingkan tabel ini dengan kodenya. Kalau angkanya diubah di kode, ubah juga di sini beserta alasannya.

| Nama | Nilai | Berkas | Artinya |
|---|---|---|---|
| `BUCKET_THREADS` | `16` | `apps/terminal-publisher/publisher.py` | permintaan rak bersamaan saat menerbitkan |
| `DELETE_AFTER_SECONDS` | `600` | `apps/terminal-publisher/publisher.py` | berkas lama dihapus paling cepat sesudah ini |
| `PART_BARS` | `10_000` | `apps/asset-publisher/publisher.py` | candle terbanyak dalam satu blok koin |
| `manifest_cache_seconds` | `60` | `apps/terminal-api/app/config.py` | jarak membaca status publikasi |
| `AHEAD_THREADS` | `6` | `apps/terminal-api/app/bucket.py` | daftar berkas yang dibaca bersamaan |
| `ASKED_KEPT` | `500` | `apps/terminal-api/app/bucket.py` | aset yang baru diminta, dibaca lebih dulu |
| `KEPT_ROUNDS` | `3` | `apps/terminal-api/app/bucket.py` | putaran terlewat sebelum permintaan membaca sendiri |
| `RETRY_DELAYS` | `(0.25, 0.75, 1.5)` | `apps/terminal-api/app/bucket.py` | jeda mengulang baca rak, detik |
| `GRANT_SLOW_MS` | `500` | `apps/terminal-api/app/main.py` | izin selambat ini dicatat per langkah |
| `CACHE_LIMIT` | `50_000_000` | `apps/edge-bff/terminal/src/data/rack.ts` | simpanan berkas di peramban, byte |
| `FILE_RETRIES` | `2` | `apps/edge-bff/terminal/src/data/rack.ts` | unduhan yang gagal diulang |
| `AGAIN_MS` | `500` | `apps/edge-bff/terminal/src/data/live.ts` | jeda sebelum bertanya lagi sesudah 503 |
| `VISITS_KEPT` | `8` | `apps/edge-bff/terminal/src/data/live.ts` | aset yang disimpan per tab |
| `VISITS_BYTES` | `150_000_000` | `apps/edge-bff/terminal/src/data/live.ts` | ukuran terbanyak simpanan itu |
| `REUSE_MS` | `30 * 60_000` | `apps/edge-bff/terminal/src/data/live.ts` | umur simpanan sejak terakhir terbukti terbaru |
| `UNSEEN_MS` | `60_000` | `apps/edge-bff/terminal/src/data/live.ts` | tab tidak dilihat selama ini hanya menyimpan satu aset |
| `SERIES_KEPT` | `24` | `apps/edge-bff/terminal/src/data/liveFeed.ts` | deret harga live yang disimpan |
| `LIVE_WAIT_MS` | `1500` | `apps/edge-bff/terminal/src/data/liveFeed.ts` | grafik menunggu harga live paling lama |
| `HIDDEN_PAUSE_MS` | `60_000` | `apps/edge-bff/terminal/src/data/liveFeed.ts` | aliran tab di belakang ditutup sesudah ini |
| `POLL_MS` | `10_000` | `apps/edge-bff/terminal/src/data/derivatives.ts` | jarak menanyakan angka futures live, hanya selama halaman dilihat dan indikatornya ada |
| `KEPT` | `6` | `apps/edge-bff/terminal/src/data/derivatives.ts` | koin dan timeframe yang angka futuresnya disimpan (4 sampai 27 Desember 2026; Futures & Spot Loaders bisa membaca empat timeframe satu koin sekaligus, jadi pilihan sebelumnya ikut terbuang) |
| `HOLD_MS` | `600` | `apps/edge-bff/terminal/src/app/firstView.ts` | bukaan pertama menunggu bagian terakhir paling lama |
| `HOLD_MS` | `20_000` | `apps/edge-bff/shared/opening-ask.ts` | jawaban yang dikirim lebih awal ditahan paling lama |
| `MAX_TABS` | `8` | `apps/edge-bff/shared/workspace-tabs.ts` | tab EDGE terbanyak |
| `MAX_STREAMS_PER_OWNER` | `6` | `apps/edge-bff/app/live_prices.py` | aliran harga per akun (grafik; deretan tab dihitung terpisah) |

### 7.11 Menirunya di edgefinance.id

**Keadaan sekarang (dibaca 2026-12-26):** edgefinance.id dan www mengalihkan ke app.edgefinance.id (301, diatur di Hostinger). Belum ada situs sendiri di sana. Isi situsnya belum diputuskan (register UD721), jadi bagian ini memisahkan yang
pasti dari yang masih usulan.

**Yang harus sama, apa pun isi situsnya:**
1. Baca berkas yang sudah diterbitkan. Jangan membuat jalur kedua ke database, dan jangan menerbitkan salinan kedua: rak dan bentuk berkasnya sama, jadi angkanya pasti sama dengan app.
2. Satu permintaan per aset yang menjawab semua alamat berkas, dari daftar yang sudah ada di memori server.
3. Berkas disimpan di peramban menurut sha256 dan diperiksa sebelum digambar. `rack.ts`, `price-rows.ts`, dan `reference-file.ts` bisa dipakai apa adanya.
4. Yang tidak saling membutuhkan berangkat bersamaan; harga live bersama data.
5. Ganti aset di tempat; yang tadi dibuka digambar dari simpanan dengan batas ukuran.
6. Yang tidak dilihat beristirahat.

**Yang akan berbeda, dengan usulan saya (belum diukur, belum diputuskan):**

| Hal | Mengapa berbeda | Usulan |
|---|---|---|
| Pengunjung tanpa akun | Hak yang sudah diputuskan untuk pengunjung sekarang hanya BBCA (`ACCESS_MATRIX.md`) | Putuskan dulu aset dan data apa yang boleh dilihat umum |
| Wilayah server | Server app di San Francisco karena databasenya di sana; satu perjalanan dari Indonesia sekitar 0,27 detik | Situs umum tidak butuh kuota per akun, jadi layanan pembacanya bisa ditaruh di wilayah bucket (Singapura): lebih dekat ke pembaca dan ke berkas |
| Tempat menjalankan | Hostinger sekarang hanya mengalihkan alamat; pemberi alamat berkas butuh program server yang selalu hidup | Layanan kecil sendiri di Railway dengan domain edgefinance.id |
| Alamat | Memanggil app.edgefinance.id dari situs lain butuh izin lintas situs dan kuki pihak ketiga | Setiap situs punya gerbangnya sendiri; peramban hanya bicara ke alamat situs itu |
| Izin mengunduh dari rak | Rak berkas hanya menjawab halaman dari alamat yang terdaftar. Tanpa itu semua unduhan ditolak peramban | Tambahkan alamat edgefinance.id dengan `scripts/terminal_bucket_cors.py`. **Jebakan:** perintah `set` mengganti seluruh daftar, jadi alamat beta dan live harus ikut ditulis; kalau tidak, app berhenti memuat data. Aturan keamanan halamannya (`connect-src`) juga harus menyebut rak |
| Simpanan bersama (CDN) | Berkas bernama sha256 aman disimpan lama, tetapi berkas umum bisa diunduh siapa saja | Hanya untuk data yang memang boleh terbuka |
| Harga live untuk umum | Pengunjung sekarang mendapat candle per jam dengan jeda, bukan aliran live | Ikuti aturan yang sama sampai diputuskan lain |

**Urutan membangun:** (1) putuskan isi dan hak; (2) layanan pembaca rak dengan daftar di memori, ukur jawabannya; (3) satu halaman aset: harga dari berkas, disimpan dan diperiksa; (4) ganti aset di tempat dan simpanan kunjungan; (5) harga live; (6) pengukuran
berpasangan dari Indonesia sebelum dibuka.

**Syarat lulus sebelum dibuka** (pada 200 ms per permintaan, ukuran data sebenarnya):
- [ ] Jawaban daftar berkas di server: paling lama 100 ms, termasuk aset yang belum pernah dibuka.
- [ ] Aset pertama kali: paling banyak dua tunggu berurutan; tidak lebih lambat dari app di mesin yang sama (saham sekitar 0,6 detik).
- [ ] Aset yang kembali: tanpa tunggu; di bawah 100 ms.
- [ ] Kunjungan kedua: tidak ada berkas data yang diunduh ulang.
- [ ] Sepuluh kali ganti aset: memori berhenti naik.
- [ ] Publikasi baru terlihat tanpa memuat ulang, dan data lama tidak pernah tampil di bawah tanggal baru.
- [ ] Satu permintaan rak yang gagal tidak menggagalkan halaman.
- [ ] Beta dan app masih memuat data sesudah alamat baru didaftarkan di rak.

### 7.12 Yang belum cepat

- Bukaan pertama sebuah saham masih mengunduh berkasnya (0,2-0,3 detik); koin lebih ringan karena tanpa data broker.
- Satu menit pertama sesudah terminal-api mulai: daftar yang belum sempat dibaca masih menunggu rak.
- Memuat ulang seluruh halaman tidak membawa simpanan kunjungan; berkasnya tetap dari simpanan peramban.
- Screener, Backtest, dan Broker P&L punya pekerja yang tidur bila sepi; bukaan pertama sesudah itu menunggu pekerjanya bangun (`PAGE_LOAD_ARCHITECTURE.md` bagian 2).
- Kecepatan di layar pengguna di Indonesia belum diukur untuk perubahan 2026-12-26: yang sudah terbukti di pemakaian nyata adalah jawaban servernya; waktu sampai grafik tampil berasal dari mesin uji.
- Situs live menjalankan kode yang lebih lama sampai dipindahkan atas permintaan user.
