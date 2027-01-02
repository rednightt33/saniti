# asset-publisher: the display files of the asset door (EXEC-CRYPTO-PAGES T1)

Writes the files a page reads for an asset of the asset door (crypto first): daily candles, intraday candles in parts, a
manifest, the list of assets and their logos. It reads Postgres-Assets with a read-only login and writes under
`assets/v1/` of the display bucket (`terminal-display`, where the stock files are under `v1/`; UD705, the user 2026-12-24),
in the form of the stock files. Every key this job names is made in one place, which keeps it under `assets/v1/`
(`publisher.py` `Store.key`): that code, and its test, are what keeps the job off the stock files. The modes, the objects and the parts are described at the top of
`publisher.py`.

- **What starts it.** A Railway cron, every hour at :35. A run does nothing while a loader runs (the loader's session
  lock) or when `asset_load_log` has no row newer than the last publication and the catalog did not change. After the
  daily price cron it publishes that day: about 4,300 candles read and 7 files written for a coin with every timeframe.
- **A day's run reads little.** A changed part is its published file up to the first changed candle plus the database's
  candles from there on, counted against the database; a difference reads the whole part.
- **Nothing breaks when it stops.** Files are named by their content and a manifest is written after its files; a run
  that stops leaves at most unnamed files, which `cleanup` deletes. The next run does the work again.
- **The code of an asset** is `asset_catalog.asset_id`, `CLASS:CODE` (`apps/edge-bff/catalog/instrument_codes.json`,
  migration 006). An asset outside the rule, or with a calendar other than `24/7 UTC`, is left out and named in
  `state.json` `left_out` and the log.
- **A coin's perpetual contract** (EXEC-ASSET-DERIVATIVES, 2026-12-27; `derivatives.py`): one file per timeframe and part beside its candles, and one of every day, summed from the 5-minute
  tables; whole UTC days only (the days since are in Redis-Assets). A run reads again only the parts the logged spans touch (UD966). A run writes them when a day more is stored or `asset_derivative_log` names newly loaded rows (an active contract with a loaded
  5-minute history), and reads again from the first of those and always the last two published days. `verify` compares them too. The manifest names them under `derivatives`.
  Form 3 adds the volume on futures and on spot in USDT (`fv`, `sv`), what is left at a loss of the longs and shorts opened in 3 days with their mean entry (`tl`, `ts`, `el`, `es`: `trapped`), and who opened and who closed (`xl`, `xs`, `yl`, `ys`: longs and shorts opened, longs and shorts closed, coins), read per 5 minutes from the change of open interest and the side in a hurry; the
  page reads its live candles by the same rules (`positions` and `trapped` in `apps/edge-bff/terminal/src/data/derivatives.ts`). A new form writes every coin's files again, once.
  A sum with a part missing is empty (ERRORS M1521): after the last of Binance's files read, a 5 minutes that is not there is a hole when the coin traded in 99.8 % of those of the week before
  (`wants_all`), else a moment nobody traded in; `every` in the file says which to the page. `paid.h` is how many hours a settled rate covers.
- **The short file of such a coin** (EXEC-INDICATOR-BOARD, 2026-12-29; `board.py`): one file, `deriv/{CLASS}/{CODE}/board-all`, with the newest candles and contract rows of 5m, 15m, 1h, 4h and 1D (400 of each and a
  day more; of 5 minutes 3 days and 2 candles), about 0.26 MB, for the table of the Strategy Monitor's Indicators tab. Its rows are those of the files beside it, taken as they are written, so it costs the database
  the coin's own newest candles alone. Written with the contract's files, and again when only the coin's candles changed; `verify` compares it. A new `board.FORMAT` writes every coin's again, once.
- **What a page reads of the market** is in every manifest's `instrument`, from data (EXEC-CRYPTO-PAGES D7): `market`
  (`name`, the class as `asset_class.class_name` writes it; `timezone`, `utc_offset_seconds`, `days_per_year` and
  `days_per_week`, the calendar's own facts, `CALENDARS`), `quote`, `symbol` (the unit of the volume) and `benchmark`
  (`ticker`, `symbol`, `name`, `pair` of `asset_class.benchmark_asset_id`; null for the benchmark itself, for a class
  without one and while that asset is not published). `pair` is the pair as its exchange names it (`UNIUSDT`; what a page calls
  the instrument, UD714), `pairs[].symbol` the source's name with the exchange (`BINANCE:UNIUSDT`), and `price_decimals` the
  decimals the source writes the price with (null: none given). The asset list holds both. A change of any of them rewrites the manifests only.
- **Logos** come from the sources of the asset's class in order (CoinMarketCap, then TradingView for crypto);
  `logo_first.json` names the assets that try another source first, each with the user's decision. The index
  (`ref/logos.json.gz`) holds a row per published asset with a logo and names in `without` the ones asked for with none
  found. A run asks only for what the index has no answer for (a new coin, the rest of the list after a trial of a few
  assets), and for every logo once the index is older than 7 days; a run for a few assets keeps the others' rows
  (ERRORS M1131).

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Postgres-Assets as `asset_publish_login` (role `asset_reader`; made by the loader's step `prepare` from `ASSET_PUBLISH_PASSWORD`) |
| `ASSET_BUCKET_NAME`, `_ENDPOINT`, `_REGION`, `_ACCESS_KEY_ID`, `_SECRET_ACCESS_KEY` | the display bucket `terminal-display` (references to its variables) |
| `ASSET_PUBLISH_MODE` | `daily` (default), `backfill`, `logos`, `verify`, `cleanup`, `neighbours` (lists the bucket, read-only: what is beside `assets/`); several in order with commas |
| `ASSET_PUBLISH_ONLY` | optional, a comma list of asset codes: a trial with those assets only |
| `ASSET_OLDER_TIMEFRAMES` | the timeframes whose parts before the two newest are published (default `30m,1h,4h`; 15m and 5m: step T4), of the candles and, since 2026-12-30, of a coin's contract (manifest `derivatives.older`) |
| `ASSET_CONTRACT_OLDER_TIMEFRAMES` | those published so beside them for a coin with a perpetual contract alone, candles and contract (default none; on dev `15m,5m` since 2027-01-02). No chart asks for them: a test on the past and a count of an AI trader's rule do (`/bundle` `since`, EXEC-AI-TRADER). Without it their past begins at a turn of the calendar, two parts back, and loses a quarter (15m) or a month (5m) each time one turns (ERRORS M2068) |
| `ASSET_BUCKET_THREADS` (16), `ASSET_DELETE_AFTER_SECONDS` (600) | only to change the default |

What a run reads stays in Postgres-Assets' memory as file cache, which Railway bills (the night's run of 1.9 million rows left 1.8 GB for an hour and more on 2026-12-28: the loader's own
drop is refused while this job holds its lock). So a run that published drops it itself, right after the publication and before the wait for the replaced files (`drop_cache`, UD975:
`evict_file_cache()`, which asset migration 014 lets the role `asset_reader` call; the log line `cache`). It asks up to ten times, 30 s apart, while something else runs there. `verify` reads
every candle and drops nothing: after one, start `asset-price-loader` once (`LOADER_STEPS=migrate,prepare`, `apps/asset-price-loader/deploy.sh`), whose every run ends with the drop.

The schedule (`35 * * * *`) and the restart policy `NEVER` are the service's own settings on Railway (set 2026-12-25 06:39
UTC, ERRORS M1156), not this folder's `railway.json`, which Railway does not read for this service: until they were set,
every upload simply ran once and nothing ran by the hour. With the schedule set an upload starts no run, and Run Now runs
the latest deployment with the variables it was deployed with. For a run in another mode: set the variables (deploys
skipped), upload (the new deployment carries them), Run Now, then set `ASSET_PUBLISH_MODE` back to `daily` and upload again.
`DEPLOY_REF=<commit> deploy.sh` uploads that commit's folder, for when HEAD holds a change that waits for a migration. A run
that replaced a file keeps its run lock for the 600 s before it deletes the old one: an hourly run that falls inside is left
out by Railway, and a cache drop asked meanwhile is refused.

**What is asked again (ERRORS M1155, the stock publisher's M263).** Every request to the bucket goes through `retried`: a
failed answer is asked again after 2, 4 and 8 s unless its HTTP status says the request itself is refused (`FINAL_STATUS`:
not found, no right, a failed precondition and the like), and so is a failure of the transport (a dropped connection, a
timeout, a body cut short). Which codes are passing is the provider's matter, so none is listed here; a `bucket_retry` log
line names the code and the status of each. The rule is one text in three services (this one, `apps/terminal-publisher`,
`apps/terminal-api/app/bucket.py`): `scripts/tests/test_bucket_rule.py` holds them equal, and fails when a request reaches the
bucket outside `retried`.
An outage longer than 14 s still ends the run; the next hour's run does the work.

**When the hourly run is in trouble (EXEC-CRYPTO-PAGES UD706, the user 2026-12-25: "Setuju semua usulan").** `Watch` in
`publisher.py`, for the scheduled run alone (`daily`, no `ASSET_PUBLISH_ONLY`): a run that raises sends `failed` through
telegram-monitor (source `Asset_Publish`: the error's class name, since when, how many runs in a row), again only after six
hours while it goes on; a run that starts and finds the last ended run three hours or more ago sends `late` (runs left out
for a loader or another run do not count as ended); the first run that ends after either sends `recovered`. A good run
sends nothing. What was told is kept in the bucket (`assets/v1/alert.json`; `run.json`: when the last run ended); when the
bucket itself cannot be read the failure is told all the same, without that memory. It needs `TELEGRAM_NOTIFY_URL` and
`TELEGRAM_NOTIFY_SECRET` on the service (references, as asset-redis-worker has them); without them nothing is sent and
the log says `notice_skipped`. Not covered: a job that never starts again (nothing runs to tell).
**Yesterday's prices** (UD964, ERRORS M1537): the run after 09:00 WIB that finds yesterday's daily candle of fewer than 90 % of the coins sends `prices_late`, once a day, and `prices_back` when they
have come (`assets/v1/alert-prices.json`): asset-price-cron tells only when it ends, so its silence is told from here.

Tests: `TEST_DATABASE_URL=... python -m pytest` (the database is emptied; the bucket is a dictionary). Deploy:
`apps/asset-publisher/deploy.sh` (a CLI upload; the user's confirmation first). A trial on real candles:
`verification/asset_door/publisher_trial/`.
