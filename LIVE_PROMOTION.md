# Bringing beta work to the live site

This document is for any agent or person who brings work from the beta to the live site. It assumes you have not
read the conversation that set this up, so read it end to end before you move the `live` branch.

User decisions (EXEC.md, option A):

- 2026-11-19 and 2026-11-20: two sites from one code base.
  - The beta is `edge-bff` at edge-bff-dev.up.railway.app. It is for the admin only, gets every feature first and
    deploys from `main`.
  - The live site is `edge-bff-live` at app.edgefinance.id. It deploys only from the branch `live` (Wait for CI off since 2026-11-23, the user; back on near the launch).
- 2026-11-20: "Tidak bisa pengembangan di beta dibawa live on schedule basis. Semuanya harus on request basis."

## 1. The two sites

| | Beta | Live |
|---|---|---|
| Railway service | `edge-bff` (`c3656044-…`) | `edge-bff-live` (`3baa0d66-…`) |
| Address | https://edge-bff-dev.up.railway.app | https://app.edgefinance.id (edgefinance.id and www redirect to it, 301, Hostinger) |
| Branch | `main` | `live` (Railway waits for the commit's CI) |
| Who signs in | the admin (`EDGE_MULTIUSER` off) | the admin and accounts marked as test accounts (pre-launch mode); visitors open the Terminal on BBCA |
| What it shows | every tab, lab and released | released tabs and items only (section 3) |

What is shared and what is not:

- **Shared:** one code base (`apps/edge-bff`, `apps/terminal-api`). One PostgreSQL database, so both sites see the same
  users, sessions, watchlists, layouts and jobs. One bucket, written once by the publisher. The engines, one of each, locked
  to `live` (section 1b). A change to the publisher, a price feed or the database is live for both sites the moment it deploys, so
  it only adds (section 2).
- **Separate:** each site runs the commit of its own branch, with its own variables. Each site's `GET /version` shows
  its commit. From the promotion of EXEC-SYNC-15DES on, the live site also has a terminal-api of its own (section 1a).

### 1a. Services of the live site's own

User decision 2026-12-16 (EXEC-SYNC-15DES SY8): "We'll go with Opsi A — Pisah terminal-api sekarang, pekerja menyusul".

The rule: **a service deployed from branch `live` reaches only services deployed from `live`.** A backend the live site
calls that is deployed another way (a CLI upload, branch `main`) changes on the live site without a promotion:
terminal-api was uploaded five times between two moves of `live` (ERRORS M779, M798).

| Service | What it is | How it deploys |
|---|---|---|
| `terminal-api` | the API of the beta and of the shared workers | CLI upload of `git archive <commit> apps/terminal-api`, as before |
| `terminal-api-live` | the API of the live site: the same code (`apps/terminal-api`), the same bucket and database | branch `live`, root `/apps/terminal-api`, watch `/apps/terminal-api/**`, Wait for CI off; a move of `live` that touches the API deploys it with the site |

- One copy of the data. Both APIs read the same bucket and the same PostgreSQL; the publisher writes once.
- Each API signs in to the database as a login of its own (`terminal_api_login`, `terminal_api_live_login`: the same
  rights and settings, its own password and its own limit of 20 connections), so one site cannot use up the other's
  connections. `scripts/provision_terminal_logins.py --only <login>` creates or rotates one login without touching the
  others; it refuses a login that reaches a relation its groups were not granted. It runs on the private network as
  `scripts/onboarding/terminal_login_job.py` (the login's password given as a Railway reference; first run 2026-12-16).
- `terminal-api-live` exists since 2026-12-16 (`50afb25b-…`), empty until its source is connected; its private name
  (`RAILWAY_PRIVATE_DOMAIN`) is given by Railway at its first deployment and must read
  `terminal-api-live.railway.internal` (read 2026-12-16). Its healthcheck `/ready` (timeout 120) was set at the
  promotion of 2026-12-16 (without it a start failure shows as SUCCESS, ERRORS M813). Since that promotion edge-bff-live
  calls it (`EDGE_TERMINAL_URL` `http://${{terminal-api-live.RAILWAY_PRIVATE_DOMAIN}}:8080`, `TERMINAL_PROXY_KEY`
  `${{terminal-api-live.TERMINAL_PROXY_KEY}}`).
- Each API accepts the gateway key only on its own private name (Railway's `RAILWAY_PRIVATE_DOMAIN`), and each site
  accepts only the shared backend `<service>` or its own `<service>-<site>` (`apps/edge-bff/app/config.py`
  `backend_hosts`), for every backend the same way. The workers' split later needs no code change.
- **The check:** `python3 scripts/live_branch_services.py` reads how each service deploys from `.railway/railway.ts` and
  what each `live` service reaches from its variables on Railway (names only), and exits 1 with the fix when the rule
  breaks. Services still shared by the user's decision are its `SHARED` list, each with the user's words: telegram-monitor and
  the beta's settings read by reference. A new shared
  service enters that list only with the user's decision.
  The engines are no part of that list: they are locked to `live` (section 1b), which also ends CP61 A (the pattern-worker shared as the screener-worker is).
- A service of the live site's own is named `<service>-live`. The user connects its source in the dashboard (ERRORS
  M514); the fields are read back and `railway config pull --force` records them.

### 1b. The engines: one of each for both sites, locked to `live`

User decision 2026-12-27 (EXEC-LIVE-PARITY): "Kalau seandainya saya mau tetap satu mesin, tapi setiap deployment di beta tidak langsung terasa di live, solusinya gimana?" and, of the
ways given, "Satu mesin dikunci". It takes the place of "pekerja menyusul" (section 1a) and of CP61 A for the pattern-worker.

**What it is.** An engine calculates for both sites: `screener-table` (the new Screener), `broker-pnl-worker` (Broker P&L, Leaderboard), `pattern-worker` (Pattern Scan) and `alert-worker`
(alerts). Each is one service, deployed from branch `live` alone and reading `terminal-api-live`. A deploy of the beta (a push to `main`) reaches none of them; they move when `live` moves,
together with the live site. The Backtest's and the current Screener's workers are the beta's alone (their pages are), deployed as before; `edge-bff-live` holds no address of them.

**What says whether it holds:** `python3 scripts/engine_lock.py` (reads only) names, engine by engine, each step still missing: the code on `live`, the settings, the watch paths written
from the Dockerfile, the addresses and keys, the source, and whether what runs came from the branch and not from an upload. A backend added to `apps/edge-bff/app/config.py` is an engine by
itself: it is refused there until it is locked, or gets its reason in the script's `OWN`. **Until it says "every engine is locked" the engines are deployed as their READMEs say.**

**The first lock was made on 2026-12-27** (15:55 to 16:10 UTC, RAILWAY_CHANGELOG; both scripts say 0). A new engine is locked in the same order, each deploy with the user's go:

1. The beta runs the target commit, and the engines and `terminal-api` were uploaded from it and checked on the beta. What is locked later is what runs already.
2. Variables, without a deployment (`railway variables --set ... --skip-deploys`): on `terminal-api-live` the service keys, on `edge-bff-live` the engines' addresses and keys, as
   `engine_lock.py --commit <target>` lists them; `--fill sites` prints them and `--fill sites --apply` sets them (references and addresses only, read back).
3. `live` moves (section 4). `terminal-api-live` and `edge-bff-live` deploy; the engines still run the upload of the same commit.
4. Engine by engine, `pattern-worker` first (it sleeps, so it is the least felt), `alert-worker` last (its waiting firings are in memory: choose a time outside market hours): its
   settings and its two variables (`--fill <engine> --apply`), then its source is connected to branch `live`: by the agent through the user's Railway connection (`connect-service-source`, with the user's go for it), or by the user in the dashboard (Settings → Source; it takes `main` by
   itself, so the branch first; the session's project token may not, ERRORS M514). Without `staged` the tool connects the service in every environment that holds it: look at those first (broker-pnl-worker has an empty one in `production`, so it was staged for `dev`
   and accepted alone). Railway skips the build when no watched file differs from what runs, and the new variables then wait: deploy the commit of `live` once (`serviceInstanceDeployV2`). Read the deployment (branch `live`, SUCCESS), its `/health`, and the page of the engine on both sites, before the next.
5. `BACKTEST_WORKER_*` and `SCREENER_WORKER_*` come off `edge-bff-live`, and their `SHARED` entries out of `scripts/live_branch_services.py`; `railway config pull --force` records it all.
6. `engine_lock.py` and `live_branch_services.py` both say 0. The proof: the next deploy of the beta leaves the engines' deployment ids as they were.

**Sleep** (EXEC UD1183, the user 2027-01-02). `pattern-worker` and `broker-pnl-worker` sleep; `screener-table-beta` since its install of that day. `screener-table` has the code for it once `live` holds it, and sleeps when `sleepApplication` is set on it, which is part of
that move: ask it with the go. Then the beta's watcher, which reads the live site's engine at every start of the beta's edge-bff because it does not sleep yet, has to take it to rest as it takes its own (`apps/edge-bff/app/table_health.py`, `self.rests` at the start), or each deploy of the beta wakes it.

Back to before: the source off (the user), then an upload of the engine as its README says; the variables as they were.

**Open now: `alert-worker`** (since 2026-12-30, the user's "A" to UD1055 and "Ok sure" to UD1058, EXEC-COIN-ALERTS: one engine and no copy, since no alert is held on the live site). It is pinned to one commit of `main` (a push does not move it; a deployment asked for by a `commitSha` took the newest commit of `main` all the same on 2026-12-30, so read the deployed commit afterwards: `python3 scripts/engine_lock.py` names it) and reads `terminal-api`; `engine_lock.py` names it until it is locked again, which
is part of the promotion that brings the alerts of coins to `live` (step 4 above, before accounts are open to the public). Whoever moves `live` before that leaves it as it is and tells the user.

**Changing an engine from then on.** The beta runs the engine of `live`, so a change of one is tried on a copy of the beta's own:

1. **Make the copy** `<engine>-beta` (a new service; the user's word, it costs what the engine costs): the engine's settings and variables, except that it reads `terminal-api` with that API's
   key, has an engine key of its own, and a volume of its own where the engine has one. It is an upload of the branch's commit, as the engine's README says. `apps/edge-bff/app/config.py` takes the name
   `<engine>-beta` for the beta and for no other site.
2. **Point the beta at it:** `<ENGINE>_URL` and `<ENGINE>_KEY` on `edge-bff`. The live site stays with the locked one.
3. Try it. The copy leaves nothing the live site shows: Pattern Scan's stored scans are kept apart (`app/pattern_scan.py` `lane_of`), the other engines store on their own volume or not at all. **A new
   engine that writes to the shared database needs the same before it has a copy.**
4. **Promote:** `live` moves, the locked engine deploys with the live site. Then the beta goes back to it and the copy is deleted (the user's word); `engine_lock.py` names a copy nothing uses.

A page may be newer than its engine, never the other way round on one site: a beta page that needs something new of an engine goes with a copy. An engine keeps answering the questions of the page
one promotion older, for the minutes in which the two deploy apart.

**While the AI Screener is being built** its questions are answered by `screener-table`, whose code changes almost daily, so that engine has a copy for as long as that work lasts (measured 2026-12-27: 0.27 GB
and 0.12 vCPU on average over a day). Nobody uploads to `screener-table` itself after the lock: `railway up` still works on a connected service, and what it brings is on the live site at once.

## 2. Principles

1. **Only on request.** The user names what goes live. Nothing moves on a schedule, and nothing moves "while we are at
   it".
2. **Whole commits.** `live` moves to one commit of `main`. Every commit before it goes along. The target must be:
   - a commit the beta already runs (its latest SUCCESS deployment);
   - its CI is not waited for (AGENTS.md "Deploys", the user 2026-12-16: "Deploy tidak menunggu ci, ci berjalan
     pararel dan hasilnya di cek"): a result already known is named to the user before the move (a red run with its
     fix); the runs are read to their end at the end of the work.

   So anything not ready must be switched off on the live site by the code itself (section 3). It is never kept out by
   picking commits.
3. **Expand-only migrations.** The database is shared and the live site runs older code. Every migration that reaches
   `main` must keep that older code working:
   - add tables, columns with defaults, or new rows;
   - never drop, rename or narrow anything the live site's commit still reads;
   - remove an old column or table only after `live` has moved past every reader.

   A known side effect (ERRORS M511): an expand migration fails each open connection's cached query plan once (0A000).
4. **Compatible shared services.** The workers and the AI serve both sites; terminal-api does until the live site runs
   its own (section 1a), and the workers keep calling the shared terminal-api after that.
   - Add fields; never remove or rename one that the live site's commit reads.
   - A new route serves both sites. The live site reaches it only once its own code calls it.
5. **Switches live in the code, not in variables.** The release file decides what is lab and what is released (section
   3). So a given commit means the same thing on both sites, and a test can check it.
6. **Plans in the database.** What each plan gets is the plan's capabilities in `edge_bff` (CONTRACT.md 8a). It changes
   through an audited step, not a deploy. A plan can only grant what the live site holds: a lab tab or item stays off
   for everyone there, the admin's `*` included.

## 3. The switches: lab, preview or released

`apps/edge-bff/catalog/releases.json` is kept by hand; no script writes it. The live site holds nothing at the lab
stage. The beta (switch off) shows everything to the admin. A catalog item may also be at `preview` (the user
2026-11-23, EXEC-MU-ACCOUNTS "A preview release stage"): on both sites for the admin only (below).

| What | Where | Unlisted means | Effect of `lab` on the live site |
|---|---|---|---|
| A tab: the first part of a capability key, e.g. `screener` in `screener.view`, or a page of the shell | `tabs` | lab | `principal.beta_only` refuses its keys to everyone, the admin's `*` included; no public file names it: its rail entry is handed only to its holders (the beta's admin; `catalog/lab_tabs.json`, below), and its address and page answer 404 |
| A catalog item: an indicator, Flow indicator, candle pattern, Screener metric or preset, a Broker P&L Accumulation criterion | `items` | lab | its key `<family>:<id>` is refused (`releases.KIND_OF_FAMILY`) |
| A catalog item at `preview` (not a tab: a tab is lab or released) | `items` | — | held by the admin (`*`, or an account given its id); no plan holds it by stage, so paid, free and guests never see it; listed to its holders only, left out of the menus for the others |
| A tab that never goes live | `principal.BETA_ONLY_TABS` (`admin`, `monitor`) | — | its keys are refused and its routes answer 404 before any session |
| A page without its engine, on either site (the Backtest and the current Screener since 2026-12-28, UD974) | the engine's address (`BACKTEST_WORKER_URL`, `SCREENER_WORKER_URL`; `principal.engineless_pages`) | empty: not offered | in `hidden_tabs`, its addresses 404; back with the address |

**3f (EXEC option A item 4, CONTRACT.md 8 "Lab code") built what keeps a lab item out of the public page builds and the
tab catalogs.** What held back the first lab item after its checker (2026-11-21) is closed on both sites by the deploys
of 2026-11-22 (RAILWAY_CHANGELOG.md "The round's close": the workers' refusals name nothing outside allow, both workers
load the lab formulas, the live site's Terminal parks a saved entry its build lacks and cuts the stored examples to its
release file), and the user lifted the item guard on 2026-11-23 ("Cabut tes penjaga lab"). The guards that stay:

- `tests/test_releases.py` `LAB_KIND_HELD`: a candle pattern may not be lab (not dry-run). A Flow indicator may, since
  2026-11-23: its formula is registered from the lab module (`calc/flow.ts` `registerFlow`, `flowKit`;
  `INDICATOR_BETA_TO_LIVE.md` "A lab Flow indicator"). The reason recorded before ("its map is not exported") was wrong:
  `FLOW` was exported; the gap was a wrapped entry point and the shared building blocks;
- the standing rules: an item no worker gates by id is never lab, nor an item the shipped code names or computes by its
  key (CRIT-3), and a released entry's text names no lab item;
- `tests/test_live_switch.py` `test_a_tab_is_lab_only_when_the_shell_keeps_it_from_visitors`: a tab may be lab only with
  its entry in `catalog/lab_tabs.json` and named in no public shell file. It replaced `LAB_TAB_HELD_UNTIL` (no tab could be
  lab while its rail entry, route, frame wrapper and words sat in the public shell), closed on 2026-12-17 by
  EXEC-CHART-PATTERNS CP53 B (the user: "membangun dukungan tab lab dulu"; "Lab tabs" below).

A lab indicator follows `INDICATOR_BETA_TO_LIVE.md` (Part A: the beta only; Part B: the release), proven end to end by
its dry run of 2026-11-23; Part C puts it on the live site for the admin only (preview) before its release.

**Preview** (the user 2026-11-23: "ada indikator baru di main --> promote ke live, tapi saya mau promote ke live hanya
admin saja yang bisa lihat, user paid tidak bisa lihat"; plan "B"; CONTRACT 8 "Preview"):
- who holds it: the admin's `*` on both sites, or an account given its id. A plan's `{"stages": [...]}` takes `lab`
  and `released` only (the database refuses `preview`), and a family value `{"all": true}` holds every lab and released
  item but no preview one (the user's "Ok A", 2026-11-23, EXEC UD28; `principal.holds`, `allow.allow_of`,
  `catalog.holds_every`; `tests/test_preview_stage.py`);
- what the pages do: the public build keeps its definition and formula, its entry marked `release: 'preview'`; the
  Terminal's indicator menu and the Backtest's stop and trailing lines leave it out for an account the catalog does not
  list it for (not shown locked); the Screener's and Backtest's catalogs, `/api/v1/catalog` and the stored examples list
  it to its holders only;
- what it does not hide: anyone reading the public page files can see its definition and formula. A formula that must
  stay private stays `lab`;
- which items may be preview: an indicator or a Flow indicator may be preview only when no shipped code but its own
  formula definition names or computes it (`tests/test_releases.py` `test_an_item_the_shipped_code_names_is_never_lab`,
  its `FORMULA_HOME` rule): 36 of the 53 indicators and 20 of the 52 Flow indicators qualified when it was counted on 2026-11-23 (before I54-I60; the test decides per item); a new one
  qualifies when only its formula names it (checked on disk 2026-11-23 with I53 and FL22); candle patterns,
  most Screener metrics and presets as data; an item no worker gates by id may not (as for lab);
- `scripts/live_diff.py` names the items at preview on the beta's side ("preview (on the live site for the admin only,
  paid and free accounts do not see it)"), so a promotion says what reaches the live site that way.

**A served display** (UD664, the user 2026-12-26: "saya tidak mau membuat indikator ini publik in terms of how we visualize it";
"Original hanya untuk admin"): a released indicator whose drawing everyone sees is figures the site computes, while the original
stays with the admin on the beta. Today EDGE Volatile (I54).
- the registry entry (`terminal/src/data/indRegistry.json`) has a `served` part: the outputs, settings and words everyone gets. The
  Terminal's public build puts that part over the entry (`shared/release-filter.mjs` `servedFace`), so no output, setting or text of
  the original is in it, and leaves out the formula between `/*@served <key> ...` and `/*@/served*/` in `calc/indicators.ts`
  (`withoutServed`). The lab build has both, under one indicator, chosen by its setting Display;
- the figures: the publisher (`apps/terminal-publisher/volatile.py`, from the prices its run reads; the band held equal to the
  Terminal's formula by `tests/volatile_fixture.json`), the page family `volatile` at terminal-api, and `app/volatile.py`, which answers
  the holders of `terminal.indicator:I54` with the market's shares or one stock's levels, never with the file;
- the Screener and the Backtest (UD666, the user 2026-12-26: "yes pls"): everyone but the admin on the beta gets the indicator's public
  face there, `screener/src/core/served.json`: its words and the conditions offered (Oversold, Became Oversold, Back to normal, ...), no
  setting, no other output. edge-bff cuts the catalog both pages read (`app/served.py`), and names the faces of the account in the workers'
  context (`served`): a setting or another output is refused, no answer tells the settings a condition runs with, and the Backtest's
  sensitivity grid varies none of them (`screener/src/core/served.ts`). An alert and a visitor's example follow the same face. No page's
  public build holds the original (the Backtest's and the Alerts page's did): `shared/release-filter.mjs` `servedFace`, `dropServed`,
  `withoutServed`;
- another indicator joins by its `served` part in the registry and its entry in `served.json`; no code changes;
- what it does not hide: the days a condition is true, from which a patient reader may guess; a condition saved with changed settings by an
  account without the original is refused with the way out (remove it and add it again);
- the new Screener has a list of its own (`apps/screener-table/catalog.json`), so an indicator with a `served` part needs its face in
  `apps/edge-bff/catalog/screener2_faces.json` too: its names there, and for each filter offered the condition of `served.json` whose words it
  carries (EXEC-LIVE-PARITY stage 2). edge-bff cuts the list and refuses the rest (`app/screener2_rights.py`);
  `tests/test_screener2_rights.py` fails for an original of the list without a face.
  Tests: `terminal/tests/app/heat.test.ts`, `tests/test_volatile.py`, `tests/test_served.py`, `tests/test_3f_public_bundles.py`
  (`test_no_public_file_says_how_a_served_indicator_works`), `context.served` in the two workers' suites, `terminal-publisher/tests/test_volatile.py`.

What is built:

- **Page builds.** Every page build applies the filter (`apps/edge-bff/shared/release-filter.mjs`, in `plugins` and
  in `worker.plugins`, so the Web Worker files too): the public build keeps only the released and preview entries of
  every file that names items (a preview list entry marked `release: 'preview'`). An unlisted id is lab, a missing release file or a part of a registry that is missing stops the
  build.
  - `npm run build` of the Terminal and the Backtest page also makes a lab build (`static/terminal-app-lab`,
    `backtest/dist-lab`), which keeps every entry and the lab formulas. The Alerts page has one too (ERRORS M841), and the
    Strategy Monitor, itself a lab tab (`static/strategy_monitor-app-lab`, EXEC-INDICATOR-BOARD): its Indicators tab computes with
    the lab's indicators and EDGE Volatile's formula (UD666), so `@edge-lab-board` is an empty module in its public build. The
    other pages have no lab build.
  - edge-bff serves the lab build from the same address to the admin on the beta (`auth.lab_admin`: with the switch on,
    admin.access and the second factor passed; on today's beta, with the switch off, the owner's signed-in session) who
    holds every item of every kind (`catalog.holds_every_item`: the build carries them all). Its files answer under
    `/<app>/lab/assets/` and 404 to everyone else and on the live site.
- **Tab catalogs.** The Screener's and the Backtest's catalogs list a lab or preview item only to a principal that
  holds it, marked with its stage (`catalog.tab_list`, the rule of `/api/v1/catalog`), and a preset that reads an entry
  left out is left out too.
- **Lab tabs.** A tab with its own page app (`<tab>-app`) at the lab stage is served, page and assets, to the admin on the
  beta who holds the tab's own `<tab>.view`. A new tab must be its own `<tab>-app`: a tab that is a page of the shell
  ships its whole code in the shell. Since 2026-12-17 (EXEC-CHART-PATTERNS CP53 B) its rail entry is the server's too:
  - `apps/edge-bff/catalog/lab_tabs.json` declares each lab tab: `id`, `label` (its name in the rail, its frame and the
    browser tab) and `icon` (the path data of its rail icon, the rail's 24 x 24 outline). Its address `/<id>` and page app
    `/<id>-app/` are derived from the id. The folder is in the image and served by no route.
  - edge-bff (`app/lab_tabs.py`) hands the entries `{id, label, path, app, icon}` of the lab tabs a principal holds in the
    session answer's `lab_tabs` (`auth.holds_lab_tab`: the admin on the beta past the second factor holding `<tab>.view`,
    the rule its page app is served by); everyone else gets `[]`, and on the live site no one, `*` included. The address
    `/<id>` is the shell's page for those principals and 404 for everyone else.
  - The shell (`static/edge-app.js` `labTabs`) draws what it is handed at the end of the rail (and the phone's pages
    menu and the workspace tabs), routes its address, shows its page app in a frame (`LabTabPage`) and titles it with
    `EdgeLabels.pages.tab`. No public shell file names a lab tab, by id or by name (`tests/test_live_switch.py`
    `test_no_lab_tab_is_named_in_the_public_shell`); `tests/test_lab_tabs.py` shows the mechanism on a made-up tab, a
    browser test included.
- **Items no worker gates by id are never lab** (a standing rule, `test_releases.py`
  test_an_item_no_worker_gates_by_id_is_never_lab): a Screener metric with a `ref` (hi52, lo52, rs, vol_ratio: it reaches
  the wire as its composition of transforms) and a universe attribute every answer shows (`row`). Every principal
  reads or runs them whatever its plan, so the lab stage could only hide a catalog row. A new one is staged in the lab
  with an id the workers gate (an attribute without `row`, a pattern, cross-section metric or indicator).

These tests enforce the switches:

- `apps/edge-bff/tests/test_live_switch.py` fails when a capability tab (the first part of a key in
  `edge_bff.capabilities`) or a page of the shell (`static/edge-app.js`, routes with `auth:true`) has no entry. Each
  must be listed as lab or released, or belong to `BETA_ONLY_TABS`. The same file shows that a lab tab is refused on
  the live site, the admin's `*` included, is named in no public answer or shell file, and stays on the beta. A lab tab
  needs its entry in `catalog/lab_tabs.json` (above). `tests/test_lab_tabs.py`: who is handed a lab tab's entry and its
  address (a visitor, a Free and a paid account, admin.access without the tab, the admin before and after the second
  factor, the live site), the declaration file's checks, and the shell drawing and routing a handed tab in Chromium.
- `apps/edge-bff/tests/test_releases.py`: every registry id has an entry; an item is at the lab stage only in a kind
  `LAB_KIND_HELD` does not hold (a candle pattern held); a tab has no preview stage; a preview item is named by no
  shipped code but its own formula definition (`FORMULA_HOME`); an id two kinds share is held back in both or in
  neither.
- `apps/edge-bff/tests/test_preview_stage.py`: through the real principals of both sites, the admin holds a preview
  item (catalog, both workers' allow, the tab catalogs with its mark) and a paid or free account does not; no seeded
  plan but one holding `*` holds it; no grant can name the stage. The Terminal's `tests/data/ind_menu.test.ts` (`menuRows`,
  the list the menu is built from, and a check that the menu is built from it) and the
  Backtest's `tests/preview-lines.test.ts` show the pages leave a marked entry out; `terminal/tests/calc/
  public_formulas.test.ts` shows every indicator of the public build computes without the lab module.
- `apps/edge-bff/tests/test_3f_public_bundles.py` scans every file served without the admin check (each page's build,
  its Web Worker files and the shell) for every lab item's id and formula key. Its proof builds (round 2 of the
  checker) copy apps/edge-bff, write fixture items on disk into every registry the filter knows (one released, one lab,
  one unlisted, one preview, each with a marker; `terminal/tests/lab/plant.mjs`), import them from every page and Web
  Worker entry, and build every page there with its own configuration: each public bundle file carries the released
  and preview ones only (a preview list entry with its mark), each
  lab one all of them, the lab formula only the lab builds, and each build names only its own files. With
  `EDGE_TEST_REQUIRE_NODE=1` (CI) a page not built fails the test instead of skipping it.
- `apps/edge-bff/terminal/tests/lab/public-entries.test.mjs` walks every page and Web Worker entry, derived from each
  `index.html` and each `new Worker(new URL(...))`: none reaches a module under `terminal/src/lab/` but `none.ts`.
  `coverage.test.mjs` fails when a JSON file a public entry reaches is neither filtered nor written down as naming no
  item, or when a part of a registry the filter leaves names an item.
- `apps/edge-bff/tests/test_3f_lab_pages.py` (who is served a lab build and a lab tab; the repository's real lab builds
  too) and `tests/test_3f_tab_catalogs.py` (the catalogs, on the beta and the live site, and both routes over HTTP).

How a new piece of work enters:

- **A new tab or page.** Its own `<tab>-app` (its `<TAB>_APP` and `page_app` line in `app/main.py`, its build), listed in
  `tabs`. It may enter as `"lab"` (since 2026-12-17, CP53 B): its entry in `catalog/lab_tabs.json` (id, label, icon) and
  nothing in the public shell (`static/edge-app.js`, `edge-labels.js`, the storage registry's texts in
  `shared/edge-session.ts`); the server hands the entry to the beta's admin. A tab you leave out is lab anyway, but
  `test_live_switch.py` fails until it is listed and declared.
- **A new catalog item.** May enter as `"lab"` (since 2026-11-23; a Flow indicator not yet). A technical indicator follows
  `INDICATOR_BETA_TO_LIVE.md` literally; in short:
  - Its definition goes into its registry as usual. The public build leaves it out, and the lab build keeps it.
  - A lab technical indicator's formula goes into `apps/edge-bff/terminal/src/lab/index.ts`, registered into the
    formula map `F` (and its defaults into `DEFAULTS`) under its registry `key`, with the released formulas' wrapper
    `def`. Never put it in `calc/indicators.ts` while it is lab: that file is in every public build.
  - The registry generators and both workers load that module (built, 3f TR-2: `@edge-lab`, `terminal/src/lab` in both
    engine versions; every process the workers' loader starts registers it, the tests and the look-ahead gate
    included). The workers' engine and registry versions change when the item is added. The Screener also needs its
    overlay entry (`screener-overlay.json`). The page tests pin the public registry's counts (67 indicators and 242
    outputs in the Screener on 2026-12-27): they change only at the release.
  - Releasing it moves the formula into `calc/indicators.ts` (`calc/edgeIndicators.ts` when it reads another module, ERRORS M1496) and the stage to `"released"`, in one commit, with the
    page tests' pinned counts.
  - A lab Flow indicator's formula is registered from `terminal/src/lab/index.ts` with `calc/flow.ts` `registerFlow` and
    the shared `flowKit` (built 2026-11-23); `main.ts`, both workers, their threads and the generators import the lab
    module first. Its Screener output kinds (`flow-kinds.json`) and the Screener overlay are filtered by stage like the
    registries (`shared/release-filter.mjs`).
  - A lab candle pattern, Screener metric or preset is data the workers read whole. The public page builds and the
    catalogs leave it out.
  - A lab Broker P&L Accumulation criterion (kind `broker_pnl_criterion`, EXEC-BROKER-PNL, 2026-12-05) is held as a
    preset is: by hiding its definition. edge-bff serves the criteria from `catalog/broker_pnl_criteria.json` to their
    holders only (`GET /api/v1/broker_pnl/criteria`, catalog.tab_list), and the page bundle names none (the page's
    bundle test). A changed definition kept on the beta is a new id at lab; the steps are in
    `verification/broker_pnl/CONTRACT.md` section 5.2.
  - Items written in code are not release items: the Terminal's netflow and netbuyline, the VOL row, the Backtest's
    legacy cards (fnet, broker, top5). The bundle scan fails if one of them is made lab, because the code names it.
  - Nor can an existing item be put back at the lab stage by the release file alone when code names or computes it
    (round 2, CRIT-3): every Flow indicator's formula is keyed by its id in `terminal/src/calc/flow.ts` (FL51's entry is
    read with `find(...)!`, so filtering it out would break the page), the page modules name about 30 more ids
    (`flowIndicators.ts` SINGLE_SECURITY, `indMenu.ts`, the Screener page's `builder.ts` and `extra-columns.ts`, the
    Backtest's `core/catalog.ts`), and built-ins compute some without their id (the Backtest's rank items for I07, I35
    and I13, the ATR stops for I30, the transform `ma`). Held: `test_an_item_the_shipped_code_names_is_never_lab`.
  - A released entry's text must not name a lab item.
- **A change to a released tab.** This needs care: once `live` moves, the change is live. Either keep it off with its
  own new item at the lab stage (a tab once its guard is lifted), or tell the user it will be live when `live` moves
  (section 4, step 3).

Releasing means a commit that changes the stage from `lab` to `released`. It takes the normal path (session branch →
CI → `main` → the beta runs it), and then `live` moves to it. The user's request names it.

A tab's release commit also moves its entry from the server into the public shell, as every released tab is named there:
its rail entry (`nav`), its address (`TAB_PATHS`, `ROUTES`, `main.py`'s shell routes), its page wrapper (`<Tab>Page` and
the page switch of `App`), its rail icon (`paths.nav<Key>`), its words (`edge-labels.js`: `nav`, `frameTitle`, `pages`),
the storage registry's texts that say "a lab tab's page", and the released list of `test_live_switch.py`; and it deletes
the tab's entry from `catalog/lab_tabs.json`. `tests/test_lab_tabs.py` fails while a released tab is still declared.
A tab that replaces another one on the live site leaves the old one in `principal.BETA_ONLY_PAGES` (the current Screener, EXEC-LIVE-PARITY
stage 2, the user 2026-12-27): its page, addresses and own rights stay on the beta. A family of items named after it
(`screener.candle_pattern`, `screener.metric`) is not part of the page: alerts and other tabs read it, each item by its own stage
(`principal.beta_only`).
A lab tab has no lock page (no `<tab>.teaser`: it is handed only to the holders of its view), so its release also
adds the flag `<tab>.teaser` with a forward migration, and which plans hold it (or its view or example) is the user's
decision at the release, written in `ACCESS_MATRIX.md` (ERRORS M852, M894). `tests/test_tab_states.py` fails when a released
tab has no teaser flag or a plan holds a lab tab's teaser.

## 4. Steps for each request

**Which path a request takes** (the user 2026-11-23: "update MD promosi table agar AI lain tahu kalau ada indikator di
beta mau ditaruh ke live admin preview"):

| The user asks | Stage in `releases.json` | Who sees it on the live site | The guide | Then |
|---|---|---|---|---|
| A new indicator on the beta only ("khusus beta") | `lab` | nobody (the beta's admin only) | `INDICATOR_BETA_TO_LIVE.md` Part A (a Flow indicator: its section "A lab Flow indicator") | beta deploy; no promotion |
| An indicator on the beta put on the live site **for the admin only** ("taruh ke live, admin saja", "preview") | `preview` | the admin (`*`) and an account given its id; never paid, free, guests or `{"all": true}` | `INDICATOR_BETA_TO_LIVE.md` Part C (step 0: may it be preview?) | beta deploy, check it as the admin and as a paid test account on the beta, then this section's steps 2-8 to move `live` |
| An indicator for every plan that holds released items ("rilis ke live") | `released` | every plan of the released stage (paid) | `INDICATOR_BETA_TO_LIVE.md` Part B | beta deploy, then this section's steps 2-8 |
| Anything else that is on the beta (a fix, a page, a tab) | the tab's stage (section 3) | by its tab and plan | this section | steps 1-8 |

`scripts/live_diff.py` names what reaches the live site at each stage ("preview (on the live site for the admin only,
paid and free accounts do not see it)"); tell the user that line. A preview item needs a live site whose code knows the
stage: `live` at a commit at or after `fb4a5c3c` (the preview stage reached the beta then; section 7).

1. **The user names the scope**, for example "bawa Screener preset baru ke live". Record their words in EXEC.md.
2. **See what would move.**

   ```
   python3 scripts/live_diff.py --sites
   ```

   It is read-only and fetches `main` and `live`. It lists:
   - the commits the live site lacks;
   - the areas they change;
   - the new migrations (check each against principle 3);
   - the release file's changes and what stays lab;
   - the commits both sites run, and whether the beta runs `main`.

   Add `--json` for machine-readable output, or `--beta <ref>` for a target older than `main`.
3. **Tell the user, in plain Indonesian, everything that moves**, not only what they asked for:
   - the other commits that come along;
   - what stays off (lab);
   - the migrations;
   - any change to a released tab.

   Wait for their go. If the request is a lab item or tab, the release commit (section 3) comes first.
4. **Pick the target.** It is the commit the beta runs (`GET https://edge-bff-dev.up.railway.app/version`), and its
   own CI run must be green (the GitHub Actions runs for that commit). If the beta does not run it yet, put it on
   `main` first and wait for the beta's SUCCESS.
5. **No active user run (ERRORS M340).** Run `python3 scripts/restart_postgres.py` without `--apply`; this only
   checks. Its `user_runs` must show `edge_jobs` 0 and `orc_turns` 0. A memory or `activity_unreadable` refusal in the
   same output does not matter here (an agent session reads through pgweb, EXEC-PG-EVICT). If a run is active, wait until it ends.
   Then run `python3 scripts/live_branch_services.py` (section 1a): 0 problems, or only the ones this promotion's own
   steps close, named to the user before the move. `python3 scripts/engine_lock.py --commit <target>` (section 1b): what it lists is done in this promotion or told.
6. **Move `live`:**

   ```
   git push origin <commit>:refs/heads/live
   ```

   Only a fast-forward to the target. Railway deploys `edge-bff-live`, and `terminal-api-live` when the commits
   touch `apps/terminal-api`, at once (Wait for CI off since 2026-11-23). Go on with the next
   step; CI is read at the end of the work (AGENTS.md "Deploys"). Never
   `railway up` to that service: a CLI upload skips both the branch and CI, and the next push to `live` replaces it.
7. **Wait for SUCCESS.**
   - `railway deployment list -s 3baa0d66-41ce-4986-9b56-93b4d13a4e10 -e dev --json`: the new deployment must reach
     `SUCCESS` (and `terminal-api-live`'s, `50afb25b-…`, when the commits touch `apps/terminal-api`).
   - No deployment (not even SKIPPED) within two minutes of the push (ERRORS M817, 2026-12-16): deploy each live service
     from its GitHub source at the pushed commit, Railway's `serviceInstanceDeployV2(serviceId, environmentId,
     commitSha)` (the dashboard's deploy of a commit; never `railway up`).
   - `GET https://app.edgefinance.id/version` must show the commit.
   - The services of `live` start at the same moment, so an engine may ask the older `terminal-api-live` for something only the new one gives it. When the commits give an engine a new right there, read that engine's log after the move
     (`file_left_out` on screener-table) and deploy it once more if it was refused (ERRORS M1510).
   - Never claim the deployment worked before both hold.
   - A commit made on `live` alone (a fix the user wanted there first) is merged into `main` in the same task: `git merge origin/live`, or with `-s ours` once every file of it was held against `main` and is there in the same or a newer form. Without it
     the next move of `live` is no fast-forward and "Record statuses" is red on every commit (ERRORS M1830).
8. **Run the smoke from outside.** Neither script needs credentials.

   ```
   python3 verification/edge_multiuser/live_smoke/http_smoke.py https://app.edgefinance.id
   node verification/edge_multiuser/live_smoke/browser_smoke.cjs https://app.edgefinance.id <png> /terminal
   ```

   The HTTP smoke expects:
   - `/ready` 200, and CSP and HSTS on the page;
   - `hidden_tabs` holding the beta-only pages (`principal.BETA_ONLY_PAGES`: `admin`, `backtest`, `monitor`, `screener`) and no
     lab tab (since 2026-11-22 no public answer names one);
   - `lab tabs`: every lab tab's address and page app 404 (CP53 B, `catalog/lab_tabs.json`);
   - a visitor's BBCA open and another ticker refused with the sign-in words;
   - `routes.unexpected` `{}`. Beta-only routes answer 404, gated routes 401. The routes are read from the code of the checkout, so run
     it from the commit the site runs (`tests/test_live_smoke.py` runs it against that code before the move);
   - registration 403 `REGISTRATION_CLOSED` while in pre-launch;
   - a foreign origin 403;
   - an unknown login 401;
   - `lab build terminal-app` and `lab build backtest-app`: the public build, and the lab build's Web Worker file and its
     fixed-name probe (`lab_probe_file`, `shared/release-filter.mjs` `LAB_PROBE`) 404.

   The browser smoke expects the Terminal to open, the rail to have no Monitor or lab tab, and no model list to be
   asked for.

   The example smoke (3e, ERRORS M527) opens each data page's example as a visitor, in a real browser:

   ```
   EDGE_TEST_CHROMIUM=/opt/pw-browsers/chromium python3 verification/edge_multiuser/live_smoke/example_smoke.py https://app.edgefinance.id --png <dir>
   ```

   It expects, for every tab of `app/examples.py` TABS: the example in its frame under its dated note, only
   `/api/v1/examples/<tab>/...` read, and a click opening "Sign in to open <tab>"; the Watchlist with its list and its
   two date pills; VERDICT OK. `EDGE_TEST_CHROMIUM` names a Chromium where Playwright's own is not installed.

   Then the owner signs in to check the admin's side themself. The admin's first password (`EDGE_ADMIN_*` on
   orc-test-runner) stops working once the owner resets or changes it (ERRORS M516). `--admin` tries it once, and a
   401 then is expected.
9. **Records:**
   - `RAILWAY_CHANGELOG.md`: the commit, the deployment ID, the smoke and the user's words;
   - EXEC.md: the request's status;
   - the feature notes below;
   - `ERRORS_AND_SOLUTIONS.md`: anything that went wrong.

## 5. Rollback

- **One version back.** With the user's go, move `live` back to the previous commit, the one in RAILWAY_CHANGELOG.md:

  ```
  git push --force-with-lease origin <previous commit>:refs/heads/live
  ```

  CI and the deploy follow. Or redeploy the previous deployment from the Railway dashboard. Then run the smoke again.
- **A migration that went out with the bad commit stays.** It was expand-only (principle 3), so the older code still
  works with it.
- **Take the site down:** EXEC.md option A, "Switch-on order and rollback" (`railway down`, housekeeping back to the
  beta, the open Backtest jobs).

## 6. Never

- Never `railway up` to `edge-bff-live`, or redeploy it from a commit that is not on `live`.
- Never move `live` to a commit the beta has not run, or to a commit with a known red CI run without telling the user
  (a run still in progress is not waited for, AGENTS.md "Deploys").
- Never move `live` on a schedule, or together with work the user did not name.
- Never use a migration that breaks the live site's commit (drop, rename, narrow, or a new NOT NULL without a
  default).
- Never switch a tab or an item for one site with a variable. The stage lives in the release file.
- Never point a service deployed from `live` at a backend deployed another way, and never `railway up` to
  `terminal-api-live` (section 1a); a shared service is added to the check's `SHARED` list only with the user's words.
- Never change the live service's trigger or source from a session. Its token cannot (ERRORS M514), so ask the user,
  naming every field.

## 7. Feature notes

Update this table at every promotion: what is on each site, and since when.

| Feature or tab | Stage | On live since | Notes |
|---|---|---|---|
| Terminal | released | 2026-11-20 (`349947ec`) | Visitors: BBCA, prices from 730 days back, broker and events locked (F1, TEMPORARY until 3e). The visitor's Statistics asks for IHSG and gets 403 (3e, ERRORS M516) |
| Backtest, Screener, Watchlist, Radar, Overview | released | 2026-11-20 (`349947ec`) | Signed-in only. Pre-launch: the admin and test accounts |
| EXEC-LIVE-PARITY (the user 2026-12-27: "tidak ada yang disembunyikan semuanya 1:1"): the new Screener under the name "Screener", Leaderboard, Broker P&L and Pattern Scan and Alerts for Paid, workspace tabs, I61-I68 and FL53-FL62 with their data `trade_flow`; the Backtest and the current Screener are on the beta alone (`principal.BETA_ONLY_PAGES`) | released | 2026-12-27 (`5827ebeaf`) | Migrations `20261227_060` and `_070` applied with the move. Not on the live site: crypto (`dataset:assets`, DV01-DV09), the AI Screener, the EDGE algo A1-A7 and the band candles, and of Broker P&L the Custom periods of the main page and more than 1 year (UD126) |
| Broker P&L (EXEC-BROKER-PNL): the page, its files and queries, the Accumulation criteria | released | 2026-12-27 (`5827ebeaf`) | On the beta since 2026-12-05 (`23ab24be`), the admin only. terminal-api and terminal-publisher run its routes and files for both sites (the live site's `c5ddd6a5` lists no `broker_pnl` tab and reads none of them). Moving `live` to a commit that lists the tab shows it to the admin and locked to every other account until a plan holds it (UD123: paid later, a one-day example for free and visitors). The beta's main-page Custom is the lab family `broker_pnl_lab` (never on the live site); a Custom period holds at most 3 months (UD127). **The broker-pnl-worker is the beta's alone** (verified 2026-12-11, ERRORS M656): edge-bff-live has no `BROKER_PNL_WORKER_URL`, so the live site's Broker P&L filters ask terminal-api. Before a worker-backed feature reaches the live site (the Leaderboard tab, the Custom period, or the filters moved to the worker), ask the user whether the live site shares the beta's worker or gets its own (register UD204, the user 2026-12-12: "(A) Biarkan seperti sekarang ... sampai ada fitur ber-worker yang dirilis ke live") |
| Catalog items: 53 indicators, 56 Flow indicators, 20 candle patterns, 55 Screener metrics, 26 presets | released | 2026-11-20 | Every item that existed on 2026-11-17 is released (user decision 2026-11-17) |
| Monitor, Admin | beta only | — | `BETA_ONLY_TABS`. The admin page (Phase 4): its files and data answer 404 on the live site, `/admin` too; on the beta its code step needs `EDGE_MFA_KEY` equal to the live site's, and its Resend code `EDGE_CODE_SECRET` equal to the live site's (`config.shared_key_marks` logs both marks); its actions (disable, plan, sessions, codes) write the shared database, so they act on live accounts |
| A sign-in stays at the page it was shown at (Phase 4; every tab, when the account can open it; the user's "A", 2026-11-22) | released | 2026-11-22 (`ec739a06`) | Before: every sign-in led to the Monitor or the Terminal. With this commit a person signed out at, say, `/backtest` lands on `/backtest` after signing in; `/login` and the account pages lead to the landing page as before |
| Contact support (Phase 4; the user, 2026-11-22: the rail's mailbox on both sites; `support` in `tabs`, a capability domain with no page of its own) | released | 2026-11-22 (`ec739a06`) | Migration `20261122_001` first (expand-only). **At its promotion the live site needs** `TELEGRAM_NOTIFY_URL`, `TELEGRAM_SUPPORT_SECRET` (references to telegram-monitor's, as the beta's) and `EDGE_ADMIN_ORIGIN` (the beta's address) on `edge-bff-live`; without them a message is still kept and emailed, with no Telegram summary and no link. The live site's sender emails the admins; its housekeeping retries the Telegram summaries of both sites. **Until `live` runs this commit, the live site's older sender (`4b35b5ed`) sends the beta's support emails without their images and without Reply-To** (it posts only the sender, the address, the subject and the text, and claims every pending email of the shared outbox), and no site retries a Telegram summary that failed: promote before relying on the emails, and never call the email checked from a beta test. Promoted 2026-11-22 with `TELEGRAM_NOTIFY_URL`, `TELEGRAM_SUPPORT_SECRET` and `EDGE_ADMIN_ORIGIN` set on `edge-bff-live` (RAILWAY_CHANGELOG.md) |
| Privacy and Terms links hidden until their texts exist (both sites); Terminal footer "Charts by TradingView" only | released | 2026-11-20 (`4785d1ef`) | The user's "OK" to both; the links return when `EDGE_PRIVACY_URL` / `EDGE_TERMS_URL` are set |
| The preview stage: an item on the live site for the admin only (EXEC-MU-ACCOUNTS; ERRORS M550, M552; `{"all": true}` holds no preview item, UD28) | released (code) | 2026-11-26 (`c4d95e8a`) | On the beta since 2026-11-23 (`fb4a5c3c`). No item is at preview. Before the first preview item reaches the live site, `live` moves to a commit at or after `fb4a5c3c` (the user's go) |
| The lab Flow indicator's registration point (ERRORS M551, M552) | released (code) | 2026-11-26 (`c4d95e8a`) | On the beta since 2026-11-23 (`fb4a5c3c`); the shared workers run it for both sites. No Flow indicator is lab |
| The seven Pine indicators I54-I60 (EDGE Volatile, Inside Bar, EDGE Price Action BUY and SELL, EDGE KAMA, EDGE Extract, EDGE Divergence; EXEC-PINE-INDICATORS, INDICATOR_BETA_TO_LIVE.md Part B) | released | 2026-11-26 (`c4d95e8a`) | The user 2026-11-26: "Push to main push to live beserta indikator baru", "A" (every paid user). In the Terminal, the Screener and the Backtest; the live public Terminal bundle holds their keys. The AI formula reference (Part B step 6) not done (its own approval) |
| The promotion of 2026-11-26 (146 commits since `ec739a06`): EXEC-PRICE-DISTORTION (badges, effective windows, trade flags; re-check rounds 1-3, ERRORS M559-M568), EXEC-SENSITIVITY-FLAGS, EXEC-TERMINAL-SESSION-TOGGLE, EXEC-EVENTS-STAMP, the Screener quick UI, step 7's payment shell | released | 2026-11-26 (`c4d95e8a`) | Migrations `20261123_001` and `20261125_001` applied before (expand-only). Registration was still open on the live site at the move (`EDGE_PRELAUNCH=false` since the step 9 window of 2026-11-23); closed 2026-11-26 05:53 UTC (`a7f4bd93`, ERRORS M569) |
| VISUAL-STATES (EXEC-VISUAL-STATES, ERRORS M570): the Backtest's and the Screener's focus and selected states follow the Terminal, added rows a stronger green, the Terminal's settings selects and the Backtest condition column no longer cut their choice | released | 2026-11-26 (`450f4b46`) | The user 2026-11-26: "Ok, apply it / Live dan beta". CSS only (3 files) and the design-system skill; no migration, no release-file change; `live` moved from `c4d95e8a` the same day as the beta (RAILWAY_CHANGELOG.md). Registration stays closed (`EDGE_PRELAUNCH=true`). The Admin page's copy of the design system followed on both sites at `53b4fafb` (ERRORS M571; the Admin page is beta only) |
| Sector Analysis (EXEC-SECTOR-ANALYSIS; tab `sector`, `/sector`, `sector-app`; decisions F and J) | released | 2026-12-05 (`c5ddd6a5`) | Promoted with the 181 commits of 2026-12-05 (the user: "Promosikan semua 181 commit: Sector Analysis dan CORPORTE ACTIONS terbuka untuk berbayar"). Paid accounts open it (`sector.view`); free accounts and visitors see the example of the newest day (`sector.example`; `example_smoke.py` OK). Migrations 20261126_001 and _050 applied before; terminal-api's family `sector` and the publisher's files were live already. The fixes of checks 1-3 tested by their authors only (RECHECK.md) |
| Corporate Actions (EXEC-CORP-ACTION; tab `corp_actions`, `/corp_actions`, `corp_actions-app`) | released | 2026-12-05 (`c5ddd6a5`) | The paid plan holds `corp_actions.view` (migration 20261205_050, the user 2026-12-05, replacing UD97 "B" admin only); no example mode: free accounts see the upgrade box, visitors "Sign in to open Corporate Actions" (its example index 404). Migrations 20261130_001/_002/_003/_050 applied before |
| The hover and zoom of eight charts (EXEC-SELECT-HOVER W1-W4, M588; % Above EMA and seven Sector charts), the Radar board (EXEC-RADAR-VIEW, option 10, M582), design-system decisions 12-14 and the "PT" name rule | released | 2026-12-05 (`c5ddd6a5`) | Code only, with the 181 commits |
| Tab switch (`tabs` in the release file), this runbook, `scripts/live_diff.py` | released | 2026-11-20 (`4785d1ef`) | No visible change: every tab stays released |
| The A2 fix (the account's own browser, a reset bound to its browser, the client's part of an address's day; ERRORS M517) | released | 2026-11-21 (`4b35b5ed`) | Migrations `20261120_001` and `_002` applied on dev. Goes live on the user's request. The user chose (2026-11-21) to bring it live together with 3e and 3f, in one promotion, not alone |
| The MFA lock names the way still open (ERRORS M519: with both ways locked, the `/mfa` page no longer offers the authenticator code) | released | 2026-11-21 (`4b35b5ed`) | Additive (`details.use` "code"); no migration. It goes live with A2, 3e and 3f |
| 3e without the example mode (CONTRACT 8b; every tab in the rail, `LockedTabPage`, the Terminal's locks in place) | released | 2026-11-21 (`4b35b5ed`) | **Visible on the live site when `live` moves past it:** a visitor's rail gains Overview, Watchlist and Radar, and every tab but the Terminal shows a sign-in card. The Terminal shows "Broker data · Locked" as the Flow Timeline's head, the Events button with a lock, and IHSG Locked in Statistics, where the F1 stopgap hid them. A test account sees "not in your plan" on the paid tabs. A saved asset the visitor does not hold says Locked; the Broker activity button carries the lock. Not built: the example mode and the Monitor's example (D4) |
| 3f, lab code out of the public bundles (CONTRACT 8 "Lab code", 8b "3f"), with both rounds of its checker | released | 2026-11-21 (`4b35b5ed`) | No visible change from 3f itself: no item or tab may be lab yet (section 3), and every page but the Backtest ships the same files (the image's asset names at `33c84c1f` and `9723caf7` are equal for the Terminal, its lab build, the Screener, the Radar, the Overview and the Watchlist). It also fixes two defects older than 3f that act on the live site once `live` moves: the Screener's catalog copies are kept per the presets held, so the admin and an account without presets never share one (ERRORS M522); a saved screen is checked again under any context but the widest (M526; no deployed site's answer changes) |
| The image builds the Backtest page as CI builds and tests it (ERRORS M525; with 3f, older than it) | released | 2026-11-21 (`4b35b5ed`) | The bundle's files change once: `index-BliQA-_i.js` becomes `index-BoIVVtuS.js` and `load.worker-BVk4JsHs.js` becomes `load.worker-BZlCroBw.js` (CI's image builds of `33c84c1f` and `9723caf7`), the lab build's likewise. The same source; its Terminal modules are now compiled as ES2022 (their class fields), as in the build every page test runs on. Watch the beta's Backtest page after the deploy |
| The example mode (3e, CONTRACT 8b "3e"; ERRORS M527): a visitor and the free plan see each data page as it opens, with one day's data, and a click asks to sign in or to upgrade | released | 2026-11-21 (`4b35b5ed`) | **Promoted 2026-11-21:** `live` at `4b35b5ed`, then `20261121_002` applied (APPLY `f866eeca`); the smoke as a visitor OK, `example_smoke.py` included (RAILWAY_CHANGELOG.md). **The Watchlist (the user, 2026-11-21: "Untuk table watchlist nggak apa-apa pakai data latest saja", "Benar opsi B"):** like the Overview, it needs no capture: edge-bff cuts the live publication to today's LQ45 (as overview-meta publishes it) with the four default indicators (ERRORS M527); the stored rows of 30 October (the wrong list) were deleted on dev (job `724dc7c4`). **Apply order:** (1) before the promotion, `20261121_001` (the table `edge_bff.example_files`; nothing reads it yet) is applied on dev and the capture job (`verification/edge_multiuser/example_mode/capture_job.py`) writes the stored examples' files (the Radar, the Backtest, the Screener); (2) `live` moves to the commit that serves them: an account on the free plan sees the examples at once (it holds the flags since 20261117_003; in the pre-launch mode only a test account on it signs in), a visitor still the locked pages; (3) once the live site runs that commit, `20261121_002` (the guest plan's five example flags) is applied: a visitor sees the examples on its next request; (4) the smoke as a visitor: `http_smoke.py`'s `examples` entry shows every tab's index 200 and every file 200 (the tabs of `app/examples.py`; before (3) they answer 403); `/overview` opens on the latest market date under its note, a filter works, 5D or another time control opens the sign-in box, the page reads only `/api/v1/examples/overview/...` (the one example read through terminal-api for the visitor); `/watchlist` opens on the LQ45 list of the latest price date under its note (the prices' and the broker data's dates in its pills), a click opens the sign-in box, the page reads only `/api/v1/examples/watchlist/...` (read through terminal-api for the visitor, as the Overview's); `/radar` opens the example under its note, the page reads only `/api/v1/examples/radar/...`, a click opens the sign-in box; `/backtest` opens on the stored run (its results view), reading only `/api/v1/examples/backtest/...`; `/screener` opens on the preset Golden Cross with its results, reading only `/api/v1/examples/screener/...` (the example-mode checker, ERRORS M527: the Overview and the Watchlist were missing here). The Backtest's example is the stored run of the page's default setup: a commit that changes that setup fails the page suite (`backtest/tests/example.test.ts`) until the example is captured again (`verification/edge_multiuser/example_mode`: backtest_catalog_job.py, backtest_request.ts, capture_job.py with capture_backtest.json), so `live` never moves to a commit whose page would refuse its own example. The Market Overview's and the Watchlist's examples need no capture: each is the live publication's opening view on its newest day, trimmed by edge-bff, and their terminal-api reads count against the visitor's own Terminal quota (the guest owner, per visitor) once per publication and process. The beta shows no example (the admin holds every tab). **Rollback:** a forward migration with `20261121_002`'s rollback block (the visitor's locked pages again); the table stays (expand-only) |
| The round of 2026-11-22: Phase 4 (beta only), group A, the lab gaps, fix round 1 of the test-out, ERRORS M539 and M547, the Terminal drag rounds of another session (M538) | released | 2026-11-22 (`ec739a06`) | The user's go for the beta deploy and the promotion (RAILWAY_CHANGELOG.md 2026-11-22). The shared workers changed for both sites at the beta deploy: a refusal to a restricted principal names no item outside its allow, a deep request answers 422, both engine versions changed (saved screens re-reviewed once). Fix round 1's fixes are tested out by another agent only in step 8 (EXEC UD23). |
| The Screener worker: its catalog carries the admin mark (ERRORS M520), the admin-only Flow versions are refused before their parameters are read (M521), and a deeply nested request is answered 422 again, not 500 (M524) | released | 2026-11-21 (`4b35b5ed` on `main`: screener-worker `4f68955c`, a shared service) | The live Screener then lists FL18, FL19, FL20, FL23, FL44, FL45 and the preset `follow` to nobody, the admin included (nobody holds the point-in-time right on live). That is the intended rule. The Screener engine version changes once per deploy that carries these. Tell the user before `main` moves |
| Tab states and the rights change of EXEC-SYNC-15DES (the user 2026-12-15: Backtest "Fully gone" but for the admin; Leaderboard "follow my table"; Overview and Sector a cover) | on the beta since 2026-12-16 (`6418e32b`), not promoted | — | A tab is open, an example, locked (rail entry and lock page) or absent by the first of `<tab>.view`, `.example`, `.teaser` a principal holds (`app/principal.py` `tab_state`, `static/edge-client.js` `Edge.tabState`). **Order at the promotion:** `20261215_051` (expand-only: the teaser flags and rows; the older live code ignores them) and `20261215_055` (expand-only: the flag `terminal.multichart` and the limit `terminal.charts_max`, 4 for every plan of accounts; the older live code ignores them; since SY6 the public Terminal shows several charts by these two keys, so an account sees multi-chart from the promotion on, a visitor a locked button) before the beta's deploy; `20261215_052` (removes every `backtest.*` row of a plan without `*`; a rights change, not a schema change) only at the promotion of `live`, in the same window: applied earlier, a Paid account on the older live code loses its Backtest before the user's go; applied later, the new shell still shows the Backtest. Its rollback block gives the rows back. `20261215_053` (the default plan gains the data set `intraday`; ERRORS M771) in the same window, after terminal-api runs the commit that cuts intraday bars (terminal-api serves both sites and is uploaded with the CLI from that commit, `git archive <commit> apps/terminal-api`, with the user's confirmation; a push of `main` does not deploy it: `.railway/railway.ts` gives it no GitHub source; corrected 2026-12-16, ERRORS M779); before that the bars stay locked, nothing breaks. The shared test database leaves 052 and 053 out (`tests/conftest.py` `RIGHTS_CHANGES`). **`20261215_054` is held:** it opens broker data to the visitor and the default plan and is NOT part of this promotion (the user: "Sampai saya kasih go nanti"); it is applied only on the user's own go |
