# asset-price-loader

Reads candles from TradingView into Postgres-Assets (EXEC-ASSET-DOOR). A one-shot Railway service: it runs the steps in
`LOADER_STEPS` once and stops (restart `NEVER`). Schema and the rules of the data: `ASSET_DATABASE_SCHEMA.md`.

| File | What it does |
|---|---|
| `discover.py` | builds `manifest.json.gz`: the CoinMarketCap top 600, each coin's TradingView identity, exchange pairs and switch |
| `loader.py` | the steps below |
| `daily.py` | the step `daily`, the cron |
| `archive.py` | the step `archive`, the history older than TradingView gives |
| `exact.py` | the step `exact`, stored candles that differ in a price from the exchange's own (UD963, ERRORS M1535) |
| `derivatives.py`, `derivatives.json` | the step `derivatives`; the contract of each asset |
| `tv.py` | the TradingView client (scanner and candle socket) |
| `deploy.sh` | uploads the committed code and the migrations with `railway up`, to `asset-price-loader` or the service named as its argument |

| Step | What it does |
|---|---|
| `migrate` | applies new files of `database/asset_migrations/` |
| `seed` | writes the manifest; later only activates coins that were skipped and now have a price, and takes out those marked `DROPPED` |
| `backfill` | reads every series not yet complete up to `LOADER_CUTOFF`; safe to run again |
| `archive` | 1h, 30m, 15m and 5m older than TradingView gives, from the exchange's own public archive (below); no token |
| `exact` | for the assets in `LOADER_ONLY`: a candle that differs in a price from what Binance's public address gives today is written as Binance's, and its weeks and months made again; HELD when more than 5 % differ; run it again after a `backfill` of the same series; no token |
| `derivatives` | the perpetual contracts per hour, their funding, and the taker buy of the spot pairs, from Binance's archive (below); no token |
| `derivatives_5m` | the same per 5 minutes, for coins whose hours are loaded (below); name them in `LOADER_ONLY`: all 322 would be about 35 GB |
| `derivatives_long` | for coins whose 5 minutes are loaded: the running funding rate and the liquidations before them, per 15m, 30m, 1h, 4h and 1D (below). A rate is carried over candles without one only while the settled rates in them equal it; no liquidation is 0 only where BTC had one within 6 hours; a run replaces what lies within the source's reach (ERRORS M1525); a day on which that contract has under 5% of its usual share of the volume (`thin_days`: the source wrote a few hours down) is not known either (ERRORS M1732). A second run needs a later `LOADER_CUTOFF` |
| `derive` | builds 1W and 1M from 1D |
| `crosscheck` | compares 1W and 1M of five assets with the source's own |
| `quality` | counts bars per class, timeframe and day |
| `report` | one verdict per asset (PASS, NOTE, FAIL) in the log |
| `precision` | `asset_venue.price_decimals` of the pairs in use, from the source's own price scale (anonymous, 486 pairs in seconds); an unanswered pair keeps what it has. `daily` does it too |
| `prepare` | as the owner, before `daily`: next year's 5m partition, the logins of the Telegram buttons, of the live worker and of asset-publisher (each once its password variable is set) |
| `daily` | the closed candles since the last stored one, for every active asset (below) |

After its steps every run (the daily cron's too) drops the page cache it filled, `evict_file_cache()` of migration 004: twice, 75 s apart,
because autovacuum reads a loaded table again within a minute. It waits while other work runs and never fails a run (log: `cache`).

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | reference to Postgres-Assets |
| `LOADER_CUTOFF` | the last close to store, ISO time in UTC |
| `LOADER_WORKERS` | connections to TradingView (8 used) |
| `LOADER_ONLY` | optional, a comma list of asset ids |
| `LOADER_EXACT_TF`, `LOADER_EXACT_APPLY` | the step `exact`: the timeframes (default `1D`; the hours before what is under an hour, whose months are chosen by them), and `true` to write (without it it only counts, per month). It needs `LOADER_ONLY` (`*`: every pair on Binance) |
| `ARCHIVE_MAX_GB` | the database size at which `archive` and `derivatives` stop (40) |
| `ARCHIVE_THREADS` | downloads at a time per worker of `derivatives` (24) |
| `TV_AUTH_TOKEN` | the user's TradingView token, set through stdin (`railway variable set TV_AUTH_TOKEN --stdin`) and deleted after the run |

The token lasts a few hours. The job checks its expiry and that it gives the deep history (more than 9,000 5m candles), stops
before it expires, and continues with a new one. A log line never holds the token. Without a token `backfill` refuses
to run, since an anonymous session gives a shorter history; `daily` needs none.

Taking a coin out: add it to `DROPPED` in `discover.py`, mark it in the manifest (`skip` `DROPPED`, no pairs), commit, then run
`seed,quality,report`. Its candles are deleted.

Moving a coin to another exchange (UD565): give it its new pairs and `moved_from` (the pair it leaves) in the manifest, commit, then run
`move,derive,quality,report` with a token. A coin whose series fail, or whose history would get shorter, keeps what it has (`kept` in `move_end`).

Adding coins or another class: change the lists in `discover.py`, run it, commit the manifest, then run `seed,backfill,derive,quality,report`.
An asset's id is `CLASS:CODE` (`loader.asset_ids`, migration 006): the ticker when it is 1 to 12 capital letters and digits and no higher
ranked coin holds it, else `CMC<id>`. A new exchange needs its name in `loader.VENUE_NAMES`, or the seed stops.

## The older history (`archive`, UD567)

TradingView gives about 20,000 candles of a series and nothing older. `archive` reads the rest from Binance's monthly files
(`data.binance.vision`) for every pair on an exchange in `archive.SOURCES`, back to the pair's first stored day. A series is written, in one
transaction, only when it equals the stored candles where both exist (99.5 %) and its days equal the stored daily candles (at most 2 % off by
more than 0.1 %); otherwise it is `HELD` in `asset_load_log` with the reason. A change of the coin's unit is scaled as TradingView did, a
month with candles off the grid is built from its 1m candles, and a candle without a trade is left out. Safe to run again: a series already
there is not asked for. Another exchange is a function in `SOURCES`. Steps: `migrate,archive,quality,report`.

## The derivatives (`derivatives`, EXEC-ASSET-DERIVATIVES)

Reads what `derivatives.json` names from `data.binance.vision`, up to `LOADER_CUTOFF`: three series per asset (`FUTURES_1H`, `FUNDING`, `SPOT_TAKER_1H`), each in one transaction that replaces what was there
up to its last hour (the hours after it belong to `apps/asset-derivative-feed`).
Steps: `migrate,derivatives`. Safe to run again: a series loaded up to the cutoff is not read again, and one that would get shorter is `HELD`.

- **Another coin under the same code:** the history before a quiet spell of over 7 days that ends at a price more than 3 times away is cut (LITUSDT, PUMPUSDT). A long stop of the same coin stays (CVX, ICP).
- **The check:** a contract whose daily closes are over 10 % from the asset's own on more than 5 % of the shared days is `HELD`, its funding with it. A spot hour is stored only when its candle is the stored one.
- **Days a monthly file lacks** (26-28 February 2022 for 29 contracts) and the running month come from the daily files.
- The daily cron takes the same lock and stops while this step runs: do not run it from 00:00 to 01:30 UTC. asset-publisher skips its runs meanwhile.
- `fapi.binance.com` answers 451 from the US, so nothing here uses the API; funding therefore ends with the last full month.

**Per 5 minutes** (`derivatives_5m`, after `derivatives`): `FUTURES_5M` (candles, every 5-minute reading, and from TradingView the running funding rate and the liquidated volumes as far back as it has them) and

**Before the 5 minutes** (`derivatives_long`, after `derivatives_5m`; ERRORS M1497): `LONG_CANDLES` in `asset_derivative_long`. TradingView is the only source of the running funding rate and the liquidations and gives a bounded number of candles per timeframe, so each longer one is asked by itself. Only what the 5 minutes do not have is kept, the candle they begin in included. Held when over 0.5 % of the figures both have differ. A new coin takes the three steps in this order; a later run never removes what an earlier one reached.
`SPOT_TAKER_5M`, a month at a time, so a coin of seven years needs no more memory than a new one.

- **The check is the stored hour:** twelve candles must add up to it. A day that does not is read again from its daily file (RAYUSDT and CVXUSDT, 23-27 December 2021: Binance's monthly files are short, the daily ones whole).
  An hour still off is taken when the daily 5m and the daily 1h file agree: then the stored hour is the short one (`hours_the_stored_one_is_short`). The few hours in which Binance's own 5m and 1h files differ (29 January 2025 01:00-03:00 UTC, all contracts) keep
  their 5 minutes and are counted (`hours_off`). More than 0.5 % of a month's hours off: `HELD`, nothing of the series stays.
- **A reload** keeps what was recorded live and no file has: funding rate and liquidations with their USDT value.

## The daily cron (`asset-price-cron`)

A second service with the same code and `LOADER_STEPS=prepare,daily`, twice a morning (`10,50 0 * * *` UTC = 07:10 and 07:50 WIB; the
crypto day closes at 07:00 WIB). The second run takes only what failed in the first; the first clean run sends the day's one message.

- Each asset is read from its last stored candle with an overlap of 2 days (1D: 7), up to 00:00 UTC of today. After an outage the
  same read closes the hole, as far back as an anonymous session reaches (5m: about 24 days).
- An asset whose price scale changed more than 3x is `HELD`: none of its timeframes is written, and the message names it.
- A coin with no candle for 3 full UTC days goes into `asset_silence` with its evidence and the message asks: **Pindah** or
  **Biarkan** (UD556 C). Nothing moves without the user's answer. When less than half of an exchange's coins traded, the exchange
  is reported and none of its coins is asked about.
- **Pindah**: the next run first checks that the old pair is still silent and that the prices agree within 50 %, then reads the new
  pair from the day after the last candle; the old pair stays as `former`. **Biarkan**: asked again when the silence is twice as long.
- The message goes through `telegram-monitor` (`Asset_Price_Daily`); the buttons come back through `telegram-trigger`, whose login
  (`asset_decider_login`) can only answer the question.

| Variable of the cron | Meaning |
|---|---|
| `TELEGRAM_NOTIFY_URL`, `TELEGRAM_NOTIFY_SECRET` | telegram-monitor's private address and secret; without them the report stays in the log |
| `ASSET_DECIDER_PASSWORD` | the password `prepare` gives the buttons' login |
| `DAILY_CUTOFF` | only for a test: another end of the day than today 00:00 UTC |

Tests: `TEST_DATABASE_URL=postgresql://... pytest apps/asset-price-loader` (an empty scratch PostgreSQL 16: the tests
drop its `public` schema).
