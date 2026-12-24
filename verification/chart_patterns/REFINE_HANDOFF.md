# Refining the chart pattern engine: handoff

The user 2026-12-19: "hand off ini gunanya untuk gimana kita bisa refine existing engine. documents mana yang mesti di
refer di git, data apa yang perlu ada (di download dulu)... refer ke proses earlier in terms bagaimana sebelumya
pattern2 di refine. once saya drop the MD maka AI tahu, dimana ia harus download datanya, datanya harus diapakan, proses
get back dan forth dengan saya seperti apa to get the asked pattern refine."

When the user hands you this file, they want an existing pattern of the engine (`apps/edge-bff/chartpatterns`, 36 types)
refined: a shape it misses, a shape it reports wrongly, a pole, base, line, target or stage that is off. They usually say
which pattern and show a case (a screenshot of the Terminal's I68 or the Pattern Scan page, or answers to a gallery). This
file says what to read, which data to download and what to do with it, and how the rounds with the user go, the way the
36 types were built and refined between 2026-12-14 and 2026-12-19 (EXEC.md, EXEC-CHART-PATTERNS, register CP1 onwards).
A new pattern follows the same road: `CHART_PATTERNS.md` section 6.

## 1. The rules that hold the whole time

- **Ask with context** (AGENTS.md "Questions to the user"): every question names the thing in plain words, gives the facts
  (counts, examples), says why it is needed now and what each answer changes, then the options. Every question goes into
  the EXEC.md register (EXEC-CHART-PATTERNS, the next free `CP` number); a question asked only in chat is not asked.
- **An answer is not a go.** Choosing options or answering a question approves the plan, not the build: build on an
  explicit go ("go", "jalankan", "buat dulu", "pakai rekomendasi", "setuju usulan"). Record each decision in EXEC.md with
  the user's words and its date, in the same task.
- **Thresholds move only from the user's eye** on the training set (gallery answers), never from the outcome (reached or
  failed), and each move is written down with the answers it came from (`CHART_PATTERNS.md` section 5: marks come from the
  shape).
- **Market data never goes into Git.** Downloads go to `verification/chart_patterns/data/` and `datasets/`, replays and
  galleries to `out/` (all three ignored by Git). A picture for the records or a mockup uses made-up bars only.
- **A large read is a large update** (AGENTS.md "Postgres memory after large updates"): a dataset snapshot reads hundreds
  of thousands of rows. Nothing to restart: the next automatic tick drops the Postgres cache; end the step with a
  `POSTGRES_MEMORY` line saying so.
- **A visual change starts with a mockup** (made-up bars) the user approves; before a deploy of mockup work, compare the
  build with the mockup 1:1 and send the side-by-sides. Every deploy waits for the user's confirmation (AGENTS.md
  "Deploys", with its sync steps); CI runs in parallel and is read at the end of the work.
- **A fix or feature tested only by its author** enters `verification/records/recheck_ledger.json` in the same commit
  (`waiting` for a fix, `to_check` for a feature) and `RECHECK.md` is rewritten. A defect found on the way goes to
  `ERRORS_AND_SOLUTIONS.md` (and `docs/known-slop/` when the user or a checker found it). A check round by sub-agents runs
  only with the user's approval and their choice of model and effort.

## 2. Read first, in this order

| What | Why |
|---|---|
| `AGENTS.md`: "Questions to the user", "Findings and fixes", "Deploys", "Known slop", "Mandatory workflow" | how to ask, record, deploy |
| `CHART_PATTERNS.md` (all of it; sections 2, 4, 5, 6, 7 above all) | how the engine works, every type's rules, marks and profiles, the road of a pattern, what changing one involves |
| `apps/edge-bff/chartpatterns/README.md` | every file of the engine and its tests |
| `verification/chart_patterns/README.md` | the harness: snapshot, replay, pictures |
| `verification/chart_patterns/reports/pattern_standards.md`, the pattern's section | the published standard each rule follows, with its sources; a number without a traceable source is marked |
| `verification/chart_patterns/reports/round1_calibration_analysis.md`, `round2_calibration_analysis.md` | how review rounds were judged and thresholds moved |
| `verification/chart_patterns/reports/measure_all.md`, `measure_matched.md`, `final_test.md` | what was measured, on which sets; which period is spent |
| EXEC.md, EXEC-CHART-PATTERNS: the register rows for the pattern's family (search its type names and its CP rows) | the user's past decisions on it (for example CP37-CP40 for poles, CP22-CP27 for cups, CP83 for endings) |
| `ERRORS_AND_SOLUTIONS.md`, entries naming the pattern or `chartpatterns` | defects already found and their lessons |
| The pattern's detector (`apps/edge-bff/chartpatterns/src/<family>.ts`), `config.ts` (both profiles), `core.ts` (the life cycle) | the code you will change |
| `verification/pattern_scan/CONTRACT.md`, `CHART_INTERACTIONS.md` (the I68 row) | only when what is shown changes |

## 3. The data: what to download, from where, and what to do with it

Prices come read-only from the Railway PostgreSQL through **pgweb**, by `verification/terminal_api/pgq.py` (it reads the
pgweb login from Railway, or from `~/.pgweb_auth` once cached; never print it). Run from the repository root.

| Set | Command | What it holds |
|---|---|---|
| pilot | `python3 verification/chart_patterns/snapshot.py` | 100 stocks, daily, to `data/` |
| `idx_1d_300` | `python3 verification/chart_patterns/snapshot.py --dataset idx_1d_300 --n 300 --timeframe 1D` | 300 stocks, daily since 2018 (about 0.5 million rows) |
| `idx_4h_200` | `python3 verification/chart_patterns/snapshot.py --dataset idx_4h_200 --n 200 --timeframe 4h` | 200 stocks, 4h since 2020 (about 0.6 million rows) |
| `idx_1h_300` | `python3 verification/chart_patterns/snapshot.py --dataset idx_1h_300 --n 300 --timeframe 1h` | 300 stocks, 1h since 2023 (about 1.2 million rows or more) |

- The universe is derived, not listed: the most traded common stocks over the 250 sessions before `--test-from`
  (2025-01-01), so it is chosen on training data only. Each set's `manifest.json` holds its snapshot id (a hash of the
  rows), the cut and what it does not cover; write the snapshot ids into EXEC.md when you report.
- A dataset is read with `CP_DATASET=<name>` before a harness command (without it: the pilot's `data/`).
- **The training sets:** the measures split each set into build and check halves: daily before / from 2022-01-01, 4h
  2023-01-01, 1h 2024-01-01 (`measure_all.py --split`). Tune and look only at bars before 2025-01-01.
- **The final-test period is spent.** 2025-01-01 to 2026-12-14 was read once on 2026-12-17 (`final_test.md`): it is
  training data now and cannot prove a change. A claim about a refinement needs a new locked period agreed with the user
  before it is read (later bars, or stocks outside the universe), its claims written first in a claims file.
- Download only the sets the question needs (the daily set first; the intraday ones when the pattern is judged on 4h or
  1h).

What to do with the data, in order (each command from the repository root, prefix
`node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs`
for the `.ts` files):

**During a fine-tune, no heavy check per round** (the user 2026-12-19: "Uji look ahead nanti setelah beres semua";
"SIAPA YANG SURUH TES PENUH MESIN? INI BELOM BERES PROSES FINE TUNE."; "WOI CATET YA JANGAN SAMPE TERULANG LAGI"). While
the user is still refining patterns with galleries, steps 2 and 4 below (the replays and counts over the whole set, the
causality probe) and the whole engine suite (`npm test`, `tests/*.test.ts`, about 8 minutes) do NOT run. Per round only:
the test file of the family being changed (for example `tests/reversal.test.ts`), the user's screenshot cases, and the
labels or gallery of the pictures the user answered. The heavy checks run once, when the user says the fine-tune is done,
before the deploy question. A step that will take more than a minute is announced before it starts.

1. **Find the user's case.** When they sent a screenshot, find the same stock and bars (ask for the ticker and timeframe
   if they are not visible), scan them with the engine (`scanPatterns` from `apps/edge-bff/chartpatterns/src/index.ts`),
   and say from the code (file:line) why it reports or misses what they see. Keep the verified cause apart from the
   suspected one.
2. **Replay before the change:** `replay.ts --profile v0` (strict) and `--profile loose` over the set:
   `out/candidates-<snapshot>-<profile>.json`. Keep the counts per type.
3. **A profile switch or a threshold:** `onoff.ts '{"<key>": <value>}'` prints, per type, what the switch adds and loses
   against the strict profile on the training set (what the engine reported before must stay unless the user agrees).
4. **After the change:** the replay again and the counts before and after; the causality probe on real bars
   (`replay.ts --profile v0 --probe 60`).
5. **Pictures for the user:** see section 5.
6. **Measures:** `measure_all.py --dataset <set> --split <date>` and
   `measure_matched.py --dataset <set> --split <date> --mode market` (random entries carrying the market's drift, the same
   target and invalidation), per timeframe and per period; never used to tune a threshold.

## 4. The rounds with the user (how the 36 types were refined)

1. **Restate the ask with context** and what you found in step 3.1: the cause in the code, the counts, one or two
   pictures (made from the data, kept in `out/`, sent to the user, never committed).
2. **Research the standard** when the question is what the pattern should be (the user 2026-12-15: "Untuk setiap pattern
   yg mau di tes, harus di jalankan research dulu agar tahu standard industry pattern tsb dikatakan valid gimana"):
   update the pattern's section of `pattern_standards.md` with sources.
3. **Propose and ask.** An EXEC.md entry or register row: what changes in the detector or the profile, what the counts
   show, the options with what each changes, your recommendation. Wait for the go.
4. **Change the detector or the profile** (never a threshold written into a caller: both profiles in `config.ts` with
   their validation), with synthetic tests in `apps/edge-bff/chartpatterns/tests` that fail on the old code, the mirror
   (the down type from the mirrored bars), the stages, and the causality probe. `npm test` in `apps/edge-bff/chartpatterns` (during a fine-tune: only the family's
   own test file, see section 3; the probe and `npm test` at the end).
5. **A gallery for the user's eye** (section 5): 24 pictures cut at the breakout, no stock name, date or price, drawn so
   the question can be answered by eye; the user answers in the page and pastes one line. Optionally two or three
   verifier sub-agents judge the same pictures blind to the engine's scores first (only with the user's approval of the
   agents, model and effort), and the jury is code (`judge.ts`, `judge2.py`), never a model's opinion of the agents.
6. **Read the answers** and say what they decide: a rule kept, moved, or a new mark; one more gallery when the answers
   are split (for example gallery N1 of the pole's far start: 20 Y, 3 P, 1 R, 0 T of 24, so the far start stayed). Record
   the answers line in EXEC.md with the decision.
7. **Measure** (section 3 step 6) and report the table plainly, without tuning on it.
8. **Before shipping** (`CHART_PATTERNS.md` section 6 step 8): the engine's identity follows its files, so the stored Pattern
   Scan results are scanned again by themselves; re-record the Backtest tripwire
   (`scripts/screener/check_backtest_untouched.mjs`, records in the order release, screener, core, worker) with the user's
   decision; the workers' version tests; a new import from outside the engine folder must be in the pattern-worker's image.
   The Terminal (`terminal/src/lab/index.ts`, I68), the Pattern Scan page (`pattern_scan/src/model.ts`) and the
   pattern-worker's rows follow when a type, a name, a field or a drawing changes (`CHART_PATTERNS.md` section 6 step 9).
9. **Records and deploy:** `CHART_PATTERNS.md` (the type's row in section 4, the profile in section 5), the engine README,
   EXEC.md progress, ERRORS, the ledger and `RECHECK.md`; then the deploy question with its context and the sync steps.

## 5. The gallery

The example is `verification/chart_patterns/handoff/gallery_example_N1.html` (gallery N1, CP39, answered 2026-12-16):
its format, not its pictures (they were drawn from real bars and are replaced by a placeholder, section 1).

- **What a gallery is:** one HTML file, 24 pictures shuffled across the families or classes the question needs (for
  example 6 flags and pennants, 6 tight flags, 6 continuation waves, 6 bases; or 4 classes of one measure x 3 classes of
  another x 2), each cut at the breakout bar, the engine's call above it ("mesin menyebut ini: …"), the lines drawn (the
  pole or leg dashed blue, the broken line black, the breakout candle marked), no stock name, date or price.
- **The question and the answers:** one question for the whole gallery, three or four answer buttons with keys 1 to 4
  (N1: Y "Tiang dan pola layak", T "Awal tiang salah", P "Tiang ya, pola bukan", R "Ragu"), a note box per picture (the
  user 2026-12-15: "kasih box agar saya bisa comment di pict nya"), the answers kept in the browser while the user works,
  and at the end one text to copy into the chat: `N1 n01=Y n02=P …` with the notes after it, one line a picture.
- **How to make one:** add a `--kind` to `verification/chart_patterns/gallery3.ts` (each kind's comment says its sample,
  its classes and its answer codes; `faradd` made N1), or a script of its own on the same pattern (`gallery.ts`,
  `pole_gallery.ts`, `base_gallery.ts`; `gallery.template.html`). Training set only, a fixed `--seed`, the key of every
  picture (stock, bars, class) written to `out/gallery3/key-<kind>.json` so the answers can be mapped back:
  `CP_DATASET=idx_1d_300 node … verification/chart_patterns/gallery3.ts --kind <kind> --out out/<name>.html --seed 5`.
- **Send it** to the user as a file to open (it stays in `out/`), say in two lines what to judge and what each answer
  means, and wait for the pasted line. Name each gallery with a new letter and number (R1, C2, N1 …) so the answers stay
  apart.

**After every answer set, test the indicators too** (CHART_PATTERNS.md section 6 step 6; ERRORS M1101, the user 2026-12-23:
"kenapa kamu bisa kelewat?"): the family's labels builder with `--indicators`, then `indicator_study.py`. It is light (the
answered pictures only, two builders side by side, the study under a second) and belongs to every round, unlike the heavy
checks above. An indicator that separates is confirmed on the final test set (`indicator_gallery.ts`) before it changes the
engine; say so to the user either way, with the numbers.

## 6. When the refinement is done

## 6. How the user's answers make the engine more accurate (the method)

The user 2026-12-19: "Bagaimana informasi yang saya kembalikan ke AI bisa dipakai untuk men-tune up dan membuat akurasi
penentuan sebuah pattern menjadi lebih akurat. Gimana metodenya?" The answers are labels: they say, by the user's eye,
which of the engine's patterns are real. The engine already measures every pattern (its `fingerprint`: rollback, how
parallel the lines are, the pole's speed, the flag's width against the pole, the bowl's fit, the base's length …), so a
label set says which measures separate the real ones from the wrong ones, and where a rule is missing. In order:

1. **A sample with a key.** The pictures are drawn from the training set with a fixed seed: the engine's candidates (the
   loose profile, a wider net than the strict one, so the near misses are in the sample too), and when the question is
   what the engine misses, plain windows where verifier agents ("scouts") marked the patterns they see. Hidden traps
   (lines laid where they fit nothing) and controls (clean made-up patterns) check that a judge's verdicts mean anything.
   Every picture's key goes to `out/<round>/key.json`: the stock, its bars, the type, the profile and every figure the
   engine measured, so an answer can be traced back to its numbers.
2. **The judges, then the user.** Optionally two verifier agents judge each picture blind to the engine's scores
   (verdict, reasons, the checks structure, lines on swings, proportion, real breakout, textbook). The jury is code
   (`judge.ts`, `judge2.py`): both say yes, eligible; both say no, not eligible; else disputed, and the disputed ones go to
   the user first. **The user's answer is the standard**: where the user and the agents disagree, the user wins, and the
   agreement is reported (round 2: "The user is stricter than the verifiers").
3. **What the labels give.** Per type: precision (real ones of all candidates shown), recall (the scouts' marks the
   engine found, a strict match: same bars, same direction), and the error classes, read from the reasons and the
   pictures and each pinned to the engine's code (round 2, cups: "bowl not round: W, M, spike … `cup_fill` (`cup.ts:47`) does
   not see it"; "handle of 1 to 4 bars: no minimum").
4. **From labels to a change** (`reports/round1_calibration_analysis.md`, `round2_calibration_analysis.md`): compare each
   fingerprint figure between the user's yes and no (where they split, and how well: the share of yes kept and of no
   removed at each cut); the figure that separates them becomes a threshold candidate, an error class with no figure
   becomes a new rule or a new figure. Every proposal is run again over the whole training set before it is offered:
   how many labelled yes it keeps, how many no it removes, how many scout marks it still finds, how the counts per type
   move (`onoff.ts`). Round 1's lesson: "Thresholds alone buy precision and destroy recall" (a stricter flag profile kept
   the 4 eligible flags of the verifiers but found 4 of 40 scout marks instead of 20), so a shape rule is preferred to a tighter number.
5. **The user decides** each proposal (a CP question with these numbers), and the change is built with tests.
6. **A gallery of what changed.** After a change the next gallery shows only what it adds or removes, so the user judges
   the change itself (gallery N1: the 24 patterns the pole's far start added; 20 Y, 3 P, 1 R, 0 T, so the far start
   stayed). Split answers mean another round; answers that hold mean the rule stays. Each threshold move is written in
   EXEC.md with the answer line it came from.
7. **The guard rails.** Training set only (never bars of a locked period); a mark (textbook, lower timeframe) comes from
   the user's eye, never from whether patterns reached their target; the measures against random entries are read after
   the shape is settled and never used to pick a threshold; a claim of accuracy needs a locked period read once.

## 7. When the refinement is done

Report to the user: what changed, the counts before and after, the gallery answers it rests on, the measures, what is
not proven (the spent final test), what was tested by its author only, and the deploy question. Then follow the user's
answer; nothing reaches the beta or the live site without their go.
