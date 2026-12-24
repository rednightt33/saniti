# ROUND4-S: the shell and the Radar (EXEC-REFINE-17DEC round 4, 2026-12-18)

The user's go 2026-12-18: "Sesuai, bangun semua" (RF26-RF30, UD483-UD486, UD488 A). Branch `refine17/round4-s` from
`15d9ab836`. No push, no deploy, no Railway or database change; the browser tests ran on two disposable local Postgres
instances (ports 55457, 55458), stopped and removed at the end. Every figure below comes from made-up data (the Live
harness's fakes, the Radar's made-up files); no market data in Git. The shared records are not edited: their entries are
proposed below. **Every fix and feature here was tested by its author only.**

| Item | Verdict | Commits |
|---|---|---|
| RF29 the menu's selected ribbon at the right | done | `f91d1ff10` |
| RF30 the shell's part (menu and tabs hidden on the Terminal, shown at the edges, pins) | done | `941e22600`, `3bd9f1df7` |
| UD488 A (ERRORS M981) the Radar Candidates table's side cue | done | `8261ecdee`, `2ecaf39f0` |
| M967 (found) the Radar's copied column heads off their columns | fixed | `08a03a7a1` |
| M968 (found) the ribbon a 2 px dash on a short window | fixed with RF29 | `f91d1ff10` |
| M969 (found) the menu runs past the bottom of a short window | open, asked (Q2) | none |
| M970 (found in this build) the first UD488 build let rows show through the stuck head | fixed before the report | `2ecaf39f0` |

## 1. RF29: the selected ribbon at the menu's right edge

- **What changed:** `apps/edge-bff/static/index.html` `.side-nav>button.active::before` (was line 9984: `left:-8px;
  top:10px; bottom:10px; border-radius:0 3px 3px 0`). It is now `right:-8.5px; top:50%; height:20px; margin-top:-10px;
  border-radius:3px 0 0 3px`.
  - The button is 40 px in the menu's 55 px content box (56 px less its 1 px border), so 7.5 px from each side.
  - The ribbon's outer edge lies on the menu's outer edge (56 px), over the border, next to the page.
  - Its rounded corners face the item (mirrored). One rule for every page; the dark theme takes its ink by `var(--text)`.
- **The menu's other selected marks:**
  - `side-actions` (admin, support, settings) mark their state with a background only. They have no ribbon to move:
    unchanged.
  - `side-stats` hides the ribbon (`display:none`): unchanged.
  - The phone's pages menu is another component: unchanged.
- **M968 (found while building, fixed in the same rule):**
  - **Symptom:** at 1366 × 657 (the 14" laptop of the RF30 mockup) the page buttons are squeezed to their 22 px icon.
    There `top:10px; bottom:10px` left the ribbon a 2 px dash (measured: `base_1366.png`).
  - **Cause:** index.html:9984 sized the ribbon by insets from a button whose height follows the window. The menu
    (index.html:9978, `display:flex; flex-direction:column; gap:6px`) shrinks its page buttons on a short window.
  - **Fix:** a fixed 20 px height in the button's middle. At 40 px it is the same 10-30 px band as before.
- **Tests:** `apps/edge-bff/tests/test_terminal_room_browser.py`:
  - `test_the_ribbon_at_a_laptops_height_and_a_large_screen`: Monitor, Screener and Radar at 1366 × 657 and 1440 × 900,
    light and dark.
  - The Terminal (shown and pinned), the Screener and dark checks inside `test_the_terminal_room_on_the_beta`.
  - The visitor's Terminal on the live configuration.
  - Each check reads the pseudo-element's computed box:
    - its right edge on the menu's right edge (±0.5 px), 3 px wide, 20 px tall, centred on the button (±0.5 px);
    - radius `3px 0px 0px 3px`, its colour the menu's ink.

## 2. RF30, the shell's part

**Behaviour built** (the user's design read back before the go; UD486 "selalu di terminal, tapi ada opsi PIN kali ya
baik panel kiri dan atas (tab)"):
- **Where:** on the Terminal only: `TerminalPage` (the visitor's too) and a workspace tab showing the Terminal. Not on a
  phone, other pages or the Monitor. The left menu (56 px) and the tab strip (48 px) are hidden from the start, and the
  Terminal's frame takes their room.
- **State:** written before the first paint (an effect of the render that draws the page), so the frame starts at its
  full size.
  - Measured at 1366 × 657: the frame is 0,0 to 1366,657. With the tabs pinned it is 0,48 to 1366,657. With both pinned
    it is 56,48 to 1366,657, as today.
- **Reveal:** a part slides in (160 ms, none with reduced motion) over the page, with no relayout of the frame:
  - when the pointer rests 300 ms (`ROOM_REVEAL_MS`) with no button pressed in a band along the window's left edge (menu,
    4 px) or top edge (tabs, 6 px);
  - when the keyboard's focus enters it (a focus the browser marks `:focus-visible`; a focus given by script after the
    mouse shows nothing).
- **Hide:** 300 ms after the pointer leaves it (`ROOM_HIDE_MS`). It stays while the keyboard's focus is in it or a pop of
  it is open (the account menu, a tab's right-click menu, a tab being dragged).
- **Pins:** each part has a pin.
  - Look: 16 px icon, design system stroke 1.6, `aria-pressed`, the selected state `--sel` when pinned.
  - Words: "Pin menu" / "Unpin menu" (the menu's tooltip), "Pin tabs" / "Unpin tabs" (the strip's title).
  - Place: the menu's pin is under the logo; the strip's is at its right end.
  - Pinned, the part stays and the frame makes room. Unpinned under the pointer, it stays until the pointer leaves.
  - Kept per browser in `edge-terminal-pins` (`{menu, tabs}`), a `browser` key of `shared/edge-session.ts`.
- **Live site:** it has no tabs, so its Terminal hides the menu alone (no `data-room-tabs`).
- **Mechanism** (`apps/edge-bff/static/edge-app.js` `room`):
  - The state is on `<html>`: `data-room-menu` and `data-room-tabs` are `hidden`, `shown` or `pinned`, and absent off the
    Terminal. The shell's menu in `#root` and the tabs' host outside it follow one value; the look is in
    `static/index.html` (the RF30 block after `.ws-toast`).
  - Hidden is moved off the window, not `display:none` or `visibility:hidden`, so the keyboard's focus still reaches it.
  - Shown has the shell's side-panel shadow (`.edge-side-chat`'s, mirrored).
  - **Reading the pointer:** over the Terminal's frame the top document gets no event (ERRORS M611). The pointer is read
    in every same-origin frame document:
    - documents found at the start and on each tab change;
    - documents found when the pointer enters an iframe (the Terminal's own chart frames);
    - a frame's next document, read when it loads.
    - Its position is taken to the window's coordinates by the frames' offsets, read only when the document's own
      coordinates are near an edge, so a move costs no layout read.
    - Nothing is laid over the frame while a part is hidden: the Terminal keeps every click and drag at its edges.
    - A backup: the pointer leaving a shown part in the top document counts as elsewhere, for a frame whose document is
      not read yet (one still loading).
- **Files:**
  - `static/edge-app.js` (`room`, `Shell` prop `terminalRoom`, the menu's pin, `wsLink.pinIcon`).
  - `static/index.html` (RF30 block).
  - `static/edge-labels.js` (`shell.pinMenu/unpinMenu`, `workspace.pinTabs/unpinTabs`).
  - `shared/workspace-tabs.ts` (the strip's pin, drawn from the shell's `pinIcon`: one home for the drawing).
  - `shared/edge-session.ts` (the key).
  - `static/edge-session.js` and `static/edge-workspace.js` (rebuilt with `node shared/build-shell.mjs`;
    `catalog/storage_sync.json` unchanged: a `browser` key is not synced).
- **The menu's height on the Terminal:** in the Terminal's menu the gaps are 4 px in place of 6, so the pin's 24 px row
  costs nothing: the visitor's menu has 14 gaps, 28 px less, against the pin's 24 px row and its 4 px gap. At
  1366 × 657 the live visitor's last button stays inside the window (asserted by the test). It ended at 647 px before
  the pin; by the sum above, it still does.
  The beta admin's menu ran past the bottom before this work and still does (M969, below): its last button at 774 px
  against 778 px before.

**The edge rule (agreed with ROUND4-T through this report):**
- The bands stop short of the Terminal's controls. Measured in the Terminal's frame at 1366 × 657: its drawing tools
  start 4 px from the frame's left edge, its toolbar's first button 6 px from its top, and its own Statistics fold is off
  the frame (left −14 px, hidden in EDGE). So the bands are x < 4 and y < 6 in the window.
- The Terminal keeps receiving every pointer event there. The only effect is that a pointer resting 300 ms inside a band
  opens the part over the Terminal.
- ROUND4-T keeps the Terminal's clickable controls at least 4 px from the frame's left edge and 6 px from its top
  (section 7).

**Mockup comparison (KS-38)**, at 1366 × 657 side by side with `rf30/p2.png`, `p2_hover_left.png` and
`p2_hover_top.png`:
- Same: the hidden state; the menu and the strip sliding in over the page; the shadow; the menu's order (logo,
  Statistics, pages, actions).
- Different, each by the user's later decisions:
  - the ribbon is on the right (RF29);
  - the pins (UD486 came after the mockup): the menu's under the logo, the strip's at its right end.
  - The Terminal inside (the logo in place of the footer, RF28's scale) is ROUND4-T's.
- Build pictures:
  - light: `r4s/build_hidden.png`, `r4s/build_hover_menu.png`, `r4s/build_hover_tabs.png`;
  - pinned: `r4s/room_both_pinned.png`, `r4s/room_tabs_pinned.png`;
  - dark: `r4s/build_dark_menu.png`, `r4s/build_dark_tabs.png`;
  - close-ups: `r4s/zoom_menu_pin.png`, `r4s/zoom_strip_pin.png`, `r4s/zoom_ribbon.png`.
  - All are under `/tmp/claude-0/s/171970430511/scratchpad/`. The main agent's 1:1 check against the mockup before the
    deploy is still due (EXEC: "cek 1:1 dengan mockup RF30 ... oleh agen utama").

**Tests** (`apps/edge-bff/tests/test_terminal_room_browser.py`, new, 4 tests):
- the constants and the words;
- the room on the beta with tabs at 1366 × 657:
  - hidden at the start, with the frame full;
  - the left edge after the delay, not at once, over the page;
  - staying over the menu, hiding after the pointer leaves;
  - a pointer passing by, and a rest on the Terminal's first column of controls (x = 4) or toolbar (y = 6): nothing;
  - a drag ending at the edge: nothing;
  - the top edge;
  - the keyboard: a script focus after the mouse shows nothing, Tab shows the menu then the strip, a click in the
    Terminal hides both;
  - both pins and their words, aria-pressed, the frame's room, the stored value, a reload;
  - the Screener unchanged (no room, no pins, the menu and the strip in place);
  - unpinning under the pointer;
  - a second Terminal tab's new frame;
  - a frame made inside the Terminal's frame after the start (a chart cell);
  - dark;
  - a phone (no room);
- the RF29 ribbon test above;
- the live site without tabs, for a visitor and a registered account.

Two older browser tests worked the menu on the Terminal and failed with the room (Playwright: "element is outside of the
viewport"):
- `tests/test_support_browser.py` now brings the menu out at the left edge as a person does (`e2e_people.reveal_menu`);
- `tests/test_workspace_tabs_browser.py` pins both parts (`e2e_people.PINNED_ROOM`, an init script) and keeps testing
  the tabs as before.
- Every other browser test passed unchanged: the whole browser suite ran twice, the second time 346 passed, 1 skipped.

## 3. UD488 A (ERRORS M981): the Radar Candidates table's side cue

- **Verified cause:**
  - `apps/edge-bff/radar/src/app.ts:342` (at `15d9ab836`) draws the Candidates table in `.tbl-wrap`, which
    `radar/src/styles/radar.css:713` sets to `overflow:auto`.
  - It had no side cue, while the board's rows had one (`app.ts:261`, EXEC-RADAR-VIEW R-V1). KNOWN SLOP KS-04.
- **Fix** (a shared mechanism inside the Radar: no shared module for a side cue exists in `shared/`; Sector,
  Corporate Actions and the Radar's board each had their own copy):
  - `app.ts` `sideCue(box, also)`: `xs-r` while more lies to the right, `xs-l` once scrolled from the left, none at the
    scroll's end. It is read again on a scroll and on a change of the box's or its content's size (ResizeObserver: a
    resize, logos arriving). The board's rows had no reading after a resize (KS-05); they use it too now.
  - `radar.css`: the board's 40 px fade (a mask) on `.ct .tbl-wrap`.
  - The column heads copied under the stuck head (`.ct-head .sth`) take the same cue, painted: two bands of the card's
    colour (`.sth-fl`, `.sth-fr`) that stick at the copy's edges while it scrolls with the table.
- **M970 (my own first build, caught before this report by the KNOWN SLOP probe):**
  - The first build (`8261ecdee`) masked the copy like the table.
  - The probe's sticky band check then measured rows showing through the stuck head (KS-36
    `sticky-head-lets-rows-through`, 1440 and 1152). A masked copy is see-through.
  - Fixed in `2ecaf39f0` with the painted bands above. The look check now also requires the copy unmasked and the band
    covered; a mask on the copy fails it (checked).
- **M967 (found while building, the same mechanism, fixed):**
  - **Symptom:** after a sideways scroll of the table, then a scroll down that sticks the head, the copied column heads
    stood at the table's start: 136-138 px off their columns at 1440, 84 px at 1152. The same on the code before this
    branch (measured).
  - **Cause:** `app.ts:381` synced the copy's `scrollLeft` on the table's scroll only, while `radar.css:1021-1022` keeps
    the copy `display:none` until the head sticks, so a scroll set while it was hidden never reached it.
  - **Fix:** `app.ts` `mark()` gives the copy the table's `scrollLeft` when the head becomes stuck.
- **Made-up rows as wide as the real ones:**
  - `radar/tests/fixture/madeup.ts` makes made-up Radar files in the browser for the fixture build (`?data=madeup`,
    `?data=wide`). So a look check needs no rehearsal files; the folder of saved files is in no worktree here.
  - `wide`: names as long as real ones, stocks found by several filters (one "Also in" badge each), amounts in trillions.
  - It gives 1209 px of columns in a 934 px card at 1440, and 1042 px at 1152. The beta measured 1160 px in 938 and 1046.
  - `radar/tests/bundle.test.mjs`: none of it in the production bundle.
- **Tests** (`radar/tests/look/check3.mjs`, 10 new steps, each failing without its fix, checked):
  - UD488 A at 1440, 1152 and 390, light and dark: the fade at the start, both sides in the middle, the left alone at
    the end with every badge inside the card, back at the start; the copied heads' bands at their edges, unmasked; no row
    through the stuck head (the probe's `stickyBands`).
  - A table that fits has no fade.
  - The cue follows a resize from 1152 to 2560 (fits) and back.
  - M967 at 1440 and 1152 (the middle, the end, the start).
  - Pictures (made-up data): `r4s/radar_wide_1440.png`, `r4s/radar_cue_{start,end,stuck}_{light,dark}.png`.

**Other pages' tables that scroll sideways without a cue (measured, not changed):**
- **How:** each page's fixture build on made-up data, its first view only (no window or tab opened). The shell's page
  frame size was used: 1384 × 852, 1310 × 609, 1096 × 672, and 390 × 844. A scroll box counts when its `scrollWidth`
  exceeds its `clientWidth`; "no cue" means no mask or fade on it or above it. Script:
  `/tmp/claude-0/s/171970430511/scratchpad/r4s/sideways_probe.mjs`.

| Page · table | 1440 | 1366 | 1152 | 390 | cue |
|---|---|---|---|---|---|
| Screener · results (`#resPane > .tbl-wrap`) | fits | 25 px past a 541 px box | fits | 225 px past 341 | none; a classic scrollbar where the system draws one (none on macOS until scrolled) |
| Broker P&L · stocks (`#stk > .tbl-wrap`) | fits | 78 px past 1236 | 292 px past 1022 | 966 px past 348 | none; scrollbar as above |

- With a cue already: Sector (390), Corporate Actions, and the Radar's board.
- No sideways scroller in the first view: Overview, Watchlist, Backtest, Admin.
  - The Backtest's `#wrap` at 390 is an off-screen drawer (left 396 px), not a table.
- Not measured: Leaderboard (its fixture needs the data agent's samples, kept outside Git), Alerts and Pattern Scan (no
  fixture build).
- The Screener's figures are cut at the box's edge at 1366 (`side_screener_crop.png`).

## 4. Tests run (all pass on the last commit unless said)

- `apps/edge-bff`, pytest with Chromium and a local Postgres:
  - `tests/test_terminal_room_browser.py`: 4 passed.
  - `tests/test_radar.py tests/test_c3d_watchlist_radar.py tests/test_terminal_room_browser.py
    tests/test_storage_registry.py tests/test_3f_public_bundles.py tests/test_releases.py`: 64 passed (final run).
  - `tests/test_support_browser.py tests/test_workspace_tabs_browser.py tests/test_storage_registry.py
    tests/test_3f_public_bundles.py tests/test_releases.py tests/test_shell_files.py tests/test_shell_badges.py`:
    58 passed.
  - `tests/test_focus_ring.py tests/test_ui_consistency.py tests/test_shell_*.py tests/test_storage_registry.py
    tests/test_example_storage.py`: 105 passed.
  - Every browser test file (`grep -l "playwright\|chromium" tests/test_*.py`), all pages built:
    - run 1 (before the two older tests were adapted): 2 failed, the support and workspace tests (section 2);
    - run 2 (at `3bd9f1df7`): 346 passed, 1 skipped.
- `node shared/build-shell.mjs --check` (from `apps/edge-bff`): the three files match.
- `apps/edge-bff/radar`:
  - `npm run build`: ok; `npm run build:fixture`: ok.
  - `npx vitest run`: 2 files, 9 tests passed.
  - `node tests/look/check3.mjs`: 45 steps passed. The existing steps ran on made-up files from
    `scratchpad/wave1/s3/gen/radar_fixture.mjs` in the ignored `tests/fixture/data` (removed afterwards).
  - `node tests/look/view.mjs`: 29 steps passed.
- The Terminal was built (`npm run build`) for the harness only; nothing of it changed.

## 5. KNOWN SLOP checklist (`docs/known-slop/CHECKLIST.md`) on what this branch built

**0. First pass with the probe**
- **KS-01, KS-02, KS-03, KS-04, KS-06, KS-08, KS-34, KS-35:**
  - Shell: the probe's measures ran on the shell's Terminal in four states (hidden, menu shown, tabs shown, both pinned)
    at 1440, 1152-1536 (32 px steps) and 1366, light and dark. 1912 rows:
    - 1860 are the hidden parts off the window, by design. The probe has no notion of a part hidden on purpose; it is
      moved off the window so the keyboard still reaches it.
    - 52 are the account button cut at the window's bottom in the shown and pinned states at 720 px and lower. This is
      M969, the same before this work.
    - No other fail. No icon off its badge's middle (the pins). No blue mark.
  - Radar: `slop_probe.mjs` on `?data=wide#/filter/S1`, light and dark, gave the same 31 rows on this branch as on the
    code before it (diffed). Those fails are not of this work:
    - KS-03 on the page's own scroll box `main#view` (3.7 px at 1440, a page scroller);
    - KS-06 on the "entered on this date" chips `.tkc`, whose blue border is their data colour;
    - KS-36 control-row-lines-apart on the head's `div.actions` at 390 and 360.
    - The KS-36 sticky band rows of the first UD488 build (M970) are gone.

**1. Layout and look**
- **KS-38:** compared with the mockup (section 2); the main agent's side-by-side for the user is still due before the
  deploy.
- **KS-37:** pass. The shell and the Radar draw in Inter; no new text font.
- **KS-36:** pass for the new parts; the probe found nothing new at the laptop widths.
- **KS-01:** pass. "Pin menu" and "Unpin menu" in the menu's one-line tooltip; the strip's words in its title.
- **KS-02:** not applicable (no new row of controls beside a list or chart).
- **KS-03:** not applicable (no new scrolling list).
- **KS-04:** pass. The Radar table shows its cue. The hidden menu and strip are off the window by design, and reachable
  by the pointer at the edge and by the keyboard. The menu running past a short window is M969 (open).
- **KS-05:** pass.
  - The Radar's cue is read after a resize (tested 1152 to 2560 to 1152).
  - The room is read again on each render.
  - The frame's box was measured after each pin.
- **KS-06:** pass.
  - The pins' pressed state is `--sel`; their focus is the grey `--focus-ring`; no blue.
  - The ribbon is ink in both themes (tested).
- **KS-07:** pass.
  - The pins are the design system's small icon button (26 px), with the shell's own pin drawing.
  - The cue is one function for the Radar's two scrollers.
- **KS-08:** pass. A shown part lies over the page with a shadow; nothing of the Terminal is hidden under a part while
  it is hidden.
- **KS-09:** pass. A reveal moves nothing (the frame's box is unchanged, tested); the cue changes no size.
- **KS-34:** pass (probe, the pins).
- **KS-35:** pass (no code shown).

**2. Interaction and page state**
- **KS-10:** pass.
  - A pin keeps its focus: the menu's pin is the same node after the render, the strip's is static.
  - The Radar's sideways scroll is kept by the copy (M967).
- **KS-11:** pass. A shown part ends when the pointer leaves, when the page changes (room off), or on a phone. A tab
  change keeps what the pointer holds.
- **KS-12:**
  - The new browser key is in `STORAGE`, with `build-shell.mjs` run. The pins are kept per browser, across accounts, by
    design (`browser`).
  - The new `<html>` states are the shell's, not the Terminal's, so `terminal/tests/data/life.test.ts` does not apply.
  - A render twice is idempotent (`room.set`).
- **KS-13:** pass. Each move costs two short selector checks; frame offsets are read only near an edge.

**3. Figures and data (KS-14 to KS-22):** not applicable (no figure changed).

**4. One rule in many places**
- **KS-23:** pass.
  - The pins' state, words and drawing have one home (`room`, `ROOM_PIN_D` given to the strip).
  - The Radar's cue has one function. The other pages' own copies (Sector `ui.ts:89`, Corporate Actions `app.ts:239`) are
    listed for a shared module (section 7).
- **KS-24:** the sibling paths:
  - In the room: `TerminalPage` (an account and a visitor) and the workspace tab.
  - Kept out:
    - the Terminal's lock page (no chart);
    - the Terminal's example page (Q4);
    - the phone;
    - the other pages.
  - The live configuration without tabs is tested.

**5. Access (KS-25 to KS-27):** not applicable. Rights and services are unchanged; both sites' shells load this code (the
live site has no tabs, tested).

## 6. Proposed records (for the main agent)

**ERRORS entries** (range M967-M971):
- **M967 — Radar: the copied Candidates column heads off their columns after a sideways scroll** (found 2026-12-18 by
  ROUND4-S building UD488 A; fixed in `08a03a7a1` on the branch, not deployed; tested by its author only).
  - **Symptom:** 136-138 px off at 1440, 84 px at 1152, after a sideways scroll then a scroll down. The same before this
    branch.
  - **Cause:** `radar/src/app.ts:381` (at `15d9ab836`) synced the copy on the table's scroll only; `radar.css:1021-1022`
    hides the copy until the head sticks.
  - **Solution:** `mark()` syncs on sticking.
  - **Class:** KS-11 (a view state not carried when its part shows), KS-05.
  - **Lesson:** a copy shown later takes its source's state when it shows, not only on the source's events.
- **M968 — the left menu's selected ribbon a 2 px dash on a short window** (found 2026-12-18 by ROUND4-S building RF29;
  fixed in `f91d1ff10`; tested by its author only).
  - **Symptom:** at 1366 × 657 the page buttons are 22 px tall and the ribbon `top:10px;bottom:10px` was 2 px.
  - **Cause:** `static/index.html:9984` sized the ribbon by insets of a button that the menu (`:9978`, a shrinking flex
    column) squeezes.
  - **Solution:** a fixed 20 px height in the middle.
  - **Class:** KS-01 (squeezed), KS-36 (measured only at the listed sizes).
  - **Lesson:** a mark's size never follows a box that shrinks with the window.
- **M969 — the left menu runs past the bottom of a short window** (found 2026-12-18 by ROUND4-S measuring RF30; open, Q2;
  owner the main agent; trigger the user's answer).
  - **Symptom** (beta, the admin):
    - at 1366 × 657 on the Terminal the menu's last button ends at 778 px before this work and 774 after; theme,
      settings and account are unreachable;
    - at 1152 × 720 on the Terminal: settings and account;
    - on other pages at 657 the account button is cut by 12 px.
    - The live site's visitor and account fit (647 px, measured before this work; the visitor's still inside the window
      with the pin, tested).
  - **Cause:** `static/index.html:9978` `.side-nav` is a fixed flex column with no overflow handling. Its page buttons
    shrink to their 22 px icon and the rest runs past the window. The tooltips (`[data-tip]::after`) and the account menu
    are drawn outside the menu, so `overflow:auto` alone would cut them.
  - **Class:** KS-04, KS-36.
- **M970 — UD488 A's first build let the rows show through the stuck Candidates head** (found 2026-12-18 by ROUND4-S's
  KNOWN SLOP probe run before the report; fixed in `2ecaf39f0` on the branch, never deployed; tested by its author only).
  - **Symptom:** `sticky-head-lets-rows-through` at 1440 and 1152 with the wide made-up rows.
  - **Cause:** `8261ecdee` masked the copied heads (`.ct-head .sth`) like the table, and a masked box is see-through.
  - **Solution:** painted bands, sticky at the copy's edges.
  - **Class:** KS-36.
  - **Lesson:** a cue on a part that covers others is painted, never a mask.
- **M981:** status to "fixed in `8261ecdee` and `2ecaf39f0` on the branch, not deployed; tested by its author only"
  (UD488 A).

**Re-check ledger rows:**
- `feature/refine17-RF29`, status `to_check`.
  - Fix commits: `f91d1ff10`.
  - To check: the ribbon at the menu's right edge, 3 × 20 px, in the button's middle, rounded towards it, ink. Every page,
    light and dark. 1366 × 657 and 1440 × 900.
- `feature/refine17-RF30-shell`, status `to_check`. Fix commits: `941e22600`, `3bd9f1df7`. To check:
  - on the Terminal (beta with tabs, live without) the menu and the strip hidden from the start, the frame full;
  - shown over the page after a 300 ms rest at the left (4 px) or top (6 px) edge, not when passing by, not during a
    drag, not on a rest on the Terminal's first controls; shown by keyboard focus; hidden after the pointer leaves;
  - pins remembered per browser;
  - other pages and the phone unchanged;
  - the Terminal's left-edge controls (drawing tools, Statistics) usable.
- `errors/M981`, status `waiting`.
  - Fix commits: `8261ecdee`, `2ecaf39f0`. Runs on the branch.
  - Tested by `radar/tests/look/check3.mjs` UD488 A.
- `errors/M967`, `waiting`, `08a03a7a1` (check3 M967).
- `errors/M968`, `waiting`, `f91d1ff10` (test_terminal_room_browser ribbon test).
- `errors/M970`, `waiting`, `2ecaf39f0` (check3 UD488 A: unmasked copy, `stickyBands`).

**KNOWN SLOP** (the index is the main agent's):
- M967 under KS-11.
- M968 under KS-01 and KS-36.
- M969 under KS-04 and KS-36.
- M970 under KS-36, with its lesson: a mask makes a covering part see-through.
- KS-04's "Code" could cite `radar/src/app.ts` `sideCue` as the reference cue.

## 7. Needs from others

- **ROUND4-T** (the Terminal):
  - **The edge rule:** keep the Terminal's clickable controls at least 4 px from its frame's left edge and 6 px from its
    top edge. Today the drawing tools start at 4 px and the toolbar's first button at 6 px. A control inside the bands
    still works, but a pointer resting on it for 300 ms brings the shell's menu or tabs out over it.
  - **Relayout:** the Terminal frame on the Terminal is now the full window by default: 1366 × 657 in the mockup's
    laptop. It loses 56 px of width or 48 px of height when the user pins the menu or the tabs (a resize of the frame, at
    any time). A shown part lies over the frame without resizing it.
  - **Statistics:** on the Terminal the shell's Statistics button is in the hidden menu, and the Terminal's own fold is
    off the frame in EDGE (left −14 px). The mockup's hidden state (`p2.png`) shows no Statistics control; see Q3.
- **Main agent:**
  - the records of section 6;
  - `UI_TABLES_LAYOUT.md` §5: a compliance row for the Radar Candidates table (sideways cue `app.ts sideCue`, copied heads'
    bands; check `radar/tests/look/check3.mjs` UD488 A and M967);
  - the 1:1 comparison of RF30 with its mockup and the pictures for the user (KS-38) before the deploy question.
  - A later choice: a shared side-cue module for Sector (`sector/src/ui.ts:89`), Corporate Actions
    (`corp_actions/src/app.ts:239`) and the Radar, and a cue for the Screener and Broker P&L tables of section 3, if the
    user wants them.

## 8. Open questions (with context, for the register)

- **Q1 — a visitor on the live site lands on the Terminal with the menu hidden.**
  - **What:** RF30 hides the left menu on the Terminal for everyone (the user: "selalu di terminal"). On the live site a
    visitor without an account lands on the Terminal.
  - **Facts:** the menu holds the only "Sign in" button and the way to the other pages. A first-time visitor sees
    neither until the pointer rests at the left edge. The Terminal's lock boxes still ask to sign in when a visitor
    clicks a locked ticker or indicator.
  - **Why now:** it decides what a new visitor sees first when this reaches the live site.
  - **Options:**
    - A. keep, as built;
    - B. for a visitor (not signed in) the menu starts pinned, and can be unpinned;
    - C. the menu shows once for a moment (a peek) the first time it hides in a browser.
- **Q2 — M969, the menu on a short window.**
  - **What:** the left menu of every page.
  - **Facts:** at 1366 × 657 (a 14" laptop) the beta admin's menu ends 117 px below the window on the Terminal (theme,
    settings and account unreachable) and 12 px below on other pages. A live account's fits.
  - **Why now:** RF30 makes the menu the way to those buttons on the Terminal.
  - **Options:**
    - A. the menu scrolls when it does not fit, with the tooltips and the account menu drawn outside it;
    - B. tighter gaps and buttons below a height;
    - C. some of the bottom buttons (theme, settings) move into the account menu on a short window.
- **Q3 — Statistics while the menu hides.**
  - **What:** the Terminal's Statistics panel.
  - **Facts:** its button is in the shell's menu, hidden on the Terminal; the mockup's hidden state has no Statistics
    control.
  - **Options:**
    - A. keep (reveal the menu to open it);
    - B. the Terminal shows its own fold at its left edge while the shell's menu hides (ROUND4-T's).
- **Q4 — the Terminal's example page.**
  - **What:** an account whose plan holds the Terminal as an example sees the Terminal with an example banner (sign-in or
    upgrade actions).
  - **Facts:** RF30 applies to the Terminal page and its tab, not to that example page nor to the lock page.
  - **Options:** A. keep the menu there (as built); B. hide it there too.

## 9. Branch and commits

Branch `refine17/round4-s` (from `15d9ab836`):

| Commit | Subject |
|---|---|
| `f91d1ff10` | RF29: the left menu's selected ribbon at the menu's right edge, 20 px in the middle of its button |
| `941e22600` | RF30 (shell): on the Terminal the left menu and the tab strip hide, show at the window's edges, and pin |
| `8261ecdee` | UD488 A (ERRORS M981): the Radar Candidates table fades at the side where more columns are |
| `3bd9f1df7` | RF30 (shell): the strip's pin draws the shell's one pin; a part the pointer leaves for a frame hides |
| `2ecaf39f0` | UD488 A: the copied column heads take the cue as painted bands, not a mask (the stuck head's band stays covered) |
| `08a03a7a1` | ERRORS M967 (found building UD488 A): the Radar's copied column heads off their columns after a sideways scroll |
| (this report) | ROUND4-S report |
