# The new Screener's page on made-up data (EXEC.md EXEC-SCREENER-SIMPLE)

The user, 2026-12-25: "kirimkan HTML-nya. Yang akan dijadikan page nanti di admin. Plus mockup-nya." The page as it is to be built: option B's look
(`../old_refined_mockup/`), three kinds of filter, 162 indicators, Radar, 14 presets. 94 invented stocks; no market data, no server, nothing deployed.

| File | Role |
|---|---|
| `apps/screener-table/catalog.json` | the agreed list, kept with the service since stage 1 (2026-12-25): each indicator's filters, settings, units and common numbers, the presets, Radar, what waits for data, what is left out |
| `apps/edge-bff/screener2/` | the page itself since stage 3 (2026-12-26): its document, script and sheets (its README). This mockup is built from it, so what is changed there is changed here; on the day of the move 112 states of the page, 114,000 elements, were compared with the version the user had seen: none different |
| `names.ts` | the names of the real indices, groups and industries, so that a list is as long as it will be; their members are invented |
| `dummy.ts` | the server of the mockup: the new service's own answers (`apps/screener-table/src/screen.ts`) over a table of invented figures drawn when asked for. No formula runs in the browser (ERRORS M1243) |
| `sample.ts` | runs once, in Node, when the file is built: the older Screener's formulas on the synthetic market, read for how the figures of each filter spread |
| `purge.mjs`, `look.cjs` | styles no element of the page can use are left out; `node look.cjs out.html full.html [0-3]` compares every element in 28 states of the page with a build made with `--full-css` |
| `main.ts`, `mock.css` | the grey strip over the page with its switch of the theme, and the start on the invented server |
| `build.mjs` | `node build.mjs out.html` writes one file with everything in it (never committed) |
| `checks.cjs` | `node checks.cjs out.html all` (every filter and setting answers), `walk` (a person's steps), `keys` (the keyboard, and what a screen reader is told), `now` (Screen now, Alt+S, Alt+T), `arrows` (the Add window without a mouse) or `tf` (a timeframe for each condition) |
| `gates.cjs` | `node gates.cjs out.html load`, `perf`, `net`, `look`, `rows`, `still`, `ends` or `zoom`: the rules below, measured. Run where `require('playwright')` works |

## The checklist (docs/known-slop/CHECKLIST.md), run 2026-12-25 by the author

| Line | Result | Evidence |
|---|---|---|
| 0 Probe | pass, one judged | 15 widths from 1152 to 1536, 390 and 360, dark, the Add window, the menus, the gear, the save dialog: the only failing kind is KS-06 on the blue "Add indicator" button, which is the template the user chose |
| KS-38 against the agreed mockup | pass | 27 of 29 shared parts equal in size, font, colour and radius to option B at 1384 px; the two others on purpose: the short name on a card, its full sentence under it |
| KS-37 Inter | pass | `gates look` |
| KS-36 laptop widths, sticky heads | fail, fixed | the Add window broke 61 settings in a group: now a grid; a gap between its two heads closed |
| Between a phone and a laptop (620 to 1100 px: the app's side panel) | fail, fixed | the user, 2026-12-25: "gambar masih berantakan sih". Found then: the filters on four lines and a row of ticks past its card at 768, the Add button cut at 1024, the More and Sector menus drawn in another part's look (a menu's name was used as a class). Now: two rows of filters (Hide stale and Hide price breaks stand in More, what waits for data in the Add window's foot), the filters over the full width under 1000 px, a menu's class is `m-<menu>`; `gates look` measures 620, 768, 900, 1024 and 1100 px and every menu |
| KS-01 text whole | fail, fixed | long names on a card: a short name with the full one as its title; descriptions in the window are not cut |
| KS-38, KS-40 the Add window beside main's | fail, fixed | the user, 2026-12-26 (ERRORS M1244): rows centred, one condition column, a "!" for words, the groups follow the list, `gates look` |
| KS-36 staying heads at 125% and 150% | fail, fixed | ERRORS M1245, `gates look` |
| KS-35, KS-21 words a beginner reads | done | the user, 2026-12-26 (UD912): every name, sentence and setting rewritten; the old names still found by the search |
| KS-02, KS-05 blank space under a short list | fail, fixed | the user, 2026-12-26 (ERRORS M1242): a band between the last row and the foot when there are fewer stocks than room; now the foot stands on the last row, `gates look` |
| KS-40, KS-02, KS-03 gaps, blank space, whole rows | pass | 58, 43.2 and 70 px between every two columns at 1440, 1366 and 1152; the same after three sorts and a resize; last row cut 0 px |
| KS-04, KS-08 | fail, fixed | the broker list opened behind the window; on touch the area of "!" lay over the page |
| KS-05, KS-09, KS-10, KS-11 | pass | after a resize; the table, rows, cards and bar are the same nodes after each press; focus and cursor stay |
| KS-06, KS-07 | fail, fixed | own copies of formats, sorting and search replaced by the shared ones |
| KS-12 | pass here, open for the page | twelve screens hold no more elements or listeners than four; the five `scrn.*` keys need their `STORAGE` entries when the page is built |
| KS-13 performance | fail, fixed | below |
| KS-14, KS-21, KS-22 | pass | a missing value shows "—"; 1,200 filters and 536 settings give a full sentence; a wrong number or day count is refused in words |
| KS-26 | fail, fixed | an answer that does not come: said in words, the old list kept, Try again (it was hidden) |
| KS-32 | pass | sent with pictures |
| KS-15 to KS-20, KS-23 to KS-25, KS-27, KS-28, KS-33, KS-39 | not applicable | no real figure, server, account or service in a mockup; they belong to stages 1 to 3 |

A change over 5 or 10 days is compared with a number, not crossed: the 21 days kept a figure then hold every choice (stage 0).

## Performance (PAGE_PERFORMANCE.md section 1), 940 stocks, 100 rows drawn, Chromium in the agent's container

| Action | Budget | Measured (median) |
|---|---|---|
| the file opened, the first stocks standing | 250 ms; 900 ms on a 4x slower processor; 450 KB | 108 ms; 565 ms; 403 KB (it was 384 ms, 2.2 s and 1,895 KB) |
| a row chosen, a star, a tick | 100 ms | 25-32 ms, 1 layout |
| a sort | 100 ms | 66-91 ms, 3 layouts |
| the detail closed or opened | 100 ms | 56-73 ms |
| a card opened | 100 ms | 6-9 ms |
| the Add window (163 indicators) | 100 ms | 63-76 ms; a search in it 31-43 ms |
| a condition switched, the answer and its column included | 250 ms | 130-164 ms (354 ms in one of six runs, the container's load) |
| a panel's border dragged, 4x slower processor | 25 ms a move | 5.5-10.6 ms |

The stocks wait for Screen now (UD916): a change asks the server only how many stocks the filters leave, once after the last key; the old rows are dimmed after 150 ms; a late old answer is dropped (`gates net`).
Not measured: the real server and network (stage 0), a first visit (`PAGE_LOAD_ARCHITECTURE.md` section 7).

`ask_page/` (UD929): `node build.mjs out.html` writes the AI Screener as a page of its own in EDGE's frame (the rail with its button), over this page's invented figures: the chat as a 400 px panel, made larger by its button, the
Monitor's model picker under the question, the conditions as understood, and "Open in Screener". What reads the question is a handful of patterns, not a model; the seconds and the cost under an answer are invented. Chart patterns are in it as Pattern Scan's 32 types and "any bullish / bearish" (`patterns.ts`, through `../build.mjs --with=`): entries of the dictionary, their stage as the choice, over an invented table of patterns, so "Open in Screener" carries them; a row opens Pattern Scan. It goes when the page is built.
