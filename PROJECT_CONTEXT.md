# Project context

## Purpose

Saniti stores Indonesian equity reference data, daily prices, and Stockbit broker activity in Railway PostgreSQL. This repository provides the durable operating context and change history for humans and AI agents.

## Railway scope

- Project: `lucid-patience`
- Project ID: `8aef1702-030b-49cb-9df7-5ac2e0a42691`
- Environment: `dev`
- Environment ID: `4d3e5af2-302b-4a2e-84e2-7d7476d6ff49`
- PostgreSQL service ID: `bb21a9f4-a9d3-4a51-945f-fa86b63f4b86`
- Web research PostgreSQL (separate from market data): `Postgres-E8GM`, service `4b193143-be17-456b-bc00-c1760ef5db82`, volume `postgres-volume-Oz3T` (`c02c7422-019d-448e-a4fc-561bcad4a3f0`). It holds `web_event_item` (web-need evidence; the writer role may only INSERT), `web_ask` (lean `/v1/ask` answers, kept 30 days; the writer may SELECT, INSERT and DELETE), `web_fact` (`/v1/fact`, 30 days) and, since 2026-10-05, `web_orc_result` (shaped results of the orchestrator route `/v1/orc/web`, `WEB_ORC_CACHE_DAYS`) and `web_orc_budget` (calls and cost per user turn, one day; the writer may also UPDATE); market-web-governor writes with `web_event_writer`, readers use `web_event_reader`. The market-data PostgreSQL service is named `Postgres` (restored 2026-09-28 after a rename to `Web_Fetch`).
- Market AI backend service ID (deactivated 2026-09-25, service deleted 2026-09-26): `2cefa0cd-c9fc-4b84-992e-fdf08535a064`
- Statistical validation worker service (deactivated 2026-09-25, service deleted 2026-09-26): `market-analytics-worker`
- Statistical validation worker service ID: `75fc5bbc-2ff9-4850-b007-011735506ce6`
- Query sandbox service (deactivated 2026-09-25, service deleted 2026-09-26): `market-query-sandbox`
- Query sandbox service ID: `c6bf3085-4784-43f3-90a1-da74456f6c4d`
- IDX price cron service: `idx-price-cron`
- IDX price cron service ID: `43c86c6f-3221-4403-83c3-cd3056441558`
- IDX price recovery cron service: `idx-price-recovery-cron`
- IDX price recovery cron service ID: `a8e6e32a-fcd8-4c33-9ecc-1488a4b2db05`
- Indonesia fixed-income daily cron: `fixed-income-price-cron`
- Indonesia fixed-income daily cron service ID: `e58619ff-2e07-45ae-b361-9cf65580233e`
- Indonesia fixed-income recovery cron: `fixed-income-price-recovery-cron`
- Indonesia fixed-income recovery cron service ID: `9e86fa6c-3753-4ba9-9340-4c30702cd67a`
- US fixed-income daily cron: `fixed-income-price-us-cron`
- US fixed-income daily cron service ID: `303de1ee-0042-4f69-a1c1-bb0c28fb6331`
- US fixed-income recovery cron: `fixed-income-price-us-recovery-cron`
- US fixed-income recovery cron service ID: `1e80a4b8-adff-4f42-88f4-82bc1a2b98bc`
- Feature 01 worker service: `feature-01-worker`
- Feature 01 worker service ID: `de4e34ee-435b-408f-a77f-63e6698a2dab`
- Feature 04 worker service ID: `bb1fcecc-a7b1-404f-b2af-9c3ab65a614f`
- Stockbit updater service (EXEC-GO-1025, 2026-10-25): `stockbit-updater`, ID `c197c9c5-99e7-492c-9c10-be0c165acf31`, volume `stockbit-updater-volume` at `/data` (checkpoint and raw responses, `RAW_RETENTION_DAYS`), restart `NEVER`, deployed only with `apps/stockbit-updater/deploy.sh` (no GitHub source, so a push never starts a round). Each deploy, including the one a variable change triggers (a new `STOCKBIT_TOKEN`), runs one round: Broker Summary dates newer than the table, Feature 05/02/03/06 and the INDEX tables, the Stockbit event reload, `Database_Table_Status`, a `Monitoring_Stockbit_Update` row and a Telegram summary. `UPDATE_TABLE.md` section 0.
- AI data coverage cron service: `ai-data-coverage` (daily at 07:30 Asia/Jakarta / `30 0 * * *` UTC)
- AI data coverage cron service ID: `d2e57c12-cebf-4434-a66a-ba2d6d2f176d`
- Asset database (every class except IDX stocks, crypto first): `Postgres-Assets`, ID `a23c7d85-f65e-4249-b296-dc4183ea6f58`, private network only; `ASSET_DATABASE_SCHEMA.md`
- Asset price loader (one-shot, CLI upload with `apps/asset-price-loader/deploy.sh`): `asset-price-loader`, ID `a8baf355-cb02-4ca2-9bc8-ca4a83614549`
- Live derivatives of the coins (CLI upload with `apps/asset-derivative-feed/deploy.sh`): `asset-derivative-feed`, ID `d42b9656-7bdf-4f71-97b9-a2c93aea93a2`; writes Postgres-Assets as `asset_feed_login`
- Asset price cron (CLI upload with `apps/asset-price-loader/deploy.sh asset-price-cron`): `asset-price-cron`, ID `72e7a163-5180-4e69-a83e-dcdccad966c8`
- Asset display files (cron `35 * * * *`, CLI upload with `apps/asset-publisher/deploy.sh`; writes under `assets/v1/` of the bucket `terminal-display`): `asset-publisher`, ID `778645f5-b005-4623-8b57-d581050d9874`
- Live crypto prices (Redis without a volume, private network only): `Redis-Assets`, ID `a38ac692-b528-4310-a69c-d70801c1e4ea`
- Live crypto price worker (CLI upload with `apps/asset-redis-worker/deploy.sh`): `asset-redis-worker`, ID `0ab8e91d-86b8-4305-bb61-615199e9a9a4`; it also makes the read-only user edge-bff's `EDGE_ASSET_REDIS_URL` reads Redis-Assets as
- Telegram notification service: `telegram-monitor`
- Telegram notification service ID: `a6b4e061-721f-4173-82f8-07ccb45740fc`
- Telegram command service: `telegram-trigger`
- Telegram command service ID: `5a3f820c-2bb2-494b-b771-15fa6a5eb48a`
- Telegram command service instance ID: `78bd93d5-f74a-42fb-ad25-2be856bbda07`
- Market AI backend service (deactivated 2026-09-25, service deleted 2026-09-26; replaced by `market-ai-orc`): `market-ai-backend`
- Market AI orchestrator (`market_ai_orc` login: SELECT on the `AI_*` catalogs, EXECUTE on the 20-row preview function `public.ai_preview_table_rows`, INSERT only on `AI_research_run_audit` through `market_ai_research_audit_writer`, and since 2026-09-30 INSERT of the producer columns of `ai_audit.ingest_outbox` through `market_ai_audit_outbox_writer`; no direct market-data table access. Since 2026-09-27 it keeps opt-in server-side conversation history through a separate login `market_ai_conversation`, which reaches only `AI_conversation` and `AI_conversation_turn`): `market-ai-orc`
- Market AI orchestrator service ID: `41dc17ee-3bac-41ef-90ec-8b9356815c71` (private: `market-ai-orc.railway.internal:8080`)
- Market AI analysis flow in `dev` since 2026-09-26: DataNeed. It is enabled by `AI_ENABLE_DATANEED=true` on the orchestrator and `PY_SANDBOX_DATANEED_ENABLED=true` on the sandbox, with `AI_ENABLE_LOOKUP_FACT=false`. The Analysis Spec path stays in the code as the rollback until the dev soak test ends; see `DATANEED_ARCHITECTURE.md` for the design, the rollback steps and the exit plan. Since 2026-09-26 the orchestrator in `dev` also runs with `AI_REQUIRE_RESEARCH_PLAN_CONFIRMATION=true` (a research question first returns a Research Plan for the user's approval; the secret `AI_RESEARCH_PLAN_SIGNING_KEY` signs its continuation) and `AI_ENABLE_STANDARD_PERIOD_RETURN=true` (one named-period return convention); see the addendum in `DATANEED_ARCHITECTURE.md`.
- Market SQL Governor (the only path from the AI to market-data SQL; login `market_sql_governor`, SELECT through role `market_ai_sql_reader` on the AI catalogs and the exposed objects listed in `scripts/provision_market_sql_governor_login.py` `APPROVED`: the seven original market tables, the two history tables, since EXEC-ONBOARD-1 `Price_Fixed_Income_Final`, `Universe_Fixed_income` and `Feature_04_Technical_Indicator`, and since EXEC-M204 (2026-10-23) the IDX stock views `Feature_05_Foreign_Domestic_Broker_Detail_Stock` and `Feature_06_Foreign_Domestic_Stock` (base tables hidden), and since EXEC-INDEX-1 (2026-10-25) the six IHSG tables `Feature_01_Stock_Daily_INDEX` to `Feature_06_Foreign_Domestic_INDEX`, and since EXEC-GO-1025 (2026-10-25) `idx_event_annotation` (corporate actions and insider movements; its sources `stockbit_corporate_action` and `stockbit_insider_transaction` stay hidden); a new table is exposed by `NEW_TABLE_ONBOARDING_PLAN.md`): `market-sql-governor`
- Market SQL Governor service ID: `1a322795-4f93-4c51-a25e-5fcfc5ab4722` (private: `market-sql-governor.railway.internal:8080`)
- Governor dataset bucket: `market-sql-datasets` (`62b028ba-313f-4c6a-81b3-48a9645411c1`, region `sjc`; immutable Parquet snapshots + manifests)
- Market Python sandbox (runs model-written Python over Governor datasets; no PostgreSQL or bucket credentials, only the Governor dataset-access key): `market-python-sandbox`
- Market Python sandbox service ID: `225b1be1-d7f5-4b2d-a4c7-052eb53af818` (private: `market-python-sandbox.railway.internal:8080`)
- Market Python sandbox volume: `market-python-sandbox-data` (`853e57c0-eb4c-4b48-a4ce-6bd7ffe282d8`, mounted at `/data`; SQLite analysis records and result files)
- Market Python sandbox analysis sessions (2026-10-08, EXEC-V revision): `PY_SANDBOX_MAX_SESSIONS=4` slots; one answer may keep up to four sessions open (`PY_SANDBOX_MAX_SESSIONS_PER_REQUEST`, default the same) and opening one never closes another; the container limit is 24 GB memory and 24 vCPU (four sessions × 4096 MB). Within one conversation a data part whose Governor SQL (`data_sha256`) an earlier answer extracted, with a range ending before the reference date, is reused instead of extracted again.
- Market Audit Store (durable, queryable audit of AI runs: schema `ai_audit` through login `market_ai_audit`, the only holder of the audit-bucket credentials; producers market-sql-governor, market-python-sandbox and market-ai-orc in shadow mode since 2026-09-30, `AI_AUDIT_STORE_REQUIRED=false`): `market-audit-store`
- Market Audit Store service ID: `956b1479-e8c6-4f6d-bd39-2af46390a22a` (private only: `market-audit-store.railway.internal:8080`; no public domain)
- Audit artifact bucket: `market-ai-audit-artifacts` (`f29461fa-0ad8-4886-bbf1-2df2b4966357`, region `sjc`; private, content-addressed objects)
- Conversation result bucket: `market-ai-conversation-outputs` (`b61d08dc-0203-40d1-a13c-3a0fb25dbf3f`, region `sjc`; private; R-STORE tables larger than 20 MB, keys `outputs/<conversation_id>/<output_id>.<ext>`, deleted with their conversation; only market-ai-orc holds its credentials as `RESULT_BUCKET_*` references)
- market-ai-orc test runner: `orc-test-runner` (`09358b92-09d4-4da2-b547-bf8f621e226c`), restart `NEVER`, no domain; code in `apps/orc-test-runner` (CLI upload). Variables are references only: `MARKET_AI_ORC_API_KEY`, and while a suite reads the audit back, `AUDIT_STORE_READER_KEY`.
- Market Web Governor (provider-neutral web evidence service; connected to `market-ai-orc` through `find_web_fact`, and the database is read first with `lookup_reference`, P34): `market-web-governor`
- Market Web Governor service ID: `1c43a00e-9deb-4b17-84f0-acfa35142ac6` (private: `market-web-governor.railway.internal:8080`)
- Its v1 contract plans and executes `WebNeedSpec` criteria, stores provider calls/evidence/citation lineage in service-local SQLite, and starts with the OpenRouter adapter. It has no PostgreSQL credentials or market-table access.
- Market Web Governor volume: `market-web-governor-data` (`c02e7a3c-6330-4f92-a3ca-0990af002b5a`, mounted at `/data`; durable SQLite web needs, provider calls, evidence, citations, and lineage). `RAILWAY_RUN_UID=0` is scoped to this service because Railway mounts volumes as root.
- Web Governor live-test runner: `web-governor-test-runner` (`8409cd61-66d1-48eb-8db7-97e607bbc6b3`), kept for reuse; restart `NEVER`, no domain, one reference variable `WEB_GOVERNOR_API_KEY`, no database or bucket credentials. Code in `apps/web-governor-test-runner` (not GitHub-connected; deploy with `railway up apps/web-governor-test-runner --path-as-root --service web-governor-test-runner`). It exists because the agent container cannot reach Railway SSH (ERRORS_AND_SOLUTIONS R16).
- Dashboard: <https://railway.com/project/8aef1702-030b-49cb-9df7-5ac2e0a42691?environmentId=4d3e5af2-302b-4a2e-84e2-7d7476d6ff49>
- GitHub: <https://github.com/rednightt33/saniti>

- EDGE services (IDs read with `railway status --json`, 2026-10-29): edge-bff `c3656044-2817-44a7-9b55-54910bab416f`;
  terminal-api `ba235c68-d3f5-400c-9bb3-a774b9c47a32`; terminal-publisher `523a3135-16dc-458d-b8c7-f4f666736880`;
  backtest-worker `9156a5c3-c8a4-49b8-9172-ea6eb95157d2` and screener-worker `bad6feef-aba6-4520-b0ad-8be4ed093f1c` (both stopped since 2026-12-28,
  never to be deleted: other services read their variables, UD974; private
  `screener-worker.railway.internal:8080`); screener-table `c973a9ea-e170-4d0f-9b9b-80bd55f8eab4`
  (the new Screener's, private `screener-table.railway.internal:8080`, CLI upload, volume `/data`, EXEC-SCREENER-SIMPLE 2026-12-26); orc-test-runner
  `09358b92-09d4-4da2-b547-bf8f621e226c`; alert-worker `bdc23616-da8f-43ae-97db-1ec52416987b` (private
  `alert-worker.railway.internal:8080`, CLI upload, EXEC-TERMINAL-ALERTS M1 2026-12-17); strategy-worker `33442a6f-d6a7-40da-8e9e-e7f21c69d03f` (the Strategy
  Monitor's engine, the beta alone; private `strategy-worker.railway.internal:8080`, CLI upload with `apps/strategy-worker/deploy.sh`, EXEC-STRATEGY-ENGINE S3 2026-12-27); asset-indicator-worker `977f35d9-898c-40f6-af83-b228518bc0ce` (every EDGE indicator of the coins
  with a contract, for the AI trader and, since UD1120, the AI traders' strategies on the beta's Setups table; private `asset-indicator-worker.railway.internal:8080`, CLI upload with `apps/asset-indicator-worker/deploy.sh`, EXEC-AI-TRADER stage 1 2026-12-27); ai-gateway `47d01299-336a-480f-b046-69a0fbcabf84` (the one door of the AI traders, on the
  public internet behind a key per trader: `ai-gateway-dev-6ffdfe82.up.railway.app`; CLI upload with `apps/ai-gateway/deploy.sh ai-gateway`, EXEC-AI-TRADER stage 2 2026-12-28); ai-trader-engine `df188d6b-ebc8-4e25-af84-fb60554d5d92` (the AI traders' paper engine, the beta
  alone; private `ai-trader-engine.railway.internal:8080`; CLI upload with `apps/ai-gateway/deploy.sh ai-trader-engine`, EXEC-AI-TRADER stage 3 2026-12-28); edge-bff-live `3baa0d66-41ce-4986-9b56-93b4d13a4e10` (the live website, custom
  domain `app.edgefinance.id`, GitHub branch `live` with Wait for CI, root `/apps/edge-bff`; EXEC.md option A; the beta
  is edge-bff on edge-bff-dev.up.railway.app).

Always scope Railway CLI calls with these explicit IDs. Do not rely on an unrelated locally linked project. Python calls the CLI through `scripts/railway_cli.py` (it sets `RAILWAY_PROJECT_ID` and `RAILWAY_ENVIRONMENT_ID`, which also scope `railway config`, a subcommand without `--project`); shell and JavaScript calls pass `-p` and `-e`. `scripts/tests/test_railway_cli_scope.py` refuses a call without them (ERRORS M603).

### Service sources and deployment isolation

All active application services deploy from `rednightt33/saniti` on branch `main`, except `edge-bff-live`, which deploys
from branch `live` (a commit the beta ran first, moved only with the user's go). Each service has a monorepo root directory and a matching watch path so unrelated application or documentation changes do not trigger its deployment:

| Railway service | Root directory | Watch path |
| --- | --- | --- |
| `idx-price-cron` | `/apps/idx-price-cron` | `/apps/idx-price-cron/**` |
| `idx-price-recovery-cron` | `/apps/idx-price-cron` | `/apps/idx-price-cron/**` |
| `fixed-income-price-cron` | `/apps/fixed-income-price-cron` | `/apps/fixed-income-price-cron/**` |
| `fixed-income-price-recovery-cron` | `/apps/fixed-income-price-cron` | `/apps/fixed-income-price-cron/**` |
| `fixed-income-price-us-cron` | `/apps/fixed-income-price-cron` | `/apps/fixed-income-price-cron/**` |
| `fixed-income-price-us-recovery-cron` | `/apps/fixed-income-price-cron` | `/apps/fixed-income-price-cron/**` |
| `telegram-monitor` | `/apps/telegram-monitor` | `/apps/telegram-monitor/**` |
| `telegram-trigger` | `/apps/telegram-trigger` | `/apps/telegram-trigger/**` |
| `feature-01-worker` | `/apps/feature-01-worker` | `/apps/feature-01-worker/**` |
| `ai-data-coverage` | `/apps/ai-data-coverage` | `/apps/ai-data-coverage/**` |
| `market-ai-orc` | `/apps/market-ai-orc` (GitHub source since 2026-09-25; earlier versions were local uploads) | `/apps/market-ai-orc/**` |
| `market-sql-governor` | `/apps/market-sql-governor` (GitHub source since 2026-09-25) | `/apps/market-sql-governor/**` |
| `market-python-sandbox` | `/apps/market-python-sandbox` (GitHub source since 2026-09-25; one replica because of the volume, so a push that changes this folder restarts it) | `/apps/market-python-sandbox/**` |
| `market-web-governor` | `/apps/market-web-governor` | `/apps/market-web-governor/**` |

Deleted on 2026-09-26: `market-ai-backend`, `market-analytics-worker` and `market-query-sandbox` (deactivated on 2026-09-25) were deleted by the user from Railway between 06:29 and 06:30 UTC, and the `market-analytics-input` bucket is no longer in the project either. Their code stays in `apps/` for history; restoring one would mean creating a new service. `.railway/railway.ts` no longer lists them, and `railway config plan` reports the configuration up to date (the three expected source drifts of the deactivated services are gone). See `RAILWAY_CHANGELOG.md`.

Connecting or changing a service source must preserve its environment variables and secrets, cron schedule, start command, health check, domain, private networking, restart/serverless policy, and database references. Source-configuration work must not use **Run now** on either price service and must not issue a TradingView query. Record the currently active deployment ID before each change so it remains available as the rollback reference, then wait for the new deployment to reach `SUCCESS` before changing the next service.

## Data flows

Broker-summary backfill:

```text
Forward:    Stockbit API -> local Python runner -> Railway PostgreSQL -> daily CSV on the local PC
Historical: Stockbit API -> local Python runner -> Railway PostgreSQL
```

The forward run covers 2025-11-17 through 2026-08-31 in ascending order and is complete. Historical work is split between two database-only local supervisors running in parallel: the recent worker covers 2025-08-31 through 2021-01-01, and the older worker covers 2020-12-31 through 2018-01-01, both in descending order. The two historical workers use three API workers each so their combined concurrency remains six. Each run uses separate status and log files. The supervisor recreates the temporary Railway TCP proxy when needed, skips dates logged as `COMPLETED`, and records repeatedly failing dates as `NEEDS_REVIEW`. Five consecutive Stockbit HTTP 401/403 responses stop an affected query as `STOPPED_INVALID_TOKEN`; a refreshed JWT and supervisor restart are then required.

Reference and price uploads:

```text
Local CSV/XLSX -> validation -> one-transaction PostgreSQL load -> live read-back verification
```

Automated daily IDX prices:

```text
idx-price-cron at 17:00 Asia/Jakarta, or Run now -> all IDX_Stock_Universe tickers -> TradingView
-> bulk upsert Price_Stock_Indonesia_IDX -> Monitoring_Price_ALL -> send execution_id to telegram-monitor
-> Telegram message -> Telegram_Notification_Log records SENT

idx-price-recovery-cron at 06:00 Asia/Jakarta, or Run now -> configured five completed sessions x full universe -> TradingView
-> bulk upsert Price_Stock_Indonesia_IDX -> Monitoring_Price_ALL -> send execution_id to telegram-monitor
-> Telegram message with remaining missing tickers -> Telegram_Notification_Log records SENT
```

Railway evaluates separate UTC schedules: `idx-price-cron` uses `0 10 * * *`, and `idx-price-recovery-cron` uses `0 23 * * *`. Both exit after each execution. `Equity_Market_Schedule` owns the IDX timezone, close, finality delay and five-session correction window. Only an exact candle after close plus delay is stored final. Recovery re-verifies the full universe over the configured observed-session window; a prior candle is never relabeled. The `(ticker, date)` primary key and material trigger isolate corrections. A shared PostgreSQL advisory lock prevents concurrent runs.

Automated fixed-income final closes:

```text
ID daily 10:00 UTC / recovery 11:00 UTC -> 16:00 Asia/Jakarta close + 60 minutes
US daily 23:00 UTC / recovery 00:00 UTC -> 17:00 America/New_York close + 60 minutes
-> universe-selected TradingView price and yield series -> exact final candle UPSERT
-> Monitoring_Fixed_Income -> price Telegram -> changed price/1D tickers -> Feature04
-> Feature04 completion Telegram
```

All four jobs use the same Git application. Market clocks and TradingView daily-label
conventions come from `Fixed_Income_Market_Schedule`; symbols and units come from
`Universe_Fixed_income`. Recovery re-queries the configured five-session window. An identical
rerun writes nothing and opens a skipped Feature04 execution.

After a committed price insert/update with non-null `ingestion_time`, the PostgreSQL trigger opens a Feature 01 queue item for that ticker/date in the same transaction. The always-on `feature-01-worker` polls the queue, runs the incremental SQL refresh, validates affected rows, and updates `Feature_Calculation_Queue`, `Feature_Status`, and `Feature_Calculation_Log`. It has no cron schedule and never queries TradingView. A historical price correction can refresh up to 120 subsequent trading observations. Its `SUCCESS` status measures price-driven freshness only; universe classification changes need a separate refresh path.

AI coverage metadata:

```text
07:30 Asia/Jakarta -> ai-data-coverage -> recent raw Price and Broker Summary coverage
-> AI_data_coverage -> expected Feature 01/02/03 coverage derived from source metadata
```

The nightly job reads a 30-day recent window and preserves the last full counts. A manual initial `--mode full` establishes all-history raw coverage. It does not scan the three physical Feature tables. Feature 01 is marked `PIPELINE_CONFIRMED` only when `Feature_Status` reports a successful calculation through the source maximum date. Feature 02 and Feature 03 are manual-refresh tables, so their source-derived expected coverage remains `UNVERIFIED` / `MANUAL_REFRESH_REQUIRED`.

`telegram-monitor` has no cron schedule and does not poll PostgreSQL. It sleeps while idle and is called only after a DAILY or RECOVERY monitoring transaction commits. The caller retries temporary cold-start/network failures; Telegram failure never rolls back price data. Price delivery is deduplicated by source table plus `execution_id`. Scheduled Feature04 DAILY/RECOVERY delivery instead uses one logical key per market/trade date, so a later completion edits the same compact final message. Each message shows its trigger and finish times in Asia/Jakarta.

Telegram manual control:

```text
Telegram owner -> telegram-trigger webhook -> validate webhook secret and Chat ID
-> record Telegram_Command_Log -> Railway Run Now on the fixed DAILY or RECOVERY service
-> normal price/monitoring flow -> telegram-monitor sends the final result
```

`telegram-trigger` accepts only `/run_price`, `/run_recovery`, `/feature04`, and the matching fixed buttons. Telegram retries are deduplicated by `telegram_update_id`, while a short per-service cooldown blocks rapid repeat clicks. A Feature04 retry stores its acknowledgement message ID; `telegram-monitor` edits that message with the terminal result. The retry boundary is the oldest of the latest configured five final sessions and uses the preceding checkpoint.

## Main database objects

- `IDX_Broker_Profile`: broker reference data.
- `IDX_Broker_Summary`: daily broker activity.
- `IDX_Stock_Universe`: Indonesian listed-security universe.
- `Universe_Equity_Description`: company and industry descriptions.
- `Price_Stock_Indonesia_IDX`: daily IDX OHLCV price history.
- `Fixed_Income_Market_Schedule`: data-driven market timezone, close, finality delay and
  TradingView source-label mapping for fixed-income sessions.
- `Universe_Fixed_income`: the approved fixed-income price/yield series with exact source
  symbol and unit; it is the runtime roster for all four fixed-income jobs.
- `Price_Fixed_Income`: final fixed-income OHLC observations with original source-bar time,
  market-close instant and finalization evidence.
- `Feature_04_Technical_Indicator`: 57-column cross-asset table with universe-derived `asset_type`, exact source `close` by `trade_date`, technical indicators, candlestick/inside-bar flags, and Pine SMI/swing state. It covers 844 equity tickers / 1,318,633 rows and 24 bonds tickers / 60,409 price rows. Material final price changes enqueue `feature-04-worker` per asset/ticker; exact checkpoints let it calculate only the changed suffix, with generation fencing, isolated diagnostics, bounded retry, per-column readiness, and ordered Telegram completion. Missing/stale state requires explicit repair and never triggers automatic full-history work. Telegram offers failure-only full-ticker or dependency-closed column retry over the latest five final sessions; scheduled DAILY and RECOVERY results for one market/date update one message. No AI allowlist onboarding. See `FEATURE04_TECHNICAL_INDICATOR.md`.
- `feature04_backfill_log`: atomic per-run/ticker load audit with source/output fingerprints and resumable COMPLETED/FAILED states; source ingestion timestamps are not fabricated.
- `Feature_01_Stock_Daily`: SQL-side daily ticker features for price returns, volatility, volume, and drawdown; its incremental refresh routine is called by the Feature 01 worker.
- `Feature_02_Broker_Rolling`: canonical Investor-Type v2 broker flow and rolling signals for all symbols in `IDX_Broker_Summary`, partitioned by broker, source Domestic/Foreign Investor Type, and Regular/Nego/Tunai board; windows count ticker transaction dates across all source boards/types. The validated historical backfill is SQL-side, but no automatic Feature 02 refresh worker is deployed. The v1 heap was dropped after cutover. See `FEATURE_02_BROKER_ROLLING_V2.md`.
- `Feature_03_Stock_Broker_Daily`: v2 stock-level daily broker breadth, source-Investor-Type Domestic/Foreign net flows, current broker-profile classified flows, dominant brokers, and HHI at `date × ticker × market_board`; all three boards remain separate. Broker metrics first combine Investor Types per broker. It is refreshed after Feature 02, with no automatic worker. See `FEATURE_03_STOCK_BROKER_DAILY.md`.
- `Feature_05_Foreign_Domestic_Broker_Detail`: one row per `IDX_Broker_Summary` row (date, ticker, broker, investor type, board) with buy/sell value, lots and frequency and the internal `source_balance_gap` flag (ERRORS M157); the only source of Feature 06. Manual refresh: `refresh_feature_05(from, to, tickers)` (the Broker Summary load carries buy/sell frequency; `IDX_Broker_Summary_Freq` and its sync were dropped 2026-10-25, `20261025_007`). See `FEATURE_05_06_FOREIGN_DOMESTIC.md` (EXEC-F05-F06).
- `Feature_06_Foreign_Domestic`: stock-level daily foreign/domestic flow per ticker, board and ticker session (Feature 02 session definition), 82 fields with rolling flows, cumulative flow, participation, frequency, z-scores and midrank percentiles (baselines 252 and 60 sessions). Manual incremental refresh per ticker: `refresh_feature_06(ticker, from)`; never recompute from 2016 for a daily update. Not opened to the AI catalogs.
- `Feature_Calculation_Queue`: durable per-candle Feature 01 work items; a PostgreSQL price-row trigger now enqueues them in the price transaction.
- `Feature_Status`: current price-driven per-ticker Feature 01 calculation state, reconciled during enqueue and worker transitions.
- `Feature_Calculation_Log`: completed calculation attempt and retry history. The Railway worker is deployed and a live re-ingestion test passed.
- `Feature_Catalog`: machine-readable formula and semantic-governance layer for validated Feature columns. All 148 active definitions across Feature 01–04 include interpretation, recommended use, misuse warnings, semantic review status, and validation evidence; Feature 01 remains `v1`, Feature 02 and Feature 03 use active `v2`, Feature04 active `v3`. Feature04's 42 v1 and 46 v2 definitions remain inactive history; its 57 v3 definitions are calculation-verified, while TradingView and training point-in-time parity remain unverified. The backend requires relevant definitions to be loaded before data retrieval or aggregation; Feature04 AI onboarding has not been authorized or performed.
- `Feature_Relationship_Catalog`: safe join keys, cardinality, output grain, and preaggregation requirements between validated Feature tables.
- `Tool_Catalog`: generic AI tool schemas, versions, activation state, and advertised database/worker/LLM-facing limits. `is_active` was read only by `market-ai-backend`, deleted on 2026-09-26, so no running service reads it; the values were left as they were. The tools `market-ai-orc` actually registers are decided by its own registry and environment flags, not by this table. `route_analysis` selects built-in, query-sandbox, or statistical execution from declared operation classes for the legacy backend.
- `Analytics_Dataset_Snapshot` / `Analytics_Job`: immutable short-lived raw/Feature input provenance plus durable class-separated worker lease/result audit. Neither worker has PostgreSQL or bucket credentials.
- `Analysis_Request`, `Analysis_Model_Call`, `Analysis_Step_Log`, and `Analysis_Evidence`: durable request lifecycle, per-provider-call usage and bounded reasoning retention, progressive tool exposure, cumulative token/context usage, immutable version/methodology snapshot, compact steps, and reproducible claim evidence.
- `Golden_Analysis_Test`, `Golden_Analysis_Test_Run`, and `Golden_Analysis_Test_Result`: permanent analytical regression expectations and historical outcomes across data correctness, methodology, safety, and token behavior.
- `Table_Catalog`: curated purpose, grain, source, writer, and update contract for approved tables, including Feature 02 and Feature 03.
- `Column_Catalog`: physical column inventory and evidence-graded definitions for approved tables. For Feature formulas, `Feature_Catalog` remains authoritative.
- `AI_table_catalog`, `AI_column_catalog`, `AI_catalog_relationships`, and `AI_calculation_catalog`: compact AI-facing metadata for exactly the seven approved market-data tables; the original catalogs remain authoritative and preserved.
- `AI_data_coverage`: actual raw-source coverage and explicitly labelled expected derived-table coverage. Only the `ai-data-coverage` job writes this table.
- `AI_research_catalog`: global reference catalog of 18 analysis methods for the orchestrator, all `REFERENCE_ONLY` (documentation, not installed or validated sandbox code). SELECT is granted only to `market_ai_catalog_reader`; the SQL Governor role has no access. Exposed through `discover_catalog`, `get_catalog_details` (RESEARCH section), and `read_catalog_rows`, all active in `Tool_Catalog`. None of its ids is one of the eight Multi-Angle Research engine methods (dev, 2026-09-29); those are registered in code and negotiated between market-ai-orc and the sandbox (`MULTI_ANGLE_RESEARCH.md`). While multi-angle research is active, its RESEARCH section is labelled reference-only and points to `get_research_library`.
- `AI_research_library` (since 2026-09-29, migration `20260930_001`): the model's description of the eight Multi-Angle Research methods (family, question, roles, parameters, data requirements, interpretation, misuse warning), generated from `app/research_library.py` (identical in market-ai-orc and market-python-sandbox) and bound to it by `library_sha256`. market-ai-orc reads it at startup through the catalog login and runs multi-angle research only when the table, the sandbox and its own copy carry the same hash; it serves the rows through `get_research_library`. SELECT only to `market_ai_catalog_reader`, no Governor access. Descriptive only: the engines enforce.
- `AI_conversation` and `AI_conversation_turn`: `market-ai-orc` conversations for `history_mode: SERVER` (owner from the caller's `X-Saniti-Owner` header, one running message per conversation, 30-day retention after the last activity). Operational state written through `market_ai_conversation`; not an audit and not market data.
- `AI_conversation_output`, `AI_conversation_execution` and `AI_conversation_export` (migration `20261003_006`, R-STORE): released outputs and the code of each sandbox execution of a `market-ai-orc` conversation, kept for the life of the conversation, and files exported for download (at most 20 MB).
- `AI_conversation_evidence` (migration `20261003_009`, round D6): claims of an answer recomputed by the backend (Governor summary or base table) with their status and at most 200 rows of evidence, kept for the life of the conversation.
- `AI_method_guide` (migrations `20261002_001` and later guide versions): the model-facing menu and manual of the analysis paths and session helpers, generated from code and hash-bound (`guides_sha256`); enforcement stays in code.
- `AI_metric_catalog` (migration `20261003_008`): official metrics for `query_metric` (one Governor summary per period); units and additivity come from `AI_column_catalog`.
- `IDX_Stock_Universe_History`, `IDX_Broker_Profile_History` and `Reference_History_Capture_Log` (migration `20260927_006`): bitemporal point-in-time history of the reference tables, captured after every write from the first capture onward, and one log row per capture.
- `AI_research_run_audit`: one INSERT-only audit row per `market-ai-orc` run (question, final answer, evidence label, gate outcome, experiments with their Research Governor, validation and evidence decisions, datasets by id and checksum). Written by the orchestrator through `market_ai_research_audit_writer`; the run's operational state stays in the `market-python-sandbox` SQLite store.
- `AI_formula_reference`: global reference catalog of 200 documented calculation formulas for the orchestrator (no per-row status column; every tool response notes these are documentation, not verified or executable implementations). Same access pattern as `AI_research_catalog`: SELECT only to `market_ai_catalog_reader`, no Governor access. Exposed through the same three tools (FORMULAS section, `formula_catalog` count, and `read_catalog_rows`).
- `Monitoring_Price_ALL`: per-execution daily/recovery completeness, trigger source, query time, missing symbols, and status grouped by the universe `Security Type` value.
- `Telegram_Command_Log`: incoming Telegram Run Now audit, webhook-retry deduplication, and rapid-click blocking.
- `Telegram_Notification_Log`: Telegram delivery status and anti-duplicate ledger keyed by source table and source `execution_id`.
- `stockbit_broker_summary_load_log`: resume, retry, and `NEEDS_REVIEW` history.
- `Database_Table_Status`: freshness and tracking catalog.

The current market AI is `market-ai-orc` with `market-sql-governor` and `market-python-sandbox` (see their READMEs); `dev` runs `deepseek/deepseek-v4.1-flash` through OpenRouter with reasoning `high`. `market-web-governor` is deployed separately and is not registered as an AI-Orc tool yet, so this addition does not change existing answers or orchestration. The legacy analyst (`market-ai-backend` with `market-query-sandbox` and `market-analytics-worker`) was deactivated on 2026-09-25: it has no running deployment, but its services, variables, login, and database objects are kept. Its tables (`Analysis_*`, `Analytics_*`, `Golden_Analysis_*`) are historical and receive no new rows. Their retained provider reasoning was purged on 2026-09-25, since the backend's hourly cleanup no longer runs. When it ran, the backend alone held PostgreSQL and private snapshot-bucket credentials, and neither worker could read PostgreSQL directly. Historical analysis must apply close-`t` to entry-`t+1`, preserve `SURVIVORSHIP_BIAS_WARNING` when point-in-time universe data is unavailable, and retain completed version snapshots.

See `DATABASE_CATALOG.md` for the initial and current table lists, metadata fields, confidence rules, and mandatory updates when new tables, columns, Feature definitions, or routines are added. `Database_Table_Status` remains a separate operational freshness table and is not a semantic catalog target.

Use `DATABASE_SCHEMA.md` for exact current columns and constraints.

## Access requirements

An AI may need the user to provide or authorize:

- Railway project token or an authenticated Railway CLI session.
- A current Stockbit JWT for Stockbit API work.
- A GitHub token with repository content write access when no Git credential is available.
- A temporary Railway PostgreSQL TCP proxy for local database access.

Secrets must remain in environment variables or secure prompts and must never be committed.

## Outstanding operational items

Temporary states that must be undone later. Remove a line only when the item is done, and record the action in the
matching changelog.

- **R21**: rotation of `AUDIT_STORE_SANDBOX_KEY` (market-python-sandbox) is the user's decision
  (`ERRORS_AND_SOLUTIONS.md`).

## Sources of truth

- Live data and runtime state: Railway/PostgreSQL.
- Current database documentation: `DATABASE_SCHEMA.md`.
- Database change history: `DATABASE_CHANGELOG.md` and `database/migrations/`.
- Railway change history: `RAILWAY_CHANGELOG.md` and Git commit history.
- Mandatory agent behavior: `AGENTS.md`.


## Sandbox startup recovery contract (2026-10-19)

Orc HTTP health and agent execution readiness are distinct. With a configured sandbox, initialization can be
retried on demand after a dependency misses startup; only a complete runtime is admitted to AI execution.
BFF checks `/v1/agent/readiness` after request-ID reconciliation and before counting a dispatch. Pending work uses
SERVICES_INITIALIZING on existing RECOVERING state, with existing deadline/lease/Stop. No background dependency
poller or new infrastructure is introduced. See M187, verification/sandbox_recovery/README.md and the Orc/BFF READMEs.
