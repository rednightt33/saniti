# A trial of asset-publisher on real candles (EXEC-CRYPTO-PAGES T1, 2026-12-24)

`trial.py` loads Binance's candles of BTC (1d, 4h, 1h, 30m, 15m, 5m), PEPE and ZIL (1d, 4h, 1h) into a local database
with the asset migrations, publishes them into memory with `apps/asset-publisher/publisher.py`, and compares every
published file with the database candle by candle (`verify`). No Railway service, no bucket, no production data was
touched. 1,695,676 candles loaded.

| | Default parts (older parts for 30m, 1h, 4h) | Every timeframe with its older parts (step T4) |
| --- | --- | --- |
| Files written | 78 | 225 |
| Size (gzip) | 8.6 MB | 33.8 MB |
| Candles read from the database | 428,341 | 1,696,139 |
| Time | 7 to 8 s | 23 to 24 s |
| `verify` | 435,882 candles, 0 differences | 1,703,681 candles, 0 differences |
| BTC's manifest | 19.7 KB | 76 KB |

BTC, what a chart opens with (the two newest parts) by default:

| Timeframe | Candles | Size (gzip) | Older parts published |
| --- | --- | --- | --- |
| 5m | 17,568 | 346 KB | 0 (step T4; 111 parts and 19.1 MB when published) |
| 15m | 14,688 | 308 KB | 0 (step T4; 36 parts and 6.8 MB when published) |
| 30m | 16,032 | 349 KB | 17 |
| 1h | 16,776 | 379 KB | 8 |
| 4h | 15,155 | 359 KB | 1 |
| 1D | 3,393 (every candle, one file) | 82 KB | ten yearly files beside it |

The next day for BTC (two days of every timeframe logged, as the daily cron reads a day back): 7 files written (0.7 MB),
4,318 candles read from the database, 0.4 s, 0 parts read whole, `verify` 0 differences.

What it shows for step T4: a manifest that lists every monthly 5m part is 76 KB, read at every opening of a chart. The
older 5m and 15m parts need their list outside the manifest, or parts of a year, before they are published.
