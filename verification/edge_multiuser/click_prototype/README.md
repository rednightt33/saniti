# The site's clicks for a visitor and a Free account, as one still HTML file

The user, 2026-12-28: "boleh extract live dalam static HTML ... Kita akan edit that HTML, specifically untuk free dan guest user ... kalau sudah OK baru itu di implement."

1. `capture.cjs <guest|free> <origin> <out.json>` opens every page at 1440 x 900, saves it still, presses each button in a browser of its own and writes down what comes. Run it on the stand-in of `verification/page_load/visitor_front.py` (the live
   site's answers, a checkout of the commit `live` runs; `READER=free` for the Free plan's rights): the live site limits how often a visitor opens the Terminal.
2. `build.py <guest.json> <free.json> <out.html>` makes the one file of `player.html`, the copies and `rules.json`. The copies and the file hold market data: outside Git.
3. `parity.cjs` compares each page with the site point by point; `check.cjs` asks the file what every press does; **`mouse.cjs` presses it with a real mouse** (the rail from every page to every other, the box's ways out) and is run before the file is sent: the first file passed `check.cjs` and its box could not be closed (ERRORS M2111).

**The changes the user asks for go into `rules.json`**, per reader, page and button: `{"guest": {"overview": {"page|5D": {...}, "page|*": {...}}}}` with one of `{"box": "title"}` (the site's box), `{"text": "title", "lead": "...", "button": "..."}` (a new one),
`{"go": "page"}`, `{"state": "the button whose look is shown"}`, `{"says": "words"}`, `{"none": 1}`. A button in an opened look is `"Search markets > page|..."`. What has no rule does what the live site does. When the user agrees, `rules.json` is the list of what is built (EXEC.md UD1047).

Not in the copy: intraday charts (5M to 4H) of a Free account, hover, phones, a third press deep (it falls back to the page).

A page that is opened (`rules.json`, `"open": true`) runs for real instead of its still copy: `node real.cjs overview https://app.edgefinance.id <out.json>` takes its own script and a visitor's data from the site (nobody signs in),
and `build.py` takes that file as its fourth argument. `box_at` lists what asks for the sign-in box (the user calls it PI), `go_at` what leads to another page; everything else answers as the page itself does. `open_overview.cjs` presses all of it by mouse.
Sector Analysis also reads each sector's stocks, which a visitor is not given: `python3 sector_stocks.py <real_sector.json>` adds them from the database (read only). A choice of periods is known by what it holds (`data-pi`, player.html), and
`"windows": true` makes every control of an expanded panel ask but the one that closes it. `open_sector.cjs` presses the five tabs and their panels by mouse.

The Terminal runs as the beta runs it, on BBCA's own rows (market data: a folder outside Git): `terminal_look/export_rows.py <rows> --ticker BBCA --years 2` and `terminal_rows.py <rows>` read them, `npx vite build --mode lab --outDir <build>/terminal-app`
builds the page, `TERMINAL_BUILD=<build>/terminal-app node real_terminal.mjs <rows> <real_terminal.json>` records it. What is closed there (`terminal_after.js`) is drawn over real figures, for looks only: a build must not send them.
`real.cjs watchlist ...` and `watchlist_logos.py` give the Watchlist's table with its logos. `open_terminal.cjs` presses both by mouse.

The pages the site shows nobody without a plan: `pages_data.py <folder> corp_actions|broker_pnl|leaderboard` runs the publisher's own builders read only, `pattern_scan.ts` (bundled with esbuild) the chart pattern engine on candles in that folder,
`real_static.mjs` records each with its built app, `all_logos.py` gives the logos. The alerts, one stock's chart on Broker P&L and its other periods are made up: the file is about what may be pressed. Each page is packed by itself and unpacked when
it is first opened. `open_five.cjs` presses every kind of control on them.
What stands closed on them is drawn by `closed.js` with `broker_pnl_after.js` and `screener2_after.js`. `real_screener.ts` (bundled with esbuild) gives the Screener its five screens with made-up stocks. `open_closed.cjs` presses the rules of Corporate Actions, Broker P&L and the Screener. `pattern_scan_after.js` closes Pattern Scan's stocks and prices; `open_scan.cjs` presses it and the Leaderboard.

What Free gets more than a Guest stands in `rules.json` under `free`; `overview_periods.py` gives the Overview the periods a visitor's file does not hold (made-up figures). `open_free.cjs` presses them, and the Radar, Alerts and Watchlist. `mouse.cjs` takes a part (`guest 1/4`): whole it is longer than two minutes.
The Terminal builds itself again at another timeframe and ends every observer and interval made in its page (`app/life.ts`): `terminal_after.js` watches from the stage's window, else the brokers and the closed sections come open at W and M.
A rule on a whole page (`body`) still asks only on what the page lets one press: a control, or what it gives the pointing hand (`hot` in `player.html`, M2112). `blank.cjs` presses the empty spots of every page.
`build.py ... --only=<page>` makes the file of one module (Guest and Free, with the sign-in page): a button of the rail says where it leads and the page stays. `module.cjs` checks that such a file stands by itself.
`sector_after.js` closes the stock tables of Sector Analysis' expanded panels after the tenth row; `open_top10.cjs` reads every one of them.
`watchlist_all.py` gives the Watchlist all 865 stocks to search (a visitor's file holds 45). `watchlist_after.js` keeps what is tried in Add stocks on the page alone and throws it away when the window closes; `yet_at` in `rules.json` names what asks inside an open window (Done, Save). `open_watchlist.cjs` presses the page and both windows.
`radar_full.py` gives the Radar its detail pages (a visitor's files hold the opening view alone): the publisher's own builder, read only, one level and gate, a year of results. `radar_after.js` names no stock nor company on it.
`closed.js` is the one look of what is closed, for every module, the Terminal included: `dots` (a name), `pill` and `cover` (a part).
`pi.js` puts the two approved boxes (`verification/paywall/final_1_guest_v11.html`, `final_2_user_free_v11.html`) over the blurred page; `pi_check.cjs` goes through every module of the merged file with them.
