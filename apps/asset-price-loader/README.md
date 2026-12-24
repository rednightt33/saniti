# asset-price-loader

Reads candles from TradingView into Postgres-Assets (EXEC-ASSET-DOOR). A one-shot Railway service: it runs the steps in
`LOADER_STEPS` once and stops (restart `NEVER`). Schema and the rules of the data: `ASSET_DATABASE_SCHEMA.md`.

| File | What it does |
|---|---|
| `discover.py` | builds `manifest.json.gz`: the CoinMarketCap top 600, each coin's TradingView identity, exchange pairs and switch |
| `loader.py` | the steps below |
| `tv.py` | the TradingView client (scanner and candle socket) |
| `deploy.sh` | uploads the committed code and the migrations with `railway up` |

| Step | What it does |
|---|---|
| `migrate` | applies new files of `database/asset_migrations/` |
| `seed` | writes the manifest; later only activates coins that were skipped and now have a price |
| `backfill` | reads every series not yet complete up to `LOADER_CUTOFF`; safe to run again |
| `derive` | builds 1W and 1M from 1D |
| `crosscheck` | compares 1W and 1M of five assets with the source's own |
| `quality` | counts bars per class, timeframe and day |
| `report` | one verdict per asset (PASS, NOTE, FAIL) in the log |

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | reference to Postgres-Assets |
| `LOADER_CUTOFF` | the last close to store, ISO time in UTC |
| `LOADER_WORKERS` | connections to TradingView (8 used; 8 was no faster per connection than 4) |
| `LOADER_ONLY` | optional, a comma list of asset ids |
| `TV_AUTH_TOKEN` | the user's TradingView token, set through stdin (`railway variable set TV_AUTH_TOKEN --stdin`) and deleted after the run |

The token lasts a few hours. The job checks its expiry and that it gives the deep history (more than 9,000 5m candles), stops
before it expires, and continues with a new one. A log line never holds the token. Without a token the job refuses to run,
since an anonymous session gives a shorter history.

Adding coins or another class: change the lists in `discover.py`, run it, commit the manifest, then run `seed,backfill,derive,quality,report`.

Tests: `TEST_DATABASE_URL=postgresql://... pytest apps/asset-price-loader/test_loader.py` (an empty scratch PostgreSQL 16: the tests
drop its `public` schema).
