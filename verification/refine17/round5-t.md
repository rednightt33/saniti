# ROUND5-T report: RF35, RF38, RF34, UD491 B, UD496 B, M964, M965 (branch `refine17/round5-t`)

Builder ROUND5-T, 2026-12-19. The user's answers and reports of 2026-12-19 (EXEC-REFINE-17DEC; UD487 now C, UD491 B, UD496 B
with the pin). Base `6580fdc07`. Nothing pushed, deployed or written to a database; no market data in Git (the BBRI export in
the scratchpad was read by the browser checks only; screenshots listed, not committed). Files touched: `apps/edge-bff/terminal/**`,
`verification/terminal_api/terminal_look/**` (rail_check itself unchanged), one STORAGE entry in
`apps/edge-bff/shared/edge-session.ts` with the rebuilt `static/edge-session.js`, and this report. "Verified" means read in the
code and measured in the browser on the base build (a copy of `6580fdc07`'s build) and on this branch's build.

## Summary

| Item | State | Commits |
|---|---|---|
| T1 RF35: floating surfaces step aside for a pick on the chart | done | `4328dbc3c`, `ff8485348` (the drawer) |
| T2 RF38: a picked broker is locked in Broker inventory | done | `ff8485348` |
| T3 RF34 (UD487 C): the Broker inventory window starts at the first close | done | `523b37735` |
| T4 UD491 B: the Terminal's own Statistics opener | done | `9c477e38c` |
| T5 UD496 B + pin: the Flow Timeline's fold at 700 px, its pin | done | `8f3d58f15` |
| T6 M964: Search markets' icon in its box's middle | done | `078e776d9` |
| T7 M965: the two failing checks | done (one page regression fixed, one check corrected) | `434b0e3a9` |
| Tests (unit + look_check11 round 5) | done | `b874b799b` |

## T1. RF35 (done; proposed ERRORS M976)

- **Root cause (verified).** `app/rangeSelect.ts:25-104` owned the pick (layer, band, Esc, Cancel, `cancelled`) but not what
  covers the chart; each caller decided: `app/popout.ts:98-107` (`wirePeriod`, every pop-out window) called
  `ctx.selectRangeOnChart(set)` and its window stayed over the chart; `app/indicators.ts:2175-2181` hid its own dialog and
  brought it back; `app/broker.ts:238` (Alt+B) closed the calendar; `broker.ts:460`, `indicators.ts:1355`, `:1586` did nothing.
  Measured on the base build: the Top brokers window over the chart stays drawn and takes the press of the pick
  (`"win":{"aside":false,"vis":"visible","covers":true}`), Alt+B under the Broker summary window sets no period (the drag
  lands on the window, `"panel":false`), and the drawer at 1024 px is closed by the first press on the chart
  (`"after":{"open":false}`). Class: a mode that needs the chart free whose stepping aside is left to each caller (KS-24,
  KS-23).
- **Built: one rule at the picker, the surfaces named by their constructors.** `src/ui/aside.ts`: a floating surface's
  constructor calls `markFloating(el, box?)` (`data-float`; `box` names the child that is drawn over the page, for a host that
  covers it). Marked: a pop-out window and the page's dim under it (`ui/floatwin.ts`), a floating dialog (`ui/floatDialog.ts`,
  its `.idlg`), the range calendar (`ui/calendar.ts`), the right panel (`app/broker.ts`; it overlaps the chart only as the
  drawer, 1100 px and below), an indicator's box (`app/indicators.ts` `.ind-box`, decided: it stands over the chart's newest
  candles, where a period is usually picked). `selectRangeOnChart` steps aside, for the pick's life, every marked surface that
  overlaps the chart's box by more than 1 px (`data-aside`: `visibility:hidden; pointer-events:none`, terminal.css), and brings
  back exactly those when the pick ends (done, Esc, Cancel, a cancelled pointer, another pick); the focus goes back to the
  control that started it (the calendar's "Select on chart" hands the focus to its anchor first; a control drawn again by the
  result is found by its tag, data attributes and name in the same surface; a result that placed the focus itself keeps it).
  Esc is the pick's alone (window, capture, `stopImmediatePropagation`), so a stepped-aside dialog, the lock and the drawer do
  not also take it. A stepped-aside surface's own outside rule waits (floatDialog, the calendar, the drawer: the press on the
  chart is the pick's). The date field's own hiding (`indicators.ts:2175`) is gone: one way. The picker names no surface
  (a unit test reads its source).
- **Multi-chart grid.** Each chart frame runs its own picker on its own document, so a pick on chart 2 steps aside chart 2's
  dialog and works on chart 2's chart; chart 1 never enters it (measured). The grid's pointer routing
  (`grid/coordinator.ts` FLOATING) skips a stepped-aside dialog or calendar.
- Files: `src/ui/aside.ts` (new), `src/app/rangeSelect.ts`, `src/ui/calendar.ts`, `src/ui/floatwin.ts`, `src/ui/floatDialog.ts`,
  `src/app/broker.ts`, `src/app/indicators.ts`, `src/app/grid/coordinator.ts`, `src/styles/terminal.css`.

## T2. RF38 (done)

- **Read (verified).** `app/broker.ts:211-215` `brokerShared.pick` added the broker and set `RS.broker`; the highlight lock
  (`app/invSpot.ts`, RF11) was set only by a click on a chip, row or line of Broker inventory.
- **Built.** `invSpot.ts` `lockOnly(key)`: the only locked key; a second pick of the same broker keeps it (never releases, unlike
  a chip's click). `pick` calls it, so every pick path highlights the broker in the panel's section and its window (one lock):
  the panel's sections (`broker.ts:915`), the pop-out windows (`popout.ts:112`), a legend box's broker (`indicators.ts:1340`),
  Inst vs Retail (`instRetail.ts:479`). The price chart's own Broker Inventory box keeps its own highlight (UD405 "6 B").
  The panel's section is neither opened nor scrolled.
- **Undo, decided:** undo of a pick that added the broker gives back the list and the lock as they were before the click
  (`lockSet`), redo adds and locks it again; the pick is one action, so its undo leaves no lock on a broker the undo took off.
  A pick of a broker already on the list moves only the highlight, as a click on its chip does, and like that click is not a
  step of the undo timeline.
- Files: `src/app/invSpot.ts`, `src/app/broker.ts`.

## T3. RF34, UD487 C (done)

- **Read (verified).** `app/invWindow.ts:148` `home()` returned `x0:0` whatever `prices.first` (`data/invWindow.ts:51-61`).
- **Built.** `data/invWindow.ts` `homeSpan(N, first, badgeW, plotW)`: the default view and Reset zoom start at the first broker
  session with a daily close (from the data; no year in code), the whole range when there is no close at all or it is there
  from the first session; the room after the last session is computed over the sessions shown. A zoom out or a move left still
  reaches the first broker session (`limits` keeps 0). The note: "Broker data from <day>, before the first close: zoom out or
  move left to see it" only while older sessions exist and are out of view; "The close starts <day>" once they are in view;
  "Reset zoom shows every session from the first close (<day>)" while zoomed. The lines add up from the first session drawn
  and the table's View follows (unchanged mechanisms).
- **The class in the Terminal (read):** the Inst vs Retail window draws only the main chart's sessions (`instRetail.ts:327`,
  `idx` from the chart's dates, each with its candle), so it has no session without a close; the Foreign × Domestic window is a
  map, no price; the Flow Timeline follows the main chart's dates. No other Terminal window draws a price beside broker
  figures from the broker dates.
- Files: `src/data/invWindow.ts`, `src/app/invWindow.ts`.

## T4. UD491 B (done)

- Inside EDGE (`html.edge-rail`) the toolbar shows a small Statistics opener (`#statsOpen`, `.tool-btn`, the Terminal's own panel
  icon) in its left corner, centred over the drawing tools' column: at 5.5 px from the left and 8 px from the top (clear of
  the reveal band, the left and top 4 px), above the drawing tools, left of the left axis and of the symbol pill (the toolbar's
  padding is at least 44 px inside EDGE). It clicks the panel's own buttons (a lock or Full screen's hold sees the same click)
  and shows the panel's state (pressed with the selected fill, "Close Statistics" / "Open Statistics"), read from the
  workspace's class whoever set it (this panel, the first paint's fold); EDGE's own button follows through `tellEdge`, as for
  any change. Outside EDGE it is not shown (the Terminal's folded rail is).
- Files: `index.html`, `src/app/stats.ts`, `src/styles/terminal.css`; look_check11 "UD491 B".

## T5. UD496 B + pin (done)

- **The constant:** `flow.ts:760` `innerHeight < 650`, now `data/flowFold.ts` `FOLD_BELOW = 700` with `startsFolded()`.
- **The pin** beside the Flow Timeline's title (the fold button's look, pressed with the selected fill, its tooltip "Pin open:
  keep the Flow Timeline from folding by itself on a short screen" / "Pinned open: ... (click to unpin)"). Pinned, the rule
  never folds it; pinning while the rule folded it opens it; the user's own fold still works and is kept
  (`ml.flow.collapsed` is not written by the pin). Full screen's hold still folds it (Full screen is the user's own action).
- **Where the pin is kept, decided:** per browser, `ml.flow.pin` (STORAGE `kind:'browser'`, `app/layouts.ts` NOT_LAYOUT): it says
  "this screen is short, keep the panel open anyway", a fact of the screen like the panels' widths, not of the chart a layout
  holds; a large screen and a laptop may differ.
- Files: `src/data/flowFold.ts` (new), `src/app/flow.ts`, `src/app/layouts.ts`, `index.html`, `src/styles/terminal.css`,
  `shared/edge-session.ts` + `static/edge-session.js`.

## T6. M964 (done)

- **Root cause (verified):** `terminal.css:631` `.mk-search` `padding:0 8px 0 10px; gap:8px`: squeezed to 40 px the hidden name
  (0 px wide) kept its 8 px gap, so the icon sat 2.85 px left of the middle (base build, 1152 / 1280 px with the right panel
  open).
- **Fix:** the box is a size container; under a 52 px content box (a 72 px box) its name and key hint are not drawn and the icon
  is centred, moved by half the paddings' difference (`--mk-pl`, `--mk-pr`). At 900 px and below the toolbar scrolls and the box
  takes its content's width, so it is no container there. Measured: dx 0, dy 0.15 at 1152 and 1280 px; at 1440 its name shows.
- Files: `src/styles/terminal.css`; look_check11 "M964" (the probe's measure: the drawn shapes' box against the box).

## T7. M965 (done: one page regression, one check that no longer matched)

- **rail_check M845: the page regressed** (proposed ERRORS M977). The failing part was the series field: `"out":"Level ·
  Institutional vs Retail Net (Regular, 20D)"` where the check holds "Level". `alertModel.ts` `outputLabel` is unchanged since
  M845's fix (`f98e69cf0`); UD457 (`eec504785`, 2026-12-18) made an output's title name only its own settings
  (`flowIndicators.ts:947`, the Change line's "change vs 1D ago" only while that line is drawn), so FL34's title holds more
  than its Level output's and `outputLabel` fell through to "label · title". The unit test still held the old title shape
  (`alertChoices.test.ts:16`). Fix: `outputLabel` names what the output's settings add to the indicator's (none: its name
  alone). rail_check now 40 PASS, 0 FAIL (base 39 PASS, 1 FAIL).
- **flupdate_check M761 (phone): the check no longer matched the page** (proposed ERRORS M978). Measured on the base build at
  390 × 664: the Flow panel is 479-664, its head 480-677 once Reset shows (a third row of choices), Reset 639-667: 3 px under
  the screen's foot, its middle tapped (`"in":false,"hits":true`). Order of commits: M761's fix `e5ddf77f1`, then R20
  `6d1ed6e05` (the Flow Timeline scrolls inside itself on a phone, its head scrolling away: `terminal.css:1902`
  `overflow-y:auto`), then RF21 `595b73b80` (the stacked head, `fh-three`). M761's finding was a control past the screen's side
  in a head nothing could scroll; now Reset is within the width and the panel scrolls. The check reads that: within the width,
  and, its panel scrolled to it (3 px), whole on the screen and tapped, the page not scrolled. flupdate_check PASS.
- Files: `src/app/alertModel.ts`, `tests/alertChoices.test.ts`, `verification/terminal_api/terminal_look/flupdate_check.mjs`.

## Tests run

- `npx vitest run` (apps/edge-bff/terminal): 110 files, **1923 passed** (new `tests/data/refine17_round5.test.ts` 21 tests;
  `alertChoices.test.ts` 12).
- `npm run build`: ok (tsc, public and lab builds).
- `node verification/terminal_api/terminal_look/look_check11.mjs OUT /tmp/.../look`: **PASS** (full, 9 min 25 s), with the 18 new
  round-5 checks. The base build: PASS before the changes.
- `multichart_sync_check.mjs`: **PASS (24 items)**.
- `flupdate_check.mjs`: **PASS** (base: FAIL M761 phone only).
- `alerts/rail_check.mjs`: **40 PASS, 0 FAIL** (base: 39 PASS, 1 FAIL M845).
- `node shared/build-shell.mjs --check`: the generated files match.
- pytest (apps/edge-bff): `test_storage_registry.py test_focus_ring.py test_ui_consistency.py test_example_storage.py` 96 passed;
  `test_alert_output_kinds test_broker_row_look test_c_p1s_preferences_plan test_decisions_small test_first_reads test_page_titles
  test_preferences_recorded test_releases test_live_rail test_3f_public_bundles` 41 passed, 34 skipped.
- KS-29, the new browser checks on the base build (`6580fdc07`): every RF35, RF38 and RF34 check fails; the UD491 step throws (no
  opener), the UD496 step times out (no pin); M964 fails at 1152 and 1280 px (dx −2.85).
- `git diff --check 6580fdc07..HEAD`: clean.

Screenshots (made from the real BBRI export, so not committed): `/tmp/claude-0/s/171970430511/scratchpad/r5t/look_new/look11_rf35_acc_after.png`,
`/tmp/claude-0/s/171970430511/scratchpad/r5t/look_new/look11_rf35_drawer_after.png`,
`/tmp/claude-0/s/171970430511/scratchpad/r5t/look_new/look11_rf38_window_pick.png`,
`/tmp/claude-0/s/171970430511/scratchpad/r5t/look_new/look11_rf34_late_home.png`,
`/tmp/claude-0/s/171970430511/scratchpad/r5t/look_new/look11_ud491_l1366.png`,
`/tmp/claude-0/s/171970430511/scratchpad/r5t/look_new/look11_ud491_d1440.png`,
`/tmp/claude-0/s/171970430511/scratchpad/r5t/r5final/look11_ud496_pinned.png`.

## Known-slop checklist (what applies)

- [KS-01..04, 06, 08, 34, 35] probe `slop_probe.mjs <stand-in>/terminal-app/?in=edge --terminal`: 1440/1152/390/360 0 FAIL (look
  rows: the Flow title row "blank right" at 390/360, new because the title now holds its pin: the design's title row, name and
  pin left, fold right; "Volume" cut 5 px at 360 and the phone filters' blank, both on the base too); `--widths laptop` 0 FAIL
  ("Search markets" text-cut look rows at 1344-1376, on the base too); `--dark` 0 FAIL; `--click '#statsOpen'` 2 FAIL KS-01
  `#statsRange` cut at 1440/1152: **pre-existing** (the same 2 FAIL on the base with `--click '#statsExpand'` outside EDGE),
  proposed M979, not fixed (not in my items). The base's KS-34 `#symSearch` FAIL is gone. Pass for what was built.
- [KS-38] no mockup for these items (UD491 B, UD496 B answered on illustrations of the choice, not a design mockup): n/a.
- [KS-37] Inter: no new text face. Pass.
- [KS-36] the toolbar one row (look_check11 RF30 size checks pass with the opener: the left-most control at 5.5 px); the Flow head
  at the laptop widths (RF21 checks pass with the pin). Pass.
- [KS-01] new words whole: the tooltips; the pin and the opener are icons; the inventory window's notes keep `title` for the whole
  text. Pass.
- [KS-04] the calendar and the windows whole in the window (unchanged placement). Pass.
- [KS-05] UD496 after a resize; RF35 drawer after a resize to 1024 px. Pass.
- [KS-06] the pressed states use the Terminal's selected fill (`var(--sel)`), no blue line. Pass.
- [KS-07] the opener is `.tool-btn`, the pin the fold button's look, the icons the Terminal's own (the window's pin, the drawer
  button's panel). Pass.
- [KS-08] the stepped-aside surfaces take no pointer and are not drawn; nothing new drawn over anything. Pass.
- [KS-09] no part moves on a pick (the surfaces keep their boxes: visibility only). Pass.
- [KS-10] the focus back on Custom, on the date field after a pick, on "On chart" after Esc (measured). Pass.
- [KS-11] the lock across picks and undo/redo; the pin across a reload and a resize; RF34's home across a new ticker or data
  (the window's existing `shown` signature). Pass.
- [KS-12] no new `<html>` class; the new key `ml.flow.pin` in STORAGE (`test_storage_registry.py` pass). Pass.
- [KS-13] no new drag. n/a.
- [KS-14..22] RF34: no close at all (whole range), the close from the first session (0), later (its index) unit-tested. Rest n/a.
- [KS-23, KS-24] one home each (`ui/aside.ts`, `invSpot.ts lockOnly`, `homeSpan`, `data/flowFold.ts`); every pick path listed and
  tested in the source (no caller hides anything; every constructor marks itself) and in the browser for the windows, Alt+B,
  the dialog's date field, the drawer and a grid frame (the box and legend picks go through the same picker; their boxes are
  marked; FA1's look-check steps pass). Pass.
- [KS-29] every new test fails on the base (above). Pass.
- [KS-30, KS-31] records are the main agent's (proposals below); the open part M979 is listed. Pass.
- [KS-25..28, 32, 33, 39] n/a.

## Proposed ERRORS entries (range M976-M981)

- **M976 — Terminal: a pick of a period on the chart left a pop-out window (and other floating surfaces) over the chart (RF35,
  the user 2026-12-19).** Symptom: Top brokers' window, Custom → Select on chart: the window stayed over the chart and took the
  pick's presses; Alt+B under a window set no period; the drawer at 1024 px was closed by the first press. Cause:
  `rangeSelect.ts:25-104` owned the pick but not what covers the chart; each caller decided (`popout.ts:98-107` nothing,
  `indicators.ts:2175` its own hiding, `broker.ts:238` the calendar only). Solution: `ui/aside.ts`, the constructors mark their
  surfaces, the picker steps aside those over the chart and brings them back, the focus to the opener, Esc the pick's.
  Status: fixed on the branch (`4328dbc3c`, `ff8485348`), tested by its author only. Classes KS-24, KS-23. Lesson: a mode
  that needs a region free clears it itself, from marks its surfaces carry, never by its callers.
- **M977 — Terminal alert dialog: a pane line's series read "Level · Institutional vs Retail Net (Regular, 20D)" (M845's check
  red since UD457).** Cause: `alertModel.ts outputLabel` assumed an output's title extends its indicator's; since `eec504785`
  an output's title names only its own settings. Solution: name what the output's settings add (none: its name). Status: fixed
  (`434b0e3a9`), tested by its author only (rail_check M845, alertChoices). Class KS-24 (a change of titles not followed to
  every reader). Lesson: a rule reading another rule's text breaks silently when that text changes shape; test it with the
  current shape.
- **M978 — flupdate_check M761 (phone) no longer matched the page.** Cause: written before R20 (the Flow Timeline scrolls inside
  itself on a phone) and RF21 (the stacked head); Reset ended 3 px under the screen while reachable in its scrolling panel.
  Solution: the check reads the width and the panel scrolled to Reset. Status: fixed (`434b0e3a9`), tested by its author only.
  Class KS-29. Lesson: a check of "on the screen" says which scroll box it allows.
- **M979 — Terminal: the Statistics panel's range text cut at its default width (found in passing, pre-existing, open).**
  `#statsRange` "184 sessions · 09 Mar 2026 – 10 Dec 2026" cut by 75 px at 1440 and 105 px at 1152 when the panel is open
  (the probe's KS-01; the same on `6580fdc07`). Not fixed (outside this round's items); owner a later Terminal round, trigger
  the next Terminal round or check round. Class KS-01.
- M964: its status becomes fixed (`078e776d9`), tested by its author only. M965: resolved by M977 (a regression) and M978 (a check).

## Proposed re-check ledger rows

- `errors/M976` waiting — fix `4328dbc3c`, `ff8485348`; runs in the Terminal (beta after the next deploy); author's test:
  look_check11 round 5 (RF35, 7 checks), `refine17_round5.test.ts`.
- `feature/refine17-RF38` to_check — a broker picked from every path is the one locked broker of Broker inventory (panel and
  window), a second pick keeps it, undo/redo with the list, the price chart's box keeps its own. Commit `ff8485348`.
- `feature/refine17-RF34` to_check — the inventory window from the first close, the note, zoom out to the older sessions, Reset;
  a stock with broker data after its price. Commit `523b37735`.
- `feature/refine17-UD491` to_check — the opener inside EDGE (place, state, in step with EDGE's button through the real shell),
  not shown outside EDGE. Commit `9c477e38c`.
- `feature/refine17-UD496` to_check — 700 px, the pin (reload, resize, the user's fold, unpin), per browser. Commit `8f3d58f15`.
- `errors/M964` waiting — fix `078e776d9`. `errors/M977` waiting — fix `434b0e3a9`. `errors/M978` waiting — fix `434b0e3a9`.

## Needs from others

1. **Broker P&L (ROUND5-U / main agent), RF34's class:** the "Who holds the inventory" card draws
   `prep.close.subarray(r.s0, r.s0 + n)` over its result's window (`apps/edge-bff/broker_pnl/src/cards.ts:410`). If its period can
   start before the stock's first daily close (ANTM: broker data from 2016, prices from 2018), its close is empty there: check,
   and apply the same rule (the default view from the first session with a close, older sessions reachable). Not read further.
2. **ROUND5-S / main agent (shell):** nothing required. The Terminal still tells EDGE `{type:'stats', open}` on every change, so
   the shell's "» Statistics" stays in step with the new opener. If the shell adds a STORAGE key too, both entries stand (mine:
   `ml.flow.pin`).
3. **Main agent:** M979 (pre-existing `#statsRange` cut) to the register or a later round.

## Branch and commits

Branch `refine17/round5-t` (from `6580fdc07`):
- `4328dbc3c` RF35: a pick on the chart steps aside every floating surface over it (ui/aside.ts)
- `ff8485348` RF38: a broker picked anywhere becomes the one locked broker of Broker inventory; RF35: the drawer is marked
- `523b37735` RF34 (UD487 C): the Broker inventory window starts where the daily close starts
- `8f3d58f15` UD496 B: the Flow Timeline folds by itself under 700 px, and a pin on its head keeps it open
- `9c477e38c` UD491 B: the Terminal's own Statistics opener inside EDGE
- `078e776d9` M964: Search markets squeezed to its icon shows the icon alone in the box's middle
- `434b0e3a9` M965: the pane line alert's series named "Level" again (M977); M761's phone check reads the scrolling panel (M978)
- `b874b799b` Round 5 tests: the Terminal's unit tests (refine17_round5.test.ts) and look_check11 "round 5" steps
- this report's commit
