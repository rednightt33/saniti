# FEATURE-A report: FA6 (Broker inventory window) and RF11 (pill lock)

Builder FEATURE-A, branch `refine17/feature-a` (from `15090ccfa`). No push, no deploy, no database read or write. The
shared records (ERRORS, EXEC, PLAN, RECHECK, ledgers, KNOWN_SLOP index) are not edited: the proposals are below.

## FA6: the Broker inventory window as the final design: done

Built after `verification/broker_inventory_window/EDGE_mockup_broker_inventory_window_final.html` (v16) on the Terminal's
broker rows. Files:

- `apps/edge-bff/terminal/src/app/invWindow.ts` (new): the window (chips, controls, two panes, table, pops, keys).
- `apps/edge-bff/terminal/src/data/invWindow.ts` (new): its figures, pure (lines, daily closes, range rows, Corr., nice
  domains, B4 shade, EDGE pick rules, label fitting, Esc order).
- `apps/edge-bff/terminal/src/styles/invWindow.css` (new): its look in the Terminal's tokens.
- `apps/edge-bff/terminal/src/app/popout.ts`: the old R5 window code removed; the window mounted; its size (screen wide
  up to 1720 px, as tall as its content, in the middle); the stored state read through `invState`.
- `apps/edge-bff/terminal/tests/data/inv_window.test.ts` (new, 20 tests).
- `verification/terminal_api/terminal_look/look_check11.mjs`: the R5 window block replaced by FA6's checks.

What the window does (each point measured in the browser on made-up data, see Tests):
- Chips: each line a broker on Both / F / D (UD410), a "Both ▾" list (Both, Foreign, Domestic; a side the broker already
  has is disabled), a red ×, the A mark for EDGE picks and the tag Follower / Absorber for EDGE algo picks only (v11);
  then "+ Add" (search by code or name, Both/F/D per broker, "Added" once present), "+ EDGE pick ▾" and "Pick period
  Alt+B". No investor menu.
- EDGE pick (UD417): the Broker Inventory rule (`calc/invPick.ts` through `pickInventory`, its movers then fill as the
  buyers, its sellers) adds the next buyer and the next seller not drawn each click (3 + 2 becomes 4 + 3), on Both,
  marked A; EDGE algo Followers and Absorbers (lab build only: the items exist only where `M.algo` does) add three members
  of the pick in force at the period's last session, tagged. A refusal says why in the note line.
- Two panes (UD415 O1): the daily close as an area without grid lines (UD416 C), the lines' net below, equal plot heights
  by default; titles as grey badges ("Close 1,520", "Net lots · cumulative" / "per session"); value axes on the right
  only, nice domains so the top grid line is the same distance under both titles; the last close as a dark chip; a "0"
  left of the zero line (outside the panes).
- Line ends (C20, B4): a badge per line (Domestic a lighter shade, dashed, dark text, contrast measured ≥ 4.5:1 for every
  palette colour) with a leader, in a right room sized to the widest badge (about 4 % at least); the view moves right until
  the last 10 sessions are left; future weekdays on the date axis; badges that cannot fit the pane's height are left out
  (C10), those farthest from 0 kept, counted in the note.
- Interactions through `shared/chart-zoom.ts` (no own gesture code): wheel zoom with C15 glide, drag pan with throw, each
  pane's right axis stretched both ways and given back by a double-click (C4, C5), Reset zoom gives everything back,
  Ctrl box; crosshair through both panes and the border, value chip on the hovered pane, date chip on the axis (C1, C7);
  a tooltip (dates, close, each line green/red) and its "Tooltip" switch; the main chart's crosshair both ways (C8).
- Alt+B (when the window is in front) or Pick period, then a drag: the view starts exactly at the pick, the lines are drawn
  inside it only from exactly 0 to its last session, the table and Corr. follow it; Clear pick keeps the zoom (v11-v14).
  Esc: a pick being made, an open list, the picked period, then the highlight (v12).
- Borders as rows (C19): between the panes (15-60 %, double-click 50 %) and above the table (double-click 380 px), a 1 px
  ink line under the pointer and while dragged, no shadow; the crosshair and tooltip leave while on them.
- Table: Hide/Show beside the sort note; Net accum | Net dist side by side (stacked when the two do not fit, as under
  900 px), each with its band (dot, name, count pill, caption); columns Net, High, Low, Avg buy, vs close, Buy days, Corr.;
  multi-key sort (`shared/table-sort.ts`, T9, Net ▼ by default, "Clear sort" in blue); rows are lines grouped by their own
  net; a red × beside the name on hover; a click locks (`tr.on`: 6 % blue and a 3 px ink ribbon, T5); the list ends on a
  whole row (T2); Net equals the line's end.
- Size: screen wide (≤ 1720 px) and as tall as its content (≤ the screen), in the middle; folding the table gives its room
  to the chart, the window keeps its height (v4).

### The close bug (FA6): root cause as written in EXEC not confirmed

- EXEC says `popout.ts:232-233` (`M.intraday || M.dailyClose || ctx.closes`) took an intraday chart's daily history, which
  starts after the broker data. Read in the code: on an intraday chart `M.intraday.daily` and `M.dailyClose` are the same
  rows, the ticker's daily price files (`data/live.ts:497` `rows = storedRows`, `:632` `dailyClose`, `:642`
  `intraday.daily`); `/bundle` serves the whole price pack for any timeframe (`apps/terminal-api/app/main.py:1121-1123`),
  and the pack holds every price year (`apps/terminal-publisher/publisher.py:2006-2012`).
- Reproduced on the base build (`15090ccfa`) with made-up data (prices from 2016, broker rows from March 2016, 40 sessions
  of 1H bars): the old window's close started at the first broker session on both D and 1H (close path and broker line
  both start at x = 58.1 px; script `/tmp/claude-0/s/171970430511/scratchpad/fa/scripts/repro_close.mjs`).
- Suspected (not verified, no database read in this task): ANTM's published price history starts after its broker history.
  To check on the beta: the first date of ANTM in the price pack against its first broker date.
- Done: one reader of the daily closes for every broker figure (`data/invWindow.ts` `dailyCloses`: the daily sessions'
  closes first, then an intraday chart's daily rows, then the chart's own), used by the window and by the panel's
  Auto-pick (`app/broker.ts` `priceDays`); each broker session takes its close by date (`sessionPrices`, the KS-16 class),
  and the window names it when the close starts after the first session in view ("The close starts …: no daily price
  before it") instead of leaving the line short without a word (KS-14). Also read the same way: `app/tab.ts:30` (not my
  file; same rows today; see Needs from others).

## RF11: a click on a pill locks the highlight: done

UD405 "6 B": one lock for the right panel and its window (`apps/edge-bff/terminal/src/app/invSpot.ts`); the price chart's
Broker Inventory box keeps its own. A click on a pill (not its ×, A or Auto-pick) locks; a second click on the only locked
one releases; Ctrl/Cmd + click adds or takes one off; Esc releases (after the window's own Esc steps). In the window a
chip, a row, a line or its badge locks; a window line is locked by its own key or by its broker's code from the panel;
the panel marks a broker any of whose lines is locked. Hover still spotlights over the lock (RF11's plan). The locked pill
has the shadow and no line (C6a). Files: `app/invSpot.ts` (the lock, `lockByClick`, the one Esc listener),
`app/broker.ts` (binds it on the live panel; a click on a spotlit line of the panel's chart locks it).

## Tests and checks run

- `npm run build` (apps/edge-bff/terminal): public and lab builds pass.
- `npx vitest run tests/data tests/lab`: 71 files, 673 tests passed (includes the new `tests/data/inv_window.test.ts`, 20).
- `python3 -m pytest -q tests/test_storage_registry.py` 9 passed; `tests/test_focus_ring.py tests/test_ui_consistency.py
  tests/test_terminal.py tests/test_terminal_fix_round.py tests/test_measure_terminal_clicks.py` 74 passed, 50 skipped;
  `tests/test_3f_public_bundles.py tests/test_3f_lab_pages.py tests/test_releases.py` 29 passed, 41 skipped.
- `node verification/terminal_api/terminal_look/look_check11.mjs OUT DATA` with made-up data
  (`/tmp/claude-0/s/171970430511/scratchpad/fa/data`, generator `.../fa/gen_data.py`):
  - its refine block (R3, R4, R6 and every FA6/RF11 step, at 1440 and 1152): PASS (reduced runner of the same block,
    log `/tmp/claude-0/s/171970430511/scratchpad/fa/look11f.log`);
  - the full file: the UD1207 block (`#modeGroup` pill, line ~800) throws "Clipped area is either empty" on made-up data
    and stops the run (not touched here); with that block skipped, the remaining failures are not from this work:
    "right panel Broker inventory: the rule's 5 chips" and "Keep fades the A … × leaves 4" (the made-up data gives Auto-pick
    a 6th broker; the base build `15090ccfa` shows the same six chips, `scripts/panel_count.mjs`), "UD188 map window" and
    "UD188 fd Y axis" (the Foreign × Domestic window, unchanged). Log `.../fa/look11e.log`.
- KNOWN SLOP probe measures (`docs/known-slop/probe/measure.mjs` and `focusMarkOf`, run by
  `/tmp/claude-0/s/171970430511/scratchpad/fa/scripts/probe2.mjs`, since the probe's own CLI cannot open the folded panel):
  1440 and 1152, light and dark, the window open, its Add / EDGE pick / side pops, folded, and a 40-step Tab walk:
  0 rows (after the fixes listed below).
- Widths 1152-1536 in 32 px steps with 1280 and 1366 (`.../fa/scripts/widths.mjs`): no page or table sideways scroll, the
  control row one line, chip parts inside their chips, badges and their text inside the plot, window inside the screen:
  PASS.
- Performance (PAGE_PERFORMANCE.md rule 3, `.../fa/scripts/act_perf.mjs`, 2,817 sessions, 6 lines): 30 hover moves keep
  every svg, chip and row node; wheel glide frames p50 17 ms, p95 33 ms, max 50 ms; two paints 19 ms. The long tasks seen
  while hovering come from the main chart's crosshair that the window leads (C8; the main chart, its Flow legend and the
  panel's chips redraw), as before; the window reads no layout during a hover.
- Screenshots (made-up data, scratchpad only): the window `/tmp/claude-0/s/171970430511/scratchpad/fa/shots/final_1440.png`
  and `final_1280.png` beside the mockup `mock_1440.png` and `mock_1280.png`; states `w1440_hover.png`, `w1440_pick.png`,
  `w1440_add.png`, `w1440_edge.png`, `w1280lab_algo.png`, `w1280lab_farright.png`, `w1h_lock.png`, `panel_lock.png`,
  `width_1152.png`, `width_1536.png`, `probe_dark.png` (all in that folder). None committed.

## KNOWN SLOP checklist

- 0 probe: pass (0 rows; see above; the probe's measure run on the window and its pops at 1440 and 1152, light and dark).
- KS-37 Inter: pass (`document.fonts.check('12px Inter')` true before every screenshot; badges measured with Inter).
- KS-36 laptop widths: pass (widths sweep; the chips wrap as whole groups from the left edge; one control row).
- KS-01 one line: pass (probe; th and bands measured; the note line is one line, its texts shortened to fit 1120 px).
- KS-02 blank space: pass (the window takes its content's height; the table box ends on a row).
- KS-03 whole rows: fail found and fixed (`f11aeb0f5`: at 1152 × 720 the table box cut a row by 18 px; the chart now takes
  the cut part, measured again on any height change).
- KS-04 inside the window: fail found and fixed (`f11aeb0f5`: a sort mark placed absolutely counted as a pop past the
  screen; now in the flow). Pops placed by `ui/floatPlace.ts`; descriptions wrap inside (L7).
- KS-05 after a resize: pass (look check "FA6 after a resize"; ResizeObserver on the window's parts).
- KS-06 states: pass (locked chip: shadow, no line; row `tr.on`; Pick period pressed grey with the shadow, no blue; no
  blue or double focus mark in the Tab walk).
- KS-07 shared controls: pass with a note: `.seg`, `.rp-sel`, `.ldb-sw`, `.zrs`, `table-sort.ts`, `chart-zoom.ts`,
  `floatPlace.ts` are the shared ones; the chips and the Add/EDGE buttons are the mockup's own (the panel's `.rp-chip` has
  no side button).
- KS-08 nothing over anything: fail found and fixed (`f11aeb0f5`: 13 end badges ran past the pane's top; now fitted, the
  rest counted); tick labels hide under the last close chip.
- KS-09 nothing moves: fail found and fixed (`f11aeb0f5`: the note line's wrap changed the chart's height by 6-12 px; now
  one fixed line); sort marks never move a column.
- KS-10 focus and nodes: pass for hover and controls (same nodes); a chip's side change rebuilds the chips (the list closes).
- KS-11 states end with their subject: pass (a removed line leaves the lock; new data clears the pick; leave clears hover).
- KS-12 storage: pass (no new key: `ml.winst.inv` and `ml.win.inv` exist; registry test green).
- KS-13 budgets: pass for the window (see Performance).
- KS-14 no value: fail found and fixed (`f11aeb0f5`: a view past the data threw "Invalid time value"; now named in the
  note); "—" for no average buy, no Corr.; the close's start named.
- KS-15 rounding: pass (signed compact figures, U+2212, Corr. two decimals; ties by rank sum).
- KS-16 a series on its own dates: pass (closes by date per broker session, `sessionPrices`).
- KS-17, KS-18, KS-19: not applicable (no outside formula, not a Backtest input, no source loader).
- KS-20 cache keys: pass (line data by sessions, ticker, lines, board, unit; closes by dates and source; table by range,
  lines, order).
- KS-21 titles say what: pass (pane titles, table scope "View: / Pick:", window sub-title dates and board).
- KS-22 inputs checked: pass (stored state through `invState` / `cleanLines`).
- KS-23 one home: partly (`dailyCloses` for the window and Auto-pick; `app/tab.ts` and FEATURE-B's B4 shade: Needs from
  others).
- KS-24 sibling paths: pass (public and lab builds; the EDGE algo items only where the data exists; fixture mode unchanged).
- KS-25 to KS-28, KS-32, KS-33: not applicable.
- KS-29 tests red before: the new unit tests cover new functions; the look check's FA6 Y-axis step failed on the build
  before `f11aeb0f5` (log `.../fa/look11c.log`, ticks unchanged) and passes after.
- KS-30, KS-31: records left to the main agent (below); open parts listed.

## Proposed ERRORS entries

**M870. Broker inventory window: the close did not reach the left while the broker lines did (ANTM, 1H; EXEC FA6).**
Symptom: the user's screenshot. Cause: not confirmed; the code path EXEC names reads the whole daily price on an
intraday chart (evidence above); suspected the ticker's price history starting after its broker history. Solution: one
daily-close reader (`dailyCloses`), closes by date per session, and the window names where the close starts. Status: the
window part done (`e09786970`); the data check on the beta open. Lesson: a line that stops short says why (KS-14).

**M871. FA6 window defects found by its author while building (KNOWN SLOP probe and look check, before any checker).**
Parts: (a) the left value zone aliased to the right axis fought the module's glide: the right axis never stretched and a
double-click glided for ever (C4/C5); (b) the table box cut a row at 1152 × 720 (KS-03); (c) an absolutely placed sort
mark counted as a pop past the screen (KS-04); (d) the note line's wrap moved the chart (KS-09); (e) 13 end badges ran
past the pane's top (KS-08, C10); (f) a view past the data threw on its dates (KS-14). Solution: `f11aeb0f5`. Status:
fixed, tested by its author only. Lesson: a chart with a single value axis gives the module no other axis zone.

## Proposed re-check ledger rows

- `feature/refine17-FA6`, status `to_check`, fix_commits `e09786970`, `f11aeb0f5`, `d71dacc8c`: check the window against
  the final mockup at 1152-1536 px (chips Both/F/D, Add, EDGE pick rule 3 + 2 then 4 + 3 and the lab's Followers/Absorbers,
  Pick period / Alt+B with the view and lines from exactly 0, Esc order, two panes with area and badges, right room and the
  10-session limit, borders C19, axis stretch C4, tooltip switch, tables with multi-sort and ×, whole rows, the size rule),
  on the beta with real data (ANTM 1H: where the close starts).
- `feature/refine17-RF11`, status `to_check`, fix_commits `e09786970`: pill click locks in the panel and the window, Ctrl
  adds, a second click and Esc release, the price chart's box unaffected.
- M871's parts, status `waiting`, fix commit `f11aeb0f5` (tested by its author only).

## Needs from others

1. `apps/edge-bff/terminal/src/ui/floatwin.ts` (not mine): no way to resize an open window. `popout.ts` reopens the window
   at its content's height in the same task (nothing painted between). A `Win.resize(w, h)` there would replace the reopen.
2. `apps/edge-bff/terminal/src/app/tab.ts:30` (not mine): reads `M.intraday` before `M.dailyClose`; use
   `dailyCloses(M, chart)` from `data/invWindow.ts` (same rows today; one reader).
3. FEATURE-B (FA5 B4 on the price chart's box): the Domestic shade is `lightShade(colour, othersOnTheChart)` in
   `data/invWindow.ts` (contrast with dark text ≥ 4.5:1, at least 48 RGB from the other colours, tested for every palette
   colour); one rule for both places (KS-23).
4. `verification/terminal_api/popout_live_check.py:110-129` and `verification/terminal_api/assets_check/inv_hover.mjs`
   read the old window (its investor select, `.pw-pane`, `.pw-at`): update to `.iw-*` or retire.
5. `CHART_INTERACTIONS.md` C20 / section 5 and `UI_TABLES_LAYOUT.md` compliance tables: add the window (C19 pane and
   table borders, C20 badges, T5, T9, T2) as built; C20's "Not yet in the code" for FA6 can go.

## Open (decided here from the mockup or EXEC; the user may change)

- EDGE algo Followers / Absorbers add each member on its own side (F or D): the mockup says "Added as Both", but its
  made-up members had no side, and an EDGE algo member is a broker on one side (EDGE_ALGO.md section 1).
- Hover over a lock spotlights the hovered line too (RF11's plan); the mockup's code let the lock win.
- White text on Foreign/Both badges (C20 as written) reads below 4.5:1 on the amber and teal palette colours (about 1.9:1
  on `#f5a623`); the Terminal is outside design rule 12, KS-06 names 4.5:1: a question for the user.
- The window keeps its own view (the whole history by default, the mockup) and no longer follows the main chart's visible
  range (R5); the crosshair still goes both ways.
- Its lines are its own list: seeded from the panel's list (Both, Auto-pick ones marked A) on a first open or another
  ticker; a broker the user picks elsewhere joins as Both; Auto-pick's additions do not; removing a line in the window does
  not change the panel.
- Each opening sizes the window to the screen width and its content (a remembered 720 × 620 is not reused); a size the user
  drags to holds while it stays open.
- The rule's next buyer and seller are read over the table's sessions (the pick, else the view), on the window's board,
  all investors. Corr. reads the line's net lots (value on an index), whatever Lot / Value shows.
- The mockup's double-click in the plot resets; the shared module's rule (C5) is kept: a double-click on an axis, or Reset
  zoom.
- A zoom out after a far move right may show more empty dates than the default room (bounded by that move).

## Memory used

- From the repository's memory note "feedback_sector_subpanel_windows" (items 8 and 10): "Clear sort" in blue, and a window
  sized to its content without the user dragging its corner. Nothing new to save.

## Branch and commits

Branch `refine17/feature-a`:
- `e09786970` FA6, RF11: the Broker inventory window as the final design (lines on Both/F/D, EDGE pick, Alt+B pick, two
  panes, end badges, two tables) and the pill lock shared by the panel and its window
- `f11aeb0f5` FA6: the window's checks and their fixes (right value axes, whole table rows, one-line note, sort marks in
  the flow, labels that fit, dates past the data); look_check11 measures the new window
- `d71dacc8c` FA6: the sort mark spaced from its header label; look_check11 reads the row ribbon's shadow as the browser
  writes it
- this report (the last commit)
