# EDGE page load architecture

The user, 2026-12-11: "Buat juga dokumen ya dan update page_performance MD sebagai dokumen reference arsitektur." This
document says **how** an EDGE page gets from an address to its figures: every step, who answers it, what is kept where,
and why. `PAGE_PERFORMANCE.md` holds the rules, the budgets and the checks; this document is the map those rules are
applied on. Read both before adding a page or changing how one loads.

Where it runs: the design below is the code of `077747c4` (ERRORS M651 A and B, M653 items 1, 2, 4, 5 and 7). The beta
runs it after the push of `main` the user confirmed on 2026-12-11; the live site runs the older page code until `live`
moves (section 8 says what the live site already gets).

One instrument's whole road (publisher, bucket, terminal-api, browser, live prices), with the traps and what edgefinance.id copies:
`PAGE_PERFORMANCE.md` section 7.

## 1. The parts

| Part | What it is | Where |
|---|---|---|
| Browser | the shell and, inside it, one frame per page | the reader's device |
| edge-bff | the website's server: sign-in, the shell, the pages' built files, and the relay of every data read | Railway, region `sfo`; the beta `edge-bff`, the live site `edge-bff-live` |
| terminal-api | the only service that reads the bucket for the pages; grants a read per file and counts quotas | Railway, `sfo`, shared by both sites |
| The bucket | the files the publisher wrote, each with its sha256 | region `sin` |
| terminal-publisher | a scheduled job that reads PostgreSQL and writes the files; no page asks PostgreSQL for a figure | Railway cron |
| Workers | screener-worker, backtest-worker, broker-pnl-worker: answers computed from memory | Railway, shared |

Three kinds of page reach their data differently:

- **Page-file pages** (Overview, Sector Analysis, Radar, Watchlist, Corporate Actions, Broker P&L, Leaderboard): an
  index, then files by name and sha256, through `apps/edge-bff/app/pages.py` (`PageFiles`).
- **Worker pages** (Screener, Backtest): a catalog and answers from a worker, through `app/screener.py` and
  `app/backtest.py`. The new Screener (EXEC-SCREENER-SIMPLE) the same way from the screener-table service, through
  `app/screener2.py`: its list and dates are first reads (section 3), its questions are POSTs. Its example is that service's answer to one
  ready-made screen, kept by edge-bff (`app/examples.py` `Screener2Latest`, EXEC-LIVE-PARITY stage 2), so no visitor asks the service.
- **The Terminal**: per-ticker bundles and cuts from terminal-api (`apps/edge-bff/terminal`; the user: "Terminal jangan
  disentuh").

## 2. The steps of one load

A reader opens `/corp_actions` (any page-file page takes the same path). Times are the local measurement with 100 ms
added to every request (`verification/page_load/README.md`).

| # | Step | Asked by | Answered by | Kept by the browser |
|---|---|---|---|---|
| 1 | The shell's document (`static/index.html`, 388 KB, 68 KB sent) | the address | edge-bff | yes, checked every time (ETag, a 304 when unchanged) |
| 2 | The shell's seven scripts, `/edge-*.js?v=<hash>` | the document | edge-bff | for good: the name carries the content |
| 2 | The session and the configuration (`/api/v1/auth/session`, `/api/v1/auth/config`) | a hint in the document, so with step 2, not after the scripts ran | edge-bff | no |
| 2a | AI Screener: `cards-*.js`, the drawing of its answers about one stock and of its tests (29 KB, `ai_screener/src/cards-load.ts`); `tips-*.js`, the chart of a pattern beside the pointer (6 KB), a file of its own since 2026-12-29: the page's one script went from 150 to 147 KB; `panes-*.js`, one stock's candles with its indicators under them and the figures side by side (12 KB, UD1014); since 2027-01-01 `talk-*.js`, what a word means, Rewind and Branch (17 KB, UD1150), and `whole-*.js`, the window with every row (13 KB): the page's one script went from 149 to 140 KB; since 2027-01-02 `parts-*.js`, the menu of a chip of "Understood as" (9 KB, UD1174), fetched on the first press of one, and `add-*.js`, the window of the "+" with the shared search and broker picker (18 KB, UD1175), on the first press of it | the page itself, 0.4 s after it stands or with the first answer that needs it; the sentence of an answer never waits for it | edge-bff | for good (a hashed name) |
| 2b | The AI chat in the Terminal's right panel (UD1034, a lab module, 2026-12-29): the AI Screener's own page in a frame over the panel (`/ai_screener-app/?chart=1`), made at the first press of its icon and kept while the Terminal stands, so a rebuild of the page (a timeframe, a ticker) neither hides it nor empties it; `beside-*.js` (70 KB since stage 2 of 2026-12-30) comes with that address alone, `days-*.js` (1.09 MB, 205 KB on the wire: the formulas of every indicator) with the first answer about days. The candles and the broker rows are read from the Terminal's own chart, nothing is fetched again. Measured: 0.28 s from the press to the page, 3 MB of memory, some 0.1 s for the days of 709 candles. Beside a coin (UD1045, 2026-12-30; `beside-*.js` 91 KB, 34 on the wire) the file of the formulas and the contract's file are asked for with the opening of the chat, not with the first answer; from the service's answer to the figures on the page 42 to 105 ms at 7,226 candles of an hour and 37 to 134 ms at 8,654 of five minutes, Update 62 to 70 ms | the icon; the first question about days | edge-bff | for good (hashed names) |
| 2 | The page's script and style (`/<page>-app/assets/*`) | a hint in the document | edge-bff | for good (a hashed name) |
| 3 | The frame's document (`/<page>-app/`) | the shell, once the session answered (the Terminal of a workspace tab: with step 2, held, below) | edge-bff | checked every time |
| 4 | The page's index (`/api/v1/<page>/index`) | a hint in the frame's document, so with it | edge-bff, from terminal-api | no: it says what is published now |
| 4 | Every file whose name the page can tell before the index answers | the page's script (`shared/early-read.ts`) | edge-bff | checked every time (ETag is the sha256) |
| 5 | The files the index names, by sha256 | the page | edge-bff: from its memory, else a grant from terminal-api and the bytes from the bucket | checked every time; a 304 costs no body |
| 6 | The rest of a file published in parts | the page, after the first paint | as step 5 | as step 5 |

Steps with the same number start together. What is left in a row is 1 → 2 → 3 → 4 → 5: the document, the session, the
frame's document, the index, the files. For the Terminal of a workspace tab, in a browser that was signed in last time, it is
1 → 2 → 5: the frame's document and its data request leave with the session read ("The Terminal's opening travels with the
shell", below). Before M651 and M653 it was eight in a row (document, scripts, session,
preferences and models, frame document, page script, index, files).

**A page that also asks a worker** (Broker P&L, Leaderboard; UD203, ERRORS M656). The broker-pnl-worker sleeps when
nobody uses it and loads each page's data only when that page is used (`apps/broker-pnl-worker/CONTRACT.md` 5.2). Its
answers are not needed for the page's first view (the default period and group are page files), so:
- at step 4, edge-bff's answer to the page's index also sends the worker `POST /v1/warm` with the page's part, in the
  background and at most once a minute per part (`app/pages.py` `PageFiles(opened=...)`, `app/wake.py` `Warmer`); a
  sleeping worker is started by the wake transport; the index does not wait for it, and a failed warm is only logged
  (`downstream_warm`);
- a worker answer asked while the worker still loads is a 503 `WARMING` with `Retry-After` (at most 60 s,
  `app/terminal_access.py` `WARMING_MAX_S`); the page keeps that read as loading, says the figures are being prepared,
  and asks again after the wait, at most eight times (`shared/warming.ts`, used by both pages); any other refusal is
  shown at once.
The Pattern Scan page does not follow that rule: opening it wakes no worker (EXEC-CHART-PATTERNS PS-R12, the user
2026-12-18: "visiting the pattern scan page harusnya tidak membangunkan worker. hanya melakukan klik screen now (1) yang
akan membangunkan dan menjalankan screen"; it replaced the morning's wake on open, "Pattern Scan saja"). Its first request,
`GET /api/pattern-scan/v1/stored`, answers the stored results (the scans of 11:00 and 15:00 WIB, or an earlier Screen's)
from PostgreSQL and never reaches the pattern-worker. Only the Screen button does, and only when the stored results are
not of the newest data and engine (`verification/pattern_scan/CONTRACT.md` section 4): its call to a sleeping worker is
refused at the connection, and edge-bff's worker client (`app/wake.py` `async_transport`) asks the worker's `/health`
until it answers and sends the call again; a scan that reaches the worker while it still loads is answered 202 and asked
again on the next poll, and a read answered 503 `WARMING` or `SCREENER_NOT_READY` with `Retry-After` is kept as loading
and asked again within the shared two minutes (`shared/warming.ts`, `pattern_scan/src/api.ts` `warmRead`: a scan's key,
and a 503 WARMING of the candles' read). So the first Screen after a sleep waits for the worker's start: measured on
Railway 2026-12-18, a 3 s start and a 24 s load of the publication. Since CP70 B (the user 2026-12-18: "B") the chart's candles do not wait for the worker: they are the stock's
published files read as the Terminal reads them, `POST /api/terminal/v1/bundle` (1D: `datasets ['price']`, the price
pack; 15m, 1h, 4h: `datasets []` with the `timeframe`, its intraday parts and `utc_offset_seconds`), each file from the
browser's file cache by its sha256 or downloaded and checked (`shared/reference-file.ts`), decoded by the Terminal's own
code (`shared/price-rows.ts`), the newest window drawn (1D 250, 4h 500, 1h and 15m 1,500 bars, or as far back as
the first view of the pattern needs, three times its length and at least 60 bars before it, at most 6,000 bars: EXEC-REFINE-23DEC D5, 2026-12-23,
`pattern_scan/src/api.ts` `windowRows`); a dataset the plan does not hold answers `locked` and the
plot area says so.
Since CP241 (EXEC-CHART-PATTERNS, 2026-12-26; ERRORS M1422) those files are read once the person goes to the chart; what a pattern's first
view needs is read before the click ("What is read before it is asked for", below) from what the scan kept beside its result
(`GET /api/pattern-scan/v1/candles`: answered from edge-bff's memory, no worker woken and no price read from the database for a person; the memory
is filled beside the requests, by the scan that ends, after a start and when a newer result is stored), within the same plan's rights.
Measured: locally (the worker's bench, 2026-12-11, files served from the same machine) the Broker P&L part loads in
5.9 s and the Leaderboard part in 4.7 s; on Railway, where the files come from the bucket, the worker's start of
2026-12-08 (deployment `2828d612`, both parts at once) took 31.1 s and 29.2 s. A sleeping service itself starts in 1-3 s
(RAILWAY_CHANGELOG 2026-11-02, the screener-worker and the backtest-worker). So after a quiet spell the wait is mostly
the load of the data, whether the service slept or stayed awake and dropped its data (UD203, the user's question of
2026-12-12).

**Why step 3 waits for step 2.** The shell decides which page to start, and whether the reader may see it, from
the session. The one exception is the Terminal of a workspace tab (the user 2026-12-24, UD601 step 3: "Bangun semuanya";
it changes UD199's choice of 2026-12-11 for that page), next.

**The Terminal's opening travels with the shell (UD601, the user's go 2026-12-24: "Bangun semuanya"; ERRORS M1081;
`shared/opening-ask.ts`, `static/edge-app.js` `openingAhead`).** The page's first picture needs one answer of the data
service and a few reads of the account, and it could ask only once its document and script had loaded and run. Now:
- *What is asked is what was asked last time.* The page keeps, per workspace tab, the text of its `/bundle` request and the
  addresses of the account's reads it made before it was shown (`ml.open.ask`, a `user` key: gone at a sign-out or with
  another account). At the next opening on that tab the shell sends exactly those; the page takes an answer only when it is
  about to ask for exactly that, else it asks itself. No rule about tickers, timeframes, plans or addresses is repeated in
  the shell. An answer is kept in memory only, for one taker, 20 s at most. What the page did not ask by the end of its opening
  (another `/bundle` text, a read it no longer makes) is ended then, not left open for those 20 s (ERRORS M1145).
- *When.* Together with the shell's own read of the session, in a browser whose last session was an account's (the mark
  `lastLogin`) and with that session's write token (kept beside the ask; it opens nothing without the session's own cookie).
  The server decides on the cookie as for any request. No session, one that still waits for the authenticator, another
  account, or a plan without the Terminal: the requests are ended and their answers dropped; another session of the same
  account, or no token kept: sent once the session answered.
- *The frame.* The tab's frame starts at the same time, held (`data-held`) and invisible: until the shell lets it go its
  script reads no setting, asks nothing and draws nothing. The live site has no workspace tabs yet, so there only the
  requests leave early, not the frame.
- *One grant.* `/bundle` with `"references"` answers the ticker's files and the reference lists in one transaction; five
  requests waited for one another on the account's lock before. A 503 is asked once more by the page. An older terminal-api
  refuses the key and the page asks as before.
- *One read, every reader.* The shell and the page's parts share one answer per address while the page opens
  (`edge.ahead`): the alerts list was read five times an opening.
Guard: `tests/test_opening_ahead_browser.py` (every storage call and request of a held frame, every address read, no
figures for a session that is not there), `terminal/tests/data/opening_ask.test.ts`.

*A visitor's Terminal takes the same road (ERRORS M1490, 2026-12-27).* The mark of a visitor's browser (`GUEST_IDENTITY`) sends its kept
`/bundle` and reads too, without a write token (a visitor has no session); the 401 of the session read no longer drops them
(`static/edge-client.js` `reset`). And no reader waits for a refusal known beforehand: a read of the account's saved objects (alerts, drawings,
layouts, presets, watchlists) whose right the access does not hold is answered in the page (`terminal/src/data/layoutsApi.ts` `savedClient`, `right`),
where the first view used to wait for the 401 or 403. `tests/test_opening_ahead_browser.py`, `tests/test_reader_hints.py`.

**The site's own address shows a visitor the Market Overview's example** (B1, the user 2026-12-27: "A1 B1"; `principal.py` `VISITOR_HOME`, told to the shell by
`auth/config` `visitor_home`), so `/` carries that page's hints; `/login` stays the form, and so does `/` in a browser whose last session was an account's.

**The Terminal is shown once, complete (UD600, the user's go 2026-12-24; ERRORS M1080, KNOWN SLOP KS-33;
`terminal/src/app/firstView.ts`).** Its document shows only the loading ring (`<html class="view-pending">`) until the page
is built from every kept setting and what its first picture shows has answered: the drawings, the events' rail, a broker line
that rescales the prices, the logo, the text font. Nothing is painted from a default and corrected later, so the list of parts
does not matter: whatever is kept is there. What does not come in time never keeps the page back: 600 ms after the build at
most (`HOLD_MS`), 150 ms for an indicator computed beside the page (`BESIDE_MS`). While nobody sees the page each part is
drawn once, by its newest redraw (`drawOnce`); a panel that is folded or under the window's edge, and an indicator that is
switched off, are drawn when they are seen or after the page (`seenOnly`, `whenShown`). The shell's menu and tab strip are
hidden from its first frame on a page that opens on the Terminal, not slid away (`static/edge-app.js` `room`). Guard: `tests/test_rights_first_paint_browser.py`, whose
states come from the list of kept keys.

Measured 2026-12-24 on the beta's own answers (a stand-in in front of the beta: the code of `9f1244f9` against `9530e2d8`; the
user's layout on 1D, a maximised chart with its indicators and the right panel; 200 ms added to every request, reloads in turns, 12 for the
steps and 9 with a recording of the screen; medians, in brackets the lowest and the highest; this container draws in software, slower
than a person's computer):

| After a reload | Before | After |
|---|---|---|
| The frame's document asked | 450 ms | 254 ms |
| The data service's answer read | 1,130 ms | 703 ms |
| The chart built | 1,296 ms | 876 ms |
| The chart first seen | 1,526 ms (1,367-1,959), not complete | 1,731 ms (1,583-1,870), complete |
| The last change of the picture | 2,742 ms (2,567-2,895) | 1,731 ms (1,583-1,870) |
| Different pictures from the first chart on | 21 to 22 | 1 |
| Requests to `/api/` | 20 | 12 |

The stand-in answers a `/bundle` with references as the new terminal-api does: one request to the beta, the lists' addresses from its last
answer. An earlier stand-in asked for the five at once, which queued behind the account's lock (M1081) and read 0.1 to 0.9 s slower.
What the picture waits for between the built and the shown chart: the recent broker years (1,084 ms), which move the price scale, and the
drawing of what they bring.

**The frame takes the shell's session (ERRORS M821 B, the user's go 2026-12-17: "jalankan ini").** Since step 3 starts a
frame only after the shell's session read answered, the shell already holds that answer when the page's script runs. A
page in EDGE's frame (any page that reads its session through `shared/edge-session.ts`) takes it instead of reading
`/api/v1/auth/session` again: an account's answer (`window.Edge.auth`), or, on a page that allows visitors (the Terminal),
the visitor's answer of `/api/v1/auth/guest` (`window.Edge.visitorAccess`). The identity checks run on it as on a read of
the page's own (`fromShell`, `accept`, `asVisitor`). Only the page's first read takes it: any later read (a 401, a new
entitlements version, a CSRF refusal) asks the server. Another origin, a page opened alone, nothing held or a failure:
the page reads its own, as before. A chart frame of the multi-chart Terminal still takes chart 1's answer (section 7a B).
Measured on the live site before the change (a visitor, first visit): the frame's second session and guest reads came
at 2.12-2.31 s after the shell's at 1.33-1.59 s. `terminal/tests/data/edge_session_adopt.test.ts`,
`tests/test_rights_first_paint_browser.py` (the Terminal frame reads neither).

**What depends on the person is drawn when the person is known (ERRORS M821 A, KNOWN SLOP KS-33).** A page draws no part
that depends on what the person holds (a ticker, a panel shown, folded or locked, a lock mark, a plan's buttons) from
its shipped markup, the browser's kept state or a fixed default. The Terminal ships `<body class="rights-pending">`
(the side columns, the Flow Timeline, the ticker and the plan's controls unseen, the ring naming no ticker) and draws
them in one step (`main.ts` `paintRights`) when the ticker the rights chose answered its `/bundle`: the ticker, the data
sets answered as locked, a bond, the panels' folds (`context.ts` `foldedAtStart`, the panels' own rule) and the
timeframes; the built page draws the same again. The ticker a page opens on comes from one rule
(`shared/opening-ticker.ts`: the Terminal and the Backtest). Measured in the browser guard (locally): the rights drawn
170-220 ms before the chart; on the code before, every case drew a part and then changed it (a visitor's panels open
then gone, a kept ticker after MAPI, the timeframes D then D W M).

**What the browser already knows is drawn with the first paint (ERRORS M1007, EXEC-REFINE-17DEC RF45, KS-33; since UD600
these paints happen behind the ring, above, and spare work at the build).** The parts of
the live Terminal that depend on this browser's settings and not on the ticker's data are drawn by `main.ts` `chromeFirst` in
the page's first script, before any read answers: no exchange label, the icon rail (`rail.ts` `railFirst`), the drawing tools'
column (`drawings.ts` `drawBarFirst`), the Alert, arrangement, Layout (named from the open layout) and Full screen buttons, and
the toolbar fitted with them; `paintRights` adds the Flow Timeline's fold (`data/flowFold.ts`, the panel's own rule) and the
ticker's logo (the version this browser last drew, `ml.logo.seen`, else the logo's empty frame). Each module draws its part
with one markup and its init in `start()` takes it over, so the first paint and the built page cannot differ. Measured on the
beta (AALI D, 2026-12-19): before, these parts changed 2.1 s after the first paint, when the chart was drawn; after, only the
chart area changes. Guard: `tests/test_rights_first_paint_browser.py` (`CHROME`).

**What grows with the candles is computed beside the page (ERRORS M1012, EXEC-REFINE-17DEC RF49, PAGE_PERFORMANCE.md rule 9).**
When the Terminal's page is built (its first load, a timeframe or ticker switch in place, a new intraday candle) and when a live
price changes the last candle, each indicator is computed again. One expected to take a frame or more on the chart's candles
(timed in this browser, `app/offCompute.ts`, `ml.calc.cost`) is computed in a second Web Worker beside the data worker
(`calc/computeWorker.ts`), so the chart is drawn and answers the mouse first, and the indicator is drawn when its answer comes;
an answer for a chart built again is dropped. Measured on the beta (AALI, the user's layout with Chart Patterns): the longest
block of a 15M switch 571 → 140 ms, a live change 378 → 0 ms. The first time a browser meets an indicator it computes it on the
page once, to measure it.

**The open tabs come with the session (EXEC-REFINE-23DEC D11, UD518 A, KNOWN SLOP KS-33).** The tabs of the workspace are
kept in this browser (`edge-workspace-tabs`: what a reload restores) and, since 2026-12-23, also on the account
(`edge-workspace-account`, one more `sync` preference; rules in `shared/workspace-account.ts`). No step is added: the copy
arrives with step 2 in the session answer's `preferences` (M651), is in the browser's storage before the shell mounts the
workspace, and the strip is painted once, with the tabs in it. It is read only at a sign-in or into a browser that holds no
tabs of its own; then the active tab's page is the one step 3 starts, and the other tabs load when opened, as after a reload.
Since UD538 A (2026-12-24, ERRORS M1029) the copy also names the Terminal layout that was open (its id and name, Autosave, a
fingerprint of chart 1's settings as that chart left them), so the Terminal opens in that layout with its drawings. What the
layout holds is not in the copy: with Autosave on, and only when chart 1's settings in the browser are not the ones the layout
was left with (`ml.layout.with`), the Terminal reads the layout from the account once, before the page is built (one GET, at
most 3 s; `terminal/src/app/layouts.ts` `layoutAgainFirst`); a layout that is gone, or no answer in time, opens the Terminal
with no layout chosen.
It is written about 3 s after the last change, when the window closes and at the sign-out, which waits for that write (at
most 2.5 s) before the browser is cleared. Guard: `tests/test_account_tabs_browser.py`.

**A Terminal opened for an alert starts on the alert's layout (EXEC-REFINE-23DEC D17, KS-33).** The shell leaves the alert's
ticker, timeframe and layout on the frame (`shared/alert-open.ts`). When nothing in the browser would be lost (no unsaved
change, one chart), the page's script reads that layout first (`GET /api/v1/terminal/layouts/<id>`, `main.ts` `boot` with
`app/layouts.ts` `alertLayoutFirst`) and then asks the ticker's `/bundle`: one read more before step 4, in place of a page
built on the open layout and loaded a second time. Measured locally: the alert's chart 477 ms after the click against
1,217 ms, and the other layout, shown for about half a second before, is never drawn. With unsaved work or a multi-chart
layout the page is built first and the layout opens as from the Layout menu. Guard: `tests/test_alert_chart_browser.py`.

**Another ticker is not a load (UD604, ERRORS M1086, the user 2026-12-24: "Bangun keempatnya").** Until then every pick loaded
the Terminal's page again: 73 requests to `/api/` and all the steps above, the first view's rule included. Now a ticker is
changed as a timeframe is (`main.ts` `switchTo`; the one door is `app/pick.ts`): the ticker and the tab's address are stored first, the
data is asked for with the session, the lists and the data worker the page already has (one `/bundle` and the ticker's files), the
chart in view stays whole under the ring, and then the parts are built again in the page. What the page keeps over such a build names
itself (`app/life.ts` `PAGE_ATTRS`, `pageLong`; the Watchlist panel's rows and place, `app/rail.ts`). Any failure loads the page on
the stored ticker, as before. A module that keeps an element it made once lets it go with the build (`onEveryDispose`; ERRORS M1193,
`terminal/tests/data/life.test.ts`). Still a load: a saved layout opened from the Layout menu, a sign-in, an address. Guards:
`terminal/tests/data/pick.test.ts`, `verification/terminal_api/terminal_look/ticker_switch_check.mjs`.

**A ticker that comes back (UD719, ERRORS M1173, the user 2026-12-26).** The page keeps its last loads (`terminal/src/data/live.ts` `VISITS`: the
answer of `/bundle` and what the worker read, at most 8 and 150 MB, 30 minutes from the last time they were found current; two for a chart of the
multi-chart, one in a tab put away for a minute). A ticker or timeframe that comes back is built from them: no request stands before the
chart. The order then: the chart; its one `/bundle` beside it (counted as every opening); the same announcement: nothing more; a newer one: built in place from
that answer, the view kept; refused (401, 403, 404): the page starts again on that ticker and says so; any other failure: what is drawn stays. Its live
bars are the ones held when no candle can have opened since the stream last followed it (`liveFeed.upToDate`), else the chart waits for the snapshot as a first opening
does. The benchmark's prices are read once for the tickers compared with it. Measured, 200 ms from the server: 40 to 88 ms on the day's chart against 507 to 670.

**What is read before it is asked for (UD605, UD607, ERRORS M1087, M1088; CP241, M1422).** Three pages know what the next press asks and no plan
counts it: the Screener's preview of the row under the pointer and of the rows beside the one shown (`screener/src/preview-ahead.ts`),
the file of a Leaderboard tab the pointer rests on (`leaderboard/src/data.ts` `ahead`), and the candles of the Pattern Scan rows drawn
(`pattern_scan/src/ahead.ts`: one request for all of them, whatever their timeframes, at most 60 stocks, 600 held). The press takes the same request
(PAGE_PERFORMANCE.md rule 7).

## 3. Hints: how a read starts with its document

A read whose address the server knows while it writes a document is named in that document as
`<link rel="preload" as="fetch" crossorigin>`; the browser starts it at once and the script's own `fetch` takes that
answer instead of asking again (`apps/edge-bff/app/shell_files.py`: `fetch_hint`, `with_hints`, `frame_hints`).

- The shell's document names its session and configuration reads and the script and style of the page's frame.
- A frame's document names its page's **first reads**: what its script asks as soon as it runs, at an address it knows
  without any state (`main.py` `page_app`; `shell_files.hints`). Each is named only to a session that holds every
  capability its route requires (`principal.holder`): the capabilities are read from the route's own `auth.need`
  dependencies (`shell_files.needs_of`), never written beside the hint; an address no route answers is never named.
- Which first reads belong to which page is registered beside the routes (`shell_files.first_read`, in
  `app.state.first_reads`): `PageFiles.routes` registers every page-file family's index; the Backtest registers its
  catalog and the Screener's (`app/backtest.py`), the Screener its catalog, universe, saved screens, own metrics and
  watchlist (`app/screener.py`), Pattern Scan its stored results of every timeframe, Strict (`app/pattern_scan.py` `FIRST_READ`, 2026-12-26). The Terminal's four reference lists were named too until UD601 step 1 (2026-12-24): they come
  with its `/bundle` now, so its document names none. The user
  2026-12-11, UD199: "Go with option B". `tests/test_first_reads.py` holds each list to what the page's source asks at
  its start, and opens a page in Chromium to see each read asked once, by the hint.
- A hint is consumed only by a request the same in address, method and credentials, and **not by a conditional one**: a
  page that sends its own `If-None-Match` makes a second request (measured in Chromium, scratchpad `hint2/`). So a first
  read is a plain GET; a page that keeps its own copy reads the answer's ETag to know whether that copy is current (the
  Screener's catalog and universe, `screener/src/api/live.ts` `conditional`), and the browser does the revalidation.
- A hint is consumed only inside the document that carries it. A `prefetch` in the shell is not reused by the frame
  (measured in Chromium), which is why the frame's document carries its own.
- **The hints follow what the reader opens, not whether there is a session** (ERRORS M1490, the user's go 2026-12-27: "Mulai tahap 1").
  Before, a visitor and a Free account got none of them and an example's page waited for seven requests in a row (the document, the
  session, `auth/guest`, the example's index asked by the shell, the frame's document, the index again, the files); now four. The server
  asks who reads (`principal.py` `Auth.reader`: the session's account, or the guest plan where the request carries no session cookie,
  kept 30 s) and what that reader sees of the tab (`tab_state`):
  - a tab it opens: as above;
  - its **example**: the shell's document names the example's index and the frame's files; the frame's document (`?example=1`) names the
    index and the example's files, by the sha256 this process holds (`examples.py` `held`, `first_read(..., example=True)`);
  - a lock page, or no tab: nothing of the page. A visitor's document also names `auth/guest`, which the shell reads next.
  The rule names no tab: a tab that gets an example is covered by its route. `tests/test_reader_hints.py` walks every tab for a visitor, a
  Free and a Paid account; `tests/test_visitor_road_browser.py` sees each read asked once in Chromium.
- **A visitor and the Free plan get the page itself, its names closed** (EXEC-VISITOR-LIVE, 2027-01-02; before it the example above, which `EDGE_VISITOR_VIEW=old` brings back). The frame's address is `/<tab>-app/?visitor=1` (the Terminal's its own), and the server puts two static
  scripts and the page's rules before the page's own script (`app/visitor.py` `head`); they send its reads to `/api/v1/visitor/<tab>/…`. The shell's document names that page's index, the frame's document its index and its first files (`held`). `Visitor.keep_ready` makes the pages of a new
  publication every 60 s in a process that ends (`app/aside.py`), so nobody waits for one and the server keeps the packed answers alone. The box a press asks for (`static/edge-gate.js`, 45 KB) is fetched 1.5 s after the page stands.
- **An example is ready before it is asked for** (M1490): `Examples.keep_ready` (every 60 s, where accounts sign in) cuts the
  examples of a new publication; before, the first visitor after one waited 1.3 to 2.5 s.
- Not hinted: a read whose address depends on the page's state (the Backtest's and the Terminal's `/bundle`, a POST for
  the shown ticker; the Terminal's drawings of the shown ticker). The Terminal's leave with the shell instead, as its last
  opening asked them (section 2, "The Terminal's opening travels with the shell").

## 3a. Reads sent with the opening: every page (UD647)

The user 2026-12-25, after the measurement of `PAGE_PERFORMANCE.md` section 5: "Usulan 1 saja". A hint (section 3) starts a read
when the frame's document has answered, and a file named by the index starts when the index has answered: three waits in a row
on a page-file page, each the way to the server and back. Since UD601 the Terminal's reads leave with the shell instead; since
UD647 every page's do (`apps/edge-bff/shared/opening-ask.ts`, "any page's reads of an opening" and "a page's own door").

- **The page's side.** Every read a page makes passes one door: `pageRead(url, init)` in place of a bare `fetch`, and
  `edge.ahead = pageAhead()` on a page's session client. The door takes the shell's answer when the shell holds one for exactly
  that address, else it asks; and it notes the address. The opening is over when the page's reads have rested for 0.4 s (a read
  asked after the one before it answered still belongs: the index, then its files), at the person's first press or key (what
  they then ask for is not the opening), or after 10 s. What was noted is kept in `ml.open.ask` under the path of the frame's
  document (`@/sector-app/`), the newest 16 pages, at most 10 reads each.
- **The shell's side.** As a page's frame starts, the shell reads that entry (`keptHere`) and, when it holds any, opens the
  frame at `<address>?ahead=1` and asks the kept reads a moment later (`askReads`). With tabs this is
  `shared/workspace-tabs.ts` `syncFrames`; without tabs (the live site, a phone, a visitor's example) it is `PageFrame` in
  `static/edge-app.js`, which decides once for a frame: a later drawing of the shell must not change the address, or the frame
  would load again. An answer is one page's (`takeOpening`), and an answer that is no success is nobody's: the page asks itself.
  What was sent and the page did not ask (it holds that file from its last visit, shows another view, or asked it itself after
  a write) is ended when that page's opening is over (`endUntaken`: at `pageOver` for a page, at `keepReads` and at a new
  `/bundle` text for the Terminal; ERRORS M1145), and after 20 s when the page never ran (`HOLD_MS`). It is then no longer in
  the page's kept list, so the next opening does not send it.
- **The server's side.** `?ahead=1` on a frame's document means its reads are on their way: the document names no first-read
  hints (`main.py` `page_app`), so no read is asked twice. Any other address keeps the hints.
- **Only reads.** A GET of this site's API (`READ` in `opening-ask.ts`); a POST is never repeated from what was seen (it may
  start a job or count against a limit). The Screener's run and previews, the Backtest's and Pattern Scan's `/bundle` and Broker
  P&L's worker questions are asked by the page as before; Pattern Scan's first chart does not wait for its `/bundle` since CP241: its
  candles are a GET of this door, so they leave with the click. The Terminal's `/bundle` is its own declared ask (UD601).
- **Nothing names a page or a file.** A page that would ask something else (a newer publication, another saved view) asks it
  itself, and that is what its next opening sends; a kept file address a newer publication replaced answers 409 without a body
  (`app/pages.py`), once. `tests/test_first_reads.py`
  (`test_every_page_reads_through_the_door_the_shell_can_send_ahead`) reads the pages from the image's stages and fails when a
  page reads by a bare `fetch`, when a session client has no `ahead`, or when the shell opens a page's frame another way.
- **What it does not reach:** the first opening of a page in a browser (nothing kept: the hints of section 3 serve it); a read
  whose answer the page needs before it can name the next (it leaves with the click only from the second opening on, by then
  both are kept); a POST; the Terminal opened by a click in a new tab (its opening is sent at a load of the site, section 2).

## 4. What is kept, and where

| What | Kept where | For how long | What makes it new |
|---|---|---|---|
| The shell's scripts, the pages' scripts and styles | the browser | for good (`immutable`) | a deploy: the name changes with the content |
| The shell's document, a frame's document | the browser | until it changes (ETag) | a deploy |
| A published file | the browser (ETag = its sha256) | until a publication replaces it | a publication |
| A published file | edge-bff's memory, by sha256 (32 MB, `pages.py` `CACHE_BYTES`) | until pushed out by newer files or a restart | a publication (a new sha256 is a new entry) |
| An index | nowhere in the browser; edge-bff keeps terminal-api's answer (`pages.py` `INDEX_SECONDS`) | 30 seconds | a publication |
| The Backtest's and the Screener's catalogs, the Screener's universe | the browser (ETag, asked again every time), edge-bff per worker state; the Screener also keeps its own copy (IndexedDB), current when the answer's ETag is the one it keeps | until the bytes change | a publication or a worker deploy |
| A logo's bytes | terminal-api's memory by sha256 (16 MB, `bucket.py` `Bodies`), then the browser | until pushed out or a restart | a new image (a new sha256) |

**What the browser may not keep.** A session's own JSON answer on an `/api` route is `no-store`: it must not stay on a
device another person may use. The exceptions are the page files and the answers the test names in `KEPT_BY_BROWSER`
(the Backtest's catalog, the Screener's catalog and universe: the user 2026-12-11, UD200 "Ok 1"). They are
`private, no-cache` with an ETag: the browser asks again every time, the server checks the session first and answers
304 only when this session's own bytes are the ones the ETag names. `tests/test_two_users_every_route.py` walks every
route for it; another answer joins the exceptions only by the user's decision.

One rule under all of it (`PAGE_PERFORMANCE.md` rule 6): a thing is kept by its content, never by its name alone, so a
new publication or a deploy is never hidden by a copy. A file read with a sha256 that is no longer the published one is
answered 409 `FILE_REPLACED` and the page reads the index again.

Filled at start (the user 2026-12-14: "2 ya", register UD234, ERRORS M653 seen again; UD197 option B): after an
edge-bff restart its memory is empty, and the first reader of each file paid the path to the bucket in another region
(0.6-1.2 s). Five seconds after a start edge-bff reads every page family's index and keeps its files, newest first, up to
90 % of the family's cache (`app/pages.py` `warm`, `warm_all`; `main.py` `start_loops`), as the site's owner (`auth.configured_owner()`,
who holds `*`: no quota counted; one audited grant per 16 files). Each body is checked against its sha256 as a reader's
is; a file of a newer publication meanwhile is read when asked. A visitor in the first seconds after a start still pays
the bucket for a file not yet kept.

## 5. A file that grows with history

A file that grows without end is published as the part the first view needs and the rest
(`apps/terminal-publisher/corp_actions.py` `parts`; Corporate Actions: `corp_actions-recent`, 543 rows and 39 KB, and
`corp_actions-older`, 18,761 rows and 510 KB, on 2026-12-11).

- The first part carries the whole document's header and `part: {from, set, of, rows, older_rows}`. `from` is derived
  from the data's own date (the first day of the month three months before `prices_through`), `set` is the digest of the
  whole document.
- The page reads the first part with the index, paints, then reads the rest and builds its rows in slices so the screen
  never stalls (`corp_actions/src/api.ts` `readEvents`, `readOlder`; `app.ts` `readRest`).
- The page derives what the rows it holds can answer from `part.from` (`model.ts` `coveredBy`). A view they cannot answer
  says it is loading and shows no count and no short list. Parts of two publications are never joined (`part.set`).
- The whole file stays published while a site runs a page that reads it (the live site, section 8).

A per-ticker file in parts (FUTURE_PLAN EDGE-ALGO-FLOW, the lab Terminal's EDGE algo, 2026-12-15): the stock's EDGE algo
file is `algo/{TICKER}/recent` (the sessions from 1 January of the year before the newest one, and the newest pick's state)
and `algo/{TICKER}/older` (everything before), named in the stock's manifest and answered with its `/bundle` when the page
asks `"algo": true` (`apps/terminal-publisher/edge_algo.py`, terminal-api `main.py` `ALGO_LOCK`). The page reads the recent
part with the chart and the older part after it (`terminal/src/app/algo/edgeAlgo.ts`). Instead of a `set` digest of the
whole document in both parts, the older part carries the digest of its own content and the recent part names it
(`part.older.digest`): the page joins only a matching pair (`app/algo/model.ts` `joinParts`), so parts of two publications
are still never joined, and the older part is written again only when its own content changes (a correction before the
recent part, the full build, a new year), not with every new session of 861 stocks. A4, A6 and A7 (UD309, 2026-12-16) add
five numbers a session and the details of their marked sessions to the same two parts (A6: its six largest buyers and their
count); measured on BBRI's stand-in, the recent part grows from about 23 to 28 KB gzip.

An asset's intraday candles in parts (EXEC-CRYPTO-PAGES T1, `apps/asset-publisher/publisher.py`, 2026-12-24; written to the
branch, no page reads them yet: step T2). A coin trades every hour of every day, so BTC's 5m history is 974,789 candles
(19 MB gzip) where a stock's is about 7,400. Each timeframe is cut at calendar months into blocks of at most 10,000
candles (5m a month, 15m three, 30m six, 1h a year, 4h four years). The manifest names the block of the newest candle as
`files.current` and the one before it as `files.archive`, a stock's two names, so an opening chart reads between one and
two blocks (about 15,000 candles and 350 KB for BTC); the blocks before them are listed under `older` and are read only
when a chart asks for them. A closed block's file never changes, so a day's publication writes the current blocks only.
Measured: `verification/asset_door/publisher_trial/README.md`.

A per-ticker dataset asked only when it is needed (EXEC-TRADE-FLOW-IND, 2026-12-24): the stock's trade flow, the dataset
`trade_flow` (yearly files named in the stock's manifest, `apps/terminal-publisher/trade_flow.py`), is not part of the
chart's first `/bundle`. The Terminal asks it in a `/bundle` of its own the first time an indicator whose registry entry
says `needs: trade_flow` is computed for the ticker (`terminal/src/data/live.ts` `loadTradeFlow`,
`app/flowIndicators.ts` `wantTrade`), keeps the answer while the ticker stays open and its publication is the same (`KEPT_FLOW`: a timeframe change, which
builds the page's data again, asks nothing; a load of the page reads it anew; ERRORS M1406), and draws those indicators when it
arrives; a chart without such an indicator downloads nothing more. The legend says why there is no value while it loads,
when the stock has no file, or when the plan does not hold the dataset. A year is 6 to 7 KB gzipped (236 rows).

Figures the site computes for an indicator (UD664, 2026-12-26; EDGE Volatile's Market temperature): `terminal/src/data/volatile.ts` asks
`/api/v1/volatile/market` (the same on every stock, about 20 KB gzipped, kept 10 minutes while the page is open and answered 304
after that) or `/api/v1/volatile/stock/<ticker>` (about 1 KB) the first time the indicator is computed, and nothing without it on the
chart. edge-bff answers from the one file of the publication it keeps parsed (`app/volatile.py`).

An instrument of the asset door in the Terminal (EXEC-CRYPTO-PAGES T2; on the beta since 2026-12-25, `d1a8ff333`, for its administrator). The asset shelf has two
reference lists of its own, `assets` and `asset_logos`. Who asks them, and how:
- a principal that holds everything (`*`, known from the session answer alone: the beta's owner) asks them in the opening's
  one `/bundle` with the four stock lists (six names; terminal-api takes eight), so a coin opens with one request as a stock does;
- a plan that holds the data set `assets` without `*` is known only once its catalog is read, after that request has left: it
  asks the two lists by their own route (two requests more, beside the files);
- anyone else asks nothing of the shelf. A remembered coin's one `/bundle` is refused (403), the page opens the stock it would
  open without one and says "PEPE is not a ticker in EDGE; showing …" (the live site, where the data set is lab).
The opening's text the shell sends early (UD601) is built from the same list of names, so it is the page's own request for
that principal (measured in the shell with a coin's tab reloaded: one request, sent before the session answered, no address
twice; `apps/edge-bff/tests/test_opening_ahead_browser.py` `test_a_coin_opens_as_a_stock_does`). An asset's `/bundle` answer carries its manifest's `instrument` (`market`: name, clock, trading days of a
year and a week; `benchmark`), from which the page takes everything it shows differently from a stock: no second request
tells it "this is a coin". Its benchmark's prices (Statistics, Relative performance) are read when that panel first draws,
as IHSG's are. Measured on the stand-in with lists of the real size (`look_check_assets.mjs` E2, best of 3): a coin's page
362-446 ms from the address to the chart, a stock's 769-819 ms (the stock also reads and folds its broker files).

Its live prices (EXEC-CRYPTO-PAGES T3) come through the stream every live price comes through (`GET /api/v1/live/bars`), from
Redis-Assets instead of the IDX's Redis; the page waits for its first snapshot as for a stock's (`LIVE_WAIT_MS`, 1.5 s at most). One
difference in the order: a stock's stream leaves beside its `/bundle`; the first coin of a class leaves when that answer is here, because what
the coin is compared with (its market's benchmark) is in it, and one stream carries both; the next one of the class leaves beside its own (M1173). It is one of the reads the shell keeps, so from
the second opening on it travels with the click. A 24-hour market's 5m snapshot is larger than the IDX's (up to 876 bars a ticker,
three days: they must join the stored prices; 281 KB for a coin and BTC, 1.3 KB on the day's chart), sent once per connection.

A coin's perpetual contract (EXEC-ASSET-DERIVATIVES, lab, 2026-12-27) is asked only when an indicator that reads it is on the chart: one more `/bundle` (`derivatives`, the chart's timeframe; one or two files) and
the live rows of today and the two days before (`GET /api/v1/live/derivatives`), together; then the live rows' newest half hour every 10 s while the page is seen (`terminal/src/data/derivatives.ts`). The candles never wait
for them; the first picture does, inside its 0.6 s. Kept for four coin and timeframe pairs while the page is open.

## 6. Measured (2026-12-11, before the deploy and on the beta after it)

`verification/page_load/README.md` has the method and every number. Corporate Actions, rows shown:

| Case | Before | After |
|---|---|---|
| First visit, 100 ms per request | 1,217 ms | 700 ms |
| Reload, 100 ms per request | 1,034 ms | 596 ms |
| First visit, 220 ms per request and 10 Mbit/s | 2,650 ms | 1,434 ms |
| Reload, 220 ms per request and 10 Mbit/s | 1,946 ms | 1,038 ms |
| Reload, bytes on the network | 215.2 KB | 6.4 KB |
| Read before the first rows | 545.3 KB | 39.0 KB |

Not in these numbers: the path from edge-bff to the bucket and a real line. On the beta after the push (`2b6c51a4`,
edge-bff only; `PAGE_PERFORMANCE.md` section 5 has every page): a reload puts 9-20 KB on the network on eight of ten
pages, against 215-288 KB before; ready on a reload falls by about 100-400 ms (for example Broker P&L 933 to 540 ms,
Market Overview 718 to 543-614 ms). The Corporate Actions parts are measured on the beta after the publisher's upload
(UD201).

## 7. Adding a page, or a read to a page

1. Its figures are prepared by the publisher or a worker (`PAGE_PERFORMANCE.md` rule 1).
2. A page-file page uses `PageFiles` and registers its routes: the index hint, the server's memory, the ETag and the
   409 follow without more code.
3. Its script starts every read whose name it can tell at once (`shared/early-read.ts`); nothing waits for a read it
   does not need. A page that asks a worker which sleeps when idle wakes it when the page opens (`PageFiles(opened=...)`)
   and reads its answers through `shared/warming.ts` (section 2, "A page that also asks a worker"). A read it asks at every start at a fixed address is registered beside its route
   (`shell_files.first_read`), asked as a plain GET (section 3), and added to `tests/test_first_reads.py`. Every read goes
   through the door of section 3a (`pageRead`, or `edge.ahead = pageAhead()` on its session client), never a bare `fetch`: the
   shell then sends the page's reads with the click from its second opening on, with nothing registered.
4. Its bundle has a hashed name; anything else served from `static/` is named by content through `ShellFiles`.
5. A session's own JSON answer stays `no-store` (section 4); what the browser may keep is a page file, a file named by
   its content, a document, or an answer the user decided on (`KEPT_BY_BROWSER`). A change of a cache header runs
   `tests/test_two_users_every_route.py`.
6. A file that grows with history is published in parts (section 5) from its first version.
7. It is measured at the real size with `verification/page_load/measure_ab.py` (a first visit and a reload) and its
   numbers are entered in `PAGE_PERFORMANCE.md`.

## 7a. The multi-chart Terminal (every build, by the plan's right since EXEC-SYNC-15DES SY6; ERRORS M703, the user's go 2026-12-14)

Charts 2-4 are the Terminal page again in frames of chart 1's page (EXEC-TERMINAL-MULTICHART). Measured on the beta on
2026-12-14 before this change (ABMM, chart 1 D, chart 2 15M): chart 2 was drawn 1.3-1.8 s after a reload (chart 1
0.6-0.9 s) and 4.3 s on a first visit (chart 1 1.8 s), because each frame was created only once chart 1 was drawn, then
read the session again and downloaded its broker files beside its price. Now:
- **A.** Every chart whose ticker is known (kept in `ml.grid`, or a saved layout's) starts with the page, beside chart 1
  (`app/grid/coordinator.ts` `place`); only a chart new to the grid waits for chart 1's ticker.
- **B.** A frame takes the session chart 1's page reads (or is reading) instead of reading `/api/v1/auth/session` again
  (`shared/edge-session.ts` `adopt`, `app/grid/cell.ts`): the identity checks run on it as on a read of its own; a
  visitor, or a failure, reads its own.
- **C.** A frame's data worker downloads its broker and events files after its price is read (`data/worker.ts`
  `priceFirst`), so its candles do not wait behind them. The broker files are still read: each chart's legend line shows
  Net and Cumulative. Chart 1 and the Terminal of one chart start them with the price, as before.
- The reference lists of the frame come with its own `/bundle` (UD601 step 1, 2026-12-24), no longer by four requests.
- Checked on the stand-in: the frame starts 90 ms after chart 1's page, before chart 1 is drawn (192 ms), and reads no
  session (`multichart_check.mjs`). On the beta after the deploy (`80f1289a`, the same probe, three reloads and a first
  visit): chart 2 starts 130-149 ms after the page (before 585-889 ms) and is drawn at 1.07-1.38 s (before 1.31-1.83 s),
  3.89 s on a first visit (before 4.27 s). It still lags chart 1 (0.58-0.73 s) by 0.4-0.65 s: a same-origin frame shares
  the page's one browser thread, so its code waits while chart 1 builds, and its four reference lists, read beside chart
  1's, answer in 350-500 ms. Taking those lists from chart 1 too (the part of item B not built) is the next step if wanted.
- **By right (EXEC-SYNC-15DES SY6, 2026-12-16).** The grid is in the public build; who sees several charts is the
  session answer's `terminal.multichart` and `terminal.charts_max` (`app/grid/rights.ts`; the server enforces the same
  on a saved layout, `app/layouts.py`). Item A stays: before the session answer the page starts the charts kept in
  `ml.grid` and writes nothing; the answer then confirms them, or takes them away with everything of the grid this
  browser kept (`ml.grid`, the `mc.<k>.` settings). A visitor whose browser kept no grid starts no chart frame. Both
  keys are the account's (`shared/edge-session.ts` `STORAGE`, kind `user`): they go at sign-out and when another
  identity uses the browser. A chart frame's parent is chart 1's page, not EDGE's shell: a box it asks for (a locked
  ticker, indicator or data set) is passed on by chart 1 (ERRORS M775). A new chart starts on the grid's own timeframe
  (1H, 15M, W); when the plan does not hold it the chart opens on the daily chart without a box (ERRORS M776).

## 8. What is still open

- **The frame's document waits for the session** (step 3) on every page but the Terminal of a workspace tab (UD601 step 3,
  2026-12-24, which starts it held, and only in a browser that was signed in last time: no visitor sees a page start). The
  other pages keep UD199's option B of 2026-12-11: the first-read hints only.
- **The Terminal's catalogs are not first reads** (ERRORS M821, asked as SY21): the three catalogs the Terminal reads for
  its rights (`/api/v1/catalog/indicator`, `flow_indicator`, `dataset`) answer a visitor too (`auth.visitor`), so
  `shell_files.needs_of` finds no capability and names no hint (fail closed), and a visitor gets no hint at all
  (`auth.holder` is None, UD199). With the shell's session taken (above) they start as soon as the page's script runs.
- **A grant of terminal-api still waits for the account's lock** when another request of the account is slow (ERRORS M1081): one
  grant an opening since UD601 step 1, asked once more after a 503. Why the first grant is slow while a Stockbit round writes is
  suspected, not proven (M1033); terminal-api logs the time of each step of a grant over 500 ms (`grant_slow`). UD547 (the
  round's short read) is the other half.
- **What the reads sent with the opening do not reach** (section 3a, UD647): a page's first reads that are a POST (the Screener's
  run and previews, the Backtest's `/bundle`, Broker P&L's worker questions) still start after the page's
  script ran; the Terminal opened by a click in a new tab; the polled live quotes (`shared/live-quote.ts`). Owner: the main agent;
  trigger: the user's choice after the measurement on the beta (EXEC.md register UD648).
- **edge-bff's memory is empty after a restart** (M651 C, UD197: left).
- **Regions:** the services are in `sfo`, the bucket in `sin`, the readers in Indonesia (M653 item 3, not chosen).
- **The Terminal's script** (M653 item 6) and item 8 were not chosen.
- **terminal-api and the publisher are CLI uploads**, not deployed by a push of `main` (RAILWAY_CHANGELOG 2026-12-10,
  F6 step 1). The push of `2b6c51a4` moved edge-bff only, so logos kept in terminal-api's memory and the two Corporate
  Actions parts wait for their upload (register UD201); until then the beta's page gets a 404 for the recent part and
  draws from the whole file. After the upload the live site gets only what the shared services carry (logos kept in
  memory, the two extra files in the bucket); its page keeps reading the whole file (measured: as before) until `live`
  moves to a commit with the new page; then the whole file leaves the publication.

## 9. Updating this document

A change of a step, a hint, a cache or a file's parts updates this document in the same commit, with the measurement
that shows it. The records behind it: ERRORS M651, M652, M653 and M656; `EXEC.md` UD196 to UD200 and UD203.
