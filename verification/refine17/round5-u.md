# ROUND5-U report: Sector (UD462 B), the Universe dialogs (UD497 B), Broker P&L and RF34 (EXEC-REFINE-17DEC round 5, 2026-12-19)

Branch `refine17/round5-u`, from `6580fdc07` (claude/peaceful-allen-ntlwnr, main `265964f6` merged). No push, no deploy, no
Railway, no database. Every page was rendered from made-up data (the pages' fixtures). The shared records (ERRORS_AND_SOLUTIONS.md,
EXEC.md, PLAN.md, RECHECK.md, the ledgers, the KNOWN SLOP index, UI_TABLES_LAYOUT.md, the design system) are not edited:
their entries are proposed below. **Every change here was tested by its author only.**

The user's answers of 2026-12-19: UD462 "B samakan dengan kartu" (the Rotation map window's corner names and tints as the
card), UD497 "B satu bingkai untuk keduanya" (one frame for both Universe dialogs). U3 was added by the main agent during
the round: check Broker P&L's "Who holds the inventory" card for the RF34 class (UD487 C, the user 2026-12-19 on the
Terminal's Broker inventory window: "mulai dari 2018 saja agar tidak ada blank space merah spt terlampir").

| Item | Verdict | Commits |
|---|---|---|
| U1 UD462 B: the Rotation map window's corner names and tints as the card's, one place, 4.5:1 | done | `b3b10013e`, `f22dddd24` |
| U2 UD497 B: one frame for the Leaderboard's and Broker P&L's Universe dialogs | done | `3ecb51683`, `be144671b` |
| U3 RF34 class in Broker P&L: the inventory card (and the Close and avg cost card) opened on a stretch with no close | done (a defect, fixed) | `d47f69132`, `b52a6db97` |

## U1. UD462 B: the window's corner names and tints as the card's (done)

**Files:** `apps/edge-bff/sector/src/quad-colors.ts` (the one place), `src/cards/rot.ts`, `src/xv.ts`, `src/xv-rot.ts`,
`src/cards/rs.ts`, `src/styles/sector.css`; tests `tests/round5.test.ts` (new), `tests/check2.styles.test.mjs`,
`tests/follow3.styles.test.mjs`, `tests/look/refine17.mjs`.

**Root cause (verified in the code at `6580fdc07` and measured on the base build):** the card and the windows drew the
same corners from two sets of values.
- The card: `cards/rot.ts:17` `QT` (the names in the tag inks), `:18` `QB` (tints 7/8/6/6 % as `color-mix`), drawn at
  `:122` (tints) and `:125` (names, `700 10.5px`, 0.63 px spacing).
- The windows' scatter (`xv.ts scatterChart`, used by the Rotation map window and also by the stock momentum quadrant,
  Momentum and Beta and correlation windows): `xv.ts:628` `const QC = QUAD_CORNERS, QO = [0.06, 0.06, 0.05, 0.05]` (the hue
  at 6/6/5/5 % opacity) and `:643-648` (names `700 11px`, 0.55 px, in `QC[i]`, the hue itself). Measured on the base build:
  the window's names in the hue (WEAKENING `--amber-500`, the register's 2.6:1), its tints 6/6/5/5 %.
- The same mechanism (a quadrant's words written in its hue, not its tag ink) in two more places of the windows:
  `xv.ts:423` `qTag` with `sector.css:672` `.xv-qt{color:var(--qc)}` (the windows' Quadrant tags; measured on the base
  build, light: Weakening 2.79:1, Leading 3.57:1, Lagging 3.90:1) and `xv-rot.ts:101` (the Direction and speed window's
  angles; lowest 2.79:1 light). Their cards write both in the tag ink (`cards/rot.ts:32` `.rq`, the compass at `:288`).
- `sector.css:681-683` `.xv-ql`/`.xv-qbg`: svg rules that drew nothing since the canvas (EXEC-SMOOTH-SCATTER) and kept a
  third copy of the 6/6/5/5 % values (KS-23). `cards/rs.ts:15` `QFG`: a second copy of the tag-ink map.

**Class:** two surfaces of one chart drawing from their own values (KS-23), and a word written in a mark's colour under
4.5:1 (KS-06, design system rule 12).

**What it does now:** `quad-colors.ts` holds the look and draws it: `QUAD_TEXT` (a quadrant's words in `--green-tag`,
`--amber-tag`, `--red-tag`, `--blue-tag`), `QUAD_TINT_PCT` (7, 8, 6, 6) with `quadTint`, `QUAD_NAME` (700 10.5 px, 0.63 px),
`quadTints(k, plot, cx, cy)` and `quadName(k, q, text, x, y, anchor, tag)`. The card (`rot.ts`) and every window's quadrant
scatter (`xv.ts`) call these two; the windows' tags (`--qt` for the word, the dot keeps `--qc` the hue), the Direction
window's angles and the Relative strength tags (`QFG = QUAD_TEXT`) read `QUAD_TEXT`; the dead `.xv-ql`/`.xv-qbg` rules are
removed. Light and dark come from the tokens (dark: the tag inks are the theme's `--green`, `--amber`, `--red`, `--blue`).

Measured contrast now (the UD462 step, on their tints over the surface): light LEADING 5.07, WEAKENING 4.97, LAGGING 5.09,
IMPROVING 5.10 on the card and in the window alike; the window's tags 5.35-5.53; the angles at least 5.35. Dark 8.82, 9.12,
6.25, 7.01; tags 6.51-10.04; angles at least 6.51.

**Also changed by the same mechanism (to say to the user):** the stock momentum quadrant (Rotation), Momentum: horizon vs
horizon (Overview) and Beta and correlation (Pairs) windows use the same scatter, so their corner names are now in the tag
inks too (their bottom-right name was the same `--amber-500`; measured now on the stock quadrant window: 4.97-5.10:1 light)
and their tints 7/8/6/6 % instead of 6/6/5/5 %. The stock quadrant and Momentum cards draw their corner names in grey
(`--text-3`) with no tints (`cards/rot.ts:521`, `cards/ov.ts:159-161`); the Beta and correlation card draws no quadrants.
Whether those windows should follow their own cards instead is the user's decision (Open, 1). The name type in the windows
is the card's 10.5 px (was 11 px).

## U2. UD497 B: one frame for both Universe dialogs (done)

**Files:** `apps/edge-bff/shared/uni-frame.ts` (new, beside `shared/uni-picker.ts`), `shared/uni-picker.css` (the frame's
look, `.ugf`), `shared/uni-picker.ts` (comment); `leaderboard/src/dialogs.ts`, `src/words.ts`, `src/styles/leaderboard.css`;
`broker_pnl/src/controls.ts`, `src/words.ts`, `src/view.ts`, `src/styles/broker_pnl.css`; tests
`leaderboard/tests/uni_picker.test.ts`, `uni_picker_styles.test.mjs`, `tests/look/check.mjs`; `broker_pnl/tests/uni_picker.test.ts`,
`view.test.ts`, `tests/look/check.mjs`.

**Before (at `6580fdc07`):** the Leaderboard built its frame with its generic `frame()` (`leaderboard/src/dialogs.ts:106-107`:
title "Universe", a 26 px close button, the 28 px `.q` search of `leaderboard.css:224`, the sentence as a `<p>` under the
groups, Clear as a ghost button, "Apply" without a count; its edges `leaderboard.css:343-346`). Broker P&L built its own
(`broker_pnl/src/controls.ts:191-209`: `pk pkf pku`, the floating pickers' head with a grip, "Sector, industry and index"
and "Drag to move", no close button, the 32 px `.pk-q` search, Clear as the blue `.pk-clr` link, "Apply · n", dragged by
the head or any free area through `floatPicker`; the sentence only as the filter label's hover). Two frames for one dialog
(KS-23, KS-07).

**What it does now:** `openUniFrame` builds the one frame; both pages call it and draw the groups into its grid.
- Head (40 px): a grip, the title **Universe** (both openers say "Universe"), "Drag to move" (hidden at 640 px and under),
  a close button at the right; the head moves the dialog, kept 8 px inside the window (`uniClamp`). Nothing else moves it
  (a press in the search, on the sentence or on a list stays put).
- The search at the design system's input height (`--h-md`, 32 px) on the 12 px edges; its focus the soft shadow (rule 8).
- The groups (the round-4 body, unchanged, the Index group's "Members as of" note included), then the rule sentence
  "Picks in one group: any of them. Picks in two groups: both." under them.
- The foot: the match line ("72 of 72 stocks match"; the Leaderboard's zero sentence when nothing matches), then Clear,
  Cancel and Apply as one set of small buttons on one line at the right; a narrow window wraps between the line and the set.
  Apply counts the picks ("Apply · 2", "Apply · all"), as both pages' broker pickers do.
- Escape closes; Tab and Shift + Tab go round inside; the search takes the focus on a desktop only (the design system's
  dialog: no keyboard pops up on a phone; Broker P&L focused it on phones too before).
- Centred once the groups are drawn, kept inside the window on a resize (after the lists' own fit). In a window too short
  even for the lists' least room the dialog scrolls (`overflow:auto`, which `fitUni` also reads).
- Kept by each page: its choices and counts; its Apply rule (the Leaderboard turns Apply off when no stock would match,
  R-26); its picker class on the root (`pk`, `pk pku`: each page's close-all and Broker P&L's toggle find it); its close and
  focus back; Broker P&L's outside press (it closes the dialog, as its other floating pickers); the phone layout (one
  column under 600 px, the window less 16 px).
- One home for the words: `UNI_FRAME_WORDS` (title, drag, close, search, rule, Clear, Cancel, Apply, the match line).
  Broker P&L's filter hover reads the same rule sentence; the old `W.pick.uniTitle/rule/match` and `W.uni.panel/search/match`
  and the old frame rules (`leaderboard.css` `.pk.ugp-dlg …`, `broker_pnl.css` `.pku .pk-f`, `.un-n`, `.un-clr`) are removed;
  `PK_NO_DRAG` no longer lists `.ugp-list` (the Universe dialog is not a floating picker any more).

**How the frame now differs from each page's other pickers** (for the user):
- Leaderboard:
  - Broker: Chosen (the shared broker picker, `shared/broker-picker.ts`): the same head (grip, title, "Drag to move", ×,
    40 px), the same 32 px search and width (760 px). It differs in its foot: Cancel and Apply only, its Clear a blue link in
    its Selection head, its Apply without a count.
  - Nego + Cash Brokers (`frame()`): no grip and no "Drag to move" (its head still drags it), a 26 px close button, a 28 px
    search, 560 px wide, Clear a blue link in its Added head, "Apply · n". The Universe dialog no longer looks like it.
- Broker P&L:
  - The floating pickers (the Stocks table's ticker filter, a window's broker list): the same grip, title and "Drag to
    move", but no close button, dragged by any free area, Clear a blue link in their Added head, 520-640 px wide. The
    Universe dialog now has a close button, moves by its head only and has Clear in its foot.
  - Broker: Chosen (the shared broker picker): as on the Leaderboard.
  - The docked lists (the stock window's ticker list): no head; unchanged.

## U3. RF34 class in Broker P&L: the charts opened on a stretch with no close (done; a defect, fixed)

**The question (the main agent):** whether the "Who holds the inventory" card (`broker_pnl/src/cards.ts:410` draws
`prep.close.subarray(r.s0, …)`) can open on a period that starts before the stock's first close.

**Answer: yes, verified.**
- EDGE's 2016-2017 broker-only years never reach Broker P&L: a stock's answer starts at `BETA_FROM = '2025-01-02'` on the
  beta and 365 days back on the live site (`apps/edge-bff/app/broker_pnl.py:91-92`), after the prices begin (2 Jan 2018).
- But the page's sessions are the market's (the meta's, `model.ts` `prepareStock`, comment at `:115-127`), and a stock's
  close is NaN before its own first close ("before its first, NaN", `model.ts:127`). So a stock listed inside the period
  (an IPO in the last 3M, the default period; or inside a Custom range or the stock window's range), or one whose prices
  start after its broker rows, gave the card a stretch with no close at its left. Root cause: `cards.ts:416-417` the
  default view is the whole period (`FF`, `x0: 0`) and `:449` Reset returns to it; measured on the base build with the
  fixture (a stock whose closes start 20 sessions before the end of a 63-session 3M period): the close line began at x 478
  of a plot that starts at 60, two thirds of the chart blank.
- The same mechanism in the Close and avg cost card: `lw.ts:207` its default view, the last 63 sessions of the period, from
  the period's first session whatever the first close (base: a stock listed 15 sessions before the end opened at bar 0).
- Class: a chart of broker figures beside a price whose default view is taken from the broker dates (the period) alone
  (RF34, KS-02 a blank band, KS-21).

**What it does now:**
- `lw.ts` `closeStart(has, n, min = 4)`: the first of the period's sessions with a close, read from the data (never a date in
  code); 0 when the close is there from the start or there is none; never so late that fewer than 4 sessions (the chart's
  narrowest span) follow.
- The inventory chart (`cards.ts` `invHome`, built on `closeStart`; the card and its window, both `invChart`): its default
  view, Reset zoom and a double-click on the date axis start at the first close; its limits keep every session of the period
  (a zoom out or a move left reaches the older ones; the value axes still stretch three spans either way, as before). When
  lots held before the first close exist and are out of view, the date axis' title says so ("Lots held before the first
  close (26 Oct): zoom out to see them", or the short "Lots before the first close: zoom out" where the long one does not fit
  the plot); otherwise it stays "Session date". A stock whose close is there from the start draws exactly as before.
- The Close and avg cost card: its default view is the last 63 sessions or from the first close, whichever is later
  (`closeStart`, the same rule); the older sessions a zoom out away.

**Tests:** `broker_pnl/tests/rf34.test.ts` (new, 7: the close from the start, the close later than the broker data with
lots before it, a stock listed inside the period, a close in the last sessions, no close at all, the chart's wiring, the
Close and avg cost rule); the fixture's `?latep=<T>[:k]` (T's closes start k sessions before its last, its broker rows
kept) and `?ipo=<T>[:k]` (its broker rows start there too); look step RF34 (AAAA with closes from 20 sessions before the end:
the close at the plot's left edge, the axis title naming the earlier lots inside the plot, no Reset at rest; a zoom out shows
the older sessions with Reset; Reset returns to the first close; BBBB listed 15 sessions before the end; CCCC with its close
from the start unchanged; the window opened from the card; the Close and avg cost card opening at the same session). Red on
the base build: the close at x 477.7 and 517.8, the Close and avg cost card at bar 0.

**Not changed, the same mechanism, to decide (Open, 2):** the Leaderboard's stock window (`leaderboard/src/windows.ts:290-293`)
draws the last 60 sessions of the group's dates, with the stock's closes (`C.closesOn`) beside its net bars: a stock listed
inside those 60 sessions shows a blank stretch at the left. It is a fixed 60-bar chart (no zoom), so the RF34 rule would
draw fewer bars; not built without the user's word.

## Tests run

- vitest (after `npm run build`): Sector 22 files, 193 passed (new `round5.test.ts` 6; the style tests changed);
  Leaderboard 11 files, 116 passed, 1 skipped (new: one frame on two pages, 5 cases; the style test one case more);
  Broker P&L 19 files, 192 passed (new `rf34.test.ts` 7; the frame and no-drag cases rewritten). `tsc --noEmit` clean on
  the three pages.
- Builds: `npm run build` of Sector, Leaderboard and Broker P&L pass; `npm run build:fixture` of Sector and Broker P&L pass.
- Look checks (made-up data):
  - Sector `tests/look/refine17.mjs` UD462 light and dark (the card and the Rotation map window read from their canvases at
    2x: each quadrant's tint the commonest pixel of a 6 px patch inside its outer corner, each name the commonest of its
    opaque pixels; the window's Quadrant tags; the stock quadrant window's corners; the Direction window's angles) and UD422
    (its tints now the card's 7 %/6 %): pass. Red on the base build (tints 6/6/5/5 %, names in the hue, tags 2.79-3.90:1,
    angles 2.79:1).
  - Sector, the other checks on the new build: `windows.mjs` 16, `check1.mjs` 29, `check2.mjs` 30, `check3.mjs` 16,
    `v11.mjs` 17, `round2.mjs` 17, `select_hover.mjs` 4, `zoom_hover.mjs` 13: all passed.
  - Leaderboard `tests/look/check.mjs`: all 65 steps passed (58 before, 7 new UNI3). `tests/look/refine17.mjs`: all 17 passed.
    After `be144671b`: F5, UNI1-3 (15 steps) again, passed.
  - Broker P&L `tests/look/check.mjs` on the U2 build: all 211 steps passed (204 before, 7 new UNI3). After U3: RF34 and the
    124 chart, window, inventory, zoom and stock steps (`^(T[0-9]|F[0-9]|W[0-9]|LW|LU|IV|RF34|SW|ST|TZ|Z|UD441|UD450|R1|R2)`)
    passed; earlier the 66 inventory, zoom, window and timing steps after the first U3 commit; after `be144671b` UNI, UF and
    PP1 (20 steps) again, passed.
  - The new UNI3 steps (each page, the same FRAME_RULE): the frame's parts at 1440 × 900 and 1152 × 650 light and dark,
    390 × 844, 360 × 740 dark (the head 40 px with the grip, "Universe", the hint on a desktop only and × at its right; the
    search 32 px on the 12 px edges; the sentence under the groups, whole; Clear, Cancel and Apply small buttons on one line
    at the right edge, the match line clear of them; inside the window; Inter), after a tick (Apply · 1) and Clear; then the
    move by the head (kept inside the window), presses on the search, the sentence and a list that do not move it, Escape, ×
    and Cancel closing it with the focus back on the opener, Tab staying inside (Broker P&L: the outside press and the
    button's toggle too). Red on the base build: "no Universe dialog" (6 steps) and the move step.
- Python (`apps/edge-bff`): `pytest tests/test_broker_pnl_criteria.py tests/test_broker_row_look.py tests/test_c2_pagehide_reset.py
  tests/test_company_name.py tests/test_decisions_small.py tests/test_sector_colors.py tests/test_ui_consistency.py
  tests/test_leaderboard.py tests/test_broker_pnl.py tests/test_focus_ring.py tests/test_table_rove.py tests/test_storage_registry.py
  tests/test_seg_selected_dark.py tests/test_page_apps_wired.py`: 150 passed, 52 skipped, 1 failed in this container only
  (`test_broker_pnl.py::test_the_returns_file_is_relayed_like_the_others_and_the_name_rule_is_the_publishers` imports the
  publisher's `fnstamp`; with `PYTHONPATH=../terminal-publisher` it passes; the same as round 4; no file of it changed).
- `node scripts/check_image_imports.mjs --stages apps/edge-bff/Dockerfile`: the sector (47 files), leaderboard (40) and
  broker_pnl (44) stages hold every file their build reads (the new `shared/uni-frame.ts` included). `model.ts` (the
  broker-pnl-worker's copy) is not touched.
- No formula document's fingerprinted file changed (`SECTOR_FORMULAS.md`, `LEADERBOARD_FORMULAS.md`, `BROKER_PNL_FORMULAS.md`:
  their files are the publisher, terminal-api, the worker and the SQL). No new browser storage key. `git diff --check` clean.
- KNOWN SLOP probe (`docs/known-slop/probe/slop_probe.mjs`, `--root .ugf --click` the opener, made-up data at the published
  size; runner `/tmp/claude-0/s/171970430511/scratchpad/r5u/scripts/probe_uni.mjs`): on `3ecb51683` both dialogs had 2 FAIL rows,
  KS-36 control-row-lines-apart at 390 and 360 px (the foot's button set alone at the far right of its second line, 145.5 and
  115.5 px from the first line's edge), light, dark and `--shell`; fixed in `be144671b` (under 600 px the match line takes its
  line and the three buttons share the next edge to edge; UNI3 measures it). After: 0 rows at 1440, 1152, 390, 360 light and
  dark, the laptop widths 1152-1536 and `--shell` (an earlier run of every width; 390 and 360 re-run after the fix), on both
  pages, the focus walk included. The Sector windows draw on a canvas (the probe reads no canvas text): the UD462 step
  measures their names and tints.

Pictures (made-up data, not committed):
- U2, the one frame: `/tmp/claude-0/s/171970430511/scratchpad/r5u/lb/uni3-leaderboard-1440-light.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/lb/uni3-leaderboard-1440-dark.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/lb/uni3-leaderboard-1152-light.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/lb/uni3-leaderboard-1152-dark.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/bp/uni3-broker_pnl-1440-light.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/bp/uni3-broker_pnl-1440-dark.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/bp/uni3-broker_pnl-1152-light.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/bp/uni3-broker_pnl-1152-dark.png`.
  Before (round 4's two frames): `/tmp/claude-0/s/171970430511/scratchpad/uni/after-leaderboard-1440-light.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/uni/after-broker_pnl-1440-light.png` (and their 1152 and dark siblings there).
- U1: `/tmp/claude-0/s/171970430511/scratchpad/r5u/sector/ud462-card-light.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/sector/ud462-window-light.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/sector/ud462-card-dark.png`,
  `/tmp/claude-0/s/171970430511/scratchpad/r5u/sector/ud462-window-dark.png`.
- U3: `/tmp/claude-0/s/171970430511/scratchpad/r5u/bp/rf34-latep-home.png` (the card opening at the first close, 26 Oct,
  the axis naming the earlier lots), `/tmp/claude-0/s/171970430511/scratchpad/r5u/bp/rf34-ipo-home.png`.

## KNOWN SLOP checklist (the lines that apply)

- Step 0 probe (KS-01 … KS-08, KS-34, KS-35): fail found (KS-36 at 390 and 360 px on both dialogs), fixed in `be144671b`,
  then 0 rows at every width, light and dark, `--shell`, the focus walk (Tests run, above).
- KS-38 (mockup parity): no mockup for these items. n/a.
- KS-37 Inter: the pages load Inter; the checks wait for `document.fonts.ready`; UNI3 reads the frame's font (Inter). Pass.
- KS-36: the laptop widths 1152-1536 clean (the probe); on a phone the foot's two lines now share one edge (fixed,
  `be144671b`; UNI3 measures it).
- KS-01: the frame's title, hint, sentence, match line and buttons whole (UNI3 at six sizes; the sentence balanced); the
  inventory axis title takes the short words where the long ones do not fit the plot (RF34 measures it inside the plot).
  Pass.
- KS-02: the inventory card and the Close and avg cost card no longer open on a blank stretch (U3, the defect of this class
  found here; RF34). Pass after the fix (`d47f69132`, `b52a6db97`).
- KS-03: the Universe lists unchanged (UNI1, UNI2 pass on the new frame). Pass.
- KS-04: the frame inside the window at every size, after a drag past the edge and a resize (UNI1-3). Pass.
- KS-05: the frame kept in after a resize (UNI2's resizes on the new frame). Pass.
- KS-06: U1's words now 4.97:1 or more (rule 12), the fault fixed (`b3b10013e`); the frame's field focus the soft shadow, the
  keyboard ring grey (`.ugf :focus-visible` with `--focus-ring`), the ticks ink. Pass.
- KS-07: the Universe frame one module on both pages; its buttons the design system's `.btn.sm`. Pass (M988 fixed).
- KS-08: the window's corner names drawn only where no dot lies (unchanged rule); nothing over the frame's parts (UNI3).
  Pass.
- KS-09: a tick, a hover or a search moves nothing in the frame (UNI2's height check). Pass.
- KS-10: a tick keeps the list's scroll, node and focus (UNI2 on the new frame). Pass.
- KS-11: the inventory chart's stored view is keyed by stock, period and data (`dateView` key unchanged): a new stock opens at
  its own first close (RF34 switches AAAA → BBBB → CCCC). Pass.
- KS-12: no new storage key or `<html>` state; the frame's resize listener removes itself with the dialog. Pass.
- KS-13: no drag of a border or splitter added; the head drag moves the dialog per pointer event (as the shared broker
  picker); the Broker P&L timing guards pass (V3, V4, ST1). Pass.
- KS-21: the inventory axis says when lots before the first close are out of view. Pass.
- KS-23: one home for the quadrant look (`quad-colors.ts`), the Universe frame (`uni-frame.ts`), the close-start rule
  (`lw.ts closeStart`, used by both Broker P&L charts); the old copies removed (vitest guards). Pass.
- KS-24: the sibling paths: every window of the Sector page that draws quadrants (four through the one scatter, checked on
  two); both Universe openers (the filter bar and Broker P&L's stock window strip, UF2); the inventory card and its window,
  the Close and avg cost card (RF34). Pass; the Leaderboard stock window named as Open 2.
- KS-29: every new check red on the base build (UD462, UNI3, RF34). Pass.
- KS-30: comments say what the code does; the records' wording proposed below. Pass.
- KS-31: U1's side effect on three other windows and U3's Leaderboard place asked, not decided (Open). Pass.
- KS-14 … KS-20, KS-22, KS-25 … KS-28, KS-32 … KS-35, KS-39: not touched. n/a.

## Proposed ERRORS entries (range M987-M989)

- **M987 Sector: the Rotation map window wrote its corner names in the quadrant hue and tinted its quadrants 6/6/5/5 %, the
  card in the tag inks at 7/8/6/6 %; the windows' Quadrant tags and angles wrote a quadrant's word in its hue too.**
  Symptom (UD462, asked 2026-12-18; the user 2026-12-19: "B samakan dengan kartu"): the same corners looked different on the
  card and in its window; measured on the light theme: the window's WEAKENING about 2.6:1, its Weakening, Leading and
  Lagging tags 2.79, 3.57 and 3.90:1, the Direction window's angles from 2.79:1. Cause: two sets of values,
  `cards/rot.ts:17-18` (`QT`, `QB`) and `xv.ts:628` (`QO = [0.06, 0.06, 0.05, 0.05]` with the hue), `:643-648` (the names in
  the hue, 11 px); `xv.ts:423` with `sector.css:672` (tags) and `xv-rot.ts:101` (angles) in the hue; a dead third copy in
  `sector.css:681-683`. Solution: `quad-colors.ts` `QUAD_TEXT`, `QUAD_TINT_PCT`, `QUAD_NAME`, `quadTints`, `quadName`, drawn
  by the card and every window's quadrant scatter; the tags and angles in `QUAD_TEXT`; the dead rules removed; commits
  `b3b10013e`, `f22dddd24`. Lesson: two surfaces of one chart draw through one function, not two copies of its values; a
  quadrant's hue is a mark's colour (3:1), its words take the tag ink (rule 12). Classes KS-23, KS-06.
- **M988 Leaderboard and Broker P&L: the Universe dialog had two frames.** Symptom (UD497, asked 2026-12-18; the user
  2026-12-19: "B satu bingkai untuk keduanya"): the same dialog was "Universe" with a close button, a 28 px search and the
  rule under the groups on one page, "Sector, industry and index" with a grip, "Drag to move", a 32 px search, no rule and
  Clear as a blue link on the other. Cause: each page built its frame: `leaderboard/src/dialogs.ts:106-107` (its `frame()`,
  `leaderboard.css:224`, `:343-346`) and `broker_pnl/src/controls.ts:191-209` (the floating pickers' head, `broker_pnl.css:65`,
  `:72`, `:560`). Solution: `shared/uni-frame.ts` `openUniFrame` and `UNI_FRAME_WORDS`, its look in `shared/uni-picker.css`;
  commit `3ecb51683`. Found in this build by the probe before the report: on a phone the new foot left its button set alone
  at the far right of its second line (KS-36, 145.5 px at 390), fixed in `be144671b`. Lesson: what two pages show alike lives
  in one module, the frame with the body; a foot that may wrap is tried at the phone widths. Classes KS-23, KS-07, KS-36.
- **M989 Broker P&L: the inventory card and the Close and avg cost card opened on a stretch with no close when the period
  started before the stock's first close.** Symptom (found by U3, the RF34 class the user reported on the Terminal
  2026-12-19: "mulai dari 2018 saja agar tidak ada blank space merah"): a stock listed inside the 3M period (or whose prices
  start after its broker rows) drew its close from x 478 of a plot starting at 60 (made-up data, 20 of 63 sessions with a
  close); the Close and avg cost card opened at the period's first bar. Cause: `broker_pnl/src/cards.ts:416-417, :449` (the
  default view and Reset the whole period, `x0: 0`) and `lw.ts:207` (the last 63 sessions from the period's start), whatever
  the first close; the closes are NaN before the stock's first (`model.ts:127`). Solution: `lw.ts closeStart` (the first
  session with a close, from the data), used by `cards.ts invHome` (default view, Reset, axis double-click; the limits keep
  every session; the date axis names earlier lots out of view) and by the Close and avg cost card's default view; commits
  `d47f69132`, `b52a6db97`. Lesson: a chart of broker figures beside a price takes its default view from where both exist,
  not from the period alone; try it with a stock listed inside the period. Classes KS-02, KS-21 (RF34).

## Proposed re-check ledger rows

- `fix/refine17-ud462-quad-look` (`b3b10013e`, `f22dddd24`; Sector, the Rotation map card, the windows' quadrant scatter,
  their Quadrant tags and the Direction window's angles), status `waiting`, finding M987 as written above; tested by its
  author with `tests/round5.test.ts` and `tests/look/refine17.mjs` "UD462", "UD422".
- `feature/refine17-ud497-uni-frame` (`3ecb51683`, `be144671b`; the Leaderboard's and Broker P&L's Universe dialogs), status `to_check`,
  finding: "one frame for both Universe dialogs: the head (grip, Universe, Drag to move, ×) moves it; the 32 px search; the
  rule under the groups; Clear, Cancel and Apply one set; each page's Apply rule, close, focus back and outside press kept";
  tested by its author with both pages' UNI1, UNI2, UNI3, F5, UF1, UF2, PP1 steps and the vitest cases. (M988 is the same
  change seen as the duplication it removes: one row is enough; the main agent may add `fix/refine17-uni-frame-one` for
  M988 if every ERRORS entry needs its own.)
- `fix/refine17-rf34-broker-pnl` (`d47f69132`, `b52a6db97`; Broker P&L, the inventory card and window, the Close and avg cost
  card), status `waiting`, finding M989 as written above; tested by its author with `tests/rf34.test.ts` and the look step
  RF34.

## Needs from others

1. `UI_TABLES_LAYOUT.md` (main agent), section 5, the Universe picker's row (round 4's proposal): add "its frame one module,
   `shared/uni-frame.ts` (UD497 B, 2026-12-19): head 40 px, search 32 px, the rule under the groups, Clear, Cancel, Apply one
   set; each page's look check UNI3".
2. `CHART_INTERACTIONS.md` (main agent), C5 (the default view and its reset), its compliance table: "Broker P&L inventory
   chart and Close and avg cost chart: the default view starts at the stock's first close when the period starts before it
   (RF34, `lw.ts closeStart`; look step RF34)".
3. `.claude/skills/edge-design-system/SKILL.md` (main agent, with the claude.ai copy as its README says), "Sectors": after
   "On the Sector Rotation map (card and window, one rule: `cards/rot.ts` `rotFill`) …" add: "Its quadrants' corner names,
   tags and angles take the tag inks and its tints 7/8/6/6 % of the quadrant hue, one look for the card and every window
   (`sector/src/quad-colors.ts` `quadTints`, `quadName`, `QUAD_TEXT`; UD462 B)."
4. `docs/known-slop/KNOWN_SLOP.md` (main agent): examples M987 (KS-23 "two surfaces of one chart with two copies of its
   values", KS-06 "a quadrant's words in its hue"), M988 (KS-23, KS-07), M989 (KS-02 "a chart of broker figures that opens on
   the stretch before the stock's first close"), and their Index rows.
5. `EXEC.md` register: UD462 and UD497 built on this branch; RF34's class in Broker P&L fixed (commits above).

## Open (for the user, with context)

1. **The other quadrant windows of the Sector page.** What it is: three more expand windows draw quadrant corners (their
   names in the corners, a tint per quadrant) with the same chart code as the Rotation map window: the stock momentum
   quadrant (Rotation tab), Momentum: horizon vs horizon (Overview tab) and Beta and correlation (Pairs tab). Facts: with
   UD462 B they now write their corner names in the tag inks at 4.97-5.10:1 (their bottom-right name was the same amber at
   about 2.6:1, under the 4.5:1 of rule 12) and tint 7/8/6/6 %, as the Rotation card; the stock quadrant and Momentum cards
   write their corner names in grey (`--text-3`) with no tints, and the Beta and correlation card has no quadrants. Why now:
   UD462 B named only the Rotation map window; the other three changed with it because they share its code. Options: A keep
   (every window one quadrant look, the Rotation card's); B the stock quadrant and Momentum windows as their own cards (grey
   names, no tints), the Beta and correlation window as A.
2. **The Leaderboard's stock window and a stock listed inside its 60 sessions.** What it is: the window of a Flow or
   Participants panel shows a picked stock's last 60 sessions of net buying (bars) with its close. Facts:
   `leaderboard/src/windows.ts:290-293` takes the 60 sessions from the group's dates; a stock listed inside them has no close
   and no net before its listing, so the chart's left part is blank (the RF34 class); the chart does not zoom. Options: A keep
   60 sessions (the blank part shows the listing); B start at the stock's first close (fewer bars for a new stock).

## Commits

- `b3b10013e` UD462 B: the Rotation map window's corner names and tints as the card's, from one place (quad-colors.ts), the quadrant words in the tag inks (round5-u U1)
- `f22dddd24` UD462 look step: the Direction and speed window's angles in the tag inks at 4.5:1 too (2.79:1 on the base build) (round5-u U1)
- `3ecb51683` UD497 B: one frame for both Universe dialogs (shared/uni-frame.ts), the Leaderboard's and Broker P&L's (round5-u U2)
- `d47f69132` RF34 class (round5-u U3): Broker P&L's "Who holds the inventory" card and window open where the stock's close starts
- `b52a6db97` RF34 class (round5-u U3): the Close and avg cost card opens at the first close too, one rule with the inventory chart (lw.ts closeStart)
- `be144671b` Universe frame on a phone: the match line on its own line, the three buttons edge to edge on the next (KS-36, found by the probe at 390 and 360 px) (round5-u U2)
- this report
