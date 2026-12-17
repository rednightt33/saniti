# FOLLOW-P report (the user's UD421 B, UD422 B, UD423 B, UD426 A; 2026-12-17)

Branch `refine17/follow-p`, from `a9e9a8236` (claude/peaceful-allen-ntlwnr). No push, no deploy, no Railway, no database.
The shared records (ERRORS_AND_SOLUTIONS.md, EXEC.md, PLAN.md, RECHECK.md, the ledgers, the KNOWN SLOP index,
CHART_INTERACTIONS.md, UI_TABLES_LAYOUT.md) are not edited: their entries and wording are proposed below. Every page was
rendered from its fixture build (made-up data). Every change below was tested by its author only.

## Items

| Item | State | Files |
|---|---|---|
| UD421 B, dark variants of three sector colours | done | `.claude/skills/edge-design-system/assets/edge-canonical.css` (+ the five page copies `apps/edge-bff/{admin,broker_pnl,corp_actions,leaderboard,sector}/src/styles/edge-canonical.css`), `apps/edge-bff/overview/src/styles/overview.css`, `SKILL.md`, `assets/showcase.html`, `apps/edge-bff/tests/test_sector_colors.py`, `sector/tests/refine17.styles.test.mjs`, `sector/tests/look/refine17.mjs` |
| UD422 B, the Rotation map window's chosen dots in the sector's colour | done | `apps/edge-bff/sector/src/xv-rot.ts`, `sector/tests/look/refine17.mjs`, `sector/tests/look/zoom_hover.mjs` |
| UD423 B, the Close and avg cost card frames the new period after Alt+B | done | `apps/edge-bff/broker_pnl/src/lw.ts`, `src/app.ts`, `src/carry.ts` (comment), `tests/carry.test.ts` (comment), `tests/look/check.mjs` (F8) |
| UD426 A, Corporate Actions Events table: last row and Period column | done | `apps/edge-bff/corp_actions/src/app.ts`, `src/styles/corp_actions.css`, `tests/look/check.mjs` |

The Leaderboard's copy of the canonical layer changed with the others (the copies must equal the system's: its
`tests/styles.test.mjs`); the Leaderboard draws no sector token, so nothing it shows changed. The Terminal is not touched.

### UD421 B (design decision, not a defect)
- One dark block after the light one in the canonical layer's "sector colours":
  `:root.dark,:root[data-theme="dark"]{--sec-infrastructures:#7d9bff;--sec-properties-real-estate:#bf7af0;--sec-industrials:#94a3b8}`,
  copied verbatim to the five page copies and to the Overview's state layer (it carries the block, not the file). Light
  theme unchanged (UD419 values).
- Contrast on the dark `--surface` #111111 (and `--bg` #0a0a0a): Financials 4.15 (4.35), Infrastructures 7.20 (7.55),
  Properties 6.53 (6.84), Energy 9.32, Cons. Cyc 4.58, Basic Mat. 3.84 (4.02), Non-Cyc 6.11, Health 5.13, Industrials 7.37,
  Technology **3.00** (3.15), Transport 5.27. All eleven at least 3:1 on both (the test). See Open for Technology.
- Notes: SKILL.md's sectors line and the showcase's sector note name the three variants; the showcase swatch reads the
  tokens, so it shows them in dark.
- Checked in the browser: the Sector page and the Overview resolve the dark values in dark and the UD419 values in light
  (`refine17.mjs` "UD421 B"; scratch script for the Overview: `--sec-infrastructures` #17348c light, #7d9bff dark).

### UD422 B (design decision)
- `xv-rot.ts` `rmWin`: a chosen sector (the ones drawn large, bold, with a strong tail: the highlighted ones, else the
  table's sector, `chosenOf`) takes `secC(name)` for its dot, its tail (the tail follows the dot's fill) and its legend
  chip. Before: `c = qc(n)` for every dot and `qc(...)` for the chips (base `xv-rot.ts:55`, `:59`).
- Kept: the quadrants' tints, the unchosen dots faded in their quadrant's colour (and their tails), sizes, weights and
  opacities of `ROT_SEL` (one rule with the card, UD288 B), the click model of UD402 (click highlights, Ctrl/Cmd adds or
  removes, a click again or Esc clears, × removes), the memory rule that the map shows a selection only for a sector
  clicked on the map (a stock clicked in the table marks the table only; checked again in the new step).
- The card's own Rotation map is unchanged (the decision names the window): see Open.
- Picture: `/tmp/claude-0/s/171970430511/scratchpad/follow-p/rotation-map-light.png`, `/tmp/claude-0/s/171970430511/scratchpad/follow-p/rotation-map-dark.png`
  (Infra highlighted, Property added with Ctrl; dark shows the UD421 variants).

### UD423 B (design decision; the Open of RF3)
- Before: `lw.ts:85` read a carried view for every chart and `lw.ts:87`/`:104` let the left edge go for it, so the cost
  card (`cards.ts:319`, `hist: false`, only its period's candles) kept the old dates and showed the sessions before the
  new period blank until Reset zoom.
- Now: a chart of its period alone gives no view to carry (`inst.view` returns null when `!hist`) and reads none
  (`hist && cv && carriedRange(...)`); it opens on its default view: the new period (its last 63 sessions; the page's
  Custom period is at most the 3M period's sessions, `model.ts mainCustomMax`, so the whole period), Reset zoom hidden.
  `fixLeftEdge` is always on again (`keepLeft` existed only for the carried card). The stock window's charts (whole
  history) keep their view as RF3 made them (W5). `setCustom` still calls `lwCarry` for the page's charts of the whole
  history (none today), so a later one would keep its view.
- Test hook: `host._frame()` (the logical view from the period's first candle, and the period's length) for F8.
- `BROKER_PNL_FORMULAS.md`: `lw.ts` is not fingerprinted; `--check` OK, its test 5 passed.

### UD426 A (defects; root causes verified)
1. **Last row cut (KS-03, UI_TABLES_LAYOUT T2).** `corp_actions.css:110` `.ct-body{flex:1 1 0%; display:grid}` and `:140`
   `.tbl-wrap{overflow:auto}`: the table box was a grid item taking whatever height the card left it; nothing fitted it to
   rows (`app.ts renderTable` only placed the scroll cues). Its foot fell inside a row: 23 px at 1184-1536 px, 3 px at
   1152 px (probe). Fix: `app.ts fitRows` (after each drawing, Show more, a column's width, and a ResizeObserver on the
   card body and the box's width: resize, History fold, search note, type panel drag): the room as laid out less the
   sideways scrollbar, then `shared/table-fit.ts fillList` (whole rows grown at most 1.5x on the layout grid); a table
   whose rows all fit keeps them; nothing on a phone. The scrollbar term: headless Chromium hides scrollbars, so the probe
   never saw it, but a desktop browser draws the page's 4 px bar (`edge-canonical.css` scrollbars) under a table that
   scrolls sideways, and without the term the last row is cut by 4 px (measured: 27 px on the base with the bar shown, a
   red step without the term).
2. **Period text cut (KS-01).** `corp_actions.css:145` `#tb col.c-per{width:128px}` since the page's first commit
   (5a69dcb05), under the longest range `28 May 26 – 28 May 27` (137 px at 12 px medium, two years shown when they differ,
   `model.ts range`) and its second line `exercise 28 May 26 – 28 May 27` (164 px at 10.5 px); with the cell's 2 × 8 px
   padding the content box was 112 px, so every range across two years ended in "…". Fix: 180 px (both lines whole),
   `#tb` min-width and `TABLE_DEFAULT_MIN` 1112 → 1164. Period is the last column, past the box's edge: Stock to Status keep
   ca-check1 V-1's widths (Remarks and Status still inside the 1181 px box, CA-V1 passes).
- The look check had no step that read table cells at desktop widths (`check.mjs` `layout()` reads the head's labels only;
  CA-V1 reads the key dates), so the cut looked covered (KS-29). The new steps read every Period line.
- Probe (`slop_probe.mjs --widths laptop --tabs 0 --no-sticky`, light and dark): base 60 failing rows (the table box at
  every width, the Period figures at every width) → 4, none of them the Events table: `main#view` at 1152 (the page's own
  scroll at one column, also on the base: 22.5 px there) and the History head `.cbar.h2` at 1184-1248 (KS-36, also on the
  base). Phones 390 and 360, light and dark: one failing row per theme, `main#view` at 390 (the page's own scroll cutting a
  card; the phone layout is not changed by this work: `fitRows` fits nothing there). Both judged below (Open). REFINE-A's `verification/refine17/l8_probe.mjs corp_actions`: all 10 ok.

## Tests run
- `apps/edge-bff`: `pytest tests/test_sector_colors.py tests/test_seg_selected_dark.py tests/test_ui_consistency.py
  tests/test_focus_ring.py tests/test_decisions_small.py tests/test_storage_registry.py tests/test_sector.py
  tests/test_overview.py`: 101 passed, 30 skipped. `test_corp_actions_files.py` 2 passed. `test_sector_colors.py` 6
  (3 new) red without the dark block (3 failed).
- `scripts/tests`: `test_broker_pnl_formulas_doc.py` 5 passed; `test_overview_formulas_doc.py`, `test_sector_formulas_doc.py`,
  `test_known_slop.py` 11 passed.
- vitest after `npm run build` of each page: sector 172 passed (19 files), corp_actions 68, broker_pnl 175, overview 30,
  admin 14 (1 skipped), leaderboard 93 (5 skipped); styles tests of the five copies pass.
- Look checks (fixture builds):
  - sector `tests/look/refine17.mjs` 14/14 (new: "UD421 B", "UD422 B" light, "UD422 B dark"; the UD422 steps red on the
    old `xv-rot.ts`: "chosen Industrials drawn var(--up)", "Infrastructures drawn var(--amber-500,…)");
    `zoom_hover.mjs` 13/13 (UD288 B now wants the window's chosen head in its sector token); `windows.mjs` 16/16.
  - broker_pnl `tests/look/check.mjs`: F8 rewritten and W5, ok (F8 red on the old `lw.ts`: "from -32 to 35.5 of 17");
    full run: see "Full look checks" below.
  - corp_actions `tests/look/check.mjs`: 20 new UD426 width steps (1152, 1280, 1366, 1440, 1536 × light, dark ×
    scrollbars hidden, shown) and one room-change step, all ok; red on the base (cut 23 px; 27 px with the bar) and red
    without the scrollbar term. The first full run found one failure of mine (V2: the observer's callback after the step
    empties the page read a removed box); fixed (`fitRows` returns without a box) before the commit; V2, M1, D15, K1, C4
    rerun ok.
  - KNOWN SLOP probe: Corporate Actions as above; Sector Rotation map window (`--click` rot tab and its expand, `--root
    .xvw`) at the laptop widths light and dark: only the designed two-line `<br>` table heads (KS-01 label-wraps, the
    Sector windows' rule, REFINE-A's note), nothing else.

### Full look checks
On the committed code (3da2bab65, the fixture builds): Broker P&L `tests/look/check.mjs` all 129 steps passed; Corporate
Actions `tests/look/check.mjs` 74 of 74 (53 before + the 21 UD426 steps); Sector `refine17.mjs` 14/14, `zoom_hover.mjs`
13/13, `windows.mjs` 16/16. Broker P&L page probe (1440, 1152, light and dark): only rows that are the same on the base
(two-line table heads, and the page's Stocks table cut by 10 px at 1152: see Noticed); `lw.ts` changes only the charts'
view.

## KNOWN SLOP checklist (the lines that apply)
- Step 0 probe: run on the three pages changed (see above). Fail rows left: the page's own scroll and the History head
  (pre-existing, Open), the Sector windows' designed two-line heads. Pass for what this work drew.
- KS-37 Inter: the pages load Inter from /fonts (unchanged). Pass.
- KS-36: Corporate Actions at every laptop width light and dark: the table's rows and controls pass; the History head's
  split at 1184-1248 is pre-existing (Open). Sector window: pass.
- KS-01: Period lines whole at every width (UD426 steps). The other two-line cells' second lines that end in "…" are
  listed in Open. Pass for what was asked.
- KS-02: the table box ends on its last whole row (rows grown, no blank under it). Pass.
- KS-03: fixed (M895 below); measured at rest, after a fold, a narrower window, the search note, a widened column, with
  and without scrollbars. Pass.
- KS-04: no sideways page scroll at any width (L1, l8_probe). Pass.
- KS-05: measured again after a resize (room-change step). Pass.
- KS-06: dark theme followed (UD421 contrast measured, every sector line of the Cumulative return card at least 3:1 on its
  card in dark); no new state colour. Pass.
- KS-07: one colour rule (`secC`), the shared `fillList`. Pass.
- KS-08, KS-09: the Rotation map labels and sizes unchanged (ROT_SEL); no layout move from a pick. Pass (XW, zoom_hover).
- KS-10: the Broker P&L card's view after Alt+B is the user's decision B (frames), the window's charts keep theirs (W5).
  Pass.
- KS-11: the Rotation map's colours follow the chosen set on click, Ctrl, clear and a stock pick (step). Pass.
- KS-12: no new storage key. n/a.
- KS-13: D15 (about 20,000 rows) ok with the fit on every drawing. Pass.
- KS-14 to KS-22: no figure changed. n/a.
- KS-23: one dark block copied (tests keep copies equal); one fit for the table. Pass.
- KS-24: siblings: every copy of the canonical layer and the Overview; the window's dots, tails and chips; every chart of
  `lwChart` (`hist` false or true); every change of the Corporate Actions table's room. The shared helper's sideways
  scrollbar gap is the one sibling not fixed (Needs from others 1). Partly.
- KS-29: every new step and test is red without its change (see Tests). The browser look checks are run by the author,
  not by a workflow; the Python and vitest tests run in `backend-tests.yml`.
- KS-30: SKILL.md, the showcase note and the code comments updated; CHART_INTERACTIONS.md and UI_TABLES_LAYOUT.md wording
  proposed below (not mine to edit).
- KS-31: parts counted per item; open parts below with their question.

## Proposed ERRORS entries (M895-M899)
- **M895 Corporate Actions: the Events table's last row cut inside its sideways scroller (UD426 A).** Symptom: the KNOWN
  SLOP probe found the table box's foot inside a row, 23 px at 1184-1536 px and 3 px at 1152 px (REFINE-A, on 15090ccfa).
  Cause: `corp_actions.css:110` `.ct-body` a flex share and `:140` `.tbl-wrap` a grid item: the box took the card's room and
  nothing fitted it to rows. Solution: `app.ts fitRows` (the room less the sideways scrollbar, `fillList`, again on every
  drawing and change of the room); commit 3da2bab65. Lesson: a list whose room its layout gives is fitted after each
  change of that room (T2); a list that scrolls sideways loses its scrollbar's height, which headless checks hide (show
  the bars: `ignoreDefaultArgs: ['--hide-scrollbars']`). Classes KS-03, KS-05.
- **M896 Corporate Actions: Period ranges across two years ended in "…" (UD426 A).** Cause: `corp_actions.css:145`
  `col.c-per` 128 px since 5a69dcb05, under the format's widest lines (137 and 164 px + 16 px padding). Solution: 180 px;
  commit 3da2bab65. Lesson: a fixed column's width is set from its format's widest line, measured in the page's font;
  the page's look check read the head and the key dates only (KS-29). Classes KS-01, KS-29.
- **M897 (latent, open) `shared/table-fit.ts` `listMetrics` leaves a sideways scrollbar out of a list's frame.** Its `fr`
  counts the box's borders only, so a fitted list that also scrolls sideways ends 4 px into its last row in a desktop
  browser (the page's 4 px bar). Corporate Actions works around it in its own `fitRows`; the helper's other users
  (Terminal `instRetail.ts`, `popout.ts`, `algo/edgeAlgo.ts`; Leaderboard `table.ts`; Broker P&L `windows.ts`) were not
  checked for a sideways scroll. Proposed fix in Needs from others 1. Class KS-03 (latent).

## Proposed re-check ledger rows
- `feature/refine17-ud421` (45f02386f; where: every EDGE page with sector colours, beta once merged), status `to_check`,
  finding: "UD421 B: in the dark theme Infrastructures, Properties & Real Estate and Industrials take #7d9bff, #bf7af0,
  #94a3b8; the light theme unchanged; every sector line and swatch reads at least 3:1 on the dark surfaces".
- `feature/refine17-ud422` (b0f28b3a6; Sector Analysis, the Rotation map window), `to_check`: "the chosen sectors' dots,
  tails and legend chips in the sector's own colour; quadrant tints and unchosen dots as before; the click model and the
  stock pick unchanged".
- `feature/refine17-ud423` (7856a388d; Broker P&L), `to_check`: "after an Alt+B pick the Close and avg cost card frames
  the new period (no blank sessions, Reset zoom hidden); the stock window's charts keep their view".
- `fix/refine17-ud426` (3da2bab65; Corporate Actions), status `waiting`, findings M895 and M896 as written above, tested
  by its author with the steps listed.

## Needs from others
1. `apps/edge-bff/shared/table-fit.ts` (shared; reaches the Terminal and the Leaderboard, so not changed here): in
   `listMetrics`, count a sideways scrollbar in the frame:
   `const sb = Math.max(0, sc.offsetHeight - sc.clientHeight - fr);` and return `fr: fr + sb`. `fillList` and `fitList`
   then hold whole rows in a list that scrolls both ways; Corporate Actions' `fitRows` could then call `fitList(x)` (its own
   `sb` term removed). Needs the Terminal look check (`look_check11.mjs`) and the Leaderboard and Broker P&L checks after it.
2. `CHART_INTERACTIONS.md` (main agent), proposed wording:
   - line 95 ("The Sector Rotation map is the exception, card and window alike ..."): add "Since UD422 B (the user
     2026-12-17) the window draws its chosen sectors' dots, tails and legend chips in their own sector colour
     (`--sec-<name>`); the quadrants' tints and the unchosen sectors' faded dots keep the quadrant colours; the card is
     unchanged (its chosen head in its quadrant's colour)."
   - table row "Sector · expand windows, Rotation map and Market map": "the card's own selected state (map: sectors only,
     by the card's rule `ROT_SEL`, the chosen ones in their sector's colour, UD422 B; ...)".
   - wherever RF3's Alt+B rule is written for Broker P&L: "a chart of the whole history keeps its view; a chart of its
     period alone (the page's Close and avg cost card) frames the new period (UD423 B, 2026-12-17)".
3. `UI_TABLES_LAYOUT.md` (main agent), proposed wording:
   - T2, after "The list box's own borders are not a row's room": "nor is a sideways scrollbar: a list that scrolls both
     ways takes the bar's height off its room (a desktop browser draws the page's 4 px bar; headless Chromium hides it,
     so a check shows it with `ignoreDefaultArgs: ['--hide-scrollbars']`; Corporate Actions `fitRows`, UD426 A, ERRORS
     M895)".
   - section 5: take Corporate Actions out of the "Overview, Sector cards, Watchlist, Corporate Actions, Screener, Backtest
     tables | not measured" row and add "Corporate Actions · the Events table | not measured (fixed column widths, ca-check1
     V-1) | yes (`app.ts` `fitRows`: the room less the sideways scrollbar, `fillList`; after each drawing and change of its
     room) | n/a | `corp_actions/tests/look/check.mjs` "UD426" (1152-1536 px, light and dark, scrollbars hidden and shown;
     after a fold, a narrower window, the search note, a widened column); T9 multiple; T12 resizable".
4. The design system changed (canonical sector block, SKILL.md, showcase): rebuild its claude.ai copy as the skill's
   README says (step 3); record UD421 in EXEC.md EXEC-DESIGN-SYSTEM.
5. Memory note "feedback-sector-subpanel-windows" item 11 (read from memory in this task) says the Rotation map keeps the
   card's own selected state in quadrant colours; since UD422 B the window's chosen dots take the sector colour. The main
   session may update the note.

## Open (for the user, with context)
1. **Technology in the dark theme.** The eleven sector colours now read at least 3:1 on the dark card background (#111111).
   Technology (#4f46e5, indigo) reads 3.00:1 there, exactly at the line, and 2.88:1 on the slightly lighter grey of a
   hovered or alternate row (#161616). It was not in UD421 (the three named were). Options: A keep it; B a lighter dark
   variant too (for example the dark theme's blue-violet #818cf8, about 6:1). Changes the dark look of one sector's lines
   and swatches.
2. **The Rotation map card.** UD422 B changed the window: its chosen sectors are now drawn in their sector colour. The card
   on the page (the same map, smaller) still draws its chosen sector in its quadrant's colour; the user had tied the two to
   one look (UD288 B, 2026-12-16). Options: A card as it is; B the card's chosen sector in its sector colour too.
3. **Corporate Actions, other second lines that end in "…".** At the default widths some cells' small grey second line
   is cut with "…" (the full text in the cell's tooltip): the Event's value line ("Rp 56 · 1,250,000 shares sought", 64 px
   short), "Rp 500 · exercise price" (15 px), the Remarks' "vs last close 27 Nov 26" (9 px), the Key date's role "Buyback
   start" (5 px); company names under the ticker end in "…" by the page's rule. Widening those columns pushes Remarks and
   Status out of the table box on a 1181 px page (ca-check1 V-1). Options: A leave them; B widen them and let Status move
   past the edge; C let those second lines wrap to a third line (rows become taller).
4. **Corporate Actions, History head at 1184-1248 px (pre-existing).** In the narrow History panel (244 px) "History · 5"
   and the Selected types / All types switch fall on two lines (probe KS-36 control-group-split; REFINE-A judged the break
   at 1280 allowed by L9). Options: A leave it; B a shorter switch there (for example "Selected / All").
5. **The probe's page-level rows.** The probe reads the page's own scroll box (`main#view`) as a list: at 1152 px (one
   column, the 680 px Events card taller than a 720 px window) and on a 390 px phone (cards in the page's scroll) the
   window's edge cuts a row. Judged not a list's foot (the page scrolls; also on the base). Not changed.

## Noticed (pre-existing, not changed)
- Broker P&L page: the Stocks table box cuts its last row by 10 px at 1152 px (probe KS-03 `div.tbl-wrap`, light and dark,
  identical on `a9e9a8236`): the same class as M895 (a page table box that takes its card's room without being fitted to
  whole rows). UI_TABLES_LAYOUT section 5 lists the Broker P&L page table as "not measured". Not in UD426's scope (the
  user's decision named Corporate Actions); a candidate for the next refine round.

## Commits (branch `refine17/follow-p`)
- 45f02386f UD421 B: three sector colours take a lighter variant in the dark theme (Infrastructures, Properties, Industrials)
- b0f28b3a6 UD422 B: the Rotation map window draws a chosen sector's dot, tail and legend chip in the sector's own colour
- 7856a388d UD423 B: Broker P&L's Close and avg cost card frames the new period after an Alt+B pick
- 3da2bab65 UD426 A: Corporate Actions, the Events table ends on a whole row and its Period column reads whole
- (this report)
