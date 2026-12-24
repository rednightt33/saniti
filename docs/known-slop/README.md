# docs/known-slop: the defects that were found once, so they are not built again

The user, 2026-12-15 (EXEC-TERMINAL-REFINE R2, defaults UD284 with "Go gelombang 1"): "Nanti di git siapkan 1 folder, ada MD
isinya ini dan other documentations terkait ini. Arahnya adalah ketika lets say AI done sudah buat sesuatu, (if user
requests) main agents can refer to this document first untuk checking KNOWN SLOP ... Sebelum masuk ke main checking oleh
subagents. Dokumen ini harus selalu di update to avoid that same slop happens." and "kalo bisa SS dll juga buat referensi,
kode juga dll". AGENTS.md "Known slop" makes reading it and updating it mandatory.

| File | What it holds |
|---|---|
| `KNOWN_SLOP.md` | every class of slop found so far: what it looks like, why it happens, how to detect it with a measurement, its examples (ERRORS ids, re-check ledger keys), code before and after, pictures; and the index of every checker finding with its classes |
| `CHECKLIST.md` | the checks the main agent runs on new work before a check round, one line or more per class |
| `probe/slop_probe.mjs` | a browser probe that measures the UI classes on any page (text cut or wrapped, blank space, a cut last row, something past the screen, blue or native state marks, text over text as drawn, an icon off its badge's middle, a template's codes shown, a table's uneven column gaps and heads off their figures, the focus walk) |
| `probe/measure.mjs` | the probe's measurements (run inside the page) |
| `probe/side_by_side.mjs` | KS-38: one picture per box of an agreed mockup, the mockup beside the build at the same scale, with what is the same and what still differs (sent to the user before the deploy) |
| `probe/fixture.html`, `probe/selftest.mjs` | stand-in pairs (the slop and the rule) on the design system's style sheets, and the probe's self-test on them |
| `screenshots/` | crops of the fixture's pairs, linked from `KNOWN_SLOP.md` |

## When to read it

- **Before a check the user asks for** (a check round of sub-agents, a re-check, "cek ..."): the main agent reads
  `KNOWN_SLOP.md` and runs `CHECKLIST.md` on what was just built, fixes what it finds, and then starts the sub-agents,
  giving them the checklist. Mandatory (AGENTS.md "Known slop").
- While designing a page, a panel or a mockup it is the short list of what went wrong before; the binding rules stay in
  `UI_TABLES_LAYOUT.md`, `CHART_INTERACTIONS.md`, `PAGE_PERFORMANCE.md` and the design system.

## The probe

```sh
node docs/known-slop/probe/slop_probe.mjs http://127.0.0.1:8080/terminal/ --click '#flByType > .fl-btn'
node docs/known-slop/probe/slop_probe.mjs apps/edge-bff/static/screener-app/index.html --widths 390,360 --dark
node docs/known-slop/probe/selftest.mjs        # every planted slop found, every right side clean
```

Options: `--widths`, `--root <css>` (a panel or a window only), `--click <css>` (repeat: open a state first), `--wait`,
`--tabs <n>` (the focus walk), `--dark`, `--json <file>`, `--strict`. It exits 1 on a `FAIL` row; a `look` row is a
measured fact to judge (a blank right may be the layout the user chose). It runs on a page served locally or a built
file: no beta, no login, no market data. Playwright is found beside the file or in the global npm folder
(`PLAYWRIGHT_MODULE_DIR` to name another). It is a first pass: a page's own look check still measures that page's rules
(`UI_TABLES_LAYOUT.md` section 4).

What it counts as drawn (EXEC-TERMINAL-REFINE R23): before two texts are compared (`text-over-text`), each text box is cut to
the boxes that clip it, as CSS clips: its element's and its ancestors' client boxes where their overflow is not visible (a
scrolling list, a hidden overflow, a line-clamped box with its overflow hidden); an absolutely positioned text escapes the
boxes between it and its containing block, a fixed one every box. So a row scrolled out of its list and the lines a clamp
cuts are not text over text; a clamp whose overflow is visible still paints its later lines over what follows (measured in
Chromium) and is caught. For the same reason a text a box hides whole is not a cut text (`text-clipped-by-its-box` needs a
part of it drawn): the chips on the hidden lines of a row clamped to one line beside its expand button. A native checkbox is caught when its accent is the browser's (`native-checkbox-colour`) and when a
page sets it to a blue (`native-checkbox-blue`, R22).

## Adding a slop

Every new slop, found by a checker or by the user, is added in the same task as its ERRORS entry:

1. **Its class.** Read the classes of `KNOWN_SLOP.md`. If the mechanism is one of them, add the finding to that class's
   examples when it shows a new place or a new detail; otherwise add a class: a new `### KS-nn <name>` section (the next
   free number, in its part) with **Looks like**, **Why**, **Detect (measured)** and **Examples**, and **Code** and a
   **Picture** where they help.
2. **The index.** A finding with an ERRORS entry: its row in "ERRORS entries", in id order, with every class it shows. A
   checker's finding with no ERRORS entry (a ledger row whose `errors` is empty): its ledger key under its class in
   "Checker findings with no ERRORS entry". `scripts/tests/test_known_slop.py` fails until it is there.
3. **The checklist.** A new class adds its line to `CHECKLIST.md` (the test fails otherwise); a new way to measure an old
   class updates its line.
4. **The probe.** A class that can be measured without knowing the page gets a kind in `probe/measure.mjs`, a pair in
   `probe/fixture.html` (the slop and the rule, made-up words and numbers) and its entry in `probe/selftest.mjs`; run the
   self-test (it fails when a planted slop is missed or the rule's side is flagged).
5. **Pictures.** Crops of the fixture only: `node docs/known-slop/probe/selftest.mjs --shots docs/known-slop/screenshots`
   writes each section under the name its entry in `selftest.mjs` gives. Never a screenshot of the real pages with market
   data (AGENTS.md: real market data never goes into Git); a picture of the real page only when it shows no figure, name
   or ticker, cropped to the defect. PNG, at most 80 KB (the test). The pictures are captured, not compared: fonts differ
   between machines, so they are taken again only when the fixture changes.

## The guard

`scripts/tests/test_known_slop.py` (run by `.github/workflows/records-status.yml` on every push and pull request) fails
when:

- an ERRORS_AND_SOLUTIONS.md entry found or confirmed by a checker has no row in the index (found or confirmed: a ledger row
  with a run names it, or its heading names a check round, a re-check, a checker, an auditor, a test-out or a checker's
  run id), or a checker's ledger row without an ERRORS entry is not cited by its key;
- the index names an entry, a ledger key or a class that does not exist;
- a class lacks one of its four parts or its checklist line;
- a picture is missing, unlinked, not a PNG or larger than 80 KB.

Its self-test plants an uncited checker entry and a ledger row and expects both to be caught, and an entry found by the
user to be left alone. Fix a red run by adding the row it names (with its classes); never by loosening the rule.
