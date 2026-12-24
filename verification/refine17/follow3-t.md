# FOLLOW3-T report: UD444 C and UD446 B in the shell's tabs and the Terminal (branch `refine17/follow3-t`)

Builder FOLLOW3-T, 2026-12-18. The user's answers of 2026-12-18 (EXEC.md register, `| UD444 |`, `| UD446 |`): "Usul saya:
C." and "Usul saya: B, karena itulah arti "duplikat" yang biasa." Base `3749c03f9` (branch `claude/peaceful-allen-ntlwnr`).
Nothing pushed, deployed or written to a database; no market data in Git (the BBRI export in the scratchpad was only read by
the browser checks; their screenshots are listed, not committed).

## UD444 C: every tab still open keeps its settings; closed tabs go first (done)

- **What was there (verified on `3749c03f9`).** The Terminal keeps a workspace tab's arrangement in `ml.grid` `tabs` and its
  charts 2-4 under `mc.<tab>.<k>.`. `apps/edge-bff/terminal/src/app/grid/syncState.ts:51` `TABS_KEPT = 8` and `:88`
  `const kept = Object.entries(tabs).sort(...).slice(0, TABS_KEPT)` (writeGrid) kept the 8 tabs written last, open or
  not; every write goes through it (`coordinator.ts:70` keep(), `cell.ts:56` handOver through handOverGrid `:101`), and
  `coordinator.ts:72` / `cell.ts:57` `dropTabSpaces(droppedTabs(was, now))` removed the charts 2-4 of the tabs let go.
  Nothing could tell an open tab from a closed one: `shared/workspace-tabs.ts:393` persist wrote only its window's tabs to
  the one browser-wide key `edge-workspace-tabs` (the window that wrote last). Since UD440 B the ids are unique across
  windows, so with more than 8 Terminal tabs open over two windows the oldest open tabs lost their settings. Reproduced on
  the base build (multichart_sync_check path 9): 12 open tabs, 8 entries kept, tab X (written first) gone with its chart 2
  space; X reloaded showed one chart (the state written last) instead of its 2 charts with chart 2 on 1H.
- **How "still open" is known across windows (built).** Each window's shell writes its open tab ids in its saved value,
  under `open`: `{ <window id>: { t:[tab ids], at:<ms> } }` (`shared/workspace-open.ts` `withOpen`, `openTabs`; the window
  id is `w` and 8 random letters or digits, new at every start of the shell's tabs). A window writes its list at its start,
  on every change of its tabs (persist), when shown again (`visibilitychange`, `pageshow` from the back-forward cache,
  `resume`) and every `OPEN_BEAT` (1 minute) while open; that rewrite (`beat`) changes only its own list, never the tabs a
  reload restores (the window that changed its tabs last, as before), and never recreates a value that is not there (a
  sign-out in another window removed it). It removes its list at `pagehide` and when its tabs are taken down (`destroy`:
  a narrow window; a sign-out removes the whole key as before).
- **The rule and its bound for a window that ends without updating its list** (a crash, the browser killed, a tab
  discarded to save memory): its list counts `OPEN_TTL` = 24 hours after its last write, then it is ignored and dropped at
  the next write of any window; its tabs are then closed tabs. 24 hours so a computer asleep overnight (its timers
  stopped) still counts as open when it wakes; an open window rewrites every minute, so it never reaches the bound. At most
  `OPEN_WINDOWS` = 16 lists are kept (the newest), so the saved value stays small.
- **The keeping rule (built, `syncState.ts` keptTabs).** The entries of every tab open in any window stay; the tab that
  writes counts as open whatever the lists say (its page is running; its window's list may not name it yet). When the store
  holds more than `TABS_KEPT` (8) entries the closed tabs' go first, the oldest written first; with no tab open (the
  Terminal alone, or a shell older than this change) it is the 8 written last, as before. Bound: at most `TABS_OPEN_MAX` =
  32 open tabs keep their entries (four full windows of 8); past it the ones written longest ago go too, so `ml.grid`
  never holds more than 32 entries, and the charts 2-4 spaces go with their entries as before. The Terminal reads the lists
  at each write (`cell.ts` openNow: `localStorage.getItem(WS_KEY)`, the registered key `edge-workspace-tabs`, no new key).
- Files: `apps/edge-bff/shared/workspace-open.ts` (new: the key, the id forms, the lists, the copy pairs; imported alone by
  the Terminal), `shared/workspace-tabs.ts` (re-exports, persist/beat/leave, timers and listeners removed in destroy),
  `static/edge-workspace.js` (rebuilt), `terminal/src/app/grid/syncState.ts` (keptTabs, TABS_OPEN_MAX, writeGrid's `open`),
  `cell.ts` (openNow), `coordinator.ts` (keep passes openNow()).

## UD446 B: a copy takes its source's settings of the moment of Duplicate (done)

- **What was there (verified on `3749c03f9`).** `shared/workspace-tabs.ts:691` Duplicate only made the copies (`:180`
  `from:t.from || t.id`) and rendered; a copy took its source's settings when its own page first started (`:470` its frame's
  `data-from`, read by `coordinator.ts:56` handOver). Duplicating several tabs opens only the last copy, so the other copies
  took their sources' settings whenever they were first opened, after any change made to the source in between (also
  after a reload: `from` was saved). Reproduced on the base build (path 9): A (2 charts, chart 2 1H), B (4H), C (15M)
  duplicated; A then set to 3 charts and D, B to W; after a reload A's copy opened on 3 charts and D, B's on W.
  Two parts of the same mechanism found while building: `syncState.ts:99` handOverGrid gave nothing for a source without its
  own entry (the copy then read the state written last when it first opened, whatever had been written since), and `:101`
  `writeGrid(raw, tab, state, now)` wrote the top too, so copies taken in a row would each change the state written last
  and a later copy whose source has no entry would take the previous copy's source's arrangement.
- **Built.**
  - Shell (`workspace-tabs.ts`): Duplicate persists (the copies are in the window's list), then `giveCopies` hands every
    copy still waiting to a loaded page of the copies' kind (the sources' own pages first, then any other tab of that page;
    `Workspace.hostsFor`), as the event `edge-ws-copy` on that page's window with the pairs `"copy:source ..."` (cancelable,
    created in the page's realm). A page that took them cancels it; the copies are then their own tabs (`started`, `from`
    deleted, saved). Copies no page took (no loaded page of their kind, a page still starting, a principal known not to hold
    the grid) are offered to the next page of their kind that starts, as its frame's `data-copies`, which that page removes
    once it took them (the shell reads that at the frame's load, then drops the offer whatever happened), and to every frame
    of their kind at its load (`giveCopies` again). The copy's own first page still takes its own source (`data-from`).
    Nothing in the shell names the Terminal: a page that keeps nothing per tab ignores the event and its copies wait.
  - Terminal: `coordinator.ts` listens for `edge-ws-copy` (refused only for a principal known not to hold the grid) and, at
    its start, takes its frame's `data-copies` (`cell.ts` takeCopies, takeOffered), each pair by `handOver` (charts 2-4
    spaces from the source's, then the arrangement). `handOverGrid` now takes what the source shows (its own entry, else the
    state written last, which it would open on) and writes the copy's entry only (`top` false: a hand-over changes nothing
    anybody sees). One copy or many: the same path.
- What the user sees: every copy, opened at once or later, after a reload or not, shows its source's arrangement and charts
  2-4 as they were at the Duplicate; afterwards each tab keeps its own. Chart 1 stays shared (UD438 A).
- Residual (not asked; very narrow): the same tab open in two windows (UD443 A: a restored tab is the same tab) and
  duplicated in a window where no Terminal page is loaded: until a Terminal page starts in that window, a change made to the
  source in the other window reaches the copy. And two windows writing `edge-workspace-tabs` at the same instant can lose
  one window's list until its next write (at most a minute); the tab that writes is always kept, so only a closed-looking
  open tab during that minute could go, and only if the store must shrink then.

## Tests run (all on the final branch unless said)

- `npx vitest run` (apps/edge-bff/terminal): 103 files, 1833 tests passed.
- `npx vitest run tests/page` (apps/edge-bff/screener, the shell module's tests live there): 30 files, 1448 passed.
- New and changed unit tests, run on the base source (the test files and the new pure module `shared/workspace-open.ts`
  copied into a `git archive` of `3749c03f9`):
  - `terminal/tests/data/multichart_sync.test.ts`: 9 new (UD444 C 5, UD446 B 4) and 1 changed (UD439 B "the copy takes the
    source's arrangement ...": a source with no entry now gives the state written last): 10 of 10 red on base. By behaviour:
    "12 tabs open over two windows", "closed tabs go first", "a copy written while 12 tabs are open" (the old writeGrid kept
    8) and the changed one; the others also because the functions are new (keptTabs, openNow, takeCopies, takeOffered).
  - `screener/tests/page/workspace-tabs.test.ts`: 7 new (UD444 C 4, UD446 B 3): 7 of 7 red on base (the lists, `waiting`,
    `hostsFor` and the pairs are new).
- `npx tsc --noEmit -p .` (terminal) and `shared/workspace-tabs.ts` alone (strict, es2020, dom.iterable): pass.
  `npm run build` (terminal, public and lab): pass.
- `node shared/build-shell.mjs` then `--check` (apps/edge-bff): pass. `python3 -m pytest -q tests/test_storage_registry.py`:
  9 passed (no key added or changed; the Terminal's read of `edge-workspace-tabs` resolves through `WS_KEY`);
  `tests/test_shell_copy_build.py tests/test_cdb_ci_coverage.py`: 9 passed.
- `node verification/terminal_api/terminal_look/multichart_sync_check.mjs OUT DATA` (DATA the BBRI export): PASS, 24 items
  (path 9 new: 6). On the base build (the same check, the base Terminal and `static/edge-workspace.js`): FAIL on the 6 items
  of path 9 (12 tabs: 8 entries, X lost; X reloaded on 1 chart; closed tabs; the window that leaves; A's copy on 3 charts
  and D, B's on W; A's second copy on 4H) and on path 8's first item only by its new expectation (the copy names no source:
  it was taken at the Duplicate); the other path 8 items pass there too.
- `multichart_rights_check.mjs`: PASS; `multichart_check.mjs`: PASS (the grid's writes now read the windows' lists; the
  rights clean-up and the layouts unchanged).
- `node verification/terminal_api/terminal_look/look_check11.mjs OUT DATA`: PASS on the final build (no look change).
- `git diff --check 3749c03f9 HEAD`: clean.

Screenshots (scratchpad, not committed; they hold BBRI data):
`/tmp/claude-0/s/171970430511/scratchpad/f3t/mcs/tabs_twelve.png`, `/tmp/claude-0/s/171970430511/scratchpad/f3t/mcs/tabs_copies.png`,
`/tmp/claude-0/s/171970430511/scratchpad/f3t/mcs_base/tabs_twelve.png`, `/tmp/claude-0/s/171970430511/scratchpad/f3t/mcs_base/tabs_copies.png`.

## KNOWN SLOP checklist (lines that apply)

- 0 probe, KS-01/02/03/04/06/08/09/34/35/36/37/38: not applicable (no visible change: no new control, word, list or window;
  the strip and the Terminal look the same; look_check11 PASS).
- KS-11: pass. A tab's settings survive while it is open in any window; a closed tab's go first; a window that closes
  removes its list (pagehide, destroy) and one that ends without it stops counting after 24 hours; a copy's waiting state
  ends when a page took it (event, offer, its own page). Path 9 checks the closes and the window that leaves.
- KS-12: pass. No new key: the lists live in `edge-workspace-tabs` (`user`, cleared at sign-out with the tabs), read by the
  Terminal through `WS_KEY`; `tests/test_storage_registry.py` passes. Its registry text names neither the lists nor the
  Terminal's read: the wording is under "Needs from others" (`shared/edge-session.ts` is the main agent's now).
- KS-23: pass. One home each: `shared/workspace-open.ts` (the lists, their bounds, the pairs), `syncState.ts` keptTabs (the
  keeping rule), `cell.ts` handOver (every hand-over: the copy's own page, the event, the offer).
- KS-24: pass. Every writer of `ml.grid` (keep, handOver) passes the lists; every way a copy can be taken (at the Duplicate,
  at a page's start, at a frame's load, its own first page) checked in the browser or by a unit test; the Terminal alone and
  an older shell (no lists) keep the old rule; the chart frames write no `ml.grid`; the lab build built.
- KS-29: pass. Every new test red on the base (counts above), green now; path 9 red on the base build.
- KS-30: comments at the changed lines say what the code does; the registry wording and ERRORS entries are proposed below.
- KS-31: built the two decisions; the bounds the decisions need (24 hours, 32 open tabs, 16 windows) are named and asked
  below; nothing else built.
- KS-13: the lists cost one small write of `edge-workspace-tabs` per window per minute (no network, nothing redrawn);
  the Terminal parses it on a grid write only.
- Not applicable: KS-05/07/10/14-22/25-28/32/33.

## Proposed ERRORS entries (range M930-M934)

**M930. With more than 8 Terminal tabs open across EDGE windows, the oldest open tabs lost their arrangement and charts
2-4.**
- Symptom: since UD440 B (ids unique across windows), 12 Terminal tabs open over two windows: `ml.grid` kept 8 entries;
  the first tab, still open, reloaded on the state written last (one chart) and its chart 2 settings were removed. Asked as
  UD444 (FOLLOW2-T Open 2); the user chose C on 2026-12-18.
- Verified cause: `apps/edge-bff/terminal/src/app/grid/syncState.ts:51` `TABS_KEPT = 8` and `:88` (writeGrid) kept the 8
  tabs written last whether open or not; `coordinator.ts:72`, `cell.ts:57` dropped the charts 2-4 of the tabs let go; no
  page could know another window's open tabs (`shared/workspace-tabs.ts:393` saved one window's list).
- Solution: UD444 C (commits `7439f9b23`, `2af5c3f9e`): each window's open tabs in `edge-workspace-tabs` `open` (a day
  after the last write at most, 16 windows); keptTabs keeps every open tab's entry (at most 32) and lets the closed tabs'
  go first, oldest first, past 8. Tests: multichart_sync.test.ts and workspace-tabs.test.ts UD444 C, multichart_sync_check
  path 9.
- Lesson: a store keyed by a per-instance id is pruned by whether the instance still exists, not by recency alone; the
  owner of the instances (the shell) publishes which exist, with a bound for an owner that ends without saying so. Known
  slop: KS-24 (the sibling window), KS-11.
- Status: fixed on `refine17/follow3-t`, not deployed; tested by its author only.

**M931. Several tabs duplicated together: the copies not opened at once took their sources' settings when first opened,
after any change made to the source since.**
- Symptom: A, B and C duplicated; A then set to 3 charts and chart 2 D, B's chart 2 to W; after a reload A's copy opened on
  3 charts and D, B's on W (they showed 2 charts and 1H, 4H at the Duplicate). Asked as UD446 (FOLLOW2-T Open 4); the user
  chose B on 2026-12-18.
- Verified cause: `apps/edge-bff/shared/workspace-tabs.ts:691` Duplicate only created the copies; the hand-over ran in the
  copy's own first page (`:470` `data-from`, `terminal/src/app/grid/coordinator.ts:56`); `syncState.ts:99` gave nothing for
  a source without an entry (read later) and `:101` wrote the top on each hand-over (copies taken in a row would take the
  previous copy's source's arrangement).
- Solution: UD446 B (commits `7439f9b23`, `2af5c3f9e`): the shell hands the copies to a loaded page of their kind at once
  (`edge-ws-copy`) or offers them to the next one that starts (`data-copies`); the Terminal takes them by handOver;
  handOverGrid takes what the source shows and writes the copy's entry only. Tests: multichart_sync.test.ts and
  workspace-tabs.test.ts UD446 B, multichart_sync_check path 9.
- Lesson: a copy is taken when it is made; a deferred copy reads its source later, after changes. Known slop: KS-11, KS-24.
- Status: fixed on `refine17/follow3-t`, not deployed; tested by its author only.

(M932-M934 unused.)

## Proposed re-check ledger rows

- `feature/refine17-UD444` to_check (ERRORS M930), fix_commits `7439f9b23`, `2af5c3f9e`, `835ff3a1e`: in EDGE's tabs,
  open 12 or more Terminal tabs over two EDGE windows (window 2 closes the tabs it restored and opens its own), set the
  first tab's arrangement and chart 2 first: every open tab keeps its settings after a reload; close tabs: theirs go first
  at the next change; close a window: its tabs count as closed (and, killed without closing, after a day); sign out and in:
  nothing of the lists stays.
- `feature/refine17-UD446` to_check (ERRORS M931), fix_commits `7439f9b23`, `2af5c3f9e`, `835ff3a1e`: duplicate one and
  several Terminal tabs (selected with Ctrl, Shift, after a reload when the sources are not loaded), change the sources,
  open the copies (with and without a reload in between): each copy shows its source of the moment of Duplicate; a copy of
  a copy; a Screener tab duplicated (no effect, no error).

## Proposed wording for the main agent's files

- `apps/edge-bff/shared/edge-session.ts` STORAGE, then `node shared/build-shell.mjs` and commit `static/edge-session.js`:
  - `edge-workspace-tabs`: where `'shell (shared/workspace-tabs.ts); read by the Terminal (multi-chart)'`; what append
    `'; and each window\'s open tab ids with the time it last wrote them (`open`, UD444 C: the Terminal keeps the settings
    of every tab still open; a window\'s list counts a day after its last write and goes when the window closes)'`.
  - `ml.grid`: replace `'a duplicated tab starts with its source tab\'s entry (UD439 B)'` by `'every tab still open in a
    window of this browser keeps its entry, at most 32, and the closed tabs\' go first once more than 8 are held (UD444 C);
    a duplicated tab takes its source tab\'s entry at the moment of Duplicate (UD439 B, UD446 B)'`.
  - `mc.`: replace `'(a duplicated tab from its source tab\'s, UD439 B)'` by `'(a duplicated tab from its source tab\'s at
    the moment of Duplicate, UD439 B, UD446 B)'`; `'dropped with the tab\'s ml.grid entry (UD424 B)'` stays true.
- No change needed in UI_TABLES_LAYOUT.md, CHART_INTERACTIONS.md, PAGE_LOAD_ARCHITECTURE.md (none describes the keeping
  rule).

## Needs from others

- Main agent: the registry wording above (edge-session.ts, rebuilt copy); ERRORS M930 and M931; the two ledger rows and
  RECHECK.md; the KNOWN SLOP index rows (M930: KS-24, KS-11; M931: KS-11, KS-24); `EXEC.md` UD444/UD446 results; the open
  question below into the register.

## Open (a question for the user, with context)

1. **How long a window counts as open, and the largest number of open tabs kept (UD444 C).** To keep the settings of every
   tab still open in any EDGE window, each window writes its list of open tabs in this browser every minute and removes it
   when it closes. A window that ends without removing it (the browser crashed or was killed, or the browser put the tab to
   sleep to save memory) is treated as still open for 24 hours after its last write; after that its tabs count as closed,
   and their chart settings go first when the browser holds more than 8 tabs' settings. A computer asleep overnight keeps
   its windows counted (under 24 hours). After a longer sleep (a weekend) a window writes its list again within moments of
   waking (its overdue timer, the page shown again), so only a change made in a Terminal in those first moments could find
   it counted as closed. To keep the browser's storage bounded, at most 32 open tabs keep their settings
   (four full windows of 8 tabs); past that the tabs changed longest ago lose theirs. Options: A keep these values (24 hours,
   32 tabs); B other values (for example 72 hours, which also covers a weekend asleep without relying on the write at wake).
   Built as A; a change is two constants (`shared/workspace-open.ts` OPEN_TTL, `syncState.ts` TABS_OPEN_MAX).

## Branch and commits (`refine17/follow3-t`)

- `7439f9b23` UD444 C and UD446 B in the shell's tabs: each window's open tabs in the saved value; a copy handed its
  source's settings at the moment of Duplicate
- `2af5c3f9e` UD444 C and UD446 B in the Terminal: every workspace tab still open keeps its arrangement and charts 2-4; a
  copy takes its source's settings when the shell hands it over
- `835ff3a1e` multichart_sync_check path 9: UD444 C twelve tabs over two windows, closed tabs first, a window that leaves;
  UD446 B three copies at the moment of Duplicate and the offer to the next page
- this report (the last commit)
