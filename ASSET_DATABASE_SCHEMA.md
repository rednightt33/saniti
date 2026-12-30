# Asset database (Postgres-Assets)

The prices of every asset class except IDX stocks, crypto first (EXEC.md, EXEC-ASSET-DOOR; the user 2026-12-24: "Go F0 sampai
F2"). A PostgreSQL of its own on Railway, apart from the IDX database (UD553); `DATABASE_SCHEMA.md` does not cover it. This file
is written by hand from `database/asset_migrations/` (the source of the exact types and constraints).

- Service `Postgres-Assets`, private network only (`postgres-assets.railway.internal`), 2 GB memory, 50 GB volume.
- Roles without login: `asset_loader` (writes; login `asset_feed_login` for asset-derivative-feed), `asset_reader` (reads; logins `asset_live_login` for asset-redis-worker and
  `asset_publish_login` for asset-publisher, EXEC-CRYPTO-PAGES T1: made by the loader's step `prepare` on 2026-12-25). The loader connects with the service's own
  `DATABASE_URL` and takes the role `asset_loader`. `asset_decider` (login `asset_decider_login`, for `telegram-trigger`) can only
  answer a question in `asset_silence`.
- Its readers are asset-redis-worker (the coin list and the daily check) and asset-publisher (the display files under `assets/v1/` of the
  display bucket; deployed 2026-12-25). terminal-api and the pages read those files, never this database; no AI connection exists.

## Tables

| Table | One row is | What it holds |
|---|---|---|
| `asset_catalog` | an asset | `asset_id` (`CRYPTO:BTC`), symbol, name, categories, status `active` or `skipped` with the reason |
| `asset_venue_tier` | an exchange of a class | the order of the exchanges, their accepted quote currencies in order, and `venue_name`, the exchange's name as it writes it (migration 006) |
| `asset_class` | a class of assets | how a page names the class (`class_name`: Crypto) and the asset its members are compared with (`benchmark_asset_id`: CRYPTO:BTC, or none); `asset_catalog.asset_class` must name a row (migration 007) |
| `asset_venue` | a pair of an asset on an exchange | role `primary` (in use), `prefix` (the older history), `former` (in use before a move) or `alternate`; the switch time and the gap measured there; `price_decimals`, the decimals the source writes the pair's price with, for the pairs in use (migration 008) |
| `crypto_cmc_snapshot` | a coin of a snapshot | the CoinMarketCap top 600 as read on 2026-12-24 |
| `asset_price` | a closed candle | OHLCV per asset and timeframe, with its exchange pair |
| `asset_price_quality` | a class, timeframe and day | bars present against expected |
| `asset_silence` | a silence of a coin | 3 full days or more without a candle, the evidence, the user's decision and what came of it |
| `asset_run` | a run of the daily cron | its cutoff, summary and when it was reported |
| `asset_load_log` | a series read | status, range, bars, error; a stopped job continues from it |
| `asset_derivative_contract` | a perpetual contract | migration 009 (EXEC-ASSET-DERIVATIVES), as the five below; ten coins loaded on 2026-12-26 (BTC, ETH, PEPE, RAY, LIT, PUMP, CVX, DATA, GRAM, XMR): the asset's contract on Binance USDⓈ-M, coins per unit, the first hour that is this coin's |
| `asset_derivative_1h` | a closed hour of a contract | candle, volume, trades, taker buy, open interest, the global and the two top trader long/short ratios |
| `asset_funding_rate` | a settlement of a contract | rate and the hours it covers |
| `asset_taker_1h` | a closed hour of a spot pair | volume and taker buy, for the assets whose spot price comes from Binance |
| `asset_liquidation_1h` | a closed hour of a contract | migration 010 (applied 2026-12-26): long and short positions liquidated, coins and USDT; recorded only since the live service runs |
| `asset_derivative_5m` | a closed 5-minute candle of a contract | as `asset_derivative_1h`, with the running funding rate and the liquidations (migration 011); the top traders' ratios come with Binance's daily file, never live |
| `asset_derivative_long` | a closed 15m, 30m, 1h, 4h or 1D candle of a contract | migration 012 (applied 2026-12-27): the running funding rate and the liquidations before `asset_derivative_5m` has them, from TradingView's own candles of each length |
| `asset_taker_5m` | a closed 5-minute candle of a spot pair | as `asset_taker_1h` (migration 011) |
| `asset_derivative_quality` | an asset, data set and month | hours expected and present, and how many have each reading |
| `asset_derivative_log` | a derivatives series read | status, range, rows, what the check counted |
| `table_catalog`, `column_catalog` | a table, a column | meaning, unit and time rule |

View `asset_price_view` shows `asset_price` with `asset_id`, exchange and quote currency as text. `asset_derivative_view` does the same for the contracts and adds taker sell and the short share of each ratio in percent.
`asset_cvd_view` holds delta and CVD per `asset_id`, `market` (`FUTURES` or `SPOT`) and hour: name the market, the two are different figures.

`asset_price` is partitioned by timeframe, and 5m by year from 2016 (the daily cron adds next year's in December; `asset_price_5m_other`
catches what has none). Key: `(asset_key, timeframe, bar_time)`, which is also the only index.

## Rules a reader must know

- **The code of an asset** (migration 006, EXEC-CRYPTO-PAGES D2): `asset_id` is `CLASS:CODE`, the class 2 to 12 and the code
  1 to 12 capital letters and digits (`apps/edge-bff/catalog/instrument_codes.json` `asset`; CHECK `asset_catalog_asset_id_code`). The code is the
  symbol when it fits and no higher ranked asset of the class holds it, else the source's id: `CRYPTO:CMC38590` for a symbol in another script,
  `CRYPTO:CMC6953` for the second coin named FRAX. `symbol` keeps the asset's own writing. It is the asset's name in a file, a URL and a page.
- **Time:** `bar_time` is the open of the candle in UTC. A crypto day is 00:00 to 24:00 UTC. Only closed candles are stored.
- **Timeframes:** 5m, 15m, 30m, 1h, 4h and 1D come from the source; 1W (from Monday) and 1M are built from 1D (UD551 A).
- **Depth:** TradingView gives about 21,000 5m candles (2.5 months), 15m from 2026-05, 30m from 2025-01, 1h from 2024-01, 4h
  and 1D for the whole life of a pair, at most 10 years. For the pairs on Binance the older 5m, 15m, 30m and 1h come from Binance's own archive
  (UD567, `asset_load_log.mode` = `archive`), from the pair's first day on. Every other pair, and the time before a coin came to Binance, begins where
  TradingView's limit ends: `verification/asset_door/depth_20261224.csv` lists them. So the timeframes of one coin may begin at different dates.
- **Volume** is in coins, on the row's own exchange only. It jumps where the exchange changes, so do not compare it across
  the switch.
- **Price** is in the quote currency of the pair (USDT, USD or USDC), not converted, and is `double precision`: some coins trade
  below 0.00001.
- **Two versions:** TradingView gives a few past candles in two versions, depending on the connection (ERRORS M1044): about 1 in 30,000.
  Never test for equality with a second reading.
- **A missing candle** means no trade in that period on that exchange, or an outage of the exchange (Binance 2018-02-08 to 09). It is not filled.
- **A changed unit** (SUN 1:1000 in 2021, SNDKB 8:1 in 2026): the older prices and volumes are in today's unit, as TradingView shows them.
- **The switch between exchanges** (`asset_venue.used_to` of the prefix) is at 00:00 UTC of the primary's first full day. A coin that
  the user moved later has one more switch (`former`, `used_to`). `stitch_status`: `ok` gap up to 2 %, `flagged` above 2 % and used, `held` above 50 % and not loaded.
- **Reused tickers:** history of another coin under the same ticker is cut off (ERRORS M1038). For coins that changed their
  name (S, A, KAIA, POL) the older history is the coin's own and stays.

## Rules of the derivatives (migration 009)

- **HAKA and HAKI** are taker buy and taker sell: taker sell = volume - taker buy. They always add up to the volume, so their sum says nothing.
- **CVD** is the running sum of taker buy minus taker sell from the series' first hour. Its level depends on that start; compare its changes, not its levels, between coins or markets.
- **Open interest and the ratios are the reading at the close of the hour** (`bar_time` + 1 hour); prices and volumes cover the hour. An empty reading stays NULL.
- **Short interest:** a perpetual has none apart from open interest, since every short has a long of the same size. `global_short_pct` (accounts), `top_account_short_pct` and `top_position_short_pct`
  (size) of `asset_derivative_view` are 100 / (1 + the ratio); the share of accounts is not the share of money.
- **Per one coin:** a contract of 1000 coins (1000PEPEUSDT) is stored per coin, like `asset_price`.
- **Begins:** futures candles and funding from 2020 or the contract's start; open interest and ratios from 2021-12 (BTC 2020-09). The top trader ratios are empty in the source for most of 2022-01-22 to mid December 2022.
- **Funding** covers `interval_hours`, which changes over time for a contract: compare rates per hour. Binance publishes a month's file after it ends.
- **Liquidations** (`asset_liquidation_1h`, migration 010): Binance has no file of them for these contracts, so there are only the hours the live service recorded. Binance streams at most one per contract and
  second, so a violent hour is understated. Zeros: none in that hour; no row: not recorded; `*_usdt` NULL: the hour comes from TradingView.
- **Per 5 minutes** (`asset_derivative_5m`, `asset_taker_5m`, migration 011; ten coins loaded on 2026-12-27): the same figures at the close of each candle, with the running funding rate and the liquidations in the same row. The three 1h tables
  are summed from them for every hour since the 5 minutes are recorded. `funding_rate` is what the next settlement would charge at that moment; what was paid is `asset_funding_rate`. A liquidation of 0: none; NULL: not recorded
  (TradingView's history begins on another day for each coin). An hour can hold more or less than its stored 1h row where Binance's monthly 1h file is short (CVXUSDT and RAYUSDT, 25-26 December 2021).
- **Before the 5 minutes** (`asset_derivative_long`, migration 012, ERRORS M1497): TradingView gives a bounded number of candles per timeframe, so a longer one reaches further back (BTC: 1D to 2020, 4h to 2024, 1h and 30m to January 2026, 15m to October 2026). Where a figure stands here it is the one to use, the
  candle in which the 5 minutes begin included; elsewhere the 5 minutes' sum or last value. Never sum one of its timeframes into another. The loader's step `derivatives_long` writes it and never removes a row.
- **Live hours** (`apps/asset-derivative-feed`): the rows after the last `SUCCESS` cutoff of `asset_derivative_log` are live and are replaced by Binance's file the day after. They have no top trader ratios. An hour both
  connections missed has no taker buy until then: delta is NULL and CVD leaves the hour out.

## Memory

`public.evict_file_cache()` (migration 004; the owner, and since migration 014 the role `asset_reader`) drops the page cache a load or a publication leaves behind; the loader calls it after its steps, asset-publisher after a run that published.

## Changing it

Add a file to `database/asset_migrations/` and its line to `APPLIED.sha256`; the loader's step `migrate` applies what is new and refuses
a changed old file (`APPLIED.sha256` lists the files applied on Postgres-Assets; 006 was applied on 2026-12-25 02:42 UTC, 007 the same day at 17:31 UTC; 008 on 2026-12-26 at 06:19 UTC, 009 the same day at 18:15 UTC and 010 at 21:29; 011 on 2026-12-27 at 08:03 UTC). A new
class of assets, from its source to the Terminal: `ASSET_PRICE_ONBOARDING.md`. Code, steps and how to run: `apps/asset-price-loader/README.md`. Evidence of the load:
`verification/asset_door/`.
