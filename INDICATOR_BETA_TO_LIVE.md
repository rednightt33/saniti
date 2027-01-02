# A new indicator: beta only (lab), then live

A checklist an agent follows literally, step by step, for a new technical indicator of the Terminal (the `I` series of
`apps/edge-bff/terminal/src/data/indRegistry.json`) that the Terminal draws, the Screener screens and the Backtest tests.
Part A puts it on the beta only (the `lab` stage); Part B releases it to the live site when the user says so; Part C,
when the user asks for it, puts it on the live site for the admin only first (the `preview` stage), and Part B then
releases it from there. Part D brings an indicator of the Terminal to the new Screener, the AI and the connector for Claude.

The user, 2026-11-23: "Ok untuk indicator beta to live MD, masukan ke agents md beserta 2 docs sebelumnya agar AI bisa
refer that" and "Cabut tes penjaga lab". The plan behind it (the user, 2026-11-22): 10 to 20 new indicators built and
tested on the beta only, in the Terminal, the Screener and the Backtest; each moves to the live site only when the user
says so.

Checked by a dry run on 2026-11-23 in a copy of the repository: a lab indicator I54 (Price Z-Score) planted by Part A
steps 1-6, every page built, the suites run (green once the test fixes it found were made: the loader, the look-ahead
gate, the derived counts, the Screener overlay test), then released by Part B step 2 and run again. The deploy and
on-site steps (Part A 11-13, Part B 5-8) were not run (no deploy); the formula test of Part A step 7 is there because the
run showed that the page tests never see a lab formula. The files and lines it changed are cited.

**Ids in this guide (updated 2026-12-27).** The examples say I54 (and FL53): the ids of the dry run of 2026-11-23.
I54-I60 are now the seven Pine indicators released on 2026-11-26 (EXEC-PINE-INDICATORS), I61-I68 and FL53-FL62 were released together on
2026-12-27 (EXEC-LIVE-PARITY stage 3), and no indicator is lab. A new indicator takes the next free id read from the registry (I69 and FL63 on 2026-12-27);
read every "I54" below as that id, and every count as the registry's count on the day.

**Read with it:**
- `SCREENER_ONBOARDING.md` §2.11 (the worked example of a released indicator, end to end: formula, registry, parity,
  overlay, tests, deploy order, records) and §3.2 (the one-page checklist). They predate the lab stage; this file says
  where the lab differs.
- `LIVE_PROMOTION.md` §3 (the lab, preview and released switches, what keeps a lab item off the live site and a
  preview item from everyone but the admin) and §4 (the steps of every promotion).
- `BACKTEST_END_TO_END.md` and `apps/edge-bff/backtest/CONTRACT.md` before any change the Backtest reads; AGENTS.md
  "Backtest look-ahead gate".
- AGENTS.md "Deploys" (every deploy waits for the user's confirmation) and "The live site".

## What the lab stage does (and what it does not)

| Place | A lab indicator | Where it is enforced |
|---|---|---|
| Terminal page, public build (every visitor, the live site, any account on the beta but the admin) | absent: no registry entry, no formula | `apps/edge-bff/shared/release-filter.mjs` (`releaseFilter`, `labAlias`: `@edge-lab` is `terminal/src/lab/none.ts`); `tests/test_3f_public_bundles.py` |
| Terminal and Backtest pages, lab build | present, entry and formula | the same filter with `lab: true` (`static/terminal-app-lab`, `backtest/dist-lab`) |
| Strategy Monitor, Indicators tab (`strategy_monitor/src/board`, `terminal/src/app/lab/board`) | in its lab build alone; a new indicator of a coin's contract becomes a column by itself, or `terminal/tests/lab/board/columns.test.ts` fails for want of its figure | `apps/edge-bff/strategy_monitor/vite.config.ts` `@edge-lab-board`; `tests/bundle.test.mjs`, `tests/test_3f_lab_pages.py` |
| Who gets a lab build | the admin on the beta who holds every item (`auth.lab_admin`, `catalog.holds_every_item`) | `apps/edge-bff/app/main.py` `page_app` (`lab_build`); never on the live site |
| Screener page | no lab build: its builder reads the catalog the worker answers (`screener/src/api/live.ts` `catalog`), and edge-bff lists a lab entry only to its holders (`catalog.tab_list`) | `tests/test_3f_tab_catalogs.py` |
| Workers (Screener, Backtest; shared by both sites) | hold every formula, a lab one included; compute it only for a principal whose `allow` holds it | `apps/edge-bff/app/allow.py` `allow_of` (never `*` from the live site); screener-worker `src/run.ts` `gateSent`, backtest-worker `src/access.ts` `requireItem` |
| Live site | refused for everyone, the admin's `*` included | `releases.json` stage `lab`; `principal.live_view`; `tests/test_beta_live_site.py` |
| The AI (market-ai-orc, shared) | not told about it while lab | do not add it to the AI formula reference until Part B |

Not covered by the lab stage:
- **Flow indicators** (`FL..`) have their own steps: section "A lab Flow indicator" below (built 2026-11-23).
- An indicator another built-in computes by its key (a pattern, a transform, a preset that needs new code in the shared
  cores) is named in code and cannot be lab (`test_an_item_the_shipped_code_names_is_never_lab`).
- Candle patterns, Screener metrics and presets may be lab as data (`LAB_KIND_HELD` comment in `test_releases.py`);
  this checklist covers indicators.

## Part 0: before writing code

- [ ] The user's words that ask for the indicator, in `EXEC.md` with the date (AGENTS.md "Plans").
- [ ] Its definition settled with the user (SCREENER_ONBOARDING §2.11 Step 0): the outputs, the parameters with their
      defaults, minimums and steps, the reference it is checked against. **Causal only**: a value at bar t reads bars up
      to t, never later ones (the Backtest look-ahead gate refuses it otherwise).
- [ ] Its id: the next free `I..` after the last row of `indRegistry.json` (read it from the file: I61 after I60 on
      2026-12-06), and a `key` (snake case) no other entry has.
- [ ] Its Screener presentation (shape, test forms, synonyms, a 20-160 character description) from SCREENER_ONBOARDING
      §1.10 and §2.11 Step 4.

## Part A: the indicator on the beta only (lab)

All edits are on the session branch; one commit per indicator (or one per batch) is fine.

1. **The formula wrapper, first lab indicator only. Done since the lab of I54-I60 (2026-11-23):** `def`, `srcOf`, `SRC`
   and `Seg` are exported from `calc/indicators.ts` (re-checked 2026-12-06); skip this step unless one is private again.
   What the step did: `terminal/src/calc/indicators.ts` keeps its wrapper `def` and the
   helpers a lab formula needs private (`function def`, `const srcOf`, `const SRC`, `interface Seg`: find them by symbol,
   the lines move). Export them (`export function def`, `export const srcOf`, `export const SRC`, `export interface Seg`); the
   formulas do not change. This changes `registry_version` and both engine versions once (the file is hashed): the
   Screener re-reviews saved screens once after the deploy.
2. **The formula, in the lab module only.** `terminal/src/lab/index.ts` (never `calc/indicators.ts` while lab: that file
   is in every public build):
   ```ts
   import { DEFAULTS, F, def, SRC, srcOf, sma, stdev } from '../calc/indicators';

   // I54, Price Z-Score (lab): ...
   DEFAULTS.price_zscore = { length: 20, source: 'close' };
   F.price_zscore = def('price_zscore', ['zscore'], SRC, (B, p) => {
     const x = srcOf(B, p.source), m = sma(x, p.length), s = stdev(x, p.length);
     return { zscore: x.map((v, i) => { const mi = m[i], si = s[i]; return mi !== null && si !== null && si > 0 ? (v - mi) / si : null }) };
   });
   ```
   `DEFAULTS.<key>` is required: `def` reads it for every parameter and throws without it (the look-ahead gate now fails
   naming the indicator, ERRORS M549). The keys of the defaults are
   the registry's parameter keys. The third argument of `def` is the data the formula needs: `SRC` for a `source`
   parameter, `() => 'V'` for volume, `() => 'HLC'` (or `p => 'HLC' + needSrc(p.source)`) for a range; read a neighbour.
3. **The registry row.** (EXEC-TERMINAL-ALERTS A2, decision 2A, 2026-12-17: give each output its alert kind in
   `apps/edge-bff/shared/alert-output-kinds.json` too, `indicators.<id>.<output>`: value, event (1 on the bar it happens),
   state (1 while it holds), category (a code that changes) or none; the alert menu is built from it and
   `apps/edge-bff/tests/test_alert_output_kinds.py` fails for an output without one. A Flow indicator's go under
   `flows.<FL..>`, and after it (or after a Flow setting changed) `ALERT_WRITE_FLOW_PARAMS=1` on
   `apps/alert-worker/tests/flow-params.test.ts` writes `flow_params`, the settings the worker takes (ERRORS M1022). An indicator or output the alert-worker cannot read is none: a Terminal-only one (`terminal_only`,
   `terminal_only_outputs`), which the Screener registry the worker reads leaves out, and a Flow whose data is not
   published to the worker; `apps/alert-worker/tests/dialog-contract.test.ts` fails when an output with another kind is
   one the worker refuses, ERRORS M893.) Append to `terminal/src/data/indRegistry.json` (the fields of a neighbour of the same zone, e.g.
   I17 for a panel line: `id`, `cat`, `name`, `key`, `short`, `req`, `zone`, `unit`, `colorRule`, `outs`, `params`,
   `guides`, `fill`, `tip`, `info`, `display`, `position`). The file is written one value per line: keep it so with
   `json.dumps(rows, indent=0, ensure_ascii=False)`. `collections` (optional, after `cat`; a Flow indicator's in
   `scripts/build_flow_registry.py`, after `family`) lists the extra groups the Terminal's, the Screener's and the
   Backtest's pickers show the indicator in besides its category, e.g. `["EDGE"]` (EXEC-ALPHA-GROUP, the user
   2026-12-06); the group appears under All indicators as soon as one entry names it, nothing else is coded.
   To draw an indicator as its source draws it (EXEC-PINE-INDICATORS, 2026-11-23; `terminal/src/app/indicators.ts` reads
   them, nothing is coded per indicator): per output `colors` [main, second], `alpha` (0..1), `step` (a stepped line),
   `join` (the line drawn across days without a value, as Pine's `style_line` and `style_stepline` do; ERRORS M557),
   `palette` with `paletteFrom` (a line or a bar coloured per bar by another output's index: EDGE KAMA, EDGE Extract,
   FL54's spike; or `paletteFrom: {"param": key}`, a select whose value names that output, "none" colouring no bar:
   FL53's "Colour bars above", EXEC-ALPHA-GROUP; `terminal/src/data/palette.ts`, a display choice that changes no
   value, so the Screener generator marks the select display-only by itself), `marker`
   {shape, position, text, size, on, style, textColor} (a mark on the price, or with `on` at another output's value;
   `style` "label" draws Pine's `label.new` box with a pointer and `textColor` text, at `on`'s value or over / under the
   candle (`aboveBar`, `belowBar`, Pine's `yloc.abovebar`), `size` as Pine's size.tiny/small/normal/large: every Pine
   `label.new` is ported this way, ERRORS M558 V2-3); per row
   `guideStyle` {color, width, style}, `guideParams` [parameter keys] (the Pine's `hline(input)`: a guide at each
   parameter's value, never an output; ERRORS M712), `fills` [{a, b, color, color2?, opacity}] (areas between two
   outputs, two colours with `color2`; `level`, a parameter's key, in place of `b` for the area between an output and
   that parameter's level) and `layers` [{k, label, on}] with a drawing in `calc/indicators.ts` `DRAWINGS` (registered by the lab
   module: labels on earlier candles, segments, a level ray, background ranges; never an output of F, so the Screener,
   the Backtest and the look-ahead gate never read a mark placed in hindsight; `structure` in it is a price structure: swings, levels, breaks and retests, painted by `app/structureMarks.ts`), and an
   entry in `SAYS` beside it, the sentence its title says in place of its numbers. A recursive indicator whose first bars
   depend on where the data starts may carry a settle rule in `calc/settle.ts` `SETTLE` (registered by the lab module:
   the output measured, the outputs hidden, the tolerance, the bars cut per timeframe): the Terminal then draws those
   outputs only from the bar where two computations with different starts agree for good, and its legend says why they
   are empty before it; the formula, the Screener and the Backtest are unchanged (EDGE KAMA, EXEC-PINE-INDICATORS UD33
   option B, user 2026-11-24). An output coded in categories carries
   `categories` [{value, key, label}]; the Screener's forms `state_category` and `event_category_change` then offer "is
   one of" and "changed from -> to within N" (SCREENER_ONBOARDING 2.11.1, the category forms).
   The Style tab's colour box (`app/colorPicker.ts`, UD32) offers opacity, thickness and line style per output only on
   an indicator with `zone` "overlay" (UD31, `lineOptions`); a panel indicator's box holds the colours only. A
   `DRAWINGS` mark with `style` "label" is drawn the same way as a label marker.
4. **The stage.** `apps/edge-bff/catalog/releases.json` `items`: `{"kind": "indicator", "id": "I54", "stage": "lab"}`
   (the completeness test, `test_every_registry_id_has_an_entry_and_every_entry_names_a_registry_id`, prints this line
   when it is missing).
5. **The Screener overlay.** `apps/edge-bff/screener/src/core/screener-overlay.json` `indicators.I54`: `shape`,
   `synonyms`, `description`, `default_test`, `outputs.<key>.tests` (SCREENER_ONBOARDING §2.11 Step 4; the generator
   refuses an entry that breaks a rule, `overlayProblems`). The file is written with `json.dumps(doc, indent=2,
   ensure_ascii=False)` and a final newline (the registry file above has `indent=0` and none).
6. **The generated registries.** Both generators import the lab module, so they see the formula:
   - `npm run registry` in `apps/backtest-worker` → `apps/edge-bff/backtest/src/core/backtest-registry.json`;
   - `npm run registry` in `apps/edge-bff/screener` → `screener/src/core/screener-registry.json` and
     `backtest/src/core/compare-lag.json` (it derives first valid bar, cost class, narrowing and caps by running the
     formula);
   - then `npm run registry:check` in both. Commit the generated files with their sources (AGENTS.md "Generated files").
   **A Terminal-only indicator** (EXEC-CHART-PATTERNS CP55 B, the user 2026-12-17: I68 Chart Patterns, "I68 hanya di
   Terminal"): its registry row carries `"terminal_only": "<why, a sentence>"`; `build-registry.mjs` leaves it out of the
   Backtest's indicators and lists it under `terminal_only`, so the Screener (built from that artifact) neither offers,
   probes nor pre-warms it; it has no Screener overlay (step 5 skipped) and no look-ahead case. Measure a formula's cost
   before it enters the Screener: each publication of the screener-worker computes every registry indicator for every
   stock (ERRORS M839), and the registry generator runs it thousands of times (M837).
7. **A unit test of the formula.** The Terminal's page tests run the public build (`@edge-lab` is `none.ts`), so they never
   see a lab formula. Add `terminal/tests/calc/<key>.test.ts` that imports `../../src/lab/index.ts` and checks the
   formula against the reference of Part 0 (known values, the first valid bar, nulls, flat and short series), as the
   parity tests of SCREENER_ONBOARDING §2.11 Step 3 do.
   A formula that compares prices, or a difference, a range or a variance of prices, with a small fixed number takes
   the bar's price unit (`calc/indicators.ts` `unitOf`: the `u` of `pineGt` and its siblings and of `isZero`), so it
   answers the same for a coin at 0.000004 as for a share at 4,000. The unit always comes from `unitOf`, never from a
   number worked out in the formula: it is never 0 (a price of exactly 0, as a yield that touches zero has, takes the
   unit 1), and a tolerance of 0 lets 0 / 0 through. `terminal/tests/calc/price_unit.test.ts` runs every
   registry indicator, the lab ones included, with its prices in two units and fails on one that answers differently
   (ERRORS M1130); nothing is added there for a new indicator.
8. **Not yet:** the AI formula reference (`scripts/terminal_indicator_spec.py`) stays without the row while the
   indicator is lab (the AI is shared by both sites); see Part B step 6.
9. **The tests that cover what changed** (the whole suites run in CI on push):
   - edge-bff: `tests/test_releases.py`, `tests/test_3f_public_bundles.py` (the public builds hold neither the id nor the
     formula), `tests/test_3f_lab_pages.py` (the lab builds are served whole to the admin, 404 to everyone else),
     `tests/test_3f_tab_catalogs.py`, `tests/test_allow.py`, `tests/test_beta_live_site.py`, `tests/test_c3_phase2_check.py`;
     build every page first (`npm run build` in terminal, backtest, screener and the other page folders; CI does).
   - pages: `npx vitest run` in terminal (with the new formula test), screener and backtest; `npx tsc --noEmit`.
   - workers: `npm test` in `apps/backtest-worker` (the look-ahead gate `tests/lookahead.test.ts` computes every registry
     indicator, the lab one included, and fails if one has no formula in the process: `loader/register.mjs` registers the
     lab module in every process it starts) and in `apps/screener-worker`.
   - `node scripts/check_image_imports.mjs apps/backtest-worker/Dockerfile` and the Screener's.
   - Expected changes: `registry_version`, both engine versions and `screener_registry_version`. The pinned counts of
     the page tests (60 indicators and 122 outputs on 2026-12-06) do not change at the lab stage (the page tests see the
     public registry).
10. **Commit and push the session branch.** Its CI is not watched or waited for (AGENTS.md "Deploys"); the targeted
    tests run locally before the push.
11. **The beta deploy, with the user's confirmation (AGENTS.md "Deploys").** Tell the user, before asking:
    - the shared workers change for **both** sites at this deploy: they compute the new formula for anyone whose allow
      holds it, which on the live site is no one; their versions change, so saved screens are re-reviewed once;
    - nothing changes on the live site's pages.
    - **Since 2026-12-28 `backtest-worker` and `screener-worker` stand still** (UD974, the user: "Matikan keduanya"): step 2 and the
      screener-worker of step 3 are left out, and an upload would start what the user stopped. Look first (`railway deployment list`: REMOVED).
    Then, in order (RAILWAY_CHANGELOG.md 2026-11-22 "The round's close" is a worked record):
    1. the M340 check: `python3 scripts/restart_postgres.py` (check mode): `user_runs` `edge_jobs` 0, `orc_turns` 0;
    2. the backtest-worker by CLI upload (it is not GitHub-connected), from the commit (`apps/backtest-worker/README.md`,
       Deploy; its `Backtest look-ahead gate` run is not waited for, AGENTS.md "Deploys"): `git archive <commit>` of the COPY paths of
       `apps/backtest-worker/Dockerfile` (the lab folder included) into a scratch folder, the Dockerfile at its root,
       `railway up <folder> --path-as-root -p <project> --service backtest-worker --environment dev --detach`; wait for
       SUCCESS and read `engine_version` in its start log;
    3. fast-forward `main` to the commit: edge-bff (the beta) and the screener-worker deploy at once (Wait for CI is off
       since 2026-11-23, AGENTS.md "Deploys"; CI runs in parallel and is read at the end of the work); wait for both SUCCESS, the beta's `/version` naming the commit and `/ready` 200;
    4. records: RAILWAY_CHANGELOG.md, `verification/records/deployed_commits.json` (the beta's commit) and the ERRORS
       statuses (AGENTS.md "Findings and fixes" rule 9: `python3 scripts/record_status.py` shows 0 stale).
12. **Check it on the beta and the live site.**
    - The admin on the beta: the Terminal's indicator menu has it and draws it; the Screener's catalog lists it and a
      screen with it runs; a Backtest condition with it runs.
    - A visitor of the beta and the live site: absent from every page, catalog and answer;
      `python3 verification/edge_multiuser/live_smoke/http_smoke.py https://app.edgefinance.id`: `lab_probe_file` 404
      for both lab builds (the fixed-name file only a lab build holds, `shared/release-filter.mjs` `LAB_PROBE`).
    - **The saved layout round trip (CRIT-1), the first lab indicator only:** on the beta, as the admin, add it to the
      chart (the layout is saved for the account, on both sites); open the live site's Terminal signed in as the same
      admin (the public build, which lacks it) and change something on the chart (an indicator's eye); open the beta
      again: the lab indicator is still on the chart with its settings (`terminal/src/data/inputs.ts` `restoreList`
      parks it on the live site; `tests/test_crit1_restore_browser.py` holds the public half). Record the result in
      ERRORS M523 (CRIT-1).
13. **Tell the user** the indicator is on the beta only, how to see it, and what Part B will move.

**The tripwire in Part A** (ERRORS M553, EXEC-TRIPWIRE-LAB): the lab commit changes `calc/indicators.ts` and
`indRegistry.json` (steps 1 and 3), the core (step 6) and both engine versions, so the Backtest tripwire
(`npm run tripwire` in `apps/edge-bff/screener`, not in CI) is recorded in that commit with the user's words of the EXEC
section, in this order (each is refused until the one before it is made), and the record files are committed with it:
1. `npm run tripwire -- --record-release --exec <section> --decision "<the user's words>" --date <YYYY-MM-DD>
   --ids I54,I55 --note "<what>"` (`scripts/screener/backtest_release_record.json`, the content hash of the two files):
   refused when an id is no registry id, or a row or a formula of an id it does not name is added, changed or gone
   (every formula of `main` is run by `main`'s module and by the branch's on a fixed series, at its defaults and with
   each setting moved);
2. `npm run tripwire -- --record-screener --exec <section> --decision "<words>" --date <YYYY-MM-DD> --note "<what>"`,
   whenever `apps/edge-bff/screener/src/core` differs from `main` (the regenerated `screener-registry.json` of the
   release, or a Screener change not yet on `main`): `scripts/screener/backtest_screener_baseline.json` (ERRORS M716;
   the Screener core is a source of the engine version, so a release no longer re-records step 1 for it);
3. `npm run tripwire -- --record-core --exec <section> --decision "<words>" --date <YYYY-MM-DD> --note "<what>"`
   (the regenerated `backtest-registry.json` and `compare-lag.json`, a core change of the release);
4. `npm run tripwire -- --record --exec <section> --decision "<words>" --note "<what>"`, whenever
   `apps/backtest-worker` differs from `main` on the branch, by this release or by an earlier change not yet on `main`
   (a case of the look-ahead gate): the worker record holds the engine version, which the release's formulas move
   (re-check 2026-11-25: "only when it changed" read as "only when this release changed it");

then `npm run tripwire` passes.

## Part B: release to the live site, on the user's OK

Only when the user names the indicator ("I54 boleh ke live"); never on a schedule (AGENTS.md "The live site").

1. **Record the user's words** in `EXEC.md`.
2. **One commit that releases it:**
   - move `DEFAULTS.<key>` into the `DEFAULTS` object and `F.<key>` into the `F` map of `terminal/src/calc/indicators.ts`
     (the `DEFAULTS` object and the `F` map), and remove both from `terminal/src/lab/index.ts` (leave its comment and `export {};`);
     a `DRAWINGS.<key>` or `SETTLE.<key>` line (Part A step 3) moves with them, into `calc/indicators.ts` `DRAWINGS` or
     the `SETTLE` object of `calc/settle.ts`, or the public build draws the indicator without it. A formula that reads another module
     (another timeframe's bars `calc/mtf.ts`, the chart pattern engine) goes into `calc/edgeIndicators.ts`, where I61-I68 stand:
     `calc/indicators.ts` loads no module, because engines built from a short list of files load it (ERRORS M1496;
     `scripts/tests/test_image_imports.py`);
   - `releases.json`: its stage `released`;
   - `npm run registry` in `apps/backtest-worker` and `apps/edge-bff/screener`, then `registry:check` in both;
   - the release pins (the page tests count the public registry, which now holds it): `terminal/tests/calc/edge.test.ts`
     (a row in its `REGISTRY` table and the count in "has the 60 registry keys", 2026-12-06),
     `screener/tests/core/registry.test.ts`
     (the indicator and output counts, the shape counts of "keeps the shapes of report 6.9.1", the catalog counts),
     `screener/tests/core/metrics.test.ts` (the output count), `screener/tests/page/plain-words.test.ts` (the indicator
     count); the dry run of 2026-11-23 changed exactly these (53 to 54, 76 to 77, `osc` 25 to 26),
     the release of I54-I60 on 2026-11-26 moved them from 53 to 60 indicators and 76 to 122 outputs (EXEC.md EXEC-PINE-INDICATORS), and that of
     I61-I67 on 2026-12-27 from 60 to 67 and 137 to 242 (EXEC-LIVE-PARITY; the shapes line, osc and the total of `overlay` too);
   - what else names a lab item in words or by place (found at the release of 2026-12-27): the Alerts menu's pins (`terminal/tests/data/ind_menu.test.ts`,
     `ref_line.test.ts`), the public face of a served indicator (never in a page's source: `catalog/screener2_faces.json`), a "Beta" mark in
     `apps/screener-table/catalog.json`, an indicator whose values cannot be added over many stocks (`flowIndicators.ts` `SINGLE_SECURITY`), and every comment
     or document that gives the lab module as the formula's home (`git grep "lab/index"`);
   - a port of a Pine script is run against the script itself on TradingView before the release, flat stretches and prices with decimals included
     (`terminal/tests/calc/pine_epsilon.test.ts`): the script's written comparisons take Pine's tolerance, its built-in crossings are exact (ERRORS M741, M746);
   - the Screener golden (`screener/tests/core/golden-grammar.test.mjs`) keeps every recorded case and lets new ones in;
     record the new indicator's cases with `GOLDEN_UPDATE=1 npx vitest run tests/core/golden-grammar.test.mjs` in this
     commit;
   - `SCREENER_ONBOARDING.md` pointers into `calc/indicators.ts` move with its lines: the pointer test
     (`apps/screener-worker/tests/onboarding_pointers.test.ts`) names each line to change.
   - the formula's unit test (Part A step 7) now imports `calc/indicators.ts` only;
   - the Feature 04 oracle: a new indicator Feature 04 does not store gets an `ORACLE_NOTES` line
     (`scripts/terminal_indicator_spec.py`) and `scripts/screener/parity_f04.py --write` (SCREENER_ONBOARDING §2.11 Step 4);
   - the Backtest tripwire records, in the same commit, with the user's words of step 1 (`npm run tripwire` in
     `apps/edge-bff/screener`, not in CI; `scripts/screener/check_backtest_untouched.mjs`), in Part A's order:
     `--record-release --exec <section> --decision "<the user's words>" --date <YYYY-MM-DD> --ids I54 --note "<what>"`
     (the formula moved into `calc/indicators.ts`; refused when another formula computes otherwise), then `--record-core`
     (the regenerated registries) and `--record` when the worker changed; then `npm run tripwire` passes.
3. **The tests of Part A step 9 again**, the public builds now holding the indicator (`test_3f_public_bundles.py`).
4. **Commit and push; read its CI runs** (Part A step 10).
5. **The beta deploy, with the user's confirmation** (Part A step 11; the engine versions change again).
6. **Optional, asked of the user: the AI.** The AI formula reference (`scripts/terminal_indicator_spec.py`, its `I`
   table) is generated into the applied migration `20261025_102_terminal_indicator_formulas.sql`; a new row would edit
   an applied migration (forbidden). The first indicator released to the AI splits the generator: I01-I53 stay frozen in
   `20261025_102`, new rows go into a new forward migration (SCREENER_ONBOARDING §2.11 Step 2, the OPEN gotcha), applied
   on dev with the user's go and recorded in DATABASE_CHANGELOG.md.
7. **The promotion** (LIVE_PROMOTION.md §4): `python3 scripts/live_diff.py --sites`; tell the user everything that
   moves (whole commits: every commit on `main` before this one goes too); with the user's go, move `live` to the
   commit the beta runs; wait for SUCCESS and `/version`; run the three smokes (`http_smoke.py` with `lab_probe_file`
   404, `browser_smoke.cjs`, `example_smoke.py`).
8. **Records:** RAILWAY_CHANGELOG.md (both deploys), `deployed_commits.json` (both sites), ERRORS statuses (rule 9),
   LIVE_PROMOTION.md §7 (the feature notes), EXEC.md (the request done).

## A lab Flow indicator (FL..)

**On the Terminal's beta alone first** (EXEC-EXHAUSTION, 2026-12-31; the first: FL901, then FL902, FL903 and FL904): an entry of the registry's form in `terminal/src/app/lab/shares/registry.json`, its formula registered there (`registerFlow`), joined through `app/flowLab.ts`. `data/flowRegistry.json`,
`calc/` and `src/lab/` stay as they are, so the old Screener and the Backtest neither offer it nor change version. Ids of 900 and more are of this list. Its alerts read `lab/deriv/alertOutputs.ts`. **The new Screener, the AI and the connector take it from this same list by Part D**, in the same piece of
work or with a reason why not: a test fails for one that has neither. For the old Screener and the Backtest it enters by the steps below.

Built 2026-11-23, step 3 of the user's sequence ("Satu batasan yang masih ada: indikator Flow (FL) baru belum bisa
dijadikan lab ... Kalau Anda mau menambah FL khusus beta, bagian itu perlu dibangun dulu"; "Oke, mulai"). Proven by a dry
run in a copy of the repository: a lab FL53 entered through the spreadsheet and the generator, its formula registered
from the lab module with the shared building blocks, every page built (FL53 in no public file, in the Terminal's and
the Backtest's lab builds), the Terminal (1087), Screener core (412), screener-worker, backtest-worker look-ahead, pit
and grammar suites, the edge-bff release and proof-build tests and the generator checks run (ERRORS M551); not
checked: a browser drawing the lab FL53 on the lab Terminal (its lab bundle holds the registration). Part A's
steps 9-13 (tests, commit, CI, the deploys, the check on the beta) and Parts B and C apply as for a technical
indicator; these replace its steps 1-8:

1. **The registry entry, from the spreadsheet's builder.** Its id is the next free `FL` after the registry's last
   (`tests/test_releases.py` `test_the_flow_registry_is_numbered_without_gaps`); release in id order where the user
   allows. The spreadsheet `FLOW_INDICATORS_SPEC.xlsx` is generated: add the indicator to
   `verification/terminal_api/flow_indicators/build_spec_workbook.py` (its row of `Ringkasan`: id, name, place, unit,
   frequency; its parameter rows), rebuild with `python3 -I build_spec_workbook.py user_input_20261030.xlsx
   FLOW_INDICATORS_SPEC.xlsx` in that folder (`scripts/tests/test_registries_current.py`
   `test_flow_spec_workbook_is_current` refuses a hand edit of the workbook), then `python3 scripts/build_flow_registry.py`
   (it sorts by number). In `scripts/build_flow_registry.py`: its texts in `TEXTS` (EXEC-TERMINAL-REFINE R7: the list line,
   one sentence of at most 95 characters; the definition, at most three sentences, starting with it, in plain Indonesian
   with the dialog's English terms such as broker group, market board, investor type; and the "Arti angka ini"
   templates, at most two sentences each, one per broker scope or line, their slots those of
   `apps/edge-bff/terminal/src/data/flowMeaning.ts` SLOTS, which fills them in `meaningParas`; `check_texts` refuses a
   text that breaks a rule, `terminal/tests/data/flow_meaning.test.ts` one whose slot or template no choice fills); the
   script writes the definition to `flowRegistry.json` `tip` and the rest to `terminal/src/data/flowTexts.json`; a colour of its own in the
   Terminal (a line, its Reference line, an area) goes in `terminal/src/data/flowLook.json`, a display file the registries are
   not built from (the user 2026-12-25, ERRORS M1142: a colour change rebuilds no registry and deploys no worker); its menu family is the name's
   head before ` · ` looked up in `FAMILY_OF` (`Share`, `Transaction Size`, `Transactions`, `Activity Spike`,
   `Concentration HHI`, `Concentration Top-N`, `Top Brokers`, `Buy VWAP`, `Sell VWAP`, `Implied Cost`, `Flow Ratio`, the
   `Net Flow` names; any other head is `Other`); each spreadsheet word must be in `LABELS`, `OPTIONS`, `UNIT` or `PLACE`
   (the script names the map and the fix when one is not); an output other than `value` is named in `outputs()`. An
   indicator the script builds itself goes in `extra_indicators`. An indicator put in `REF_LINE` (UD186; EXEC-FL-SD-REF)
   gets the Reference line with all its choices (Average, Percentile, Standard deviation, minus any in `REF_NO_SD`) and,
   from them, the Screener's and the Backtest's reference conditions; nothing else is listed for it. None of these files
   is in a page build.
2. **Its stage:** `apps/edge-bff/catalog/releases.json` `{"kind": "flow_indicator", "id": "FL53", "stage": "lab"}`.
3. **Its formula, in the lab module only:** `apps/edge-bff/terminal/src/lab/index.ts`,
   `registerFlow('FL53', (c, p) => ...)` built from `flowKit` (`calc/flow.ts`: the call's broker grid, the window,
   the Top-N cohort and its sums, the ratio and null rules). A block it needs that the kit lacks is added to `flowKit`
   in the same commit; never copy one. `registerFlow` refuses an id that has a formula. What a block returns is shared
   with the released formulas: read it, never change it (the cohort is handed out as a copy).
   Its unit test: `terminal/tests/calc/<id>.test.ts` imports `../../src/lab/index.ts` and checks `computeFlow` against
   values computed by hand (as `flow_register.test.ts` does for FL97); the page tests never load the lab module. At
   release, the Flow oracle (`verification/terminal_api/flow_indicators/oracle/`) is extended or the release says why not.
4. **Its Screener output kinds:** `apps/edge-bff/screener/src/core/flow-kinds.json` `indicators.FL53` (each output's
   kind letter, `adv_floor`). The generator refuses an output without one.
5. **The generated registries:** `npm run registry` in `apps/edge-bff/screener` (it imports the lab module through the
   loader, so it computes the formula), then `registry:check`; `npm run registry:check` in `apps/backtest-worker`
   (technical indicators only: no change).
6. **No id in shipped code.** A table keyed by FL id in a public file (`SINGLE_SECURITY`, `MENU_HIDDEN`, the
   point-in-time list) would name the lab item: `test_an_item_the_shipped_code_names_is_never_lab` refuses it and the
   bundle scan finds it. A lab Flow indicator that needs such a row cannot be lab today: the tables would first be
   derived from the registry entry (EXEC-MU-ACCOUNTS, Carried open parts, "A lab Flow indicator that needs a per-id
   row"), which the user decides.
7. **The gates:** the look-ahead gate computes it with every option and its numbers at their minimum, three times the
   default and the maximum, and fails when a registry Flow indicator has no formula or only nulls at its defaults
   (`apps/backtest-worker/tests/lookahead.test.ts`); the screener-worker's catalog count is derived from the generated
   registry (`tests/flow.test.ts`). **The tripwire:** the engine versions hash the lab module and `flowRegistry.json`
   while the core and the worker stay as `main`'s, so the release record holds them: in the lab commit, with the user's
   words, `npm run tripwire -- --record-release --exec <section> --decision "<words>" --date <YYYY-MM-DD> --ids FL53`
   `--note "<what>"` in `apps/edge-bff/screener` (a worker baseline, `--record`, approves a worker change only; ERRORS
   M553). Part A step 9's
   expected changes for a Flow indicator: both engine versions and `screener_registry_version`; `registry_version` stays.
8. **Its release** (Part B) or preview (Part C) moves the formula into `calc/flow.ts` `FLOW` and out of the lab module;
   the page tests then compute it (`terminal/tests/calc/flow.test.ts` "registry"). No Flow count is pinned in the page
   tests (check of steps 2-3, P2: `terminal/tests/data/pane_filters.test.ts` holds the final proposal's counts for
   FL01-FL52 and a rule for every later one, `flow.test.ts` the order, `screener/tests/core/catalog.test.ts` follows the
   generated registry). Preview: the rule of Part C step 0.
9. **A Flow indicator that reads another dataset than the broker rows** (EXEC-TRADE-FLOW-IND, 2026-12-24: FL58-FL62 read
   the stock's trade flow, the dataset `trade_flow`). The entry says so in the registry, `"needs": "trade_flow"`
   (`scripts/build_flow_registry.py` `trade_flow_indicators`), and everything else is derived from that field, never from
   a list of ids: the Terminal asks the dataset the first time such an indicator is drawn and says in the legend why
   there is no value (`app/flowIndicators.ts` `wantTrade`, `note`); the Screener's validation answers `REQUIRES_DATA`
   while the snapshot has no `tradeflow` file (`screener/src/core/validate.ts`, `screener-worker/src/snapshot.ts`
   `tradeStore`); the Backtest refuses the condition with `FLOW_UNAVAILABLE` while the publication has no
   `trade_flow_through`, and otherwise asks the dataset for the run's stocks (`backtest-worker/src/validate.ts`,
   `run.ts`). Its formula reads `c.trade` (`calc/flow.ts` `TradeFlow`: per candle the Rupiah, lots and trades of the
   aggressive buys and sells, `has` 1 where the stock has a row) and gives no value on a candle without it. A new
   dataset of this kind adds: its value of `needs` in `screener/scripts/build-screener-registry.mjs` and
   `screener/src/core/registry.ts`, its field of `FlowContext`, the publisher's files (per ticker for the Terminal and
   the Backtest, one cross-section file of the newest 60 sessions for the Screener), terminal-api's `BUNDLE_DATASET`
   and edge-bff's `terminal_access.DATASETS` (terminal-api deployed first), its stage in `catalog/releases.json` (kind
   `dataset`), the fixture of the look-ahead gate (`tests/lookahead/fixture.ts` `tradeRows`) and the probe's synthetic
   data (`screener/src/core/flowprobe.ts` `probeTrade`). A family whose every indicator is lab is left out of the public
   registry with them (`shared/release-filter.mjs` `groups`).

## Part C: on the live site for the admin only (preview), on the user's OK

The user, 2026-11-23: "ada indikator baru di main --> promote ke live, tapi saya mau promote ke live hanya admin saja
yang bisa lihat, user paid tidak bisa lihat" (EXEC-MU-ACCOUNTS "A preview release stage"; LIVE_PROMOTION.md §3
"Preview"). Only when the user names the indicator for it ("I54 preview ke live"). What preview holds and what it does
not: the admin (`*`, or an account given its id) sees and runs it on both sites; paid, free and guest accounts never see
it, nor an account whose family value is `{"all": true}` (UD28) (the menus leave it out, the catalogs do not list it,
the workers refuse it); its definition and formula are in the public page files, so anyone reading those files can see
them. A formula that must stay private stays lab, or
is drawn for everyone from figures the site computes (LIVE_PROMOTION.md §3 "A served display", EDGE Volatile). The live site must run a commit at or after `fb4a5c3c` (the code of
the preview stage; LIVE_PROMOTION.md §7), so the first preview item's promotion moves that code too; LIVE_PROMOTION.md
§4's first table names this path.

0. **Can it be preview?** an indicator or a Flow indicator may be preview only when no shipped code but its own formula
   definition names or computes it (`tests/test_releases.py` `test_an_item_the_shipped_code_names_is_never_lab`, its
   `FORMULA_HOME` rule): 36 of the 53 indicators and 20 of the 52 Flow indicators qualified when it was counted on 2026-11-23 (before I54-I60; the test decides per item); a new one qualifies
   when only its formula names it (checked on disk 2026-11-23 with I53 and FL22 at preview: every
   suite named below green). An item that another formula, a built-in, a worker or a page list names or computes stays lab or
   released, or that code moves first.
1. **Record the user's words** in `EXEC.md`.
2. **One commit that moves it to preview:** every line of Part B step 2 (the formula into `calc/indicators.ts` or
   `calc/flow.ts` and out of `src/lab/index.ts`, the registries, the release pins, the golden, the pointers, the oracle,
   the tripwire record), with its `releases.json` stage `preview` instead of `released`. The public builds now hold it,
   marked `release: 'preview'`; `terminal/tests/calc/public_formulas.test.ts` fails if its formula is still lab-only.
   A stored example (`/api/v1/examples`) that names it is withheld from visitors until it is captured again.
3. **The tests of Part A step 9**, `tests/test_releases.py` (the shipped-code rule above), `tests/test_preview_stage.py`,
   `tests/test_3f_tab_catalogs.py` and `tests/test_3f_public_bundles.py`.
4. **Commit and push; read its CI runs** (Part A step 10).
5. **The beta deploy, with the user's confirmation** (Part A step 11).
6. **The promotion** (Part B step 7): `scripts/live_diff.py --sites` names it under "preview (on the live site for the
   admin only, ...)"; tell the user that, and everything else that moves. After the move, as the admin on the live
   site: the indicator is in the Terminal's menu and computes; as a paid test account (step 9's window accounts, or
   one the admin gives Paid on the beta's admin page): it is neither in the menu nor in the Screener's or Backtest's
   lists, and `/api/v1/catalog/indicator` does not list it.
7. **Records** (Part B step 8).

**From preview to released** (Part B, when the user says so): the formula is already public, so Part B step 2 is only
its `releases.json` stage `released`; the tripwire reads nothing that changes, so `npm run tripwire` passes without a
record (`--record-release` answers "there is no release to record"); then Part B steps 3-8.

## Part D: from the Terminal to the new Screener, the AI and the connector

The user, 2026-12-31: "We need to ensure bahwa 2 indikator ini juga reflected di screener baru, AI dan juga MCP ... Ini juga perlu nanti dibuatkan dokumen setelah proses ini, dan yang goalnya adalah kalau ada indikator baru, kira-kira proses onboardingnya seperti
apa, sama seperti standard operating procedure." Written from the run that brought Exhaustion, Breakout Quality and Absorption there (EXEC UD1105), step by step as it was done, with what stood in the way (D10).

**One entry serves all five places.** The new Screener, the AI Screener, the chat beside a chart, the connector for Claude and the calculator ("kapan terakhir ...") read one list, `apps/screener-table/catalog.json`. An indicator that has its entry there is in all of them; one that has none is in none, however well
the Terminal draws it. `scripts/tests/test_terminal_indicators_decided.py` fails for an indicator of the Terminal's lists for shares with neither an entry nor a line in the catalog's `left_out`, so it cannot be forgotten in silence (ERRORS M1854).

### D0. Decide, before any code

- [ ] The user's words, in `EXEC.md`. **What a person would look for with it**: each filter is a sentence ("stocks whose breakout failed this week"), not an output of the formula. A line that only helps to draw is no filter.
- [ ] Which filters are numbers and which are events or states, and what is the usual setting: the Terminal's own default, always.
- [ ] Is it there already under another name (`GET /v1/said/find?q=`, or the connector's `find_indicators`)? "Buang yang kembar": two that say the same stay one, with the reason in `left_out`.
- [ ] From which data, and from which day: prices alone (since 2018, known at the close) or the brokers' and HAKA/HAKI files (160 days, sometimes days late). How many days it looks back over; stocks with fewer get **no figure**, never a "no".
- [ ] May the connector tell it? A figure made of several brokers may; a broker's name, average price or single day may not ("Saya tidak mau data raw broker summary bisa ditarik melalui konektor").
- [ ] Not wanted there: its line in `left_out`, with a reason a stranger understands. Done.

### D1. Which door

| The indicator stands in | Its entry | What is worked out again after the deploy |
|---|---|---|
| `lab/shares/registry.json` (beta first, FL901 and up) | `from: "terminal"`; filters name the reading (`o`) | **its own group alone**: 59 ms a stock, 18 s for 862 stocks on 4 threads, 1 MB more on the disk (2026-12-31) |
| `data/indRegistry.json`, `data/flowRegistry.json` (released) | without `from`; then `node scripts/build-series.mjs` | everything the Screener keeps: 9 to 15 minutes, 3 to 4 GB. **Tell the user first** |
| another EDGE page's file | `apps/screener-table/src/pages.ts` | that page's figures, taken anew each round |

The first door exists so that a new indicator costs nothing of the old figures: they bear the name of the code they were worked out with (`src/engine.ts`), and `shared/every-bar.ts`, `calc.ts`, `past.ts`, `keys.ts` and `series.json` are in that name. **Do not touch them for a new indicator.** Print `engineOf()` before and after: it must be the same
16 letters (`apps/screener-table/tests/engine.test.ts`; `src/build.ts` `ownEngine` is the name of the first door's own figures).

### D2. The entry (`apps/screener-table/catalog.json`)

- `id`, `n` (the Terminal's name), `h` and `s` (short), `y` (words it is found by), `g` and `sub` (its part of the list), `desc` (one sentence: the model reads it with **every** question), `how` (how to read it: the "why" balloon and the connector), `fix` (what is fixed).
- `p`, the settings: a few choices, the Terminal's default marked by `d`, each with the settings it stands for in the Terminal's own names (`s`). **Every filter reads every setting**: a choice that changes nothing would be told beside a figure it has no part in. A new choice goes at the end of its list, for saved screens name it by its place.
- `f`, the filters: `kind` signal or number, `l` (short: it is a column's head, two lines at most), `pick` (up, down), `u` (unit), `whole: 1` for a count. For the first door `o`: `read` (a number), `on` (an event), `now` (a state), by the names of the Terminal's alerts (`lab/deriv/alertOutputs.ts`; `*` stands for the pick), and `price: 1` where the prices alone decide. A filter that is a choice of one of its settings (Absorption beyond its Bollinger Bands, EXEC UD1146) says that setting itself, `s` in its `o`: it holds over those of the indicator and of a chart, and the other filters stay as they were.
- A function the first door has not yet: one line in `OF` of `apps/edge-bff/shared/own-bar.ts`. **No formula is written for the Screener**, only its name.
- Its settings, written down in `apps/screener-table/tests/places.json`: a saved screen names a choice by its place.
- Its phrase in `apps/screener-table/src/say.json`, for "What you are looking for"; `apps/edge-bff/screener2/tests/say.test.ts` fails without.

### D3. The words of traders (`apps/screener-table/terms.json`)

- Its line in `reads`. Then every word a trader uses for it, Indonesian and English, misspelt too: `"fake breakout"` is `FL902.s3=up!`. Look for a word that stood for something nearer until now ("breakout palsu" was "nothing reads it", "tenaga habis" was a divergence) and move it.
- A word with two sides is two words ("pembeli habis", "penjual habis"). Of a coin the reading may be another or none: `c`, and `ck: "near"` where nothing reads it.
- These cost nothing with a question that has none of them; a rule in the prompt costs with every question. **A word first, a rule only for a class of words.**

### D4. The prompt stays under 87,000 characters

`tests/chat.test.ts` holds the limit. The three entries cost 870 characters and 20 were free, so the room came from what the text said twice: the changes of a state are told by their states ("from>to, two of s1"), `[daily only]` stands at a part's name. **Make room by saying a thing once, never by raising the limit** (each 1,000 characters are paid for with every question). Search the rules, `src/context.ts` too, for a line that says the new thing is not there, and take it out (ERRORS M1860).

### D5. The day, the dates and the settings of a chart

- `kinds` of the table says of which data each filter is (`src/build.ts` `calendarOf`); the answer then tells that day. One indicator may have both: a breakout that held is known at the close, its supports with the broker files.
- Over a chart its settings are the chart's: `src/states.ts`, `src/marks.ts` read the Terminal's list, and name a setting as it does there ("strong from 4 supports", not "mark 4").
- Longer candles, a past day, a test over the years: they work by themselves for `price: 1`, and are refused with the reason for the rest.

### D6. The image

Each file the entry loads is copied by `apps/screener-table/Dockerfile` and watched in `.railway/railway.ts` (`scripts/tests/test_image_imports.py`, `test_railway_ts_patterns.py`). The file is never applied whole (ERRORS M1807).

### D7. Tests

- `apps/screener-table/tests/own.test.ts` takes a new entry of the first door by itself: its settings are the Terminal's, its readings exist, each figure of the table is the Terminal's own function on that stock, nothing is known before its day, a stock with too few days has none, the browser reads the same days. Change the number of series it expects.
- `table`, `chat`, `marks`, `said`, `on-chart`, `engine`, `history` of the same folder; the type check; the page's build and budgets (`apps/edge-bff/ai_screener`, `screener2`); the Terminal's `chat_check.mjs`, and its `npx vitest run tests/lab`, which holds what every page reads of the lab (ERRORS M1862).
- **The real market once**: the figures of all stocks against the Terminal's functions. 833 stocks, nine readings, 0 different on 2026-12-31. Look at the stocks it finds: none at all, or half the market, is a wrong setting.

### D8. Ask it as a trader

- Its words over the whole market without a model (`heardIn`): each gives the filter meant.
- At most 5 paid questions (`verification/screener/ask_trial`, a set like `own.mjs`): a plain one, one with another condition, a ranking, one that does not name it, one over time. Read what was asked for, not only that something came back.
- The pages at 1440, dark and 390, with real figures: the head of its column, its chip, its sentence. Send the pictures.

### D9. Deploy and records

1. Commit, sync with `main`, the generated-file tests; then **ask the user**, with what moves and how long the first round takes.
2. The engine first (`screener-table-beta`, a CLI upload; never `screener-table`), read its log to `table_in_use` and `listening`; then `main`. The other order gives a page that names what the engine does not know.
3. On the beta: one screen, one question, one call of the connector; the figure of one stock against its pane on the Terminal.
4. It is the admin's on the beta alone as long as `releases.json` has no entry for it (unlisted is lab). The live site takes it by Part B.
5. EXEC, ERRORS, RAILWAY_CHANGELOG, `deployed_commits.json`, the re-check ledger (`from` feature, `to_check`), KNOWN SLOP, and a line in D10 for what was new.

### D10. What stood in the way (add yours)

| What happened | What it was | What to do |
|---|---|---|
| The indicator is on the chart and the AI knows nothing of it | nothing told that the Screener's list had no entry (M1854) | the test above; decide in the same piece of work |
| "3 signs" beside a figure that does not read it | a filter that has no use for a setting of its indicator | fewer settings; `own.test.ts` fails for one |
| The head of a column of three lines | the label said the sign as well ("Absorbed, + selling, − buying") | a short label; what the sign means goes into `desc` and `how` |
| A thin stock said "no" | the Terminal's functions leave a sign out that cannot be told yet | no figure before the days it looks back over (`ownNeed`, `knownFrom`). An event that is found on the days that are known is told; "none" only where all of the last 20 are (EXEC UD1146) |
| A figure made of a figure had too few days | the band over an absorption needs 120 days for what is usual and then 20 absorptions; the brokers' files hold 160 days, so of sums of 3 and 5 days some 13 to 17 are known (17 real stocks, 2026-12-31) | count the days before choosing the settings; where a line stands from is read off the figures (`knownFrom`), not worked out |
| "Pembeli nyangkut" found nothing, though its words stand in `terms.json` | the figure's unit in the Terminal's registry was "value": the Screener then knows no high and low of it, and a word that means "high" says nothing (EXEC UD1157) | the unit as it is: a share from 0 to 100 is `0-100`, with 10 and 90 as its limits |
| A past day changed when a later one came | days before a split were put on the candle's basis by the days around them, later ones too | the test of `own.test.ts` that cuts the days off finds it: read that day and the ones before it |
| The AI's text ran past its 87,000 characters | every indicator adds its line | say a thing once: a filter named as its indicator is no longer named twice (462 characters); the limit stays |
| Right on the chart, wrong or silent elsewhere: the Screener after a small rights issue, the chat beside the chart, an alert that could never ring (M1964 to M1972, found by a code review the day after) | each place has a way of its own to read a share's days: whether the lots stand on the price's basis, which files are waited for, what a drawn number means | say what the indicator reads in its entry (`needs`, `drawn`), give what it draws words (`words`) where the number is not the figure, refuse each output that cannot ring, and try it on a share with a corporate action, one without HAKA/HAKI, one listed a month ago |
| On the beta, and not in the Indicators window (M1979) | the entry's `family` was the Screener's word, none of the window's; the checks put it on the chart another way | take one of the families of `flowRegistry.json`; before a deploy open the window, search the name and press it, as the person will |
| "Yang paling banyak diserap": no stock | the model asked for the event of the day and ranked what was left (M1855) | what is ranked gets no condition of its own; the rule holds for every indicator |
| "Breakout, lalu bertahan" of one stock: "cannot" | the refusal told of another thing than what could be put right (M1855) | a refusal names its own reason and the way out |
| "Exhaustion 5D" | the length of the brokers' sums was taken for the indicator's own | settings are named by the Terminal's labels |
| A setting that only changes the drawing (names on or off, a line) offered as a setting of the figure in the Backtest's form, which the worker then refuses (EXEC UD1160) | the registry of the prices knew no such setting | mark it `"drawn": true` in `indRegistry.json` and leave it out of `DEFAULTS`: the chart's settings box offers it, and the alerts, the Backtest, the Screener and the AI traders' list leave it out by that mark |
| The public AI Screener page reached a formula of the beta (`tests/lab/public-entries.test.mjs`) | a rule that a released or a shared indicator reads too stood in `terminal/src/lab/` | what two indicators share stands in `terminal/src/calc/`; only the beta's own formula in `src/lab/` |
| A view added to an indicator the Screener has already (Net in rupiah of Trade Flow · Net Ratio, EXEC UD1172): its output in `flowRegistry.json` would have every figure worked out again | the registry of the released indicators names the engine | an entry of the first door with `"of": "FL58"` in `lab/shares/registry.json`: the Screener, the AI and the connector read it, the Indicators window leaves it out. A rule both read stands in `terminal/src/data/`, not in `calc/` (`calc/` names the engine too) |
| "100 candles" offered to the AI chat over a coin as a setting of the figure, which changes only the colour's strength (EXEC UD1172) | the coin's list named the settings to leave out one by one | `drawn: true` in the registry: the coin's list reads that mark now, as the alerts and the board do |
| GitHub's `repository-scripts` red after the deploy: "chart_patterns.json is not of the engine's files" (M2017) | the chart pattern engine is named by every file it reads, `calc/indicators.ts` among them | after any change in `terminal/src/calc/`: `node --experimental-strip-types scripts/build_chart_patterns_identity.mjs`, and the seconds-long part of `scripts/tests/test_registries_current.py` |
| `npm run registry` of the Screener takes some 18 minutes, and a file it hashes changed meanwhile | the build runs every formula on real prices; it names the hash of `calc/indicators.ts`, `edgeIndicators.ts` and `indRegistry.json` | run the formula's own tests first, then build once, and change none of the three after |
| The Screener's registry names an old hash of the Backtest's (2027-01-01, UD1165: only I69's explanation changed, and the 18 minutes ran twice) | the Screener's registry hashes `backtest-registry.json` as its base, and was built before it | always `npm run registry` in `apps/backtest-worker` first (a second), then in `apps/edge-bff/screener`; a changed `info` text in `indRegistry.json` needs both as well |
| An indicator that no nightly table can hold: its days, brokers and clients are the person's own (the Loaders line FL51, EXEC UD1175) | the catalog's entries are all worked out at night | an entry made by the program (`LOADERS_IND` in `apps/screener-table/src/payers.ts`, `made: 1`), worked out when asked; its reason stands in `left_out` of `catalog.json`; hold it back by name from the connector (`given.ts`) and from a page that has no card for it (`withPatterns(file, false)`) |
| The check of the records red on `main`: a ledger row names a commit `main` does not hold (ERRORS M598, M2035) | the branch went to `main` as one new commit, and the row named the branch's own | the row and every line that names a commit go with the records after the push, by the hash on `main` |

## Notes

- This guide's order (the backtest-worker first, then `main`) replaces SCREENER_ONBOARDING §2.11 Step 6.1-6.2.
- The lab build goes to the admin on the beta only: `app/principal.py` `Auth.lab_admin`.
- A fix of a lab formula only (no registry row changed) moves both engine versions but not `registry_version` or the
  Screener's `formula_version`: the registry hashes `indRegistry.json` and `calc/indicators.ts`, not the lab module.
- Other kinds (tests/test_releases.py `LAB_KIND_HELD`): a Screener metric and a preset may be lab (data the workers read
  whole); a Flow indicator may be lab since 2026-11-23 (section "A lab Flow indicator"); a candle pattern may not yet: a
  lab candle needs its pair and mirror (`candles.ts`), a `CASES` entry and the count pins of `lookahead.test.ts`,
  `candles.test.ts` and `operators.test.ts` made derived, and a dry run like the indicator's (EXEC-MU-ACCOUNTS, Carried
  open parts). Preview (Part C): an indicator or a Flow indicator may be preview only when no shipped code but its own
  formula definition names or computes it (`tests/test_releases.py` `test_an_item_the_shipped_code_names_is_never_lab`,
  its `FORMULA_HOME` rule): 36 of the 53 indicators and 20 of the 52 Flow indicators qualified when it was counted on 2026-11-23 (before I54-I60; the test decides per item); a new one
  qualifies when only its formula names it; candle patterns, most Screener metrics and presets qualify
  as data. Its formula is public at that stage.

## Many indicators at once

A batch follows the same steps once: one lab commit for all of them (Part A), one beta deploy; each release (Part B) may
take one or several, by the user's words. The ids stay in order (I61, I62, ... on 2026-12-06); the release
pins of Part B step 2 change by the number released.
