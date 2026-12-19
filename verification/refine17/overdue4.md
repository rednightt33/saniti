# The four overdue open parts of EXEC-REFINE-17DEC / EXEC-FEATURE-ADD-17DEC (2026-12-18)

The user, 2026-12-18, quoting the four parts: "Ok ini kerjakan juga sebelum deploy nanti". Branch `refine17/overdue4`
from `60378338a`. No push, no deploy, no Railway or database change. The dev database was only read (pgweb, read-only
role). The beta was read as the admin: the login was read from edge-bff's Railway variables into memory and the
environment of one browser process, never printed or saved. Real-data screenshots stay in the session scratchpad
(`/tmp/claude-0/s/171970430511/scratchpad/ov4/shots/`), not in Git. The shared records are not edited: their entries are
proposed below. Every fix here was tested by its author only.

| Part | Verdict | Fix |
|---|---|---|
| 1. Radar RF1, RF2, RF20 on the beta, real lists | pass at 1440, 1152, 390 px, light and dark | none needed; one finding outside the part (M981, open) |
| 2. RF4, Backtest `.ws-tabs` in dark | not rendered since `af1fe1866` (dead CSS). The same measurement found the condition window's selected segments invisible in dark | `f397a553e` (ERRORS M980) |
| 3. M870, ANTM price against broker dates | the window is right: no stock has a daily price before 2018-01-02, while broker data starts 2016-01-04 | none (a data gap; question Q1) |
| 4. RF21, Alerts page at laptop widths | pass: 0 failing rows | none |

## 1. Radar RF1, RF2, RF20 on the beta (real lists)

- **How:** `edge-bff-dev` (`/version` `202b1ace`), the Radar inside the shell at 1440×900, 1152×720 and 390×844. The
  page's frame there is 1384×852, 1096×672 and 390×792. The page `/radar-app/#/filter/S1` (S1 Heavy foreign
  accumulation: 69 candidates, 5 fully met, 64 near misses) was opened alone at that frame size, light and dark (theme
  key `edge-auth-monitor-theme`). Script: `ov4/radar_check.mjs`, results in `ov4/radar_results.json`.
- **RF1 (room above the stuck Candidates head):**
  - With the list scrolled 200 px past the head, the head is stuck 20 px below the page's top (16 px on the phone):
    `--ct-room` 20px / 16px.
  - In the band above it, the point the browser hits is the head's covering band (`div.ct-head`, its `::before`). The two
    table rows lying under that band are covered.
  - The KNOWN SLOP probe's sticky-band pixel check (`stickyBands`, KS-36) found no failure at any width or theme.
  - Pictures: `shots/rf1-{light,dark}-{1440,1152,390}.png`.
  - Verdict: **pass**. The gap noted on 2026-12-17 (the room painted only as wide as the Candidates card) does not show:
    nothing scrolls above the preview card's column.
- **RF2 (selected card, no black border):** `.rc.on` has a transparent 1 px border, no outline, and only the shadow
  (light `0 1px 2px rgba(0,0,0,.06), 0 8px 20px -8px rgba(0,0,0,.22)`; dark `.5`/`.7`). Verdict: **pass**, light and dark.
- **RF20 (gap above the first card row):**
  - The first card sits 38 px below the head in every Met choice. Under All and Fully met that is the grid's padding
    (38px). Under Partly met it is the Near misses band (26 px) plus the 12 px row gap.
  - Same in both themes and at all three widths. Pictures: `shots/rf20-*-{all,full,part}.png`.
  - Verdict: **pass** (M868's fix holds on real lists).
- **Found while measuring (outside the part, not fixed): ERRORS M981 proposed.**
  - The Candidates table is 1160 px wide in a 938 px box at 1440, 1046 px at 1152 and 356 px at 390. Its box scrolls
    sideways (`overflow-x:auto`) with no cue: no mask, no fade, no `::before`/`::after`.
  - So at laptop widths the "In radar" column's second badge and the "Also in" badges are cut at the card's edge
    (`shots/rf1-light-1440.png`, `rf1-dark-1152.png`).
  - The made-up fixture's lists are narrower, which is why the page's own check does not see it.
  - Class KS-04 (hidden in a scroller without a cue). Question Q2.

## 2. RF4: the Backtest `.ws-tabs` in dark (fixture build)

- **`.ws-tabs`:**
  - The tab strip "Conditions workspace" left the page's markup in `af1fe1866` (EXEC-BACKTEST-REVAMP Stage D: `<div
    class="ws-tabs" id="wsTabs">` removed).
  - Only its CSS was left: `backtest.css:691-698` (6 rules) and `design.css:229-233` (5 rules), including a light-only
    selected state (`--surface` with no dark value).
  - Checked on the beta's served page: `ws-tabs` appears 0 times in `index.html` and `index-CjwE8oTG.js`, and 11 times in
    `style-c5goZBr8.css`.
  - Verdict: nothing renders, so nothing can be measured. The dead rules are removed (`f397a553e`), so no later markup
    inherits a light-only selected state.
  - The neighbouring `.ews*` rules (`.ews-h`, `.ews-rule`, `.ews-stats`, `design.css:224-238`) are dead too. They have no
    selected state and are left alone.
- **The same measurement on every visible selected state (ERRORS M980):**
  - Script `ov4/sel_dark.mjs`: every `.on` / `aria-pressed` / `aria-selected` element, its fill against the box it sits on,
    and its text against its fill, on load and with the condition window open, dark and light.
  - In dark, the condition window's Entry / Exit switch (`#cwSide`, a `.seg`) filled its selected button with `--surface`
    #111 on its #232323 track: darker than the track, the defect RF4 fixed elsewhere (M858). Picture
    `shots/cwside-dark-before.png`.
  - **Root cause (verified by the cascade, rules listed in the browser):**
    - The design system's dark rule `:root:is(.dark,[data-theme="dark"]) .seg button:is(.on,…)` weighs (0,4,1).
    - The page's own `#cw .seg button.on` (1,2,1) and `#cw #cwSide button.on` (2,1,1) outrank it with an id.
    - Also, a page that reads the canonical layer from a cascade layer loses to any of its own unlayered rules, whatever
      their weight.
    - M858's test checked the rule's text and position, not that it wins.
  - **Class:** a state without its dark value (KS-06), a page rule outranking the system's rule (KS-23), a test that did
    not hold what it claimed (KS-29).
  - **Siblings (static scan of every page stylesheet, `ov4/seg_override.py`):**
    - Rules painting a selected segment with the light fill that outrank the dark rule exist only in the Backtest's `#cw`
      rules.
    - The other pages' own selected-segment rules paint the ink already (Broker P&L `.tb`/`.fw-tbar`/`.pctl`, Leaderboard
      `.tb`/`.fw-k`, Pattern Scan `.fw-k`/`.prow`, Sector `.xv-rail`, Radar).
    - A rule that names the segment by id (`#cw #cwSide`) escapes any selector scan. So the fix is not a list.
  - **Fix (`f397a553e`, the layer that owns the rule):**
    - The dark rule's three declarations are `!important`, in `.claude/skills/edge-design-system/assets/edge-canonical.css`,
      its seven page copies, and the four pages that carry it (Overview, Screener, Watchlist, Backtest `design.css`).
    - Any selected segment in dark, a window's or a dialog's included, now fills with the ink.
    - The focus mark is an outline, which the rule leaves alone.
    - The side switch's count disc turns as in light (`design.css`, dark only).
    - Light is unchanged.
    - `SKILL.md` rule 3 and `reference/components.md` say so.
  - **Tests:**
    - `apps/edge-bff/tests/test_seg_selected_dark.py` asserts the three `!important` declarations. A new test asserts no
      page answers with `!important` of its own on a selected fill. On the base: 4 of 6 fail; after: 6 pass.
    - `verification/refine17/seg_dark.mjs`, nine pages, both themes: all pass.
    - `sel_dark.mjs` after the fix: `#cwSide` selected #ededed on #232323 (13.4:1), text 16.1:1. Pictures
      `shots/cwside-{dark,light}.png` against `-before`.
    - The pages' style tests (Admin, Broker P&L, Corporate Actions, Leaderboard, Pattern Scan, Sector) all pass; they
      compare each copy with the system.
    - Python `test_seg_selected_dark`, `test_focus_ring`, `test_ui_consistency`, `test_sector_colors`: 96 passed.
    - Vitest: Backtest 149 (bundle test on the production build), Watchlist 31, Overview 29.
    - The design system's `showcase.html` at 1440 and 390 px, light and dark: no console error, no sideways scroll;
      selected segment #ededed in dark, white in light.
- **Not changed:**
  - The Backtest condition window's category rail item (`#cwRail .qri.on`, #252525 on #111 with a ring) is a list
    selection, not a segmented picker, and draws like the other pages' selected rows.
  - The shell's workspace tab strip: the active tab is #111 on a #232323 strip in dark, white on #ececec in light. It is a
    browser-like tab joined to the page below it, visible in both themes (`shots/wsstrip-{light,dark}.png`).

## 3. M870: ANTM's first price date against its first broker date (dev database, read-only)

- **Read** (`verification/terminal_api/pgq.py`, role pgweb, read-only):

  | Source | First | Last | Rows |
  |---|---|---|---|
  | `Price_Stock_Indonesia_IDX` (daily, ANTM) | 2018-01-02 | 2026-12-18 | 2,165 |
  | `price_stock_idx_intraday` 1h | 2023-01-02 | | |
  | `price_stock_idx_intraday` 4h | 2020-01-02 | | |
  | `price_stock_idx_intraday` 15m | 2025-11-03 | | |
  | `price_stock_idx_intraday` 5m | 2026-07-13 | | |
  | `Feature_05_Foreign_Domestic_Broker_Detail` (ANTM) | 2016-01-04 | 2026-12-15 | 2,636 sessions |
  | `IDX_Broker_Summary` (ANTM) | 2016-01-04 | 2026-12-15 | 2,636 sessions |

  - The whole daily price table starts on 2018-01-02, for all 951 tickers: 413 start that day; none before it.
  - Broker data starts 2016-01-04 for every ticker.
- **On the beta:**
  - Broker inventory window for ANTM, 1H and D: "ANTM · 04 Jan 16 – 15 Dec 26 · Regular".
  - The note under the chart: "The close starts 02 Jan 18: no daily price before it" (the window part of M870,
    `e09786970`). The close area starts at 2018 (`shots/m870-1h.png`, `m870-D.png`).
- **Verdict:** the window is right. The close cannot reach the left because no daily price exists before 2018-01-02 in
  the database, for any stock. Not a code defect.
- **General class:** broker history (2016) longer than price history (2018). Every figure that pairs a broker session
  with a close has no price for 2016-2017, on every ticker:
  - the window's Corr. and vs close over a view that reaches back there;
  - the Broker P&L positions and anything that reads cost against close from that time.
- Question Q1.

## 4. RF21: the Alerts page at laptop widths (production build, made-up alerts)

- **How (`ov4/alerts_probe.mjs`):**
  - The KNOWN SLOP probe's measures (`measure.mjs`) and its sticky-band check (`stickyBands`).
  - Widths: every laptop width 1152-1536 px (32 px steps, 1280, 1366), and the same widths less the shell's 56 px rail,
    which is the page's frame in the shell. 30 widths in all.
  - Light and dark, the Alerts tab and the Log tab.
  - With page_check.mjs's 6 alerts and 3 log events, and again with 42 alerts and 40 events so the lists scroll.
  - Inter loaded (`document.fonts.ready`).
- **Result:**
  - 170 rows with 6 alerts and 196 rows with 42 alerts, 0 failing.
  - The look rows: `blank-right-of-controls` on the tab row and the filter row (the design: controls at the left), and
    `sentence-wraps-an-orphan` on a Log message cell at some widths (a sentence of the made-up log wraps its last word).
  - No sticky head on the page (the page scrolls as a whole), so the KS-36 band does not apply.
  - Pictures `shots/alerts-*.png`, `shots/many/alerts-*.png`.
- **Verdict:** pass, no fix.

## KNOWN SLOP checklist (on `f397a553e`)

- Step 0, the probe: not a layout change (one CSS rule's weight, dead rules removed, a count disc's colours in dark).
  Measured instead by `seg_dark.mjs` (nine pages) and `sel_dark.mjs` (Backtest, Screener). Pass.
- KS-06: the dark theme measured on every page that carries the rule. Pass.
- KS-23: one rule, in the system, copied unchanged (the copies' tests). Pass.
- KS-24: siblings measured (every page's selected-segment rules, the windows by the rule's weight). Pass.
- KS-29: the new test fails on the base (4 of 6). Pass.
- KS-01 to KS-05 and KS-07 to KS-22: no text, list, figure or interaction changed. n/a.

## Proposed records

**ERRORS (ids M960-M964 reserved; M960 and M961 used, renumbered M980 and M981 on 2026-12-19):**

- **M980 — Backtest condition window: the selected Entry / Exit (and any `#cw` segment) invisible in the dark theme; the
  Backtest's dead `.ws-tabs` rules** (found 2026-12-18 by the main agent's overdue RF4 check; fixed in `f397a553e` on the
  branch, not deployed; tested by its author only).
  - Symptom: dark, condition window open: the selected side #111 on a #232323 track (`sel_dark.mjs`).
  - Cause: the page's `#cw .seg button.on` and `#cw #cwSide button.on` outrank the design system's dark rule
    (`edge-canonical.css`, decision 3 dark, weight (0,4,1)) with an id. A layered copy loses to any unlayered page rule.
    M858's test checked the rule's text, not that it wins.
  - Solution: the dark rule's declarations `!important` in the system, its copies and the four carrying pages; the side
    switch's count disc turned in dark; the dead `.ws-tabs` rules (no markup since `af1fe1866`) removed.
  - Tests: `test_seg_selected_dark.py`, `seg_dark.mjs`.
  - Lesson: a system rule a page must not override needs the weight to win; a test of its text does not prove it applies.
  - Classes: KS-06, KS-23, KS-29.
- **M981 — Radar Candidates table cut at the card's edge with no cue on real lists** (found 2026-12-18 by the main
  agent's overdue RF1 check on the beta; open).
  - Symptom: 1160 px of columns in a 938 px (1440), 1046 px (1152) or 356 px (390) box. The box scrolls sideways with no
    mask or fade. The "In radar" and "Also in" badges are cut at the card's edge.
  - Cause: `radar` Candidates `.tbl-wrap` `overflow-x:auto`, columns wider than the card, and no cue (measured on the
    beta). The fixture's narrower lists hide it.
  - Class KS-04. Status: open, question Q2.
- **M870 (update):** "the data check OPEN" becomes done 2026-12-18. The daily price table starts 2018-01-02 for all 951
  tickers, broker data 2016-01-04. The window's note on the beta reads "The close starts 02 Jan 18: no daily price before
  it" at 1H and D. Not a code defect; the data gap is question Q1.

**Re-check ledger:** `errors/M980` (`f397a553e`; Backtest condition window and every page's selected segment in dark),
`waiting`. The finding as above; recheck action: "dark theme, every page and its windows and dialogs: every selected
segment fills with the ink; the Backtest condition window's Entry / Exit with its count disc; light unchanged".

**KNOWN SLOP index:**
- `| M980 | A page rule outranked the system's dark selected-segment rule (Backtest condition window); dead light-only rules
  left | KS-06, KS-23, KS-29 |`
- `| M981 | Radar Candidates table cut at the card's edge, sideways scroll without a cue | KS-04 |`
- KS-29 example: M980 (a test of a rule's text that did not prove the rule applies).

**UI_TABLES_LAYOUT.md section 5:** the Alerts page row adds "laptop widths 1096-1536 px (the page alone and in the
shell), light and dark, 6 and 42 alerts: the probe, 0 failing (overdue RF21, 2026-12-18)". The Radar Candidates row adds
M981 (open).

**EXEC-REFINE-17DEC:**
- The four overdue parts done, as in the table at the top.
- EXEC-DESIGN-SYSTEM: the dark rule `!important` (M980), with the user's RF4 words.
- The claude.ai copy of the design system to rebuild and publish (README "Changing it" step 3). Not done here: publishing
  is outside this fork.

## Open questions for the user (with context)

- **Q1 (M870): prices before 2018.**
  - What it is: every figure that pairs a broker session with that day's close (the Broker inventory window's close line,
    its Corr. and "vs close", Broker P&L's cost against close).
  - The facts: EDGE's daily price table starts on 2 Jan 2018 for every stock (951 tickers); the broker data starts on
    4 Jan 2016. So for 2016-2017 there are about two years of broker sessions with no close. The ANTM window now says "The
    close starts 02 Jan 18: no daily price before it".
  - Options:
    - A: keep. The window says where the close starts.
    - B: pull the 2016-2017 daily prices for every stock. This is a large price refill (UPDATE_TABLE, the user's go,
      Postgres memory procedure).
    - C: the window's default view starts where the price starts; the older broker sessions stay reachable by zooming out.
- **Q2 (M981): the Radar Candidates table on a laptop.**
  - What it is: the table of a filter's candidates (Stock, Conditions, 1D, ..., In radar, Also in).
  - The facts: with real lists the columns need 1160 px; the card is 938 px at 1440, 1046 px at 1152 and 356 px on a
    phone. The table scrolls sideways with no sign that it does, so the last badges are cut at the edge.
  - Options:
    - A: a fade at the cut edge while more columns are to the side (the standard cue, KS-04).
    - B: fewer columns at laptop widths (for example "Also in" shown on hover of a row).
    - C: keep.

## Commits (branch `refine17/overdue4`)

- `f397a553e` RF4 overdue check (ERRORS M980): the dark selected-segment rule outranks every page rule; the Backtest's dead
  workspace-tab rules removed
- this report
