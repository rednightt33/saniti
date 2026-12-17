# FOLLOW-T report: UD424 B, UD427 A, UD428 B in the Terminal (branch `refine17/follow-t`)

Builder FOLLOW-T, 2026-12-17. The user's words (2026-12-17), the table answering UD421-UD432: "UD424 B, ... UD427 A,
UD428 B, ..." then "jalankan ini dulu". Base `a9e9a8236` (branch `claude/peaceful-allen-ntlwnr`). Nothing pushed, deployed or
written to a database; no market data in Git (the BBRI export in the scratchpad was only read by the browser checks; its
screenshots are listed, not committed).

## UD424 B: the settings of charts 2-4 per workspace tab (done)

- What was there (verified on `a9e9a8236`): RF19 made the arrangement (`ml.grid`) each workspace tab's own
  (`grid/syncState.ts` readGrid/writeGrid, `coordinator.ts:51-52,64`), but charts 2-4 stored their settings under
  `mc.<k>.` for every tab: `grid/cell.ts:13-14` (`CELL_SPACE = 'mc.'`, `cellSpace(k)` with no tab), `cell.ts:23`
  (`setStoreSpace(cellSpace(CELL))`), and the grid read and wrote the same space in `coordinator.ts:85` (tfOf), `:138`
  (frameSrc), `:489` (cellGet, what a saved layout holds) and `:508-509` (layoutOpen). Reproduced on the base build
  (`multichart_sync_check.mjs` path 7 on it): two tabs, chart 2 set to D in tab 1 and 1H in tab 2, both reload on 1H (the
  last tab to write won). This was the open part of M860/RF19 that `refine-b.md` named ("the settings of charts 2-4 ... are
  still shared"). Class KS-24 (a state made per tab on one path, `ml.grid`, its sibling left shared).
- Built:
  - `grid/syncState.ts`: `cellSpace(k, tab)` (`mc.<tab>.<k>.` in a workspace tab, `mc.<k>.` with the Terminal alone or a tab
    id not in the shell's form), `tabSpace`, `STARTED`, `seedPlan` (the migration, pure), `droppedTabs`.
  - `grid/cell.ts`: `cellTab()` (the Terminal page's frame `data-tab`, the same element `coordinator.ts` reads),
    `seedCell`, `dropTabSpaces`; `cellBoot` seeds, then `setStoreSpace(cellSpace(CELL, tab))`.
  - `grid/coordinator.ts`: one accessor `space(k)` (seeds once per page, then the tab's prefix) for tfOf, frameSrc, the
    layout's snapshot (cellGet) and layoutOpen; `keep()` drops the chart spaces of the tabs `writeGrid` let go.
  - The migration: the first time a tab reads chart k's space it copies every setting of the shared `mc.<k>.` under its
    own prefix (a setting the tab already holds wins) and writes the mark `mc.<tab>.<k>.started`. The mark stops a second
    copy, so a saved layout that reset a setting to its default (applyState removes the key) is not refilled from the
    shared space after the reload. The shared space is never changed by a tab; the Terminal opened alone keeps reading and
    writing it, as before.
  - Housekeeping: a tab's chart spaces go when `ml.grid` lets the tab go (its 8 tabs written last, RF19's `TABS_KEPT`), so
    closed tabs do not fill the browser's storage. The sign-out and the "principal has no grid" clean-up remove every key
    under `mc.` as before (the tab spaces included).
  - Storage registry: no new key (the `mc.` prefix entry covers `mc.<tab>.<k>.`); its `what` text says so;
    `node shared/build-shell.mjs` run, `static/edge-session.js` rebuilt; `tests/test_storage_registry.py` DYNAMIC:
    `cell.ts` `cellKey`, `coordinator.ts` `space(k` (replacing `cellSpace(k`).
  - Saved layouts: a layout saved in a tab holds that tab's charts 2-4; opened in a tab, it writes them into that tab's
    space. Checked in the browser (path 7, below) and by the existing layout paths (multichart_sync_check path 3,
    multichart_check).
- Tests:
  - `tests/data/multichart_sync.test.ts`: 7 new (the key of chart k, the migration once and only once, own settings win,
    another tab's space never copied, two tabs with different chart 2 settings in a stand-in storage, a layout opened in a
    tab not refilled from the shared space, the spaces dropped with ml.grid's entry, storage off). Red on the base source
    (7 of 7), green now.
  - `verification/terminal_api/terminal_look/multichart_sync_check.mjs` path 7 (4 items, two workspace frames with
    `data-tab` as REFINE-B's path 5): both tabs start on what the user had in `mc.1.` (moved over, the shared kept); chart 2
    set to D in tab 1 and 1H in tab 2 keeps its own after both reload, the shared still W; the Terminal opened alone shows
    the shared W; a layout saved in tab 1 opens in tab 2 with tab 1's chart 2 (D), tab 1 and the shared space unchanged.
    On the base build 3 of 4 items red; now `PASS (14 items)` with RF19's 10.
  - `multichart_check.mjs` PASS, `multichart_rights_check.mjs` PASS (the grid, its layouts and the rights clean-up).

## UD427 A: a C20 badge's text white or the ink by contrast (done; one palette colour asked)

- What was there (verified): the price chart's axis badges and code tags (`app/indicators.ts:1247`, `:1266`, EndLabels of
  FL23, FL51, FL52) drew white text on every Foreign or Both badge and the ink only on a Domestic shade (`pt.o.dom`); the
  window (`app/invWindow.ts:253`) asked for the same (`dm ? INK : '#fff'`). White reads 2.03:1 on #f5a623, 3.07:1 on
  #12a594, 3.68:1 on #0891b2, 2.94:1 on #ca8a04, 3.09:1 on the Loaders' #65a30d.
- Built: one rule, `data/brokerAgg.ts` `badgeInk(fill)`: white or `SPLIT_INK` (#171717), whichever has the higher WCAG
  contrast with the fill (no colour lets both reach 4.5:1, so this is "the one that reads 4.5:1 or more" wherever either
  does); a fill that is not #rgb/#rrggbb keeps white. Used by EndLabels' axis badges and its code tags (a faded tag fades a
  dark code, as the Domestic one did) and the window's end badges. Every Domestic shade (splitShade) takes the ink, as
  before.
- **Found while building, fixed (proposed M890):** in the window the text's colour never applied. `styles/invWindow.css:37`
  `.iw-svg text{...;fill:var(--text-3)}` beats an svg `fill` attribute, so every end badge was drawn grey #8f8f8f
  (1.05:1 on #12a594 to 2.36:1 on #57534e) on the base build as well (computed fill read in the browser on both builds);
  FEATURE-A's look check, and this builder's first version, read the attribute. Now the colour is an inline style
  (`style="fill:..."`), and the window has no `<text>` or `<tspan>` with a fill attribute (unit test). Siblings searched:
  no other Terminal svg text sets a fill attribute under a stylesheet rule; Sector (`cards/rot.ts:249` `.tw`) and the
  Backtest (`lanes.ts:115`, `results/svg.ts:51`) set fill attributes but no rule of theirs sets `fill` on those texts.
- The palettes (every colour of `INV_PALETTE` and `LOADER_COLORS`, unit test): 24 of 25 read 4.5:1 or more with the chosen
  text. **#d6409f (the fifth Broker Inventory colour) reaches 4.5:1 with neither: white 4.12:1, the ink 4.35:1**; it takes
  the ink (the better one). Asked below (Open 1); the test lists it by name with its 4.35, and fails if the palette changes
  so it is no longer below.
- Tests:
  - `tests/data/feature_add_17dec.test.ts`: 5 new (every palette colour and its 4.5:1 but the one asked; light colours the
    ink, dark white; every Domestic shade the ink against every palette as the chart's other colours; a non-hex fill
    white; one rule: EndLabels calls `badgeInk` twice and no side picks the text, the window's badge text an inline style
    of `badgeInk` and no fill attribute on any window text). Red on the base source (5 of 5).
  - `look_check11.mjs`: FA5 block, a new check read from the pixels (`badgeTones`: a badge is a run of 9 or more pixel rows
    of its fill and its half-filled columns, so a line of the same colour is not counted; its text is the pixels lighter or
    darker than the fill, and the white text must reach a pixel of luminance 200 or more, the ink one of 90 or less, which a
    grey text cannot): with Split Dom / Foreign on, every one of the 12 line colours on the price axis and in the pane reads
    its ideal text (the ink's darkest pixel 22-23, white's lightest 255). FA6 block: each end badge's computed text fill is
    its fill's ideal ink (4.5:1 or more but #d6409f), a line turned Domestic ends in a shade with the ink, and the same in
    the pixels inside each badge's rect (`boxTones`). Red on the base build (the price chart's white text on #f5a623,
    #12a594, #d6409f and the shades; in the window every badge grey: its darkest or lightest pixel 143).

## UD428 B: the window's EDGE algo picks added as Both (done)

- What was there: `data/invWindow.ts` `nextMembers` added each Follower or Absorber on its own side (`{ b, s:m.side }`),
  a broker counted as drawn only on that side; the menu said "each on its own side".
- Built: each member is added as one Both line (`s:'B'`), tagged Follower or Absorber; a broker drawn on any side counts as
  drawn (as the rule's picks, `nextRulePicks`); a broker that is a member on both sides is added once, at its stronger
  place. Menu words: "Three members whose buying moves with the price, each added as Both", "... who buy into falls, each
  added as Both"; the note "Followers and Absorbers add their members on Both too, named." (both shorter than before).
  `EDGE_ALGO.md` describes the algorithm, not the window, so it is unchanged.
- Tests: `tests/data/inv_window.test.ts` (the Followers/Absorbers test rewritten, one new: any side counts as drawn, a
  member on both sides once, a second click adds the next ones, never a broker again); red on the base source (2 of 2).
  `look_check11.mjs` a lab-only block (the lab build with stand-in EDGE algo parts in DATA, else it says why it did not
  run): run on the lab build with FEATURE-A's made-up data (`fa/data`): Followers RX, KZ, PD and Absorbers MG, YU, AK added
  as Both, tagged, no broker twice, the menu's words: PASS; on the base lab build: FAIL (each on its side, the old words).

## Also: the checks that read the old window (done)

- `verification/terminal_api/popout_live_check.py:110-129` read the old window (its investor select, `.pw-svg`,
  `.pw-pane`, `.pw-at`) and the panel's `.rp-invdate`: now the FA6 window (`.iw-svg`, its Board select, the lines as
  `.iw-chip` keys, the `.iw-t` rows, the lower pane `.iw-pane[data-p="2"]`, the tooltip's date `.iw-tip .iw-tip-h b`) and
  the panel's hover layer (`g.axh` of `shared/chart-zoom.ts`, its x chip the date). A note says the window's Net is over its
  own view (UD429 A), so it differs from the panel's chips unless the views agree. The same mechanism in two more live
  checks: `panels_live_check.py:165-170` and `bs_side_live_check.py:123` read `.inv-xh` and `.rp-invdate`, gone since the
  panel's crosshair became the shared hover layer; both now read `g.axh`. Every new selector was evaluated on
  `terminal_look/serve.mjs`'s stand-in (lines `YU,BB,AZ,ZP,DX`, 5 table rows, window tooltip "15 Sep 26" with the panel's
  "15 Sep 2026"); the live checks themselves need the deployed terminal-api and were not run.
- `verification/terminal_api/assets_check/inv_hover.mjs`: read `.inv-xh`, `.rp-invdate` and `.pw-chart`; and its stand-in
  `assets_check/mock_server.py` no longer starts a session (Python 3.12+ refuses its float `randint(1e6, 9e6)`; its
  answers predate the current terminal-api). It now runs on `terminal_look/serve.mjs` (`node inv_hover.mjs OUT DATA`), checks
  the panel (crosshair and date under the pointer, the main chart's readout follows, gone after leaving) and the window
  (crosshair, tooltip date, the main chart follows), and exits 1 on a failed item: PASS. `mock_server.py` is left as it is
  (Open 5).

## Tests run (all on the final branch unless said)

- `npx vitest run` (apps/edge-bff/terminal): 100 files, 1794 tests passed.
- `npx vitest run tests/data/{inv_window,feature_add_17dec,multichart_sync}.test.ts` on the base source with the new tests:
  14 failed, 54 passed (every new test red before); after the M890 change `feature_add_17dec` again 5 of its 5 new red on
  the base.
- `python3 -m pytest -q tests/test_storage_registry.py` (apps/edge-bff): 9 passed.
- `npx tsc --noEmit`, `npm run build` (public and lab): pass.
- `node verification/terminal_api/terminal_look/look_check11.mjs OUT DATA` (DATA the BBRI export): PASS on the final build (the run before the M890 fix and the
  stronger window check failed only that check: the badges' grey text it now catches).
- `multichart_sync_check.mjs`: PASS (14 items). `multichart_check.mjs`: PASS. `multichart_rights_check.mjs`: PASS.
- `look_check11` UD428 block on the lab build with made-up data: PASS (base lab build: FAIL).
- `inv_hover.mjs OUT DATA`: PASS.
- `git diff --check a9e9a8236 HEAD`: clean.

Screenshots (scratchpad, not committed; the BBRI ones hold market data): `/tmp/claude-0/s/171970430511/scratchpad/follow-t/look11d/look11_ud427_window_d1440.png`,
`/tmp/claude-0/s/171970430511/scratchpad/follow-t/look11d/look11_fa5_split.png`,
`/tmp/claude-0/s/171970430511/scratchpad/follow-t/probe_win_1152.png` and its zoomed badges `/tmp/claude-0/s/171970430511/scratchpad/follow-t/badges_zoom.png` (the grey text of M890, before the fix),
`/tmp/claude-0/s/171970430511/scratchpad/follow-t/mcs2/tabs_chart2.png`,
`/tmp/claude-0/s/171970430511/scratchpad/follow-t/ud428out/look11_ud428_edge_pick.png` (made-up data).

## KNOWN SLOP checklist (lines that apply)

- 0 probe: `measure()` of `docs/known-slop/probe` on the window at 1440 and 1152 (as opened, a line turned Domestic, the
  EDGE pick menu open; the panel opened by storage, which the CLI probe cannot do): 0 fail; 2 `look` rows KS-02
  "blank right of controls" on the chips row (412 and 427 px): the FA6 chips row as built, its width the number of lines;
  not changed by this work.
- KS-37 Inter: no new text element; look_check11's Inter checks pass.
- KS-01 / KS-36: the only new words (the EDGE pick menu) are shorter than before; the lab check reads them whole.
- KS-06 (text 4.5:1): pass but one colour asked (#d6409f, 4.35:1; Open 1); M890 found and fixed (grey text).
- KS-08: the badges keep their place and stacking (unchanged); look_check11 FA5/FA6 pass.
- KS-11 / KS-24: UD424 every path that reads or writes a chart's settings (the frame's store, frameSrc, tfOf, a layout
  saved and opened, the rights clean-up, the Terminal alone) goes through one accessor; UD427 every badge kind (axis
  badges, pane tags, the window) through one rule; M890's mechanism searched in every page (above).
- KS-12: no new key; the `mc.` prefix entry's text updated, the shell copy rebuilt, the registry test passes; a sign-out
  clears the tab spaces (the `user` prefix).
- KS-23: `badgeInk` the one home of the badge text; `seedPlan`/`cellSpace` the one home of the key mapping.
- KS-29: every new test and check was run red on the base (source or build) and green now; look_check11's window check now
  reads the computed fill and the pixels (an attribute check had passed over M890).
- KS-30: comments at the changed lines say what the code does; `CHART_INTERACTIONS.md` C20 needs the wording below (the
  main agent's file).
- KS-31: nothing built beyond the three decisions and the checks; the open points are asked below.
- Not applicable: KS-13/14/15/16/17/18/19/20/21/22/25/26/27/28/32/33 (no new figure, data, service or access path).

## Proposed ERRORS entries (range M890-M894)

**M890. Broker inventory window: every line's end badge drew its text grey (#8f8f8f, 1.05:1 to 2.36:1 on the palette).**
- Symptom: the window's end badges (C20) read grey on every colour (1.05:1 on #12a594, 1.41:1 on #0070f3, 1.60:1 on
  #f5a623), whatever the code asked (white, or the ink on a Domestic shade). Found by FOLLOW-T (its probe screenshot,
  2026-12-17), on the base build too.
- Verified cause: `apps/edge-bff/terminal/src/styles/invWindow.css:37` `.iw-svg text{font:10.5px var(--sans);fill:var(--text-3)}`
  is an author rule; an svg `fill` presentation attribute (`app/invWindow.ts:253` on `a9e9a8236`, `fill="${dm ? INK : '#fff'}"`)
  has no specificity and loses to it. The look check (FA6) read the attribute, not the computed or drawn colour.
- Solution: the badge text's colour as an inline style (`style="fill:${badgeInk(...)}"`, commit 23baf5cfe); a unit test that
  no window `<text>`/`<tspan>` carries a fill attribute; look_check11 reads the computed fill and the pixels.
- Lesson: a colour is checked as drawn (computed style or pixels), never from the attribute written; an svg presentation
  attribute loses to any stylesheet rule on the same property. Known slop: KS-06 (contrast) and KS-29 (a check that read
  the attribute); proposed checklist wording for KS-29: "a colour, size or visibility is read as computed or from the
  pixels, never from the attribute or style the code wrote".
- Status: fixed on `refine17/follow-t`, not deployed; tested by its author only.

**M891. C20 badges: white text on the light palette colours (2.03:1 on #f5a623) on the price chart and in the window.**
- Symptom: a Foreign or Both line's badge had white text on any colour: 2.03:1 on #f5a623, 3.07:1 on #12a594, 3.68:1 on
  #0891b2, 2.94:1 on #ca8a04, 3.09:1 on #65a30d (Loaders). Found by FEATURE-A (FA6 Open), asked as UD427.
- Verified cause: `app/indicators.ts:1247` and `:1266` (EndLabels) and `app/invWindow.ts:253` chose the text by the line's
  side (`pt.o.dom`, `l.s === 'D'`), not by the fill.
- Solution: UD427 A (the user 2026-12-17): `data/brokerAgg.ts` `badgeInk`, the higher-contrast of white and the ink, at
  every C20 badge (commit b981484c9, with M890's). Open part: #d6409f reaches 4.35:1 at best (Open 1).
- Status: fixed on `refine17/follow-t`, not deployed; tested by its author only.

**M892. Checks that still read the replaced Broker inventory window and panel crosshair.**
- Symptom: `popout_live_check.py:110-129` waited for `.pw-svg` and selected the old investor select (it would stop there);
  `panels_live_check.py:165-170` and `bs_side_live_check.py:123` recorded `null` for `.inv-xh`/`.rp-invdate`;
  `inv_hover.mjs` read `.inv-xh`, `.rp-invdate`, `.pw-chart` and its stand-in `mock_server.py` no longer starts on Python
  3.12+. Named by FEATURE-A (Needs 4); the other two found by FOLLOW-T searching the same classes.
- Cause: the window (FA6) and the panel's crosshair (the shared hover layer) were replaced without these checks.
- Solution: moved to the current DOM (commit f6f540d06); inv_hover on `serve.mjs` with a verdict.
- Lesson (KS-24/KS-30): a DOM rewrite searches every check and verification script for its old classes.
- Status: done on `refine17/follow-t`; the live checks not run (they need the deployed terminal-api).

(M893, M894 unused.)

## Proposed re-check ledger rows

- `feature/refine17-UD424` to_check, fix_commits `0cee09f62`: check charts 2-4 per workspace tab: two tabs hold different
  chart 2-4 settings (indicators, chart type, timeframe with Interval off) after reloads; a user's earlier `mc.<k>.`
  settings appear in every tab once and are never lost; the Terminal alone keeps the shared ones; a layout saved in one tab
  opens in another with its charts' settings, the first tab unchanged; a layout that resets a setting is not refilled;
  closing tabs does not grow the storage past the 8 kept; sign-out leaves no `mc.` key.
- `feature/refine17-UD428` to_check, fix_commits `62eec6b15`: in the lab window, "+ EDGE pick" Followers / Absorbers add
  members as Both lines (tagged), a broker drawn on any side is not added again, a member on both sides once.
- `fix/refine17-M891` waiting, fix_commits `b981484c9`, `23baf5cfe`: where it runs: Terminal (beta and live when deployed);
  how tested: unit tests and look_check11 pixels by its author; finding: the M891 symptom.
- `fix/refine17-M890` waiting, fix_commits `23baf5cfe`: finding: the M890 symptom (read the drawn colour).
- `fix/refine17-M892` waiting, fix_commits `f6f540d06`: finding: the M892 symptom (run each check on a beta session).

## Proposed wording for CHART_INTERACTIONS.md C20 (the main agent's file)

Replace "its end badge is filled with that colour, white text;" and "its badge is filled with that lighter shade, dark text
(contrast at least 4.5:1, design system decision 12)" and the closing "Open (asked ...)" sentence with:

> ... the Foreign (or Both) line is solid in the broker's own colour and its end badge is filled with that colour; the
> Domestic line is dashed in a lighter shade of the same colour and its badge is filled with that lighter shade. A badge's
> text is white or dark (the ink, #171717), whichever reads the higher contrast on its fill (UD427 A, the user 2026-12-17:
> dark text on the light palette colours, white on the dark ones; at least 4.5:1, design system decision 12, wherever
> either can: of the palettes only #d6409f reaches neither, the ink 4.35:1, asked); a Domestic shade always takes the ink.
> The rule's one home is `terminal/src/data/brokerAgg.ts` `badgeInk`, read by `app/indicators.ts` (EndLabels: the axis
> badges and the code tags of FL23, FL51, FL52) and `app/invWindow.ts` (the window's end badges, an inline style: a fill
> attribute loses to the window's `.iw-svg text` rule, ERRORS M890). Checked as drawn: look_check11 FA5 and FA6 (pixels).

## Needs from others

- Main agent: `CHART_INTERACTIONS.md` C20 (wording above); the ERRORS entries, ledger rows and RECHECK.md; the KNOWN SLOP
  index rows for M890 (KS-06, KS-29) and M892 (KS-24, KS-30); `EXEC.md` UD424/UD427/UD428 results and M860's open part
  (RF19, refine-b "Open") closed by UD424 B.
- Main agent (KS-30, not built here, outside the three items): dead CSS left by the old window and panel in
  `apps/edge-bff/terminal/src/styles/terminal.css` (`.rp-invdate` :960, `.pw-at` :1039, `.pw-chart` :1041-1045,
  `.pw-pane` :2255-2257, `.pw-svg text` :1069 if no window uses `.pw-svg` any more): no code reads these classes.

## Open (questions for the user, with context)

1. **The pink line colour's badge text (UD427).** The Broker inventory lines take ten colours; the fifth is pink #d6409f.
   With your choice A the text of each line's end badge is dark on the light colours and white on the dark ones. On this
   pink neither reaches the 4.5:1 the design system asks: white reads 4.12:1, the dark text 4.35:1 (built: dark text, the
   better one). Options: A keep the pink with dark text (4.35:1, as built); B a 5 % darker pink #cb3d97 (white text 4.51:1;
   the line looks almost the same); C a 3 % lighter pink #d746a2 (dark text 4.51:1); D black text #000 on that colour only
   (5.09:1, a colour the Terminal does not use for text elsewhere). B or C change the fifth colour on every Broker
   Inventory chart, panel and window.
2. **Chart 1's settings stay shared by every workspace tab (UD424).** Charts 2-4 are now each tab's own, but chart 1 (the
   main chart: its indicators, chart type, timeframe) is the Terminal's own setting as before, so a change to chart 1 in
   one tab shows in every other tab's chart 1 after its next load. Options: A as now (only charts 2-4 per tab, your
   choice B); B chart 1 per tab too (a bigger change: chart 1's settings are also the account's synced preferences).
3. **A duplicated workspace tab (UD424).** "Duplicate" in the tab menu opens a new tab; its charts 2-4 start from the shared
   settings (what the Terminal alone has), not from the tab it copies. Options: A as now; B the copy starts from the copied
   tab's charts 2-4 (the shell would tell the Terminal which tab it came from).
4. **Two browser windows of EDGE (UD424, inherited from RF19).** A tab's id is only unique in one browser window: two
   windows can both have a tab "t1", and then share that tab's arrangement and charts 2-4. No change made; asked only
   whether it matters to you.
5. **`assets_check/mock_server.py`** (an older stand-in of terminal-api) does not start on current Python; nothing uses it
   now that `inv_hover.mjs` runs on the look checks' stand-in. Retire it, or keep it for the other `assets_check` scripts
   (they were not run here)?

## Branch and commits (`refine17/follow-t`)

- `b981484c9` UD427 A: a C20 badge's text white or the ink by contrast (FA5 price chart, FA6 window)
- `62eec6b15` UD428 B: the window's EDGE algo Followers and Absorbers added as Both
- `0cee09f62` UD424 B: the settings of charts 2-4 per workspace tab, the stored keys moved over
- `14f6edf29` look_check11: UD427 A badge text measured (price chart and window), UD428 B EDGE pick in the window
- `f6f540d06` Checks that read the old Broker inventory window and panel crosshair moved to the current DOM
- `23baf5cfe` ERRORS M890 (proposed): the window's end badges drew their text grey whatever was asked
- `04275ce42` look_check11: badge text read as drawn (computed fill, pixels inside each window badge, text extremes)
- this report (the last commit)
