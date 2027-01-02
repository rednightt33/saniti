# Agent instructions

## Required reading

Before touching Railway or PostgreSQL, read `README.md`, `PROJECT_CONTEXT.md`, `DATABASE_SCHEMA.md`, `DATABASE_CATALOG.md`, `DATABASE_CHANGELOG.md`, `RAILWAY_CHANGELOG.md`, and `ERRORS_AND_SOLUTIONS.md` completely. Read the relevant files under `database/migrations/` before changing an existing table.

`ERRORS_AND_SOLUTIONS.md` lists every error found so far, with its root cause, solution and status. Check it before diagnosing a failure: the error may already be known. Its Part A is the data-format standard. Before adding a new data source or table (for example cross-asset or macro data), confirm that it meets every item of Part A, and settle any gap with the user before loading. To expose a table or Feature to the AI (onboarding), follow `NEW_TABLE_ONBOARDING_PLAN.md` end to end, Feature 04 being the benchmark; its index acceptance (section 3) is part of every onboarding.

To bring in prices of anything that is not an IDX security (gold, commodities, FX, indices, foreign shares, more coins), or a new table about such an
asset (funding rate, open interest), follow `ASSET_PRICE_ONBOARDING.md` end to end: from the outside source to Postgres-Assets, Redis-Assets, the display
files and the Terminal, with the traps the crypto prices fell into (user 2026-12-25: "Dokumen ini akan dijadikan referensi kalau seandainya kita mau buat
table baru atau mau input di Postgres existing, misalkan harga emas dan lain sebagainya. Agar bisa di-display di terminal. Mention dokumen ini di agents
MD."). Read it whole before reading a candle from a new source: a market that is not open 24 hours is not supported by the code yet (its section 5). A new
mistake on that road adds its row to section 6 in the same commit; `scripts/tests/test_asset_price_onboarding_doc.py` fails when the document and the code part.

To add a stock that trades on IDX and is not in our data (a new listing, which comes about every month, or a stock trading again after a long suspension), follow `NEW_STOCK_ONBOARDING.md` end to end: the check against
the exchange's list, the stock list, daily prices, indicators, market cap, sector figures, broker rows, intraday bars, publication and the final check, with the obstacles the pilot met (user 2026-12-27: "mention dokumen ini
di agents MD"; "saham pasti ada IPO setiap bulan, jadi kita buat prosedur baku saja nanti"). It was written from the pilot of BUAT, ANDA and WSKT (`EXEC.md` EXEC-NEW-LISTINGS, the log). A new obstacle adds its row to
its section 6 and a run adds its row to that log, in the same commit. The next known listings: WANG (planned 2027-01-11) and RAIN (2027-01-12).

To add an indicator (the Terminal, the Screener and the Backtest) on the beta only, or to release one to the live site,
follow `INDICATOR_BETA_TO_LIVE.md` literally (user 2026-11-23: "Ok untuk indicator beta to live MD, masukan ke agents md
beserta 2 docs sebelumnya agar AI bisa refer that"), with `SCREENER_ONBOARDING.md` §2.11 (the worked example of an
indicator end to end) and §3.2 (its one-page checklist) and `LIVE_PROMOTION.md` §3 (the lab, preview and released
switches) and §4 (the steps of a promotion). An item on the live site for the admin only follows its Part C (the
`preview` stage, user 2026-11-23). **An indicator the Terminal gets for shares goes to the new Screener, the AI Screener, the chat beside a chart and the connector for Claude in the same piece of work, by its Part D**, or gets its
reason why not (user 2026-12-31: "We need to ensure bahwa 2 indikator ini juga reflected di screener baru, AI dan juga MCP ... sama seperti standard operating procedure"); `scripts/tests/test_terminal_indicators_decided.py` fails otherwise, and a new obstacle adds its row to section D10.

Before adding, changing or removing an EDGE algo algorithm (the Terminal's Flow Timeline lines A1-A7: the `edge_algo_*`
tables and functions, `apps/terminal-publisher/edge_algo.py`, `apps/edge-bff/terminal/src/app/algo/`), read `EDGE_ALGO.md`
and update it in the same commit (user 2026-12-17: "kalo ada algo baru, might need to check it as well how to add it jadi
gampang kalo mau tambah hal baru. buat docs mdnya as reference").

Before adding, changing or removing a chart pattern (a type, a family, a threshold or a mark of the engine
`apps/edge-bff/chartpatterns`, or what shows one: the Pattern Scan page, the pattern-worker, `apps/edge-bff/app/pattern_scan.py`,
the Terminal's indicator I68 and its alerts), read `CHART_PATTERNS.md`, build a new pattern by its section 6 (the road every
current pattern took: research, detector, tests, galleries with the user, measurement, versions, page, records), and update
it in the same commit (user 2026-12-18: "how the machine works, harus well documented ... kalau kita menambahkan pattern
baru, workflow dan lain-lain untuk build that new pattern harus bisa dilakukan dengan cara yang sama";
`scripts/tests/test_chart_patterns_doc.py` fails when an engine type has no row there).

Before touching the AI Screener (its engine `apps/screener-table`, the page `apps/edge-bff/ai_screener`, `apps/edge-bff/app/ai_screener.py`, or the Screener's connector for Claude, `apps/edge-bff/app/screener_connector.py`),
to add something or to find a fault, read `AI_SCREENER.md` whole: how a question becomes an answer, the rules that are not broken, where each kind of addition starts, how a fault is found without paying for questions, the
mistakes that come back, and what is open. Update it in the same commit (user 2026-12-29: "dituangkan dalam satu dokumen yang harus mention di agents.md. Goalnya adalah ini kayak bisa dipakai sebagai konteks MD";
`scripts/tests/test_ai_screener_doc.py` fails when the document and the code part). A mistake that comes back a second time gets its row in its section 7.

Before adding or changing a trading strategy or a ticker of the Strategy Monitor (`apps/strategy-worker/setups.json`, its engine in `apps/strategy-worker/src`, the paper account in `apps/edge-bff/app/strategy.py`, the page
`apps/edge-bff/strategy_monitor`), read `SETUP_ONBOARDING.md` whole (what a setup needs first, what is not done, every mistake made so far, what looks done and is not, how it is known to be done; user 2027-01-02: "dokumen onboarding set up yang bisa dijadikan reference (bukan SOP), known error about it. Goal: jika di baca AI lain maka setups bisa onboard as smooth as possible";
a new mistake adds its row to its section 4 in the same commit, and `scripts/tests/test_setup_onboarding_doc.py` fails when the document and the code part), then for the steps `apps/strategy-worker/README.md` ("A setup": data first, measured on that ticker's own candles; "A strategy of an AI trader": how one the user asks for is put on the Setups table, UD1120) and EXEC-STRATEGY-ENGINE; a stored signal is never rewritten, a changed rule raises its
setup's version, and no order goes to an exchange without the user's go for it.

Before changing the backtest (`apps/edge-bff/backtest`, `apps/backtest-worker`, `apps/edge-bff/app/backtest.py`, or the
publisher files and terminal-api routes it reads), read `BACKTEST_END_TO_END.md` (the flow from PostgreSQL to the page)
and `apps/edge-bff/backtest/CONTRACT.md` (its rules).

To update the broker tables after `IDX_Broker_Summary` changes (Feature 02, 03, 05, 06 and the `_INDEX` tables), follow `UPDATE_TABLE.md`: refresh order, checks, and the open gap that the loader in Git does not write `buy_freq`/`sell_freq`. To update the Stockbit corporate actions, insider movements and `idx_event_annotation` (ad hoc, with a token the user gives), follow `UPDATE_TABLE.md` part B. After a split, bonus share or rights issue (the daily Telegram "Basis harga lawan data broker" lists the ones that need it), follow `UPDATE_TABLE.md` part C: the price history is pulled again with the user's go, the broker data stays as it is, and the publisher measures the broker basis itself (EXEC-BACKTEST-REVAMP P9).

## Backtest look-ahead gate

User decision 2026-11-15 (EXEC-BACKTEST-REVAMP, decision 3: "uji look-ahead menjadi gerbang CI wajib"): a value the
Backtest reads on day t may use only data up to t. `.github/workflows/backtest-lookahead.yml` runs, on every push and pull
request, the worker suite (`apps/backtest-worker/tests/lookahead.test.ts`: every registry series, transform, pattern,
Flow FL01-FL52 with every option and the engine as a whole on data cut at t, with a self-test that a centred average is
caught; `pit.test.ts`, `flow-grammar.test.ts`, `grammar.test.ts`: the point-in-time indicators, the Flow indicators and
the grammar through the worker's own path) and the Screener and page suites. A new indicator, Flow indicator, transform,
pattern or condition kind enters the gate by the registries it is derived from; a test is never skipped to pass it
(edge-bff and screener-worker deployed only on green checks, K10 a, until the user turned Wait for CI off on 2026-11-23,
section "Deploys"; the gate still runs on every push and its red is reported). Before a release that changes what the Backtest
reads, run the real-data check too (`verification/backtest/lookahead/README.md`). The Terminal (`apps/edge-bff/terminal`)
keeps its own hindsight indicators (user: "Terminal jangan disentuh"); the Backtest reads their point-in-time versions
(`apps/backtest-worker/src/pit/`, worker-only, admins only).

## Plans

- `EXEC.md` holds every execution the user approved, one complete section per execution (user decision 2026-10-06).
  The pending-decisions register of EXEC-MU-ACCOUNTS (Findings and fixes, rule 6; user 2026-11-22) holds the open
  questions to the user of that execution.
  `PLAN.md` holds approved work that has no execution plan yet. `FUTURE_PLAN.md` holds proposals, future work and open
  user decisions. Do not create dated plan files (`PLAN_YYYY-MM-DD.md`, `ROUND_PLAN_*`); the old ones are discussion
  history (user decision 2026-10-06).
- Record an approval in `PLAN.md` or `EXEC.md` in the same task, with its date and the user's words, even when the user
  approves "in general"; keep only the open details as questions on that item (R34). Approval to plan is not a command to
  execute: an execution starts only after the user's go confirmation.
- When an item is done, record it in `ERRORS_AND_SOLUTIONS.md` and the changelogs and remove it from `PLAN.md` or
  `EXEC.md`.
- Before a golden test, compare `PLAN.md` and `EXEC.md` with the deployed behaviour and report any approved item not yet
  built.

## Judgement principle

User decision 2026-10-06, extended 2026-10-07 (verbatim text in `EXEC.md`, EXEC-D): the AI is dynamic but bounded.
Judgement (what the user means, the route, when to ask back, the question, design values) belongs to the model. Code
keeps only the guarantees: tools locked per step; data only after approval; every figure sourced; thresholds and
horizons locked to the user's words; each quick choice runs its route; a fixed question when the model fails; at most
two questions in a row. The model may always ask back when the user's intent is ambiguous, on any path; a rule that
forbids asking back is a defect unless a guarantee requires it. For every rule in code ask:

1. Does it protect data, cost or the correctness of figures? Then it is a guarantee and stays in code.
2. Does it guess the user's intent or force one kind of answer? Then it is judgement and moves to the model.
3. If the model judges wrongly, is there a way out by asking back? If not, add one.
4. Which test locks the rule, and must that test change?

## Gates and evidence

User decisions 2026-10-19 (verbatim in `EXEC.md`, EXEC-FASTLANE-LEN):

- Every refusal the AI meets is a failure of our guidance, not of the model. Every gate that can refuse a model reply
  must have (a) a rule the model sees before it writes, (b) how to pass it, (c) one right and one wrong example, and
  (d) a refusal message that names where the problem is and how to fix it. A new or changed gate does not ship
  without all four.
- Every code change that is executed and every claim about how the system behaves rests on inspecting the code, the
  logs and the live data at that moment, not on memory of the conversation; cite the file:line, log or run ID as
  evidence.

## Findings and fixes

User decisions 2026-11-22 (verbatim in `EXEC.md`, EXEC-MU-ACCOUNTS "The user's decisions of 2026-11-22"): "Perbaikan
proses di atas: setuju saya terapkan dan catat sebagai aturan kerja mulai sekarang? OK setuju" and "Setelah selesai bisa
assign 5 sub-agents Opus 5,5 medium untuk actually test out whether perbaikan bug sudah selesai." They answer the root
causes of ERRORS M544 (verified findings left unsolved between phases, workflow `wf_539660fc-8ff`).

1. **Done means every part.** A finding is closed only when every part of it is fixed, the other places with the same
   mechanism included. A part left open becomes an item in `PLAN.md` or `EXEC.md` with an owner and a trigger, never
   only a status word in `ERRORS_AND_SOLUTIONS.md`. A report counts parts, not ids.
2. **One owner per finding.** A fix round assigns findings, not files; a finding that crosses files stays with its owner.
3. **A deferral has a trigger.** "After X" names X and goes into the pending-decisions register; when X happens the
   register is read and the item is done or asked.
4. **The user's decisions are asked, not narrowed or taken.** When a finding or a design value needs the user, it is
   asked with context (Questions to the user) and entered in the register; the agent does not build an action the user
   did not ask for (ERRORS M535).
5. **Checker results are used as written.** A checker's output is read from its journal with unique ids (run plus
   finding id), never re-keyed by a bare id, and every verdict is read (the skeptics' notes too).
6. **Pending-decisions register.** `EXEC.md` EXEC-MU-ACCOUNTS "Pending decisions" lists every open question to the user:
   what it is, when it was asked, what it holds back, and by when it is needed. It is shown to the user at the end of
   every phase. A question asked only in chat is not asked.
7. **A latent gap is asked, not only held.** A gap kept closed by a guard test is also put in the plan or asked.
8. **Re-check after every fix round, only with the user's explicit approval** (user 2026-11-22: "Masukan ke memory:
   workflow ditambahkan 1 fase lagi which to test out perbaikan ya"; changed by the user 2026-11-24: "Aturan 8 harus
   dijalankan dengan approval saya explicit dengan pemilihan model dan tingkat berpikir yang I'll decide. Tapi purpose
   dari itu adalah pengecekan bug yang sudah di fix alhasil dari pengecekan dari subagents sebelumnya"). Two different
   steps:
   - The *initial check* is the one the user orders (for example "10 agent Sonnet high"): agents find the bugs, the
     agent fixes them.
   - The *re-check* tests out the fixes of the bugs that check found. It runs only after the user approves it
     explicitly, each time, and with the model and the thinking level (effort) the user chooses; the agent never starts
     one on its own, nor a second round. When the fixes are done, the agent asks with context: which findings were
     fixed, how many agents and areas it proposes, and that the user picks the model and the effort.
   In an approved re-check the agents receive the original findings, not the fix summary; each reproduces the original
   failure, looks for the same mechanism elsewhere, and returns a verdict per item (fixed, partly, not fixed, cannot
   tell) with its evidence (the test or probe run, file:line). An item found incomplete is fixed and, with the user's
   approval again, tested out alone; at most two rounds, then what remains goes into the register. CI is green as well.
   A fix that no agent other than its author tested out is not called done in a report: until the user approves a
   re-check, the report says the fix was tested by its author only.
   `RECHECK.md` is the list of those fixes across executions (user 2026-11-24, UD39, EXEC-RECHECK-LIST: "Recheck MD
   perlu dimention juga di AGENTS MD dan harus di update, jadi AI bisa refer ke recheck MD untuk cek item yang sudah
   diperbaiki tapi perbaikannya belum di QA"; "UD39 ok - masukan EXEC"). It is written by
   `python3 scripts/recheck_doc.py --write` from its one source, `verification/records/recheck_ledger.json` (one row per
   finding, keyed by run plus finding id; the step-8 ledger's rows moved into it on 2026-11-24):
   - A fix no agent other than its author tested out enters the ledger in the same commit as the fix: its key, the
     original finding as the checker wrote it (the ERRORS entry's symptom when no checker found it), its fix commits,
     where it runs, how its author tested it, status `waiting`; RECHECK.md is rewritten with it.
     `scripts/tests/test_recheck_ledger.py` fails when an ERRORS_AND_SOLUTIONS.md entry says its fix was tested by its
     author only and no row names it, when a status is unknown, a fix commit is not in Git, or where a fix runs differs
     from `verification/records/deployed_commits.json` (after a deploy, `python3 scripts/recheck_doc.py --sites`).
   - A feature no agent other than its author has checked (UD125, the user 2026-12-05: "item-item yang mesti dicek bisa
     dimasukkan ke list terlebih dahulu. Agar nanti kita bisa cek all at once") enters the ledger in the same commit as
     the feature: `from` feature, status `to_check`, `finding` what a checker must check, `fix_commits` the feature's
     commits; RECHECK.md lists them first ("Fitur baru menunggu cek pertama"). An approved check round takes them with
     the fixes; a feature checked becomes `checked` and each finding a row of its own.
   - At the end of a fix round the agent asks for the re-check as above, with the count from RECHECK.md (the items
     waiting, per area).
   - An approved re-check takes its items from RECHECK.md and gives each agent the original findings from the ledger
     (`finding`; for a row moved from the step-8 ledger, its `title` and `recheck_action`), not the fix summary. Each
     agent also checks collateral damage: it runs the tests of the files the fix touched (the fix commits' files) and
     checks the pages and workers that use those files.
   - The results update the ledger in the same task: the round (run, round, verdict, date, evidence) under the row's
     `recheck`, its status, then RECHECK.md is rewritten; the ERRORS_AND_SOLUTIONS.md entries and the report follow it.
9. **Record statuses follow the deploys.** After a deploy the statuses of the entries it carries are updated in the same
   task, and `verification/records/deployed_commits.json` gets the commits the beta and the live site run. A test
   (`scripts/tests/test_record_status.py`, `.github/workflows/records-status.yml`, `scripts/record_status.py`) compares
   the headings that say "not deployed", "on the branch" or "on the beta" with those commits; an entry with such a
   heading cites its fix's commit.

## Known slop

User decision 2026-12-15 (EXEC-TERMINAL-REFINE R2; defaults UD284, given with "Go gelombang 1"): "Arahnya adalah ketika
lets say AI done sudah buat sesuatu, (if user requests) main agents can refer to this document first untuk checking KNOWN
SLOP dan berdawarkan KNOWN SLOP ini maka main agent akan benchmark apakah slop2 ini ada di sesuatu yang baru di build tadi.
Sebelum masuk ke main checking oleh subagents. ... Agents MD harus mention dokumen ini dan MEWAJIBKAN untuk dibaca untuk
slop dihindari (if user requests ask for a check) dan WAJIB agar dokumen ini diupdate terus ketika ada slop2 baru." and
"kalo bisa SS dll juga buat referensi, kode juga dll".

`docs/known-slop/` holds every defect a checker or the user found and confirmed, by class (`KNOWN_SLOP.md`: what it looks
like, why it happens, how to measure it, its ERRORS ids and ledger keys, code and pictures), the checklist derived from it
(`CHECKLIST.md`) and a browser probe that measures the UI classes on any page (`probe/slop_probe.mjs`).
- **Mandatory before a check the user asks for** (a check round of sub-agents, a re-check, "cek"): the main agent reads
  `KNOWN_SLOP.md`, runs `CHECKLIST.md` on what was just built (the probe at the design system's widths first), fixes what it
  finds, and only then starts the sub-agents' check, giving them the checklist. Its report says, per checklist line, pass,
  fail (fixed in which commit) or not applicable, with the evidence.
- **Mandatory update for every new slop**, found by a checker or by the user, in the same task as its ERRORS entry: its
  class (a new class adds its `### KS-nn` section, its checklist line and, where it can be measured without knowing the
  page, a probe kind with its fixture pair), its row in the index (the ERRORS id with its classes, or the ledger key of a
  checker's finding without an ERRORS entry), and a picture where it helps (crops of the fixture only: no market data).
  `docs/known-slop/README.md` says how. `scripts/tests/test_known_slop.py` (`.github/workflows/records-status.yml`) fails
  when an ERRORS entry found or confirmed by a checker, or a checker's ledger row, is not catalogued.

## Questions to the user

User decision 2026-11-05: "Tolong update memori. Untuk setiap pertanyaan, harus dikasih konteksnya dulu." Every
question to the user, including an option list or a clarification, starts with its context, in plain language, before
the question itself:

1. What the thing is: name the table, feature, code group or step being asked about, and what it does, in words a
   non-developer understands (not only an internal label such as "Q-S2a" or "S1").
2. The facts: what the data or code shows now, with the numbers and examples (for example "3.058 kode di atas 4 huruf,
   seperti waran -W, data fitur sampai 31 Agustus 2026").
3. Why a decision is needed now and what each answer changes.
4. Then the options and the question.

A question that only makes sense to someone who has read the earlier turns or EXEC.md is incomplete.

## Mandatory workflow

1. Confirm the requested scope and exact target names with the user when ambiguous.
2. Inspect current Railway and database state before mutation. Use explicit project, environment, and service IDs from `PROJECT_CONTEXT.md`.
3. Preserve unrelated services, tables, rows, files, and user changes.
4. Apply the smallest safe change and verify it from the live system.
   - Tests (user decision 2026-11-23: "tes yang dijalankan bukan wajib full suite, tapi tes yg memang relevant
     (targeted) dan full suite wajib dijalankan apabila memang diperlukan"): run the tests relevant to the change; CI runs
     the full suites on every push. Run a full suite locally only when it is needed, for example a change to a test
     fixture or helper every test uses.
5. Record the change in GitHub during the same task:
   - Schema: add a forward SQL migration, refresh `DATABASE_SCHEMA.md`, and append `DATABASE_CHANGELOG.md`.
   - Metadata: update `Table_Catalog` for every new/changed public data table, `Column_Catalog` for every new/changed column in those tables, and `Feature_Catalog` for new/changed Feature definitions. Every active Feature definition must include a formula, plain-language analytical interpretation, recommended use, misuse warning, semantic review status, and validation-evidence paths; run `scripts/audit_feature_catalog_semantics.py` after a Feature change. Register safe Feature joins in `Feature_Relationship_Catalog` and generic AI tools/limits in `Tool_Catalog`. The only initial exclusions are `Database_Table_Status`, `Table_Catalog`, and `Column_Catalog` themselves. Register new/changed PostgreSQL routines in related `Table_Catalog.related_functions`; see `DATABASE_CATALOG.md`. Do not mark inferred meanings VERIFIED.
   - Performance: define high-frequency query patterns for each major Feature table and run bounded `EXPLAIN (ANALYZE, BUFFERS)` before adding a large index. A result limit does not prove scan efficiency. Record measured plan evidence and do not add speculative indexes. A table exposed to the AI passes `scripts/onboarding/measure_indexes.py` (the SQL Governor's scan, count and date-split rules; `NEW_TABLE_ONBOARDING_PLAN.md` section 3).
   - Data: append source metadata and verification results to `DATABASE_CHANGELOG.md`.
   - Railway infrastructure/config/deployment: update `.railway/railway.ts` if applicable and append `RAILWAY_CHANGELOG.md`.
   - Documentation/process: update the relevant Markdown file.
   - Generated files (user decision 2026-11-14, EXEC-GEN-CHECK, ERRORS M435): a file written by a script is rebuilt in
     the same commit as its source and has a test marked `generated_file` that compares it with what the script writes
     now. `.github/workflows/generated-files.yml` runs those tests on every push and pull request.
     `scripts/tests/test_generated_files.py` fails when a script in a `scripts` folder named build/generate/snapshot, or
     taking `--check`, has no such test and no reason in its `EXEMPT`. Fix a red run by running the generator its
     message names; never remove a mark to pass. When a generated file loses its last reader, remove the file, its
     generator and its test in the same commit.
   - Radar formulas (user decision 2026-11-15: "formula2 yang live saat ini di DEV harus selalu terupdate MDnya, at
     least untuk bagian radar dulu"): `RADAR_FORMULAS.md` explains every Radar formula in plain Indonesian with real
     examples. A change of a Radar function (`refresh_feature_07`, `refresh_feature_07_day`, the `feature_07_*`
     helpers) or of a row of `Feature_07_Radar_Rule`/`_Filter` updates it in the same task: apply on dev, run
     `python3 scripts/radar_formulas_doc.py --write` (the live thresholds and code fingerprints), rewrite the
     explanation and set its `explained-for` line to the new fingerprints. `scripts/tests/test_radar_formulas_doc.py`
     (every push) compares the document with the applied migrations; `.github/workflows/database-schema-docs.yml` (every
     day) rewrites the numbers from dev and turns red when the code changed but the explanation did not.
   - Overview formulas (EXEC-OVERVIEW, the same rule): `OVERVIEW_FORMULAS.md` explains every figure of the Market
     Overview page in plain Indonesian with real examples. A change of `apps/terminal-publisher/overview.py`,
     `apps/edge-bff/overview/src/model.ts` or `public.overview_stock_size` updates it in the same commit: run
     `python3 scripts/overview_formulas_doc.py --write` (constants and fingerprints, from the repository), rewrite the
     explanation and set its `explained-for` line to the new fingerprints. `scripts/tests/test_overview_formulas_doc.py`
     (every push) compares the document with the code; the daily workflow (`--check`) also compares the function on dev
     with its newest migration. After a publisher deploy, the last element of state.json `overview_stamp` (`CODE`)
     equals the document's `overview.py` fingerprint.
   - Watchlist formulas (EXEC-WATCHLIST, the same rule): `WATCHLIST_FORMULAS.md` explains every figure, badge and limit
     of the Watchlist page in plain Indonesian with real examples. A change of `apps/terminal-publisher/watchlist.py`
     (catalog, dates, badges) or `apps/edge-bff/app/watchlist.py` (limits) updates it in the same commit: run
     `python3 scripts/watchlist_formulas_doc.py --write`, rewrite the explanation and set its `explained-for` line to
     the new fingerprints. `scripts/tests/test_watchlist_formulas_doc.py` (every push) compares the document with the
     code. The page shows only the indicators of the file's catalog: a new indicator is a publisher change, never a
     list written into the page.
   - Sector formulas (EXEC-SECTOR-ANALYSIS, the same rule): `SECTOR_FORMULAS.md` explains every figure of the Sector
     Analysis page in plain Indonesian with real examples. A change of `apps/terminal-publisher/sector.py`,
     `public.refresh_feature_08_day` or `public.feature_08_weight` updates it in the same commit: run
     `python3 scripts/sector_formulas_doc.py --write`, rewrite the explanation and set its `explained-for` line to the new
     fingerprints. `scripts/tests/test_sector_formulas_doc.py` (every push) compares the document with the code; the daily
     workflow (`--check`) also compares both functions on dev with their newest migration. The page's weights come only
     from `feature_08_weight` (decision D1: market cap later is a new basis there, not a page change).
   - Corporate Actions formulas (EXEC-CORP-ACTION, the same rule): `CORP_ACTION_FORMULAS.md` explains every figure of the
     Corporate Actions page in plain Indonesian with real examples. A change of `apps/terminal-publisher/corp_actions.py`
     or of `public.corporate_action_on_price_grid`, `public.corporate_action_price_basis` or
     `public.corporate_action_payout` updates it in the same commit: run `python3 scripts/corp_action_formulas_doc.py
     --write`, rewrite the explanation and set its `explained-for` line to the new fingerprints.
     `scripts/tests/test_corp_action_formulas_doc.py` (every push) compares the document with the code; the daily workflow
     (`--check`) also compares the three functions on dev with their newest migration. A figure of the page that divides a
     per-share amount by a stored close goes through `corporate_action_payout` (ERRORS M583), never through a close read
     directly.
   - Broker P&L formulas (EXEC-BROKER-PNL, the same rule): `BROKER_PNL_FORMULAS.md` explains every figure of the Broker
     P&L page in plain Indonesian with real examples. A change of `apps/terminal-publisher/broker_pnl.py`,
     `apps/terminal-api/app/broker_pnl.py`, of the broker-pnl-worker's figures (`apps/broker-pnl-worker/src/figures.ts`,
     `answers.ts`, `round.ts`; EXEC-BROKER-PNL BP-SVC), of the `feature_09_*` functions and `refresh_feature_09`, or of the
     Accumulation criteria (`apps/edge-bff/catalog/broker_pnl_criteria.json`, the user 2026-12-05; how to change them:
     `verification/broker_pnl/CONTRACT.md` section 5.2) updates it in the same commit: run `python3 scripts/broker_pnl_formulas_doc.py --write`, rewrite the explanation and set its
     `explained-for` line to the new fingerprints. `scripts/tests/test_broker_pnl_formulas_doc.py` (every push) compares
     the document with the code; the daily workflow (`--check`) also compares the functions on dev with their newest
     migration. The walk has one SQL implementation (`feature_09_positions`); the page's TypeScript walk for one stock
     follows `verification/broker_pnl/CONTRACT.md` section 4 to the bit.
   - Leaderboard formulas (EXEC-LEADERBOARD, the same rule): `LEADERBOARD_FORMULAS.md` explains every figure of the
     Leaderboard page (Flow, Participants, Nego + Cash) in plain Indonesian with real examples. A change of
     `apps/terminal-publisher/leaderboard.py`, of the broker-pnl-worker's Leaderboard module
     (`apps/broker-pnl-worker/src/leaderboard.ts`: broker groups and Custom windows) or of the page's files that compute
     figures (`apps/edge-bff/leaderboard/src/model.ts`, `ctx.ts`, `panels.ts`, `cards.ts`) updates it in the same commit: run
     `python3 scripts/leaderboard_formulas_doc.py --write`, rewrite the explanation and set its `explained-for` line to
     the new fingerprints. `scripts/tests/test_leaderboard_formulas_doc.py` (every push) compares the document with the
     code and fails when the publisher's, the worker's or the page's z-score, percentile or top-3 rule differ (one rule on
     every panel, decision 8). No formula
     lives in the database, so there is no daily check on dev (as for the Watchlist). The contract the page reads is
     `verification/leaderboard/CONTRACT.md`.
   - Strategy Monitor formulas (EXEC-STRATEGY-ENGINE, the same rule): `STRATEGY_FORMULAS.md` explains every figure of the page in plain Indonesian. A change of the engine (`apps/strategy-worker/src` `bars.ts`, `engine.ts`, `kinds.ts`, `nearness.ts`,
     `trades.ts`), of `apps/strategy-worker/setups.json`, of `apps/edge-bff/app/strategy.py`, or of what judges, chooses and counts the AI traders' strategies on its table (`apps/asset-indicator-worker/src/setups.ts`,
     `apps/edge-bff/app/strategy_added.py`, `counted.py`; UD1120), or of the page's statistics (`apps/edge-bff/strategy_monitor/src/report.ts`, `sure.ts`; UD1177, UD1179) updates it in the same commit: run `python3 scripts/strategy_formulas_doc.py --write`, rewrite the explanation and set its `explained-for` line.
     `scripts/tests/test_strategy_formulas_doc.py` (every push) compares the document with the code.
   - Access rights (user decision 2026-12-15, EXEC-SYNC-15DES: "kalau bisa ini terus kita simpan dan perlu diupdate agar
     kita tahu hak akses setiap paket ada apa saja"): `ACCESS_MATRIX.md` says what each kind of user (not signed in, Free,
     Paid, admin) may open on the live site: the rights the user decided (written by hand), the rights now (generated)
     and the differences. Read it before changing a plan, a capability, a tab's stage, `principal.BETA_ONLY_PAGES`, or
     what a page shows a visitor or a Free account. Such a change updates it in the same commit: when a plan or a
     capability changed, `EDGE_WRITE_PLAN_RIGHTS=1 pytest apps/edge-bff/tests/test_plan_rights_snapshot.py` (rewrites
     `verification/records/plan_rights.json` from the migrated test database), then
     `python3 scripts/access_matrix_doc.py --write`, then its hand-written sections 1 and 3. A right the user decided
     changes only with the user's words; a difference from the decided rights is listed in its section 3 and told to
     the user. `scripts/tests/test_access_matrix_doc.py` and `tests/test_plan_rights_snapshot.py` fail when it is stale.
   - EDGE page performance (user 2026-12-06: "ok, setuju buat PAGE_PERFORMANCE.md"; budgets adopted "Oke, kalau gitu"): a
     new or changed EDGE page follows `PAGE_PERFORMANCE.md` (its rules, its budgets, its checks and the new page's
     checklist): data prepared by the publisher or a worker, view changes that redraw only what changed, long lists
     windowed, measured at the real data size, with timing and node-identity guards in the page's look check. A change
     that crosses a budget is a defect (ERRORS); a budget is tightened when a page beats it and loosened only with the
     user's approval. Its architecture reference is `PAGE_LOAD_ARCHITECTURE.md` (user 2026-12-11: "Buat juga dokumen ya
     dan update page_performance MD sebagai dokumen reference arsitektur"): how a page loads from the address to its
     figures (the steps, the hints, what is kept where, a growing file in parts). Read it before adding a page or
     changing how one loads; a change of a load step, a hint, a cache or a file's parts updates it in the same commit.
     `PAGE_PERFORMANCE.md` section 7 tells how a stock or a coin loads fast from the database to the candles (user 2026-12-26: "saya
     minta untuk dibuatkan satu dokumen. Dokumen ini di-mention di agents MD dan harus diupdate terus"; "tidak perlu MD baru"): the
     architecture, the gains, how to find a slow part, the failures and their cures, the tests, and what another site
     (edgefinance.id) copies. Read it before changing how an instrument is published, granted, fetched, kept, drawn or
     switched, when someone says a chart is slow, and before building another site on this data. A change on that road, a
     new trap or a new test updates it in the same commit; `scripts/tests/test_page_performance_doc.py` fails when they part.
   - EDGE charts, tables and layout (user decision 2026-12-10, EXEC-UD188-PANELS: "kamu buat aja standar interaksi chart
     dan standar UI table dan tata letak. Ensure dokumen ini ... harus juga dibaca oleh agent ketika dia melakukan
     desain"): before an agent designs or changes a chart, a table, a list, a panel, a window or an HTML mockup of EDGE, it
     reads `CHART_INTERACTIONS.md` (hover, axis chips, zoom, pan, axis stretch, the default view and its reset, selection,
     panes) and `UI_TABLES_LAYOUT.md` (equal column gaps, whole rows, no blank space, scrolling lists, windows, resize). A
     new or changed one meets their rules, adds the measured browser checks they name, and updates their compliance tables
     in the same commit; a rule changes only with the user's approval.
   - EDGE design system (user decision 2026-11-18, EXEC-DESIGN-SYSTEM): a new EDGE page, panel, chart or HTML mockup
     follows `.claude/skills/edge-design-system/` (spec v1.2, its canonical layer and components); a change to the
     system itself rebuilds its claude.ai copy as that folder's `README.md` says.
   - EDGE front-end: wording goes in `apps/edge-bff/static/edge-labels.js`, Orc's response shape only in `static/edge-view.js`, the look in `static/index.html`; an edited one-file preview returns with `preview/edge_preview.py import` (README, Front-end structure). Backend lines for the user go in `apps/market-ai-orc/app/user_texts.py` (plain Indonesian, no internal names; `tests/test_user_texts.py`). A new browser storage key (localStorage, sessionStorage or IndexedDB) in the shell or any page needs its entry, `browser` or `user`, in `apps/edge-bff/shared/edge-session.ts` (`STORAGE`); after editing that file run `node shared/build-shell.mjs` from `apps/edge-bff` and commit `static/edge-session.js` with it (`tests/test_storage_registry.py` fails otherwise; ERRORS M473).
   - EDGE Terminal look (user decision 2026-11-07, ERRORS M385): every change to the Terminal's look (`apps/edge-bff/terminal/src/styles/`, markup or layout in `src/app/`) runs `node verification/terminal_api/terminal_look/look_check11.mjs` on the build before it is committed. It reads the rendered pixels and fails when a text start is more than 1px off its column, a heading's text is more than 1px off the middle of its band, any visible switch's knob is more than 0.5px off the middle of its track, or a control row is not one line with its market choice at the right. A new heading, switch or control row is added to the check in the same task; a failure is fixed or reported to the user, never skipped.
   - AI tools: when a model tool, a sandbox session helper, a method guide, or the switch that turns one on is added, removed, renamed or changed, regenerate `AI_TOOLS.md` in the same task with `scripts/generate_ai_tools_doc.py` (from `apps/market-ai-orc`, its venv). When a dev `AI_ENABLE_*` switch changes, regenerate with `--flags` built from `railway variables --kv` (names and true/false only, never other values) so the dev snapshot is current. Every new name needs its plain-language sentence in the generator's `PLAIN`. `apps/market-ai-orc/tests/test_ai_tools_doc.py` fails when the file and the code drift apart.
   - AI models: when a model call is added, removed or changed (model, reasoning, output-token limit, tools, structured output, provider routing), when a model setting is added or renamed in a service's `config.py`, or when a model, reasoning, token, provider or slot variable changes on Railway, regenerate `AI_MODELS.md` in the same task with `scripts/generate_ai_models_doc.py` (from the repository root). For a Railway change pass `--dev-values` with the listed names and their values only (never secrets; the generator refuses secret-looking values). Every new call site needs its plain-language sentence in the generator's `PURPOSE`. `apps/market-ai-orc/tests/test_ai_models_doc.py` fails when the file and the code drift apart.
   - AI router: when the routing criteria change (classes, their descriptions, the action each class runs, the fallback, or which requests the router reads), update `AI_ROUTER.md` in the same task (it is generated from the router code with `scripts/generate_ai_router_doc.py` once the first-turn router lands) and re-run the router benchmark set before deploying.
   - System prompt: when the rendered orc system prompt or the final-response schema changes (any prompt text in `apps/market-ai-orc/app/orchestrator.py`, any field description in `app/schemas.py`, or a prompt switch of the dev profile), record a snapshot in the same task with `scripts/snapshot_system_prompt.py record <name> --decision "<user's words and date>" --change "<what changed>"` (repository root, the orc venv). `prompts/SYSTEM_PROMPT_HISTORY.md` lists every version and how to fall back (user decision 2026-10-08). `apps/market-ai-orc/tests/test_prompt_history.py` fails when the code renders a prompt or schema the newest snapshot does not hold.
   - Errors: record every new error, defect or data problem in `ERRORS_AND_SOLUTIONS.md`: symptom, verified root cause, solution, status and lesson for new data (Part D). When a fix lands, update the entry's status in place; never delete entries. If the lesson changes how data must be shaped, update Part A too.
   - After a direct Railway dashboard or CLI configuration change, run `railway config pull --force` and `railway config plan` so `.railway/railway.ts` matches the live project.
6. Run `git diff --check`, review the diff, commit and push the working branch. Push or fast-forward `main` only with
   the user's confirmation for that deploy (section "Deploys" below: a push to `main` deploys), then verify the branch
   matches `origin/main`.
7. If the GitHub push fails, report the task as incomplete and explain what remains unpushed.

## Model and provider

`AI_MODELS.md` lists every model call, its settings and the dev values; keep it current (Mandatory workflow, AI models).

The user decided on 2026-09-27 that `market-ai-orc` keeps the model `deepseek/deepseek-v4.1-flash` through OpenRouter's default provider routing. Do not set `AI_PROVIDER_SORT`, do not change `AI_MODEL`, and do not switch provider without the user's explicit approval.

On 2026-09-30 the user approved a model switcher: `AI_MODEL_SWITCH=1` (default) runs `AI_MODEL` (`deepseek/deepseek-v4.1-flash`), `AI_MODEL_SWITCH=2` runs `AI_MODEL_2` (`xiaomi/mimo-v2.6-pro`). Model 1 stays the default; leave `AI_MODEL_SWITCH` unset or `1` except for a test the user asked for, and do not change `AI_MODEL` or `AI_MODEL_2` without approval.

On 2026-10-04 the user approved (plan `PLAN_FINAL_2026-10-04.md`, decision K1) `AI_MODEL_2=xiaomi/mimo-v2.6-flash` with `AI_MODEL_SWITCH=2` on dev, measured first with a small golden test; `AI_MODEL` stays `deepseek/deepseek-v4.1-flash` as the way back (`AI_MODEL_SWITCH=1`). The same day the user approved routing away from providers that barely discount cache reads: `AI_PROVIDER_MAX_CACHE_PRICE_RATIO=0.25` on dev, a list derived from OpenRouter's endpoint pricing (`app/provider_policy.py`). `AI_PROVIDER_SORT` stays unset; any other provider change still needs approval. Later on 2026-10-04 the user switched dev back to DeepSeek (`AI_MODEL_SWITCH=1`) before the final golden test; `AI_MODEL_2` stays `xiaomi/mimo-v2.6-flash` for a later test. The provider rule applies to the model in use (DeepSeek: Relace, Wafer and InferenceNet skipped). Later on 2026-10-04 the user kept the provider routing as is (O1 not done) and kept `xiaomi/mimo-v2.5` (web-governor slot 2) for event classification, cross-checked by slot 1.

On 2026-10-05 the user approved a speed preference after the p1 analysis (M75 recurrence on Sail Research): `AI_PROVIDER_MIN_THROUGHPUT=50` on dev, sent as OpenRouter `provider.preferred_min_throughput` `{p50: 50}`. It is a preference, not a filter or a sort: slower endpoints are tried last and the price weighting stays on. `AI_PROVIDER_SORT` stays unset; changing the threshold or any other provider setting still needs approval.

On 2026-10-13 the user approved a model choice per message in EDGE (EXEC-MODELS: "kita akan menambahkan model2 ini
bisa di toggle model dan intellegence level di EDGE (Default router tetap low)", "Ok, go defaultnya adalah deepseek V4.1
flash HIGH ya"): the agent loop may run `deepseek/deepseek-v4.1-flash`, `z-ai/glm-5.3-flash`, `xiaomi/mimo-v2.6-flash` or
`qwen/qwen3.8-flash` (`apps/market-ai-orc/app/model_choices.py`; `xiaomi/mimo-v2.6-pro` removed on 2026-10-13, EXEC-LOGOS:
"Keluarin saja Mimo pro ya"); EDGE starts on DeepSeek
V4.1 Flash high, while a request without a choice keeps `AI_MODEL` and `AI_REASONING_EFFORT` (medium on dev). The
routers, follow-up suggestions and small checks stay on `AI_MODEL` with reasoning low; the web governor is unaffected.
Adding or removing an offered model, or changing EDGE's default, still needs the user's approval.

On 2026-10-06 the user decided "1 conversation ID = 1 session ID … RUN ID ya bisa berbeda" (EXEC-S): every model call
of a conversation (each turn, each mode 4 step, the routers) sends the conversation id as OpenRouter's `session_id`,
its sticky-routing key, so the calls stay with one provider endpoint and reuse its prompt cache; a request without a
conversation id keeps the run id. This changes no variable; `AI_PROVIDER_SORT` stays unset.

On 2026-09-30 the user approved mode 4 (`AI_ENABLE_MODE4`, `app/mode4.py`) and a mode switcher: `AI_MODE_SWITCH` sets the default mode (1 AUTO, 2 ANALYSIS, 3 RESEARCH, 4 MODE4) and `analysis_path` chooses per request. The user chose default 4 on dev; do not change `AI_MODE_SWITCH` without approval.

## Fast-lane defaults

On 2026-10-14 the user approved V4 (EXEC-FASTLANE): the fast lane takes fixed defaults instead of letting the model
weigh open parameters, and the user may tweak them. They live in one named table, `FASTLANE_DEFAULTS` in
`apps/market-ai-orc/app/fastlane_defaults.py`, active only with `AI_FASTLANE_DECISION_RULES=true` on `market-ai-orc`:

| Name | Meaning |
|---|---|
| `large_threshold_percentile` | a "large" or "high" value is at or above this percentile of the entity's own history |
| `rolling_window_days` | a rolling or "recent" window the user does not name, in trading days |
| `forward_horizon_days` | the horizon of a forward return the user does not name, in trading days |
| `history_years` | how far back a data need reaches when the user names no period |
| `span_week_trading_days` | "1 minggu terakhir": trading days back from the last available date (5) |
| `span_month_trading_days` | "1 bulan terakhir": trading days (21); "3 bulan" is three times this |
| `span_year_trading_days` | "1 tahun terakhir": trading days (252) |
| `feasibility_entity_years` | `check_data_feasibility` is called first only above this many entity-years |
| `largest_buying_measure` | reading of "pembelian tertinggi" / "beli terbesar": net value (buy minus sell), gross shown beside it |
| `foreign_party` | reading of "asing": the foreign investor type of the transactions, not the broker's own type |
| `event_date_meaning` | reading of a rebalancing or event date ("tanggal efektif"): the implementation close |

Entries with `unit` "reading" (O5, user 2026-10-15) are readings of words the user leaves open: the user's words and
the conversation's facts come first, and the model may still ask back.

To change a value: edit its `"value"` in that file (keep `unit` and `means` true), run
`pytest apps/market-ai-orc/tests/test_fastlane.py`, push `main` with the user's confirmation (orc redeploys itself;
claim it only at `SUCCESS`; section "Deploys"), and
record the old and new value with the user's words in `EXEC.md` (EXEC-FASTLANE). Adding or removing an entry also
changes the decisions note (`app/orchestrator.py`, `FASTLANE_DECISIONS_NOTE`) and its test. The standard lane never
reads this table.

## Security

Never commit secret values, database URLs, passwords, private keys, Railway tokens, Stockbit JWTs, or GitHub PATs. For a secret change, record only the variable name, Railway scope, action, and verification status. Redact secrets from logs and terminal output.

Railway resolves a reference variable (`${{service.NAME}}`) when the referencing service is deployed. After a secret or any referenced variable changes at its source, list its consumers with `python3 scripts/railway_reference_consumers.py <service>.<NAME>` and redeploy each of them (`--redeploy`, with the user's approval for the change); a consumer left undeployed keeps the old value (ERRORS M308: web search refused for 13 days on the OpenRouter key of an older deploy). The script reads the consumers from the live project and prints names and references only.

## Deploys

User decision 2026-11-22: "Tolong untuk selanjutnya, deploy workflow harus dengan konfirmasi saya. masukkan ke
memori." Every deploy waits for the user's confirmation, asked with context (what moves, which services and sites it
reaches, what the live site sees) and given for that deploy; an earlier go or an approved plan is not a confirmation.
A deploy is any action that starts a deployment of a Railway service:
- a push, merge or fast-forward of `main` (the beta's `edge-bff` and every GitHub-connected service whose watch paths
  it touches deploy from it: the publisher, a price feed and market-ai-orc reach the live site
  too);
- moving `live` (the rules of "The live site" below hold as well);
- a CLI upload (`railway up`, `deploy.sh`, the backtest-worker's upload), `railway redeploy`, a Run Now that deploys,
  `railway config apply`, and a variable change that redeploys a service.
Before asking, read what is already waiting: a deployment of another session in WAITING or BUILDING deploys by itself
when its CI turns green (`railway deployment list`), and is named in the question. The session branch is pushed
freely: no service deploys from it. A scheduled cron run and the user's own Telegram buttons are not deploys.

Sync before every push or deploy to `main` or `live` (the user 2026-12-16: "tambah aturan di agents md push/ deploy ke
main atau live harus terlebih dahulu di dahului dengan sync dengan konrisi latest commit main/ live di backend."). Other
sessions push `main` and upload services while a session works (2026-12-16: `main` moved to `cbdf6e02` and terminal-api
was uploaded during EXEC-SYNC-15DES, neither recorded when read). So before asking for the deploy, and again right
before running it:
1. `git fetch origin main live`. Merge the latest `origin/main` into the session branch (`git merge`; never a rebase or a
   force push over another session's commits; a conflict is resolved keeping both sides, an id taken twice renumbered).
   A move of `live` targets a commit that contains `origin/live` (a fast-forward only).
2. Read what runs now: the beta's and the live site's `/version`, and the latest deployment of each service the push or
   upload reaches (`railway deployment list`: SUCCESS, WAITING, BUILDING). Compare them with `origin/main`,
   `origin/live` and `verification/records/deployed_commits.json`. A deploy another session made and did not record is
   named in the question and recorded with this deploy.
3. Run the targeted tests on the merged result, not on the branch as it was before the merge, and always the tests marked
   `generated_file` (`python -m pytest -m generated_file` in `scripts/tests` and in `apps/edge-bff`): two sides that change a
   generated file's sources merge without a conflict and leave the file of neither tree (ERRORS M1158).
4. Push as a fast-forward of the head just fetched. If the remote moved after the user's confirmation, sync again; when
   the new commits change which services deploy or what the live site sees, tell the user before pushing.
A CLI upload of a shared service (terminal-api, a worker) is made from a commit that contains the latest `origin/main`,
never from an older branch state.

Wait for CI (user decision 2026-11-23: "Untuk live dan beta matikan wait for CI. Kamu tetap lihat hasil CI dan lapor kalau
merah. Akan kita buat wait for CI ini aktif untuk live ketika dekat2 launch."): edge-bff, edge-bff-live and screener-worker
deploy without waiting for GitHub Actions (`.railway/railway.ts` `checkSuites: false`; the user switched it in the
dashboard, ERRORS M514). CI still runs on every push. Wait for CI comes back on edge-bff-live near the launch
(EXEC-MU-ACCOUNTS, Carried open parts). A change of Wait for CI updates this paragraph, `LIVE_PROMOTION.md` and
`INDICATOR_BETA_TO_LIVE.md` (Part A step 11) in the same commit.

CI runs in parallel; the agent does not stop for it (the user 2026-12-16: "Catat ini di agents md terkait pengecekan CI. Sudah di note lebih dari 10x. Deploy tidak menunggu ci, ci berjalan pararel dan hasilnya di cek. Fokus building. Baru once done sampai akhir pengecekan ci. Ini ibarat kita berhenti di tiap belokan." The same rule, said before: 2026-12-06 "deploy
tidak perlu menunggu ci hijau tapi Ci tetap di monitor apabila merah"; 2026-12-16 "Menunggu result CI tidak harus
dilakukan untuk mengizinkan deployment"; ERRORS M812):
- No deploy, upload, push, report or next build step waits for a CI run, on any service or site (`live` included, a CLI
  upload included). The agent never sleeps, polls or waits on CI between steps; it goes on building.
- CI is read once, at the end of the work the user asked for (all of it built, deployed and recorded): every run of
  every commit pushed to `main` or `live` in that work, to its end. Each red run is reported with what failed and a
  proposal (a fix, or a rollback to the deployment RAILWAY_CHANGELOG names), and fixed in the same work. Work only on
  the session branch has no CI watch at all.
- On `main` a check that runs is let finish, and only the newest commit waits behind it (the user 2026-12-26, UD661: "Kirim
  dan atur CI"; `cancel-in-progress` in the workflows, `scripts/tests/test_workflows_main_ends.py`): before, each push of
  another session cancelled it and a red suite stayed unseen (ERRORS M701, M1197). A commit whose own run was left out is
  read by the next run that ends on a commit holding it; "cancelled" is never "not red".
- A result already known when a step comes (a red run seen in passing, without waiting) is used: a red run on the
  commit about to be deployed is named in the question for that deploy, with its fix. A guide or README that still
  makes a green run a condition of a step is out of date: this paragraph wins, and the guide is corrected.

## The live site

User decisions 2026-11-19 and 2026-11-20 (EXEC.md option A): the beta (`edge-bff`, edge-bff-dev.up.railway.app, the
admin only, every feature first) and the live site (`edge-bff-live`, app.edgefinance.id).
- `edge-bff-live` deploys only from branch `live` (Wait for CI off since 2026-11-23, section "Deploys"). Never `railway up` to it: a CLI upload skips both
  `live` and CI, and the next push to `live` silently replaces it (live checker after the switch-on, F6).
- The engines both sites use (screener-table, broker-pnl-worker, pattern-worker, alert-worker) are one of each, locked to branch `live` (the user 2026-12-27: "Satu mesin dikunci"), so
  a deploy of the beta is not felt on the live site (all four since 2026-12-27; `python3 scripts/engine_lock.py`). Never `railway up` to one of them; the beta's new Screener reads `screener-table-beta`: a change is tried on a copy
  `<engine>-beta` the beta alone uses (`LIVE_PROMOTION.md` section 1b). An engine that writes to the shared database keeps a copy's rows apart from the live site's.
- `live` moves only to a commit the beta already runs (its latest SUCCESS deployment), with the
  user's go; record it in RAILWAY_CHANGELOG.md. Rollback: EXEC.md option A.
- Beta work reaches the live site only on the user's request, never on a schedule (user, 2026-11-20: "Tidak bisa
  pengembangan di beta dibawa live on schedule basis. Semuanya harus on request basis."). Before moving `live`, read
  `LIVE_PROMOTION.md` and run `python3 scripts/live_diff.py --sites`, then tell the user everything that moves with
  the commit (whole commits move, not one feature).
- Every tab, page and catalog item has its stage in `apps/edge-bff/catalog/releases.json` (`tabs`, `items`; unlisted
  is lab). Lab stays off on the live site for everyone, the admin's `*` included, and stays on the beta. A catalog item
  at `preview` (user 2026-11-23: "promote ke live hanya admin saja yang bisa lihat, user paid tidak bisa lihat") is on
  both sites for the admin only; no plan holds it by stage, nor by `{"all": true}` (UD28, "Ok A"); its definition and
  formula are public (LIVE_PROMOTION.md §3 "Preview"; `INDICATOR_BETA_TO_LIVE.md` Part C). Which path a request takes
  (beta only, live for the admin only, released): LIVE_PROMOTION.md §4, its first table. A tab is lab or released only.
  Since 2026-11-23 (the user: "Cabut tes penjaga lab") a new catalog item may enter at `lab` (the beta only):
  indicators by `INDICATOR_BETA_TO_LIVE.md` (a Flow indicator by its section "A lab Flow indicator", since 2026-11-23);
  Screener metrics and presets as data. A candle pattern may not be lab yet (`tests/test_releases.py` `LAB_KIND_HELD`:
  not dry-run); it enters as `released` only with the user's go, or stays off `main`. Since 2026-12-17 a tab may be lab
  (EXEC-CHART-PATTERNS CP53 B, the user: "membangun dukungan tab lab dulu"): it is declared in
  `apps/edge-bff/catalog/lab_tabs.json`, the server hands its rail entry only to the principals holding it (the admin on
  the beta), and no public shell file names it (LIVE_PROMOTION.md §3). An item no worker gates by id, or one the shipped
  code names, is never lab. A new tab is its own `<tab>-app`.
  `tests/test_live_switch.py` fails when a capability tab or a page of the shell has no entry. Migrations stay
  expand-only while the live site runs older code on the shared database.
- Connecting a repository or changing a deploy trigger is an account action the session's project token may not do
  (ERRORS M514): ask the user, naming every field (repository, branch, root directory, Wait for CI), and read it back.

## Postgres memory after large updates

User decisions: 2026-11-01 (ERRORS M319): "Restart terencana Postgres sesudah setiap backfill besar. Memori langsung
bersih, dengan jeda sekitar satu menit." 2026-11-03 (EXEC-PG-MEMORY): "Jalankan 1 dan 2. No 1 harus well documented to
ensure bahwa ketika ada update besar yang sifatnya ad hoc, maka AI agent aware akan hal ini. Untuk nomor 2, kita coba
turunkan menjadi 1 giga." The same day, after the 1 GB test: "Pake 1 gb likely Setiap query akan timeout. Kembalikan ke
4GB ya sekarang tapi keep existing path in case kita mau adjust memory Postgres in the future supaya lebih gampang."

Why it matters:
- Railway bills the Postgres container's memory, and that includes the Linux page cache a large read or write leaves
  behind.
- The cache stays for hours after the work ends (it held 4 GB for 3 hours on 2026-11-02).
- The container limit is 2 GB since 2026-11-09 (user: "Naikkan limit sementara ke 2 GB"; "Limit ram keep 2gb dulu,
  nanti saya yg rubah"), after 1 GB from 2026-11-06 (user: "minta tolong untuk memory progress di cap jadi 1 GB..
  sekarang 4GB") stopped a rebuild for memory; `.railway/railway.ts`, `Postgres.deploy.limitOverride` (recorded from the
  live limit 2026-11-15, ERRORS M455). The 1 GB test of 2026-11-03 made year-wide queries take
  3–6 minutes (AI-shaped queries 0.1 s); 4 GB was used 2026-11-03 to 2026-11-06. Postgres itself uses about 0.1–0.3 GB at rest (`shared_buffers` 128 MB);
  the rest is cache.
- To change the limit, run `python3 scripts/set_postgres_memory.py --gb N` (check: guards, the `railway.ts` edit, the
  plan), then the same with `--apply` (Postgres restarts, about 12 seconds; the limit, start time and edge-bff `/ready`
  are read back). Only with the user's approval; record it in `RAILWAY_CHANGELOG.md` and `EXEC.md`.

Automatic cache drop (EXEC-PG-EVICT, UD206, ERRORS M660, M443; user go 2026-12-12: "Go bangun opsi A, restart terjadwal
dimatikan. Also di AGENTS MD ada aturan restart otomatis setelah update besar. Should take into M443 to ensure that
restart tidak beririsan dengan trigger masalah M443. Tombol restart manual juga... Restart manual setelah that JOB besar
selesai"); it replaced the scheduled restart of EXEC-PG-RESTART-CRON (2026-11-03):
- `public.evict_file_cache()` (migration `20261212_050`) drops the page cache of the data directory in seconds
  (`posix_fadvise(DONTNEED)`, run by Postgres itself): no restart, no connection cut, the data untouched. It refuses
  while another statement, an autovacuum worker or a declared job (an advisory lock) runs. `memory.reclaim` and
  `drop_caches` are read-only on Railway (tested 2026-12-12).
- Service `postgres-memory-cron` runs `scripts/restart_postgres.py --cron` every 30 minutes (`15,45 * * * *`,
  `EVICT_SCHEDULE`, the same value in `.railway/railway.ts` and `apps/postgres-memory-cron/railway.json`). A tick drops
  the cache when the automatic cleanup is ON, memory is at least 0.5 GB and every guard passes; otherwise it does
  nothing, sends nothing and the next tick tries again.
- Guards (one place, `checks()`): no cron of another service that works on this Postgres within 45 minutes either side (read
  live: a service that holds this database's address; a job of another database never counts, ERRORS M1177), outside B6
  (07:00-08:45 and 19:00-20:20 WIB), the activity readable (a role that cannot see other sessions, such as pgweb, is
  refused), and no running work: a client statement, a session idle in a transaction, a session holding an advisory
  lock (the publisher, a loader, a backtest slot, a `run_job.sh` job), a Stockbit round RUNNING, a user run (M340), or
  (for the cache drop) an autovacuum worker.
- A restart is only the Telegram button "🔄 Restart Postgres": it waits up to 60 minutes until no job runs (M443), then
  restarts or refuses with the reason. Nobody restarts by hand from an agent session (pgweb cannot see the jobs:
  `activity_unreadable`); `--force` skips only the memory threshold. "🧠 Postgres memori: status / auto ON-OFF" shows and
  switches the automatic cleanup (`PG_EVICT_AUTO=false` on the service turns it off whatever Telegram says).
- Telegram messages (source `Postgres_Restart`): 🧹 cache dropped, ⚠️ refused with the reason (a Run Now or the button; once a
  day, 09:15 WIB, when the schedules leave no free tick in 24 hours: a new cron on this database then needs another time),
  ❌ failed, 🧪 check; for the button 🔔, ⏳ and ✅ too. `PG_RESTART_MODE`: `check` decides and reports, `apply` acts.
- A long job declares itself: every `scripts/onboarding/run_job.sh` job runs through `declare_job.py`, which holds the
  shared advisory lock `db_long_job` for the job's life. A long job started any other way holds an advisory lock of its
  own (or `db_long_job`, shared) on one connection while it works.
- An always-on service that must be the only copy of itself never takes a plain advisory lock on this database: it reads as a job
  that never ends, and no cache drop and no restart happens while the service lives (ERRORS M1592). It takes the class `only_copy`:
  `pg_try_advisory_lock(hashtext('only_copy'), hashtext('<its name>'))` (the model: `apps/ai-gateway/app/engine/main.py`), which the
  guard and `evict_file_cache()` leave out. A lock held for more than 12 hours is told in Telegram once a day (09:15 WIB).
- The code is uploaded with `apps/postgres-memory-cron/deploy.sh` (not GitHub-connected); its token is the variable
  `RAILWAY_RESTART_TOKEN` (a project token of its own; revoke it in Project Settings → Tokens to stop everything).
- Details: `apps/postgres-memory-cron/README.md`.

A large update is any one of these, scheduled or **ad hoc**. When in doubt, treat the work as one.
- a Stockbit broker or event round (`stockbit-updater`, `UPDATE_TABLE.md`);
- a backfill or a full recalculation of a Feature or `_INDEX` table;
- a Feature repair job (for example `verification/feature04_bonds/repair_job.py`);
- a price refill or a price correction (`idx-price-cron` manual, fixed-income correction);
- a manual or backfill run of `terminal-publisher`;
- a migration that rewrites or copies a large table, or builds an index on one;
- any job that reads or writes millions of rows;
- the schema document and `Database_Table_Status` refresh (`scripts/sync_database_schema.py`, e.g.
  `verification/database_table_status_20261025/refresh_job.py`): it reads `max(...)` of every table, a full read of the
  large Feature tables (`sync_database_schema.py:636-700`; 0.81 → 2.93 GB on 2026-11-05, ERRORS M350; user 2026-11-05:
  "Untuk point nomor 4 OK").

After a large update and its reader checks:
1. Nothing to restart: the next tick at :15 or :45 drops the cache once the job and its autovacuum have ended. To drop it
   now, run `python3 scripts/restart_postgres.py --evict-now` (Railway Run Now of postgres-memory-cron; that run waits up
   to 30 minutes for running work, keeps the time guards, and Telegram reports the result). A refusal names its
   reason; the next tick tries again.
2. A job started with `scripts/onboarding/run_job.sh` does step 1 itself when its `params.json` has
   `"large_write": true`; every other job ends with a `POSTGRES_MEMORY` line.
3. A restart is not part of this procedure. If Postgres itself misbehaves, ask the user to press "🔄 Restart Postgres";
   it waits for running jobs (M443).
4. Market Overview (ERRORS M442): the publisher rechecks by content only the newest 3 market dates
   (`RECHECK_SESSIONS`), and every stock's closes of the 300 series dates (ERRORS M1118, since terminal-publisher
   `21860291` of 2026-12-25): a price history written again, a split's re-pull included, is published by the next daily run by itself.
   When the update rewrote older dates of the IHSG bars, or of Feature 01, 04 or 06 without the prices,
   republish the Overview with the manual mode: `TERMINAL_PUBLISH_MODE=overview` on terminal-publisher
   (`--skip-deploys`), a CLI upload of the commit the publisher already runs (`git archive`, so no undeployed change
   ships), Run Now, then `daily` again and a second upload (no run). Run Now starts the latest deployment with its own
   variables: without the upload it runs `daily` (ERRORS M671). Both uploads are deploys: the user's confirmation for
   each (section "Deploys"). It reads about 1.2 GB of Feature 04; the next tick drops that cache.

Before a deploy of `market-ai-orc` or a Postgres restart (the button checks it itself), check that no user run is active (`edge_bff.jobs` QUEUED,
RUNNING or RECOVERING; `AI_conversation_turn` RUNNING); wait until none is (ERRORS M340).

Heavy jobs raise `work_mem` to 64 MB and backfills raise `maintenance_work_mem` to 256 MB per connection. Run them one
at a time; below 4 GB this is required. If Postgres is killed for memory (a restart nobody started, `pg_postmaster_start_time`
newer than expected, connections dropped during a heavy job):
- stop the job;
- record it in `ERRORS_AND_SOLUTIONS.md`;
- ask the user before changing the limit (`scripts/set_postgres_memory.py`).

## History rules

- Never edit an old migration after it has been applied. Add a new migration.
- Do not use GitHub as a row-by-row database mirror. Record data-load metadata and keep operational row history in PostgreSQL load logs.
- Do not claim a Railway deployment succeeded until its exact deployment reaches `SUCCESS`.
- Do not claim a database change succeeded until the live schema/data has been read back and verified.
