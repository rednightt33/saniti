# FEATURE-B report: EXEC-FEATURE-ADD-17DEC FA1-FA5 (branch `refine17/feature-b`)

Builder FEATURE-B, 2026-12-17. User decisions UD408 ("FA1 permanen"), UD409 ("FA4 benar"), UD410 ("FA5 setuju"), UD411 (the
hint), UD412 ("Pakai B4"). Branch started at `15090ccfa` (the session branch; the worktree's first HEAD `0aab91f67` is its
ancestor, fast-forwarded). No push, no deploy, no database read or write; the shared record files are untouched.

## Items

### FA1 — pick icon on the legend row: done
- `app/indicators.ts`: icon `PICKICON` (16 px, stroke 1.6; the span's two edges and a band, the range tool's look) after
  the box icon on every row whose definition has `pickPeriod` (FL51, FL52), in the narrow-screen action list too; a click
  runs `pickInst` (the range tool `ctx.selectRangeOnChart`, as Alt+B and the box's Select on chart), then
  `setFromBox(def.pickPeriod(from, to))`: one undo step, saved with the indicator (UD408 "permanen").
- `app/flowIndicators.ts`: FL51 `pickPeriod` = `{ start, end, side:'load', top:'5', investors:[Foreign, Domestic], lines:true }`
  (Buyers, Top 5, investor All, cost lines on); FL52 `pickPeriod` = `{ start }` (counts from the picked date). Tooltip
  labels: "Pick a period: Top 5 buyers' cost lines", "Pick on the chart: count from that date".
- CSS `.ind-pick::before` gives the 20 px face a 24 px target (inside the row's 6 px gaps).

### FA2 — bug: Loaders "Show Sellers" drew no cost lines: fixed
- Verified root cause (code read and reproduced in a test): the Terminal drew calc/flow.ts FL51's lines, which are the
  loaders' only (`calc/flow.ts:950`, `T.rows.slice(0, T.nl)`), and the box coloured only loader rows
  (`app/flowIndicators.ts:395` before the fix, `load = j < nl`); the legend said "Cost lines are drawn for loaders; Sellers
  lists none" (`:722`, audit U19). With Show Sellers `nl = 0`, so no line at all.
- Fix at the Terminal's draw layer: FL51's lines are built from the box's own rows (`loadersTable`, computed once instead
  of twice), every row its running cost line, in the colour of its place (`LOADER_COLORS` 10 -> 15: Top 10 + 5 sellers,
  the five new ones at CIE76 distance >= 20 from the others and from the inventory palette, white text 5:1+). calc/flow.ts
  is unchanged (its FL51 is the Screener's and the Backtest's; FL51 is `terminal_only`). A seller that bought nothing in
  the period has no cost: no line, "—" in its row (never a 0 line).
- Class check (the user: "cek ini isolated bug atau jangan2 ada yang lain juga"): every other indicator with a
  Buy/Sell/Both side (FL01-FL05, FL08, FL13, FL32, FL33) draws its Sell output with Side Sell and Both (test
  `feature_add_17dec.test.ts` "the other indicators ..."). The mechanism is FL51's alone. The Top-N rank "net sellers"
  indicators draw one value line (no side mapping).
- Consequence found by the KNOWN SLOP probe: with sellers the Loaders legend listed 6 values (15 at Top 10) and the hovered
  row ran 147 px past a 1152 px window (19 px at 1280). FL51's legend is now its title alone, the rule the user set for
  FL52's legend on 2026-12-07 ("tidak perlu ada value indicatornya karna akan terlalu panjang"); its box lists every broker
  with its cost and each line carries its code at its end. **Open (O1 below).**

### FA3 — Loaders box highlight and the hint in both boxes: done
- A click on a Loaders row highlights its broker's cost line, Ctrl/Cmd+click adds, a second click or Esc clears: the Broker
  Inventory box's model reused, not copied (`ctx.invHL` and `setHL` in `app/indicators.ts`; `def.hl` now marks the
  definitions whose lines fade: FL23, FL51, FL52). One set for both boxes and FL23 ("every place the broker is drawn").
- The code is no longer the button that adds the broker to Broker Inventory (it would take the click the user asked to
  highlight); that function moved to a small + after the code (a check mark when the broker is there). **Open (O2).**
- Hint (UD411), exact words "Click a broker to highlight its line · Ctrl+click adds · Esc clears", under both tables;
  it takes the box's width and never sets it (`width:0; min-width:100%`), wraps only between phrases, text `--text-2`
  (4.5:1). With Split on, a second line "Solid line = Foreign clients · dashed = Domestic clients".
- Row states CSS shared by both tables (`.ldb-inv`, `.ldb-ld`).

### FA4 — Net accum / Net dist: done
- Box row of checkboxes Net accum, Net dist (on by default), Split Dom / Foreign (off) under the head; each is the
  indicator's own parameter (box and Settings). A line's group is the sign of its net over the period (its last value;
  per split line when Split is on). Net accum off hides the lines above 0, Net dist off those below 0, in the box and on
  the chart; a line at 0 (no net trade) shows only while both are on and is listed under "Flat". Both off: the box and
  the legend say so.
- The table is grouped "Net accum · n", "Net dist · n" (mockup v2), each from its largest net (by size). Hidden lines keep
  their colours (`raw._hold`).
- The three choices are Terminal display inputs in `app/flowIndicators.ts` (`INV_VIEW_INPUTS`), not `flowRegistry.json`
  parameters: that file is a source of the Screener's and the Backtest's engine version
  (`apps/screener-worker/src/version.ts:37` ENGINE_SOURCES) and FL52 is `terminal_only`. No figure changes.

### FA5 — Split Dom / Foreign: done
- Data confirmed: the box's lines come from `ctx.flowRows` (`main.ts:276`), whose rows carry the investor type
  (`data/worker.ts:130` `R.inv[j] = investorIndex(inv[k])`; `calc/flow.ts:35` `inv: Uint8Array`); FL23's formula
  computes a typed entry ("AK:F") on that type (`calc/flow.ts:255-259` `selectedMembers` -> `memberCode(g, b,
  TYPE_INVESTORS[e.type])`). The right panel and window rows carry it too (`data/worker.ts:99` BrokerRow
  `[b, inv, ...]`, read by `data/brokerAgg.ts:12` `pass` for `inventory(..., inv)`).
- Split on: each list entry becomes one typed line per investor type it covers (`data/brokerAgg.ts` `splitEntries`: "AK"
  with both types -> "AK:F", "AK:D"; "AK:F" stays one line); F + D equals the unsplit line (test). Badge and row words
  "AK·F", "AK·D" (`splitName`). C20 / UD412 B4: Foreign solid in the broker's colour, Domestic dashed in a lighter shade
  (`splitShade`: mixed with white from 60 % until dark text reads 4.5:1; measured 5.6-7.3:1 on the real run), dark text on
  its end tag and axis badge. Keep and × act on the broker (both rows), the highlight on the row's own line. FL52's slots
  20 when split (10 brokers), 10 otherwise.
- Auto-pick still picks brokers; their sides are split.

### Also fixed on the way
- FL52's legend read "No value: nothing to measure here" on every candle where its lines had values (the title-alone legend
  left the row empty, so its note ran and fell to the generic last line). Its note is empty there now (FL51 too).
- `Indicators.values()` (`app/indicators.ts`, the checkers' export) named slot b10 "b10" instead of its broker
  (`/^b\d$/`); now `/^b\d+$/` (slots go to b20).
- look_check11: the EXEC-TERMINAL-INV-UI "view moves" steps wheeled at the chart's middle, on the Loaders box: the view
  never moved and "after the view moves" and "Auto-pick off ... does not follow the view" passed without a move. The
  wheel now goes to a point no box covers and a new check says the view moved; the right panel then holds the rule's
  brokers of the views read (5-7, its cap 7), so its counts were relaxed to that.

## Files changed
- `apps/edge-bff/terminal/src/app/flowIndicators.ts`, `src/app/indicators.ts`, `src/data/brokerAgg.ts` (functions added:
  `splitEntries`, `splitName`, `splitShade`, `luminance`, `contrast`, `SPLIT_INK`, `netGroup`, `netShown`, `netGroups`;
  no existing signature changed), `src/styles/terminal.css`
- `apps/edge-bff/terminal/tests/data/feature_add_17dec.test.ts` (new, 20 tests)
- `verification/terminal_api/terminal_look/look_check11.mjs` (block "fa17", FL52 steps for the grouped table, the view-move fix)
- `CHART_INTERACTIONS.md` (C20 in the code for FL52; a section 5 row), `UI_TABLES_LAYOUT.md` (a section 5 row)
- this report

## Tests run
- `npx vitest run` (apps/edge-bff/terminal): 98 files, 1746 tests passed (baseline 97 / 1726).
- `npx vitest run tests/data/feature_add_17dec.test.ts`: 20 passed. KS-29: with the FA2 fix reverted (lines from
  `T.rows.slice(0, T.nl)`), 4 of them fail (3 FA2, 1 FA3), then pass again.
- `npx tsc --noEmit` and `npm run build`: pass.
- `python3 -m pytest -q apps/edge-bff/tests/test_focus_ring.py test_broker_row_look.py test_ui_consistency.py test_releases.py`:
  105 passed, 8 skipped.
- `node verification/terminal_api/terminal_look/look_check11.mjs` (on the build, the scratchpad's BBRI export; screenshots in
  the scratchpad): baseline PASS; with the change: run 1 found the 3 FL52/panel steps above (fixed in the check), run 2 one
  failure "UD188 fd Y axis (d1152) ... a double-click gives it back" (the Foreign x Domestic window, not touched by this
  work), run 3 PASS (that step is flaky), final run on `38a7e966a`: PASS, no page error (`look4.log` in the scratchpad).
- `python3 scripts/build_flow_registry.py --check`: "flow registry current" (the registry is untouched).

## Screenshots (scratchpad, not committed)
Made-up data (`/tmp/claude-0/s/171970430511/scratchpad/fb/fake`, generated by `.../fb/gen_fake.py`):
`/tmp/claude-0/s/171970430511/scratchpad/fb/shots/p1_page.png`, `p2_split_box.png`, `p2_split_page.png`, `p2_accum_page.png`,
`p2_loaders_hl.png`, `p2_pick_tip.png`, `p2_after_pick.png`, `p3_settings.png`, `slop_1152_plain.png`, `slop_390_split.png`
(all under `/tmp/claude-0/s/171970430511/scratchpad/fb/shots/`). Look check (real export, not for Git):
`/tmp/claude-0/s/171970430511/scratchpad/fb/look4/look11_fa1_pick_tip.png`, `look11_fa2_sellers.png`,
`look11_fa3_loaders_hl.png`, `look11_fa4_box.png`, `look11_fa5_split.png`, `look11_fa5_split_box.png`.

## KNOWN SLOP checklist (lines that apply)
- Step 0 probe: `measure.mjs` on both boxes and both legend rows, 1440/1366/1280/1152/390/360, split off and on
  (`/tmp/claude-0/s/171970430511/scratchpad/fb/probe_slop.mjs`): first run 16 FAIL (KS-04, the Loaders legend past the
  window, fixed in `36f10d195`), final run 0 FAIL, 10 look rows: the legend titles' own ellipsis (the page's rule, V5), the
  hover filters' and the FL52 switch row's left alignment at phone width (as before).
- KS-37 Inter: pass (the boxes' text `--sans`; the canvas tags keep `labelFont`). KS-36: the checkbox row one line at
  1152-1440 (probe, look check `flt.lines === 1`). KS-01: pass (hint phrases whole, last line >= 3 words; look check).
  KS-02: pass (no blank right of the tables, existing check). KS-03: n/a (box capping unchanged, J04 passes). KS-04: pass
  after the fix. KS-05: measured after a reload and after toggles. KS-06: pass (checkboxes ink, `accent-color` measured
  rgb(23,23,23); focus the Terminal's grey ring, test_focus_ring.py). KS-07: pass (`.ldb-chk`, `.ldb-sw`, the icon style).
  KS-08: pass (badges stacked by EndLabels; no text over text in the probe). KS-09: the boxes keep their size on a
  highlight (rows only change classes). KS-10: Keep leaves the kept row under the pointer (the grouped table does not
  reorder on Keep); focus restore unchanged. KS-11: the highlight set is ended by Esc / a second click as before; a split
  toggle replaces the highlighted keys (a highlighted "AK" does not match "AK:F": the rows then show no highlight, as for
  any broker no longer drawn). KS-12: no new html state or storage key. KS-13: FL51 computes loadersTable once (was twice);
  FL52 split computes 20 lines in 3 chunks; not measured against PAGE_PERFORMANCE budgets. KS-14: a seller without a buy
  has no line and "—"; both groups off say so. KS-21: legend/title say Split and a single group; FL52's wrong note fixed.
  KS-23: the split, shade and group rules have one home (`data/brokerAgg.ts`); FA6 (FEATURE-A) should use them (Needs
  from others). KS-24: every sided indicator checked (FA2). KS-29: the new FA2 test fails without the fix; the false pass
  of the view-move steps fixed. KS-18 / look-ahead gate: n/a (Terminal display only; calc/flow.ts and flowRegistry.json
  untouched, so neither the Backtest nor the Screener reads anything new).

## Proposed ERRORS entries (M880-M884)
- **M880 Loaders "Show Sellers" drew no cost lines (EXEC-FEATURE-ADD-17DEC FA2).** Symptom (the user 2026-12-17): with
  Show Sellers no line on the chart. Cause: the Terminal drew calc/flow.ts FL51's lines, the loaders' only
  (`calc/flow.ts:950`), and coloured loader rows only (`app/flowIndicators.ts:395` `load = j < nl`); audit U19 had made it
  a rule ("Sellers lists none"). Solution: FL51's lines from the box's rows, every row its cost line (`b19638724`).
  Class KS-24 (the box listed sellers, the draw path covered loaders). Lesson: a box that lists rows and a chart that
  draws "their" lines read one list. Status: fixed on the branch, tested by its author only.
- **M881 FL52's legend said "No value: nothing to measure here" where its lines had values.** Cause: the title-alone legend
  (user 2026-12-07) returns no value text, so the note ran and fell to its generic last line
  (`app/flowIndicators.ts` note). Solution: no note where a line has a value (`b19638724`, extended to FL51 in
  `36f10d195`). Class KS-21. Tested by its author only.
- **M882 The Loaders legend ran past the window once the sellers had lines (found by the KNOWN SLOP probe during the build,
  never deployed).** 6 values at Top 3 Both: the hovered row 147 px past 1152 px. Solution: FL51's legend title alone, as
  FL52's (`36f10d195`). Class KS-04. Lesson: a legend that names every line grows with the lines; a box that lists them
  takes that role.
- **M883 look_check11's view-move steps (EXEC-TERMINAL-INV-UI) passed without moving the view.** The wheel at the chart's
  middle scrolled the Loaders box. Solution: the wheel at a free point and a check that the view moved; the panel counts
  follow the rule (`caf23c729`). Class KS-29.
- **M884 `Indicators.values()` named slot b10 "b10" (regex `/^b\d$/`).** Solution `/^b\d+$/` (`b19638724`). Class KS-24.
  Tested by its author only (no checker reads b10 today).

KNOWN SLOP index rows to add (main agent): M880 KS-24; M881 KS-21; M882 KS-04; M883 KS-29; M884 KS-24.

## Proposed re-check ledger rows
- `feature/refine17-FA1` to_check: the legend pick icon on FL51/FL52 (24 px target, tooltip), the pick sets Loaders to the
  period, Buyers, Top 5, investor All, cost lines on, kept after a reload; FL52 counts from the picked date. Commits
  `b19638724`, `caf23c729`.
- `feature/refine17-FA3` to_check: Loaders row click highlights its line (Ctrl+click adds, Esc clears), the + adds to Broker
  Inventory, the hint in both boxes (inside, phrases whole). `b19638724`, `38a7e966a`.
- `feature/refine17-FA4` to_check: Net accum / Net dist hide their lines in the box and chart, grouped table, Flat rule,
  both off. `b19638724`.
- `feature/refine17-FA5` to_check: Split Dom / Foreign rows and lines, F + D = the broker, C20 shade and badge contrast,
  Keep/× on the broker. `b19638724`.
- `fix/refine17-M880` waiting (FA2 sellers' cost lines and the sided-indicator class check), `b19638724`.
- `fix/refine17-M881` waiting, `b19638724`, `36f10d195`. `fix/refine17-M882` waiting, `36f10d195`.
  `fix/refine17-M883` waiting, `caf23c729`. `fix/refine17-M884` waiting, `b19638724`.

## Needs from others
- FEATURE-A (FA6, the Broker inventory panel and window): C20 and the grouped Net accum / Net dist table are one rule;
  `data/brokerAgg.ts` now has `splitEntries`, `splitName`, `splitShade` (+ `contrast`, `SPLIT_INK`), `netGroup`,
  `netShown`, `netGroups`. If FA6 wrote its own, the main agent should make one of them call these (KS-23).
- `CHART_INTERACTIONS.md` C20's last sentence was changed here ("In the code for Broker Inventory · Price Chart ...; not yet in
  the Broker inventory panel and window (FA6)"); FEATURE-A will change the same sentence: merge both.
- REFINE-B also edits `app/indicators.ts`; my hunks: the icon constant (near BOXICON), `build()` legend buttons and the
  click handler, the narrow action list, `refreshMulti` (labels, colours, dashes, highlight), `EndLabels` (ink),
  `boxMetrics` rows, `setHL` loop, `pickInst` after `repickInst`, `values()` regex, and one line in `paintRow`.
- `data/flowMeaning.ts` (not mine): FL52's "Arti angka ini" with Split on reads "KK (Foreign) membeli bersih ... (investor
  type Foreign dan Domestic)": the broker's side and the list's union of types side by side (pre-existing for any mixed
  typed list, UD268). Suggest the `investor` slot read the line's own type for a typed entry.

## Open (decisions taken where the EXEC text did not settle them)
- O1: Loaders' legend is now its title alone (as FL52's, the user's 2026-12-07 rule and reason) to keep the hovered row
  in the window with the sellers' values. Alternative: keep the values and let the row clip them. Ask the user.
- O2: FA3 makes a click on a Loaders broker highlight its line (the user's words), so "add to Broker Inventory" (user
  2026-11-08) moved from the code to a small + after it. Alternative: drop it, or another gesture. Ask the user.
- O3: a line whose net is exactly 0 (no net trade since the start) is neither Net accum nor Net dist: listed under "Flat",
  shown only while both boxes are on.
- O4: the sellers' cost line is their average buy price (the box's Avg buy / Cost held column), the same figure as their
  row; a seller that bought nothing has no line.

## Commits (branch `refine17/feature-b`)
- `b19638724` EXEC-FEATURE-ADD-17DEC FA1-FA5: Loaders and Broker Inventory on the price chart
- `36f10d195` EXEC-FEATURE-ADD-17DEC FA2: Loaders' legend is its title alone, as FL52's
- `caf23c729` look_check11: EXEC-FEATURE-ADD-17DEC FA1-FA5 steps; the view-move steps move the view
- `38a7e966a` Terminal CSS: one set of box row states for the Broker Inventory and Loaders tables (EXEC-FEATURE-ADD-17DEC FA3)
- this report (the last commit)
