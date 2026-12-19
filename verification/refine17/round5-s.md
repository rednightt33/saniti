# ROUND5-S: the shell's left menu and tabs (EXEC-REFINE-17DEC round 5, 2026-12-19)

The user's answers of 2026-12-19: UD499 A ("A seperti usulan", RF33), UD489 B ("B untuk pengunjung, menu dipin sejak awal"),
UD490 A ("A menu bisa digulir", ERRORS M969), and the report RF37 ("Bug di terminal, alt + T malah nambah tab, bukannya
trend line"). Branch `refine17/round5-s` from `6580fdc07`. No push, no deploy, no Railway or database change. The browser
tests ran on a disposable local Postgres in /tmp (port 55471, stopped and removed at the end) with the fakes of
`tests/e2e_people.py`; every figure on screen is made up. The shared records are not edited: their entries are proposed
in section 6. **Every fix and feature here was tested by its author only.**

| Item | Verdict | Commits |
|---|---|---|
| S1 RF33 / UD499 A: the menu dragged wider on the Terminal | done | `78140ccb5`, `21a870fe2` |
| S2 UD489 B: a visitor's menu pinned from the start | done | `78140ccb5` |
| S3 UD490 A (ERRORS M969): the menu scrolls on a short window | done | `78140ccb5` |
| S4 RF37: Alt+T opened a tab over the Terminal's trend line | done | `cef4e4e34` |
| Found: account menu items broke one word a line (live site too) | fixed | `78140ccb5` |
| Found: three browser tests fail on the base since RF30 (not mine) | open, needs the main agent | none |

## 1. S4 — RF37: a page's own shortcut wins over the shell's keys

- **Verified root cause** (at `6580fdc07`): `apps/edge-bff/shared/workspace-tabs.ts:787-795`. The shell's `onKey` (Alt+T a
  new tab, Alt+W close the tab) listened on the shell's document (`:792`) and, through `watchFrame`, on every tab page's
  document (`:794`), in the bubble phase, and read neither `defaultPrevented` nor whether the page had taken the key. The
  Terminal arms its trend line on Alt+T on its own document (`terminal/src/app/drawings.ts:712-716`, preventDefault). Both
  listeners sat on the same document, so the order of registration decided nothing useful: both ran, the new tab won.
  Reproduced in the browser on the base: Alt+T with the focus in the Terminal's chart opened a second tab.
- **Class:** a key bound by the shell inside the pages and by a page itself with no rule of who yields (KS-23: one key, two
  homes, no rule between them).
- **Fix (at the shell, the layer that owns the mechanism):**
  - `SHELL_KEYS` (exported: `{ KeyT, KeyW }`) names the keys the shell binds inside the pages.
  - `onKey` now listens on the window (the shell's and each tab page's), in the bubble phase: the last place a key reaches,
    after every handler of the page's document and elements whenever the page added it (the Terminal binds its drawing
    keys after its chart loads, after the shell's listener). It returns at once on `e.defaultPrevented`.
  - Chosen over a declared list of the page's keys: it holds without any page declaring anything, and for a handler added
    late. The one case it cannot order (a page listener on its own window, bubble phase, registered after the shell's) is
    the rule's second half, enforced by the source test below.
  - Alt+T still opens a tab on a page without the key and in the shell itself; Alt+W still closes one.
- **The other Alt shortcuts, read in every page's sources** (none collides today besides Alt+T): Terminal Alt+T/H/J/V and
  Alt+Shift+R (`drawings.ts`, document, preventDefault), Alt+B (`broker.ts:233`, `invWindow.ts:548`), Alt+A
  (`alerts.ts:89`), Alt+Enter (`grid/coordinator.ts:460`, window capture), Alt+arrows (`ui/reorder.ts`); Broker P&L Alt+B;
  Pattern Scan Alt+S, Alt+R; Screener Alt+S, Alt+A, Alt+Shift+arrows; Watchlist Alt+A, Alt+arrows; Alerts Alt+A.
- **Tests:**
  - `apps/edge-bff/tests/test_shell_keys.py` (new, 3 tests): the shell's side (SHELL_KEYS, window listeners, bubble phase,
    `defaultPrevented` read first); every page's sources (`<page>/src/**`, `shared/*.ts`): each keydown listener whose
    handler, or a function it calls in its file, or a key helper of any page source, tests Alt with a shell key must call
    preventDefault and listen on the document, an element, or the window's capture phase. It reads 30+ listeners today and
    derives the keys from `SHELL_KEYS` (a key the shell adds tomorrow is read the same way). A self-test on made-up sources
    shows each way of breaking the rule is caught: no preventDefault, a window bubble listener, a bare `addEventListener`,
    a frame's window through `on(w, …)`, a helper function in another file, a handler calling a function of its file.
  - `tests/test_terminal_room_browser.py::test_a_pages_own_shortcut_wins_over_the_shells` (Chromium): on the Terminal
    Alt+T arms the trend line (`.dr-btn[data-tool=trend-line]` pressed) and opens no tab; on the Screener Alt+T opens a tab;
    Alt+W closes it in the shell's own new-tab page; in the shell's document Alt+T opens one too; a handler of Alt+W the
    Screener adds late (on its document, preventDefault) keeps the tab, and with it removed Alt+W closes the tab.
  - KS-29: the browser test fails on the base build (`static/edge-workspace.js` of `6580fdc07`: 2 tabs after Alt+T); the
    shell-side source test fails on the base source (no `defaultPrevented`, document listeners).

## 2. S1 — RF33 / UD499 A: the menu dragged wider on the Terminal

- **Built** (`static/edge-app.js` `room`, `Shell`; `static/index.html` the RF33 block; `static/edge-labels.js`):
  - On the Terminal (its page or a tab showing it) the menu, shown or pinned, has a right edge (`.side-edge`): the Terminal's
    right panel's edge (`terminal/src/app/broker.ts:313-334`, read only): 7 px, `col-resize`, a 2 px line under the pointer
    (`--text-3`, the shell's own drag edge colour), a double-click back to 56 px, the arrows by 16 px (Home 56, End 240),
    `role=separator` with its values and "Resize menu".
  - From 56 px (icons, as on every page) to 240 px. The names show beside the icons once every name fits whole:
    `namesAt` is the widest name measured in the names' font (canvas, no layout read; the font from one token
    `--side-name-font`, 13 px Inter) plus the row's room; a name longer than 240 px would end in "…" there only (none does:
    with the beta's longest names `namesAt` is 180 px). Measured again after each render of the menu and when Inter arrives.
  - Wide, every button is a row from 7.5 px to 8.5 px before the edge, its icon in a 40 px box exactly where it stood at
    56 px (tested: the Terminal icon's middle stays at 27.5 px). Every button of the menu shows its name, the same words as
    its tooltip (pages, the logo "EDGE", "Pin menu"/"Unpin menu", Statistics lying flat, Research, Admin, Contact support,
    the theme, Settings, Account / Sign in); a button that shows its name shows no tooltip of the same words.
  - Between 56 px and `namesAt` the icons keep their 55 px column and the selected ribbon stays at the menu's edge
    (`21a870fe2`; the first build centred the icons in the whole width, so they followed the edge and jumped back).
  - The width is kept per browser (`edge-menu-width`, a `browser` key of `shared/edge-session.ts`, `build-shell.mjs` run):
    it is about the screen. Off the Terminal the menu is as before (56 px, no edge, no names; the width not applied).
  - The tab strip is unchanged.
- **The drag (M972 rule, PAGE_PERFORMANCE.md rule 3):** the moves are gathered and the last one applied once per animation
  frame (never lost at the release; `lostpointercapture` ends it too); `namesAt` measured once when the drag starts; the
  width written to `<html>` (`--side-w`) only when it changes. A shown menu stays shown while dragged (a `drag` hold), and
  hides when let go past its widest. A pinned menu's room (`--side-room`, which resizes the Terminal's frame) is given to
  the page once when the drag ends; meanwhile the menu is drawn over the page, never narrower than that room (no blank
  strip), its edge's line marking the new width.
  - Why the room waits: measured at 1366 x 657 with the CPU slowed 4 times, 60 moves, a pinned menu whose room followed
    every frame: 242 and 376 long tasks, 24-29 ms of layout and style per move, 11-13 s for the drag; with the room given
    at the end: 3-9 long tasks, 10-11 ms per move, 3-4 s.
  - Final build, same measure: shown menu 0 long tasks of 60 moves, 9.2-11.0 ms per move; pinned 6-8 long tasks, 9.9-10.4
    ms per move (budget: at most 30 long tasks and 25 ms per move). Locked in the browser test.
- **Tests:** `tests/test_terminal_room_browser.py::test_the_menu_widens_on_the_terminal` (Chromium, 1366 x 657): the edge's
  box, cursor, role, values and its line under the pointer; a drag below `namesAt` (icons only, icons in their column,
  ribbon at the edge, the frame not moved, the menu kept shown while the pointer is over the Terminal's frame); past the
  widest (stops at 240, names on, no name cut or past the row, icons not moved across); let go outside (hides, width
  stored); no tooltip on a named button; a double-click (56 px, stored); the tooltip back at 56 px; the M972 measure; the
  keyboard (Home, arrows, End); pinned: the room unchanged while dragged and given at the release, narrowed with no blank
  strip, kept after a reload; the Screener (56 px, no edge, no names); back on the Terminal at its width.
  `test_the_constants_and_the_words` reads `MENU_W`, the key's registry entry and the words.

## 3. S2 — UD489 B: a visitor's menu pinned from the start

- **Built** (`room.set(on, onChange, visitor)`, `Shell` passes `guest`): a visitor (not signed in) finds the menu pinned on
  the Terminal at every start, its Sign in on screen without a reveal (1366 x 657: Sign in ends inside the window); a
  signed-in account keeps RF30 (hidden until it pins, its pins in `edge-terminal-pins`). A visitor's pin changes hold for
  that page only: nothing is written, so an account's pins of the same browser stay as they were (tested both ways:
  the account's `{menu:false}` survives a visitor's unpin; the visitor is pinned again after the account pinned or
  unpinned). The width (S1) is the browser's for everyone (a screen setting, not a pin).
- **Tests:** `test_the_live_site_hides_the_menu_alone` rewritten for UD489 B (live configuration, no tabs): visitor pinned,
  frame at 56 px, "Unpin menu" pressed, Sign in on screen, nothing stored; unpin hides it for the page, nothing stored;
  reload pinned again; a registered account hidden, pins stored and read back; signed out, the visitor pinned again and
  the account's value untouched by the visitor's unpin.

## 4. S3 — UD490 A (ERRORS M969): the menu scrolls on a short window

- **Verified root cause** (M969, at `6580fdc07`): `static/index.html:9978` `.side-nav` is a fixed flex column with no
  overflow handling; its tooltips are `::after` boxes positioned outside the buttons (`:10034`) and the account menu is
  absolute in `.side-account` (`:10031`), so `overflow:auto` alone would cut both.
- **Built** (every page):
  - `.side-nav` scrolls (`overflow-y:auto`). As before a short window first narrows the page buttons down to their 22 px
    icon; what still does not fit scrolls. (Measured: keeping the buttons at 40 px instead put the live visitor's Sign in
    202 px below a 657 px window, against UD489 B; with the squeeze kept the visitor's menu fits and the beta admin's
    longer menu scrolls.)
  - The tooltips are one box in `<body>` (`.side-tip`, `edge-app.js` `menuTip`): 12 px right of the button on its middle,
    the same look and words, shown on hover and on a keyboard focus, read again when the words change, hidden on a scroll,
    a resize, or when the button goes. The CSS `::after` tooltips are gone.
  - The account menu is fixed beside the menu (`AccountMenu`): 6 px right of it, its top at the button's, kept inside the
    window, placed again on a scroll or resize; focus moved without scrolling the menu. The phone's bar keeps its own place.
  - No system scrollbar (it would take 11-15 px of the 55 px and cut the RF29 ribbon): the cue is a soft shadow at the end
    where more buttons lie (pure CSS, local and scroll backgrounds; none when nothing more lies there) and a thin bar while
    the pointer is over the menu (UI_TABLES_LAYOUT T4; `::after` sized and placed on scroll and pointer enter).
  - The menu's right line is an inset shadow with 1 px of padding (a scroll box cuts at its padding edge; the ribbon lies
    over the line as before).
- **Measured** (`test_the_menu_scrolls_on_a_short_window`, light and dark): 1366 x 657 the Monitor and the Screener scroll,
  the Terminal shown and pinned scroll; 1152 x 720 the Monitor and the Screener fit (no scroll, no bar), the Terminal shown
  and pinned scroll (M969's 720 px case). In each: the page never scrolls, no system scrollbar, the last button whole after
  a wheel, the thin bar at least 24 px, the tooltip of Settings 12 px right of its button, whole, in `<body>`, the account
  menu opened at the end whole, on top (hit-tested) and right of the menu, Escape closes it. 1920 x 1080: no scroll, no bar.
  KS-29: with the base styles the test fails (buttons squeezed and nothing scrolls: the last button out of reach).

## 5. Found while building

- **The account menu's text-only items broke into one word a line** (every account menu, the live site's accounts too):
  "Password and sign-in" 74 px tall in 4 lines, "Admin page" in 2. Cause: `static/index.html:1897-1901` `.account-menu>button`
  is a grid `18px minmax(0,1fr) 14px` for an icon, a label and a chevron; `AccountMenu` (`edge-app.js:805-807` at the base)
  draws those items with text only, which lands in the 18 px column. Same on the base (measured). Fixed in `78140ccb5`:
  an item without an icon takes the row (`:not(:has(>.icon))`); in the left menu it takes the Sign out row's look (12 px,
  36 px rows, one line), Settings stays hidden on a desktop. Checked at 1440, 1366, 390 and 360 (the phone's menu too).
- **Three browser tests fail on the base since RF30** (`941e22600`), not caused by this round (each run on the base shell
  files: same failure). They click the left menu on the Terminal, where RF30 hides it:
  `tests/test_fix_plans.py:103` and `tests/test_mfa_replace_live.py:131` ("Account menu"), `tests/test_page_titles.py:23`
  (the Backtest button after the Terminal). Playwright: "element is outside of the viewport". With
  `e2e_people.reveal_menu(page)` before the click, the first two pass (run). Not my files: see section 8.
- `tests/test_admin_page.py::test_a_sign_in_stays_at_a_page_the_account_opens_and_lands_as_before_elsewhere` failed once in
  the long run (two 503 reference requests of the Terminal frame caught before the page closed) and passed alone 3 of 3:
  timing, not this work.

## 6. Proposed records (for the main agent)

**ERRORS entries (range M982-M986):**

- **M982 — Terminal in a tab: Alt+T opened a new tab instead of arming the trend line** (found 2026-12-19 by the user: "Bug di
  terminal, alt + T malah nambah tab, bukannya trend line"; fixed in `cef4e4e34` on the branch, not deployed; tested by its
  author only).
  - Symptom: with the focus in the Terminal of a workspace tab, Alt+T opened a new tab (the trend line was armed behind it).
  - Cause: `shared/workspace-tabs.ts:787-795` (at `6580fdc07`) bound Alt+T/Alt+W on each tab page's document in the bubble
    phase and read neither `defaultPrevented` nor whether the page took the key; `terminal/src/app/drawings.ts:712-716`
    binds Alt+T on the same document.
  - Solution: `SHELL_KEYS`; the shell reads its keys on the window, bubble phase, after the page's handlers, and acts only
    when no handler took the key. `tests/test_shell_keys.py` reads every page's sources (a binding of a shell key must call
    preventDefault and not sit on the window's bubble phase); a browser test on the Terminal, the Screener and the shell.
  - Class: KS-23 (one key, two homes, no rule of who yields). Lesson: a layer that binds keys inside another's document
    acts last and only on what was not taken.
- **M983 — The account menu's items without an icon broke into one word a line** (found 2026-12-19 by ROUND5-S measuring
  UD490 A; the same on the base and on the live site's accounts; fixed in `78140ccb5` on the branch, not deployed; tested
  by its author only).
  - Symptom: "Password and sign-in" 74 px tall in 4 lines, "Admin page" in 2, in the left menu's and the phone's account
    menu.
  - Cause: `static/index.html:1897-1901` `.account-menu>button` grid with an 18 px icon column; the text-only items land
    in it.
  - Solution: an item without an icon takes the row; in the left menu the Sign out row's look.
  - Class: KS-01 (a label not whole on one line), KS-07 (items of one menu drawn two ways).
- **M984 — Three browser tests broken by RF30 since round 4** (found 2026-12-19 by ROUND5-S running the shell's browser
  tests; open, owner the main agent).
  - Symptom: `test_fix_plans.py::test_the_account_menu_changes_the_password_and_signs_out_everywhere`,
    `test_mfa_replace_live.py::test_a_signed_in_admin_sets_up_a_new_authenticator_from_password_and_sign_in`,
    `test_page_titles.py::test_the_tab_title_names_each_page` time out on a menu button "outside of the viewport", on the
    base `6580fdc07` and on this branch.
  - Cause: they click the left menu on the Terminal, which RF30 (`941e22600`) hides until the pointer rests at the left
    edge; ROUND4-S adapted `test_support_browser.py` and `test_workspace_tabs_browser.py` only.
  - Solution (proposed): `e2e_people.reveal_menu(page)` before those clicks (section 8). Class: KS-24 (a sibling path of a
    change left untested), KS-29.
- **M969** (existing): status to "fixed in `78140ccb5` on the branch (UD490 A), not deployed; tested by its author only".

**Re-check ledger rows:**

| Key | From | Status | What a checker checks | Commits |
|---|---|---|---|---|
| `feature/refine17-RF33` | feature | to_check | the Terminal's menu dragged wider: edge look, names whole at their width, icons not moving, ribbon at the edge, kept per browser, double-click, keyboard, the pinned room given at the end, the drag budget (M972) | `78140ccb5`, `21a870fe2` |
| `feature/refine17-UD489` | feature | to_check | a visitor's menu pinned from the start on the live site's Terminal, Sign in on screen at 1366 x 657, a visitor's pins never stored over an account's | `78140ccb5` |
| fix row for M969 (UD490 A) | fix | waiting | the menu scrolls on a short window on every page; tooltips and the account menu whole outside it; no system scrollbar; the cue and the thin bar | `78140ccb5` |
| fix row for M982 (RF37) | fix | waiting | Alt+T on the Terminal arms the trend line and opens no tab; the shell's keys still work elsewhere; the source rule | `cef4e4e34` |
| fix row for M983 | fix | waiting | every account menu item on one line (left menu, phone), Settings hidden on a desktop | `78140ccb5` |

**KNOWN SLOP index rows:** M982 (KS-23), M983 (KS-01, KS-07), M984 (KS-24, KS-29).

## 7. KNOWN SLOP checklist on what this branch built

- **0. Probe (KS-01/02/03/04/06/08/34/35):** the probe's `measure()` (docs/known-slop/probe/measure.mjs, run in the page)
  on the menu, its tooltip and its account menu: the Monitor and the Terminal (shown narrow, shown wide, pinned wide) at
  1440 x 900, 1366 x 657 and 1152 x 720, light and dark: 0 rows. The live visitor's pinned menu narrow and wide, light and
  dark: 0 rows. The account menu at 390, 360, 1366 and 1440 (live account): 0 rows. 390/360: no left menu on a phone. A
  limit of the probe: it does not flag a column cut at the window's bottom (with the menu's overflow set back to visible it
  still gave 0 rows), so the vertical reach is measured by the browser tests (section 4).
- **KS-38:** pass against the illustration the user chose from (`qopts/pilihan_tertunda.html`, UD499 A: names beside the
  icons, the ribbon at the wide menu's edge; UD490 A: icons as now with a thin bar). Differences: the actions, logo, pin and
  Statistics show names too (the illustration drew the pages only); a soft shadow cue besides the bar.
- **KS-37:** pass (names in `var(--sans)`, Inter).
- **KS-36:** not applicable (no control row; the menu is a column).
- **KS-01:** pass (no name cut at 240 px, tested; M983 fixed; tooltips one line).
- **KS-02:** pass for the states measured (below `namesAt` the room right of the icons is the drag's in-between state).
- **KS-03:** not applicable as written (the menu is not a list of rows); a cut button under the shadow cue is the cue,
  as in the agreed illustration.
- **KS-04:** pass (tooltip and account menu whole in the window at every size tested; the menu's end reachable).
- **KS-05:** pass (names re-measured after each render and when the font arrives; the bar on scroll and pointer enter).
- **KS-06:** pass (the edge's focus is the grey line, no blue; pins and rows unchanged; `test_focus_ring.py`,
  `test_ui_consistency.py` pass).
- **KS-07:** pass (the edge copies the Terminal's right panel's; account items take Sign out's look).
- **KS-08:** pass (tooltip and account menu above the page, hit-tested).
- **KS-09:** icons do not move across at any width (tested); down, the rows under the upright Statistics rise when the
  names show and its word lies flat: a mode change at one width, not a hover or zoom.
- **KS-10:** pass (the edge keeps its focus across renders; the menu's scroll is kept while the shell renders in tabs).
- **KS-11:** pass (the drag ends on pointerup, cancel or a lost capture; the room's state off the Terminal removes the
  width and the names; a visitor's state replaced by an account's on sign-in).
- **KS-12:** pass (`edge-menu-width` in `STORAGE`, `build-shell.mjs` run, `test_storage_registry.py`; the new `<html>` states
  are the shell's, not the Terminal's, so `terminal/tests/data/life.test.ts` does not apply).
- **KS-13:** pass (section 2: once per frame, measured once at the start, room at the end; 0-8 long tasks of 60 moves,
  9-11 ms per move at a 4x slower processor).
- **KS-14 to KS-22:** not applicable (no figure).
- **KS-23:** pass (one home for the shell's keys and their rule; one home for the names' font; one tooltip box).
- **KS-24:** the sibling paths: the Terminal page and a tab (both tested), the live site without tabs (tested), other
  pages (no edge, tested), the phone (no menu; its account menu checked). Three older tests broken by RF30 listed (M984).
- **KS-25 to KS-28, KS-39:** not applicable (no right, service or secret changed).
- **KS-29:** pass (each new browser test fails on the base build; the source test's self-test).
- **KS-30, KS-31:** records proposed here; nothing built beyond the four items and the found defect.
- **KS-33:** pass for the visitor (the pinned state is written before the first paint, as RF30's state).

## 8. Needs from others

- **The main agent (not a builder's file):** in `apps/edge-bff/tests/test_fix_plans.py:103` and
  `tests/test_mfa_replace_live.py:131`, before `page.get_by_role('button', name='Account menu').first.click()`, add
  `reveal_menu(page)` (`from e2e_people import reveal_menu`); in `tests/test_page_titles.py:23`, call
  `reveal_menu(page)` before each `page.locator('nav.side-nav').get_by_role(...)` click (the Terminal's menu hides after
  the first click). M984.
- **The main agent, documents:** `UI_TABLES_LAYOUT.md` compliance (T4: the left menu's thin bar on hover and its shadow
  cue; a panel edge in the T12 spirit: the Terminal's menu edge, its double-click) and `PAGE_PERFORMANCE.md` rule 3's open
  part ("ukur geser lain dengan cara yang sama"): the menu's edge measured, 0-8 long tasks of 60 moves, 9-11 ms per move.
- **ROUND5-T:** nothing required. Two notes: (1) T4's Statistics opener must leave the reveal band (x < 4 px of the
  window) and the Terminal's first column at 4 px as they are (RF30's edge rule); a pinned wide menu moves the Terminal's
  frame right by the menu's width, nothing else. (2) The Terminal's key bindings already follow RF37's rule (document
  listeners with preventDefault; the grid's on the window in the capture phase); a new Alt+T/Alt+W binding there is read
  by `tests/test_shell_keys.py`.
- **ROUND5-T, storage:** I added `edge-menu-width` to `shared/edge-session.ts` STORAGE (after `edge-terminal-pins`) and
  rebuilt `static/edge-session.js`; if ROUND5-T adds a key too, the main agent merges both and runs
  `node shared/build-shell.mjs` from `apps/edge-bff` again.

## 9. Open, with why

- UD499's width is the Terminal's only (the user asked for "hovereted menu terminal"); other pages keep the 56 px menu.
  Not asked further.
- The squeeze before the scroll (section 4) is how UD490 A was read so that UD489 B's Sign in stays on screen for a visitor
  on a 14" laptop. If the user wants the buttons always 40 px tall (more scrolling, a visitor's Sign in below the fold at
  657 px), it is one CSS line (`.side-nav>*{flex-shrink:0}`).

## 10. Tests run (on the last commit unless said)

- `apps/edge-bff`, pytest with Chromium and the local Postgres:
  - `tests/test_terminal_room_browser.py`: 7 passed (4 before this round, now 7: the menu widens, the menu scrolls, a page's
    own shortcut wins; the live site test rewritten for UD489 B).
  - `tests/test_shell_keys.py`: 3 passed.
  - Final set (`test_terminal_room_browser.py test_shell_keys.py test_storage_registry.py test_workspace_tabs_browser.py
    test_support_browser.py test_3e_locked_tabs_browser.py test_live_rail.py test_focus_ring.py test_ui_consistency.py
    test_shell_files.py test_shell_badges.py test_shell_copy_build.py test_releases.py test_live_switch.py test_lab_tabs.py
    test_touch_words.py test_example_storage.py`): 189 passed, 1 failed: the shortcut test's Screener step pressed Alt+T
    before the shell had read the new frame's keys (its load handler). Fixed in the test (it waits for the tab's ring to
    end, which follows that handler, and blurs the page's field); then `test_terminal_room_browser.py test_shell_keys.py`
    10 passed twice, the shortcut test alone 3 of 3.
  - Shell and records: `test_focus_ring.py test_ui_consistency.py test_shell_*.py test_storage_registry.py
    test_example_storage.py test_touch_words.py test_releases.py test_3f_public_bundles.py test_live_switch.py
    test_lab_tabs.py test_shell_keys.py`: 163 passed, 2 skipped (`test_3f_public_bundles.py`: pages not built here).
  - Browser tests that work the shell (`test_workspace_tabs_browser.py test_support_browser.py
    test_3e_locked_tabs_browser.py test_tab_states_browser.py test_live_rail.py test_admin_page.py test_fix_plans.py
    test_mfa_replace_live.py test_ui_1015c.py test_browser.py test_c2_e2e_people.py test_visual.py`): 92 passed, 3 failed
    (the two M984 tests, failing on the base too, and the timing failure of section 5, which passed alone 3 of 3).
  - The pages' tests that use the menu (watchlist, radar, sector, backtest, pattern scan, overview, screener, alerts,
    first reads, page titles; one test each): 9 passed, 1 failed (`test_page_titles.py`, M984, failing on the base too).
- `node shared/build-shell.mjs --check` (from `apps/edge-bff`): the three files match.
- Repository: `scripts/tests/test_known_slop.py`, `scripts/tests/test_generated_files.py`: 11 passed.
- Builds for the harness only: `terminal` and `screener` `npm run build` (nothing of them changed); the other pages' dist
  folders were linked from the main checkout for the menu tests and removed afterwards.

## 11. Pictures (made-up data, not committed)

All under `/tmp/claude-0/s/171970430511/scratchpad/r5s/`:
- `final/terminal_shown_wide_{light,dark}.png` (names), `final/terminal_shown_mid_drag_{light,dark}.png` (below `namesAt`),
  `final/terminal_pinned_narrowing_{light,dark}.png` and `final/terminal_pinned_after_{light,dark}.png` (a pinned menu
  narrowed), `final/terminal_account_menu_{light,dark}.png`, `final/monitor_657_menu_scrolls_{light,dark}.png`,
  `final/monitor_657_tooltip_{light,dark}.png`;
- `visitor_live.png`, `visitor_wide_{light,dark}.png` (UD489 B);
- `acc_live_new.png` (M983 before), `acc_live_fix3.png` (after), `acc_live_phone.png` (the phone's account menu after);
- `pinned_narrowing_{light,dark}.png` (the blank strip of the first build, before the pinned rule).

## 12. Branch and commits

Branch `refine17/round5-s` (from `6580fdc07`):

| Commit | Subject |
|---|---|
| `cef4e4e34` | RF37: a page's own shortcut wins over the shell's Alt+T and Alt+W inside that page |
| `78140ccb5` | RF33, UD489 B, UD490 A: the Terminal's menu dragged wider, a visitor's menu pinned, the menu scrolls |
| `21a870fe2` | RF33: below the names' width the icons keep their column and the ribbon the menu's edge |
| (this commit) | ROUND5-S report; the shortcut test waits for the shell to read the Screener frame's keys |
