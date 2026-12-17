# EXEC-REFINE-17DEC, builder REFINE-A: report

Branch `refine17/refine-a` (from `15090ccfa`, the session branch). No push, no deploy, no database. The shared records
(ERRORS_AND_SOLUTIONS.md, EXEC.md, PLAN.md, RECHECK.md, the ledgers, the KNOWN SLOP index) are not edited: their entries are
proposed below. Every fix was tested by its author only.

## Items

| Item | State | Files (main) |
|---|---|---|
| RF4 dark selected segment | done | design system `edge-canonical.css` (+ 5 page copies), `overview.css`, `screener.css`, `watchlist.css`, `backtest/design.css`, `static/index.html` (.mini-tabs), SKILL.md, components.md |
| RF6 no band on the chosen column | done | `sector/src/xv-ov.ts`, `xv-rs.ts`, `sector.css` |
| RF7/RF12 trees sortable | done | `sector/src/xv.ts` (`order`, `treeOrder`), `xv-ov.ts` (mk-l), `xv-rs.ts` (rd-l) |
| RF8/RF13 fixed sector colours, click model | done | design system tokens, `sector/src/sector-colors.ts`, `xv.ts`, `xv-ov/rs/rot/br/pm.ts`, `cards/ov.ts`, `cards/br.ts`, `cards/rs.ts`, `overview/src/model.ts`, `overview/src/app.ts` |
| RF9 5D | done | `sector/src/cards/ov.ts`, `xv-ov.ts` |
| RF14 pair matrix sort | done | `sector/src/xv-pm.ts`, `sector.css` (the card already sorted multi-key: `cards/pm.ts` `sortWire` + `pairOrder`) |
| RF15 A2 tiles + B1 header | done | `leaderboard/src/cards.ts` (`tiles`), `windows.ts`, `words.ts`, `leaderboard.css`, LEADERBOARD_FORMULAS.md |
| RF16 sort note in the search row | done | `leaderboard/src/table.ts` (`noteIn`), `windows.ts` (b6, p6) |
| RF17 column border | done | `shared/col-borders.css` |
| RF18 History panel fold | done | `corp_actions/index.html`, `src/app.ts`, `src/words.ts`, `corp_actions.css`, `shared/edge-session.ts` + `static/edge-session.js` |
| RF25 Sector section in the Market map picker | done | `overview/src/model.ts` (`universes`), `app.ts` (`uniMenu`), `overview.css`, OVERVIEW_FORMULAS.md |
| 12 laptop widths (my pages) | done, nothing left failing | look checks and `verification/refine17/l8_probe.mjs` |

### RF4
- Root cause (verified): `.claude/skills/edge-design-system/assets/edge-canonical.css:69-71` (decision 3) paints the
  selected button `--surface` with `--raise`, which has no dark version (`:19`): #111111 on the #161616 track. Pages that
  carry spec v1.2 inside their own CSS repeat it or their own light-only rule (Overview `overview.css` state layer, Screener
  `screener.css:948`, Watchlist `.seg` (spec copy) and `.seg.gseg` `:563`, Backtest `design.css:726` `--sel` on
  `--surface`, `#modeSeg` and `.exseg` with ids/classes of their own); the shell's Monitor mini tabs `--sel` on `--hover`
  (`static/index.html:10625`). Class KS-06 (a state drawn for the light theme only) and KS-23 (written per page).
- Fix: one dark rule in the canonical layer (decision 3, dark): `--text` fill, `--surface` text, no shadow, under the
  pointer too. The five pages that `@import` their copy read it (copies equal, styles tests). The four pages that carry
  spec v1.2 carry the rule verbatim outside any layer (tested against the system by `tests/test_seg_selected_dark.py`);
  Backtest's `#modeSeg`/`.exseg` get one extra line (their selectors outrank the shared one); the Watchlist's Table/Cards
  icons take `color:inherit` (they were `--text` on the new ink fill). Shell mini tabs: the same fill. Light theme unchanged.
  Radar (its own ink fill) and the Terminal (no dark mode) not touched.
- Contrast: 16.9:1 (#111 on #ededed). Browser probe `verification/refine17/seg_dark.mjs` (all 9 fixture pages, light and
  dark, at rest and under the pointer): all pass.

### RF6
- `xv-ov.ts:176` and `xv-rs.ts:159` gave the stock table's chosen column the `hcol` band and the `th.hot` ink line. Both
  removed there; the heatmaps on the left keep `th.hot` (the chosen horizon or week). `.xv-t td.hcol` CSS removed.

### RF7 / RF12
- `xv.ts` `table()` gains `order(keys, def)`: a tree orders itself with the table's keys; `treeOrder` sorts the sectors by
  the keys and each open sector's industries under it by the same keys (the card `cards/rs.ts` rsD is the model). Market
  map tree `mk-l` (default Weight ↓) and Drill-down `rd-l` (default vs IHSG ↓) now sort (T9, multiple, "Ranked by … ·
  Clear sort"). No window table is `nosort` any more. Card tables were all sortable already (checked every `<table>` of
  `src/cards/*.ts`); the old C1 card window `rbWindow` (`cards/rot.ts:381`) is unreachable (every card opens an XV window).

### RF8 / RF13
- Tokens: `--sec-<slug of the name>` for the eleven sectors in the canonical layer (UD419 values), copied to the five
  page copies and the Overview's state layer; the showcase shows the swatch. Pages hold no list of sectors: one slug rule
  (`sector/src/sector-colors.ts`, `overview/src/model.ts sectorColor`), fallback `--text-3`.
- Sector page: the Cumulative return card colours every sector by its own colour, the pointed/locked one too (was ink);
  no dashed lines any more; Breadth history card lines in their sector's colour (market in ink); the Sector · stocks card's
  index line in its sector's colour (its stock lines keep their top/bottom rank colours: stocks are not sectors).
- Windows (`xv.ts` helpers, every window with the click/Ctrl chooser): `Pick {sel, extra, hl}`; a click highlights the
  sector (its line added if absent, it becomes the stock table's sector, the other coloured sector lines drawn at 30 %), a
  click on a highlighted sector clears the highlight, Ctrl/Cmd+click adds/removes a highlighted sector, × on a legend chip
  removes a line, Esc clears the highlight after a picked stock and before closing; no limit (the old max 4 and `XC`
  palette removed). Row swatches, legend chips, lines, end labels and tooltips take the sector colour. Scatter windows draw
  a highlighted sector large; table-only windows mark the rows; Rank change, compass tiles and the Advancers bars use the
  sector colour for drawn sectors. Sector × horizon / Weekly excess: a cell of another horizon/week in a highlighted row
  changes the horizon only.
- A window opens with the card's sector highlighted only when the page has it locked (`S.pin`); on the default (the
  strongest sector) nothing is highlighted, so one Esc still closes it.
- Found while building: the picked-stock colours `PC` (`xv.ts:26`) were `#0070f3` (= Financials), amber, violet, green
  (near Energy/Property): a picked stock would read as a sector. Picked stocks are now ink with dashes (`PD`).
- Dark theme: the user's colours are kept (no silent change). Contrast of a line on #111111: Financials 4.15, Infra **1.71**,
  Property **2.67**, Energy 9.32, Cons. Cyc 4.58, Basic Mat. 3.84, Non-Cyc 6.11, Health 5.13, Industrials **2.49**, Tech
  3.00, Transport 5.27. Proposed dark variants (open, the user's call): Infrastructures #7d9bff (7.2:1, the system's dark
  `--navy`), Properties #bf7af0 (6.5:1, dark `--violet`), Industrials #94a3b8 (7.4:1). End labels already mix the colour
  with `--text` (`charts.ts labelInk`). Light: Energy #f5a623 reads 2.0:1 on white (it was `--c3` before).

### RF9
- `cards/ov.ts` periods `5D, 1M, 3M, YTD, Custom`; the window rail `5D, 1M, 3M, 6M, YTD, 1Y (, Custom)` and the card's 5D
  opens the window on 5D. "1W" elsewhere unchanged (assumption in EXEC).

### RF14
- The pair matrix window's column heads are `sortTh` buttons (T9 multiple, rank sum through `pairOrder`), its own keys
  seeded from the card's (UD242 A), "Ranked by … · Clear sort" above the matrix. The mark goes under the code when a column
  is too narrow (two-line head), so the columns neither widen nor move (measured).

### RF15
- `cards.ts tiles()` (card and window, one function): period with its words, 20 px figure, b1's share line, a 0-100 line
  with ticks at 10 and 90 and a dot, "Percentile N of the past year". Narrow card tiles (container queries) drop the words
  and shrink the figure (16 px, then 14 px) so nothing is cut; long lines wrap (L7). Footers say "percentile".
- B1 applied to every Leaderboard window's table head (they share `drawTable`): `.fw-r` padding 14/18 (its top on the
  left column's: measured 127 = 127), no line above, the standard 1 px line under, 10 px padding, grey label (ink sorted),
  9 px mark. LEADERBOARD_FORMULAS.md: fingerprint of `cards.ts`, explanation of the tiles (5.2), explained-for set.

### RF16
- `TableSpec.noteIn`: the note and its Clear sort live in a given element. b6 and p6 put it in the search row's left slot
  (`.fw-tt.mid`, centred: Δ 0 px); no note line above the table. Other windows' left slots hold a title: unchanged.

### RF17
- `shared/col-borders.css:8`: under the pointer and while dragged a plain 1 px `--text` line, no shadow (#171717 light,
  #ededed dark). Corporate Actions is its only user; look check C4 measures both themes.

### RF18
- A fold button (chevron) in each History head; folded, a 40 px rail (chevron, "History" upright, the ticker) opens it;
  the Events card takes the room; stored as `edge.corp_actions.history` (`kind: browser`, STORAGE, `build-shell.mjs`
  rerun, `static/edge-session.js` committed). At 1180 px and less the panel is open under the table and neither control
  shows. Look check RF18.

### RF25
- `universes(meta)`: a `Sector` universe per `meta.sectors` entry with an index code (eleven), members from
  `meta.stocks.sector`; label = the Sector Performance short name, the index code shown beside it, `data-q` searches short
  name, full name and code ("financi", "Financials", "IDXFINANCE" each find only Financials). Kept in the hash like the
  others. OVERVIEW_FORMULAS.md: section 7 (universe) and 9 (colours) rewritten, explained-for set.
- The Overview had no fixture data in Git (saved rehearsal files only): `overview/tests/fixture/make.mjs` (made-up) is used
  when `data/` is absent, so the look check runs anywhere.

### 12. Laptop widths (1152, 1280, 1366, 1440, 1536; the page 56 px narrower in the shell)
- Sector (cards and every window), Leaderboard (cards, p1/b1/b6 windows), Overview (cards, picker): steps L9 in their
  `tests/look/refine17.mjs`, all pass. Corporate Actions and Admin: `verification/refine17/l8_probe.mjs`, all pass (the
  History head at 1280 breaks into two lines that start at one edge, allowed by L9). The one failure found during the build
  (the narrow Leaderboard card tiles cutting their 20 px figure) was fixed in RF15's commit.

## Tests run (author only)
- vitest: sector 169 pass / 2 skipped; overview 29/1; leaderboard 97/1; corp_actions 68; admin 14/1; broker_pnl 166/5;
  watchlist 25/1; backtest 149 (after `npm run build`; its bundle test needs dist/). Screener: production build only (its
  vitest suite ran past 10 minutes here; its change is one CSS block, covered by the seg probe). Bundle tests of overview,
  corp_actions, admin, leaderboard pass.
- pytest (apps/edge-bff/tests): test_seg_selected_dark, test_sector_colors (new), test_focus_ring, test_storage_registry,
  test_ui_consistency, test_ui_10xx, test_overview, test_sector, test_leaderboard, test_shell_*, test_decisions_small:
  108 passed, 99 skipped. scripts/tests: test_overview_formulas_doc 3, test_leaderboard_formulas_doc 6.
- Look checks: corp_actions check.mjs (RF18, C4, V1, L1 at 4 widths, CA-V1/V12) pass; leaderboard check.mjs 51/51 and
  refine17.mjs 11/11; overview refine17.mjs 9/9; sector refine17.mjs 12/12, windows.mjs (XW-1..17; XW-14 is a timing step
  that failed once while other suites ran in parallel and passed alone), check1 29/29, check2 30/30, check3 16/16, round2
  17/17, v11 17/17, select_hover 4/4, zoom_hover 13/13 (drawn.mjs is a helper, not a check). seg_dark.mjs 18/18. Design
  system showcase at 1440 and 390, light and dark: no console error, no sideways scroll.
- Updated existing look checks for the new behaviour: windows.mjs XW-11 (Esc clears the highlight, then closes), XW-16
  (long press on an undrawn sector), check2/round2 close windows with their button; corp_actions C4; leaderboard L1 (b6's
  note in its search row).

## KNOWN SLOP checklist (lines that apply)
- Step 0 probe (`docs/known-slop/probe/slop_probe.mjs`, 1440/1152/390, light and dark): sector page pass; leaderboard p1,
  b1 windows pass; overview picker pass; corp actions and overview pages and the b6 window show FAIL rows that are the same
  on the base commit or by design (corp actions Period column and table KS-03/KS-01 inside its sideways scroller, identical
  on `15090ccfa`; b6's Sector column ellipsis is the page's rule for that column; the Sector windows' two-line heads are
  designed). Not mine to fix; corp actions' rows are listed under "noticed".
- KS-37 Inter: pages load Inter from /fonts (unchanged). Pass.
- KS-36: pass (item 12).
- KS-01: pass on new text (tiles wrap/shrink; picker items; rail text upright).
- KS-04: pass (picker inside the window at every width; windows inside the screen).
- KS-06: pass (RF4 measured; no blue line added; fold button and rail keep the focus ring rule).
- KS-07: tiles from one function for card and window; the note from the table's own; sort from shared `table-sort`. Pass.
- KS-09: pair matrix columns do not move on a sort (measured); RF18 fold changes the grid by design.
- KS-10: RF18 focus moves to the rail and back to the fold button; sort and highlight keep rows (morph). Pass.
- KS-11: highlight state survives a period change; Esc and × end it. Pass.
- KS-12: new key registered in STORAGE, build-shell rerun. Pass.
- KS-23: one canonical dark rule, one tiles function, one colour rule (python test forbids literal sector hex in page code).
- KS-24: every sibling: all XV windows with the chooser, the cards that colour sectors, the Overview; every page with a
  segmented control. Pass.
- KS-29: new tests fail without the fix (seg probe failed on the base before RF4; sector colour test fails on the old
  palette; refine17 look steps assert the new behaviour).
- KS-30: OVERVIEW_FORMULAS.md and LEADERBOARD_FORMULAS.md updated with their tests. Pass.

## Proposed ERRORS entries (M858-M859)
- **M858 Dark theme: the selected button of a segmented control could not be seen on most pages (RF4).** Symptom: Admin
  New/Done/All and every page's period buttons in dark showed no selected state. Cause: design-system decision 3
  (`edge-canonical.css:69-71`) paints `--surface` + `--raise` (no dark version): #111 on a #161616 track; the pages that
  carry spec v1.2 copied light-only rules (Overview, Screener, Watchlist, Backtest), the shell's mini tabs used `--sel` on
  `--hover`. Solution: one dark rule in the canonical layer (ink fill, `--surface` text, hover too), carried verbatim by the
  four embedding pages, mini tabs the same; commit 5b8740ede. Lesson: a state token needs its dark value; a page that copies
  the system carries a tested copy.
- **M859 Sector colours followed position or order, not the sector (RF8/RF13).** Symptom: one sector blue on the card, red
  in a window, black when chosen; Overview Sector Performance coloured best/worst by rank. Cause: `cards/ov.ts:46-49`
  (palette by order among the sectors on), `xv.ts:25` `XC` by order added and ink for the main one, `overview/src/app.ts`
  `PAL` by rank. Also the picked-stock colours `xv.ts:26` equalled sector colours. Solution: eleven design-system tokens and
  one name rule; the windows' click model of UD402; picked stocks in ink with dashes; commits eda4d2258, 9356e93d3,
  66a77311d. Lesson: colour the thing, not its place (same class as the Terminal's broker colours, R4).
- **M873 The resizable column border drew a 3 px line with an 8 px glow (RF17, UD404).** Cause `shared/col-borders.css:8`.
  Solution: 1 px `--text`, no shadow (T12); commit 61f4a63f6. The Terminal divider is REFINE-B's.
- **M853 Sector Analysis tables that could not be sorted (RF7, RF12, RF14).** Cause: the window trees were `nosort`
  (`xv-ov.ts:212`, `xv-rs.ts:180`) and the pair matrix window drew a static head (`xv-pm.ts:68-72`). Solution: a tree order
  for the shared window table and sortable matrix heads; commit eda4d2258. Lesson: T9 covers trees and matrices too.
- **M854 The Market map picker offered no sector (RF25, KS-24).** Cause: `overview/src/model.ts:85-87` built the choices from
  the publisher's stock lists only, though the meta held the sectors. Solution: a Sector section from `meta.sectors`;
  commit 9356e93d3.
- **M855 Leaderboard p1/b1 tiles and window table heads were not the design system's (RF15).** Cause: `cards.ts:66-68`
  tiles of their own; `drawTable` heads with 8 px padding and a line above (`leaderboard.css:211-233`), the right column
  3 px higher than the left (`:261-262`). Solution: A2 tiles, B1 heads; commit 2ff6d083c.
- **M856 A grey band on the chosen column of the Sector stock tables read as a sort box (RF6).** Cause `xv-ov.ts:176`,
  `xv-rs.ts:159` `hcol`/`hot`. Solution: removed (heatmap keeps the mark); commit eda4d2258.
- **M857 A sort note on its own line beside an empty slot (RF16).** Cause `windows.ts:257`, `:324` empty `<div>` and
  `table.ts:145` note above the table. Solution: `noteIn`; commit 2ff6d083c.

## Proposed re-check ledger rows
- `feature/refine17-rf4`, `-rf6`, `-rf7-rf12`, `-rf8-rf13`, `-rf9`, `-rf14`, `-rf15`, `-rf16`, `-rf17`, `-rf18`, `-rf25`,
  `-laptop-widths-refine-a`: status `to_check`, finding = the item's text in EXEC-REFINE-17DEC, fix_commits as above,
  where = the beta once merged. For the defects above (M858-M857): status `waiting`, tested by the author with the tests
  listed.

## Needs from others
- `apps/edge-bff/shared/col-borders.ts` lines 5-6 (header comment) still say "black with a soft shadow"; change to "a plain
  1 px ink line without a shadow (UD404)". Not mine (only the .css is).
- `UI_TABLES_LAYOUT.md` T12: remove "Not yet in the code: EXEC-REFINE-17DEC RF17 …" (done here; the Terminal divider part is
  REFINE-B's); section 5 compliance (T9: the Sector trees and pair matrix window now sort). `CHART_INTERACTIONS.md` C16/C6a:
  the Sector windows' click model (RF13). Main agent.
- The design system changed (decision 3 dark, sector tokens): record it in EXEC.md EXEC-DESIGN-SYSTEM with the user's words,
  and rebuild the claude.ai copy (`python3 .claude/skills/edge-design-system/tools/build_artifact.py <dir>`, then publish
  as the skill's README step 3 says). Not done here (no artifact update by this builder).
- The memory note on the Sector windows (checklist item 5 "to be built with that EXEC") is now built; the main session may
  update it (built 2026-12-17, branch refine17/refine-a).
- Merge note: FEATURE-A may also add a STORAGE key; `static/edge-session.js` must be rebuilt after merging both.

## Open (decisions left to the user)
- Dark variants of three sector colours under 3:1 on the dark surface (proposal above).
- The Rotation map window keeps its quadrant colours on the map and in its legend (the user's 2026-12-13 exception) while its
  table swatches take the sector colours: confirm or let the map's chosen dots take the sector colour.
- The four pages that carry spec v1.2 inside their CSS hold a tested copy of the dark rule rather than importing the
  canonical file (importing it would change their look elsewhere).
- Backtest `.ws-tabs` (a tab strip styled like a segmented control, not `.seg`) was not seen on load and not measured in
  dark; REFINE-B owns the rest of the Backtest.

## Noticed (pre-existing, not changed)
- Corporate Actions: the KNOWN SLOP probe reports the Period column's text cut and the table's last row cut inside its
  sideways scroller at 1440 and 1152, identical on `15090ccfa`.

## Screenshots (scratchpad, made-up data, not committed)
/tmp/claude-0/s/171970430511/scratchpad/refine-a/ca/rf18-folded.png, /tmp/claude-0/s/171970430511/scratchpad/refine-a/seg/,
/tmp/claude-0/s/171970430511/scratchpad/refine-a/sec-rc-win.png, sec-hx-win.png, sec-pm-win.png, lb-win-p1-1440.png,
lb-win-b1-1280.png, lb-win-b6-1280.png, ov-light.png, showcase-dark.png (all in /tmp/claude-0/s/171970430511/scratchpad/refine-a/).

## Commits
- 61f4a63f6 RF17 column border
- ba4ed167c RF18 History panel fold
- 5b8740ede RF4 dark selected segment
- eda4d2258 Sector Analysis RF6, RF7/RF12, RF9, RF14, RF8/RF13
- 9356e93d3 Market Overview RF25, RF8
- 2ff6d083c Leaderboard RF15, RF16
- 66a77311d RF13 refinement and look-check updates
- (this report)
