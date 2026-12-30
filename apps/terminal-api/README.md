# terminal-api

Subscriber API of the financial terminal (EXEC-TERMINAL-API): a ticker's manifest, short-lived presigned URLs for the
pre-published files in the private bucket `terminal-display`, and bounded history from PostgreSQL, each logged and
counted against the caller's quotas (`terminal.quota`). Design: `verification/terminal_api/DESIGN.md`; endpoints and
limits: `verification/terminal_api/FRONTEND_HANDOFF.md`; service accounts and the pool: `app/main.py` docstring
(EXEC-MU-RUNTIME Phase 1b).

Railway service `terminal-api` (`ba235c68-d3f5-400c-9bb3-a774b9c47a32`), healthcheck `/ready`. It is not
GitHub-connected: a new build is uploaded with the CLI (`git archive <commit> apps/terminal-api`, as in
`RAILWAY_CHANGELOG.md`), and a deployment is claimed only at `SUCCESS`.

## Callers

| Caller | Credential | Where it is accepted |
|---|---|---|
| EDGE (edge-bff's Terminal gateway) | `X-Terminal-Proxy-Key` = `TERMINAL_PROXY_KEY`; acts as the one account `TERMINAL_PROXY_SUBSCRIBER` | only on the private host (below) |
| backtest-worker, screener-worker, broker-pnl-worker, screener-table | `X-Terminal-Proxy-Key` = their own `TERMINAL_SERVICE_KEY_<NAME>` (`TERMINAL_SERVICE_KEY_BACKTEST_WORKER`, `TERMINAL_SERVICE_KEY_SCREENER_WORKER`, `TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER`, `TERMINAL_SERVICE_KEY_SCREENER_TABLE`; their service account, rows of migrations `20261028_100` and `20261206_100`) | only on the private host |
| administrator | `X-Terminal-Admin-Key` = `TERMINAL_ADMIN_KEY` (`/admin/...`) | only on the private host, in both modes |
| a person signing in directly | cookie `terminal_session` from `POST /auth/sign-in` | only while a browser origin is configured |

A service account reads published files only, counted per clock hour against the service ceilings (`terminal.usage_hour`,
`service_grants_per_hour` 20,000, `service_files_per_hour` 100,000, `service_megabytes_per_hour` 100,000; a service's own
value: `terminal.quota_override`). Cross-sectional files (`POST /xsection`) go only to the services `app/main.py`
`XSECTION_SERVICES` names (screener-worker, broker-pnl-worker, screener-table), a page family's files (`GET`/`POST /<family>`) only to
those `PAGE_FILE_SERVICES` names for it (`broker_pnl`, `leaderboard`: broker-pnl-worker and screener-table; `radar`, `sector`: screener-table; EXEC-BROKER-PNL UD132, UD943), and a page's queries
(`/broker_pnl/aggregate`, `/broker_pnl/custom`) to no service: anything else is 403 `gateway_only` naming the key to use
and where a service is admitted. An account that is missing or inactive is 401 `service_account_inactive` naming the
migration of its row (`app/config.py` `SERVICE_ACCOUNT_MIGRATIONS`).

Every service already calls `http://terminal-api.railway.internal:8080` (edge-bff `EDGE_TERMINAL_URL`, the workers'
`TERMINAL_URL`). Scripts that use the admin key (`scripts/terminal_subscriber.py`, `verification/terminal_api/validate.py`,
`verification/terminal_api/quota_live.py`) must run on the private network (orc-test-runner or a job): over the
public URL they are refused (C1 M3, ERRORS M477).

## Private-only mode (EXEC-MU-ACCOUNTS Phase 0, ERRORS M470)

User decision 2026-11-16: "Terminal API publik (hapus)" — the public domain is removed, after a read-only check that
no direct sign-in was used within 30 days (job `a97135cc`; ERRORS M470).

- **Private-only** is the state with `TERMINAL_ALLOWED_ORIGINS` and `RAILWAY_PUBLIC_DOMAIN` both unset
  (`app/config.py` `Settings.private_only`). The service then starts (an older build refused to start without an
  origin), adds no CORS middleware, and refuses before any database read:
  - the direct sign-in `POST /auth/sign-in`, with or without a key;
  - every API route called without `X-Terminal-Proxy-Key` (with a session cookie or nothing; `/health` and `/ready`
    are not API routes);
  - a browser write on a cookie route.

  The refusal is 403 `direct_access_closed`, and its message names the fix: open the Terminal in EDGE (`/terminal`),
  or, for a service, call `http://terminal-api.railway.internal:8080` with its key in `X-Terminal-Proxy-Key`. The
  gateway key, the service keys and the admin key keep working.
- With an origin configured (today: `TERMINAL_ALLOWED_ORIGINS=https://terminal-api-dev.up.railway.app`) the direct
  sign-in works as before.

## Private host rule for every key (M470, C1 M3 and L2 in M477; both modes)

Every key, the EDGE gateway key, a service key and the admin key, counts only on a request addressed to the private
host and that carries none of the headers Railway's public edge adds (`x-forwarded-for`, `x-forwarded-host`,
`x-real-ip`, `forwarded`, `x-railway-edge`). The check runs before any key is judged (`app/main.py`
`private_only_keys`, called from `identify` and from the admin dependency).

- The Host must be exactly `terminal-api.railway.internal` with an optional `:digits` port, in any letter case.
  Userinfo, a path, a query, a fragment, brackets, a trailing dot or a bad port are refused.
- Off the private host the answer is one generic 403 `gateway_host_not_allowed`, the same for a valid, a wrong or an
  absent key. It names neither the private host nor a variable ("This address does not accept keyed requests. Fix:
  call terminal-api from inside its own network, ..."). The reason and the kind of credential go to the server log,
  never the key.
- On the private host a wrong key is 401 `proxy_key_rejected`, as before.
- The host list is fixed in code (`config.py` `PRIVATE_HOST`); a public `*.up.railway.app` name, an upper-case name
  or a port in it stops the start.

Consequence: a local verification tool that calls the public domain with any key (as the tools behind the gateway's
public-address access rows up to 2026-11-01 did) is refused; run such checks on the private network (orc-test-runner
or a job).

## EDGE owners and their plans (EXEC-MU-ACCOUNTS Phase 3c, T2)

CONTRACT.md section 8b "3c in detail"; code `app/entitlements.py` (the headers), `app/cut.py` (the cut), `app/main.py`
(`ROUTE_ACCESS`, `limits_of`, the gate functions); tests `tests/test_phase3c.py`; migration
`database/migrations/20261118_100_terminal_owner_subscriber.sql`, which must be applied before this build is deployed
(`/ready` reads its two columns).

**Headers.** Only beside the gateway key, edge-bff names the owner and its plan:

- `x-terminal-proxy-owner`: the principal's owner key, `^[A-Za-z0-9._:@-]{1,128}$` (Orc's owner rule).
- `x-terminal-capabilities`: compact ASCII JSON, at most 8 KiB, exactly these keys:
  `{"v":1,"version":"db-0123456789ab","admin":false,"tickers":["BBCA"],"datasets":["price"],"history_days":730,"quota":{"files_per_hour":300}}`.
  - `tickers` and `datasets` are `"*"` or lists without repeats. A dataset id is `price`, `broker`, `events`, `yield` or
    `trade_flow` (the `/bundle` datasets, `BUNDLE_DATASET`), `intraday`, `reference` or `assets` (the asset shelf, below). An id of the right form that this build does
    not know is left out and logged (`owner_datasets_ignored`), never a refusal of the call (re-check R2-5): an
    edge-bff one dataset ahead keeps working. Order rule: add a dataset on terminal-api first, remove it on edge-bff
    first.
  - `history_days` is `null` or 0-36600; 0 serves no row dated up to the data's last date (the value edge-bff sends for
    a plan whose limit reads as 0; re-check R1-22).
  - `quota` holds only `files_per_hour`, `tickers_per_hour`, `tickers_per_day`, `megabytes_per_day` and
    `history_per_hour`, each 1-10^9.
  - `"admin": true` (the principal holds `*`) goes only with `"tickers":"*","datasets":"*","history_days":null,"quota":{}`.
- Neither header: the gateway's one account, exactly as before (deploy step 2).
- One header without the other, a header that breaks a rule, or either header with a service key or a session: 400
  (`invalid_owner_headers` with `field`, or `owner_not_allowed`). The message names the rule, the fix and a right example.
- Every answer to an owner call that terminal-api has identified carries `x-terminal-capabilities-applied: 1 <version>`
  (the header it applied; re-check R2-4). The refusals made before the caller is known (a key or host rule, the owner
  header rules: `proxy_key_rejected`, `gateway_host_not_allowed`, `invalid_owner_headers`) cannot carry it. edge-bff
  requires it only of an answer that carries data (a 2xx) for a capped principal, so a terminal-api from before this
  phase, which ignores the headers, never serves a capped plan in full, and a refusal keeps its own code in edge-bff's
  log (3c check C3-1).

**Owner rows.**
- Each owner has its own `terminal.subscriber` row (kind `owner`, `edge_owner_key`), made on first use
  (`store.owner_account`: INSERT ... ON CONFLICT DO NOTHING, then a read; eight concurrent first calls made one row on
  PostgreSQL 16).
- The caller's credential is `('gateway', owner)`: the account cache, the usage, the lock and the audit rows are the
  owner's. Each audit row carries the header's `version` (`terminal.access_log.version`).
- Both the gateway's account and the owner's row must be active; the administrator can turn one owner off on its row.
- So the gateway's own account (`TERMINAL_PROXY_SUBSCRIBER`; the record says "through 2027-10-25") is one point every
  EDGE call depends on. `/ready` reports it as `gateway_account` {`state`: ok, expiring (within 30 days), expired,
  inactive or missing, `days_left`} and logs `gateway_account_<state>` unless ok; it never makes the service unready
  (re-check R1-4). Owner rows are made with an end of 2100-01-01 (`store.OWNER_EXPIRES`) and never end on their own.

**Quotas (decision D6).**
- `admin: true`: the gateway subscriber's own limits. Its `terminal.quota_override` rows (today's 1e9) are read from
  the gateway's row, never copied; the usage is counted on the owner's own row.
- Any other owner: the `terminal.quota` defaults (no override of any row), overlaid by the header's `quota`. A key left
  out keeps its default, never "unlimited".
- A refusal is 429 `quota_exceeded` with `quota` (the name), `limit`, `window` and `retry_after_s`, and the same wait in
  `Retry-After` (re-check R1-1, R1-26): the seconds until the rolling window lets enough of the account's use go for the
  refused request to fit (`store.frees_in`, read only on a refusal), at most the window's length. edge-bff relays it as
  429 `LIMIT_REACHED` with `details.limit` `terminal.<quota>`. The service ceilings and the sign-in throttle send
  `Retry-After` too.

**Every data route** (main.py `ROUTE_ACCESS`; a test fails on a route without an entry). For an owner whose plan is not
`*` a refusal is 403 `capability_required` with `capability` (`terminal.tickers`, `terminal.dataset:<id>` or
`terminal.history_days`):

- `/bundle`: a ticker outside `tickers` is refused. A dataset outside `datasets` answers
  `{"locked": true, "capability": "terminal.dataset:<id>"}` (no url, sha or rows); the asked intraday timeframe likewise
  (`intraday`).
- `/files`, `/history/price|broker`, `/manifest/{t}`: the ticker and the dataset.
- `/bundle` with `"algo": true` (FUTURE_PLAN EDGE-ALGO-FLOW, the lab Terminal): `datasets.algo` = `{rule, through, from,
  status, files: [{part: recent|older, url, sha256, bytes, rows}]}` from the manifest's `algo` (terminal-publisher
  `edge_algo.py`), counted with the bundle; a ticker without them answers no file. Lab: only a caller whose plan is not
  limited (no owner header, or an owner holding `*`) gets them; any other gets `{locked, capability terminal.edge_algo,
  reason}` and no file (`main.py` `ALGO_LOCK`). `algo` must be a JSON boolean.
- `/bundle` with `"derivatives": "1h"` (EXEC-ASSET-DERIVATIVES; `1D` or an intraday timeframe, also with `"datasets": []`): `datasets.derivatives` = `{timeframe, contract, venue, spot, through,
  files}` from the manifest's `derivatives` (asset-publisher `derivatives.py`); a coin without a contract answers no file. Lab: the unlimited caller only, any other gets `{locked, capability
  terminal.derivatives, reason}` (`DERIVATIVES_LOCK`). Every `/bundle` of a coin with one says `perpetual: {contract, venue, spot}`. `"derivatives": "board"` (EXEC-INDICATOR-BOARD) answers
  the coin's one short file for the Indicators tab (asset-publisher `board.py`), under the same lock.
- `/bundle` with `"since": "2020-01-01"` (and `"until"`; an asset's intraday timeframe and its contract, EXEC-AI-TRADER 2026-12-30): every published part that holds a moment of those days, the
  older ones too (manifest `older`), and `derivatives.begins`, the first candle each column is known of. Without it the answer is a chart's. `/manifest/{ticker}` of a coin with a contract says `past`:
  `{timeframe: {from, begins}}`, the first candle that price and contract are both published of.
- `/bundle` with `"references": ["tickers", ...]` (UD601 step 1, 2026-12-24, ERRORS M1081; at most 8 names) also answers
  `references: {name: <the answer of GET /reference/name> | {"unavailable": true}}`: the lists an opening page reads
  beside its ticker, granted in the same transaction (one lock, one count, one audit row of their own under `REF`). A
  name that cannot be answered never refuses the bundle; `GET /reference/name` says why. Without the field the answer is
  as before.
- A grant whose steps take 500 ms or more is logged as `grant_slow` with the milliseconds of each step (connection,
  lock, account, limits, usage, audit, commit; `main.py` `Steps`), a failed one with its class.
- `/reference/{name}` (re-check R2-32, `app/refcut.py`; decision 1 of 2026-11-19, track guest: "user tetap bisa search
  ticker"): with the dataset `reference` the published file, as before. Without it the plan's own copy, built from the
  published file server-side, read from each file's own columns: a file keyed by `ticker` that only names its
  instruments (every other column text or null, none named `<dataset>_...` after a dataset served here, none of 64-hex
  digests: `names_only`) keeps every row, which is the ticker list today (every owner edge-bff forwards holds
  `terminal.view`, the guest too); any other file with a `ticker` column (the logos' image index, the bonds' data dates)
  keeps the rows of the plan's tickers; the broker list keeps every row with the dataset `broker` and none without it;
  any other file (the stock lists) has no rows. It is answered in the shape of a cut, `{"url":
  "/api/terminal/v1/reference/<name>/cut?sha256=<hex>", "expires_in_seconds": 0, "sha256", "bytes", "rows"}`, and `GET
  /reference/{name}/cut` serves the bytes, counted as one file with one audit row (`object_key`
  `refcut/<name>/<sha256>`). A file that cannot be filtered is 503 `reference_unavailable`, never served whole. The
  free plan searches every ticker and opens BBCA.
- **Visitors of the guest plan** (track guest, migration `20261119_170`): every visitor reaches terminal-api under one
  owner (edge-bff's guest owner, `edge-guest`), and edge-bff adds `x-terminal-client`, the visitor's opaque key (32 hex,
  an HMAC edge-bff makes of the client address; never the address). Beside both owner headers of an owner that does not
  hold `*`, it makes the owner's quotas count per visitor: the usage, the lock of the quota check and the audit rows
  (`terminal.access_log.client_key`, read through the partial index `access_log_client_at`). Without it the owner's row
  is counted as a whole (stricter, never wider). Anywhere else (no owner headers, an admin owner, a service key, a
  cookie, a value that is not 32 lower-case hex) it is 400 with the header named.
- `/xsection`: the gateway key is refused with an owner header, whatever the plan; only the keys of the services
  `XSECTION_SERVICES` names (screener-worker, broker-pnl-worker, screener-table) read it.
- `/state`: no data file, no refusal; `xsection` is null for such an owner, and `refs` is null without `reference`.
  `intraday` (EXEC-MULTI-TIMEFRAME F1: per published `intraday-{tf}` cross-sectional file `{through, bars_per_year}`,
  `bucket.py` `intraday_index`) is null wherever `/bundle` locks the owner's intraday bars: without the dataset
  `intraday`, or with a history limit.
- `/logo/{t}`: an image, not data, so no filter here (edge-bff refuses another ticker's logo first, and a plan without the
  dataset `reference` is given the logo list of its own tickers only).
- The page routes (`/radar`, `/overview`, `/watchlist`, `/sector`): the headers are accepted for the per-owner audit and quota, with
  no new refusal (edge-bff gates those tabs itself). edge-bff keeps a page file it relayed in a process cache by sha256
  (`apps/edge-bff/app/pages.py`), so a file is granted, counted and audited here for the first owner that reads it in an
  edge-bff process, not for every reader (re-check R1-5, R1-31).
- The Broker P&L queries (`POST /broker_pnl/aggregate`, `POST /broker_pnl/custom`; EXEC-BROKER-PNL,
  `app/broker_pnl.py`, ROUTE_ACCESS `page-query`): the EDGE gateway key only, no data file, no audit row; edge-bff gates
  the owner (`broker_pnl.view`, `broker_pnl_lab.custom`). Each runs a database function on the derived tables of
  migration `20261206_001` (never Feature 05 for the aggregate) under its own limits: an in-process cache per refresh
  (`as_of`, `calculated_at`) and request, a gate of queries at once (aggregate 4 with 16 waiting at most 5 s; Custom 1 with
  2 waiting at most 10 s; then 429 `busy` with the wait) and a statement timeout (15 s; 60 s; 504 `broker_pnl_too_slow`).
  Custom runs with work_mem 64 MB, at most 63 sessions, the 3M preset's (UD127; 400 `custom_range_too_long` with the earliest `from` that fits);
  its rows are JSON written by PostgreSQL and streamed, and an answer past `MAX_CUSTOM_BYTES` (120 MB) is stopped and
  refused with 400 `custom_range_too_large` (this service serves the live site too). An owner call gets
  `x-terminal-capabilities-applied` as every owner route. The shapes: `verification/broker_pnl/CONTRACT.md` section 5.1.

**History cap and the cut (decision D2 = A).** With `history_days` N and a dataset's manifest `data_through` D (its date
part), the window is the rows dated strictly after D − N days, with no upper bound. Example: N = 730, D = 2026-11-17:
D − 730 = 2024-11-17 is not served and 2024-11-18 is the first date served; 2024-11-18 .. 2026-11-17 are 730 calendar
days.

- `/bundle` answers each dated dataset (price, broker, events, yield, trade_flow) with one file entry, whatever `packs` says:
  `{"year": null, "pack": "cut", "url": "/api/terminal/v1/cut/<TICKER>/<dataset>?sha256=<hex>", "sha256", "bytes",
  "rows"}`, and `cut: {history_days, after}` on the dataset. The url is relative: edge-bff relays it. `/bundle` builds
  the cuts after checking the ticker quotas, but logs no audit row for them.
- `GET /cut/{ticker}/{dataset}?sha256=<hex>` serves the cut's gzip bytes as they are (`application/gzip`, no
  `Content-Encoding`, with `ETag` and `X-Terminal-Cut-Sha256`). N comes from the header only. It is counted as one file
  of its bytes with one audit row (`object_key` `cut/<T>/<dataset>/<N>/<sha256>`). A stale `sha256` gets the current
  cut; the page's check then asks a new `/bundle`.
- The cut (`app/cut.py`) reads the dataset's manifest files whose `last` is after the window start (a dataset that lists
  no file but a pack reads the pack) and checks each against its manifest sha256. It keeps the readers' shape:
  `columns` (their union; a column an older file lacks is null) with one array per column, the newest file's other
  fields, `dataset` `<name>-cut`, `year` null and `cut` {history_days, after, through}. Broker `gap` rows and the events
  `basis` block are cut by their own dates.
- Bytes: gzip level 9 with mtime 0, so the sha256 is fixed per (data, N). Built cuts are cached in memory per (ticker,
  dataset, N, data_through, source sha256s), at most 64 MB.
- A file that cannot be cut correctly (a list without a date rule, unequal columns, bytes unlike the manifest) is never
  served whole: `/bundle` answers it `{locked, capability terminal.history_days, reason}` and `/cut` 503
  `cut_unavailable`.
- Intraday bars are cut by the same window (EXEC-SYNC-15DES, 2026-12-15): under a cap `/bundle` answers the asked
  timeframe as one cut (`intraday.files` one entry, `part` and `pack` "cut", `GET /cut/<TICKER>/intraday?sha256=<hex>&timeframe=<tf>`)
  with the cut's own `first`, `last`, `rows` and `cut {history_days, after}`. The window counts back from the day of the
  series' last bar; a bar's day is read on the exchange's clock (the series' `utc_offset_seconds`). A series whose
  manifest entry names no clock or no last bar, or whose file is not the one announced, is locked with
  `terminal.history_days` and its reason, never served whole. `/state` `intraday` (the cross-sectional files) stays
  null for a capped owner.
- `/files` grants only files that lie entirely after the window start (manifest `first`); a pack, an older yearly file
  or the events `all` file is refused. `/history` is refused for a range that starts on or before the window start. The
  manifest lists only the files `/files` would grant.

## The asset shelf (EXEC-CRYPTO-PAGES T2, the user's go 2026-12-25)

- **A grant's commit does not wait for the database's disk** (ERRORS M1172, UD717; `app/store.py` `tx(records=True)`: `SET LOCAL synchronous_commit = off`
  in the transactions that write only the records of a grant or of `/history`: the audit row, a service's counted hour). Every other session sees the
  rows at once, so a quota counts them; a crash of PostgreSQL may lose those of its last 0.6 s. Sign-ins, sessions, passwords and the
  administrator's changes wait as before. The six-hourly tidying of old rows runs on a thread of its own.
- **Which publication is current is read in the background** (ERRORS M1170; `app/bucket.py` `keep`, started by `create_app` for every
  shelf): each shelf's `state.json` once at the start and then every 60 s, so no request waits for the bucket's region to learn it. A
  request reads it itself only when nothing was read yet or the thread missed three rounds. A failed read keeps the publication held and
  is tried again after 5 s (`state_read_failed`).
- **A publication's manifests are read ahead** (ERRORS M1173, UD718; `app/bucket.py` `read_ahead`, from the same thread): after the start and
  after each new publication the shelf's manifests are listed and read, six at a time, the ones asked for lately first; one whose ETag is
  the one held is not read again. A request reads a manifest itself only when it is not here yet. Held as bytes, a few MB per process. One
  line `manifests_ahead` per round (read, kept, failed, seconds); a listing that fails is `manifests_ahead_failed` and is tried again at the next
  round. The bucket's key must be allowed to list the bucket.
- **A read the bucket cancels in passing** (ERRORS M1160) is asked again within the request (`app/bucket.py` `retried`: 0.25, 0.75 and
  1.5 s, none past 6 s; the log line `bucket_retry` names the code and the HTTP status). What is asked again is one rule in three
  services (`scripts/tests/test_bucket_rule.py`). A missing object is absent at once; a read that still fails is a 503, never "no such
  stock".

An instrument that is not an IDX security (a coin first) is named `CLASS:CODE`, for example `CRYPTO:BTC`: the rule
`^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$` of `apps/edge-bff/catalog/instrument_codes.json`, held equal here by
`tests/test_asset_shelf.py`. Its files are written by `apps/asset-publisher` under the prefix `assets/v1` of the same
bucket, with a `state.json`, manifests (`manifest/CLASS/CODE.json`), reference files and logos of their own, in the stock
shelf's form. `app/bucket.py` `Bucket` reads one shelf (`prefix`); `create_app` makes a second one for `assets/v1` on the
first one's client. The code's form decides the shelf (`main.py` `shelf`); no list of classes is kept.

- **Who.** A caller whose plan holds the data set `assets` (`terminal.dataset:assets`, lab on EDGE) and the ticker.
  Without it: 403 with `capability` `terminal.dataset:assets`. A caller without a plan (no owner header, or `*`) reads it.
- **`POST /bundle`** with `"ticker": "CRYPTO:BTC"` answers in a stock's shape: `kind` `asset`, `instrument` as the
  manifest writes it, `datasets.price` (yearly files), no files for `broker`, `events` and `yield`, and for a `timeframe`
  its `archive` and `current` parts with `utc_offset_seconds` 0 and the calendar's `bars_per_year`. The parts before
  `archive` (the manifest's `older`) are not answered yet.
- **`GET /manifest/CRYPTO:BTC`, `GET /logo/CRYPTO:BTC`, `GET /cut/CRYPTO:BTC/...`** take the code. `POST /files` and
  `/history` stay with IDX codes (yearly files by name and PostgreSQL).
- **`GET /reference/assets`** is the asset list and **`GET /reference/asset_logos`** the assets' logo list (the shelf's
  own names are `assets` and `logos`; `logos` here stays the stock shelf's). Both need `assets`; beside a ticker's files
  (`references`) a caller without it gets `{"unavailable": true}`. A plan without `reference` cannot read them cut to its
  tickers yet (no rule in `refcut.py`): 503, never the whole list.
- **The audit row** names the asset by its code: `terminal.access_log.ticker` takes both rules since migration
  `20261225_030`, which is applied before this build serves an asset.

## Tests

`pip install -r requirements-dev.txt`, then `python -m pytest tests` (141 passed and 2 skipped on 2026-11-18, Phase 3c;
with `TERMINAL_TEST_POSTGRES_URL` set to a server holding the terminal migrations through 20261118_100, 143 passed).
The two modes and the host rule: `tests/test_private_only.py`. The owner headers, quotas, route gates and the cut:
`tests/test_phase3c.py`. `scripts/measure_grant_transactions.py` calls the app on the private host as edge-bff does.
