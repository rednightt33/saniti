# KNOWN SLOP checklist: what the main agent checks on new work

Derived from the classes of `KNOWN_SLOP.md` (one line or more per class, its id in brackets). The user, 2026-12-15:
"Karna biasanya slop terkait UI, jadi berdasarkan slop2 tersebut juga bisa dibuat checklist, what must be checked dll."

**When.** Before a check the user asks for (a check round of sub-agents, a re-check, "cek"): the main agent runs this list
on what was just built, fixes what it finds, and only then starts the sub-agents' check (AGENTS.md "Known slop"). The
sub-agents get this list and the classes too, so a known slop is reported with its class.

**How.** Every line is a measurement, not a look: a screenshot that "looks fine" is not a check (`UI_TABLES_LAYOUT.md`).
Widths: 1440, 1152, 390, 360 px, 768 and 1024 px (a side panel, a small window; M1240), every width from 1152 to 1536 px in 32 px steps with 1280 and 1366 (KS-36), the panel's own width (the Terminal's right panel: 316 px), and after a resize. Light and
dark. Use the longest real values (the longest name, the largest figure) and the emptiest (no data, one bar). Skip a part
that the work does not touch, and say so in the report.

**Report.** One line per checklist line: pass, fail (fixed in which commit) or not applicable, with its evidence (the
probe's output, the command and its result, file:line). A fail found here and fixed is still a slop: it enters
`KNOWN_SLOP.md` (README.md, "Adding a slop").

## 0. First pass with the probe (UI)

- [ ] **[KS-01] [KS-02] [KS-03] [KS-04] [KS-06] [KS-08] [KS-34] [KS-35] [KS-40] [KS-43]** Run `node docs/known-slop/probe/slop_probe.mjs <page or build>`
  on every page the work changed: once as it opens, once per new state (`--click` the button that opens a pop, a dialog,
  a window), once with `--dark`, and for a panel at its own width (`--root` the panel). A page shown inside the shell is
  run with `--shell` too: each desktop width again as the page's own (the screen less the 56 px rail), where rows break
  that the screen width does not show (ERRORS M943). Exit 0, no FAIL row; every `look` row judged against the layout the
  user chose and named in the report.

## 1. Layout and look

- [ ] **[KS-38]** Work drawn from an agreed mockup is compared with it before its deploy: the mockup and the build at the
  same screen width (the build inside the shell's frame) side by side; each shared control's size, font, colour,
  background, border and radius read in both; every list and pop opened in both; every interaction the mockup's notes list
  run on the build. A difference is fixed or kept with the user's decision named. The structure is compared first (every
  row, label, box and divider one has and the other has not, ERRORS M911), and the side-by-side pictures are sent to the
  user before the deploy question (the user 2026-12-18). The reference of each part is the latest agreed mockup for it,
  attached or not; a replaced box is read in its successor (ERRORS M918).
- [ ] **[KS-37]** Every page and every mockup draws its text in Inter: `document.fonts.check('12px Inter')` true and an
  Inter font face `loaded` before any screenshot; a mockup file embeds the woff2 (`UI_TABLES_LAYOUT.md` L10).
- [ ] **[KS-36]** At every width from 1152 to 1536 px (32 px steps, with 1280 and 1366), 100% zoom: each control row breaks
  only between whole groups and its lines share one edge (no group alone at the far side of a line, no half-empty line);
  each list scrolled under its sticky head shows no row inside the head's band (`UI_TABLES_LAYOUT.md` L9).
- [ ] **[KS-36]** A page's filter bar is one line at every width from 1152 px up: with less room its parts give way in a designed
  order, no button goes under another (`UI_TABLES_LAYOUT.md` L9; the probe's `filter-bar-on-two-lines`).
- [ ] **[KS-01]** Every new label, column head, figure, button, tab and placeholder reads whole on one line at every width
  and the smallest panel; a sentence does not leave one or two words alone on its last line; a "…" only where the page's
  rule ends a long name with it, never on a figure or a head.
- [ ] **[KS-40]** Each new or changed table with its real figures: the gaps between neighbouring columns are equal (within
  1.5 px where the box has the room), every head ends or starts on the edge its figures share, and both still hold after a
  sort by three columns and a scroll to the list's middle (no cell cut: the widths come from every row, not the drawn ones).
- [ ] **[KS-43]** Every line between a table and what stands on it or under it (a bar, a foot, a sticky head) is as thick as the lines between its rows: looked at under the last row and under the head, with the list at its top and at
  its end (the probe's `two-lines-as-one`, run in each of those states).
- [ ] **[KS-02]** No blank space beside a row of controls, under a column of lists, or beside a chart: the side column's
  bottom equals the chart column's within 1 px (`UI_TABLES_LAYOUT.md` T3); a row of choices fills its row or ends where
  the design puts it.
  A plot fills its pane: the room above it is what the words or controls over it need, read again when these change (M1150).
- [ ] **[KS-03]** Every list that scrolls shows whole rows at rest and after a resize: the last row in view ends within
  ±0.5 px of the list's bottom (T2).
- [ ] **[KS-04]** Every pop, list and dialog opened at each width is whole inside the window (one placement rule, L7;
  `verification/terminal_api/terminal_look/flupdate_check.mjs` for the Terminal); no page scrolls sideways; a table wider
  than its card shows its scroll cue.
- [ ] **[KS-05]** Measured at the first size and again after a resize of the window or panel (L3); the page's own scroll
  box is read, not the document; a chart's box read after its fonts and legend arrive.
- [ ] **[KS-06]** Selected, open, pressed and focused states: no blue line (border, outline, ring), no black border on a
  selected item (shadow only, design system rules 2 and 11), a keyboard focus shows one grey ring and a pointer focus none
  (rule 13), a field's focus is the soft shadow (rule 8), checkboxes in ink (no native blue), text 4.5:1 (rule 12), dark
  theme followed. `apps/edge-bff/tests/test_focus_ring.py`, `test_ui_consistency.py`,
  `verification/edge_states/round2_focus_contrast.mjs`.
- [ ] **[KS-07]** A new control, word or number format comes from the shared one (the Terminal's `.seg-pill` and icons,
  `shared/fmt.ts`, `table-sort.ts`, `expand-window.ts`, `legend.ts`, `touch-words.ts`); its computed height, radius, font
  and states equal its neighbours'; one thing has one name across the page (a horizon, a sector, "Both").
- [ ] **[KS-08]** Nothing drawn over anything: labels against dots, tiles and chips; a control against a plot's names (a
  band above the plot); tooltips above their window; the layer of a shape that must hide something. A list drawn over
  a plot (a legend, a list of compared items) takes no more of it than its words need (M1143); a veil over a plot lies behind
  words only, never across a row's empty part (M1149).
- [ ] **[KS-09]** A zoom, a hover and a pick move no part of the card or the chart by more than 0.5 px; an open mark does
  not change a button's size.

- [ ] **[KS-34]** Every icon alone in a badge (a round mark on a chart, a selected rail button, a toast's or a window's
  close) has its drawing's middle within 1 px of the badge's middle, across and down, in each state the badge is drawn
  (`UI_TABLES_LAYOUT.md` L8; the probe's `icon-off-centre-in-badge`); a badge that is a button has `padding:0`.
- [ ] **[KS-35]** No template code (`{{ticker}}`), internal id (`I63`, `FL34`) or key reaches a text, a field's value or a
  placeholder the person reads: a message is shown in words with example values, a series by its name (the probe's
  `template-code-shown`; an id by reading every label the page derives from a registry, the lab items included).

## 2. Interaction and page state

- [ ] **[KS-10]** Where figures move by themselves: press a cell, a row and a button with a press that lasts (90 and 320 ms), twenty times each: every press does what it
  should. An instant click of a test never meets a part that is replaced while it is pressed (`apps/edge-bff/strategy_monitor/tests/look/board.mjs` part cells, M1799).
- [ ] **[KS-10]** After each choice the focus stays on its control (or row), Tab enters and leaves each table once (T11),
  the scroll position stays, and the nodes that did not change are the same nodes (`PAGE_PERFORMANCE.md` rule 3).
- [ ] **[KS-11]** Every view state (maximised, selected, zoom, synced crosshair, a dialog's fields) survives or ends right
  when its subject is removed, reordered, replaced or changed (another period, ticker or group), and after the pointer
  leaves.
- [ ] **[KS-12]** A new state on `<html>` has its entry in `apps/edge-bff/terminal/tests/data/life.test.ts`; a new browser
  key its entry in `apps/edge-bff/shared/edge-session.ts` `STORAGE` (then `node shared/build-shell.mjs`); a render runs
  twice without error; sign out and in as another account leaves nothing of the first.
- [ ] **[KS-12]** What opens (a list, a menu, a dialog) opens again after a change of timeframe and of ticker, in the same page: a
  module that made it once lets it go with the build (`onEveryDispose`, M1193). A check on a fresh page does not show it.
- [ ] **[KS-12]** A part that is built again (a timeframe, a ticker, a live rebuild, a page of a list) leaves every list that
  outlives it: twelve builds hold no more elements, listeners or memory after a garbage collection than four (M1091). Any
  change under `apps/edge-bff/terminal/src` runs `ticker_switch_check.mjs`, however small (M1174: a one-line fix brought it back).
- [ ] **[KS-13]** The page's budgets of `PAGE_PERFORMANCE.md` measured at the real data size; one choice replaces only the
  nodes that show it; no file read that the loading rule does not list; the layouts of a press counted (M1089: a handful, not one
  per reading); what a press will surely ask, and no plan counts, asked when the pointer rests on it (M1087, M1088); a drag (column border, splitter, edge) applied once
  per animation frame, the still parts measured at its start and the end-state fits at its end (M972; PAGE_PERFORMANCE.md
  rule 3).
- [ ] **[KS-13]** What runs by a stream, a clock or a poll draws and asks nothing in an EDGE tab that is not shown, with several tabs
  open and the stream running, and is on the newest values when shown again (M1171; `shared/seen.ts`).
- [ ] **[KS-13]** A page whose figures move while it is open (a chart, a table, a board): the pointer going to and fro while an update comes every second,
  with six indicators or parts on and data of the real size: no frame over 100 ms (`verification/page_load/moving_figures.mjs`; M1703). One changed
  figure gives the chart one point and writes one cell; what does not read it is left alone; the page ends as one opened new shows it
  (PAGE_PERFORMANCE.md rule 13).
- [ ] **[KS-13]** What was open a moment ago comes back from what the page holds (A, B, A, B: the second A waits for nothing), is asked
  again beside it, and what is held has a limit in size, not only in number (M1173).
- [ ] **[KS-41]** A window, menu or form opened from an object (an indicator, a line, a row) opened once from each kind of it:
  its first choice fits the object, its lists hold that object and what it is compared with, the numbers the object already
  has are filled in and followed; opened from a neutral button it is complete.
- [ ] **[KS-42]** A new or changed set of colours for things (brokers, sectors, lines): every pair measured at the largest
  number shown by default (OKLab times 100: 15 or more, 8 or more to a colour-blind eye, 10 or more from the candles' two),
  and each thing keeps its colour over another period, sort and count.

## 3. Figures and data

- [ ] **[KS-14]** Each new figure with a missing field, an empty window, a view past the last data date and a refused or
  locked file: "no value" (or its reason), never 0, `NaN` or a stopped run.
- [ ] **[KS-14]** What writes many things in one go (a loop, a transaction): one of them given figures that are not whole, or that the table refuses. Every other one is written, and the page and the log name the one that is not (M1896). What saves a whole from a view: saved while a part of it is out of view, the part is still there (M1894).
- [ ] **[KS-14]** The source stopped, and one of its readings alone, with nobody touching the page: every pane, box and
  window that shows a figure of it says since when by itself, and no longer candle keeps the old reading as its own (M1727, M1729).
- [ ] **[KS-15]** A flat price and a price with decimals give no signal from rounding; each printed figure read back gives
  its unit; ties and zeros ranked as the rule says.
- [ ] **[KS-16]** A window's series has the length and first date of its own date list; a ratio's two sides come from one
  set.
- [ ] **[KS-17]** A port of an outside formula (Pine, TA-Lib) compared bar by bar with its reference on the same synthetic
  bars, holes and flat runs included.
- [ ] **[KS-18]** A value of day t uses data up to t only (the look-ahead gate for the Backtest; a dated output refuses a
  later date).
- [ ] **[KS-19]** The source read over its whole range, not around the expected event; placeholder values and codes of
  other instruments handled at the loader.
- [ ] **[KS-20]** Each input of a cache key, a stamp or a change detector changed alone changes the key.
- [ ] **[KS-21]** For each choice of each control: the title, legend, unit, date and empty state say what the figure is.
- [ ] **[KS-21] [KS-14]** Each word of an indicator beside the inequality it stands for: a candle where the inequality holds and the word is false is looked for in the real data (M1826); each limit made of the data tried on the quietest
  coin or share, where most candles have none of it (M1825); each alert with a gap on the candle before it (M1827).
- [ ] **[KS-21]** A figure with too little history to be judged (the first candles, a weekly and a monthly chart, a new
  coin) says so, never "usual"; a mark beyond a band says to which side (M1728).
- [ ] **[KS-22]** Each input checked where it enters (a comma, a nesting, a wrong type, out of range) and refused with
  words.

## 4. One rule in many places

- [ ] **[KS-23]** The rule or figure has one home; a search for a second implementation finds none; both paths given the
  same input agree. Several charts under one synced line: each one's figures are of the candle under it (M1726). On a chart: the hover and the click at one pixel
  name the same item, also where two marks stand closer than a pointer target (M1460).
- [ ] **[KS-24]** Every sibling path of the change is listed and tested (bundles and Web Workers, workers, routes, draw
  kinds, every place of a definition): done means every part (AGENTS.md "Findings and fixes", rule 1).

## 5. Access, accounts and services
- [ ] **[KS-24]** A page that builds itself again is tried in its frame, inside EDGE: after the build the shell's button in it, the
  window's edges, the tabs' keys and menus still work (M1093).
- [ ] **[KS-24]** A module of `apps/edge-bff/shared` that changed: every folder that names it (`grep -rl <module> apps/edge-bff --include=*.ts --include=*.py`, its tests
  included, whichever page's folder they stand in) passes its typecheck and its tests before the deploy (M1176: the tabs' tests stand in the Screener's folder).
- [ ] **[KS-25]** A limit that can refuse the owner is not keyed only by what a stranger can name; parallel requests do not
  pass a cap.
- [ ] **[KS-44]** Whatever reads a form (a request, a model's answer, a tool's input): each field written on each kind of thing changes the request or is refused with the way out; none is left out without a word. A new field or rule of words
  is tried on the user's own sentences.
- [ ] **[KS-26]** Every refusal path read in the browser: plain words for that person (a visitor, a free plan, an ended
  plan), never a code.
- [ ] **[KS-27]** Both sites and every service that shares a store or a setting start and run with the change; reference
  consumers redeployed (`scripts/railway_reference_consumers.py`); `railway config plan` clean; every image holds what
  its build and start read (`node scripts/check_image_imports.mjs --stages apps/edge-bff/Dockerfile`, the workers'
  `image-imports.test.ts`; M919).
- [ ] **[KS-28]** No secret or personal data in logs, tool output, `repr` or a page; a secret read only by a command that
  does not print it.
- [ ] **[KS-39]** A service set to sleep when idle (`sleepApplication: true` in `.railway/railway.ts`) is seen asleep: its
  Railway memory metric has gaps over a quiet period after the change; a service that stays awake while its own log is
  quiet has its network flows read (railql `flows{service=...}`) for what reaches it (ERRORS M940, M925).

## 6. Tests, records and process

- [ ] **[KS-24]** Every row a menu, a picker or a list offers is pressed once, on every kind of instrument (a coin, a coin without a spot pair, a share), and its own thing comes (Terminal: `derivatives_check.mjs` path 25). A thing is found by its id, never by the name it shows: a second one may have that name.
- [ ] **[KS-29]** Each new test fails on the code before its fix (remove the fix, watch it go red) and a workflow runs it.
- [ ] **[KS-30]** The records and documents say what the code does now: ERRORS statuses, pointers, the formulas documents
  (`--check`), counts.
- [ ] **[KS-45]** Each source stopped while the thing runs (its writer, not only its server): what is shown, logged and told says so within a few of its rhythms; no old value is read as the present;
  "sent" stands only beside what arrived.
- [ ] **[KS-45]** The same with the reader started anew while the source is away: what it never heard since its start is missed as well (M1895).
- [ ] **[KS-45]** What reads two sources: each one moved while the other stands still, and the figure, the mark and the sentence follow it (M1848). An alert on files that come once a day: the files taken away and given back in
  every order, the engine away over the close, made while a candle runs (M1836 to M1838).
- [ ] **[KS-31]** Parts counted, not ids; every open part in the register with its trigger; nothing built that the user did
  not decide.

## 7. What the owner is sent

- [ ] **[KS-32]** A mockup goes with a static picture (PNG, and an HTML page of images only), is built on the design
  system's style sheets, and passed the probe (step 0) before it is sent.

## 8. Page load

- [ ] **[KS-33]** Opened as a visitor, a Free and a Paid principal (fresh, and with another account's panel folds kept), no
  ticker, panel, lock mark or button changes after it was first painted; the page paints nothing that depends on the rights
  before it knows them, and reads the session once per load (the shell's answer).
