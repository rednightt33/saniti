# The current Screener page in the EDGE look (static mockup, 2026-12-24)

The user, 2026-12-24: "coba sekarang screener OLD di refine saja, agar temanya mirip dengan EDGE.. kasih saya HTMl statis".
A picture of the page only: no change of `apps/edge-bff/screener`, no deploy. Its review is UD626 (EXEC.md, pending decisions).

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

## The interactive version (`interactive/`, 2026-12-24)

The user, 2026-12-24, on the static mockup: "yang bagian sini hilangkan saja chartnya, jadi yang di display hanya why it
passed / kemudian boleh buat HTML fully operational? pakai data dummy saja. / kemudian untuk bagian angka2 ynag bisa dirubah
(mis. yang saya buletin merah) bisa mengikuti format old screener. / untuk add indicator box bisa pakai yang ada diterminal
juga saja design wise dengan tetap memperhatiakn EDGE design."

Still a mockup: no change of `apps/edge-bff`, no deploy. One HTML file that works by itself in a browser.

| Asked | In the page |
|---|---|
| Stock detail without the chart | who the stock is, its price, "Why it passed" (or "Why it is a near miss") and the actions; the Company block went with the chart |
| Fully operational, dummy data | conditions, settings, numbers, filters, presets, near misses, sorting, columns, saved screens, My metrics, CSV, light and dark |
| Numbers as in the old Screener | the small fields with up and down arrows and "default N" under a setting; a changed value is blue |
| Add indicator window as in the Terminal | the Terminal's Indicators window (groups at the left, search, favourites, Add); timeframe, condition and numbers are set in the builder card |

- Real: the page's own rules, registries and formulas (`apps/edge-bff/screener`, its core), bundled as they are.
- Made up: the data of 94 names (the page's own test fixture: prices, volumes, broker figures). No market data.
- Left out: the indicators at `lab` in `apps/edge-bff/catalog/releases.json`, through the project's own release filter
  (`apps/edge-bff/shared/release-filter.mjs`), because their formulas are not public. The build stops if one stands in the page.
- Notes to ourselves in the registries (decisions, record ids) are replaced with "internal record".
- Not in Git: the built HTML. Build: `node interactive/build.mjs <output.html>` (needs `apps/edge-bff/screener/node_modules`;
  `--plain` keeps the script readable, `--counts` prints the matches of each preset).
- In a viewer's frame a page may not save files: Export then says so; opened as a file in a browser it saves the CSV.

Checked by its author only, 2026-12-24: 147 indicators and 14 presets run; 1,182 conditions and 137 operator modes, none
wrong (84 "Sell" conditions ask for Side first, as today's page does); 90 mouse and keyboard checks; menus at 1384, 1064, 390
and 360 px; the slop probe at 360 to 1536 px, light and dark: one kind of row left, a long indicator name shown in full on two
lines (KS-01, kept on purpose instead of cutting the name); no request to another host. The test scripts were scratch files.

## Two options in two files (`option_a/`, `interactive/`, 2026-12-24)

The user, 2026-12-24: "Ini sepertinya masalah struktural, di mana HTML yang kamu generate in terms of design tidak konsisten",
then, on the list of 18 differences and the options: "Coba kasih opsi A dan B dalam HTMl terpisah". Still mockups: no change of
`apps/edge-bff`, no deploy. `shared.mjs` holds what both builds use; both read the test fixture's made-up data.

| | Option A (`node option_a/build.mjs <output.html>`) | Option B (`node interactive/build.mjs <output.html>`) |
|---|---|---|
| Base | the Screener page's own code and style sheet, with small edits applied in the bundle (`option_a/patches.mjs`, `theme.css`); an edit whose text moved stops the build | the simpler layout above, with every difference 1-18 added |
| Layout | today's | controls above the table, one add window in the Terminal's look with favourites |
| Both | a timeframe on every card (broker conditions: Daily, with the reason), the screen's own timeframe follows the shortest card; no price chart, "Stock vs IHSG" stays; every number a person can change is blue; data dates as pills | |

Checked by their author only, 2026-12-24: 10 scenarios on A and 17 on B by mouse and keyboard (presets, timeframe 4h, an RSI at 1h
beside daily conditions, header edit, column drag, save and duplicate, empty, dark), no page error, no request to another host on B or
in A's scenarios; no sideways scroll at 360 to 1536 px. The slop probe still names, in A: a long condition name cut in a narrow column
head (its whole name in the tooltip) and the last table row cut by the footer, as on today's page.

## Option B, second round: ten filter bars (`interactive/bars.ts`, `bars.css`, 2026-12-24)

The user chose option B: "Opsi B tapi dengan catatan yang saya SS 1 di OPSI B diganti dengan HTML terlampir SS 2", "saya minta dikasih 10 opsi, bagaimana kita bisa display informasi yang sama di X dengan layout yang baik", "di panel kanan opsi B, tidak perlu ada fundamental dan market cap, purely tulisan why it passed".

- **Results table:** as in the first interactive file: one Stock column with the code over the company name, one-line heads, 36 px rows.
  A condition column still opens its editor: a gear shows beside its name on hover or keyboard focus.
- **Stock panel:** only "Why it passed"; "Stock vs IHSG", the index and group line, Fundamentals and Market cap are gone.
- **Filter bar:** the strip at the top switches between ten layouts of the same facts (`BarModel`), and "Lihat 10 opsi sekaligus" shows
  them under each other. `bars.ts` returns markup only; `app.ts` owns the state, the menus and the clicks.

Checked by the author only: each of the ten by mouse (every menu, a preset, a tick, remove, reset, the "Not available yet" list, fold), light and
dark, no page error, no request to another host, no sideways scroll at 360 to 1536 px. Font sizes, weights, colours and row heights of the table read
the same as in the attached file. Bar heights at 1384 px: 152, 216, 160, 148, 190, 58, 212, 166, 152, 334 px (options 1 to 10).

## Option B after the user's second review (2026-12-24)

The user, with four screenshots: "pake opsi 1", "more filters (di SS) pakai modelan old screener saja, di sesuaikan font
dll mengikuti yang baru", "liat SS A - jarak kolomnya terlalu jauh", "bagian indicators yang ada di HTMl contoh, tidak 1:1
dengan yang ada di OLD screener saat ini". Built in `interactive/` (ERRORS M1067):

- One filter bar, number 1 ("two rows"); the other nine and their switch are gone.
- "Add a condition" and "More filters" are the current page's own code (`oldwin.ts` mounts `add-condition.ts` and
  `universe-ui.ts`), its `screener.css` scoped to the two windows (`scope.mjs`) with the mockup's colours and type sizes.
- The results table shares its free width into equal gaps (`columns.ts`, `UI_TABLES_LAYOUT.md` T1); a long company name
  ends in "…" (whole in its title) where it alone would widen the gap after "Stock".
- Open: the user's review; the page itself is unchanged.

## Option B: preset tooltip and one band height (2026-12-24)

The user, with a screenshot: "kotak merah itu bisa dijadikan tooltip definisi indikator preset .. maybe di nama indikator
preset dibuatkan saja tanda seru dalam lingkaran ketika mouse hover kesana maka ada tooltip show that message kotak
merah?" and "liat A ini adalah tinggi kolom ideal... bisa kita apply ke garis vertical biru dan lain2 yang applicable?
tapi tetap pakai design skill ensure that it visually decent" (A: the table's head row).

- Each preset chip carries a circled "!" (`i-why`); hover, keyboard focus or a tap shows the design system's `.ttip` with
  the preset's name and its sentence; Escape closes it. The chip itself still picks the preset. The sentence line under
  the bar is gone.
- The filter bar, the table's toolbar and foot, the stale note, the builder's head, match row and foot, and the detail's
  search and action rows are 36 px (37 with their line), their controls 28 px (32 on a phone). The builder's tabs stay
  40 px, the design system's tab height; the page title's row is unchanged. The builder foot's hint is now the button's
  title (an error still shows under it).
- "Hide stale", "Hide price breaks" and "Not available yet" stand on the filters' line, and take a line of their own only
  where the filters would wrap (narrower than about 1600 px), so the presets keep their whole line.
- Checked by the author: hover, focus, Escape and pick at 1920, 1384, 1152, 390, 360 and 1384 dark; the 22-step
  interaction walk; equal column gaps at six widths; no page error, no sideways scroll. At 1920 px 7 presets fit the line
  (8 before: each chip is 10 px wider with its mark).

## Option B: the row heights back, no Export button (2026-12-24)

The user, quoting the row heights of the round above: "ini kembalikan seperti sediakala deh", and with a picture of the
header's Export button: "tanpa tombole export ini, tidak perlu ada".

- The bands are as before the round above (filter rows 32 px controls, table toolbar 56 px, foot 49 px, the builder's
  foot with its hint under the button again). The preset's circled "!" and its box stay, and the sentence line stays gone,
  so the filter card is 102 px at 1920 (132 before the box) and 132 px at 1384 (152).
- The header has no Export button. Its menu was the only place in this mockup for "Results as CSV", "Duplicate as new
  screen", "Method and sources" and "Send to Backtest" (not available yet): the four are gone with it. "Export CSV" for
  selected rows stays in the table's toolbar, and a saved screen is still duplicated in the Saved tab. On the real page the
  same menu holds "Method & sources": if the mockup is applied, its new place is for the user to say.

## The new Screener on this template (2026-12-25)

The user, with the file of option B: "pake template yang ini, coba edit dulu". `node interactive/build.mjs <out.html> --new` builds it from
the same code (`interactive/new.ts` holds what differs; without `--new` option B is built as before). Made-up data, as option B.

- The list follows every change at once: no Screen now, in the header, the builder's foot or a column's box.
- No number is typed (the user 2026-12-25: "Untuk length, coba siapkan yang umum saja deh ... Kita buat parameterize saja semua"): lengths, limits,
  "within", "at least", value a day, price, market cap are lists, in the page and its two windows (`interactive/lists.ts`, one place). Lengths: SMA 5, 10,
  20, 50, 100, 150, 200; EMA 5, 9, 12, 20, 21, 26, 50, 100, 200; RSI 7, 9, 14, 21, 28; other settings `../param_mockup/gen.py`, or their standard. The
  values of a limit come from the ready choices of the same measure and the round numbers around them. One chosen broker. The general "Operator…" tool is gone (FL01, which has no
  condition of its own, still opens on it in the Add window).
- "Ready choice" in a condition: 702 of the 872 choices of `../param_catalog.json` (`ready.py` writes `ready.json`). The other 170 are filters or
  sides the page's cards do not hold ("MACD below signal", a band's distance): open, for the build plan.
- Radar: a filter beside the indices, seven filters with their levels, saved with a screen and named in "Why it passed". It always narrows the list, also under
  "Any". Its hits here are invented.
- Checked by its author only: every ready choice runs without an error; every condition of every indicator with the first and last value of each of its lists
  (1,169 conditions, 2,064 picks, 0 refused); no number or date field in the page, Add a condition or More filters; Radar, saving, the Add window, 1384, 1152 and 390 px;
  option B's own 22 steps on its build. `slop_probe`: the kinds option B already has (KS-01, KS-06, KS-36), and on a phone the mockup's own strip on two lines.
