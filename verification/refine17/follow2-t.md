# FOLLOW2-T report: UD439 B, UD440 B, UD442 B in the shell's tabs and the Terminal (branch `refine17/follow2-t`)

Builder FOLLOW2-T, 2026-12-18. The user's answers of 2026-12-18 (EXEC.md register, `| UD439 |`, `| UD440 |`, `| UD442 |`):
"UD439 B", "UD440 B", "UD442 B", then "Jalankan diatas". Base `b1de25e2c` (branch `claude/peaceful-allen-ntlwnr`). Nothing
pushed, deployed or written to a database; no market data in Git (the BBRI export in the scratchpad was only read by the
browser checks; their screenshots are listed, not committed).

## UD440 B: workspace tab ids unique across browser windows (done)

- What was there (verified on `b1de25e2c`): `apps/edge-bff/shared/workspace-tabs.ts:67`
  `private id() { ... 't' + (++this.seq).toString(36) ... }`, a count kept by each window's model, and `restore` (`:192`)
  set it to the highest id restored. The Terminal keys a tab's arrangement (`ml.grid` `tabs`) and its charts 2-4
  (`mc.<tab>.<k>.`) by that id (`terminal/src/app/grid/syncState.ts` readGrid, cellSpace). Two consequences, both of one
  mechanism (an id unique only within one window's lifetime, used as a key of the browser's storage):
  1. two EDGE windows open at once gave their new tabs the same ids, and the two tabs read and wrote one tab's settings.
     Reproduced on the base build (`multichart_sync_check.mjs` path 8): both windows' new tabs were `t4`; chart 2 set to
     4H in window 1 and 15M in window 2, after both reloaded window 1's chart 2 showed 15M.
  2. found while building: a closed last tab's id was given again after a reload (restore set the count to the highest id
     left), so a new tab opened on the closed tab's arrangement and chart settings while they were still kept (the 8 tabs
     written last). Reproduced by the unit test on the base source (`[t3, ...]` contains the closed `t3`).
- Built: a new id is `'t'` and 8 random letters or digits (`randomTabId`, `crypto.getRandomValues`, 36^8 ids), inside the
  existing form `TAB_ID = /^t[0-9a-z]{1,8}$/` (now one exported constant used by `restore`), so every saved workspace
  stays valid and the Terminal's `TAB_ID` (syncState.ts) is unchanged. The ids saved before (`t1`, `t2`, `tz` ...) restore
  as they are and a new id never takes one (another length; the model refuses an id it holds and, after 64 tries of an
  injected source, falls back to the browser's). The per-window count is gone. The model takes an id source as its 4th
  argument (tests).
- Every reader of a tab id checked: `ml.grid` `tabs` and `mc.<tab>.<k>.` (TAB_ID, unchanged; `tabSpace` ends in a dot, so
  `mc.t1.` never matches `mc.t1abcdefg.`), the chart frames (`cell.ts` cellTab), the shell's frames (`data-tab`),
  the strip (`data-id`, `data-x`), the new tab's result list (`id="ws-res-<id>"`), `static/edge-app.js` (`wsTabId`, a
  dependency of the Statistics hook only), the checks' stand-in frames (`data-tab="t1"`, old-form ids, still valid: they
  double as the old-id case), `tests/test_workspace_tabs_browser.py` (reads no id).
- Storage: no new key. The registry text of `edge-workspace-tabs` says the ids are random since UD440 B
  (`shared/edge-session.ts`), `node shared/build-shell.mjs` run, `static/edge-session.js` and `static/edge-workspace.js`
  rebuilt (`--check` passes).

## UD439 B: a duplicated workspace tab starts from its source tab (done)

- What was there (verified on `b1de25e2c`): `workspace-tabs.ts:146-155` `duplicate` made a copy with a new id and nothing
  of the source; the copy's Terminal started its charts 2-4 from the shared `mc.<k>.` (syncState.ts `seedPlan`) and its
  arrangement from the state written last (`readGrid`'s top). Reproduced on the base build (path 8): tab A's chart 2 on
  1H, Duplicate: the copy's chart 2 on W (the shared), and 3 charts (another tab's arrangement), where A showed 2.
- Built:
  - Shell (`shared/workspace-tabs.ts`): `Tab.from`, the source's id, set by `duplicate` (a copy of a copy that has not
    loaded yet names the first source); kept by a reload (validated in `restore`: the id form, not the tab itself);
    forgotten once the copy's page has loaded (`started(id)`, called from the frame's `load` when the frame holds its page,
    then saved) or when the copy moves to another page (`navigate`). The copy's frame carries it as `data-from`. Nothing
    here names the Terminal: any page may read `data-from`.
  - Terminal: `syncState.ts` `fromOf` (the frame's `data-from`, valid and not the tab itself), `seedPlan(..., from)` (chart
    k's space from the source's when the source has started it, else the shared one, as the source would show), and
    `handOverGrid` (the source's `ml.grid` entry written as the copy's own, through `writeGrid`). `cell.ts` `handOver`:
    at the copy's first page, before anything is read (`coordinator.ts` startGrid), charts 2-4 all at once from the
    source's spaces, then the arrangement; charts first, because the grid's write may let the oldest tab go (the source
    among them) with its spaces (`dropTabSpaces`, as every write). The chart frames pass the source too (`cellBoot`,
    `cellFrom`; a no-op once the main page has handed over). Once: the `started` marks and the copy's own entry stop a
    second copy.
  - **A sibling gap closed (proposed M877):** RF19 wrote a tab's own `ml.grid` entry only on a change (`coordinator.ts`
    `keep()` is called only from the change paths), so a tab that never changed its arrangement had no entry: after any
    other tab wrote, its reload showed that tab's arrangement (readGrid falls back to the top), and a copy of it had
    nothing to take (reproduced on the base build: path 8's stored state had no entry for tab A after it loaded, and the
    copy took the other tab's 3 charts). Now a tab's entry is written once its page knows the principal holds the grid
    (`setRights`, `keep(false)`: `writeGrid(..., top=false)`, the tab's entry only, the top stays the state written last;
    `hasTab`). Nothing is written before the session is read or for a principal without the grid (the rights clean-up as
    before; `multichart_rights_check.mjs` PASS).
  - Registry texts of `ml.grid` and `mc.` say a copy starts from its source; `tests/test_storage_registry.py` DYNAMIC lists
    `handOver`'s `gridKey` (`ml.grid`).
- What the user sees: Duplicate shows the source's arrangement and charts 2-4 (indicators, chart type, each chart's own
  timeframe); after that each tab keeps its own. Chart 1 stays shared by every tab (UD438 A). A copy that does not open at
  once (several tabs duplicated together: only the last copy opens) takes its source's settings when it is first opened
  (Open 4).

## UD442 B: the Broker inventory window's head as the final mockup (done; frame differences asked)

- What was there: `terminal/src/ui/floatwin.ts:66-71` (base) gave every window pin, dock ("Back to panel") and close; the
  final mockup (`verification/broker_inventory_window/EDGE_mockup_broker_inventory_window_final.html:64`) draws two:
  "Pop in" (⤢) and "Close" (✕). Kept by M899 and asked as UD442.
- Built: `WinOptions.head` (`'terminal'` default, `'popin'`); `headButtons(o)`, the head's markup, pure. `'popin'`: "Pop in"
  (the dock: the window goes back into the right panel, as the dock did; aria-label "Pop in Broker inventory to the right
  panel") and "Close", both 16 px with a 1.6 stroke, drawn as the design system's sprite `#i-expand` (the Terminal's own
  drawing of ⤢ on the panels' "Open in a window" buttons, `app/popout.ts` ICON.pop) and `#i-x`. No pin, and the window is
  never pinned: a pin kept in `ml.win.inv` from before would otherwise leave it fixed with no button to free it
  (`setPin` refuses without the button; `app/popout.ts` stores `pin:false` at both openings and passes `head:'popin'` there
  only). Close is 16 px too, so the two glyphs match each other as in the mockup. Every other window is unchanged (Broker
  summary: copy tool, pin, "Back to panel", close at 14 px; Institutional vs Retail: pin, close; the EDGE algo Members
  window).
- Side by side at 1440 px (the build in a 1384 px frame: a 1440 px screen less the EDGE rail; script
  `/tmp/claude-0/s/171970430511/scratchpad/f2t/parity/head.mjs`, picture
  `/tmp/claude-0/s/171970430511/scratchpad/f2t/parity/head_side_by_side.png`, BBRI data: not committed):
  | | mockup | build |
  |---|---|---|
  | buttons, order, titles | Pop in, Close | Pop in, Close |
  | hover fill, hover ink | #f5f5f5, #171717 | #f5f5f5, #171717 |
  | glyph | ⤢ and ✕, 13 px Arial (font characters) | #i-expand and #i-x, 16 px, stroke 1.6 |
  | button box, radius | 20 × 20, 4 px | 28 × 28, 6 px (the Terminal's `.fw-btn`) |
  | icon colour at rest | #9a9a9a (2.8:1 on white) | #666 (`--text-2`, 5.7:1) |
  | band height, side insets | 37 px, 12 / 12 px | 40 px, 14 / 6 px (the Terminal's `.fw-head`) |
  | title | Inter 13.5 px 600 #171717 | Inter 13 px 600 #171717 |
  The buttons now match; the band, the button boxes and the icon colour are the Terminal's window frame, the same for every
  Terminal window (kept; Open 3). The mockup's ⤢ is one continuous diagonal in the font; the build draws the expand icon of
  the design system (two arrows).

## Tests run (all on the final branch unless said)

- `npx vitest run` (apps/edge-bff/terminal): 103 files, 1816 tests passed.
- `npx vitest run tests/page` (apps/edge-bff/screener, the shell module's tests live there): 30 files, 1441 passed.
- New tests, each run red on the base source (the files copied into a `git archive` of `b1de25e2c`):
  `screener/tests/page/workspace-tabs.test.ts` 8 new (UD440 B 4, UD439 B 4): 8 of 8 red on base;
  `terminal/tests/data/multichart_sync.test.ts` 7 new (UD439 B): 7 of 7 red on base;
  `terminal/tests/data/floatwin_head.test.ts` 3 new (UD442 B): 3 of 3 red on base (the second, "every other window keeps
  the shared head", is red there only because `headButtons` is new: its behaviour is the base's).
- `python3 -m pytest -q tests/test_storage_registry.py` (apps/edge-bff): 9 passed. `node shared/build-shell.mjs --check`: pass.
- `npx tsc --noEmit` (terminal) and `shared/workspace-tabs.ts` alone under the Terminal's tsconfig: pass. `npm run build`
  (terminal, public and lab): pass.
- `node verification/terminal_api/terminal_look/multichart_sync_check.mjs OUT DATA` (DATA the BBRI export): PASS (18 items,
  path 8 new: 4). On the base build: path 8 FAIL on its two defect items (the copy on W with 3 charts; both windows `t4`,
  chart 2 mixed), the two others pass there too (they describe what the base also keeps).
- `multichart_rights_check.mjs`: PASS; `multichart_check.mjs`: PASS (the write of a tab's own entry at load did not change
  the rights clean-up or the layouts).
- `node verification/terminal_api/terminal_look/look_check11.mjs OUT DATA`: PASS on the final build. On the base build with
  the new check: FAIL on exactly "UD442 B FA6 head (d1440)" and "(d1152)" (the base head: pin, "Back to panel", close at
  14 px).
- KNOWN SLOP probe (`docs/known-slop/probe/measure.mjs` on the window's head, the window opened with the right panel open):
  1384 and 1096 px frames (1440 and 1152 screens), at rest and with each button hovered: 0 rows. Dark: not applicable (the
  Terminal has no dark theme; the run with `html.dark` gives the same light head, 0 rows).
- `git diff --check b1de25e2c HEAD`: clean.

Screenshots (scratchpad, not committed; they hold BBRI data): `/tmp/claude-0/s/171970430511/scratchpad/f2t/parity/head_side_by_side.png`,
`/tmp/claude-0/s/171970430511/scratchpad/f2t/look11/look11_ud442_head_d1440.png`,
`/tmp/claude-0/s/171970430511/scratchpad/f2t/look11/look11_ud442_head_d1152.png`,
`/tmp/claude-0/s/171970430511/scratchpad/f2t/mcs/tabs_duplicate.png`.

## KNOWN SLOP checklist (lines that apply)

- 0 probe: pass (above: 0 rows at both widths, at rest and hovered). The shell's strip has no visible change.
- KS-38: compared side by side at 1440 px (table above): the buttons, titles and hover states match; the frame's band,
  box sizes and icon colour differ and are kept as the Terminal's shared frame, asked (Open 3).
- KS-37 Inter: the head's title reads Inter in both; no new visible text (two tooltips).
- KS-36 / KS-01: the head at the 1152 frame: the buttons fit, the probe 0 rows; "Pop in" and "Close" are tooltips.
- KS-34: pass: each icon's drawing and pixels 0 px off its button's middle both ways, at rest and hovered, at 1440 and
  1152 (look_check11 "UD442 B FA6 head"); the buttons 0 px off the head's middle line.
- KS-06: the hover is the shared `.fw-btn` state (#f5f5f5, ink); no blue; the icons #666 on white 5.7:1.
- KS-07: the button is the shared `.fw-btn`; the icons are the design system sprite's paths.
- KS-11: a pinned state kept from before cannot stick on the window without a pin; a copy's source ends when its page has
  loaded or it moves to another page; a closed tab's id no longer comes back.
- KS-12: no new key; registry texts updated, shell copies rebuilt, registry test passes; sign-out clears
  `edge-workspace-tabs`, `ml.grid` and `mc.` as before (all `user`).
- KS-23: one home each: `randomTabId`/`TAB_ID` (shell ids), `handOver`/`seedPlan`/`handOverGrid` (the copy),
  `headButtons` (the head).
- KS-24: every reader of a tab id listed above; the hand-over covers the main page and the chart frames; every window's
  head checked; the sibling gap of RF19 (a tab's entry written only on a change) found and closed (M877).
- KS-29: every new test and check was run red on the base and green now (counts above).
- KS-30: comments at the changed lines say what the code does; the registry texts; the documents' wording proposed below.
- KS-31: built the three decisions and the one gap they need (M877, named); the parts left are asked below.
- Not applicable: KS-02/03/04/05/08/09/10/13-22/25-28/32/33/35 (no new list, figure, data, service, access path or page
  load step).

## Proposed ERRORS entries (range M875-M879)

**M875. Workspace tab ids repeated: two EDGE windows gave their new tabs one id, and a closed last tab's id came back
after a reload; the Terminal kept two tabs' chart settings under it.**
- Symptom: two EDGE windows open at once: a new Terminal tab in each got `t4` in both; chart 2 set to 4H in one and 15M in
  the other showed 15M in both after a reload. A tab closed as the last one: after a reload a new tab took its id and
  opened on the closed tab's arrangement and charts 2-4. Asked as UD440 (inherited from RF19); the reload part found by
  FOLLOW2-T.
- Verified cause: `apps/edge-bff/shared/workspace-tabs.ts:67` (base) `'t' + (++this.seq).toString(36)`, a count per
  window, and `:192` the count restored from the highest id; the ids key `ml.grid` `tabs` and `mc.<tab>.<k>.`
  (`terminal/src/app/grid/syncState.ts`), shared by every window of the browser.
- Solution: UD440 B (the user 2026-12-18): `randomTabId`, `'t'` and 8 random letters or digits, in the saved id form;
  old ids restore as they are (commit `80085f6fc`). Tests: workspace-tabs.test.ts UD440 B (4), multichart_sync_check path 8.
- Lesson: an id that keys stored state is unique over the store's whole scope (every window of the browser, every reload),
  not over the object that made it. Known slop: KS-24 (a state made per tab, its sibling path, a second window, left out).
- Status: fixed on `refine17/follow2-t`, not deployed; tested by its author only. Open part: the tabs a second window
  restores are the first window's same tabs (Open 1); TABS_KEPT across windows (Open 2).

**M876. A duplicated workspace tab opened on the shared chart settings and the arrangement written last, not its
source's.**
- Symptom: tab A with chart 2 on 1H and 2 charts, another tab on 3 charts; Duplicate of A: the copy's chart 2 on W (the
  shared setting) and 3 charts. Asked as UD439 (FOLLOW-T Open 3).
- Verified cause: `workspace-tabs.ts:146-155` (base) `duplicate` carried nothing of the source to the copy's page; the
  Terminal seeded a new tab's charts from the shared `mc.<k>.` (`syncState.ts` seedPlan) and read the top of `ml.grid`
  (readGrid).
- Solution: UD439 B (the user 2026-12-18): `Tab.from` and the frame's `data-from`; `cell.ts` handOver at the copy's first
  page (commits `80085f6fc`, `d5b6a280a`).
- Lesson: a copy of a thing with per-instance state copies the state the instance shows, through every store that holds
  it. Known slop: KS-24.
- Status: fixed on `refine17/follow2-t`, not deployed; tested by its author only. Open part: Open 4.

**M877. A workspace tab that never changed its arrangement had no own entry in ml.grid: after another tab wrote, its
reload and any copy of it showed the other tab's arrangement.**
- Symptom: found by FOLLOW2-T building UD439: on the base build, after tab A loaded (2 charts, never changed) and tab B was
  set to 3 charts, the stored `ml.grid` had no entry for A (path 8, base run), so a copy of A opened on 3 charts; A's own
  reload reads the same top (by the code path below; not run as its own browser step).
- Verified cause: `terminal/src/app/grid/coordinator.ts` `keep()` is called only from the change paths (the arrangement
  menu, a drag, Maximise, a ticker, the sync switches, a layout opened); `syncState.ts` readGrid falls back to the top (the
  state any tab wrote last) for a tab without an entry. RF19 made the arrangement per tab on the write path only.
- Solution: the tab's own entry written once its page knows the principal holds the grid (`setRights` `keep(false)`,
  `writeGrid(..., top=false)`: the entry only, the top unchanged; `hasTab`) (commit `80085f6fc`). Tests:
  multichart_sync.test.ts "a tab takes the arrangement it opened on as its own", path 8.
- Lesson: per-instance state is written when the instance takes it (its first load), not only when it changes, or the
  instance keeps following the shared fallback. Known slop: KS-24.
- Status: fixed on `refine17/follow2-t`, not deployed; tested by its author only.

**M899 (existing): status update.** Its kept part ("the window frame's buttons (pin, dock, close) are the Terminal's shared
window frame ... asked, UD442") is now built as UD442 B (commits `b6f008f42`, `1884cfbf0`): Pop in and Close only, no pin.
Proposed status line: "fixed on the branch ... UD442 B on `refine17/follow2-t` (not deployed; tested by its author only);
the head's band, button boxes and icon colour are the Terminal's frame, asked (FOLLOW2-T Open 3)".

(M878, M879 unused.)

## Proposed re-check ledger rows

- `feature/refine17-UD439` to_check, fix_commits `80085f6fc`, `d5b6a280a`: in EDGE's tabs, Duplicate a Terminal tab whose
  charts 2-4 and arrangement differ from the shared ones (and from the last tab written): the copy shows the source's;
  change either: the other keeps its own, after reloads too; several tabs duplicated at once; a copy moved to another page
  and back; a copy of a copy before it loaded; a Screener tab duplicated (no effect, no error).
- `feature/refine17-UD440` to_check, fix_commits `80085f6fc`, `d5b6a280a`: two EDGE windows open at once, each opening new
  Terminal tabs: different ids, settings not mixed after reloads; a saved workspace with the old ids (t1, t2) restores and
  keeps its tabs' settings; a closed tab's settings never reach a new tab after a reload.
- `feature/refine17-UD442` to_check, fix_commits `b6f008f42`, `1884cfbf0`: the Broker inventory window's head (Pop in,
  Close, no pin; a window pinned before this change opens unpinned and moves), Pop in back into the right panel; every
  other Terminal window keeps pin, Back to panel and close; side by side with the final mockup at 1440 px.
- `fix/refine17-M877` waiting, fix_commits `80085f6fc`: where it runs: Terminal in EDGE's tabs (beta and live when
  deployed); how tested: unit tests and multichart_sync_check path 8 by its author; finding: the M877 symptom.

## Proposed wording for the documents (the main agent's files)

- `UI_TABLES_LAYOUT.md`, the paragraph "**L8, icons in badges (2026-12-17 ...):** measured on the Terminal (...)": add
  after "the alarm marks of a drawing and of a line on an indicator's pane)": ", the Broker inventory window's head (its
  Pop in and Close, at rest and hovered, 1440 and 1152; look_check11 "UD442 B", UD442 B 2026-12-18)".
- `UI_TABLES_LAYOUT.md` compliance table, a row: "| Terminal · floating windows' heads (`ui/floatwin.ts`): the shared head
  (the window's tools, pin, Back to panel, close at 14 px) on every window but the Broker inventory window, which has its
  final mockup's two (Pop in and Close, 16 px, stroke 1.6, no pin; UD442 B, 2026-12-18) | n/a | n/a | n/a | look_check11
  "UD442 B" (the buttons, the icons in their buttons' middle at rest and hovered, Pop in, the other windows' heads);
  floatwin_head.test.ts |".
- `CHART_INTERACTIONS.md`: no change (a window's head is not a chart interaction).

## Needs from others

- Main agent: ERRORS M875, M876, M877 and M899's status; the ledger rows and RECHECK.md; the KNOWN SLOP index rows (M875,
  M876, M877: KS-24); `EXEC.md` UD439/UD440/UD442 results (and M899's kept part closed); the UI_TABLES_LAYOUT wording above;
  the open questions below into the register.

## Open (questions for the user, with context)

1. **Tabs a second EDGE window restores (UD440).** EDGE keeps one list of open tabs per browser. A second EDGE window opened
   while the first is open shows the same saved tabs, with the same ids, so those tabs are one tab shown twice and share
   their arrangement and charts 2-4 (only the tabs each window opens afterwards are its own, as built). Options: A keep
   (a restored tab is the same tab); B a window opened while another EDGE window is open starts its restored tabs as copies
   with new ids (UD439's hand-over), which needs the windows to see each other (a mark in the browser that a window is
   open).
2. **How many tabs' settings are kept (RF19's 8, now across windows).** The arrangement and charts 2-4 of the 8 tabs written
   last are kept; an older tab loses them and opens on the shared ones. Before UD440 B two windows' tabs shared ids, so the
   8 counted for both; now a tab is unique, and with more than 8 Terminal tabs across two windows the oldest lose their
   settings while still open. Options: A keep 8; B 16 (two full windows of 8 tabs); C keep every tab still in a window's
   list and drop the closed ones first.
3. **The Broker inventory window's head frame (UD442).** The two buttons now match the mockup. The frame around them is the
   Terminal's, as on every Terminal window: a 40 px band (mockup 37), 28 px buttons (mockup 20) with a 6 px corner (4),
   icons in #666 (mockup #9a9a9a, which reads 2.8:1 on white, under the 3:1 icons need), 14 / 6 px side insets (12 / 12),
   the title 13 px (13.5); the ⤢ drawn as the design system's expand icon (two arrows) where the mockup shows the font's
   single diagonal. Options: A keep the Terminal's frame (every window alike); B this window's head 1:1 with the mockup
   (keeping #666 for contrast).
4. **A copy that is not opened at once (UD439).** Duplicating several tabs together opens only the last copy; each other
   copy takes its source's settings when it is first opened, so a source changed in between gives its newer settings.
   Options: A as built; B each copy takes the settings as they were at the moment of Duplicate (the shell would ask each
   source's page to copy its settings at once).

## Branch and commits (`refine17/follow2-t`)

- `80085f6fc` UD440 B and UD439 B: workspace tab ids unique across windows; a duplicated tab starts from its source tab's
  charts 2-4 and arrangement
- `d5b6a280a` multichart_sync_check path 8: UD439 B Duplicate in the shell's own tabs, UD440 B two EDGE windows
- `b6f008f42` UD442 B: the Broker inventory window's head has the final mockup's two buttons, Pop in and Close (no pin)
- `1884cfbf0` look_check11: UD442 B window head measured (buttons, icon sizes, icons in their buttons' middle at rest and
  hovered, Pop in, other windows' heads)
- this report (the last commit)
