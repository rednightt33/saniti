# FOLLOW2-P report (the user's UD433 B, UD434 B, UD436 B, UD441 A; 2026-12-18)

Branch `refine17/follow2-p`, from `b1de25e2c` (claude/peaceful-allen-ntlwnr). No push, no deploy, no Railway, no database.
The shared records (ERRORS_AND_SOLUTIONS.md, EXEC.md, PLAN.md, RECHECK.md, the ledgers, the KNOWN SLOP index,
CHART_INTERACTIONS.md, UI_TABLES_LAYOUT.md) are not edited: their entries and wording are proposed below. Every page was
rendered from its fixture build (made-up data). Every change below was tested by its author only.

## Items

| Item | State | Commit | Files |
|---|---|---|---|
| UD434 B, Technology's dark variant #818cf8 | done | `25f4eadcc` | `.claude/skills/edge-design-system/assets/edge-canonical.css` and its seven page copies (`apps/edge-bff/{admin,alerts,broker_pnl,corp_actions,leaderboard,pattern_scan,sector}/src/styles/edge-canonical.css`), `apps/edge-bff/overview/src/styles/overview.css`, `SKILL.md`, `assets/showcase.html`, `OVERVIEW_FORMULAS.md` (one sentence), `apps/edge-bff/tests/test_sector_colors.py`, `sector/tests/refine17.styles.test.mjs`, `sector/tests/look/refine17.mjs` |
| UD433 B, the Rotation map card's chosen sector in its sector colour | done | `5591bfb53` | `apps/edge-bff/sector/src/cards/rot.ts`, `src/xv-rot.ts`, `tests/refine17.test.ts`, `tests/look/zoom_hover.mjs`, `tests/look/refine17.mjs`, `SKILL.md` |
| UD436 B, Corporate Actions History head on one line | done (one part beyond the label: see Open 1) | `a1c6c13a5` | `apps/edge-bff/corp_actions/src/app.ts`, `src/words.ts`, `src/styles/corp_actions.css`, `tests/look/check.mjs` |
| UD441 A, Broker P&L Stocks table ends on a whole row (M898) | done | `0cdf943c0` | `apps/edge-bff/broker_pnl/src/app.ts`, `tests/look/check.mjs` |

### UD434 B (design decision)
- The dark sector block of the canonical layer now reads
  `:root.dark,:root[data-theme="dark"]{--sec-infrastructures:#7d9bff;--sec-properties-real-estate:#bf7af0;--sec-industrials:#94a3b8;--sec-technology:#818cf8}`,
  copied verbatim to every copy (`find apps -path '*/node_modules' -prune -o -name edge-canonical.css -print`: admin,
  alerts, broker_pnl, corp_actions, leaderboard, pattern_scan, sector, all equal to the system's file) and to the Overview's
  state layer. Light theme unchanged.
- Contrast of #818cf8 in dark: 6.64 on `--bg` #0a0a0a, 6.33 on `--surface` #111111, 6.07 on `--surface-2` #161616 (a hovered
  or alternate row), 5.71 on `--hover` #1c1c1c, 5.27 on `--sel` #232323 (before: 3.15, 3.00, 2.88, 2.71, 2.50).
- `test_sector_colors.py` now measures all eleven sectors at 3:1 or more on the five dark surfaces (`--bg`, `--surface`,
  `--surface-2`, `--hover`, `--sel`; the lowest now Basic Materials 3.19 on `--sel`), and that Technology's light colour was
  under 3:1 on a hovered row and its dark variant over 5:1 on every one.
- Checked in the browser: `sector/tests/look/refine17.mjs` "UD421 B, UD434 B" (the dark tokens, every Cumulative return
  line at 3:1 on its card) and "UD433 B, UD434 B dark theme" (a chosen Technology head on the Rotation map card resolves to
  rgb(129, 140, 248)). Picture: `/tmp/claude-0/s/171970430511/scratchpad/follow2-p/shots/ud433-side-dark.png`.

### UD433 B (design decision)
- One colour rule for the card and its window: `cards/rot.ts` `rotFill(name, chosen, quadrantHue)` (a chosen sector takes
  `secC(name)`, the token `--sec-<name>`; any other sector its quadrant's hue, each map passing its own). The card's tails,
  their weekly points and its heads go through it (before: `QC[q]` whatever was chosen, `cards/rot.ts:127` and `:148` on
  `b1de25e2c`); the window's dots, tails and legend chips too (before: its own `on ? secC(n) : qc(n)`, `xv-rot.ts:57`, and
  `secC(n)` for the chips, `:58`). Sizes, weights and opacities stay `ROT_SEL`; quadrant tints, unchosen heads, labels and
  the click model unchanged.
- The UD288 B comparison (`zoom_hover.mjs`, 1440, 1152, 390, 360) now wants the card's chosen head in its sector token, its
  tail and its weekly points in the head's colour, the unchosen heads in a quadrant colour, and the window's chosen head
  equal to the card's.
- 1:1 with the reference (the decision is "as the window"; no new mockup): card and window side by side, Technology chosen,
  light and dark: `/tmp/claude-0/s/171970430511/scratchpad/follow2-p/shots/ud433-side-light.png` and `ud433-side-dark.png`
  (same folder): the chosen head, tail and weekly points in the same indigo on both, the others faded in their quadrant
  colours on both.

### UD436 B (defect; root cause verified)
- **Cause:** the head (`app.ts` renderPanel, the `.cbar.h2` of `b1de25e2c` `app.ts:308-309`) held "History · N events",
  a spacer and the switch "Selected types | All types" (`words.ts:137`), 170 px, with two 12 px gaps (`corp_actions.css:53`
  `gap:var(--s-6)`, `:55` `flex-wrap:wrap`). For a one-digit count that is 296 px of content, against 210 px in a 244 px
  panel (`corp_actions.css:38`, the panel clamped 244-332 px from 1,181 px, ca-check1 V-1) and 298 px in the widest; with a
  two-digit count the head broke at every width with the panel beside the table (measured: head 65 px tall at page widths
  1181-1248, 44 px once it fits).
- **Fix:** the switch's labels "Selected" and "All" (102 px), with their full meaning as each choice's accessible name
  ("Selected types", "All types") and a title ("Selected types: the types ticked in the Types panel, and those of this
  stock's rows the table shows"; "All types: every corporate action of this stock on record"); the switch goes to the end by
  its own margin (the spacer and its second gap gone; at least 8 px between count and switch). That alone still left the head
  on two lines in the narrowest panels (see Open 1), so a panel under 280 px leaves out the count's last word ("History · 5",
  up to "History · 1,284") and one under 330 px the loading count's "earlier events" ("History · loading"); the words are
  hidden from the eye only (the `.sr-only` rule), the count is read whole and its title holds it. The RF18 fold rail
  (`edge.corp_actions.history`) is unchanged. The empty history's hint still says "Switch to All types ..." (the choice's
  full name, as its accessible name).
- **Look check:** `corp_actions/tests/look/check.mjs` "UD436 (light)", "UD436 (dark)" (every laptop width as the shell shows
  the page, w − 56, and as the page alone, w, 1,181 and 1,272 included: 26 page widths, a count of 1, 2, 3 and 4 digits
  written in; one line, 44 px, nothing out of the head, the count not cut, the switch's labels, names and titles; All still
  switches), "UD436 the loading count". Red on the old code (the switch's names and, at 1,181-1,248, two lines).
- Pictures: `/tmp/claude-0/s/171970430511/scratchpad/follow2-p/shots/ud436-side.png` (1184 light and dark, 1440).

### UD441 A (defect M898; root cause verified)
- **Cause:** `broker_pnl.css:225` `.dg1 .tbl-wrap{flex:1 1 auto;min-height:0}` gave the box the height its card left it (the
  card as tall as the window, `app.ts sizeTable`), and nothing fitted it to rows. The cut is wider than the probe saw: with
  the fixture's 12 stocks it shows only where they do not all fit (10 px at 1152 x 720, 21 px at 800 px high), but with the
  beta's 849 stocks the table always scrolls, so it cut at every size: 15 px at 1440 x 900 with the sideways scrollbar shown,
  4 px on a 390 px phone (look-check steps on the old code).
- **Fix:** `app.ts fitTable` calls `shared/table-fit.ts fitList` in its windowed form (`rows: 'tbody tr[data-t]'`, `total`
  the table's rows, `setRow` = `setRowH`: the drawn rows' inline height and both spacers, `data-sp="a"`/`"b"`, follow; the
  box keeps its first row in view). `listMetrics` counts the sideways scrollbar (M897). The windowed paint reads the fitted
  height (`rowH()`: `vRange`, `vPaint`, `spacer`, new rows drawn with it). Called after each drawing (`renderMain`,
  `patchMain`: a filter, new figures, a resize through `render(true)`), each sort (`redrawTable`: its note can take a line)
  and the Stocks row opened (`toggleRow`). A waiting, failed or empty table keeps its natural height. A table whose rows all
  fit keeps them (fixture at 1440 x 900: 61 px under its 12 rows, the window's room, as every other fitted list).
- **Look check:** `broker_pnl/tests/look/check.mjs` 29 "UD441" steps: 1152 x 720, 1280 x 800, 1366 x 768, 1440 x 900,
  1536 x 864, 390 x 844, 360 x 740, light and dark, scrollbars hidden and shown, 849 stocks: no cut at rest, the box ends on
  its last whole row (±0.5 px), rows 36-54 px, at the end of the scroll the last whole row is the last stock; plus the small
  table after a sort, a Show filter, a resize, the Stocks row shut and opened, and the 849 stocks sorted and resized. Red on
  the old code (10, 15, 4 and 14 px). Timing guards (PAGE_PERFORMANCE): V3 sort 59 ms, pick 38, rail 30, Top N 10 (< 100);
  V4 Show 124 ms (< 250).
- `BROKER_PNL_FORMULAS.md`: `app.ts` is not fingerprinted; `--check` OK, its test passed.

## Tests run (all on the merged branch head, fixture builds)
- `apps/edge-bff`: `pytest tests/test_sector_colors.py tests/test_seg_selected_dark.py tests/test_ui_consistency.py
  tests/test_focus_ring.py tests/test_decisions_small.py tests/test_storage_registry.py tests/test_sector.py
  tests/test_overview.py tests/test_corp_actions_files.py`: 115 passed, 30 skipped. `test_sector_colors.py` 6 tests (3
  changed or new) red on the old canonical layer (3 failed).
- `scripts/tests`: `test_known_slop.py`, `test_sector_formulas_doc.py`, `test_overview_formulas_doc.py`,
  `test_broker_pnl_formulas_doc.py`, `test_corp_action_formulas_doc.py`: 19 passed. `broker_pnl_formulas_doc.py --check`,
  `sector_formulas_doc.py --check`: OK.
- vitest after `npm run build`: sector 174 passed (19 files; the new UD433 test locks `rotFill` and that neither the card nor
  the window writes the choice itself), corp_actions 68, broker_pnl 175, overview 30; admin 14, leaderboard 93, pattern_scan
  37, alerts 4 (their bundle tests skipped without a build; their styles tests, which compare the copies, passed).
- Look checks:
  - Broker P&L `tests/look/check.mjs`: all 158 steps passed (129 before + 29 UD441).
  - Corporate Actions `tests/look/check.mjs`: 77 of 77 (74 before + 3 UD436).
  - Sector `refine17.mjs` 16/16 (14 + 2 UD433); `zoom_hover.mjs` 13/13 (UD288 B now with UD433 B); `windows.mjs` 16/16.
  - Overview `tests/look/refine17.mjs`: 9/9 (its dark sector lines with Technology's variant).
  - New steps red on the old code: UD433 (card drawn `var(--amber-400)`, `var(--blue)`; Technology `var(--down)`), UD288 B
    on the old card (`{"r":9,"fill":"var(--up)"}`), UD436 (above), UD441 (above).
- KNOWN SLOP probe (`slop_probe.mjs --widths laptop --tabs 0 --no-sticky`, light and `--dark`):
  - Corporate Actions: 693 rows, 1 failing per theme: `main#view` at 1152 (the page's own scroll at one column; on the base
    too, follow-p's Open 5). The History head row (`.cbar.h2` KS-36 at 1184-1248) is gone.
  - Broker P&L before the fix: `div.tbl-wrap` KS-03 at 1152 (10 px) and the designed two-line table heads (KS-01
    label-wraps, 2 px, on the base too). After: the default fixture, light and dark, 235 rows, only those designed heads
    (88 KS-01 label-wraps); with the 849 stocks (`?many=837`) at every laptop width no KS-03 row (the base had one at 1504 px,
    11 px). The other rows of that run are the same on `b1de25e2c` (Noticed).
  - Sector, Rotation tab (`--click '#tabs [data-t="rot"]'`), light and dark: the same rows as on `b1de25e2c` (checked at
    1152, 1216, 1280 and 1312 px with the old `rot.ts` and `xv-rot.ts`), none from this work's colour change: see Open 4.

## KNOWN SLOP checklist (the lines that apply)
- Step 0 probe: run on the three pages changed (above). Fail rows left: the Corporate Actions page scroll at 1152
  (pre-existing), the Broker P&L designed two-line heads (pre-existing). Pass for what this work drew.
- KS-38 (mockup parity): no new mockup; UD433's reference is the window: card and window side by side (pictures above),
  pass. UD436 and UD441 have no mockup: n/a.
- KS-37 Inter: the pages load Inter from /fonts; the checks wait `document.fonts.ready`. Pass.
- KS-36: the History head one line at every laptop width (UD436 steps); the Broker P&L table's controls unchanged. Pass.
- KS-01: the History count reads whole at every width (its last word hidden on purpose in a narrow panel, read aloud and
  in its title: Open 1); the switch labels whole. Pass.
- KS-02: the Broker P&L box ends on its last whole row with the rows grown (at most 1.5x); a table whose rows all fit keeps
  the room under them (the shared rule). Pass.
- KS-03: fixed (M898), measured at rest and at the end of the scroll, laptop widths and phones, scrollbars shown. Pass.
- KS-04: no sideways page scroll (the pages' own checks, `layout()`); pass.
- KS-05: measured again after a resize, a sort, a filter, the row reopened (UD441), and the History head through a resize
  sweep (UD436). Pass.
- KS-06: dark theme followed (UD434 contrast on five dark surfaces); the switch's states unchanged. Pass.
- KS-07: the shared `fitList`, one `rotFill`, one canonical block. Pass.
- KS-08, KS-09: the Rotation map's sizes and labels unchanged (ROT_SEL); the History head does not move the list below
  (one line, 44 px). Pass.
- KS-10: the History switch keeps its focus after a choice (existing V1 step); the Broker P&L sort keeps the table's scroll
  and nodes (V-steps). Pass.
- KS-11: the card's colours follow a pick, a Ctrl add in the Rotation detail and Clear (UD433 step). Pass.
- KS-12: no new storage key, no new state on `<html>`. n/a.
- KS-13: Broker P&L at 849 stocks within its budgets (V3, V4). Pass.
- KS-14 to KS-22: no figure changed. n/a.
- KS-23: one colour rule (`rotFill`), one dark block copied (tests keep the copies equal). Pass.
- KS-24: siblings: every canonical copy and the Overview; the card's heads, tails and weekly points and the window's dots,
  tails and chips; every path that changes the Broker P&L table's room (drawing, patch, sort, row toggle, resize); the
  History head's two counts (stock and loading). Pass.
- KS-29: every new or changed test red on the old code (above). The look checks are run by their author, not by a workflow;
  the Python and vitest tests run in CI.
- KS-30: SKILL.md, the showcase note, OVERVIEW_FORMULAS.md and the code comments updated; CHART_INTERACTIONS.md and
  UI_TABLES_LAYOUT.md wording proposed below.
- KS-31: parts counted per item; the one part beyond a decision (Open 1) is named.
- KS-25 to KS-28, KS-32, KS-33, KS-34, KS-35: not touched. n/a.

## Proposed ERRORS entries (range M885-M889)
- **M885 Corporate Actions: the History panel's head broke onto two lines (UD436 B).** Symptom: the KNOWN SLOP probe's
  KS-36 control-group-split on `#pv .cbar.h2` at 1184-1248 px (found by FOLLOW-P 2026-12-17, on the beta's code); measured:
  the head 65 px tall at page widths 1,181-1,248, and with a two-digit count at every width with the panel beside the table.
  Cause: the head held the count, a spacer and the switch "Selected types | All types" (170 px) with two 12 px gaps
  (`app.ts:308-309`, `words.ts:137`, `corp_actions.css:53-55` on `b1de25e2c`): 296 px against 210-298 px. Solution: the
  switch reads "Selected | All" (full names and titles kept), the switch at the end by its margin, and a panel under 280 px
  (330 px for the loading count) leaves out the count's last words from the eye only; commit `a1c6c13a5`. Lesson: a head
  that holds a variable text and a control is measured with its longest text (a 4-digit count, the loading text) at its
  narrowest width (the panel's clamp minimum), not only with the fixture's value; the text gives way, not the control.
  Classes KS-36, KS-01.
- **M898 (update, not a new id): Broker P&L Stocks table box cut its last row.** Status: fixed on the session branch in
  `0cdf943c0`, tested by its author only (UD441 A). Verified cause (was "suspected"): as written, `broker_pnl.css:225` and
  `app.ts sizeTable` (`b1de25e2c` `app.ts:293-296`). Symptom widened: not only 1152 px: whenever the rows do not all fit,
  so with the beta's 849 stocks at every size (15 px at 1440 x 900 with the sideways scrollbar shown, 4 px on a 390 px
  phone). Solution: `app.ts fitTable` through `fitList`'s windowed form, after each drawing, sort and the row opened; the
  windowed paint reads the fitted height. Lesson: a windowed list's fit sets the drawn rows and its spacers by one height
  (`setRow`), and its paint reads that height, not the rounded `offsetHeight`.

## Proposed re-check ledger rows
- `feature/refine17-ud434` (`25f4eadcc`; every EDGE page with sector colours, beta once merged), status `to_check`,
  finding: "UD434 B: in dark mode Technology #818cf8 (6.3:1 on the dark surface, over 5:1 on hovered and selected rows),
  light unchanged; every copy of the canonical layer and the Overview hold the same dark block".
- `feature/refine17-ud433` (`5591bfb53`; Sector Analysis, the Rotation map card), `to_check`: "the card's chosen sectors'
  heads, tails and weekly points in their sector colour, as the window; quadrant tints and unchosen sectors as before; one
  rule (`rotFill`) for card and window; the click model unchanged".
- `fix/refine17-ud436` (`a1c6c13a5`; Corporate Actions), status `waiting`, finding M885 as written above, tested by its
  author with the UD436 steps.
- `fix/refine17-ud441` (`0cdf943c0`; Broker P&L), status `waiting`, finding M898 as the ERRORS entry writes it, tested by
  its author with the UD441 steps and the whole look check.

## Needs from others
1. `CHART_INTERACTIONS.md` (main agent), proposed wording:
   - C6a's Rotation map paragraph (line 95-103): replace "its chosen sector's head is 9 px in its quadrant's colour, its name
     bold, its tail 2 px in that colour" by "its chosen sector's head is 9 px in its sector colour (`--sec-<name>`; UD422 B
     for the window 2026-12-17, UD433 B for the card 2026-12-18), its name bold, its tail and weekly points 2 px in that
     colour", and replace "Since UD422 B ... the card is unchanged (its chosen head in its quadrant's colour; asked whether the
     card follows, UD433)." by "The colour is one rule for both (`cards/rot.ts` `rotFill`): a chosen sector in its sector
     colour (the window's legend chips too), the others in their quadrant's colour; the quadrants' tints unchanged."
   - table row "Sector · Rotation map card" (line 391): "(C6a exception, UD288 B, UD433 B: large head in its sector's colour,
     bold name, strong tail, the others faded in their quadrant's colour; ...; `cards/rot.ts` `ROT_SEL`, `rotFill`)".
2. `UI_TABLES_LAYOUT.md` (main agent), section 5:
   - row "Broker P&L · page table" (line 279): "Broker P&L · page table (the Stocks table; R15's 1 px rule over its heads) |
     not measured | yes (`app.ts` `fitTable`: `fitList` in its windowed form, `total` and `setRow`, the spacers following;
     after each drawing, sort and the row opened; UD441 A, ERRORS M898) | n/a | `check.mjs` "UD441" (1152-1536 px and the
     phones, light and dark, scrollbars hidden and shown, 849 stocks, at rest and at the end of the scroll), `check.mjs` R15".
   - L9 (laptop widths), after its rule: "A head that holds a text that varies (a count) and a control is measured with its
     longest text at the narrowest width of its panel; the text gives way (a shorter form, the full one read aloud and in its
     title), not the control (Corporate Actions History, UD436 B, ERRORS M885)."
3. The design system changed (canonical sector block, SKILL.md, showcase): rebuild its claude.ai copy as the skill's
   README says (step 3); record UD434 in EXEC.md EXEC-DESIGN-SYSTEM.
4. Memory note "feedback-sector-subpanel-windows" item 11 (read from memory in this task) still says "whether the card
   follows: asked, UD433"; since UD433 B the card's chosen sectors take their sector colour too (one rule with the window).
   Its item 5 lists Tech #4f46e5 (light); the dark variant is #818cf8 since UD434 B. The main session may update the note.
5. EXEC.md register: UD433, UD434, UD436, UD441 built on this branch (commits above).

## Open (for the user, with context)
1. **Corporate Actions, the History count in a narrow panel (part of UD436 beyond the label).** What it is: the History
   panel's head, the line "History · 5 events" with the Selected / All switch beside it. Facts: from 1,181 to about 1,220 px
   wide (the page in the shell, so screens of about 1,237-1,275 px) the panel is 244-279 px wide and leaves 210-245 px for
   the head. Even with the short labels "Selected | All" (102 px) the count "History · 5 events" (102 px) does not fit next
   to the switch at 244 px, and "History · 128 events" (118 px) not below 266 px: a shorter label alone could not keep the
   head on one line at every width, which UD436 asked for. So in those narrow panels the count shows "History · 5" (the word
   "events" still read by a screen reader and in the count's tooltip), and while the earlier events load it shows "History ·
   loading" under 330 px. From 280 px (1,220 px page) the full "History · 5 events" shows. Options: A keep this; B always the
   full count, and accept that the head breaks onto two lines in the narrowest panels; C a narrower layout, e.g. the switch
   on the line under the count at those widths.
2. **Light-theme sector colours on hovered rows (seen while extending the contrast test, not part of UD434).** What it is:
   the eleven fixed sector colours in the light theme (UD419). Facts: Energy #f5a623 reads 2.03:1 on the white card and 1.89
   on a hovered row (#f7f7f7); Consumer Non-Cyclicals #65a30d 3.09 on white, 2.88 on a hovered row, 2.69 on a selected row;
   the other nine read 3:1 or more everywhere. Lines and swatches under 3:1 are harder to tell apart (WCAG 1.4.11). Options:
   A keep (the user approved these swatches in UD419); B darker light variants for those two (as UD421/UD434 did for dark).
3. **The Rotation map window opened from a card with several highlighted sectors (pre-existing).** What it is: the card's
   Rotation detail can highlight several sectors (Ctrl), and the card's map then draws them all large. Facts: the window
   opened from the card draws only one of them large (its table's sector); the others come in as compared sectors (in its
   tables' swatches) but faded on its map (`xv.ts pickOf` seeds the window's highlight from the locked sector only). Since
   UD433 both draw the chosen ones in their sector colour, so the difference shows more. Options: A keep; B the window opens
   with every sector the card highlights chosen.

4. **Sector Analysis, Rotation tab, two layout rows of the probe (pre-existing, also on `b1de25e2c`).** What it is: the
   KNOWN SLOP probe at the page widths 1,152-1,536 px (the page alone, as the probe measures it). Facts: the Rotation detail
   table (`[data-card=rotB] .tbl-wrap`, its rows in a box with the page's fade at the foot as the "more below" cue, `.xs-b`,
   `sector.css:166`) ends 5 px into a row at 1,152-1,184 px and 18 px at 1,216-1,536 px (KS-03); the Rotation map and
   Rotation direction cards' heads break onto a second line that starts at another edge at 1,216-1,312 px (KS-36
   control-row-lines-apart). Neither comes from this work (the card's change is the dots' colour only). Options: A judge the
   fade as the cue it is meant to be and leave both; B fit the table to whole rows and make the heads break between whole
   groups on one edge (a later refine item).

## Noticed (pre-existing, not changed)
- Broker P&L at phone widths (probe, default fixture and 849 stocks, same on `b1de25e2c`): at 390 px the toolbar's
  Behaviour and Accumulation segmented controls break inside (KS-36 control-group-split, 2-3 px); at 360 px the Broker
  inventory card's list puts its Avg column 29 px past the screen (KS-04, `cards.ts:449` the list head and its figures).
  With the 849 stocks at 1504 px one legend chip of a card ("XI-F") is cut by 2 px (KS-01). Not in UD441's scope.
- The Weakening quadrant's hue differs between the card (`--amber-400` #f5a623, `cards/rot.ts:13`) and the window
  (`--amber-500` #d9890e, `xv.ts:33`), though UD288 B ties them to one look; `rotFill` takes each map's own hue, so this is
  unchanged. A candidate for one quadrant palette.
- Two sector colours equal a quadrant hue in the light theme: Financials #0070f3 is `--blue` (Improving) and Energy #f5a623
  is the card's Weakening amber; since UD422/UD433 a chosen Financials or Energy head is told from the quadrant colours by its
  size, ring and bold name only. This follows from the decisions; nothing changed.

## Commits (branch `refine17/follow2-p`)
- `25f4eadcc` UD434 B: Technology takes a lighter variant in the dark theme (#818cf8), in the same dark block as UD421's three
- `5591bfb53` UD433 B: the Rotation map card draws a chosen sector's head, tail and weekly points in its sector colour, as its window
- `a1c6c13a5` UD436 B: Corporate Actions, the History head stays on one line at every laptop width (short switch labels)
- `0cdf943c0` UD441 A: Broker P&L, the Stocks table box ends on a whole row (the shared fit's windowed form; ERRORS M898)
- `44fc4df69` test_sector_colors.py: no blank line at its end (git diff --check on 25f4eadcc)
- (this report)
