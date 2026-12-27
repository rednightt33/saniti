# stockbit-updater

Railway service that updates every Stockbit-sourced table in one round (EXEC-STOCKBIT-UPDATER, user go 2026-10-25,
EXEC-GO-1025). How to run a round and read its result: `UPDATE_TABLE.md` section 0.

| File | Role |
|---|---|
| `updater.py` | One round per run (Run Now or the cron schedule): token expiry, broker load, Feature refresh, INDEX, event reload, stock lists, Radar, table status, monitoring row, Telegram. The event reload and the stock lists run beside the broker load and the Feature and INDEX steps from the round's start, and the round waits for them before the Radar (`SideSteps`, EXEC-STOCKBIT-DAILY-SPEED P2; a failed or stopped round terminates the event load, whose one transaction rolls back) |
| `test_side_steps.py` | That order, the Radar waiting, an event failure failing the round, a stock-list failure staying a warning, a failed round stopping the event load (no database) |
| `broker_import.py` | The Broker Summary importer: missing dates (from the newest broker date, M753), symbols, `buy_freq`/`sell_freq`, per-date control in `stockbit_full_broker_import_status`; VERIFY compares 15 columns both ways (averages to 1e-12 relative). EXEC-STOCKBIT-ACTIVITY (2026-12-13, ERRORS M1066): every date is read broker-first through `activity_fetch.py` (`/order-trade/broker/activity`, every broker × Domestic/Foreign × Regular/Nego/Tunai, `BROKER_ACTIVITY_WORKERS` at a time, default 2; a filter answered without the date is asked again after 5, 10, 20, 40, 60 s, then stops the date), because Stockbit answers the ticker-first `/marketdetectors/{symbol}` about 2 times per 30 s per account. Long codes (EXEC-UNIVERSE-BROKER L1) come from the same answers; `BROKER_LONG_CODES=false` loads four-letter symbols only A universe code with volume on a loaded date and no broker row on it (a code that joined later) gets its rows, and only its rows, on that date (`holes`, `fill_day`, 90 days back; ERRORS M1465) |
| `activity_fetch.py` | The broker-first fetch and its row checks (identity, duplicates, negatives, whole frequencies, missing averages and buy/sell imbalance as issues); tests `test_activity_fetch.py` (fake Stockbit) and `verification/stockbit_activity/live_check.py` (read-only, VERIFY and new dates against history and price volume) |
| `trade_flow_day.py` | EXEC-STOCKBIT-FLOW F4 (UD640): the trade flow (buy, sell; no investor split) of every date the broker table holds and `IDX_Stock_Flow_Daily` lacks, after the broker load: `/order-trade/top-stock`, about 15 asks and 3 seconds a date, whole or not at all, set against the broker data before the write; a failure is a warning (`broker.trade_flow`). Tests `test_trade_flow_day.py`; against Stockbit and the history `verification/stockbit_intraday_flow/daily_step_check_job.py` |
| `refresh.py` | Feature 05 per changed date, 02 and 06 per ticker, 03 per date, checks, INDEX tables when needed; at the end of a round the Radar tables (`refresh_radar`, EXEC-RADAR: Feature 07 per stale ticker and date, a failure is a warning in `features.radar`) |
| `test_feature_batch.py` | EXEC-STOCKBIT-DAILY-SPEED B2 (UD588): the batches (ticker order, size, one transaction each, reused and closed connections, a failed batch stopping the later ones and failing the step), the step order and checks in OFF, SHADOW and ON, the shadow comparison (columns read from the table, `calculated_at` skipped, never failing the round), the Radar ticker step on the pool only in ON (no database) |
| `stock_lists.py` | EXEC-STOCK-CATALOG: reads the 66 enabled `Stock_List` lists (33 indices, 33 KONGLO groups) and their members from Stockbit and applies them with `apply_stock_list_snapshot` (all lists or none). A refusal or failure writes a FAILED `Stock_List_Load_Log` row and is a warning in `Monitoring_Stockbit_Update.stock_lists`; the round stays SUCCESS (decision D2). Lists Stockbit shows outside `Stock_List` are reported, never loaded |
| `test_stock_lists.py` | Its tests against a local PostgreSQL with migration 20261109_001 |
| `stockbit_ihsg_daily.py` | The user's IHSG daily helper, unchanged |
| `test_broker_import.py` | Tests against a local PostgreSQL (`UPDATER_TEST_POSTGRES_URL`) |
| `deploy.sh` | Stages this folder with `apps/stockbit-event-annotation/`, `scripts/` and `features/feature04` and runs `railway up` |

Variables (names only): `DATABASE_URL` (reference to Postgres), `STOCKBIT_TOKEN` (the user's JWT, never in Git or logs),
`STATE_DIR=/data`, `RAW_RETENTION_DAYS=0` (no raw response kept, since 2026-11-09), `UPDATER_WORKERS=6`, `UPDATER_MODE`
(`APPLY`, `VERIFY` or `CHECK`: volume, database and token expiry only, no Stockbit call),
`UPDATER_VERIFY_DATE` (read only in VERIFY), `TELEGRAM_NOTIFY_URL`, `TELEGRAM_NOTIFY_SECRET` (reference to
telegram-monitor).
`FEATURE_BATCH_MODE` (EXEC-STOCKBIT-DAILY-SPEED B2, UD588; unset means `OFF`): `OFF` calls `refresh_feature_02`/`_06`
once per ticker as before; `SHADOW` does the same, then writes the same tickers and dates with `feature_02_insert`/
`feature_06_insert` into `shadow."Feature_02_Broker_Rolling"`/`"Feature_06_Foreign_Domestic"` and compares them with the
public rows (`features.batch_shadow`, the equality gate's step 4; never fails the round); `ON` writes the public tables
with `refresh_feature_02_batch`/`_06_batch` and runs the Radar's ticker step on the same pool. `SHADOW` and `ON` need
migration `20261215_020`; `ON` only after the gate has passed and the user said so. `FEATURE_BATCH_SIZE` (default 10
tickers a statement) and `FEATURE_BATCH_CONNECTIONS` (default 4) size the pool.
`INDEX_STAGE_MODE` (EXEC-STOCKBIT-DAILY-SPEED B3, UD580-UD581; unset means `OFF`): `OFF` runs the INDEX steps as before
B3 (raw staging, no `index_stage`); `SHADOW` lets that path write, then runs the new path (warm-up from the stored INDEX
rows and `index_stage`, migration `20261215_030`) as a dry run and compares it (`index_result.shadow`,
`index_result.entities.shadow`; never fails the round; fills `index_stage` for entities that compare equal); `ON` writes
with the new path, including the archived removal of rows a member-history re-stage no longer produces (the user
2026-12-15: "Ok hapus otomatis", "dan arsip"). `INDEX_ENTITY_CONNECTIONS` (default 2) and `INDEX_FULL=1` (every entity
from raw) apply to the new path.

Since 2026-11-09 (EXEC-STOCKBIT-CRON) the service is a Railway cron job (`0 15 1 1 *`, a once-a-year schedule that
only satisfies Railway): a deploy, a variable change or a platform restore runs nothing; a round runs when the user
presses Run Now, normally after replacing `STOCKBIT_TOKEN`. A run while another round's heartbeat is fresh refuses
(`round_refused`). There is no GitHub source. Restart policy `NEVER` is set on the service instance (`.railway/railway.ts`):
the one in `railway.json` does not override it (ERRORS M416).

Tests: `UPDATER_TEST_POSTGRES_URL=postgresql://postgres@127.0.0.1:55432/postgres python -m pytest apps/stockbit-updater`.
