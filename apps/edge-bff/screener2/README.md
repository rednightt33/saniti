# The new Screener's page (EXEC-SCREENER-SIMPLE stage 3)

The user, 2026-12-26: "Mulai sambungkan data". A lab tab (`catalog/lab_tabs.json`, `releases.json`): the admin on the beta only. The page draws, filters and sorts
what the service answers; it computes no figure and holds no list of indicators.

```
page (this folder) -> edge-bff app/screener2.py (/api/screener2/v1: session, screener2.view, CSRF) -> apps/screener-table (its CONTRACT.md) -> the table of the newest publication
```

| File | Role |
|---|---|
| `index.html`, `src/main.ts` | the document, the theme, the list of indicators and the dates (both named in the document as first reads), then the page; why it could not open, with a button |
| `src/api.ts` | what the page asks, as types; `src/live.ts` asks it through edge-bff, the mockup's `dummy.ts` answers it on invented data |
| `src/page.ts`, `src/menus.ts`, `src/tf.ts`, `src/columns.ts` | the page: the builder, the filter row, the table, the detail, the Add window; its menus; a condition's timeframe in words; equal gaps between columns |
| `src/keys.ts` | the name of a series, its timeframe and its unit; the service imports it from here (`apps/screener-table/src/keys.ts`), so the two cannot differ |
| `src/styles/` | the design system's two sheets, `template.css` (the look the user chose, option B), `page.css`, `menus.css`; the Add window's rules under `.oldwin`: `window-base.css` (the current Screener's), `window.css` |

**One source for the mockup and the page.** `verification/screener/new_screener/build.mjs` builds the user's HTML from this folder, with invented data and a grey strip. Its checks
(`checks.cjs`, `gates.cjs`, `look.cjs`) therefore check this page; a change is made here, never there.

**Kept per account** (`shared/edge-session.ts` `STORAGE`, copied by the shell): `scrn.saved` (the saved screens, at most 60 KB together), `scrn.cols`. Per browser: `scrn.order`,
`scrn.panes`. The star is the first list of the account's Watchlist page. "Open in Terminal" and the logos are EDGE's own.

**A new publication while the page is open.** An answer names its table: when it is another than the page's dates are of, or the person comes back to the tab after a minute
(`shared/seen.ts`: a tab of EDGE, not only the browser's), the dates and lists are read again and the screen runs again. A service that is starting is waited for by the shared rule
(`shared/warming.ts`).

`npm run build` writes `../static/screener2-app` (not in Git); `npm test`: what is sent, refusals in words, timeframes, the sheets, the build. edge-bff's side: `tests/test_screener2.py`.
