# The current Screener page in the EDGE look (static mockup, 2026-12-24)

The user, 2026-12-24: "coba sekarang screener OLD di refine saja, agar temanya mirip dengan EDGE.. kasih saya HTMl statis".
A picture of the page only: no change of `apps/edge-bff/screener`, no deploy. Its review is UD547 (EXEC.md, pending decisions).

- `gen.mjs`, `refined.css`: write `screener_old_refined.html`, one file without a script: the design system's style sheets,
  six boards (main page light, dark with a changed screen, the Add an indicator window, More filters, the open menus, the phone).
- Not in Git: the HTML and its data (`got.json`, `over.json`, `rows.json`: the answers of the Screener's catalog, universe, run
  and preview requests and the rows of its add window), because they hold real market data.
- Run: `node <this folder>/gen.mjs` in a folder with the three data files.

What stays: the layout (builder, filters and presets, results, stock detail), every control, all 26 presets, all indicator groups.
What moves or merges:

| Today | In the mockup |
|---|---|
| Screen now twice (page head, builder foot) | once, in the page head; green when the screen changed |
| Add indicator three times (head, search, builder button) | one field, "Add an indicator" |
| The circles Rp, Px, Trd, Brk | Rp is the button "Value ≥ Rp 1B a day"; the others are in More filters (Liquidity and price; Stale stocks and price breaks) |
| Not available yet (12) in the filter row | last entry of More filters |
| Preset categories as tabs | the "All presets" menu, by category; those without data in one line |
| Near misses, search and columns under the table | above the table |
| The date in every broker cell | once, in the head's date pills |
| Codes such as I54 in the add window | not shown |

Checked 2026-12-24: the slop probe on every board at 1384, 1224, 1064 and 390 px (page widths without the rail), 0 failing;
no script, no outside file, no sideways scroll; the list of today's controls and the 26 presets, none missing.
