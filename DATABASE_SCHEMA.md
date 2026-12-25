# Database schema

Generated from PostgreSQL schema `public` at `2026-12-25T13:27:30+00:00`.

`Latest Data Date` is the newest business date represented in a table. `Last Changed At` is the latest tracked database change or completed load. `Last Checked At` is only the time this catalog inspected the table.

## Tables

| Table Name | Category | Update Pattern | Latest Data Date | Last Changed At | Tracking | Definition |
|---|---|---|---|---|---|---|
| `AI_calculation_catalog` | Reference | Controlled migration after validated Feature definition changes. | — | `2026-09-22 16:55:06+00:00` | Baseline only | AI-facing calculation contracts derived from active, validated Feature definitions. |
| `AI_catalog_relationships` | Reference | Controlled migration or reviewed relationship change only. | — | `2026-09-22 16:55:06+00:00` | Baseline only | AI-facing safe join, temporal alignment, preaggregation, and output-grain contracts. |
| `AI_column_catalog` | Reference | Controlled migration or reviewed metadata change only. | — | `2026-09-22 16:55:06+00:00` | Baseline only | AI-facing column semantics and bounded-query permissions for the seven approved tables. |
| `AI_conversation` | System | Created by the first SERVER-mode message; updated when a turn starts and ends; deleted after expires_at by the orchestrator's cleanup. | — | `2026-09-27 08:23:59+00:00` | Baseline only | market-ai-orc conversations kept by the server (history_mode SERVER): one row per chat box with its owner, retention and the lease that allows one active run at a time. |
| `AI_conversation_evidence` | System | Inserted once per checked claim; deleted with its conversation. Not written since 2026-10-06: get_evidence was removed from market-ai-orc (EXEC-E); the rows stay with their conversation. | — | `2026-10-09 05:36:34+00:00` | Baseline only | Claims of market-ai-orc answers recomputed by the backend on a path separate from the model's code (SQL Governor summary or the released base table), with the status, the backend value and at most 200 rows of evidence. |
| `AI_conversation_execution` | System | Inserted once per execution; deleted with its conversation. | — | `2026-10-09 05:36:34+00:00` | Baseline only | The code of each sandbox execution of a market-ai-orc conversation, so a result can be traced and reproduced after the sandbox copy expired. |
| `AI_conversation_export` | System | Inserted once per export; deleted with its conversation. | — | `2026-10-09 05:36:34+00:00` | Baseline only | Files exported from a market-ai-orc conversation for the user to download (CSV, XLSX or Parquet, at most 20 MB). |
| `AI_conversation_output` | System | Inserted once per released output; deleted with its conversation. | — | `2026-10-09 05:36:34+00:00` | Baseline only | Released outputs of market-ai-orc conversations (tables, JSON, text, charts) with their definition, units, lineage and the last date of the data they were computed from; the content up to 20 MB is here, a larger one in the bucket market-ai-conversation-outputs. |
| `AI_conversation_run_memory` | System | Inserted once per run (a retried run id is left as it is); deleted with its conversation. | — | `2026-10-09 05:36:34+00:00` | Baseline only | What each run of a market-ai-orc conversation (a turn or a step of a mode 4 turn) leaves for the runs after it: the memo later runs read in their prompt, the full texts it names (message, answer, plan, refusals with the refused drafts, design values with their origin, web facts, catalog details), the values it made citable, the model's own note and its reasoning. |
| `AI_conversation_turn` | System | Inserted RUNNING when a turn starts; set to COMPLETED, FAILED or INTERRUPTED once; deleted with its conversation. | — | `2026-09-27 08:23:59+00:00` | Baseline only | One message of a market-ai-orc conversation: the user message, the run status and the response returned to the caller. |
| `AI_data_coverage` | System | Nightly raw/control-table coverage upsert; Feature 01-03 physical tables are never scanned. | — | `2026-09-22 16:55:06+00:00` | Baseline only | Automated actual raw-source coverage plus explicitly inferred expectations for derived Feature tables. |
| `AI_entity_alias` | System | Rows are added by forward migrations or a reviewed load; the model never writes them. | — | `2026-10-20 14:07:00+00:00` | Baseline only | Curated aliases of entity codes (tickers, broker codes) that the display names cannot give, for the SQL Governor's search-values: MANUAL (a brand or common short form) and FORMER_CODE. Generated aliases are derived from the AI_column_catalog.entity_name columns at run time and not stored. |
| `AI_formula_reference` | Reference | Controlled migration and separately audited workbook import. | — | `2026-09-24 09:22:02+00:00` | Baseline only | Global reference catalog of calculation formulas for the orchestrator; entries document a formula, not a verified or executable implementation. |
| `AI_method_guide` | Reference | Regenerated by a forward migration whenever the guides in code change; never edited by hand. | — | `2026-10-09 05:36:34+00:00` | Baseline only | Model-facing menu and manual of the analysis paths (G1-G4) and session helpers: when to use and not, inputs, limits, what the backend checks, results, common errors and tested examples; bound to the code by guides_sha256. |
| `AI_metric_catalog` | System | A changed metric is a new metric_version through a forward migration; the old version is set inactive. | — | `2026-10-09 05:36:34+00:00` | Baseline only | Official metrics market-ai-orc's query_metric answers in one SQL Governor summary: source table, measure column, rule over time, dimensions, default row filter and meaning. Units and additivity are read from AI_column_catalog. |
| `AI_research_catalog` | Reference | Controlled migration and separately audited workbook import. | — | `2026-09-24 07:24:52+00:00` | Baseline only | Global reference catalog of research methods for the orchestrator; entries do not enable sandbox execution. |
| `AI_research_library` | Reference | Regenerated by a forward migration whenever the library in code changes; never edited by hand. | — | `2026-10-09 05:36:34+00:00` | Baseline only | Model-facing description of the eight Multi-Angle Research methods (roles, parameters, data requirements, interpretation, misuse warning), generated from the sandbox research library and bound to it by library_sha256. |
| `AI_research_run_audit` | System | INSERT once per run by the orchestrator; never updated or deleted by the application. | — | `2026-09-24 12:33:35+00:00` | Baseline only | Durable audit of market-ai-orc runs: the question, the final answer, its evidence label and gate outcome, and every experiment with its Research Governor decision, validation, evidence decision and fingerprints. |
| `AI_table_catalog` | Reference | Controlled migration or reviewed metadata change only. | — | `2026-09-22 16:55:06+00:00` | Baseline only | AI-facing master list and bounded-access contract for seven approved source and Feature tables. |
| `Analysis_Evidence` | System | Appended by evidence tools, with at most 25 items per request enforced by the backend. | — | `2026-09-13 15:02:15+00:00` | Baseline only | Compact reproducible evidence supporting material AI analysis claims. |
| `Analysis_Model_Call` | System | Inserted after every provider response; expired reasoning_details are cleared opportunistically while the audit row and decision summary remain. | — | `2026-09-14 03:49:36+00:00` | Baseline only | Per-provider-call audit containing usage, progressive tool exposure, a concise decision summary, and temporarily retained provider-returned reasoning. |
| `Analysis_Request` | System | Written and leased by market-ai-backend. | — | `2026-09-13 15:02:15+00:00` | Baseline only | Durable AI analysis request lifecycle, structured result, progressive tool exposure state, and token usage. |
| `Analysis_Step_Log` | System | Appended for each analysis step; large raw results and secrets are never stored. | — | `2026-09-13 15:02:15+00:00` | Baseline only | Audit record for every query, tool, compaction, or analytical step in an AI request. |
| `Analytics_Dataset_Snapshot` | System | Created only after catalog, row, byte and query-plan validation; expires within the configured short retention window. | — | `2026-09-14 07:39:52+00:00` | Baseline only | Metadata and retention state for immutable bounded raw or Feature analytical input snapshots stored in a private Railway bucket. |
| `Analytics_Job` | System | Backend submits idempotently by request/job label; isolated worker leases and completes or fails the job. | — | `2026-09-14 07:39:52+00:00` | Baseline only | Durable queue, lease, resource contract, result, and failure audit for separately authenticated query-sandbox and statistical-validation workers. |
| `Column_Catalog` | Reference | After approved column metadata changes | — | `2026-12-25 03:45:43.540309+00:00` | Tracked automatically | Physical column inventory and evidence-graded semantic definitions for tables registered in Table_Catalog. |
| `Database_Table_Status` | System | Automatic / daily documentation refresh | — | `2026-12-25 13:27:30+00:00` | System-managed | Tracks the data freshness, change time, and update pattern of each table. |
| `Equity_Market_Schedule` | Reference | Edit when the official market clock or correction policy changes. | — | `2026-10-20 14:07:00+00:00` | Baseline only | Equity market timezone, close, finality delay and correction-session policy. |
| `Feature04_Calculation_Log` | System | One terminal attempt row per claim, including partial and superseded results. | — | `2026-10-11 08:51:27+00:00` | Baseline only | Immutable Feature04 calculation attempt audit. |
| `Feature04_Calculation_Queue` | System | Final source changes coalesce the earliest dirty date per ticker and invalidate dependent checkpoints. | — | `2026-10-11 08:51:27+00:00` | Baseline only | Durable coalesced Feature04 work and lease state. |
| `Feature04_Calculation_State` | System | Written transactionally after a validated suffix; invalidated on/after a changed source date. | — | `2026-10-20 14:07:00+00:00` | Baseline only | Recent versioned Feature04 recursive and rolling state checkpoints. |
| `Feature04_Column_Status` | System | Worker advances only validated output bundles; expected NULL remains SUCCESS. | — | `2026-10-11 08:51:27+00:00` | Baseline only | Per-ticker per-output Feature04 readiness and failure state. |
| `Feature04_Notification_Outbox` | System | Worker inserts after terminal run; dispatcher retries independently of calculations. | — | `2026-10-11 08:51:27+00:00` | Baseline only | Durable Feature04 completion-notification work. |
| `Feature04_Retry_Request` | System | telegram-trigger stores the acknowledgement message ID; the worker records terminal status and telegram-monitor edits the same message. | — | `2026-10-11 08:51:27+00:00` | Baseline only | Audited owner Telegram failure-only retry request with editable acknowledgement and bounded five-session replay. |
| `Feature_01_Stock_Daily` | Feature | Explicit refresh routine after validated source changes; automatic price-cron integration is not active. | `2026-12-23` | `2026-12-24 20:15:42.369107+00:00` | Derived from Price_Stock_Indonesia_IDX | Daily per-ticker price, return, volatility, volume, and drawdown features. Universe-classified indices are not included: their rows are in Feature_01_Stock_Daily_INDEX (EXEC-M219). |
| `Feature_01_Stock_Daily_INDEX` | Feature | Explicit validated INDEX historical bootstrap; automatic daily routing is not enabled. | `2026-12-23` | `2026-10-25 15:52:57+00:00` | Baseline only | Dedicated index output. Daily per-ticker price, return, volatility, volume, and drawdown features. Includes universe-classified benchmark indices: missing index volume is NULL, and index price levels are in points. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap. |
| `Feature_01_Stock_Intraday` | Feature | From the first changed bar of each queued (ticker, timeframe) to the end of the series, after each daily load (idx-intraday-cron); history once by the backfill job. | — | `2026-10-31 16:14:51+00:00` | Baseline only | Feature 01 per intraday bar of the IDX stocks: returns, realized volatility, volume and price positioning over 1, 5, 20 and 60 bars of the row timeframe (5m, 15m, 1h, 4h), the formulas of Feature_01_Stock_Daily with one period = one bar; volatility annualised with sqrt(bars_per_year). No IHSG. Session completeness: join price_stock_idx_intraday_quality. |
| `Feature_01_Stock_Intraday_15m` | Unclassified | Unknown | — | `2026-10-31 16:14:51+00:00` | Baseline only | No description has been recorded. |
| `Feature_01_Stock_Intraday_1h` | Unclassified | Unknown | — | `2026-10-31 16:14:51+00:00` | Baseline only | No description has been recorded. |
| `Feature_01_Stock_Intraday_4h` | Unclassified | Unknown | — | `2026-10-31 16:14:51+00:00` | Baseline only | No description has been recorded. |
| `Feature_01_Stock_Intraday_5m` | Unclassified | Unknown | — | `2026-10-31 16:14:51+00:00` | Baseline only | No description has been recorded. |
| `Feature_02_Broker_Rolling` | Feature | Validated full v2 backfill. No automatic Feature 02 worker is deployed; rebuild affected tickers after Broker Summary changes. From 2026-11-05 (EXEC-UNIVERSE-BROKER S2) only tickers of IDX_Stock_Universe are computed; rows already stored for codes outside the universe (codes not four letters up to 2026-08-31, four-letter codes outside the universe) are kept and no longer refreshed. | `2026-12-23` | `2026-12-24 06:49:57.255147+00:00` | Derived from IDX_Broker_Summary; Investor-Type Feature 02 v2 refresh is manual | Validated daily and rolling broker flows by source ticker, broker, Investor Type, Market Board and transaction date. Investor Type is exact source investor identity; broker_classification remains current profile metadata. |
| `Feature_02_Broker_Rolling_INDEX` | Feature | Explicit validated INDEX historical bootstrap; automatic daily routing is not enabled. | `2026-12-23` | `2026-10-25 15:52:57+00:00` | Baseline only | Dedicated index output. Validated daily and rolling broker flows by source ticker, broker, Investor Type, Market Board and transaction date. Investor Type is exact source investor identity; broker_classification remains current profile metadata. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap. |
| `Feature_03_Stock_Broker_Daily` | Feature | Full v2 rebuild after Feature 02 Investor-Type cutover. Refresh affected date/tickers after valid Feature 02 refresh; no automatic Feature 03 worker is deployed. From 2026-11-05 (EXEC-UNIVERSE-BROKER S2) only tickers of IDX_Stock_Universe are computed; rows already stored for codes outside the universe (codes not four letters up to 2026-08-31, four-letter codes outside the universe) are kept and no longer refreshed. | `2026-12-23` | `2026-12-24 06:50:09.856761+00:00` | Derived from Investor-Type Feature_02_Broker_Rolling; Feature 03 v2 refresh is manual | Validated stock-level daily broker breadth, source-Investor-Type flows, current broker-profile classified flows, dominant brokers and net-flow concentration; Market Boards remain separate. |
| `Feature_03_Stock_Broker_Daily_INDEX` | Feature | Explicit validated INDEX historical bootstrap; automatic daily routing is not enabled. | `2026-12-23` | `2026-10-25 15:52:57+00:00` | Baseline only | Dedicated index output. Validated stock-level daily broker breadth, source-Investor-Type flows, current broker-profile classified flows, dominant brokers and net-flow concentration; Market Boards remain separate. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap. |
| `Feature_04_Technical_Indicator` | Feature | Committed final source changes recalculate only the affected suffix from a compatible prior checkpoint. | `2026-12-25` | `2026-12-25 10:03:57.608485+00:00` | Derived from price rows; changes queued and tracked per ticker | Cross-asset Daily close and technical indicators calculated from final source prices with exact checkpointed suffix refresh. |
| `Feature_04_Technical_Indicator_INDEX` | Feature | Explicit validated INDEX historical bootstrap; automatic daily routing is not enabled. | `2026-12-23` | `2026-10-25 15:52:57+00:00` | Baseline only | Dedicated index output. Cross-asset Daily close and technical indicators calculated from final source prices with exact checkpointed suffix refresh. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap. |
| `Feature_04_Technical_Indicator_Intraday` | Feature | New bars from the stored state of each queued series after each daily load; a change at or before the last calculated bar recalculates the whole series; history once by the backfill job (full calculation). | — | `2026-10-31 16:14:51+00:00` | Baseline only | Feature 04 per intraday bar of the IDX stocks: the technical indicators, TA-Lib candlestick codes and SMI swing state of Feature_04_Technical_Indicator computed by the same engine (features/feature04/engine.py, incremental.py) with one period = one bar of the row timeframe (5m, 15m, 1h, 4h). No IHSG. calculation_version per series in feature04_intraday_state. |
| `Feature_04_Technical_Indicator_Intraday_15m` | Unclassified | Unknown | — | `2026-10-31 16:14:51+00:00` | Baseline only | No description has been recorded. |
| `Feature_04_Technical_Indicator_Intraday_1h` | Unclassified | Unknown | — | `2026-10-31 16:14:51+00:00` | Baseline only | No description has been recorded. |
| `Feature_04_Technical_Indicator_Intraday_4h` | Unclassified | Unknown | — | `2026-10-31 16:14:51+00:00` | Baseline only | No description has been recorded. |
| `Feature_04_Technical_Indicator_Intraday_5m` | Unclassified | Unknown | — | `2026-10-31 16:14:51+00:00` | Baseline only | No description has been recorded. |
| `Feature_05_Foreign_Domestic_Broker_Detail` | Feature | refresh_feature_05(date range, tickers) after the IDX_Broker_Summary load for the same dates (the load carries buy_freq and sell_freq) From 2026-11-05 (EXEC-UNIVERSE-BROKER S2) only tickers of IDX_Stock_Universe are computed; rows already stored for codes outside the universe (codes not four letters up to 2026-08-31, four-letter codes outside the universe) are kept and no longer refreshed. | `2026-12-23` | `2026-10-25 15:52:57+00:00` | Baseline only | Broker-level daily buy/sell value, lots and frequency by investor type and board; the only source of Feature 06. |
| `Feature_05_Foreign_Domestic_Broker_Detail_INDEX` | Feature | Explicit validated INDEX historical bootstrap; automatic daily routing is not enabled. | `2026-12-23` | `2026-10-25 15:52:57+00:00` | Baseline only | Dedicated index output. Broker-level daily buy/sell value, lots and frequency by investor type and board; the only source of Feature 06. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap. |
| `Feature_06_Foreign_Domestic` | Feature | refresh_feature_06(ticker, first changed date) after refresh_feature_05; reads 312 prior sessions From 2026-11-05 (EXEC-UNIVERSE-BROKER S2) only tickers of IDX_Stock_Universe are computed; rows already stored for codes outside the universe (codes not four letters up to 2026-08-31, four-letter codes outside the universe) are kept and no longer refreshed. | `2026-12-23` | `2026-10-25 15:52:57+00:00` | Baseline only | Stock-level foreign/domestic flow, persistence, z-scores and percentiles, strength and frequency analytics per ticker, board and date. |
| `Feature_06_Foreign_Domestic_INDEX` | Feature | Explicit validated INDEX historical bootstrap; automatic daily routing is not enabled. | `2026-12-23` | `2026-10-25 15:52:57+00:00` | Baseline only | Dedicated index output. Stock-level foreign/domestic flow, persistence, z-scores and percentiles, strength and frequency analytics per ticker, board and date. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap. |
| `Feature_07_Radar_Filter` | Reference | Changed only by a migration with a new rule version | — | `2026-12-13 16:41:41+00:00` | Baseline only | The Radar's filters: board column, English name, question, reading warning and sort key, per rule version. |
| `Feature_07_Radar_Gate` | Feature | refresh_feature_07_day(date) for every date from the first changed one, in date order | `2026-12-23` | `2026-12-13 16:41:41+00:00` | Baseline only | Per result date, the G2 universe size and the Broad/Liquid cut-offs of 5-session Regular buying. |
| `Feature_07_Radar_Measure` | Feature | refresh_feature_07(ticker, first changed date) after refresh_feature_06; reads the 400 sessions before; stockbit-updater refresh_radar at the end of a broker round | `2026-12-23` | `2026-12-13 16:41:41+00:00` | Baseline only | Radar measures per universe ticker and Regular session: the 5-session foreign flow, its changes and own-year ranks, broker-class flow, broker concentration, the one-day spike, and the date's universe, gates and cross-stock ranks (SCREENER_LIBRARY.md filters S1, S2, S3, S6, S6-delta, S7, S8). |
| `Feature_07_Radar_Result` | Feature | refresh_feature_07_day(date) for every date from the first changed one, in date order | `2026-12-23` | `2026-12-13 16:41:41+00:00` | Baseline only | Per result date, filter, level and gate: the stocks that pass (hit), miss one condition (near) or no longer pass (left), with the met conditions, run of days, sort value and outlier note. |
| `Feature_07_Radar_Rule` | Reference | Changed only by a migration with a new rule version | — | `2026-12-13 16:41:41+00:00` | Baseline only | Every condition of every Radar filter with its threshold per level and its English label; the only place a threshold lives. |
| `Feature_08_Group_Daily` | Feature | refresh_feature_08_day(date) after feature-04-worker finalizes an equity run (the correction window of market dates up to the newest, in date order); the backfill job fills every market date from 2021-01-25 in order. A new weight basis needs a recompute of every date. Since 2026-12-15 the weights are market capitalisation (migration 20261214_005); every date from 2021-01-25 was recomputed on them (DATABASE_CHANGELOG 2026-12-15). | `2026-12-23` | `2026-12-13 16:41:41+00:00` | Baseline only | Sector Analysis group aggregates per market date: for the market (IHSG, every common stock), the 11 IDX sectors and the IDX-IC industries, the members with a final daily close, the stocks above their EMA50 and EMA200 (Feature 04), advancers, unchanged and decliners, the sum of the members' weights (market capitalisation since 2026-12-15: feature_08_weight = stock_market_cap, every date recomputed), the weighted daily return and a chain-linked index level (first date 100). Sector breadth, industry index, EMA50 EMA200 breadth history. |
| `Feature_09_Broker_Basis` | Feature | Replaced by refresh_feature_09(date, jsonb) with every decision terminal-publisher holds after measuring the broker basis of its run (EXEC-BACKTEST-REVAMP P9); NULL keeps it. | — | `2026-12-13 16:41:41+00:00` | Baseline only | Broker P&L broker basis: per corporate action of a stock (split, reverse split, bonus share, rights issue, stock dividend) from 2025-01-02 to the broker date, the decision of terminal-publisher's broker_basis whether the published prices carry the action while the broker lots do not (terms, with the lot factor), or both are on one basis (same), or it is not decided yet (pending) or cannot be (unresolved). When the broker lots of a split, reverse split or bonus share change basis on a session before its ex date (a broker range downloaded again after the action), that session has a terms row of its own with the action's factor (a broker step row) and the action's row reads same. |
| `Feature_09_Broker_Position` | Feature | refresh_feature_09(date, jsonb) by terminal-publisher when the broker date, a broker round, the prices of the window or the basis decisions change; every row of the previous date is replaced. | `2026-12-23` | `2026-12-13 16:41:41+00:00` | Baseline only | Broker P&L per broker-side: for every common stock, broker and investor type (domestic or foreign client) and each preset period (20D, 1M, 3M, 6M, YTD) ending on the newest broker date, the inventory walk from 0 lots on the period's first session over the Regular board: lots held, average cost, buys, sells, potential realized and unrealized P&L at the close, rupiah traded on down and up days, status underwater or in profit, dominant behaviour (add or sell on dip or rally) and the net value per traded session. Broker holdings, broker average cost, broker profit and loss, trapped brokers. |
| `Feature_09_Broker_Series` | Feature | refresh_feature_09(date, jsonb) with the Position rows; every row of the previous date is replaced. | `2026-12-23` | `2026-12-13 16:41:41+00:00` | Baseline only | Broker P&L per stock and preset period ending on the newest broker date: the last close, the price change over the period, the traded value (Regular board broker buy value) and per session the daily return and traded value, the stock-level inputs of the Broker P&L figures. |
| `Feature_09_Broker_Stock` | Feature | refresh_feature_09(date, jsonb) through feature_09_stock_figures after the Position and Series rows; every row of the previous date is replaced. | `2026-12-23` | `2026-12-13 16:41:41+00:00` | Baseline only | Broker P&L per stock, preset period and default filter (investor all, domestic or foreign; show all, underwater or in profit) on the newest broker date: the brokers underwater and in profit, their loss, gain and cost, potential realized and unrealized P&L, nearest underwater cost, domestic and foreign split, lots held and their cost, group net lots and value, traded value, up share, Corr. (daily return against net value over traded value) and the price change. |
| `Feature_Calculation_Log` | System | The Feature 01 worker records one completed result for every claimed queue item, including retries, superseded items and expired leases; a claim of several items of one ticker writes one row per item (rows_refreshed on the first). | `2026-12-23` | `2026-12-24 20:15:44.433526+00:00` | Derived from attempt log rows | Completed attempt and retry history for Feature 01 calculation work. |
| `Feature_Calculation_Queue` | System | A price-row trigger transactionally creates/reopens work; a separate worker claims the due items of one ticker together, calculates (one item: its row and the 120 following; several: the whole ticker once), retries, and completes them. | `2026-12-23` | `2026-12-24 20:15:39.749723+00:00` | Derived from queue rows | Durable pending and completed Feature 01 calculation work per changed source candle. |
| `Feature_Catalog` | Reference | Updated by a forward-only migration after a Feature definition or physical schema change. | — | `2026-12-24 20:27:53.410915+00:00` | Tracked automatically | Versioned, machine-readable formula, interpretation, recommended-use, misuse, availability, point-in-time safety and validation-evidence contract for every validated Feature column. |
| `Feature_Index_Entity` | Reference | Changed only by a migration: a new INDEX entity is a new row (its ticker, kind, member source, has_price, rows_from). | — | `2026-12-13 16:41:41+00:00` | Baseline only | The entities whose rows the *_INDEX Feature tables may hold, one row per INDEX ticker, and how their members are found: IHSG (MARKET) every source symbol of IDX_Broker_Summary; an INDEX the stocks of its Stockbit list (Stock_List_Member_History, point in time); a SECTOR the stocks of that IDX_Stock_Universe Sector (IDX_Stock_Universe_History, point in time); a GROUP (KONGLO) the stocks of its Stockbit list, without a price. has_price says whether Feature 01 and 04 exist; rows_from is the first date of its feature rows (earlier sessions are staging only). |
| `Feature_Relationship_Catalog` | Reference | Updated by forward-only migration when a safe Feature relationship is validated. | — | `2026-09-13 15:02:15+00:00` | Baseline only | Versioned safe-join and grain contracts between verified Feature tables. |
| `Feature_Status` | System | Price enqueue and worker transitions reconcile the per-ticker summary; SUCCESS follows validated completion only. | `2026-12-23` | `2026-12-24 20:15:39.749723+00:00` | Derived from per-ticker status rows | Current Feature 01 calculation freshness and outstanding-work summary per ticker. |
| `Feature_Vocabulary` | Reference | Explicit schema/semantic release synchronization, never daily price computation. Frontend API and AI onboarding remain separate. | — | `2026-10-25 15:52:57+00:00` | Baseline only | Reviewed frontend names, formulas, units, definitions and interpretations for physical stock and INDEX Feature01/02/03/05/06 columns; Feature04 excluded. |
| `Fixed_Income_Market_Schedule` | Reference | Edit a market row when its official session clock or provider daily-bar label convention changes; cron UTC schedules are maintained in Railway. | — | `2026-10-12 02:33:20+00:00` | Baseline only | Fixed-income market close/finality policy and verified provider timezone, session and observation-date mapping. |
| `Golden_Analysis_Test` | System | Definitions are added or versioned by forward-only migrations; material expectations are never overwritten. | — | `2026-09-13 15:08:56+00:00` | Baseline only | Versioned analytical regression-test definitions with reproducible conditions and tolerances. |
| `Golden_Analysis_Test_Result` | System | Inserted after each golden test and retained for regression trend comparison. | — | `2026-09-13 15:08:56+00:00` | Baseline only | Per-test correctness, methodology, evidence, warning, latency and token outcome. |
| `Golden_Analysis_Test_Run` | System | Inserted at suite start and finalized after all selected tests reach terminal status. | — | `2026-09-13 15:08:56+00:00` | Baseline only | Historical execution record for one complete golden analytical regression suite. |
| `IDX_Broker_Profile` | Reference | Updated when broker reference data or broker usage classification changes. | — | `2026-09-10 07:23:34.854803+00:00` | Tracked automatically | Broker code and name, domestic/foreign type, and usage profile such as Institutional-heavy, Retail-heavy, Mixed, or Niche. |
| `IDX_Broker_Profile_History` | Reference | Appended by the capture after every write statement on IDX_Broker_Profile (a change supersedes the open version and records the new one; a missing key is only counted) and by public.correct_broker_profile_history for documented corrections. Rows are never deleted. | — | `2026-10-09 05:36:34+00:00` | Baseline; exact changes tracked from this time forward | Point-in-time (bitemporal) history of the tracked IDX_Broker_Profile attributes (broker_name, broker_type, broker_classification), captured by Saniti from the first capture onward. Current knowledge is recorded_to IS NULL; superseded knowledge is kept. |
| `IDX_Broker_Summary` | Transactional | Loaded by the Stockbit broker backfill or subsequent daily broker ingestion. | `2026-12-23` | `2026-09-09 14:41:15.160142+00:00` | Derived from table data and load log | Daily broker buy/sell values and lots by symbol, broker, investor type, and market board. |
| `IDX_Shares_History` | Reference | DAILY rows by idx-price-cron after each daily or recovery run; FQ and FY rows by the same run when TradingView's history differs from the newest stored version, and by the history job of EXEC-MCAP M3. | — | `2026-12-15 17:02:54+00:00` | Baseline only | Share counts and float shares of IDX tickers as TradingView gives them: the daily snapshot of the market cap ingest (DAILY), quarter ends (FQ) and year ends (FY). One version per fetch that changed a period, so TradingView's re-basing after a split stays visible. The market_cap and free_float_pct of Price_Stock_Indonesia_IDX are derived from it. |
| `IDX_Stock_Flow_Daily` | Source | Backfill from the pulled files (load_full_day.py), then a step of the Stockbit round after the broker load (EXEC-STOCKBIT-FLOW F4, not built yet): idempotent upsert on the key. | `2026-12-23` | `2026-12-25 13:27:30+00:00` | Baseline only | Daily trade flow per IDX code on the Regular board: the day's trades split by the side whose order came last. buy_* are the aggressive buys (the buy order came last: the buyer took the offer), sell_* the aggressive sells. The whole day, the opening and closing auctions included. Lots are as traded (not restated after a split). |
| `IDX_Stock_Universe` | Reference | Updated when the listed universe or classifications change. | — | `2026-11-15 07:59:59.244802+00:00` | Tracked automatically | Current Indonesian listed-security universe, ticker identity, and classifications. |
| `IDX_Stock_Universe_History` | Reference | Appended by the capture after every write statement on IDX_Stock_Universe (a change supersedes the open version and records the new one; a missing key is only counted) and by public.correct_stock_universe_history for documented corrections. Rows are never deleted. | — | `2026-11-15 07:59:59.250916+00:00` | Tracked automatically | Point-in-time (bitemporal) history of the tracked IDX_Stock_Universe attributes (Company Name, Exchange, Security Type, Type Specs, Is Common Stock, ISIN, Sector, Industry), captured by Saniti from the first capture onward. Current knowledge is recorded_to IS NULL; superseded knowledge is kept. |
| `Monitoring_Feature04` | Monitoring | Price writer opens/seals automatic runs; worker finalizes; monitor records price delivery. | — | `2026-10-11 08:51:27+00:00` | Baseline only | Feature04 automatic/retry batch summary and notification ordering gate. |
| `Monitoring_Feature04_Ticker` | Monitoring | Trigger records required generation; worker records terminal result. | — | `2026-10-11 08:51:27+00:00` | Baseline only | Per-ticker membership and outcome of a Feature04 execution. |
| `Monitoring_Fixed_Income` | Monitoring | One row is inserted after every market-specific daily/recovery attempt. | `2026-12-25` | `2026-12-25 11:04:06.130735+00:00` | Derived from fixed-income cron monitoring rows | One market-specific fixed-income daily or recovery execution summary. |
| `Monitoring_Price_ALL` | System | Written after each DAILY or RECOVERY price execution. | `2026-12-25` | `2026-12-25 10:42:28.388282+00:00` | Derived from monitoring rows | Per-execution grouped outcomes and completeness of DAILY and RECOVERY price runs. |
| `Monitoring_Stockbit_Update` | Monitoring | Inserted RUNNING when a round starts and finished once per round (each deploy of stockbit-updater). | `2026-12-24` | `2026-10-25 18:14:05+00:00` | Baseline only | One row per round of the stockbit-updater service: mode, status, token expiry, Broker Summary dates and rows loaded, Feature 02/03/05/06 and INDEX refresh results, Stockbit corporate action and insider reload, error. |
| `Price_Fixed_Income` | Source | Market-specific daily and recovery jobs re-query the latest completed session; only exact final candles are material-upserted. | `2026-12-25` | `2026-12-25 10:03:55.861273+00:00` | Latest date and write time derived from fixed-income observations | Final daily fixed-income OHLC observations with source-bar and market-close finality evidence. |
| `Price_Stock_Indonesia_IDX` | Transactional | Market-aware daily/recovery jobs material-upsert exact final candles; recovery re-verifies configured recent sessions. | `2026-12-23` | `2026-12-24 20:21:17.316458+00:00` | Latest date derived; future changes tracked automatically | Final daily Indonesian equity OHLCV observations with market-close finality evidence. Includes universe-classified benchmark indices: missing index volume is NULL, and index price levels are in points. |
| `Reference_History_Capture_Log` | System | Inserted by every capture and correction; a failed trigger capture writes status FAILED with its error and leaves the reference load unaffected. | — | `2026-11-15 07:59:59.251597+00:00` | Tracked automatically | One row per capture of IDX_Stock_Universe or IDX_Broker_Profile into its history (trigger, initial, manual or correction): changed and new versions, keys absent from the load, and the error of a failed capture. |
| `Stock_List` | Reference | Seeded by the migration (66 lists); member_count, first_seen_at and last_seen_at set by every complete stockbit-updater round. | — | `2026-11-09 11:04:47+00:00` | Baseline only | The Stockbit stock groups (KONGLO: companies Stockbit links to one owner or controller) and Indeks lists (indices) the user chose, one row per list with its plain Indonesian definition, review status and, for indices that carry it in their name, the expected member count. |
| `Stock_List_Load_Log` | Monitoring | One row per round: written by apply_stock_list_snapshot (SUCCESS, NO_CHANGE) or by stock_lists.py when the round is refused (FAILED). | — | `2026-11-09 11:04:47+00:00` | Baseline only | One row per stock list round of stockbit-updater: SUCCESS (members changed), NO_CHANGE or FAILED (nothing written, error says why), counts, the changes per list and the lists Stockbit shows outside the 66 chosen. |
| `Stock_List_Member` | Reference | Replaced list by list by apply_stock_list_snapshot in every complete stockbit-updater round: members that left are deleted (their history is kept), new ones inserted, last_seen_date moved to the round date. | — | `2026-11-09 11:04:47+00:00` | Baseline only | Current members of each Stock_List as Stockbit showed them in the last complete stockbit-updater round: one row per list and ticker, with Stockbit's order and name. A ticker may be in several lists and need not be in IDX_Stock_Universe (suspended stocks stay listed). |
| `Stock_List_Member_History` | Reference | Written only by apply_stock_list_snapshot: an entering ticker opens a version valid from the round date; a leaving one closes it at the round date; superseded knowledge is kept (recorded_to), never deleted. | — | `2026-11-09 11:04:47+00:00` | Baseline only | Point-in-time membership of each Stockbit list and ticker recorded by Saniti from its first capture onward: valid_from/valid_to effective interval, recorded_from/recorded_to knowledge interval, pit_valid_from/pit_valid_to the validity a dated join uses. Holds nothing before the first capture. |
| `Table_Catalog` | Reference | After approved table metadata changes | — | `2026-12-25 03:45:43.534063+00:00` | Tracked automatically | Curated meanings, grain, provenance, and update contracts for approved public data tables; not a freshness monitor. |
| `Telegram_Command_Log` | System | Written when an authorized Telegram command is received. | — | `2026-12-13 06:53:24.289078+00:00` | Tracked automatically | Inbound Telegram command audit and duplicate-prevention ledger. |
| `Telegram_Notification_Log` | System | telegram-monitor inserts or reclaims a delivery identity, then records sent or edited Telegram message IDs and failures. | — | `2026-12-25 12:07:29.401295+00:00` | Tracked automatically | Outbound Telegram delivery and edit ledger for execution-level price results and logical Feature04 market/date or retry results. |
| `Tool_Catalog` | Reference | Updated with backend/worker releases; runtime configuration is the enforcement authority. | — | `2026-09-13 15:02:15+00:00` | Baseline only | Versioned generic AI tool metadata, activation state, schemas, and advertised operational ceilings. |
| `Universe_Equity_Description` | Reference | Updated when equity descriptions or classifications change. | — | `2026-11-05 10:04:34.755637+00:00` | Tracked automatically | Issuer descriptions and TradingView/curated sector and industry classifications. |
| `Universe_Fixed_income` | Reference | Universe rows supply every source symbol and unit; the loader contains no ticker roster. | — | `2026-10-11 14:01:27.117686+00:00` | Baseline only | Approved fixed-income series with explicit source symbol, unit and market-country membership. |
| `broker_summary_date_quality` | System | Recomputed by the IDX_Broker_Summary statement triggers for every inserted, updated or deleted date; filled for history by the backfill job of 2026-10-29. | `2026-12-23` | `2026-10-29 19:22:23+00:00` | Baseline only | Completeness of each IDX_Broker_Summary trade date after every write: brokers, stocks and frequency share of the stock rows against the 20 earlier dates whose check passed, and whether the non-stock symbols vanished; status COMPLETE, INCOMPLETE or UNCHECKED with a plain Indonesian remark. Row counts are recorded, not checked (they move with activity). Loads are never refused. |
| `edge_algo_day` | Derived | refresh_edge_algo(date, text, jsonb, text[]) by terminal-publisher after the broker data is in: the new sessions of each stock (a new pick on the first session of a month), a corrected stock from the corrected date; the first build in mode full. | — | `2026-12-24 08:24:12+00:00` | Baseline only | EDGE algo per session (FUTURE_PLAN EDGE-ALGO-FLOW): the adjusted return, the traded value, the net value of the followers and absorbers of the pick in force, the value the price explains, the 10-session gap, the style switch, the correlation break, the members below their own cost and the valley divergence with their marks. Descriptive lines of the Terminal's Flow Timeline, not signals. |
| `edge_algo_member` | Derived | refresh_edge_algo(date, text, jsonb, text[]) by terminal-publisher after the broker data is in: the new sessions of each stock (a new pick on the first session of a month), a corrected stock from the corrected date; the first build in mode full. | — | `2026-12-24 08:24:12+00:00` | Baseline only | EDGE algo members (FUTURE_PLAN EDGE-ALGO-FLOW): the brokers on one investor side chosen by each pick: followers (their net buying moves with the price), absorbers (against it) and style-switch candidates, each with its rank, Corr. and share of activity. |
| `edge_algo_pick` | Derived | refresh_edge_algo(date, text, jsonb, text[]) by terminal-publisher after the broker data is in: the new sessions of each stock (a new pick on the first session of a month), a corrected stock from the corrected date; the first build in mode full. | — | `2026-12-24 08:24:12+00:00` | Baseline only | EDGE algo picks (FUTURE_PLAN EDGE-ALGO-FLOW): per common stock, on the first session of each calendar month, the members chosen from the 250 sessions before it (Regular board) to follow the price, with the gate status (ok, short_history under 120 sessions, few_members under 3 followers) and the followers' fit against the return (a, b, residual SD). |
| `feature04_backfill_log` | Monitoring | Manual serial runner; completed output and audit committed together; failed ticker rolls back. | `2026-10-23` | `2026-10-23 16:21:35.766900+00:00` | Derived from completed atomic ticker loads; manual execution only | Atomic Feature04 per-run/ticker historical calculation audit and resumable extraction/output fingerprints. |
| `feature04_intraday_state` | System | Replaced after every calculation of the series. | — | `2026-10-31 16:14:51+00:00` | Baseline only | Incremental Feature 04 state after the last calculated bar of each intraday series (ticker, timeframe): bars counted, last bar_time, engine state and calculation_version. |
| `idx_event_annotation` | Transactional | Rebuilt by refresh_idx_event_annotation() at the end of every Stockbit event load (stockbit-updater round or apps/stockbit-event-annotation job), in the same transaction. | — | `2026-10-25 18:14:05+00:00` | Baseline only | Corporate actions (type, dates and terms: cum, ex, record and pay dates, period start and end, amount per share, currency, old:new ratio, meeting or expose time and venue, warrant exercise period, tender share of capital and shares sought) and insider transactions (action, holder, broker, current percent, change percent, quality flag, origin IDX/KSEI) of IDX stocks; the annotation source of EDGE price charts and the event table the AI reads. |
| `idx_event_annotation_terms_map` | Reference | Changed by migration when Stockbit adds an action type or key; read on every refresh_idx_event_annotation(). | — | `2026-10-26 08:58:47+00:00` | Baseline only | Which Stockbit corporate action payload key fills which term column of idx_event_annotation (amount_per_share, currency, ratio_old, ratio_new, event_time, venue, exercise_start, exercise_end, offer_pct, offer_shares), per action type. |
| `idx_stockbit_backfill_status` | System | Written by the date-first backfill between 2026-10-11 and 2026-10-15; every date completed; no job writes it now. | `2026-10-09` | `2026-10-12 02:33:20+00:00` | Baseline only | Per-date control of the date-first Stockbit Broker Summary backfill of 2016-2026 (the user's importer, before the ticker-first import of stockbit_full_broker_import_status): state, filter and request counts, rows written, attempts, error. |
| `idx_stockbit_value_corrections` | System | Inserted once per correction the user approves; 10 rows written 2026-10-15. | `2017-02-07` | `2026-10-20 14:07:00+00:00` | Baseline only | Audit of user-approved corrections to Stockbit Broker Summary values: per trade date, ticker and investor type the summary row before and after, the per-broker patches, the raw source rows and the reason. Holds the BHIT negative-value correction (USER_APPROVED_ABS_BHIT_20261016: negative raw trade values made positive per user instruction; not independently source-verified). |
| `intraday_feature_queue` | System | Written with the bars (earliest changed bar kept); worked by the feature step of idx-intraday-cron; a FAILED item is retried by the next run. | — | `2026-10-31 16:14:51+00:00` | Baseline only | Intraday feature work: per (ticker, timeframe) the first bar the loader changed since the last calculation, with status PENDING, DONE or FAILED, attempts and the last error. |
| `intraday_publish_change` | System | Written with the bars in the same statement; changed_from keeps the earliest bar written within the last 14 days (an older record is replaced); read by terminal-publisher. | — | `2026-11-01 09:10:29+00:00` | Baseline only | Per ticker and timeframe the first intraday bar the loader wrote (inserted or changed) since the last publication, and when: the change record terminal-publisher reads to republish only the intraday files that changed. IHSG included. |
| `price_scale_break` | System | Written by idx-price-cron after each daily or manual run (check_scale_breaks): a break found opens a row or updates the open one; an open row is resolved when the bars compared reach its old_through and equal TradingView. Read by terminal-publisher and idx-intraday-cron. | — | `2026-12-15 17:02:54+00:00` | Baseline only | Per ticker and timeframe the price breaks the daily price job found: the stored closes up to old_through are on another scale than TradingView's history (a split, bonus share or rights issue TradingView applied after the bars were stored), with the ratio stored / TradingView. Open while resolved_on is NULL. |
| `price_stock_idx_intraday` | Transactional | Daily after the IDX close plus finality delay (cron idx-intraday-cron), upsert on the key; history once by --mode backfill. A changed bar is updated in place; ingestion_time moves only for a changed or new bar. | — | `2026-10-31 14:05:55+00:00` | Baseline only | Intraday OHLCV bars of the IDX stocks and IHSG at 5m, 15m, 1h and 4h (TradingView). Stocks split-adjusted as TradingView gives them at load time, IHSG unadjusted (column adjustment). Since 2024-12-09 the bars leave out the pre-opening auction, so the first open, the high or low and the session volume can differ from the daily candle (volume median 99.8 %, as low as 68 % on extreme days; before that date equal in 96 % of sessions); the last close equals the daily close apart from closing-auction ticks: never derive the daily candle from these bars or the reverse. Depth from the source: 5m from 2026-07-13, 15m from 2025-11-03, 1h from 2023-01-02, 4h from 2020-01-01, then collected every day. Partitioned by timeframe. |
| `price_stock_idx_intraday_15m` | Unclassified | Unknown | — | `2026-10-31 14:05:55+00:00` | Baseline only | No description has been recorded. |
| `price_stock_idx_intraday_1h` | Unclassified | Unknown | — | `2026-10-31 14:05:55+00:00` | Baseline only | No description has been recorded. |
| `price_stock_idx_intraday_4h` | Unclassified | Unknown | — | `2026-10-31 14:05:55+00:00` | Baseline only | No description has been recorded. |
| `price_stock_idx_intraday_5m` | Unclassified | Unknown | — | `2026-10-31 14:05:55+00:00` | Baseline only | No description has been recorded. |
| `price_stock_idx_intraday_quality` | System | Recomputed by remark_intraday_sessions(timeframe, from, to) for the sessions every load wrote; the sessions are the dates of the universe index daily candles, so a session without bars is flagged too. | — | `2026-10-31 14:05:55+00:00` | Baseline only | Completeness of each timeframe and session of price_stock_idx_intraday after every write. Stocks with bars against the daily table's stocks with a final candle and volume > 0 that date (short by more than max(5, 2 %) fails); median bars per stock and IHSG bars against the 20 earlier sessions of the same day class (Friday or not) whose check did not fail. Sessions before the timeframe's depth start (derived: the latest first session among stocks whose intraday history is cut by the source) are BEFORE_DEPTH. Status COMPLETE, INCOMPLETE, UNCHECKED or BEFORE_DEPTH with a plain Indonesian remark. Loads are never refused. |
| `stockbit_broker_summary_load_log` | System | Updated by each broker-summary load attempt. | `2026-08-31` | `2026-09-09 16:55:55.713468+00:00` | Derived from load log | Per-trading-date Stockbit broker-summary load progress, retries, and review state. |
| `stockbit_corporate_action` | Transactional | Ad hoc on user request: full pull of every type and year, reconciled (new inserted, changed updated, absent marked source_removed_at); UPDATE_TABLE.md. | — | `2026-10-25 18:14:05+00:00` | Baseline only | Stockbit corporate actions of IDX listed securities: dividend, stock split, reverse split, bonus share, rights issue, warrant (structured warrants on their underlying ticker), tender offer, RUPS and public expose. Typed key dates plus the verbatim Stockbit row. |
| `stockbit_full_broker_import_status` | System | Written fetching, completed or failed by each import of a date. | `2026-12-23` | `2026-10-25 15:52:57+00:00` | Baseline only | Per-date control of the ticker-first Broker Summary import (the user's importer, then stockbit-updater): manifest hash of the symbol list, state, expected and completed symbols, rows, anomaly symbols, heartbeat, error. |
| `stockbit_insider_transaction` | Transactional | Ad hoc on user request: full pull per ticker, reconciled (new inserted, changed updated, absent marked source_removed_at); UPDATE_TABLE.md. | — | `2026-10-25 18:14:05+00:00` | Baseline only | Stockbit insider and major holder share movements of IDX stocks (IDX insider reports and KSEI 5% holder changes): holder, role, nationality, broker, shares before/after/change, ownership percent, price, value, origin. |
| `terminal_publish_signal` | System | Inserted once per loader run by telegram-monitor when the loader's completion notice arrives (unique source, execution_id); trigger_status records the Run Now; read by terminal-publisher. | — | `2026-11-05 09:29:01+00:00` | Baseline only | One row per finished loader run that changed data (price, fixed income, intraday, broker round): the signal that its tables are full, after which terminal-publisher runs (Run Now by telegram-monitor). |

## Logical relationships

These relationships are documented for analysis but are not enforced as PostgreSQL foreign keys.

| From | To | Relationship | Notes |
|---|---|---|---|
| `Table_Catalog.(table_schema, table_name)` | `Approved physical public tables` | Governed semantic reference | Exactly the approved table set is registered; Database_Table_Status remains a separate freshness monitor. |
| `Column_Catalog.(table_schema, table_name)` | `Table_Catalog.(table_schema, table_name)` | Enforced foreign key | Each cataloged physical column belongs to a registered table; physical facts are reconciled from PostgreSQL. |
| `IDX_Broker_Summary."Broker"` | `IDX_Broker_Profile.broker_code` | Logical | Broker activity uses the broker-code reference. No database foreign key is enforced. |
| `IDX_Broker_Summary."Symbol"` | `IDX_Stock_Universe."Ticker"` | Logical | Broker activity symbols map to the stock universe when a matching ticker exists. No database foreign key is enforced. |
| `Universe_Equity_Description."Ticker"` | `IDX_Stock_Universe."Ticker"` | Logical one-to-one by ticker | Both reference tables describe the same listed security when a matching ticker exists. No database foreign key is enforced. |
| `Price_Stock_Indonesia_IDX.ticker` | `IDX_Stock_Universe."Ticker"` | Logical many-to-one by ticker | Daily price rows map to the stock universe when a matching ticker exists. No database foreign key is enforced. |
| `Feature_01_Stock_Daily.(ticker, date)` | `Price_Stock_Indonesia_IDX.(ticker, date)` | Logical one-to-one by ticker and trading date | Each feature row is derived from exactly one available price candle. No database foreign key is enforced. |
| `Feature_01_Stock_Daily.ticker` | `IDX_Stock_Universe."Ticker"` | Logical many-to-one by ticker | Feature classifications use the current Sector and Industry values from the stock universe. No database foreign key is enforced. |
| `Feature_Catalog.(feature_table, feature_column)` | `Locked Feature table physical columns` | Governed semantic reference | Active catalog rows are validated by trigger against exact physical columns in the public schema. |
| `Monitoring_Price_ALL.asset_type` | `IDX_Stock_Universe."Security Type"` | Logical grouped snapshot | Monitoring rows group expected and missing ticker counts by the universe Security Type value. |
| `Monitoring_Price_ALL.update_for_date` | `Price_Stock_Indonesia_IDX.date` | Logical | A monitoring date describes the daily-price date targeted by an automation run. |
| `Telegram_Notification_Log.source_execution_id` | `Monitoring_Price_ALL.execution_id` | Logical many-to-one by execution | The notifier reads all monitoring rows for one execution before sending and recording delivery. No database foreign key is enforced. |

## AI_calculation_catalog

AI-facing calculation contracts derived from active, validated Feature definitions.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `calculation_name` | `text` | No | — | Governed calculation_name field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `version` | `text` | No | — | Governed version field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `target_table` | `text` | No | — | Governed target_table field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `target_columns` | `ARRAY` | No | — | Governed target_columns field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `definition` | `text` | No | — | Governed definition field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `required_inputs` | `jsonb` | No | — | Governed required_inputs field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `parameters` | `jsonb` | No | `'{}'::jsonb` | Governed parameters field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `defaults` | `jsonb` | No | `'{}'::jsonb` | Governed defaults field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `implementation_ref` | `ARRAY` | No | — | Governed implementation_ref field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `alignment_rules` | `text` | No | — | Governed alignment_rules field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `missing_data_policy` | `text` | No | — | Governed missing_data_policy field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `output_definition` | `jsonb` | No | — | Governed output_definition field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `validation_evidence` | `ARRAY` | No | — | Governed validation_evidence field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `status` | `text` | No | `'ACTIVE'::text` | Governed status field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed created_at field of AI_calculation_catalog; see the creating migration for its exact contract. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed updated_at field of AI_calculation_catalog; see the creating migration for its exact contract. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `AI_calculation_catalog_json_check` | Check | `CHECK (jsonb_typeof(required_inputs) = 'object'::text AND jsonb_typeof(parameters) = 'object'::text AND jsonb_typeof(defaults) = 'object'::text AND jsonb_typeof(output_definition) = 'object'::text)` |
| `AI_calculation_catalog_status_check` | Check | `CHECK (status = ANY (ARRAY['ACTIVE'::text, 'INACTIVE'::text]))` |
| `AI_calculation_catalog_timestamp_check` | Check | `CHECK (updated_at >= created_at)` |
| `AI_calculation_catalog_version_check` | Check | `CHECK (version ~ '^v[1-9][0-9]*$'::text)` |
| `AI_calculation_catalog_table_fkey` | Foreign key | `FOREIGN KEY (target_table) REFERENCES "AI_table_catalog"(table_name) ON DELETE CASCADE` |
| `AI_calculation_catalog_pkey` | Primary key | `PRIMARY KEY (target_table, calculation_name, version)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_calculation_catalog_pkey` | `CREATE UNIQUE INDEX "AI_calculation_catalog_pkey" ON public."AI_calculation_catalog" USING btree (target_table, calculation_name, version)` |

## AI_catalog_relationships

AI-facing safe join, temporal alignment, preaggregation, and output-grain contracts.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `relationship_id` | `bigint` | No | — | Governed relationship_id field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `left_table` | `text` | No | — | Governed left_table field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `left_columns` | `ARRAY` | No | — | Governed left_columns field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `right_table` | `text` | No | — | Governed right_table field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `right_columns` | `ARRAY` | No | — | Governed right_columns field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `relationship_type` | `text` | No | — | Governed relationship_type field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `temporal_rule` | `text` | No | — | Governed temporal_rule field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `safe_output_grain` | `text` | No | — | Governed safe_output_grain field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `requires_preaggregation` | `boolean` | No | `false` | Governed requires_preaggregation field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `description` | `text` | No | — | Governed description field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `version` | `text` | No | `'v1'::text` | Governed version field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `is_allowed` | `boolean` | No | `true` | Governed is_allowed field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed created_at field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed updated_at field of AI_catalog_relationships; see the creating migration for its exact contract. |
| `supported_join_semantics` | `ARRAY` | No | `'{}'::text[]` | Join semantics a DataNeedSpec may request for this relationship (CURRENT_STATE, EXACT_DATE, AS_OF, EFFECTIVE_DATED); empty means the DataNeed planner cannot use it. |
| `left_time_column` | `text` | Yes | — | Time column of left_table used by EXACT_DATE and AS_OF joins. |
| `right_time_column` | `text` | Yes | — | Time column of right_table used by EXACT_DATE and AS_OF joins. |
| `effective_from_column` | `text` | Yes | — | Inclusive validity start of a right_table row for EFFECTIVE_DATED joins. |
| `effective_to_column` | `text` | Yes | — | Exclusive validity end of a right_table row for EFFECTIVE_DATED joins; NULL in the data means still valid. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `AI_catalog_relationships_columns_check` | Check | `CHECK (cardinality(left_columns) > 0 AND cardinality(left_columns) = cardinality(right_columns))` |
| `AI_catalog_relationships_date_only_check` | Check | `CHECK (NOT (cardinality(left_columns) = 1 AND left_columns[1] = left_time_column AND right_columns[1] = right_time_column) OR supported_join_semantics <@ ARRAY['EXACT_DATE'::text, 'AS_OF'::text])` |
| `AI_catalog_relationships_effective_columns_check` | Check | `CHECK (NOT ('EFFECTIVE_DATED'::text = ANY (supported_join_semantics)) OR effective_from_column IS NOT NULL AND effective_to_column IS NOT NULL)` |
| `AI_catalog_relationships_join_semantics_check` | Check | `CHECK (supported_join_semantics <@ ARRAY['CURRENT_STATE'::text, 'EXACT_DATE'::text, 'AS_OF'::text, 'EFFECTIVE_DATED'::text])` |
| `AI_catalog_relationships_temporal_columns_check` | Check | `CHECK (NOT supported_join_semantics && ARRAY['EXACT_DATE'::text, 'AS_OF'::text] OR left_time_column IS NOT NULL AND right_time_column IS NOT NULL)` |
| `AI_catalog_relationships_timestamp_check` | Check | `CHECK (updated_at >= created_at)` |
| `AI_catalog_relationships_type_check` | Check | `CHECK (relationship_type = ANY (ARRAY['ONE_TO_ONE'::text, 'ONE_TO_MANY'::text, 'MANY_TO_ONE'::text, 'MANY_TO_MANY'::text]))` |
| `AI_catalog_relationships_version_check` | Check | `CHECK (version ~ '^v[1-9][0-9]*$'::text)` |
| `AI_catalog_relationships_left_fkey` | Foreign key | `FOREIGN KEY (left_table) REFERENCES "AI_table_catalog"(table_name)` |
| `AI_catalog_relationships_right_fkey` | Foreign key | `FOREIGN KEY (right_table) REFERENCES "AI_table_catalog"(table_name)` |
| `AI_catalog_relationships_pkey` | Primary key | `PRIMARY KEY (relationship_id)` |
| `AI_catalog_relationships_unique` | Unique | `UNIQUE (left_table, right_table, version)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_catalog_relationships_pkey` | `CREATE UNIQUE INDEX "AI_catalog_relationships_pkey" ON public."AI_catalog_relationships" USING btree (relationship_id)` |
| `AI_catalog_relationships_unique` | `CREATE UNIQUE INDEX "AI_catalog_relationships_unique" ON public."AI_catalog_relationships" USING btree (left_table, right_table, version)` |

## AI_column_catalog

AI-facing column semantics and bounded-query permissions for the seven approved tables.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `table_name` | `text` | No | — | Governed table_name field of AI_column_catalog; see the creating migration for its exact contract. |
| `column_name` | `text` | No | — | Governed column_name field of AI_column_catalog; see the creating migration for its exact contract. |
| `ordinal_position` | `integer` | No | — | Governed ordinal_position field of AI_column_catalog; see the creating migration for its exact contract. |
| `description` | `text` | Yes | — | Governed description field of AI_column_catalog; see the creating migration for its exact contract. |
| `data_type` | `text` | No | — | Governed data_type field of AI_column_catalog; see the creating migration for its exact contract. |
| `semantic_type` | `text` | No | — | Governed semantic_type field of AI_column_catalog; see the creating migration for its exact contract. |
| `unit` | `text` | Yes | — | Governed unit field of AI_column_catalog; see the creating migration for its exact contract. |
| `nullable` | `boolean` | No | — | Governed nullable field of AI_column_catalog; see the creating migration for its exact contract. |
| `is_primary_key` | `boolean` | No | — | Governed is_primary_key field of AI_column_catalog; see the creating migration for its exact contract. |
| `source_column_or_expression` | `text` | Yes | — | Governed source_column_or_expression field of AI_column_catalog; see the creating migration for its exact contract. |
| `is_sensitive` | `boolean` | No | `false` | Governed is_sensitive field of AI_column_catalog; see the creating migration for its exact contract. |
| `ai_allowed` | `boolean` | No | `true` | Governed ai_allowed field of AI_column_catalog; see the creating migration for its exact contract. |
| `allowed_aggregations` | `ARRAY` | No | `'{}'::text[]` | Governed allowed_aggregations field of AI_column_catalog; see the creating migration for its exact contract. |
| `filter_allowed` | `boolean` | No | `true` | Governed filter_allowed field of AI_column_catalog; see the creating migration for its exact contract. |
| `group_by_allowed` | `boolean` | No | `false` | Governed group_by_allowed field of AI_column_catalog; see the creating migration for its exact contract. |
| `example_value` | `text` | Yes | — | Governed example_value field of AI_column_catalog; see the creating migration for its exact contract. |
| `coverage_required` | `boolean` | No | `false` | Governed coverage_required field of AI_column_catalog; see the creating migration for its exact contract. |
| `documentation_status` | `text` | No | — | Governed documentation_status field of AI_column_catalog; see the creating migration for its exact contract. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed created_at field of AI_column_catalog; see the creating migration for its exact contract. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed updated_at field of AI_column_catalog; see the creating migration for its exact contract. |
| `resample_aggregation` | `text` | Yes | — | Exact aggregation rule to a coarser frequency (FIRST, LAST, MAX, MIN, SUM); NULL means no established rule, so resampling is never pushed down. |
| `cross_entity_aggregation` | `text` | Yes | — | Rule for aggregating the column across entities of a finer grain (SUM, MIN, MAX); NULL means the column is not additive across entities and is never summed. Used by saniti.preaggregate before a relationship join and, since migration 20261002_002 (G18 phase 1), by a DataNeed request's aggregate: the SQL Governor computes SUM across entities only for a SUM rule (re-derived from its own catalog contract). Read through the Governor catalog contract and shown by get_catalog_details. |
| `value_time_basis` | `text` | No | — | HISTORICAL (the value belongs to its row's date or version) or CURRENT_STATE (today's reference value on every row); a point-in-time DataNeedSpec may not read or filter a CURRENT_STATE column. |
| `description_id` | `text` | Yes | — | The column meaning in Indonesian, translated once from description by the production model; description stays the source text. |
| `description_id_status` | `text` | Yes | — | DRAFT (machine translation, not yet reviewed) or REVIEWED; NULL exactly when description_id is NULL. |
| `entity_name` | `boolean` | No | `false` | True for the column that holds an entity's display name in a static reference table (a company name, a broker name); the SQL Governor derives names and generated aliases from it for search-values. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `AI_column_catalog_aggregations_check` | Check | `CHECK (allowed_aggregations <@ ARRAY['SUM'::text, 'AVG'::text, 'MEDIAN'::text, 'MIN'::text, 'MAX'::text, 'COUNT'::text, 'COUNT_DISTINCT'::text, 'PERCENTILE'::text, 'WEIGHTED_AVG'::text])` |
| `AI_column_catalog_cross_entity_aggregation_check` | Check | `CHECK (cross_entity_aggregation IS NULL OR (cross_entity_aggregation = ANY (ARRAY['SUM'::text, 'MIN'::text, 'MAX'::text])))` |
| `AI_column_catalog_description_id_status_check` | Check | `CHECK (description_id IS NULL AND description_id_status IS NULL OR description_id IS NOT NULL AND (description_id_status = ANY (ARRAY['DRAFT'::text, 'REVIEWED'::text])))` |
| `AI_column_catalog_documentation_check` | Check | `CHECK (documentation_status = ANY (ARRAY['VERIFIED'::text, 'PARTIAL'::text, 'NEEDS_REVIEW'::text]))` |
| `AI_column_catalog_position_check` | Check | `CHECK (ordinal_position > 0)` |
| `AI_column_catalog_resample_aggregation_check` | Check | `CHECK (resample_aggregation IS NULL OR (resample_aggregation = ANY (ARRAY['FIRST'::text, 'LAST'::text, 'MAX'::text, 'MIN'::text, 'SUM'::text])))` |
| `AI_column_catalog_semantic_check` | Check | `CHECK (semantic_type = ANY (ARRAY['IDENTIFIER'::text, 'TIME'::text, 'DIMENSION'::text, 'MEASURE'::text]))` |
| `AI_column_catalog_timestamp_check` | Check | `CHECK (updated_at >= created_at)` |
| `AI_column_catalog_value_time_basis_check` | Check | `CHECK (value_time_basis = ANY (ARRAY['HISTORICAL'::text, 'CURRENT_STATE'::text]))` |
| `AI_column_catalog_table_fkey` | Foreign key | `FOREIGN KEY (table_name) REFERENCES "AI_table_catalog"(table_name) ON DELETE CASCADE` |
| `AI_column_catalog_pkey` | Primary key | `PRIMARY KEY (table_name, column_name)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_column_catalog_pkey` | `CREATE UNIQUE INDEX "AI_column_catalog_pkey" ON public."AI_column_catalog" USING btree (table_name, column_name)` |

## AI_conversation

market-ai-orc conversations kept by the server (history_mode SERVER): one row per chat box with its owner, retention and the lease that allows one active run at a time.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `conversation_id` | `text` | No | — | Server-generated id of the chat box (conv_ + 32 hex). Not a credential: every lookup also checks owner_key. |
| `owner_key` | `text` | No | — | The owner given by the trusted server-side caller in the X-Saniti-Owner header (default when absent); never taken from the model. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | When the conversation was created. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Last activity: a turn started or finished. |
| `expires_at` | `timestamp with time zone` | No | — | When the cleanup may delete the conversation and its turns: updated_at plus AI_CONVERSATION_RETENTION_DAYS. |
| `next_turn_index` | `integer` | No | `0` | The turn_index the next message receives. |
| `active_request_id` | `text` | Yes | — | request_id of the running turn; NULL when no turn runs. |
| `lease_generation` | `bigint` | No | `0` | Incremented by every turn start; a turn may finish only with the generation it started with (fencing). |
| `lease_expires_at` | `timestamp with time zone` | Yes | — | When a running turn's lease lapses and another message may take over; NULL when no turn runs. |
| `state` | `jsonb` | No | `'{}'::jsonb` | Structured conversation state kept by the orchestrator (for example the latest Research Plan reference); never model-written text. |
| `lineage` | `jsonb` | No | `'[]'::jsonb` | The conversations this one continues (EDGE Branch or side chat), oldest first: each entry names the conversation, the last turn of it this one continues (through_turn) and that turn's completed_at (cut_at). Their turns up to through_turn are this conversation's history, and their stored results created up to cut_at are readable from it. Empty for a conversation started on its own; never changed after it is written. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_conversation_expiry_check` | Check | `CHECK (expires_at > created_at)` |
| `ai_conversation_id_check` | Check | `CHECK (conversation_id ~ '^conv_[0-9a-f]{32}$'::text)` |
| `ai_conversation_lease_check` | Check | `CHECK ((active_request_id IS NULL) = (lease_expires_at IS NULL))` |
| `ai_conversation_lineage_check` | Check | `CHECK (jsonb_typeof(lineage) = 'array'::text AND jsonb_array_length(lineage) <= 20)` |
| `ai_conversation_owner_check` | Check | `CHECK (owner_key ~ '^[A-Za-z0-9._:@-]{1,128}$'::text)` |
| `ai_conversation_state_check` | Check | `CHECK (jsonb_typeof(state) = 'object'::text)` |
| `ai_conversation_turn_index_check` | Check | `CHECK (next_turn_index >= 0 AND lease_generation >= 0)` |
| `AI_conversation_pkey` | Primary key | `PRIMARY KEY (conversation_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_conversation_pkey` | `CREATE UNIQUE INDEX "AI_conversation_pkey" ON public."AI_conversation" USING btree (conversation_id)` |
| `ai_conversation_expiry_idx` | `CREATE INDEX ai_conversation_expiry_idx ON public."AI_conversation" USING btree (expires_at)` |
| `ai_conversation_owner_idx` | `CREATE INDEX ai_conversation_owner_idx ON public."AI_conversation" USING btree (owner_key, updated_at DESC)` |

## AI_conversation_evidence

Claims of market-ai-orc answers recomputed by the backend on a path separate from the model's code (SQL Governor summary or the released base table), with the status, the backend value and at most 200 rows of evidence.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `evidence_id` | `text` | No | — | Id of the check (evd_ + 24 hex); export_result takes it as a source. |
| `conversation_id` | `text` | No | — | The conversation the claim belongs to. |
| `request_id` | `text` | No | — | The market-ai-orc request that checked the claim. |
| `claim` | `text` | No | — | The claim in words, as the model stated it (at most 300 characters). |
| `value_text` | `text` | No | — | The number as written in the answer (for example 1,25 miliar or 116); compared with the rounding it shows. |
| `kind` | `text` | No | — | WAREHOUSE (recomputed by a SQL Governor summary) or BASE_TABLE (recomputed from a released base table). |
| `recipe` | `jsonb` | No | — | How the backend recomputed the claim: table, filters, measure and period, or the base table, conditions and measure. |
| `status` | `text` | No | — | TERCEK (matches within the rounding shown), TIDAK_COCOK, TIDAK_BISA_DICEK (the recipe was refused) or TIDAK_DICEK_BATAS (over the per-answer limit). |
| `backend_value` | `double precision` | Yes | — | The value the backend computed; NULL when it could not. |
| `difference` | `double precision` | Yes | — | backend_value minus the claimed value; NULL when not compared. |
| `source` | `jsonb` | No | `'{}'::jsonb` | Where the evidence came from: output id and reference, or source table, Governor query id and period. |
| `rows` | `jsonb` | No | `'[]'::jsonb` | At most 200 rows of evidence a user can read (the matching base rows or the summary rows). |
| `rows_matched` | `bigint` | Yes | — | Rows that matched the recipe before the 200-row limit. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | When the claim was checked. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_conversation_evidence_claim_check` | Check | `CHECK (length(claim) >= 1 AND length(claim) <= 300 AND length(value_text) >= 1 AND length(value_text) <= 40)` |
| `ai_conversation_evidence_id_check` | Check | `CHECK (evidence_id ~ '^evd_[0-9a-f]{24}$'::text)` |
| `ai_conversation_evidence_json_check` | Check | `CHECK (jsonb_typeof(recipe) = 'object'::text AND jsonb_typeof(source) = 'object'::text AND jsonb_typeof(rows) = 'array'::text AND jsonb_array_length(rows) <= 200)` |
| `ai_conversation_evidence_kind_check` | Check | `CHECK (kind = ANY (ARRAY['WAREHOUSE'::text, 'BASE_TABLE'::text]))` |
| `ai_conversation_evidence_request_check` | Check | `CHECK (request_id ~ '^[A-Za-z0-9._:-]{1,200}$'::text)` |
| `ai_conversation_evidence_status_check` | Check | `CHECK (status = ANY (ARRAY['TERCEK'::text, 'TIDAK_COCOK'::text, 'TIDAK_BISA_DICEK'::text, 'TIDAK_DICEK_BATAS'::text]))` |
| `AI_conversation_evidence_conversation_id_fkey` | Foreign key | `FOREIGN KEY (conversation_id) REFERENCES "AI_conversation"(conversation_id) ON DELETE CASCADE` |
| `AI_conversation_evidence_pkey` | Primary key | `PRIMARY KEY (evidence_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_conversation_evidence_pkey` | `CREATE UNIQUE INDEX "AI_conversation_evidence_pkey" ON public."AI_conversation_evidence" USING btree (evidence_id)` |
| `ai_conversation_evidence_conversation_idx` | `CREATE INDEX ai_conversation_evidence_conversation_idx ON public."AI_conversation_evidence" USING btree (conversation_id, created_at)` |

## AI_conversation_execution

The code of each sandbox execution of a market-ai-orc conversation, so a result can be traced and reproduced after the sandbox copy expired.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `execution_id` | `text` | No | — | The sandbox execution_id (exe_ + 24 hex). |
| `conversation_id` | `text` | No | — | The conversation the execution belongs to. |
| `request_id` | `text` | No | — | The market-ai-orc request that ran the code. |
| `session_id` | `text` | Yes | — | The sandbox session that ran the code. |
| `code` | `text` | No | — | The code that ran (its first 65,536 characters when code_truncated). |
| `code_truncated` | `boolean` | No | `false` | True when the code was longer than 65,536 characters and only its start is stored. |
| `code_sha256` | `text` | No | — | SHA-256 of the whole code, as the sandbox recorded it. |
| `modules` | `jsonb` | Yes | — | Modules the code imported, as the sandbox reported them. |
| `access` | `jsonb` | Yes | — | The data the code read (requests, ranges, carried tables), as the sandbox reported it. |
| `status` | `text` | Yes | — | The execution status the sandbox returned (OK, SCRIPT_ERROR, TIMEOUT, ...). |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | When the execution was stored. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_conversation_execution_code_check` | Check | `CHECK (length(code) <= 65536)` |
| `ai_conversation_execution_id_check` | Check | `CHECK (execution_id ~ '^exe_[0-9a-f]{24}$'::text)` |
| `ai_conversation_execution_json_check` | Check | `CHECK ((modules IS NULL OR jsonb_typeof(modules) = 'array'::text) AND (access IS NULL OR (jsonb_typeof(access) = ANY (ARRAY['array'::text, 'object'::text]))))` |
| `ai_conversation_execution_request_check` | Check | `CHECK (request_id ~ '^[A-Za-z0-9._:-]{1,200}$'::text)` |
| `ai_conversation_execution_session_check` | Check | `CHECK (session_id IS NULL OR session_id ~ '^sess_[0-9a-f]{24}$'::text)` |
| `ai_conversation_execution_sha_check` | Check | `CHECK (code_sha256 ~ '^[0-9a-f]{64}$'::text)` |
| `AI_conversation_execution_conversation_id_fkey` | Foreign key | `FOREIGN KEY (conversation_id) REFERENCES "AI_conversation"(conversation_id) ON DELETE CASCADE` |
| `AI_conversation_execution_pkey` | Primary key | `PRIMARY KEY (execution_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_conversation_execution_pkey` | `CREATE UNIQUE INDEX "AI_conversation_execution_pkey" ON public."AI_conversation_execution" USING btree (execution_id)` |
| `ai_conversation_execution_conversation_idx` | `CREATE INDEX ai_conversation_execution_conversation_idx ON public."AI_conversation_execution" USING btree (conversation_id, created_at)` |

## AI_conversation_export

Files exported from a market-ai-orc conversation for the user to download (CSV, XLSX or Parquet, at most 20 MB).

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `export_id` | `text` | No | — | Id of the export (exp_ + 24 hex). |
| `conversation_id` | `text` | No | — | The conversation the export belongs to. |
| `request_id` | `text` | No | — | The market-ai-orc request that created the export. |
| `source_ref` | `text` | No | — | What was exported: an output ref or id, or an evidence reference. |
| `format` | `text` | No | — | CSV, XLSX or PARQUET. |
| `file_name` | `text` | No | — | The download file name. |
| `mime_type` | `text` | No | — | The media type sent with the download. |
| `size_bytes` | `bigint` | No | — | Size of the file in bytes (at most 20 MB). |
| `sha256` | `text` | No | — | SHA-256 of the file. |
| `content` | `bytea` | No | — | The file. |
| `includes` | `jsonb` | No | `'{}'::jsonb` | What the file contains besides the rows (definitions, lineage). |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | When the export was created. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_conversation_export_format_check` | Check | `CHECK (format = ANY (ARRAY['CSV'::text, 'XLSX'::text, 'PARQUET'::text]))` |
| `ai_conversation_export_id_check` | Check | `CHECK (export_id ~ '^exp_[0-9a-f]{24}$'::text)` |
| `ai_conversation_export_includes_check` | Check | `CHECK (jsonb_typeof(includes) = 'object'::text)` |
| `ai_conversation_export_name_check` | Check | `CHECK (file_name ~ '^[A-Za-z0-9._-]{1,120}$'::text)` |
| `ai_conversation_export_request_check` | Check | `CHECK (request_id ~ '^[A-Za-z0-9._:-]{1,200}$'::text)` |
| `ai_conversation_export_sha_check` | Check | `CHECK (sha256 ~ '^[0-9a-f]{64}$'::text)` |
| `ai_conversation_export_size_check` | Check | `CHECK (size_bytes = octet_length(content) AND size_bytes >= 1 AND size_bytes <= 20971520)` |
| `ai_conversation_export_source_check` | Check | `CHECK (length(source_ref) >= 1 AND length(source_ref) <= 200)` |
| `AI_conversation_export_conversation_id_fkey` | Foreign key | `FOREIGN KEY (conversation_id) REFERENCES "AI_conversation"(conversation_id) ON DELETE CASCADE` |
| `AI_conversation_export_pkey` | Primary key | `PRIMARY KEY (export_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_conversation_export_pkey` | `CREATE UNIQUE INDEX "AI_conversation_export_pkey" ON public."AI_conversation_export" USING btree (export_id)` |
| `ai_conversation_export_conversation_idx` | `CREATE INDEX ai_conversation_export_conversation_idx ON public."AI_conversation_export" USING btree (conversation_id, created_at)` |

## AI_conversation_output

Released outputs of market-ai-orc conversations (tables, JSON, text, charts) with their definition, units, lineage and the last date of the data they were computed from; the content up to 20 MB is here, a larger one in the bucket market-ai-conversation-outputs.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `output_id` | `text` | No | — | The sandbox output_id (out_ + 24 hex); the same id the data record and load_output use. |
| `conversation_id` | `text` | No | — | The conversation the output belongs to. |
| `request_id` | `text` | No | — | The market-ai-orc request that released the output. |
| `session_id` | `text` | Yes | — | The sandbox session that produced the output. |
| `execution_id` | `text` | Yes | — | The sandbox execution that produced the output (see AI_conversation_execution). |
| `name` | `text` | No | — | The output name given in emit_table / emit_json (at most 80 characters). |
| `output_type` | `text` | No | — | The sandbox output type (TABLE, JSON, TEXT, CHART or FILE). |
| `format` | `text` | No | — | The stored file format: PARQUET, CSV, PNG, JSON, TEXT or BIN. |
| `label` | `text` | Yes | — | The evidence label the sandbox gave the output (for example DATA_COVERAGE_VERIFIED). |
| `definition` | `jsonb` | Yes | — | How the output was made: filters, period, entities, thresholds and notes, as declared when it was released. |
| `units` | `jsonb` | Yes | — | Unit of each column that has one (FRACTION, PERCENT or P_VALUE). |
| `lineage` | `jsonb` | Yes | — | Where the output came from: need_id, bundle_id, execution code hash and reference date. |
| `data_as_of` | `date` | Yes | — | The last date of the data the output was computed from (the largest actual end date of its bundle ranges); a recomputation of the conversation uses the same date unless the user asks for newer data. |
| `row_count` | `bigint` | Yes | — | Rows of a table output; NULL for other outputs. |
| `columns` | `jsonb` | Yes | — | Column names of a table output, in order; NULL for other outputs. |
| `byte_count` | `bigint` | No | — | Size of the stored file in bytes. |
| `checksum_sha256` | `text` | No | — | SHA-256 of the stored file; checked when the file is loaded into a new session. |
| `storage` | `text` | No | — | POSTGRES (content holds the file, at most 20 MB) or BUCKET (object_key names it in market-ai-conversation-outputs). |
| `content` | `bytea` | Yes | — | The file when storage is POSTGRES; NULL otherwise. |
| `object_key` | `text` | Yes | — | The bucket key (outputs/<conversation_id>/<output_id>.<ext>) when storage is BUCKET; NULL otherwise. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | When the output was stored. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_conversation_output_checksum_check` | Check | `CHECK (checksum_sha256 ~ '^[0-9a-f]{64}$'::text)` |
| `ai_conversation_output_execution_check` | Check | `CHECK (execution_id IS NULL OR execution_id ~ '^exe_[0-9a-f]{24}$'::text)` |
| `ai_conversation_output_format_check` | Check | `CHECK (format = ANY (ARRAY['PARQUET'::text, 'CSV'::text, 'PNG'::text, 'JSON'::text, 'TEXT'::text, 'BIN'::text]))` |
| `ai_conversation_output_id_check` | Check | `CHECK (output_id ~ '^out_[0-9a-f]{24}$'::text)` |
| `ai_conversation_output_json_check` | Check | `CHECK ((definition IS NULL OR jsonb_typeof(definition) = 'object'::text) AND (units IS NULL OR jsonb_typeof(units) = 'object'::text) AND (lineage IS NULL OR jsonb_typeof(lineage) = 'object'::text) AND (columns IS NULL OR jsonb_typeof(columns) = 'array'::text))` |
| `ai_conversation_output_name_check` | Check | `CHECK (length(name) >= 1 AND length(name) <= 80)` |
| `ai_conversation_output_request_check` | Check | `CHECK (request_id ~ '^[A-Za-z0-9._:-]{1,200}$'::text)` |
| `ai_conversation_output_session_check` | Check | `CHECK (session_id IS NULL OR session_id ~ '^sess_[0-9a-f]{24}$'::text)` |
| `ai_conversation_output_size_check` | Check | `CHECK (byte_count >= 0 AND (row_count IS NULL OR row_count >= 0))` |
| `ai_conversation_output_storage_check` | Check | `CHECK (storage = 'POSTGRES'::text AND content IS NOT NULL AND object_key IS NULL AND octet_length(content) = byte_count AND byte_count <= 20971520 OR storage = 'BUCKET'::text AND content IS NULL AND object_key IS NOT NULL AND object_key ~ '^outputs/conv_[0-9a-f]{32}/out_[0-9a-f]{24}\.[a-z]{3,7}$'::text)` |
| `AI_conversation_output_conversation_id_fkey` | Foreign key | `FOREIGN KEY (conversation_id) REFERENCES "AI_conversation"(conversation_id) ON DELETE CASCADE` |
| `AI_conversation_output_pkey` | Primary key | `PRIMARY KEY (output_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_conversation_output_pkey` | `CREATE UNIQUE INDEX "AI_conversation_output_pkey" ON public."AI_conversation_output" USING btree (output_id)` |
| `ai_conversation_output_conversation_idx` | `CREATE INDEX ai_conversation_output_conversation_idx ON public."AI_conversation_output" USING btree (conversation_id, created_at)` |

## AI_conversation_run_memory

What each run of a market-ai-orc conversation (a turn or a step of a mode 4 turn) leaves for the runs after it: the memo later runs read in their prompt, the full texts it names (message, answer, plan, refusals with the refused drafts, design values with their origin, web facts, catalog details), the values it made citable, the model's own note and its reasoning.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `run_id` | `text` | No | — | The run's request id: a turn's request_id, or <request_id>-m4a ... for a step of a mode 4 turn. |
| `conversation_id` | `text` | No | — | The conversation the run belongs to. |
| `turn_request_id` | `text` | No | — | The request id of the turn the run belongs to (the run's own id for a turn that is one run). |
| `seq` | `bigint` | No | — | The order runs ended in; later runs read the memos in this order (oldest first). |
| `status` | `text` | No | — | The run's status: COMPLETED, NEEDS_CLARIFICATION, AWAITING_CONFIRMATION, LIMITED or FAILED. |
| `response_type` | `text` | Yes | — | ANSWER, CLARIFICATION, RESEARCH_PLAN_CONFIRMATION or LIMITATION; NULL when the run failed without a response. |
| `error_code` | `text` | Yes | — | The run's error code (for example ANALYSIS_TIMEOUT); NULL without one. |
| `memo` | `text` | No | — | The run's memo as later runs of the conversation read it in their prompt (written by the backend from the run's events plus the model's note); never changed. |
| `content` | `jsonb` | No | — | The full texts the memo names: message, answer (with assumptions, limitations and methodology), plan, refusals with the drafts they refused, design values with their origin, web entries, catalog details, code executions, error. |
| `sources` | `jsonb` | No | `'{}'::jsonb` | The values the run made citable (fact, metric, reference, web, the content of a JSON output) with their evidence label, units and origin; later runs register them again under the same address. |
| `note` | `text` | Yes | — | The note the model wrote for later runs in its final response (memo_note); NULL when it wrote none. |
| `reasoning` | `text` | Yes | — | The run's reasoning text (each model call in order), read only with read_conversation_memory; NULL when the provider returned none. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | When the run ended and its memory was stored. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_conversation_run_memory_json_check` | Check | `CHECK (jsonb_typeof(content) = 'object'::text AND jsonb_typeof(sources) = 'object'::text)` |
| `ai_conversation_run_memory_run_check` | Check | `CHECK (run_id ~ '^[A-Za-z0-9._:-]{1,200}$'::text)` |
| `ai_conversation_run_memory_size_check` | Check | `CHECK (length(memo) >= 1 AND length(memo) <= 200000 AND (note IS NULL OR length(note) <= 20000) AND (reasoning IS NULL OR length(reasoning) <= 800000))` |
| `ai_conversation_run_memory_status_check` | Check | `CHECK (status = ANY (ARRAY['COMPLETED'::text, 'NEEDS_CLARIFICATION'::text, 'AWAITING_CONFIRMATION'::text, 'LIMITED'::text, 'FAILED'::text]))` |
| `ai_conversation_run_memory_turn_check` | Check | `CHECK (turn_request_id ~ '^[A-Za-z0-9._:-]{1,200}$'::text)` |
| `AI_conversation_run_memory_conversation_id_fkey` | Foreign key | `FOREIGN KEY (conversation_id) REFERENCES "AI_conversation"(conversation_id) ON DELETE CASCADE` |
| `AI_conversation_run_memory_pkey` | Primary key | `PRIMARY KEY (run_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_conversation_run_memory_pkey` | `CREATE UNIQUE INDEX "AI_conversation_run_memory_pkey" ON public."AI_conversation_run_memory" USING btree (run_id)` |
| `ai_conversation_run_memory_conversation_idx` | `CREATE UNIQUE INDEX ai_conversation_run_memory_conversation_idx ON public."AI_conversation_run_memory" USING btree (conversation_id, seq)` |

## AI_conversation_turn

One message of a market-ai-orc conversation: the user message, the run status and the response returned to the caller.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `request_id` | `text` | No | — | The market-ai-orc request_id of the turn; unique across all conversations. |
| `conversation_id` | `text` | No | — | The conversation the turn belongs to. |
| `turn_index` | `integer` | No | — | Position of the turn in its conversation, from 0. |
| `request_fingerprint` | `text` | No | — | SHA-256 of the request content; a retry with the same request_id must match it. |
| `user_message` | `text` | No | — | The user's message. |
| `status` | `text` | No | — | RUNNING, COMPLETED (a response was returned), FAILED (the run raised no response) or INTERRUPTED (the lease lapsed before the turn finished). |
| `lease_generation` | `bigint` | No | — | The conversation lease generation the turn started with. |
| `run_status` | `text` | Yes | — | The status returned to the caller (COMPLETED, NEEDS_CLARIFICATION, AWAITING_CONFIRMATION, LIMITED, FAILED); NULL while running. |
| `response_type` | `text` | Yes | — | ANSWER, CLARIFICATION, RESEARCH_PLAN_CONFIRMATION or LIMITATION; NULL without a response. |
| `assistant_text` | `text` | Yes | — | The text that later turns see as the assistant message: the answer, or the clarification question for a CLARIFICATION. |
| `response` | `jsonb` | Yes | — | The complete response returned to the caller, so a retry of the same request_id returns it without a new run. |
| `error_code` | `text` | Yes | — | Error code of a failed or interrupted turn; NULL otherwise. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | When the turn started. |
| `completed_at` | `timestamp with time zone` | Yes | — | When the turn finished; NULL while RUNNING. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_conversation_turn_fingerprint_check` | Check | `CHECK (request_fingerprint ~ '^[0-9a-f]{64}$'::text)` |
| `ai_conversation_turn_finished_check` | Check | `CHECK ((status = 'RUNNING'::text) = (completed_at IS NULL))` |
| `ai_conversation_turn_index_check` | Check | `CHECK (turn_index >= 0 AND lease_generation >= 0)` |
| `ai_conversation_turn_request_id_check` | Check | `CHECK (request_id ~ '^[A-Za-z0-9._:-]{1,200}$'::text)` |
| `ai_conversation_turn_response_check` | Check | `CHECK (response IS NULL OR jsonb_typeof(response) = 'object'::text)` |
| `ai_conversation_turn_status_check` | Check | `CHECK (status = ANY (ARRAY['RUNNING'::text, 'COMPLETED'::text, 'FAILED'::text, 'INTERRUPTED'::text]))` |
| `ai_conversation_turn_text_check` | Check | `CHECK (length(user_message) >= 1 AND length(user_message) <= 20000 AND (assistant_text IS NULL OR length(assistant_text) <= 40000))` |
| `AI_conversation_turn_conversation_id_fkey` | Foreign key | `FOREIGN KEY (conversation_id) REFERENCES "AI_conversation"(conversation_id) ON DELETE CASCADE` |
| `AI_conversation_turn_pkey` | Primary key | `PRIMARY KEY (request_id)` |
| `ai_conversation_turn_position_key` | Unique | `UNIQUE (conversation_id, turn_index)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_conversation_turn_pkey` | `CREATE UNIQUE INDEX "AI_conversation_turn_pkey" ON public."AI_conversation_turn" USING btree (request_id)` |
| `ai_conversation_turn_position_key` | `CREATE UNIQUE INDEX ai_conversation_turn_position_key ON public."AI_conversation_turn" USING btree (conversation_id, turn_index)` |

## AI_data_coverage

Automated actual raw-source coverage plus explicitly inferred expectations for derived Feature tables.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `coverage_id` | `bigint` | No | — | Governed coverage_id field of AI_data_coverage; see the creating migration for its exact contract. |
| `dataset_name` | `text` | No | — | Governed dataset_name field of AI_data_coverage; see the creating migration for its exact contract. |
| `coverage_scope` | `text` | No | — | Governed coverage_scope field of AI_data_coverage; see the creating migration for its exact contract. |
| `entity_id` | `text` | Yes | — | Governed entity_id field of AI_data_coverage; see the creating migration for its exact contract. |
| `reference_dataset_name` | `text` | Yes | — | Governed reference_dataset_name field of AI_data_coverage; see the creating migration for its exact contract. |
| `coverage_mode` | `text` | No | — | Governed coverage_mode field of AI_data_coverage; see the creating migration for its exact contract. |
| `actual_min_date` | `date` | Yes | — | Governed actual_min_date field of AI_data_coverage; see the creating migration for its exact contract. |
| `actual_max_date` | `date` | Yes | — | Governed actual_max_date field of AI_data_coverage; see the creating migration for its exact contract. |
| `expected_min_date` | `date` | Yes | — | Governed expected_min_date field of AI_data_coverage; see the creating migration for its exact contract. |
| `expected_max_date` | `date` | Yes | — | Governed expected_max_date field of AI_data_coverage; see the creating migration for its exact contract. |
| `source_row_count` | `bigint` | Yes | — | Governed source_row_count field of AI_data_coverage; see the creating migration for its exact contract. |
| `source_key_count` | `bigint` | Yes | — | Governed source_key_count field of AI_data_coverage; see the creating migration for its exact contract. |
| `pipeline_status` | `text` | No | — | Governed pipeline_status field of AI_data_coverage; see the creating migration for its exact contract. |
| `verification_status` | `text` | No | — | Governed verification_status field of AI_data_coverage; see the creating migration for its exact contract. |
| `quality_status` | `text` | No | — | Governed quality_status field of AI_data_coverage; see the creating migration for its exact contract. |
| `check_error` | `text` | Yes | — | Governed check_error field of AI_data_coverage; see the creating migration for its exact contract. |
| `last_checked_at` | `timestamp with time zone` | No | — | Governed last_checked_at field of AI_data_coverage; see the creating migration for its exact contract. |
| `last_full_checked_at` | `timestamp with time zone` | Yes | — | Governed last_full_checked_at field of AI_data_coverage; see the creating migration for its exact contract. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed created_at field of AI_data_coverage; see the creating migration for its exact contract. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed updated_at field of AI_data_coverage; see the creating migration for its exact contract. |
| `scheduled_max_date` | `date` | Yes | — | Latest date of the rows dated after the check date (announced schedules such as corporate action dates); actual_max_date is the last date on or before the check date (Asia/Jakarta), so freshness is measured from data that has happened. |
| `scheduled_row_count` | `bigint` | Yes | — | Number of source rows dated after the check date (announced schedules), counted on every run: rows after the check date always fall inside the nightly window, so a nightly count is complete. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `AI_data_coverage_actual_dates_check` | Check | `CHECK (actual_min_date IS NULL OR actual_max_date IS NULL OR actual_max_date >= actual_min_date)` |
| `AI_data_coverage_counts_check` | Check | `CHECK ((source_row_count IS NULL OR source_row_count >= 0) AND (source_key_count IS NULL OR source_key_count >= 0))` |
| `AI_data_coverage_entity_check` | Check | `CHECK (coverage_scope = 'DATASET'::text AND entity_id IS NULL OR coverage_scope = 'ENTITY'::text AND entity_id IS NOT NULL AND btrim(entity_id) <> ''::text)` |
| `AI_data_coverage_expected_dates_check` | Check | `CHECK (expected_min_date IS NULL OR expected_max_date IS NULL OR expected_max_date >= expected_min_date)` |
| `AI_data_coverage_mode_check` | Check | `CHECK (coverage_mode = ANY (ARRAY['ACTUAL_SOURCE'::text, 'EXPECTED_DERIVED'::text, 'SNAPSHOT'::text]))` |
| `AI_data_coverage_quality_check` | Check | `CHECK (quality_status = ANY (ARRAY['HEALTHY'::text, 'WARNING'::text, 'FAILED'::text, 'ERROR'::text]))` |
| `AI_data_coverage_scheduled_check` | Check | `CHECK ((scheduled_row_count IS NULL OR scheduled_row_count >= 0) AND (scheduled_max_date IS NULL OR actual_max_date IS NULL OR scheduled_max_date > actual_max_date))` |
| `AI_data_coverage_scope_check` | Check | `CHECK (coverage_scope = ANY (ARRAY['DATASET'::text, 'ENTITY'::text]))` |
| `AI_data_coverage_timestamp_check` | Check | `CHECK (updated_at >= created_at)` |
| `AI_data_coverage_verification_check` | Check | `CHECK (verification_status = ANY (ARRAY['VERIFIED'::text, 'PIPELINE_CONFIRMED'::text, 'UNVERIFIED'::text]))` |
| `AI_data_coverage_dataset_fkey` | Foreign key | `FOREIGN KEY (dataset_name) REFERENCES "AI_table_catalog"(table_name) ON DELETE CASCADE` |
| `AI_data_coverage_reference_fkey` | Foreign key | `FOREIGN KEY (reference_dataset_name) REFERENCES "AI_table_catalog"(table_name)` |
| `AI_data_coverage_pkey` | Primary key | `PRIMARY KEY (coverage_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_data_coverage_identity_idx` | `CREATE UNIQUE INDEX "AI_data_coverage_identity_idx" ON public."AI_data_coverage" USING btree (dataset_name, coverage_scope, COALESCE(entity_id, ''::text))` |
| `AI_data_coverage_pkey` | `CREATE UNIQUE INDEX "AI_data_coverage_pkey" ON public."AI_data_coverage" USING btree (coverage_id)` |
| `AI_data_coverage_reference_idx` | `CREATE INDEX "AI_data_coverage_reference_idx" ON public."AI_data_coverage" USING btree (reference_dataset_name, entity_id) WHERE (reference_dataset_name IS NOT NULL)` |
| `AI_data_coverage_status_idx` | `CREATE INDEX "AI_data_coverage_status_idx" ON public."AI_data_coverage" USING btree (quality_status, verification_status, dataset_name)` |

## AI_entity_alias

Curated aliases of entity codes (tickers, broker codes) that the display names cannot give, for the SQL Governor's search-values: MANUAL (a brand or common short form) and FORMER_CODE. Generated aliases are derived from the AI_column_catalog.entity_name columns at run time and not stored.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `table_name` | `text` | No | — | The catalog table whose entity column the alias belongs to. |
| `column_name` | `text` | No | — | The entity column (a ticker or broker code column) the alias resolves to. |
| `code` | `text` | No | — | The stored entity code the alias stands for, upper-case and trimmed. |
| `alias` | `text` | No | — | The alias as written (a brand, a common short form, a former code). |
| `alias_folded` | `text` | No | — | The alias in lower case with single spaces, the form search-values matches on. |
| `alias_type` | `text` | No | — | MANUAL (a curated alias) or FORMER_CODE (a code the entity used before). |
| `note` | `text` | Yes | — | Why the alias exists, in plain words. |
| `source_decision` | `text` | No | — | The decision or review the alias comes from. |
| `created_at` | `timestamp with time zone` | No | `statement_timestamp()` | When the row was inserted. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_entity_alias_code` | Check | `CHECK (code = upper(btrim(code)) AND code <> ''::text)` |
| `ai_entity_alias_folded` | Check | `CHECK (alias_folded = lower(regexp_replace(btrim(alias), '\s+'::text, ' '::text, 'g'::text)) AND alias_folded <> ''::text)` |
| `ai_entity_alias_type` | Check | `CHECK (alias_type = ANY (ARRAY['MANUAL'::text, 'FORMER_CODE'::text]))` |
| `AI_entity_alias_pkey` | Primary key | `PRIMARY KEY (table_name, column_name, alias_folded, code)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_entity_alias_pkey` | `CREATE UNIQUE INDEX "AI_entity_alias_pkey" ON public."AI_entity_alias" USING btree (table_name, column_name, alias_folded, code)` |

## AI_formula_reference

Global reference catalog of calculation formulas for the orchestrator; entries document a formula, not a verified or executable implementation.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `calculation_id` | `text` | No | — | Stable unique formula ID. |
| `calculation_name` | `text` | No | — | Display name for agent and human review. |
| `description` | `text` | No | — | What the formula computes. |
| `required_inputs` | `text` | No | — | Semicolon-delimited logical input roles, NOT actual Postgres column names. |
| `formula_method` | `text` | No | — | The documented formula or method text; renamed from source column "formula / method". |
| `parameters` | `text` | No | — | Documented parameter names/defaults as free text; enforcement belongs in code. |
| `output` | `text` | No | — | Name of the documented output value. |
| `implementation` | `text` | No | — | Suggested implementation stack; NOT evidence of installed/registered tooling. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_formula_reference_nonempty_id` | Check | `CHECK (calculation_id ~ '^[A-Za-z][A-Za-z0-9_]{0,62}$'::text)` |
| `AI_formula_reference_pkey` | Primary key | `PRIMARY KEY (calculation_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_formula_reference_pkey` | `CREATE UNIQUE INDEX "AI_formula_reference_pkey" ON public."AI_formula_reference" USING btree (calculation_id)` |

## AI_method_guide

Model-facing menu and manual of the analysis paths (G1-G4) and session helpers: when to use and not, inputs, limits, what the backend checks, results, common errors and tested examples; bound to the code by guides_sha256.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `name` | `text` | No | — | Guide name (free_code, event_study, hypothesis_plan, multi_angle or a session helper's guide). |
| `guides_version` | `integer` | No | — | Version of the method guides content. |
| `kind` | `text` | No | — | PATH (an analysis path G1-G4) or HELPER (a session helper). |
| `g` | `text` | Yes | — | The analysis path G1, G2, G3 or G4; NULL for a helper guide. |
| `guide` | `jsonb` | No | — | JSON object: when to use and not, inputs with defaults, limits, what the backend checks and does not, results, common errors and examples. |
| `guide_sha256` | `text` | No | — | Hash of this guide; the conversation data record keeps it to carry the version a model opened. |
| `guides_sha256` | `text` | No | — | Hash of all guides; market-ai-orc serves them only when it equals the sandbox's and its own. |
| `is_active` | `boolean` | No | `true` | Whether the guide is offered to the model. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Row creation time. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Last update time. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_method_guide_g` | Check | `CHECK (g IS NULL OR (g = ANY (ARRAY['G1'::text, 'G2'::text, 'G3'::text, 'G4'::text])))` |
| `ai_method_guide_json` | Check | `CHECK (jsonb_typeof(guide) = 'object'::text AND (guide ->> 'name'::text) = name)` |
| `ai_method_guide_kind` | Check | `CHECK (kind = ANY (ARRAY['PATH'::text, 'HELPER'::text]))` |
| `ai_method_guide_name` | Check | `CHECK (name ~ '^[a-z][a-z0-9_]{0,62}$'::text)` |
| `ai_method_guide_path_has_g` | Check | `CHECK ((kind = 'PATH'::text) = (g IS NOT NULL))` |
| `ai_method_guide_sha` | Check | `CHECK (guide_sha256 ~ '^[0-9a-f]{64}$'::text AND guides_sha256 ~ '^[0-9a-f]{64}$'::text)` |
| `AI_method_guide_pkey` | Primary key | `PRIMARY KEY (name, guides_version)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_method_guide_pkey` | `CREATE UNIQUE INDEX "AI_method_guide_pkey" ON public."AI_method_guide" USING btree (name, guides_version)` |

## AI_metric_catalog

Official metrics market-ai-orc's query_metric answers in one SQL Governor summary: source table, measure column, rule over time, dimensions, default row filter and meaning. Units and additivity are read from AI_column_catalog.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `metric_id` | `text` | No | — | Stable name of the metric the model passes to query_metric. |
| `metric_version` | `integer` | No | `1` | Version of the metric definition; a change is a new version. |
| `label` | `text` | No | — | Indonesian label shown to users. |
| `description` | `text` | No | — | What the metric measures, in plain words. |
| `source_table` | `text` | No | — | The governed table the metric is computed from. |
| `measure_column` | `text` | No | — | The column the metric summarises. |
| `time_function` | `text` | No | — | How the metric runs over the period: SUM, MIN, MAX, FIRST, LAST or COUNT; checked against the column's catalog rule by the Governor. |
| `entity_column` | `text` | No | — | The column the entities of a question (tickers or symbols) filter. |
| `default_dimensions` | `ARRAY` | No | `ARRAY[]::text[]` | The columns the result is split by when the question names none. |
| `allowed_dimensions` | `ARRAY` | No | `ARRAY[]::text[]` | Every column the result may be split by. |
| `default_scope` | `jsonb` | No | `'{"type": "ALL"}'::jsonb` | A canonical scope tree always applied (ALL: none). |
| `formula` | `text` | No | — | The computation in words. |
| `interpretation` | `text` | No | — | How to read the value. |
| `recommended_use` | `text` | No | — | The questions the metric answers. |
| `misuse_warning` | `text` | No | — | How the metric is misread or misused. |
| `review_status` | `text` | No | `'INFERRED'::text` | INFERRED (proposed), REVIEWED or VERIFIED (confirmed by the user). |
| `source_decision` | `text` | No | — | The user decision the metric comes from. |
| `is_active` | `boolean` | No | `true` | Whether query_metric offers this version. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | When the row was inserted. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_metric_catalog_dimensions` | Check | `CHECK (default_dimensions <@ allowed_dimensions AND (entity_column = ANY (allowed_dimensions)))` |
| `ai_metric_catalog_function` | Check | `CHECK (time_function = ANY (ARRAY['SUM'::text, 'MIN'::text, 'MAX'::text, 'FIRST'::text, 'LAST'::text, 'COUNT'::text]))` |
| `ai_metric_catalog_id` | Check | `CHECK (metric_id ~ '^[a-z][a-z0-9_]{0,63}$'::text AND metric_version >= 1)` |
| `ai_metric_catalog_review` | Check | `CHECK (review_status = ANY (ARRAY['INFERRED'::text, 'REVIEWED'::text, 'VERIFIED'::text]))` |
| `ai_metric_catalog_scope` | Check | `CHECK (jsonb_typeof(default_scope) = 'object'::text AND default_scope ? 'type'::text)` |
| `AI_metric_catalog_pkey` | Primary key | `PRIMARY KEY (metric_id, metric_version)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_metric_catalog_pkey` | `CREATE UNIQUE INDEX "AI_metric_catalog_pkey" ON public."AI_metric_catalog" USING btree (metric_id, metric_version)` |
| `ai_metric_catalog_one_active` | `CREATE UNIQUE INDEX ai_metric_catalog_one_active ON public."AI_metric_catalog" USING btree (metric_id) WHERE is_active` |

## AI_research_catalog

Global reference catalog of research methods for the orchestrator; entries do not enable sandbox execution.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `method_id` | `text` | No | — | Stable unique method ID. |
| `method_name` | `text` | No | — | Display name for agent and human review. |
| `category` | `text` | No | — | Broad method family. |
| `purpose` | `text` | No | — | Method objective, not proof of enabled tooling. |
| `example_question` | `text` | No | — | Illustrative natural-language request. |
| `analysis_kind` | `text` | No | — | Evidence type: descriptive, exploratory, conditional_outcome or inference. |
| `input_grain` | `text` | No | — | Observation granularity required by analysis. |
| `required_inputs_json` | `jsonb` | No | — | JSON array of logical input roles, NOT actual Postgres column names. |
| `optional_inputs_json` | `jsonb` | No | — | JSON array of additional logical input roles. |
| `future_outcome_required` | `boolean` | No | — | True if a forward or outcome variable is part of this method. |
| `supports_numeric_directly` | `boolean` | No | — | False if categorical/binary encoding is required. |
| `preprocessing` | `text` | No | — | Preparation, time alignment and signal availability requirements. |
| `parameter_keys_json` | `jsonb` | No | — | JSON array of unresolved analysis parameter names; no silently imposed numeric defaults. |
| `expected_outputs_json` | `jsonb` | No | — | JSON array of expected result field names. |
| `validation_requirements_json` | `jsonb` | No | — | JSON array of method-specific checks; enforcement belongs in code. |
| `main_risks` | `text` | No | — | Likely data, model or interpretation failure modes. |
| `compute_strategy` | `text` | No | — | Execution hint, not a resource guarantee. |
| `tool_or_library_examples` | `text` | No | — | Potential libraries; NOT evidence of installed/registered tools. |
| `implementation_status` | `text` | No | — | REFERENCE_ONLY until developer implements, tests and registers a usable tool. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_research_json_arrays` | Check | `CHECK (jsonb_typeof(required_inputs_json) = 'array'::text AND jsonb_typeof(optional_inputs_json) = 'array'::text AND jsonb_typeof(parameter_keys_json) = 'array'::text AND jsonb_typeof(expected_outputs_json) = 'array'::text AND jsonb_typeof(validation_requirements_json) = 'array'::text)` |
| `ai_research_nonempty_id` | Check | `CHECK (method_id ~ '^[A-Za-z][A-Za-z0-9_]{0,62}$'::text)` |
| `ai_research_nonempty_status` | Check | `CHECK (length(TRIM(BOTH FROM implementation_status)) > 0)` |
| `AI_research_catalog_pkey` | Primary key | `PRIMARY KEY (method_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_research_catalog_pkey` | `CREATE UNIQUE INDEX "AI_research_catalog_pkey" ON public."AI_research_catalog" USING btree (method_id)` |

## AI_research_library

Model-facing description of the eight Multi-Angle Research methods (roles, parameters, data requirements, interpretation, misuse warning), generated from the sandbox research library and bound to it by library_sha256.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `method_id` | `text` | No | — | Registered method id (research_plan/v2 method_id). |
| `engine_version` | `integer` | No | — | Version of the statistical engines the row describes. |
| `library_version` | `integer` | No | — | Version of the research library content. |
| `method_family` | `text` | No | — | One of the five method families; an agreement between angles needs two families. |
| `question_shape` | `text` | No | — | The question the method answers, in general form. |
| `input_roles` | `jsonb` | No | — | JSON array of input roles (role, type, required, meaning); logical roles, not column names. |
| `required_parameters` | `jsonb` | No | — | JSON array of the parameters an angle of this method must set, with their rules. |
| `optional_parameters` | `jsonb` | No | — | JSON array of the parameters an angle may set, with their rules. |
| `data_requirements` | `jsonb` | No | — | JSON object: entity column, label constancy, outcome kind, minimum entities per date and notes; the feasibility check enforces them. |
| `common_requirements` | `jsonb` | No | — | JSON array of the requirements every method shares (one row per entity and date, declarations, forward returns). |
| `sample_unit` | `text` | No | — | Unit of the effective sample: DATES, ENTITIES or DATES_AUTOCORRELATION_ADJUSTED. |
| `secondary_checks` | `jsonb` | No | — | JSON array of checks that must pass for SUPPORTED (for example monotonicity). |
| `decision_rules_ref` | `text` | No | — | Where the status rules are defined; enforcement is research_engines.decide in code. |
| `interpretation` | `text` | No | — | What the method's estimate means. |
| `misuse_warning` | `text` | No | — | How the result is commonly misread. |
| `example_question` | `text` | No | — | An illustrative question the method answers. |
| `library_sha256` | `text` | No | — | Hash of the whole library; market-ai-orc enables multi-angle research only when it equals the sandbox's and its own. |
| `is_active` | `boolean` | No | `true` | Whether the method is offered to the model. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Row creation time. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Last update time. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_research_library_family` | Check | `CHECK (method_family = ANY (ARRAY['CONDITIONAL_OUTCOME'::text, 'PERSISTENCE'::text, 'GROUP_COMPARISON'::text, 'QUANTILE_RANKING'::text, 'TEMPORAL_DEPENDENCY'::text]))` |
| `ai_research_library_json` | Check | `CHECK (jsonb_typeof(input_roles) = 'array'::text AND jsonb_typeof(required_parameters) = 'array'::text AND jsonb_typeof(optional_parameters) = 'array'::text AND jsonb_typeof(data_requirements) = 'object'::text AND jsonb_typeof(common_requirements) = 'array'::text AND jsonb_typeof(secondary_checks) = 'array'::text)` |
| `ai_research_library_method_id` | Check | `CHECK (method_id ~ '^[a-z][a-z0-9_]{0,62}$'::text)` |
| `ai_research_library_sample_unit` | Check | `CHECK (sample_unit = ANY (ARRAY['DATES'::text, 'ENTITIES'::text, 'DATES_AUTOCORRELATION_ADJUSTED'::text]))` |
| `ai_research_library_sha` | Check | `CHECK (library_sha256 ~ '^[0-9a-f]{64}$'::text)` |
| `AI_research_library_pkey` | Primary key | `PRIMARY KEY (method_id, engine_version)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_research_library_pkey` | `CREATE UNIQUE INDEX "AI_research_library_pkey" ON public."AI_research_library" USING btree (method_id, engine_version)` |

## AI_research_run_audit

Durable audit of market-ai-orc runs: the question, the final answer, its evidence label and gate outcome, and every experiment with its Research Governor decision, validation, evidence decision and fingerprints.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `request_id` | `text` | No | — | The orchestrator request_id of the run (one research run = one market-ai-orc request). |
| `recorded_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | When the audit row was written. |
| `status` | `text` | No | — | Run status returned to the caller: COMPLETED, NEEDS_CLARIFICATION, AWAITING_CONFIRMATION (a Research Plan awaits the user's approval), LIMITED or FAILED. |
| `response_type` | `text` | Yes | — | ANSWER, CLARIFICATION, RESEARCH_PLAN_CONFIRMATION or LIMITATION; NULL for a failed run. |
| `evidence_label` | `text` | Yes | — | The evidence label of the final answer (FACT ... NOT_VALIDATED); NULL without data numbers. |
| `validation_gate` | `text` | No | — | What the answer gate did: NOT_APPLICABLE, PASSED, ANNOTATED or FORCED_LIMITATION. |
| `error_code` | `text` | Yes | — | Error code of a failed run, else NULL. |
| `question_sha256` | `text` | No | — | SHA-256 of the user's message. |
| `question` | `text` | No | — | The user's message (at most 16000 characters). |
| `answer_sha256` | `text` | Yes | — | SHA-256 of the final answer text; NULL for a failed run. |
| `answer` | `text` | Yes | — | The final answer text (at most 20000 characters); NULL for a failed run. |
| `limitations` | `jsonb` | No | `'[]'::jsonb` | JSON array of the limitation lines returned with the answer. |
| `number_provenance` | `jsonb` | Yes | — | JSON {checked, unsupported} of the answer's numbers, or NULL. |
| `experiments` | `jsonb` | No | `'[]'::jsonb` | JSON array of the run's analysis specs: governor decision, validation, evidence decision, whether the answer relies on it (RETAINED/DISCARDED/FOLLOWED_UP/NOT_RUN), code and dataset fingerprints. |
| `datasets` | `jsonb` | No | `'[]'::jsonb` | JSON array of governed datasets used: dataset_id, checksum, row count, source tables, completeness. |
| `budget` | `jsonb` | No | `'{}'::jsonb` | JSON of the run's budgets as the sandbox counted them (analyses, specs, CPU, research experiments). |
| `model` | `text` | No | — | The OpenRouter model identifier the run used. |
| `tool_call_count` | `integer` | No | — | Tool calls in the run. |
| `total_tokens` | `integer` | No | — | Provider-reported total tokens of the run. |
| `duration_ms` | `integer` | No | — | Run duration in milliseconds. |
| `sandbox_summary_status` | `text` | No | — | State of the sandbox run record when copied: REPORTED, AWAITING_REPORT, ACTIVE, UNAVAILABLE or NOT_USED. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `ai_research_run_audit_counts_check` | Check | `CHECK (tool_call_count >= 0 AND total_tokens >= 0 AND duration_ms >= 0)` |
| `ai_research_run_audit_gate_check` | Check | `CHECK (validation_gate = ANY (ARRAY['NOT_APPLICABLE'::text, 'PASSED'::text, 'ANNOTATED'::text, 'FORCED_LIMITATION'::text]))` |
| `ai_research_run_audit_hash_check` | Check | `CHECK (question_sha256 ~ '^[0-9a-f]{64}$'::text AND (answer_sha256 IS NULL OR answer_sha256 ~ '^[0-9a-f]{64}$'::text))` |
| `ai_research_run_audit_json_check` | Check | `CHECK (jsonb_typeof(limitations) = 'array'::text AND jsonb_typeof(experiments) = 'array'::text AND jsonb_typeof(datasets) = 'array'::text AND jsonb_typeof(budget) = 'object'::text)` |
| `ai_research_run_audit_request_id_check` | Check | `CHECK (request_id ~ '^[A-Za-z0-9._:-]{1,200}$'::text)` |
| `ai_research_run_audit_response_check` | Check | `CHECK (response_type IS NULL OR (response_type = ANY (ARRAY['ANSWER'::text, 'CLARIFICATION'::text, 'RESEARCH_PLAN_CONFIRMATION'::text, 'LIMITATION'::text])))` |
| `ai_research_run_audit_sandbox_check` | Check | `CHECK (sandbox_summary_status = ANY (ARRAY['REPORTED'::text, 'AWAITING_REPORT'::text, 'ACTIVE'::text, 'UNAVAILABLE'::text, 'NOT_USED'::text]))` |
| `ai_research_run_audit_status_check` | Check | `CHECK (status = ANY (ARRAY['COMPLETED'::text, 'NEEDS_CLARIFICATION'::text, 'AWAITING_CONFIRMATION'::text, 'LIMITED'::text, 'FAILED'::text]))` |
| `ai_research_run_audit_text_check` | Check | `CHECK (length(question) <= 16000 AND (answer IS NULL OR length(answer) <= 20000))` |
| `AI_research_run_audit_pkey` | Primary key | `PRIMARY KEY (request_id)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_research_run_audit_pkey` | `CREATE UNIQUE INDEX "AI_research_run_audit_pkey" ON public."AI_research_run_audit" USING btree (request_id)` |
| `ai_research_run_audit_recorded_idx` | `CREATE INDEX ai_research_run_audit_recorded_idx ON public."AI_research_run_audit" USING btree (recorded_at)` |

## AI_table_catalog

AI-facing master list and bounded-access contract for seven approved source and Feature tables.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `table_name` | `text` | No | — | Governed table_name field of AI_table_catalog; see the creating migration for its exact contract. |
| `description` | `text` | No | — | Governed description field of AI_table_catalog; see the creating migration for its exact contract. |
| `category` | `text` | No | — | Governed category field of AI_table_catalog; see the creating migration for its exact contract. |
| `grain` | `text` | No | — | Governed grain field of AI_table_catalog; see the creating migration for its exact contract. |
| `primary_key_columns` | `ARRAY` | No | — | Governed primary_key_columns field of AI_table_catalog; see the creating migration for its exact contract. |
| `time_column` | `text` | Yes | — | Governed time_column field of AI_table_catalog; see the creating migration for its exact contract. |
| `entity_column` | `text` | No | — | Governed entity_column field of AI_table_catalog; see the creating migration for its exact contract. |
| `owner` | `text` | No | `'Saniti'::text` | Governed owner field of AI_table_catalog; see the creating migration for its exact contract. |
| `is_active` | `boolean` | No | `true` | Governed is_active field of AI_table_catalog; see the creating migration for its exact contract. |
| `ai_access_level` | `text` | No | `'BOUNDED_READ'::text` | Governed ai_access_level field of AI_table_catalog; see the creating migration for its exact contract. |
| `freshness_sla` | `interval` | Yes | — | Governed freshness_sla field of AI_table_catalog; see the creating migration for its exact contract. |
| `coverage_enabled` | `boolean` | No | `true` | Governed coverage_enabled field of AI_table_catalog; see the creating migration for its exact contract. |
| `documentation_status` | `text` | No | — | Governed documentation_status field of AI_table_catalog; see the creating migration for its exact contract. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed created_at field of AI_table_catalog; see the creating migration for its exact contract. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Governed updated_at field of AI_table_catalog; see the creating migration for its exact contract. |
| `data_domain` | `text` | No | — | Catalog-managed subject area of the table (MARKET, MACRO, RATES, FUNDAMENTAL, ...); validated by syntax, resolved from catalog rows, never a code enum. |
| `entity_type` | `text` | No | — | Catalog-managed type of the entity identified by entity_column (STOCK, BROKER, ...). |
| `asset_type` | `text` | Yes | — | Asset type of the entities when they are assets (IDX_EQUITY); NULL for non-asset entities such as brokers or macro series. |
| `supported_frequencies` | `ARRAY` | No | — | Observation frequencies the table supports; {STATIC} exactly when time_column is NULL. |
| `time_semantics` | `text` | Yes | — | Meaning of time_column values (exchange trading date, observation date) or that the table holds current-state reference data. |
| `subject_metadata_status` | `text` | No | `'INFERRED'::text` | Review state of the subject values: INFERRED (seeded by migration 20260925_001), REVIEWED, or VERIFIED after a person confirms them. |
| `row_presence` | `text` | Yes | — | What a missing row of the table means: DENSE (every expected date has a row; an absent row is missing data), ACTIVITY_ONLY (a row exists only when something happened; an absent row on a trading day means none happened) or NOT_APPLICABLE (no time column). |
| `row_presence_status` | `text` | Yes | — | Review state of row_presence: INFERRED (seeded by migration 20261009_002 from time_column and a read-only measurement), REVIEWED or VERIFIED after a person confirms it. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `AI_table_catalog_access_check` | Check | `CHECK (ai_access_level = ANY (ARRAY['BOUNDED_READ'::text, 'DENIED'::text]))` |
| `AI_table_catalog_asset_type_check` | Check | `CHECK (asset_type IS NULL OR asset_type ~ '^[A-Z][A-Z0-9_]{1,39}$'::text)` |
| `AI_table_catalog_category_check` | Check | `CHECK (category = ANY (ARRAY['REFERENCE'::text, 'TRANSACTIONAL'::text, 'FEATURE'::text]))` |
| `AI_table_catalog_data_domain_check` | Check | `CHECK (data_domain ~ '^[A-Z][A-Z0-9_]{1,39}$'::text)` |
| `AI_table_catalog_documentation_check` | Check | `CHECK (documentation_status = ANY (ARRAY['VERIFIED'::text, 'PARTIAL'::text, 'NEEDS_REVIEW'::text]))` |
| `AI_table_catalog_entity_type_check` | Check | `CHECK (entity_type ~ '^[A-Z][A-Z0-9_]{1,39}$'::text)` |
| `AI_table_catalog_frequencies_check` | Check | `CHECK (cardinality(supported_frequencies) >= 1 AND cardinality(supported_frequencies) <= 8 AND supported_frequencies <@ ARRAY['STATIC'::text, '1MIN'::text, '5MIN'::text, '15MIN'::text, '1H'::text, '1D'::text, '1W'::text, '1M'::text, '1Q'::text, '1Y'::text] AND (time_column IS NULL) = (supported_frequencies = ARRAY['STATIC'::text]))` |
| `AI_table_catalog_name_check` | Check | `CHECK (btrim(table_name) <> ''::text)` |
| `AI_table_catalog_row_presence_check` | Check | `CHECK (row_presence IS NULL OR (row_presence = ANY (ARRAY['DENSE'::text, 'ACTIVITY_ONLY'::text, 'NOT_APPLICABLE'::text])))` |
| `AI_table_catalog_row_presence_status_check` | Check | `CHECK (row_presence_status IS NULL OR (row_presence_status = ANY (ARRAY['INFERRED'::text, 'REVIEWED'::text, 'VERIFIED'::text])))` |
| `AI_table_catalog_row_presence_time_check` | Check | `CHECK (row_presence IS NULL OR (row_presence = 'NOT_APPLICABLE'::text) = (time_column IS NULL))` |
| `AI_table_catalog_subject_status_check` | Check | `CHECK (subject_metadata_status = ANY (ARRAY['INFERRED'::text, 'REVIEWED'::text, 'VERIFIED'::text]))` |
| `AI_table_catalog_timestamp_check` | Check | `CHECK (updated_at >= created_at)` |
| `AI_table_catalog_pkey` | Primary key | `PRIMARY KEY (table_name)` |

### Indexes

| Name | Definition |
|---|---|
| `AI_table_catalog_pkey` | `CREATE UNIQUE INDEX "AI_table_catalog_pkey" ON public."AI_table_catalog" USING btree (table_name)` |

## Analysis_Evidence

Compact reproducible evidence supporting material AI analysis claims.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `evidence_id` | `uuid` | No | `gen_random_uuid()` | Physical evidence_id field for Analysis_Evidence. |
| `request_id` | `uuid` | No | — | Physical request_id field for Analysis_Evidence. |
| `step_id` | `bigint` | Yes | — | Physical step_id field for Analysis_Evidence. |
| `evidence_type` | `text` | No | — | Physical evidence_type field for Analysis_Evidence. |
| `claim` | `text` | No | — | Physical claim field for Analysis_Evidence. |
| `compact_payload` | `jsonb` | No | — | Physical compact_payload field for Analysis_Evidence. |
| `query_hash` | `text` | Yes | — | Physical query_hash field for Analysis_Evidence. |
| `source_tables` | `ARRAY` | No | `'{}'::text[]` | Physical source_tables field for Analysis_Evidence. |
| `source_row_count` | `bigint` | Yes | — | Physical source_row_count field for Analysis_Evidence. |
| `analysis_ready_date` | `date` | Yes | — | Physical analysis_ready_date field for Analysis_Evidence. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Physical created_at field for Analysis_Evidence. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Analysis_Evidence_row_count_check` | Check | `CHECK (source_row_count IS NULL OR source_row_count >= 0)` |
| `Analysis_Evidence_type_check` | Check | `CHECK (evidence_type = ANY (ARRAY['OBSERVATION'::text, 'QUALITY'::text, 'ANOMALY'::text, 'STATISTIC'::text, 'HISTORICAL_TEST'::text, 'WARNING'::text]))` |
| `Analysis_Evidence_request_id_fkey` | Foreign key | `FOREIGN KEY (request_id) REFERENCES "Analysis_Request"(request_id) ON DELETE CASCADE` |
| `Analysis_Evidence_step_id_fkey` | Foreign key | `FOREIGN KEY (step_id) REFERENCES "Analysis_Step_Log"(step_id) ON DELETE SET NULL` |
| `Analysis_Evidence_pkey` | Primary key | `PRIMARY KEY (evidence_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Analysis_Evidence_pkey` | `CREATE UNIQUE INDEX "Analysis_Evidence_pkey" ON public."Analysis_Evidence" USING btree (evidence_id)` |
| `Analysis_Evidence_request_idx` | `CREATE INDEX "Analysis_Evidence_request_idx" ON public."Analysis_Evidence" USING btree (request_id, created_at)` |

## Analysis_Model_Call

Per-provider-call audit containing usage, progressive tool exposure, a concise decision summary, and temporarily retained provider-returned reasoning.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `model_call_id` | `bigint` | No | — | Generated model-call audit identifier. |
| `request_id` | `uuid` | No | — | Analysis request that caused this provider call. |
| `iteration_number` | `integer` | No | — | One-based provider-call number within the analysis request. |
| `provider` | `text` | No | — | Allowlisted provider selected by runtime configuration. |
| `model` | `text` | No | — | Exact configured provider model identifier. |
| `reasoning_effort` | `text` | No | — | Configured reasoning effort sent to the provider. |
| `stage` | `text` | No | — | Progressive analytical stage active for this call. |
| `exposed_tool_families` | `ARRAY` | No | `'{}'::text[]` | Tool families exposed to this specific model call. |
| `provider_response_id` | `text` | Yes | — | Provider response identifier when returned. |
| `decision_summary` | `text` | Yes | — | Concise provider reasoning summary when supplied; otherwise a deterministic summary of the requested tool or final-answer action. |
| `decision_summary_source` | `text` | No | — | PROVIDER_REASONING or DERIVED_ACTION; never an invented chain-of-thought reconstruction. |
| `reasoning_format` | `text` | No | `'NONE'::text` | NONE, TEXT, SUMMARY, ENCRYPTED, MIXED, or PURGED representation actually stored. |
| `reasoning_details` | `jsonb` | No | `'[]'::jsonb` | Bounded provider-returned reasoning blocks only; prompts and tool results are not copied here and expired details are replaced by an empty array. |
| `input_tokens` | `integer` | No | `0` | Provider-reported input tokens for this one call. |
| `output_tokens` | `integer` | No | `0` | Provider-reported output tokens for this one call. |
| `reasoning_tokens` | `integer` | No | `0` | Provider-reported reasoning-token subset when available; zero means unavailable or zero, not an estimate. |
| `active_context_tokens` | `integer` | No | `0` | Backend estimate of active instructions, input items, and tool schemas for this call. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | UTC database timestamp when the audit row was written. |
| `reasoning_expires_at` | `timestamp with time zone` | No | — | UTC deadline after which raw provider-returned reasoning is purged. |
| `reasoning_purged_at` | `timestamp with time zone` | Yes | — | UTC timestamp when reasoning_details was cleared; NULL while retained or absent. |
| `attempt_number` | `integer` | No | — | One-based Analysis_Request processing attempt; iteration numbering restarts within each lease attempt. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Analysis_Model_Call_attempt_check` | Check | `CHECK (attempt_number > 0)` |
| `Analysis_Model_Call_decision_source_check` | Check | `CHECK (decision_summary_source = ANY (ARRAY['PROVIDER_REASONING'::text, 'DERIVED_ACTION'::text]))` |
| `Analysis_Model_Call_iteration_check` | Check | `CHECK (iteration_number > 0)` |
| `Analysis_Model_Call_provider_check` | Check | `CHECK (provider = ANY (ARRAY['openai'::text, 'openrouter'::text]))` |
| `Analysis_Model_Call_reasoning_array_check` | Check | `CHECK (jsonb_typeof(reasoning_details) = 'array'::text)` |
| `Analysis_Model_Call_reasoning_format_check` | Check | `CHECK (reasoning_format = ANY (ARRAY['NONE'::text, 'TEXT'::text, 'SUMMARY'::text, 'ENCRYPTED'::text, 'MIXED'::text, 'PURGED'::text]))` |
| `Analysis_Model_Call_retention_check` | Check | `CHECK (reasoning_expires_at >= created_at AND (reasoning_purged_at IS NULL OR reasoning_purged_at >= created_at))` |
| `Analysis_Model_Call_stage_check` | Check | `CHECK (stage = ANY (ARRAY['DISCOVERY'::text, 'SCREENING'::text, 'HISTORICAL_VALIDATION'::text, 'ADVANCED'::text, 'FINAL'::text]))` |
| `Analysis_Model_Call_token_counts_check` | Check | `CHECK (input_tokens >= 0 AND output_tokens >= 0 AND reasoning_tokens >= 0 AND active_context_tokens >= 0)` |
| `Analysis_Model_Call_request_id_fkey` | Foreign key | `FOREIGN KEY (request_id) REFERENCES "Analysis_Request"(request_id) ON DELETE CASCADE` |
| `Analysis_Model_Call_pkey` | Primary key | `PRIMARY KEY (model_call_id)` |
| `Analysis_Model_Call_request_attempt_iteration_key` | Unique | `UNIQUE (request_id, attempt_number, iteration_number)` |

### Indexes

| Name | Definition |
|---|---|
| `Analysis_Model_Call_pkey` | `CREATE UNIQUE INDEX "Analysis_Model_Call_pkey" ON public."Analysis_Model_Call" USING btree (model_call_id)` |
| `Analysis_Model_Call_request_attempt_iteration_key` | `CREATE UNIQUE INDEX "Analysis_Model_Call_request_attempt_iteration_key" ON public."Analysis_Model_Call" USING btree (request_id, attempt_number, iteration_number)` |
| `Analysis_Model_Call_retention_idx` | `CREATE INDEX "Analysis_Model_Call_retention_idx" ON public."Analysis_Model_Call" USING btree (reasoning_expires_at) WHERE (reasoning_format <> ALL (ARRAY['NONE'::text, 'PURGED'::text]))` |

## Analysis_Request

Durable AI analysis request lifecycle, structured result, progressive tool exposure state, and token usage.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `request_id` | `uuid` | No | `gen_random_uuid()` | Physical request_id field for Analysis_Request. |
| `user_reference` | `text` | Yes | — | Physical user_reference field for Analysis_Request. |
| `question` | `text` | No | — | Physical question field for Analysis_Request. |
| `status` | `text` | No | `'PENDING'::text` | Physical status field for Analysis_Request. |
| `current_stage` | `text` | No | `'DISCOVERY'::text` | Physical current_stage field for Analysis_Request. |
| `exposed_tool_families` | `ARRAY` | No | `ARRAY['META'::text, 'DISCOVERY'::text, 'QUALITY'::text]` | Physical exposed_tool_families field for Analysis_Request. |
| `model` | `text` | Yes | — | Physical model field for Analysis_Request. |
| `openai_response_id` | `text` | Yes | — | Physical openai_response_id field for Analysis_Request. |
| `analysis_ready_date` | `date` | Yes | — | Physical analysis_ready_date field for Analysis_Request. |
| `features_used` | `ARRAY` | No | `'{}'::text[]` | Physical features_used field for Analysis_Request. |
| `input_tokens` | `integer` | No | `0` | Physical input_tokens field for Analysis_Request. |
| `output_tokens` | `integer` | No | `0` | Physical output_tokens field for Analysis_Request. |
| `total_tokens` | `integer` | No | `0` | Physical total_tokens field for Analysis_Request. |
| `tool_result_tokens` | `integer` | No | `0` | Physical tool_result_tokens field for Analysis_Request. |
| `history_tokens` | `integer` | No | `0` | Physical history_tokens field for Analysis_Request. |
| `feature_metadata_tokens` | `integer` | No | `0` | Physical feature_metadata_tokens field for Analysis_Request. |
| `tool_call_count` | `integer` | No | `0` | Physical tool_call_count field for Analysis_Request. |
| `tool_iteration_count` | `integer` | No | `0` | Physical tool_iteration_count field for Analysis_Request. |
| `context_compaction_count` | `integer` | No | `0` | Physical context_compaction_count field for Analysis_Request. |
| `answer` | `jsonb` | Yes | — | Physical answer field for Analysis_Request. |
| `recommended_next_analysis` | `jsonb` | No | `'[]'::jsonb` | Physical recommended_next_analysis field for Analysis_Request. |
| `error_message` | `text` | Yes | — | Physical error_message field for Analysis_Request. |
| `attempt_count` | `integer` | No | `0` | Physical attempt_count field for Analysis_Request. |
| `lease_owner` | `text` | Yes | — | Physical lease_owner field for Analysis_Request. |
| `lease_expires_at` | `timestamp with time zone` | Yes | — | Physical lease_expires_at field for Analysis_Request. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Physical created_at field for Analysis_Request. |
| `started_at` | `timestamp with time zone` | Yes | — | Physical started_at field for Analysis_Request. |
| `completed_at` | `timestamp with time zone` | Yes | — | Physical completed_at field for Analysis_Request. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Physical updated_at field for Analysis_Request. |
| `version_snapshot` | `jsonb` | No | `'{}'::jsonb` | Immutable completed-request snapshot of provider/model, orchestrator/prompt, Feature, tool, analytics methodology, query hash, and evidence versions. |
| `methodology_metadata` | `jsonb` | No | `'{}'::jsonb` | Point-in-time universe, survivorship, historical metadata, signal availability, entry time, and look-ahead validation metadata. |
| `current_context_tokens` | `integer` | No | `0` | Estimated active tokens sent on the latest model call; distinct from cumulative input usage. |
| `peak_context_tokens` | `integer` | No | `0` | Maximum active context tokens observed in any single model call for this request. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Analysis_Request_context_tokens_check` | Check | `CHECK (current_context_tokens >= 0 AND peak_context_tokens >= 0 AND peak_context_tokens >= current_context_tokens)` |
| `Analysis_Request_snapshot_object_check` | Check | `CHECK (jsonb_typeof(version_snapshot) = 'object'::text AND jsonb_typeof(methodology_metadata) = 'object'::text)` |
| `Analysis_Request_stage_check` | Check | `CHECK (current_stage = ANY (ARRAY['DISCOVERY'::text, 'SCREENING'::text, 'HISTORICAL_VALIDATION'::text, 'ADVANCED'::text, 'FINAL'::text]))` |
| `Analysis_Request_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'SUCCESS'::text, 'FAILED'::text, 'CANCELLED'::text]))` |
| `Analysis_Request_success_audit_check` | Check | `CHECK (status <> 'SUCCESS'::text OR version_snapshot <> '{}'::jsonb AND methodology_metadata <> '{}'::jsonb)` |
| `Analysis_Request_token_counts_check` | Check | `CHECK (input_tokens >= 0 AND output_tokens >= 0 AND total_tokens >= 0 AND tool_result_tokens >= 0 AND history_tokens >= 0 AND feature_metadata_tokens >= 0 AND tool_call_count >= 0 AND tool_iteration_count >= 0 AND context_compaction_count >= 0 AND attempt_count >= 0)` |
| `Analysis_Request_pkey` | Primary key | `PRIMARY KEY (request_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Analysis_Request_pending_idx` | `CREATE INDEX "Analysis_Request_pending_idx" ON public."Analysis_Request" USING btree (status, created_at) WHERE (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text]))` |
| `Analysis_Request_pkey` | `CREATE UNIQUE INDEX "Analysis_Request_pkey" ON public."Analysis_Request" USING btree (request_id)` |

## Analysis_Step_Log

Audit record for every query, tool, compaction, or analytical step in an AI request.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `step_id` | `bigint` | No | — | Physical step_id field for Analysis_Step_Log. |
| `request_id` | `uuid` | No | — | Physical request_id field for Analysis_Step_Log. |
| `step_number` | `integer` | No | — | Physical step_number field for Analysis_Step_Log. |
| `stage` | `text` | No | — | Physical stage field for Analysis_Step_Log. |
| `tool_name` | `text` | Yes | — | Physical tool_name field for Analysis_Step_Log. |
| `sanitized_arguments` | `jsonb` | No | `'{}'::jsonb` | Physical sanitized_arguments field for Analysis_Step_Log. |
| `estimated_rows` | `bigint` | Yes | — | Physical estimated_rows field for Analysis_Step_Log. |
| `processed_rows` | `bigint` | Yes | — | Physical processed_rows field for Analysis_Step_Log. |
| `returned_rows` | `bigint` | Yes | — | Physical returned_rows field for Analysis_Step_Log. |
| `returned_bytes` | `bigint` | Yes | — | Physical returned_bytes field for Analysis_Step_Log. |
| `llm_result_tokens` | `integer` | Yes | — | Physical llm_result_tokens field for Analysis_Step_Log. |
| `duration_ms` | `integer` | Yes | — | Physical duration_ms field for Analysis_Step_Log. |
| `query_hash` | `text` | Yes | — | Physical query_hash field for Analysis_Step_Log. |
| `evidence_references` | `jsonb` | No | `'[]'::jsonb` | Physical evidence_references field for Analysis_Step_Log. |
| `result_summary` | `jsonb` | Yes | — | Physical result_summary field for Analysis_Step_Log. |
| `status` | `text` | No | — | Physical status field for Analysis_Step_Log. |
| `error_message` | `text` | Yes | — | Physical error_message field for Analysis_Step_Log. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Physical created_at field for Analysis_Step_Log. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Analysis_Step_Log_counts_check` | Check | `CHECK ((estimated_rows IS NULL OR estimated_rows >= 0) AND (processed_rows IS NULL OR processed_rows >= 0) AND (returned_rows IS NULL OR returned_rows >= 0) AND (returned_bytes IS NULL OR returned_bytes >= 0) AND (llm_result_tokens IS NULL OR llm_result_tokens >= 0) AND (duration_ms IS NULL OR duration_ms >= 0))` |
| `Analysis_Step_Log_status_check` | Check | `CHECK (status = ANY (ARRAY['STARTED'::text, 'SUCCESS'::text, 'WARNING'::text, 'FAILED'::text, 'COMPACTED'::text]))` |
| `Analysis_Step_Log_request_id_fkey` | Foreign key | `FOREIGN KEY (request_id) REFERENCES "Analysis_Request"(request_id) ON DELETE CASCADE` |
| `Analysis_Step_Log_pkey` | Primary key | `PRIMARY KEY (step_id)` |
| `Analysis_Step_Log_request_step_key` | Unique | `UNIQUE (request_id, step_number)` |

### Indexes

| Name | Definition |
|---|---|
| `Analysis_Step_Log_pkey` | `CREATE UNIQUE INDEX "Analysis_Step_Log_pkey" ON public."Analysis_Step_Log" USING btree (step_id)` |
| `Analysis_Step_Log_request_idx` | `CREATE INDEX "Analysis_Step_Log_request_idx" ON public."Analysis_Step_Log" USING btree (request_id, step_number)` |
| `Analysis_Step_Log_request_step_key` | `CREATE UNIQUE INDEX "Analysis_Step_Log_request_step_key" ON public."Analysis_Step_Log" USING btree (request_id, step_number)` |

## Analytics_Dataset_Snapshot

Metadata and retention state for immutable bounded raw or Feature analytical input snapshots stored in a private Railway bucket.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `snapshot_id` | `uuid` | No | `gen_random_uuid()` | Immutable snapshot metadata identifier. |
| `request_id` | `uuid` | No | — | Analysis request that owns this snapshot or job. |
| `object_key` | `text` | No | — | Private bucket path; never returned to the model. |
| `content_sha256` | `text` | No | — | Checksum of exact compressed input bytes. |
| `format` | `text` | No | — | Serialized snapshot format and compression contract. |
| `row_count` | `integer` | No | — | Total observations across all snapshot datasets. |
| `column_count` | `integer` | No | — | Sum of selected columns across snapshot datasets. |
| `byte_count` | `integer` | No | — | Uncompressed serialized input size in bytes. |
| `compressed_byte_count` | `integer` | No | — | Private object size in bytes. |
| `schema_json` | `jsonb` | No | — | Dataset names and their exact ordered column names. |
| `source_spec_json` | `jsonb` | No | — | Structured catalog-validated Feature query requests used to build the snapshot. |
| `source_tables` | `ARRAY` | No | — | Exact Feature tables contributing observations. |
| `query_hashes` | `ARRAY` | No | — | Reproducible hashes of controlled PostgreSQL reads. |
| `analysis_ready_date` | `date` | Yes | — | Common safe source date supplied for this analysis. |
| `status` | `text` | No | `'AVAILABLE'::text` | Current lifecycle state under the table-specific status constraint. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Row creation time. |
| `expires_at` | `timestamp with time zone` | No | — | Deadline after which the private input object must be removed. |
| `deleted_at` | `timestamp with time zone` | Yes | — | Time the private input object was confirmed deleted. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Analytics_Dataset_Snapshot_counts_check` | Check | `CHECK (row_count > 0 AND column_count > 0 AND byte_count > 0 AND compressed_byte_count > 0)` |
| `Analytics_Dataset_Snapshot_expiry_check` | Check | `CHECK (expires_at > created_at)` |
| `Analytics_Dataset_Snapshot_format_check` | Check | `CHECK (format = 'JSON_GZIP'::text)` |
| `Analytics_Dataset_Snapshot_hash_check` | Check | `CHECK (content_sha256 ~ '^[0-9a-f]{64}$'::text)` |
| `Analytics_Dataset_Snapshot_json_check` | Check | `CHECK (jsonb_typeof(schema_json) = 'object'::text AND jsonb_typeof(source_spec_json) = 'array'::text)` |
| `Analytics_Dataset_Snapshot_status_check` | Check | `CHECK (status = ANY (ARRAY['AVAILABLE'::text, 'EXPIRED'::text, 'DELETED'::text]))` |
| `Analytics_Dataset_Snapshot_request_id_fkey` | Foreign key | `FOREIGN KEY (request_id) REFERENCES "Analysis_Request"(request_id) ON DELETE CASCADE` |
| `Analytics_Dataset_Snapshot_pkey` | Primary key | `PRIMARY KEY (snapshot_id)` |
| `Analytics_Dataset_Snapshot_content_sha256_key` | Unique | `UNIQUE (content_sha256)` |
| `Analytics_Dataset_Snapshot_object_key_key` | Unique | `UNIQUE (object_key)` |

### Indexes

| Name | Definition |
|---|---|
| `Analytics_Dataset_Snapshot_content_sha256_key` | `CREATE UNIQUE INDEX "Analytics_Dataset_Snapshot_content_sha256_key" ON public."Analytics_Dataset_Snapshot" USING btree (content_sha256)` |
| `Analytics_Dataset_Snapshot_expiry_idx` | `CREATE INDEX "Analytics_Dataset_Snapshot_expiry_idx" ON public."Analytics_Dataset_Snapshot" USING btree (expires_at, snapshot_id) WHERE (status = 'AVAILABLE'::text)` |
| `Analytics_Dataset_Snapshot_object_key_key` | `CREATE UNIQUE INDEX "Analytics_Dataset_Snapshot_object_key_key" ON public."Analytics_Dataset_Snapshot" USING btree (object_key)` |
| `Analytics_Dataset_Snapshot_pkey` | `CREATE UNIQUE INDEX "Analytics_Dataset_Snapshot_pkey" ON public."Analytics_Dataset_Snapshot" USING btree (snapshot_id)` |
| `Analytics_Dataset_Snapshot_request_idx` | `CREATE INDEX "Analytics_Dataset_Snapshot_request_idx" ON public."Analytics_Dataset_Snapshot" USING btree (request_id, created_at DESC)` |

## Analytics_Job

Durable queue, lease, resource contract, result, and failure audit for separately authenticated query-sandbox and statistical-validation workers.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `job_id` | `uuid` | No | `gen_random_uuid()` | Generic analytics job identifier. |
| `request_id` | `uuid` | No | — | Analysis request that owns this snapshot or job. |
| `snapshot_id` | `uuid` | No | — | Immutable snapshot metadata identifier. |
| `job_label` | `text` | No | — | Stable per-request idempotency label chosen for one analytical hypothesis. |
| `purpose` | `text` | No | — | Human-readable analytical question addressed by the job. |
| `method` | `text` | No | — | Versioned safe execution surface; v1 is SAFE_DUCKDB_SQL. |
| `analysis_spec_json` | `jsonb` | No | — | Bounded worker computation over named snapshot datasets. |
| `status` | `text` | No | `'PENDING'::text` | Current lifecycle state under the table-specific status constraint. |
| `attempt_count` | `smallint` | No | `0` | Number of successful worker lease claims. |
| `max_attempts` | `smallint` | No | `3` | Retry ceiling after expired worker leases. |
| `worker_id` | `text` | Yes | — | Ephemeral identifier of the worker holding the lease. |
| `lease_token` | `uuid` | Yes | — | Random token required to complete or fail the current lease. |
| `lease_expires_at` | `timestamp with time zone` | Yes | — | Expiry of the current worker lease. |
| `max_runtime_seconds` | `integer` | No | — | Per-job worker execution timeout copied from configuration. |
| `max_memory_mb` | `integer` | No | — | Per-job DuckDB memory ceiling copied from configuration. |
| `max_result_rows` | `integer` | No | — | Maximum analytical result rows accepted by the backend. |
| `max_result_bytes` | `integer` | No | — | Maximum serialized analytical result bytes accepted by the backend. |
| `result_json` | `jsonb` | Yes | — | Compact successful result; never the full analytical input. |
| `evidence_id` | `uuid` | Yes | — | Evidence record automatically created for a successful analytical job. |
| `error_class` | `text` | Yes | — | Bounded machine-readable failure category. |
| `error_message` | `text` | Yes | — | Bounded failure explanation without credentials or raw snapshot content. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Row creation time. |
| `started_at` | `timestamp with time zone` | Yes | — | Time of first worker lease. |
| `completed_at` | `timestamp with time zone` | Yes | — | Terminal completion, failure or cancellation time. |
| `result_expires_at` | `timestamp with time zone` | No | — | Retention deadline for compact job result detail. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Last lifecycle update time. |
| `execution_class` | `text` | No | `'STATISTICAL_VALIDATION'::text` | Physical execution boundary selecting the separately authenticated query sandbox or statistical validation worker. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Analytics_Job_attempts_check` | Check | `CHECK (attempt_count >= 0 AND max_attempts >= 1 AND max_attempts <= 10)` |
| `Analytics_Job_execution_class_check` | Check | `CHECK (execution_class = ANY (ARRAY['QUERY_SANDBOX'::text, 'STATISTICAL_VALIDATION'::text]))` |
| `Analytics_Job_lease_check` | Check | `CHECK (status = 'PROCESSING'::text AND worker_id IS NOT NULL AND lease_token IS NOT NULL AND lease_expires_at IS NOT NULL OR status <> 'PROCESSING'::text)` |
| `Analytics_Job_limits_check` | Check | `CHECK (max_runtime_seconds > 0 AND max_memory_mb > 0 AND max_result_rows > 0 AND max_result_bytes > 0)` |
| `Analytics_Job_method_check` | Check | `CHECK (execution_class = 'QUERY_SANDBOX'::text AND method = 'SAFE_DUCKDB_SQL'::text OR execution_class = 'STATISTICAL_VALIDATION'::text AND (method = ANY (ARRAY['DESCRIPTIVE_STATISTICS_SQL'::text, 'EVENT_STUDY_SQL'::text, 'BACKTEST_SQL'::text, 'SIGNIFICANCE_TEST_SQL'::text, 'REGRESSION_SQL'::text, 'CLUSTERING_SQL'::text, 'HMM_SQL'::text, 'PREDICTIVE_VALIDATION_SQL'::text, 'SAFE_DUCKDB_SQL'::text])))` |
| `Analytics_Job_result_check` | Check | `CHECK (result_json IS NULL OR jsonb_typeof(result_json) = 'object'::text)` |
| `Analytics_Job_spec_check` | Check | `CHECK (jsonb_typeof(analysis_spec_json) = 'object'::text)` |
| `Analytics_Job_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'SUCCESS'::text, 'FAILED'::text, 'CANCELLED'::text]))` |
| `Analytics_Job_terminal_check` | Check | `CHECK ((status = ANY (ARRAY['SUCCESS'::text, 'FAILED'::text, 'CANCELLED'::text])) AND completed_at IS NOT NULL OR (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text])))` |
| `Analytics_Job_evidence_id_fkey` | Foreign key | `FOREIGN KEY (evidence_id) REFERENCES "Analysis_Evidence"(evidence_id) ON DELETE SET NULL` |
| `Analytics_Job_request_id_fkey` | Foreign key | `FOREIGN KEY (request_id) REFERENCES "Analysis_Request"(request_id) ON DELETE CASCADE` |
| `Analytics_Job_snapshot_id_fkey` | Foreign key | `FOREIGN KEY (snapshot_id) REFERENCES "Analytics_Dataset_Snapshot"(snapshot_id) ON DELETE RESTRICT` |
| `Analytics_Job_pkey` | Primary key | `PRIMARY KEY (job_id)` |
| `Analytics_Job_request_label_key` | Unique | `UNIQUE (request_id, job_label)` |

### Indexes

| Name | Definition |
|---|---|
| `Analytics_Job_claim_idx` | `CREATE INDEX "Analytics_Job_claim_idx" ON public."Analytics_Job" USING btree (execution_class, status, created_at, lease_expires_at) WHERE (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text]))` |
| `Analytics_Job_pkey` | `CREATE UNIQUE INDEX "Analytics_Job_pkey" ON public."Analytics_Job" USING btree (job_id)` |
| `Analytics_Job_request_idx` | `CREATE INDEX "Analytics_Job_request_idx" ON public."Analytics_Job" USING btree (request_id, created_at DESC)` |
| `Analytics_Job_request_label_key` | `CREATE UNIQUE INDEX "Analytics_Job_request_label_key" ON public."Analytics_Job" USING btree (request_id, job_label)` |

## Column_Catalog

Physical column inventory and evidence-graded semantic definitions for tables registered in Table_Catalog.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `table_schema` | `text` | No | — | Physical PostgreSQL schema containing the cataloged column. |
| `table_name` | `text` | No | — | Exact case-sensitive physical table name. |
| `column_name` | `text` | No | — | Exact case-sensitive physical column name. |
| `ordinal_position` | `integer` | No | — | Column position in the physical table. |
| `data_type` | `text` | No | — | Physical PostgreSQL information_schema data type. |
| `is_nullable` | `boolean` | No | — | Whether PostgreSQL permits a NULL value in this column. |
| `default_expression` | `text` | Yes | — | Physical PostgreSQL default expression, when present. |
| `is_primary_key` | `boolean` | No | — | Whether the column participates in the primary key. |
| `definition` | `text` | Yes | — | Human-readable meaning of values stored in this column. |
| `source_column_or_expression` | `text` | Yes | — | Source reference or concise derivation; Feature_Catalog remains authoritative for detailed Feature formulas. |
| `unit` | `text` | Yes | — | Semantic unit, when applicable. |
| `null_rule` | `text` | Yes | — | Meaning or rule for a NULL value, when documented. |
| `source_code_paths` | `ARRAY` | No | `'{}'::text[]` | Repository paths supporting the column definition. |
| `documentation_status` | `text` | No | `'NEEDS_REVIEW'::text` | Semantic confidence only. Physical type, nullability, default, position, and primary-key membership are read from live PostgreSQL. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Timestamp when the catalog row was created. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Timestamp when the catalog row was last changed. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Column_Catalog_definition_check` | Check | `CHECK (definition IS NULL AND documentation_status = 'NEEDS_REVIEW'::text OR definition IS NOT NULL AND btrim(definition) <> ''::text)` |
| `Column_Catalog_documentation_status_check` | Check | `CHECK (documentation_status = ANY (ARRAY['VERIFIED'::text, 'PARTIAL'::text, 'NEEDS_REVIEW'::text]))` |
| `Column_Catalog_name_check` | Check | `CHECK (btrim(column_name) <> ''::text AND btrim(data_type) <> ''::text)` |
| `Column_Catalog_position_check` | Check | `CHECK (ordinal_position > 0)` |
| `Column_Catalog_timestamps_check` | Check | `CHECK (updated_at >= created_at)` |
| `Column_Catalog_table_fkey` | Foreign key | `FOREIGN KEY (table_schema, table_name) REFERENCES "Table_Catalog"(table_schema, table_name)` |
| `Column_Catalog_pkey` | Primary key | `PRIMARY KEY (table_schema, table_name, column_name)` |

### Indexes

| Name | Definition |
|---|---|
| `Column_Catalog_pkey` | `CREATE UNIQUE INDEX "Column_Catalog_pkey" ON public."Column_Catalog" USING btree (table_schema, table_name, column_name)` |
| `Column_Catalog_status_idx` | `CREATE INDEX "Column_Catalog_status_idx" ON public."Column_Catalog" USING btree (documentation_status, table_name)` |

## Database_Table_Status

Tracks the data freshness, change time, and update pattern of each table.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `Table Name` | `text` | No | — | Exact PostgreSQL table name in the public schema. |
| `Last Checked At` | `timestamp with time zone` | No | — | UTC timestamp when the catalog last inspected the table. |
| `Table Category` | `text` | No | `'Unclassified'::text` | Operational role: Reference, Transactional, or System. |
| `Update Pattern` | `text` | No | `'Unknown'::text` | Expected frequency or event that updates the table. |
| `Latest Data Date` | `date` | Yes | — | Latest business or trading date represented by the table, when applicable. |
| `Last Changed At` | `timestamp with time zone` | Yes | — | UTC timestamp of the latest tracked data load or table change. |
| `Tracking Status` | `text` | No | `'Baseline'::text` | Explains whether freshness is derived, tracked, or only a baseline. |
| `Last Operation` | `text` | Yes | — | Last tracked operation, such as LOAD, INSERT, UPDATE, DELETE, or TRUNCATE. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Database_Table_Status_pkey` | Primary key | `PRIMARY KEY ("Table Name")` |

### Indexes

| Name | Definition |
|---|---|
| `Database_Table_Status_pkey` | `CREATE UNIQUE INDEX "Database_Table_Status_pkey" ON public."Database_Table_Status" USING btree ("Table Name")` |

## Equity_Market_Schedule

Equity market timezone, close, finality delay and correction-session policy.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `market_code` | `text` | No | — | Operational checkpoint or market-policy field. |
| `exchange` | `text` | No | — | Operational checkpoint or market-policy field. |
| `timezone_name` | `text` | No | — | Operational checkpoint or market-policy field. |
| `session_close_local` | `time without time zone` | No | — | Operational checkpoint or market-policy field. |
| `finality_delay_minutes` | `integer` | No | — | Operational checkpoint or market-policy field. |
| `correction_lookback_sessions` | `integer` | No | `5` | Operational checkpoint or market-policy field. |
| `enabled` | `boolean` | No | `true` | Operational checkpoint or market-policy field. |
| `updated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Operational checkpoint or market-policy field. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Equity_Market_Schedule_code_check` | Check | `CHECK (market_code = upper(btrim(market_code)) AND market_code <> ''::text)` |
| `Equity_Market_Schedule_correction_window_check` | Check | `CHECK (correction_lookback_sessions >= 1 AND correction_lookback_sessions <= 20)` |
| `Equity_Market_Schedule_delay_check` | Check | `CHECK (finality_delay_minutes >= 0 AND finality_delay_minutes <= 360)` |
| `Equity_Market_Schedule_exchange_check` | Check | `CHECK (exchange = upper(btrim(exchange)) AND exchange <> ''::text)` |
| `Equity_Market_Schedule_timezone_check` | Check | `CHECK (timezone_name = btrim(timezone_name) AND timezone_name <> ''::text)` |
| `Equity_Market_Schedule_pkey` | Primary key | `PRIMARY KEY (market_code)` |
| `Equity_Market_Schedule_exchange_key` | Unique | `UNIQUE (exchange)` |

### Indexes

| Name | Definition |
|---|---|
| `Equity_Market_Schedule_exchange_key` | `CREATE UNIQUE INDEX "Equity_Market_Schedule_exchange_key" ON public."Equity_Market_Schedule" USING btree (exchange)` |
| `Equity_Market_Schedule_pkey` | `CREATE UNIQUE INDEX "Equity_Market_Schedule_pkey" ON public."Equity_Market_Schedule" USING btree (market_code)` |

## Feature04_Calculation_Log

Immutable Feature04 calculation attempt audit.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `id` | `bigint` | No | — | Operational id field for Feature04_Calculation_Log. |
| `ticker` | `text` | No | — | Operational ticker field for Feature04_Calculation_Log. |
| `timeframe` | `text` | No | — | Operational timeframe field for Feature04_Calculation_Log. |
| `source_generation` | `bigint` | No | — | Operational source generation field for Feature04_Calculation_Log. |
| `work_revision` | `bigint` | No | — | Operational work revision field for Feature04_Calculation_Log. |
| `retry_request_id` | `uuid` | Yes | — | Operational retry request id field for Feature04_Calculation_Log. |
| `requested_columns` | `ARRAY` | Yes | — | Operational requested columns field for Feature04_Calculation_Log. |
| `successful_columns` | `ARRAY` | No | `'{}'::text[]` | Operational successful columns field for Feature04_Calculation_Log. |
| `failed_columns` | `ARRAY` | No | `'{}'::text[]` | Operational failed columns field for Feature04_Calculation_Log. |
| `group_outcomes` | `jsonb` | No | `'{}'::jsonb` | Operational group outcomes field for Feature04_Calculation_Log. |
| `result` | `text` | No | — | Operational result field for Feature04_Calculation_Log. |
| `source_start` | `date` | Yes | — | Operational source start field for Feature04_Calculation_Log. |
| `source_end` | `date` | Yes | — | Operational source end field for Feature04_Calculation_Log. |
| `source_rows` | `integer` | Yes | — | Operational source rows field for Feature04_Calculation_Log. |
| `source_sha256` | `text` | Yes | — | Operational source sha256 field for Feature04_Calculation_Log. |
| `changed_rows` | `integer` | Yes | — | Operational changed rows field for Feature04_Calculation_Log. |
| `calculation_version` | `text` | No | — | Operational calculation version field for Feature04_Calculation_Log. |
| `started_at` | `timestamp with time zone` | No | — | Operational started at field for Feature04_Calculation_Log. |
| `finished_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational finished at field for Feature04_Calculation_Log. |
| `error_code` | `text` | Yes | — | Operational error code field for Feature04_Calculation_Log. |
| `detail` | `text` | Yes | — | Operational detail field for Feature04_Calculation_Log. |
| `asset_type` | `text` | No | — | Universe-derived asset class: equity from IDX_Stock_Universe; bonds from Universe_Fixed_income. |
| `checkpoint_date` | `date` | Yes | — | Trusted state date immediately before the calculated suffix. |
| `dirty_from_date` | `date` | Yes | — | Earliest changed source session for this attempt. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature04_Calculation_Log_asset_type_check` | Check | `CHECK (asset_type = ANY (ARRAY['equity'::text, 'bonds'::text]))` |
| `Feature04_Calculation_Log_changed_rows_check` | Check | `CHECK (changed_rows IS NULL OR changed_rows >= 0)` |
| `Feature04_Calculation_Log_check` | Check | `CHECK (source_generation >= 0 AND work_revision > 0)` |
| `Feature04_Calculation_Log_check1` | Check | `CHECK (finished_at >= started_at)` |
| `Feature04_Calculation_Log_incremental_range_check` | Check | `CHECK (checkpoint_date IS NULL OR dirty_from_date IS NULL OR checkpoint_date < dirty_from_date)` |
| `Feature04_Calculation_Log_result_check` | Check | `CHECK (result = ANY (ARRAY['SUCCESS'::text, 'PARTIAL'::text, 'FAILED'::text, 'SUPERSEDED'::text]))` |
| `Feature04_Calculation_Log_source_rows_check` | Check | `CHECK (source_rows IS NULL OR source_rows >= 0)` |
| `Feature04_Calculation_Log_timeframe_check` | Check | `CHECK (timeframe = 'Daily'::text)` |
| `Feature04_Calculation_Log_retry_fkey` | Foreign key | `FOREIGN KEY (retry_request_id) REFERENCES "Feature04_Retry_Request"(request_id)` |
| `Feature04_Calculation_Log_pkey` | Primary key | `PRIMARY KEY (id)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature04_Calculation_Log_pkey` | `CREATE UNIQUE INDEX "Feature04_Calculation_Log_pkey" ON public."Feature04_Calculation_Log" USING btree (id)` |
| `Feature04_Calculation_Log_ticker_time_idx` | `CREATE INDEX "Feature04_Calculation_Log_ticker_time_idx" ON public."Feature04_Calculation_Log" USING btree (asset_type, ticker, started_at DESC)` |

## Feature04_Calculation_Queue

Durable coalesced Feature04 work and lease state.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Operational ticker field for Feature04_Calculation_Queue. |
| `timeframe` | `text` | No | `'Daily'::text` | Operational timeframe field for Feature04_Calculation_Queue. |
| `dirty_from_date` | `date` | No | — | Operational dirty from date field for Feature04_Calculation_Queue. |
| `requested_generation` | `bigint` | No | `1` | Operational requested generation field for Feature04_Calculation_Queue. |
| `completed_generation` | `bigint` | No | `0` | Operational completed generation field for Feature04_Calculation_Queue. |
| `work_revision` | `bigint` | No | `1` | Operational work revision field for Feature04_Calculation_Queue. |
| `requested_columns` | `ARRAY` | Yes | — | Operational requested columns field for Feature04_Calculation_Queue. |
| `origin_execution_id` | `text` | Yes | — | Operational origin execution id field for Feature04_Calculation_Queue. |
| `status` | `text` | No | `'PENDING'::text` | Operational status field for Feature04_Calculation_Queue. |
| `attempt_count` | `bigint` | No | `0` | Operational attempt count field for Feature04_Calculation_Queue. |
| `source_attempt_count` | `integer` | No | `0` | Operational source attempt count field for Feature04_Calculation_Queue. |
| `next_attempt_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational next attempt at field for Feature04_Calculation_Queue. |
| `claimed_at` | `timestamp with time zone` | Yes | — | Operational claimed at field for Feature04_Calculation_Queue. |
| `claim_token` | `uuid` | Yes | — | Operational claim token field for Feature04_Calculation_Queue. |
| `claim_expires_at` | `timestamp with time zone` | Yes | — | Operational claim expires at field for Feature04_Calculation_Queue. |
| `last_error_code` | `text` | Yes | — | Operational last error code field for Feature04_Calculation_Queue. |
| `last_error` | `text` | Yes | — | Operational last error field for Feature04_Calculation_Queue. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational created at field for Feature04_Calculation_Queue. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational updated at field for Feature04_Calculation_Queue. |
| `completed_at` | `timestamp with time zone` | Yes | — | Operational completed at field for Feature04_Calculation_Queue. |
| `asset_type` | `text` | No | — | Universe-derived asset class: equity from IDX_Stock_Universe; bonds from Universe_Fixed_income. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature04_Calculation_Queue_asset_type_check` | Check | `CHECK (asset_type = ANY (ARRAY['equity'::text, 'bonds'::text]))` |
| `Feature04_Calculation_Queue_check` | Check | `CHECK (requested_generation >= completed_generation AND completed_generation >= 0)` |
| `Feature04_Calculation_Queue_check1` | Check | `CHECK (work_revision > 0 AND attempt_count >= 0 AND source_attempt_count >= 0)` |
| `Feature04_Calculation_Queue_check2` | Check | `CHECK ((status = 'PROCESSING'::text) = (claimed_at IS NOT NULL AND claim_token IS NOT NULL AND claim_expires_at IS NOT NULL))` |
| `Feature04_Calculation_Queue_requested_columns_check` | Check | `CHECK (requested_columns IS NULL OR cardinality(requested_columns) > 0)` |
| `Feature04_Calculation_Queue_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'DONE'::text, 'FAILED'::text]))` |
| `Feature04_Calculation_Queue_ticker_check` | Check | `CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''::text)` |
| `Feature04_Calculation_Queue_timeframe_check` | Check | `CHECK (timeframe = 'Daily'::text)` |
| `Feature04_Calculation_Queue_pkey` | Primary key | `PRIMARY KEY (asset_type, ticker, timeframe)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature04_Calculation_Queue_lease_idx` | `CREATE INDEX "Feature04_Calculation_Queue_lease_idx" ON public."Feature04_Calculation_Queue" USING btree (claim_expires_at) WHERE (status = 'PROCESSING'::text)` |
| `Feature04_Calculation_Queue_pkey` | `CREATE UNIQUE INDEX "Feature04_Calculation_Queue_pkey" ON public."Feature04_Calculation_Queue" USING btree (asset_type, ticker, timeframe)` |
| `Feature04_Calculation_Queue_ready_idx` | `CREATE INDEX "Feature04_Calculation_Queue_ready_idx" ON public."Feature04_Calculation_Queue" USING btree (next_attempt_at, updated_at) WHERE (status = ANY (ARRAY['PENDING'::text, 'FAILED'::text]))` |

## Feature04_Calculation_State

Recent versioned Feature04 recursive and rolling state checkpoints.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `asset_type` | `text` | No | — | Operational checkpoint or market-policy field. |
| `ticker` | `text` | No | — | Operational checkpoint or market-policy field. |
| `timeframe` | `text` | No | `'Daily'::text` | Operational checkpoint or market-policy field. |
| `checkpoint_date` | `date` | No | — | Operational checkpoint or market-policy field. |
| `state_version` | `text` | No | — | Operational checkpoint or market-policy field. |
| `calculation_version` | `text` | No | — | Operational checkpoint or market-policy field. |
| `source_position` | `integer` | No | — | Operational checkpoint or market-policy field. |
| `source_chain_sha256` | `text` | No | — | Operational checkpoint or market-policy field. |
| `state_payload` | `jsonb` | No | — | Operational checkpoint or market-policy field. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational checkpoint or market-policy field. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational checkpoint or market-policy field. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature04_Calculation_State_asset_type_check` | Check | `CHECK (asset_type = ANY (ARRAY['equity'::text, 'bonds'::text]))` |
| `Feature04_Calculation_State_check` | Check | `CHECK (btrim(state_version) <> ''::text AND btrim(calculation_version) <> ''::text)` |
| `Feature04_Calculation_State_check1` | Check | `CHECK ((state_payload ->> 'last_date'::text) = checkpoint_date::text)` |
| `Feature04_Calculation_State_check2` | Check | `CHECK ((state_payload ->> 'source_chain_sha256'::text) = source_chain_sha256)` |
| `Feature04_Calculation_State_source_chain_sha256_check` | Check | `CHECK (source_chain_sha256 ~ '^[0-9a-f]{64}$'::text)` |
| `Feature04_Calculation_State_source_position_check` | Check | `CHECK (source_position > 0)` |
| `Feature04_Calculation_State_ticker_check` | Check | `CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''::text)` |
| `Feature04_Calculation_State_timeframe_check` | Check | `CHECK (timeframe = 'Daily'::text)` |
| `Feature04_Calculation_State_pkey` | Primary key | `PRIMARY KEY (asset_type, ticker, timeframe, checkpoint_date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature04_Calculation_State_latest_idx` | `CREATE INDEX "Feature04_Calculation_State_latest_idx" ON public."Feature04_Calculation_State" USING btree (asset_type, ticker, timeframe, checkpoint_date DESC)` |
| `Feature04_Calculation_State_pkey` | `CREATE UNIQUE INDEX "Feature04_Calculation_State_pkey" ON public."Feature04_Calculation_State" USING btree (asset_type, ticker, timeframe, checkpoint_date)` |

## Feature04_Column_Status

Per-ticker per-output Feature04 readiness and failure state.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Operational ticker field for Feature04_Column_Status. |
| `timeframe` | `text` | No | `'Daily'::text` | Operational timeframe field for Feature04_Column_Status. |
| `feature_column` | `text` | No | — | Operational feature column field for Feature04_Column_Status. |
| `requested_generation` | `bigint` | No | `0` | Operational requested generation field for Feature04_Column_Status. |
| `completed_generation` | `bigint` | No | `0` | Operational completed generation field for Feature04_Column_Status. |
| `calculation_version` | `text` | No | — | Operational calculation version field for Feature04_Column_Status. |
| `status` | `text` | No | — | Operational status field for Feature04_Column_Status. |
| `dirty_from_date` | `date` | Yes | — | Operational dirty from date field for Feature04_Column_Status. |
| `validated_through` | `date` | Yes | — | Operational validated through field for Feature04_Column_Status. |
| `latest_value_available` | `boolean` | Yes | — | Operational latest value available field for Feature04_Column_Status. |
| `null_reason` | `text` | Yes | — | Operational null reason field for Feature04_Column_Status. |
| `last_attempt_id` | `bigint` | Yes | — | Operational last attempt id field for Feature04_Column_Status. |
| `last_error_code` | `text` | Yes | — | Operational last error code field for Feature04_Column_Status. |
| `last_error` | `text` | Yes | — | Operational last error field for Feature04_Column_Status. |
| `last_calculated_at` | `timestamp with time zone` | Yes | — | Operational last calculated at field for Feature04_Column_Status. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational updated at field for Feature04_Column_Status. |
| `asset_type` | `text` | No | — | Universe-derived asset class: equity from IDX_Stock_Universe; bonds from Universe_Fixed_income. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature04_Column_Status_asset_type_check` | Check | `CHECK (asset_type = ANY (ARRAY['equity'::text, 'bonds'::text]))` |
| `Feature04_Column_Status_check` | Check | `CHECK (btrim(feature_column) <> ''::text AND btrim(calculation_version) <> ''::text)` |
| `Feature04_Column_Status_check1` | Check | `CHECK (requested_generation >= completed_generation AND completed_generation >= 0)` |
| `Feature04_Column_Status_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'SUCCESS'::text, 'FAILED'::text, 'BLOCKED'::text]))` |
| `Feature04_Column_Status_ticker_check` | Check | `CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''::text)` |
| `Feature04_Column_Status_timeframe_check` | Check | `CHECK (timeframe = 'Daily'::text)` |
| `Feature04_Column_Status_attempt_fkey` | Foreign key | `FOREIGN KEY (last_attempt_id) REFERENCES "Feature04_Calculation_Log"(id)` |
| `Feature04_Column_Status_pkey` | Primary key | `PRIMARY KEY (asset_type, ticker, timeframe, feature_column)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature04_Column_Status_failure_idx` | `CREATE INDEX "Feature04_Column_Status_failure_idx" ON public."Feature04_Column_Status" USING btree (status, updated_at DESC, asset_type, ticker, feature_column) WHERE (status = ANY (ARRAY['FAILED'::text, 'BLOCKED'::text]))` |
| `Feature04_Column_Status_pkey` | `CREATE UNIQUE INDEX "Feature04_Column_Status_pkey" ON public."Feature04_Column_Status" USING btree (asset_type, ticker, timeframe, feature_column)` |

## Feature04_Notification_Outbox

Durable Feature04 completion-notification work.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `event_id` | `uuid` | No | — | Operational event id field for Feature04_Notification_Outbox. |
| `execution_id` | `text` | No | — | Operational execution id field for Feature04_Notification_Outbox. |
| `notification_type` | `text` | No | `'COMPLETED'::text` | Operational notification type field for Feature04_Notification_Outbox. |
| `status` | `text` | No | `'PENDING'::text` | Operational status field for Feature04_Notification_Outbox. |
| `attempt_count` | `integer` | No | `0` | Operational attempt count field for Feature04_Notification_Outbox. |
| `next_attempt_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational next attempt at field for Feature04_Notification_Outbox. |
| `claimed_at` | `timestamp with time zone` | Yes | — | Operational claimed at field for Feature04_Notification_Outbox. |
| `claim_token` | `uuid` | Yes | — | Operational claim token field for Feature04_Notification_Outbox. |
| `claim_expires_at` | `timestamp with time zone` | Yes | — | Operational claim expires at field for Feature04_Notification_Outbox. |
| `sent_at` | `timestamp with time zone` | Yes | — | Operational sent at field for Feature04_Notification_Outbox. |
| `last_error` | `text` | Yes | — | Operational last error field for Feature04_Notification_Outbox. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational created at field for Feature04_Notification_Outbox. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational updated at field for Feature04_Notification_Outbox. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature04_Notification_Outbox_attempt_count_check` | Check | `CHECK (attempt_count >= 0)` |
| `Feature04_Notification_Outbox_check` | Check | `CHECK ((status = 'SENDING'::text) = (claimed_at IS NOT NULL AND claim_token IS NOT NULL AND claim_expires_at IS NOT NULL))` |
| `Feature04_Notification_Outbox_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'SENDING'::text, 'SENT'::text, 'FAILED'::text]))` |
| `Feature04_Notification_Outbox_execution_id_fkey` | Foreign key | `FOREIGN KEY (execution_id) REFERENCES "Monitoring_Feature04"(execution_id) ON DELETE CASCADE` |
| `Feature04_Notification_Outbox_pkey` | Primary key | `PRIMARY KEY (event_id)` |
| `Feature04_Notification_Outbox_execution_id_notification_typ_key` | Unique | `UNIQUE (execution_id, notification_type)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature04_Notification_Outbox_execution_id_notification_typ_key` | `CREATE UNIQUE INDEX "Feature04_Notification_Outbox_execution_id_notification_typ_key" ON public."Feature04_Notification_Outbox" USING btree (execution_id, notification_type)` |
| `Feature04_Notification_Outbox_pkey` | `CREATE UNIQUE INDEX "Feature04_Notification_Outbox_pkey" ON public."Feature04_Notification_Outbox" USING btree (event_id)` |
| `Feature04_Notification_Outbox_ready_idx` | `CREATE INDEX "Feature04_Notification_Outbox_ready_idx" ON public."Feature04_Notification_Outbox" USING btree (next_attempt_at, created_at) WHERE (status = ANY (ARRAY['PENDING'::text, 'FAILED'::text]))` |

## Feature04_Retry_Request

Audited owner Telegram failure-only retry request with editable acknowledgement and bounded five-session replay.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `request_id` | `uuid` | No | — | Operational request id field for Feature04_Retry_Request. |
| `telegram_update_id` | `bigint` | Yes | — | Operational telegram update id field for Feature04_Retry_Request. |
| `chat_id` | `bigint` | Yes | — | Operational chat id field for Feature04_Retry_Request. |
| `request_scope` | `text` | No | — | Operational request scope field for Feature04_Retry_Request. |
| `source_execution_id` | `text` | Yes | — | Operational source execution id field for Feature04_Retry_Request. |
| `ticker` | `text` | Yes | — | Operational ticker field for Feature04_Retry_Request. |
| `requested_columns` | `ARRAY` | Yes | — | Operational requested columns field for Feature04_Retry_Request. |
| `source_generation` | `bigint` | No | — | Operational source generation field for Feature04_Retry_Request. |
| `work_revision` | `bigint` | No | — | Operational work revision field for Feature04_Retry_Request. |
| `status` | `text` | No | `'PENDING'::text` | Operational status field for Feature04_Retry_Request. |
| `child_execution_id` | `text` | No | — | Operational child execution id field for Feature04_Retry_Request. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational created at field for Feature04_Retry_Request. |
| `started_at` | `timestamp with time zone` | Yes | — | Operational started at field for Feature04_Retry_Request. |
| `finished_at` | `timestamp with time zone` | Yes | — | Operational finished at field for Feature04_Retry_Request. |
| `last_error` | `text` | Yes | — | Operational last error field for Feature04_Retry_Request. |
| `asset_type` | `text` | Yes | — | Universe-derived asset class: equity from IDX_Stock_Universe; bonds from Universe_Fixed_income. |
| `acknowledgement_message_id` | `bigint` | Yes | — | Telegram message ID for the retry acknowledgement that is edited with the terminal result. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature04_Retry_Request_ack_message_check` | Check | `CHECK (acknowledgement_message_id IS NULL OR acknowledgement_message_id >= 0)` |
| `Feature04_Retry_Request_asset_type_check` | Check | `CHECK (asset_type IS NULL OR (asset_type = ANY (ARRAY['equity'::text, 'bonds'::text])))` |
| `Feature04_Retry_Request_check` | Check | `CHECK (request_scope = 'TICKER'::text AND requested_columns IS NULL OR request_scope = 'COLUMN'::text AND requested_columns IS NOT NULL AND cardinality(requested_columns) > 0)` |
| `Feature04_Retry_Request_check1` | Check | `CHECK (source_generation >= 0 AND work_revision > 0)` |
| `Feature04_Retry_Request_request_scope_check` | Check | `CHECK (request_scope = ANY (ARRAY['TICKER'::text, 'COLUMN'::text]))` |
| `Feature04_Retry_Request_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'SUCCESS'::text, 'PARTIAL'::text, 'FAILED'::text, 'SUPERSEDED'::text, 'CANCELLED'::text]))` |
| `Feature04_Retry_Request_pkey` | Primary key | `PRIMARY KEY (request_id)` |
| `Feature04_Retry_Request_child_execution_id_key` | Unique | `UNIQUE (child_execution_id)` |
| `Feature04_Retry_Request_telegram_update_id_key` | Unique | `UNIQUE (telegram_update_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature04_Retry_Request_child_execution_id_key` | `CREATE UNIQUE INDEX "Feature04_Retry_Request_child_execution_id_key" ON public."Feature04_Retry_Request" USING btree (child_execution_id)` |
| `Feature04_Retry_Request_pkey` | `CREATE UNIQUE INDEX "Feature04_Retry_Request_pkey" ON public."Feature04_Retry_Request" USING btree (request_id)` |
| `Feature04_Retry_Request_telegram_update_id_key` | `CREATE UNIQUE INDEX "Feature04_Retry_Request_telegram_update_id_key" ON public."Feature04_Retry_Request" USING btree (telegram_update_id)` |

## Feature_01_Stock_Daily

Daily per-ticker price, return, volatility, volume, and drawdown features. Universe-classified indices are not included: their rows are in Feature_01_Stock_Daily_INDEX (EXEC-M219).

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `date` | `date` | No | — | Trading date of the source candle represented by the feature row. |
| `ticker` | `text` | No | — | Exact IDX ticker identifying the security represented by the feature row. |
| `close` | `numeric` | No | — | Closing price for the ticker on the trading date. |
| `volume` | `numeric` | Yes | — | Trading volume reported for the ticker on the trading date. |
| `sector` | `text` | No | — | Current Sector classification for the ticker; it is not point-in-time historical classification. |
| `industry` | `text` | No | — | Current Industry classification for the ticker; it is not point-in-time historical classification. |
| `close_1d_ago` | `numeric` | Yes | — | Closing price one prior valid trading observation earlier for the same ticker. |
| `close_5d_ago` | `numeric` | Yes | — | Closing price five prior valid trading observations earlier for the same ticker. |
| `close_20d_ago` | `numeric` | Yes | — | Closing price twenty prior valid trading observations earlier for the same ticker. |
| `close_60d_ago` | `numeric` | Yes | — | Closing price sixty prior valid trading observations earlier for the same ticker. |
| `return_1d_pct` | `double precision` | Yes | — | Percentage price return between the current close and the close one valid trading observation earlier for the same ticker. |
| `return_5d_pct` | `double precision` | Yes | — | Percentage price return between the current close and the close five valid trading observations earlier for the same ticker. |
| `return_20d_pct` | `double precision` | Yes | — | Percentage price return between the current close and the close twenty valid trading observations earlier for the same ticker. |
| `return_60d_pct` | `double precision` | Yes | — | Percentage price return between the current close and the close sixty valid trading observations earlier for the same ticker. |
| `abs_return_1d_pct` | `double precision` | Yes | — | Absolute magnitude of the one-trading-observation percentage return, without direction. |
| `volatility_5d_ann_pct` | `double precision` | Yes | — | Annualized sample standard deviation of the latest five valid daily decimal returns for the ticker, expressed as percent. |
| `volatility_20d_ann_pct` | `double precision` | Yes | — | Annualized sample standard deviation of the latest twenty valid daily decimal returns for the ticker, expressed as percent. |
| `volatility_60d_ann_pct` | `double precision` | Yes | — | Annualized sample standard deviation of the latest sixty valid daily decimal returns for the ticker, expressed as percent. |
| `volatility_5d_change_pct` | `double precision` | Yes | — | Percentage change in annualized five-return volatility versus its value five valid trading observations earlier. |
| `volatility_20d_change_pct` | `double precision` | Yes | — | Percentage change in annualized twenty-return volatility versus its value twenty valid trading observations earlier. |
| `volatility_60d_change_pct` | `double precision` | Yes | — | Percentage change in annualized sixty-return volatility versus its value sixty valid trading observations earlier. |
| `volume_avg_20d` | `double precision` | Yes | — | Average source trading volume over the latest twenty valid trading observations for the ticker. |
| `volume_std_20d` | `double precision` | Yes | — | Sample standard deviation of source trading volume over the latest twenty valid trading observations for the ticker. |
| `volume_ratio_20d` | `double precision` | Yes | — | Current trading volume divided by the average volume of the latest twenty valid trading observations. |
| `volume_zscore_20d` | `double precision` | Yes | — | Current trading-volume deviation from its latest twenty-observation average, measured in sample standard deviations. |
| `high_20d` | `numeric` | Yes | — | Highest closing price among the latest twenty valid trading observations for the ticker. |
| `high_60d` | `numeric` | Yes | — | Highest closing price among the latest sixty valid trading observations for the ticker. |
| `drawdown_20d_pct` | `double precision` | Yes | — | Percentage position of the current close below the highest close in the latest twenty valid trading observations. |
| `drawdown_60d_pct` | `double precision` | Yes | — | Percentage position of the current close below the highest close in the latest sixty valid trading observations. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_01_Stock_Daily_close_nonnegative` | Check | `CHECK (close >= 0::numeric)` |
| `Feature_01_Stock_Daily_ticker_not_blank` | Check | `CHECK (btrim(ticker) <> ''::text)` |
| `Feature_01_Stock_Daily_volume_nonnegative` | Check | `CHECK (volume >= 0::numeric)` |
| `Feature_01_Stock_Daily_pkey` | Primary key | `PRIMARY KEY (ticker, date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_01_Stock_Daily_date_idx` | `CREATE INDEX "Feature_01_Stock_Daily_date_idx" ON public."Feature_01_Stock_Daily" USING btree (date)` |
| `Feature_01_Stock_Daily_pkey` | `CREATE UNIQUE INDEX "Feature_01_Stock_Daily_pkey" ON public."Feature_01_Stock_Daily" USING btree (ticker, date)` |

## Feature_01_Stock_Daily_INDEX

Dedicated index output. Daily per-ticker price, return, volatility, volume, and drawdown features. Includes universe-classified benchmark indices: missing index volume is NULL, and index price levels are in points. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `date` | `date` | No | — | Index scope. Trading date of the source candle represented by the feature row. |
| `ticker` | `text` | No | — | Universe index code; eligibility from IDX_Stock_Universe Security Type=index. |
| `close` | `numeric` | No | — | Index scope. Closing price for the ticker on the trading date. |
| `volume` | `numeric` | Yes | — | Index scope. Trading volume reported for the ticker on the trading date. |
| `sector` | `text` | No | — | Index scope. Current Sector classification for the ticker; it is not point-in-time historical classification. |
| `industry` | `text` | No | — | Index scope. Current Industry classification for the ticker; it is not point-in-time historical classification. |
| `close_1d_ago` | `numeric` | Yes | — | Index scope. Closing price one prior valid trading observation earlier for the same ticker. |
| `close_5d_ago` | `numeric` | Yes | — | Index scope. Closing price five prior valid trading observations earlier for the same ticker. |
| `close_20d_ago` | `numeric` | Yes | — | Index scope. Closing price twenty prior valid trading observations earlier for the same ticker. |
| `close_60d_ago` | `numeric` | Yes | — | Index scope. Closing price sixty prior valid trading observations earlier for the same ticker. |
| `return_1d_pct` | `double precision` | Yes | — | Index scope. Percentage price return between the current close and the close one valid trading observation earlier for the same ticker. |
| `return_5d_pct` | `double precision` | Yes | — | Index scope. Percentage price return between the current close and the close five valid trading observations earlier for the same ticker. |
| `return_20d_pct` | `double precision` | Yes | — | Index scope. Percentage price return between the current close and the close twenty valid trading observations earlier for the same ticker. |
| `return_60d_pct` | `double precision` | Yes | — | Index scope. Percentage price return between the current close and the close sixty valid trading observations earlier for the same ticker. |
| `abs_return_1d_pct` | `double precision` | Yes | — | Index scope. Absolute magnitude of the one-trading-observation percentage return, without direction. |
| `volatility_5d_ann_pct` | `double precision` | Yes | — | Index scope. Annualized sample standard deviation of the latest five valid daily decimal returns for the ticker, expressed as percent. |
| `volatility_20d_ann_pct` | `double precision` | Yes | — | Index scope. Annualized sample standard deviation of the latest twenty valid daily decimal returns for the ticker, expressed as percent. |
| `volatility_60d_ann_pct` | `double precision` | Yes | — | Index scope. Annualized sample standard deviation of the latest sixty valid daily decimal returns for the ticker, expressed as percent. |
| `volatility_5d_change_pct` | `double precision` | Yes | — | Index scope. Percentage change in annualized five-return volatility versus its value five valid trading observations earlier. |
| `volatility_20d_change_pct` | `double precision` | Yes | — | Index scope. Percentage change in annualized twenty-return volatility versus its value twenty valid trading observations earlier. |
| `volatility_60d_change_pct` | `double precision` | Yes | — | Index scope. Percentage change in annualized sixty-return volatility versus its value sixty valid trading observations earlier. |
| `volume_avg_20d` | `double precision` | Yes | — | Index scope. Average source trading volume over the latest twenty valid trading observations for the ticker. |
| `volume_std_20d` | `double precision` | Yes | — | Index scope. Sample standard deviation of source trading volume over the latest twenty valid trading observations for the ticker. |
| `volume_ratio_20d` | `double precision` | Yes | — | Index scope. Current trading volume divided by the average volume of the latest twenty valid trading observations. |
| `volume_zscore_20d` | `double precision` | Yes | — | Index scope. Current trading-volume deviation from its latest twenty-observation average, measured in sample standard deviations. |
| `high_20d` | `numeric` | Yes | — | Index scope. Highest closing price among the latest twenty valid trading observations for the ticker. |
| `high_60d` | `numeric` | Yes | — | Index scope. Highest closing price among the latest sixty valid trading observations for the ticker. |
| `drawdown_20d_pct` | `double precision` | Yes | — | Index scope. Percentage position of the current close below the highest close in the latest twenty valid trading observations. |
| `drawdown_60d_pct` | `double precision` | Yes | — | Index scope. Percentage position of the current close below the highest close in the latest sixty valid trading observations. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_01_Stock_Daily_close_nonnegative` | Check | `CHECK (close >= 0::numeric)` |
| `Feature_01_Stock_Daily_ticker_not_blank` | Check | `CHECK (btrim(ticker) <> ''::text)` |
| `Feature_01_Stock_Daily_volume_nonnegative` | Check | `CHECK (volume >= 0::numeric)` |
| `Feature_01_Stock_Daily_INDEX_pkey` | Primary key | `PRIMARY KEY (ticker, date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_01_Stock_Daily_INDEX_date_idx` | `CREATE INDEX "Feature_01_Stock_Daily_INDEX_date_idx" ON public."Feature_01_Stock_Daily_INDEX" USING btree (date)` |
| `Feature_01_Stock_Daily_INDEX_pkey` | `CREATE UNIQUE INDEX "Feature_01_Stock_Daily_INDEX_pkey" ON public."Feature_01_Stock_Daily_INDEX" USING btree (ticker, date)` |

## Feature_01_Stock_Intraday

Feature 01 per intraday bar of the IDX stocks: returns, realized volatility, volume and price positioning over 1, 5, 20 and 60 bars of the row timeframe (5m, 15m, 1h, 4h), the formulas of Feature_01_Stock_Daily with one period = one bar; volatility annualised with sqrt(bars_per_year). No IHSG. Session completeness: join price_stock_idx_intraday_quality.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Exact IDX stock ticker of the bar (never the universe index). |
| `timeframe` | `text` | No | — | Bar length of the row: 5m, 15m, 1h or 4h. |
| `bar_time` | `timestamp with time zone` | No | — | Open time of the bar (timestamptz) as TradingView gives it. |
| `session_date` | `date` | No | — | IDX trading date of the bar in Asia/Jakarta. |
| `close` | `numeric` | No | — | Per bar of the row's timeframe (one period = one bar). Closing price for the ticker in the bar. |
| `volume` | `numeric` | Yes | — | Per bar of the row's timeframe (one period = one bar). Trading volume reported for the ticker in the bar. |
| `close_1bar_ago` | `numeric` | Yes | — | Per bar of the row's timeframe (one period = one bar). Closing price one prior bar earlier for the same ticker. |
| `close_5bar_ago` | `numeric` | Yes | — | Per bar of the row's timeframe (one period = one bar). Closing price five prior bars earlier for the same ticker. |
| `close_20bar_ago` | `numeric` | Yes | — | Per bar of the row's timeframe (one period = one bar). Closing price twenty prior bars earlier for the same ticker. |
| `close_60bar_ago` | `numeric` | Yes | — | Per bar of the row's timeframe (one period = one bar). Closing price sixty prior bars earlier for the same ticker. |
| `return_1bar_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Percentage price return between the current close and the close one bar earlier for the same ticker. |
| `return_5bar_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Percentage price return between the current close and the close five bars earlier for the same ticker. |
| `return_20bar_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Percentage price return between the current close and the close twenty bars earlier for the same ticker. |
| `return_60bar_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Percentage price return between the current close and the close sixty bars earlier for the same ticker. |
| `abs_return_1bar_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Absolute magnitude of the one-trading-bar percentage return, without direction. |
| `volatility_5bar_ann_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Annualized sample standard deviation of the latest five valid bar decimal returns for the ticker, expressed as percent. |
| `volatility_20bar_ann_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Annualized sample standard deviation of the latest twenty valid bar decimal returns for the ticker, expressed as percent. |
| `volatility_60bar_ann_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Annualized sample standard deviation of the latest sixty valid bar decimal returns for the ticker, expressed as percent. |
| `volatility_5bar_change_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Percentage change in annualized five-return volatility versus its value five bars earlier. |
| `volatility_20bar_change_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Percentage change in annualized twenty-return volatility versus its value twenty bars earlier. |
| `volatility_60bar_change_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Percentage change in annualized sixty-return volatility versus its value sixty bars earlier. |
| `volume_avg_20bar` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Average source trading volume over the latest twenty bars for the ticker. |
| `volume_std_20bar` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Sample standard deviation of source trading volume over the latest twenty bars for the ticker. |
| `volume_ratio_20bar` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Current trading volume divided by the average volume of the latest twenty bars. |
| `volume_zscore_20bar` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Current trading-volume deviation from its latest twenty-bar average, measured in sample standard deviations. |
| `high_20bar` | `numeric` | Yes | — | Per bar of the row's timeframe (one period = one bar). Highest closing price among the latest twenty bars for the ticker. |
| `high_60bar` | `numeric` | Yes | — | Per bar of the row's timeframe (one period = one bar). Highest closing price among the latest sixty bars for the ticker. |
| `drawdown_20bar_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Percentage position of the current close below the highest close in the latest twenty bars. |
| `drawdown_60bar_pct` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Percentage position of the current close below the highest close in the latest sixty bars. |
| `bars_per_year` | `integer` | No | — | Bars per year used to annualise the volatility columns of the row. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Time of the calculation that wrote the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_01_Stock_Intraday_bars_per_year_check` | Check | `CHECK (bars_per_year > 0)` |
| `Feature_01_Stock_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_01_Stock_Intraday_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_01_Stock_Intraday_pkey` | `CREATE UNIQUE INDEX "Feature_01_Stock_Intraday_pkey" ON ONLY public."Feature_01_Stock_Intraday" USING btree (ticker, timeframe, bar_time)` |

## Feature_01_Stock_Intraday_15m

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `close` | `numeric` | No | — | No column description has been recorded. |
| `volume` | `numeric` | Yes | — | No column description has been recorded. |
| `close_1bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_5bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_20bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_60bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `return_1bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_5bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_20bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_60bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `abs_return_1bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_5bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_20bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_60bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_5bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_20bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_60bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_avg_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_std_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_ratio_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_zscore_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `high_20bar` | `numeric` | Yes | — | No column description has been recorded. |
| `high_60bar` | `numeric` | Yes | — | No column description has been recorded. |
| `drawdown_20bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `drawdown_60bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `bars_per_year` | `integer` | No | — | No column description has been recorded. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_01_Stock_Intraday_bars_per_year_check` | Check | `CHECK (bars_per_year > 0)` |
| `Feature_01_Stock_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_01_Stock_Intraday_15m_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_01_Stock_Intraday_15m_pkey` | `CREATE UNIQUE INDEX "Feature_01_Stock_Intraday_15m_pkey" ON public."Feature_01_Stock_Intraday_15m" USING btree (ticker, timeframe, bar_time)` |

## Feature_01_Stock_Intraday_1h

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `close` | `numeric` | No | — | No column description has been recorded. |
| `volume` | `numeric` | Yes | — | No column description has been recorded. |
| `close_1bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_5bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_20bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_60bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `return_1bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_5bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_20bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_60bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `abs_return_1bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_5bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_20bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_60bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_5bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_20bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_60bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_avg_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_std_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_ratio_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_zscore_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `high_20bar` | `numeric` | Yes | — | No column description has been recorded. |
| `high_60bar` | `numeric` | Yes | — | No column description has been recorded. |
| `drawdown_20bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `drawdown_60bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `bars_per_year` | `integer` | No | — | No column description has been recorded. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_01_Stock_Intraday_bars_per_year_check` | Check | `CHECK (bars_per_year > 0)` |
| `Feature_01_Stock_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_01_Stock_Intraday_1h_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_01_Stock_Intraday_1h_pkey` | `CREATE UNIQUE INDEX "Feature_01_Stock_Intraday_1h_pkey" ON public."Feature_01_Stock_Intraday_1h" USING btree (ticker, timeframe, bar_time)` |

## Feature_01_Stock_Intraday_4h

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `close` | `numeric` | No | — | No column description has been recorded. |
| `volume` | `numeric` | Yes | — | No column description has been recorded. |
| `close_1bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_5bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_20bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_60bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `return_1bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_5bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_20bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_60bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `abs_return_1bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_5bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_20bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_60bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_5bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_20bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_60bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_avg_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_std_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_ratio_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_zscore_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `high_20bar` | `numeric` | Yes | — | No column description has been recorded. |
| `high_60bar` | `numeric` | Yes | — | No column description has been recorded. |
| `drawdown_20bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `drawdown_60bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `bars_per_year` | `integer` | No | — | No column description has been recorded. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_01_Stock_Intraday_bars_per_year_check` | Check | `CHECK (bars_per_year > 0)` |
| `Feature_01_Stock_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_01_Stock_Intraday_4h_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_01_Stock_Intraday_4h_pkey` | `CREATE UNIQUE INDEX "Feature_01_Stock_Intraday_4h_pkey" ON public."Feature_01_Stock_Intraday_4h" USING btree (ticker, timeframe, bar_time)` |

## Feature_01_Stock_Intraday_5m

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `close` | `numeric` | No | — | No column description has been recorded. |
| `volume` | `numeric` | Yes | — | No column description has been recorded. |
| `close_1bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_5bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_20bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `close_60bar_ago` | `numeric` | Yes | — | No column description has been recorded. |
| `return_1bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_5bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_20bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `return_60bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `abs_return_1bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_5bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_20bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_60bar_ann_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_5bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_20bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volatility_60bar_change_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_avg_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_std_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_ratio_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `volume_zscore_20bar` | `double precision` | Yes | — | No column description has been recorded. |
| `high_20bar` | `numeric` | Yes | — | No column description has been recorded. |
| `high_60bar` | `numeric` | Yes | — | No column description has been recorded. |
| `drawdown_20bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `drawdown_60bar_pct` | `double precision` | Yes | — | No column description has been recorded. |
| `bars_per_year` | `integer` | No | — | No column description has been recorded. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_01_Stock_Intraday_bars_per_year_check` | Check | `CHECK (bars_per_year > 0)` |
| `Feature_01_Stock_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_01_Stock_Intraday_5m_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_01_Stock_Intraday_5m_pkey` | `CREATE UNIQUE INDEX "Feature_01_Stock_Intraday_5m_pkey" ON public."Feature_01_Stock_Intraday_5m" USING btree (ticker, timeframe, bar_time)` |

## Feature_02_Broker_Rolling

Validated daily and rolling broker flows by source ticker, broker, Investor Type, Market Board and transaction date. Investor Type is exact source investor identity; broker_classification remains current profile metadata.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `date` | `date` | No | — | Ticker transaction date from IDX_Broker_Summary; the rolling calendar uses all observed dates for the ticker across investor types and boards. |
| `ticker` | `text` | No | — | Source Symbol, including instruments not present in the current stock universe. |
| `broker` | `text` | No | — | Exact source Broker code identifying the executing broker. |
| `investor_type` | `text` | No | — | Exact source Investor Type: Domestic or Foreign. This describes the investor represented by the source row, not the broker domicile. |
| `market_board` | `text` | No | — | Exact source Market Board: Regular, Nego or Tunai; boards never mix in rolling calculations. |
| `broker_classification` | `text` | Yes | — | Current broker usage classification from IDX_Broker_Profile; metadata only and not point-in-time history. |
| `buy_value_1d` | `numeric` | No | — | Source Buy Value for this date, ticker, broker, investor type and board. |
| `sell_value_1d` | `numeric` | No | — | Source Sell Value for this date, ticker, broker, investor type and board. |
| `net_value_1d` | `numeric` | No | — | Buy value minus sell value for this date, ticker, broker, source Investor Type and board. Positive means net buying; negative means net selling. |
| `buy_lots_1d` | `numeric` | No | — | Source Buy Lots for this date, ticker, broker, investor type and board. |
| `sell_lots_1d` | `numeric` | No | — | Source Sell Lots for this date, ticker, broker, investor type and board. |
| `net_lots_1d` | `numeric` | No | — | Buy lots minus sell lots for this date, ticker, broker, source Investor Type and board. Positive means net buying; negative means net selling. |
| `net_value_5d` | `numeric` | Yes | — | Sum of net_value_1d over 5 ticker transaction dates within broker, investor type and board; missing activity contributes zero. |
| `net_value_20d` | `numeric` | Yes | — | Sum of net_value_1d over 20 ticker transaction dates within broker, investor type and board; missing activity contributes zero. |
| `net_value_60d` | `numeric` | Yes | — | Sum of net_value_1d over 60 ticker transaction dates within broker, investor type and board; missing activity contributes zero. |
| `net_lots_5d` | `numeric` | Yes | — | Sum of net_lots_1d over 5 ticker transaction dates within broker, investor type and board. |
| `net_lots_20d` | `numeric` | Yes | — | Sum of net_lots_1d over 20 ticker transaction dates within broker, investor type and board. |
| `net_lots_60d` | `numeric` | Yes | — | Sum of net_lots_1d over 60 ticker transaction dates within broker, investor type and board. |
| `buy_days_20d` | `smallint` | Yes | — | Number of positive net-value dates in the complete 20-date window for this broker, investor type and board. |
| `sell_days_20d` | `smallint` | Yes | — | Number of negative net-value dates in the complete 20-date window for this broker, investor type and board. |
| `active_days_20d` | `smallint` | Yes | — | Number of dates with nonzero gross activity in the complete 20-date window for this broker, investor type and board. |
| `stock_trading_days_20d` | `smallint` | Yes | — | 20 after the ticker has 20 observed transaction dates across any investor type or board; otherwise NULL. |
| `buy_day_ratio_20d` | `double precision` | Yes | — | buy_days_20d divided by 20; for example 12 positive dates produces 0.60. |
| `buy_share_active_days_20d` | `double precision` | Yes | — | buy_days_20d divided by active_days_20d; NULL when there are no active dates. |
| `buy_days_60d` | `smallint` | Yes | — | Number of positive net-value dates in the complete 60-date window for this broker, investor type and board. |
| `sell_days_60d` | `smallint` | Yes | — | Number of negative net-value dates in the complete 60-date window for this broker, investor type and board. |
| `active_days_60d` | `smallint` | Yes | — | Number of dates with nonzero gross activity in the complete 60-date window for this broker, investor type and board. |
| `stock_trading_days_60d` | `smallint` | Yes | — | 60 after the ticker has 60 observed transaction dates across any investor type or board; otherwise NULL. |
| `buy_day_ratio_60d` | `double precision` | Yes | — | buy_days_60d divided by 60. |
| `buy_share_active_days_60d` | `double precision` | Yes | — | buy_days_60d divided by active_days_60d; NULL when there are no active dates. |
| `net_value_zscore_20d` | `double precision` | Yes | — | Current 20-date net value minus the mean of the preceding 252 complete 20-date values, divided by their sample standard deviation; current date excluded. |
| `net_value_zscore_60d` | `double precision` | Yes | — | Current 60-date net value minus the mean of the preceding 252 complete 60-date values, divided by their sample standard deviation; current date excluded. |
| `net_value_percentile_20d` | `double precision` | Yes | — | Empirical midrank percentile of current 20-date net value against the preceding 252 complete values in the same broker, investor type and board partition. |
| `net_value_percentile_60d` | `double precision` | Yes | — | Empirical midrank percentile of current 60-date net value against the preceding 252 complete values in the same broker, investor type and board partition. |
| `positive_net_value_20d` | `numeric` | Yes | — | Sum of positive daily net values in the complete 20-date window; zero when the complete window has no positive date. |
| `largest_buy_day_20d` | `numeric` | Yes | — | Largest positive daily net value in the complete 20-date window; NULL when no positive date exists. |
| `largest_buy_day_share_20d` | `double precision` | Yes | — | largest_buy_day_20d divided by positive_net_value_20d; for example 40 of 100 total positive flow produces 0.40. |
| `calculated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Database statement timestamp when this canonical v2 row was materialized; not source event time or data availability time. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_02_Broker_Rolling_v2_board_check` | Check | `CHECK (market_board = ANY (ARRAY['Regular'::text, 'Nego'::text, 'Tunai'::text]))` |
| `Feature_02_Broker_Rolling_v2_gross_check` | Check | `CHECK (buy_value_1d >= 0::numeric AND sell_value_1d >= 0::numeric AND buy_lots_1d >= 0::numeric AND sell_lots_1d >= 0::numeric)` |
| `Feature_02_Broker_Rolling_v2_identity_check` | Check | `CHECK (btrim(ticker) <> ''::text AND btrim(broker) <> ''::text)` |
| `Feature_02_Broker_Rolling_v2_investor_type_check` | Check | `CHECK (investor_type = ANY (ARRAY['Domestic'::text, 'Foreign'::text]))` |
| `Feature_02_Broker_Rolling_v2_net_check` | Check | `CHECK (net_value_1d = (buy_value_1d - sell_value_1d) AND net_lots_1d = (buy_lots_1d - sell_lots_1d))` |
| `Feature_02_Broker_Rolling_v2_percentile_check` | Check | `CHECK ((net_value_percentile_20d IS NULL OR net_value_percentile_20d >= 0::double precision AND net_value_percentile_20d <= 100::double precision) AND (net_value_percentile_60d IS NULL OR net_value_percentile_60d >= 0::double precision AND net_value_percentile_60d <= 100::double precision))` |
| `Feature_02_Broker_Rolling_v2_ratio_check` | Check | `CHECK ((buy_day_ratio_20d IS NULL OR buy_day_ratio_20d >= 0::double precision AND buy_day_ratio_20d <= 1::double precision) AND (buy_share_active_days_20d IS NULL OR buy_share_active_days_20d >= 0::double precision AND buy_share_active_days_20d <= 1::double precision) AND (buy_day_ratio_60d IS NULL OR buy_day_ratio_60d >= 0::double precision AND buy_day_ratio_60d <= 1::double precision) AND (buy_share_active_days_60d IS NULL OR buy_share_active_days_60d >= 0::double precision AND buy_share_active_days_60d <= 1::double precision) AND (largest_buy_day_share_20d IS NULL OR largest_buy_day_share_20d >= 0::double precision AND largest_buy_day_share_20d <= 1::double precision))` |
| `Feature_02_Broker_Rolling_pkey` | Primary key | `PRIMARY KEY (ticker, market_board, broker, investor_type, date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_02_Broker_Rolling_date_board_ticker_idx` | `CREATE INDEX "Feature_02_Broker_Rolling_date_board_ticker_idx" ON public."Feature_02_Broker_Rolling" USING btree (date, market_board, ticker)` |
| `Feature_02_Broker_Rolling_pkey` | `CREATE UNIQUE INDEX "Feature_02_Broker_Rolling_pkey" ON public."Feature_02_Broker_Rolling" USING btree (ticker, market_board, broker, investor_type, date)` |

## Feature_02_Broker_Rolling_INDEX

Dedicated index output. Validated daily and rolling broker flows by source ticker, broker, Investor Type, Market Board and transaction date. Investor Type is exact source investor identity; broker_classification remains current profile metadata. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `date` | `date` | No | — | Index scope. Ticker transaction date from IDX_Broker_Summary; the rolling calendar uses all observed dates for the ticker across investor types and boards. |
| `ticker` | `text` | No | — | Entity code of Feature_Index_Entity: IHSG, an IDX index or IDX-IC sector index, or a KONGLO group (G + group name); its member symbols are not copied into it, and rows of different tickers overlap and are never added together. |
| `broker` | `text` | No | — | Index scope. Exact source Broker code identifying the executing broker. |
| `investor_type` | `text` | No | — | Index scope. Exact source Investor Type: Domestic or Foreign. This describes the investor represented by the source row, not the broker domicile. |
| `market_board` | `text` | No | — | Index scope. Exact source Market Board: Regular, Nego or Tunai; boards never mix in rolling calculations. |
| `broker_classification` | `text` | Yes | — | Index scope. Current broker usage classification from IDX_Broker_Profile; metadata only and not point-in-time history. |
| `buy_value_1d` | `numeric` | No | — | Index scope. Source Buy Value for this date, ticker, broker, investor type and board. |
| `sell_value_1d` | `numeric` | No | — | Index scope. Source Sell Value for this date, ticker, broker, investor type and board. |
| `net_value_1d` | `numeric` | No | — | Index scope. Buy value minus sell value for this date, ticker, broker, source Investor Type and board. Positive means net buying; negative means net selling. |
| `buy_lots_1d` | `numeric` | No | — | Index scope. Source Buy Lots for this date, ticker, broker, investor type and board. |
| `sell_lots_1d` | `numeric` | No | — | Index scope. Source Sell Lots for this date, ticker, broker, investor type and board. |
| `net_lots_1d` | `numeric` | No | — | Index scope. Buy lots minus sell lots for this date, ticker, broker, source Investor Type and board. Positive means net buying; negative means net selling. |
| `net_value_5d` | `numeric` | Yes | — | Index scope. Sum of net_value_1d over 5 ticker transaction dates within broker, investor type and board; missing activity contributes zero. |
| `net_value_20d` | `numeric` | Yes | — | Index scope. Sum of net_value_1d over 20 ticker transaction dates within broker, investor type and board; missing activity contributes zero. |
| `net_value_60d` | `numeric` | Yes | — | Index scope. Sum of net_value_1d over 60 ticker transaction dates within broker, investor type and board; missing activity contributes zero. |
| `net_lots_5d` | `numeric` | Yes | — | Index scope. Sum of net_lots_1d over 5 ticker transaction dates within broker, investor type and board. |
| `net_lots_20d` | `numeric` | Yes | — | Index scope. Sum of net_lots_1d over 20 ticker transaction dates within broker, investor type and board. |
| `net_lots_60d` | `numeric` | Yes | — | Index scope. Sum of net_lots_1d over 60 ticker transaction dates within broker, investor type and board. |
| `buy_days_20d` | `smallint` | Yes | — | Index scope. Number of positive net-value dates in the complete 20-date window for this broker, investor type and board. |
| `sell_days_20d` | `smallint` | Yes | — | Index scope. Number of negative net-value dates in the complete 20-date window for this broker, investor type and board. |
| `active_days_20d` | `smallint` | Yes | — | Index scope. Number of dates with nonzero gross activity in the complete 20-date window for this broker, investor type and board. |
| `stock_trading_days_20d` | `smallint` | Yes | — | Index scope. 20 after the ticker has 20 observed transaction dates across any investor type or board; otherwise NULL. |
| `buy_day_ratio_20d` | `double precision` | Yes | — | Index scope. buy_days_20d divided by 20; for example 12 positive dates produces 0.60. |
| `buy_share_active_days_20d` | `double precision` | Yes | — | Index scope. buy_days_20d divided by active_days_20d; NULL when there are no active dates. |
| `buy_days_60d` | `smallint` | Yes | — | Index scope. Number of positive net-value dates in the complete 60-date window for this broker, investor type and board. |
| `sell_days_60d` | `smallint` | Yes | — | Index scope. Number of negative net-value dates in the complete 60-date window for this broker, investor type and board. |
| `active_days_60d` | `smallint` | Yes | — | Index scope. Number of dates with nonzero gross activity in the complete 60-date window for this broker, investor type and board. |
| `stock_trading_days_60d` | `smallint` | Yes | — | Index scope. 60 after the ticker has 60 observed transaction dates across any investor type or board; otherwise NULL. |
| `buy_day_ratio_60d` | `double precision` | Yes | — | Index scope. buy_days_60d divided by 60. |
| `buy_share_active_days_60d` | `double precision` | Yes | — | Index scope. buy_days_60d divided by active_days_60d; NULL when there are no active dates. |
| `net_value_zscore_20d` | `double precision` | Yes | — | Index scope. Current 20-date net value minus the mean of the preceding 252 complete 20-date values, divided by their sample standard deviation; current date excluded. |
| `net_value_zscore_60d` | `double precision` | Yes | — | Index scope. Current 60-date net value minus the mean of the preceding 252 complete 60-date values, divided by their sample standard deviation; current date excluded. |
| `net_value_percentile_20d` | `double precision` | Yes | — | Index scope. Empirical midrank percentile of current 20-date net value against the preceding 252 complete values in the same broker, investor type and board partition. |
| `net_value_percentile_60d` | `double precision` | Yes | — | Index scope. Empirical midrank percentile of current 60-date net value against the preceding 252 complete values in the same broker, investor type and board partition. |
| `positive_net_value_20d` | `numeric` | Yes | — | Index scope. Sum of positive daily net values in the complete 20-date window; zero when the complete window has no positive date. |
| `largest_buy_day_20d` | `numeric` | Yes | — | Index scope. Largest positive daily net value in the complete 20-date window; NULL when no positive date exists. |
| `largest_buy_day_share_20d` | `double precision` | Yes | — | Index scope. largest_buy_day_20d divided by positive_net_value_20d; for example 40 of 100 total positive flow produces 0.40. |
| `calculated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Index scope. Database statement timestamp when this canonical v2 row was materialized; not source event time or data availability time. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_02_Broker_Rolling_v2_board_check` | Check | `CHECK (market_board = ANY (ARRAY['Regular'::text, 'Nego'::text, 'Tunai'::text]))` |
| `Feature_02_Broker_Rolling_v2_gross_check` | Check | `CHECK (buy_value_1d >= 0::numeric AND sell_value_1d >= 0::numeric AND buy_lots_1d >= 0::numeric AND sell_lots_1d >= 0::numeric)` |
| `Feature_02_Broker_Rolling_v2_identity_check` | Check | `CHECK (btrim(ticker) <> ''::text AND btrim(broker) <> ''::text)` |
| `Feature_02_Broker_Rolling_v2_investor_type_check` | Check | `CHECK (investor_type = ANY (ARRAY['Domestic'::text, 'Foreign'::text]))` |
| `Feature_02_Broker_Rolling_v2_net_check` | Check | `CHECK (net_value_1d = (buy_value_1d - sell_value_1d) AND net_lots_1d = (buy_lots_1d - sell_lots_1d))` |
| `Feature_02_Broker_Rolling_v2_percentile_check` | Check | `CHECK ((net_value_percentile_20d IS NULL OR net_value_percentile_20d >= 0::double precision AND net_value_percentile_20d <= 100::double precision) AND (net_value_percentile_60d IS NULL OR net_value_percentile_60d >= 0::double precision AND net_value_percentile_60d <= 100::double precision))` |
| `Feature_02_Broker_Rolling_v2_ratio_check` | Check | `CHECK ((buy_day_ratio_20d IS NULL OR buy_day_ratio_20d >= 0::double precision AND buy_day_ratio_20d <= 1::double precision) AND (buy_share_active_days_20d IS NULL OR buy_share_active_days_20d >= 0::double precision AND buy_share_active_days_20d <= 1::double precision) AND (buy_day_ratio_60d IS NULL OR buy_day_ratio_60d >= 0::double precision AND buy_day_ratio_60d <= 1::double precision) AND (buy_share_active_days_60d IS NULL OR buy_share_active_days_60d >= 0::double precision AND buy_share_active_days_60d <= 1::double precision) AND (largest_buy_day_share_20d IS NULL OR largest_buy_day_share_20d >= 0::double precision AND largest_buy_day_share_20d <= 1::double precision))` |
| `Feature_02_Broker_Rolling_INDEX_pkey` | Primary key | `PRIMARY KEY (ticker, market_board, broker, investor_type, date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_02_Broker_Rolling_INDEX_date_market_board_ticker_idx` | `CREATE INDEX "Feature_02_Broker_Rolling_INDEX_date_market_board_ticker_idx" ON public."Feature_02_Broker_Rolling_INDEX" USING btree (date, market_board, ticker)` |
| `Feature_02_Broker_Rolling_INDEX_pkey` | `CREATE UNIQUE INDEX "Feature_02_Broker_Rolling_INDEX_pkey" ON public."Feature_02_Broker_Rolling_INDEX" USING btree (ticker, market_board, broker, investor_type, date)` |

## Feature_03_Stock_Broker_Daily

Validated stock-level daily broker breadth, source-Investor-Type flows, current broker-profile classified flows, dominant brokers and net-flow concentration; Market Boards remain separate.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `date` | `date` | No | — | Source transaction date for this ticker and market board. |
| `ticker` | `text` | No | — | Source broker-summary Symbol, including instruments outside the current stock universe. |
| `market_board` | `text` | No | — | Exact source board: Regular, Nego or Tunai; aggregates never mix boards. |
| `total_buy_value` | `numeric` | No | — | Sum of all broker buy_value_1d for the ticker, date and board. |
| `total_sell_value` | `numeric` | No | — | Sum of all broker sell_value_1d for the ticker, date and board. |
| `active_broker_count` | `smallint` | No | — | Brokers with nonzero gross buy/sell value or lots on the ticker, date and board. |
| `net_buy_broker_count` | `smallint` | No | — | Brokers whose aggregated daily net value is positive. |
| `net_sell_broker_count` | `smallint` | No | — | Brokers whose aggregated daily net value is negative. |
| `net_buy_broker_ratio` | `double precision` | Yes | — | net_buy_broker_count divided by active_broker_count; null when no broker is active. |
| `foreign_net_value` | `numeric` | No | — | Sum of daily net value for source Foreign Investor Type across all brokers. Investor Type identifies the source investor, not broker domicile. |
| `domestic_net_value` | `numeric` | No | — | Sum of daily net value for source Domestic Investor Type across all brokers. Investor Type identifies the source investor, not broker domicile. |
| `institutional_net_value` | `numeric` | No | — | Sum of daily broker net value where current broker_classification is Institutional-heavy. |
| `retail_net_value` | `numeric` | No | — | Sum of daily broker net value where current broker_classification is Retail-heavy. |
| `mixed_net_value` | `numeric` | No | — | Sum of daily broker net value where current broker_classification is Mixed. |
| `niche_net_value` | `numeric` | No | — | Sum of daily broker net value where current broker_classification is Niche. |
| `top_buyer` | `text` | Yes | — | Positive-net broker with the greatest daily net value; ties use broker code ascending. |
| `top_buyer_net_value` | `numeric` | Yes | — | Positive daily net value of top_buyer. |
| `top_seller` | `text` | Yes | — | Negative-net broker with the lowest daily net value; ties use broker code ascending. |
| `top_seller_net_value` | `numeric` | Yes | — | Negative daily net value of top_seller. |
| `top3_buyer_net_value` | `numeric` | No | — | Sum of the three greatest positive broker net values, with fewer used when fewer exist. |
| `positive_net_value_total` | `numeric` | No | — | Sum of every positive broker daily net value. |
| `top3_buyer_share` | `double precision` | Yes | — | top3_buyer_net_value divided by positive_net_value_total; null when the denominator is zero. |
| `broker_concentration_hhi` | `double precision` | Yes | — | Sum of squared absolute-net-flow weights across brokers; null when total absolute net value is zero. |
| `calculated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Database statement timestamp when the row was calculated. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_03_Stock_Broker_Daily_board_check` | Check | `CHECK (market_board = ANY (ARRAY['Regular'::text, 'Nego'::text, 'Tunai'::text]))` |
| `Feature_03_Stock_Broker_Daily_count_check` | Check | `CHECK (active_broker_count >= 0 AND net_buy_broker_count >= 0 AND net_sell_broker_count >= 0 AND (net_buy_broker_count + net_sell_broker_count) <= active_broker_count)` |
| `Feature_03_Stock_Broker_Daily_dominant_check` | Check | `CHECK ((top_buyer IS NULL) = (top_buyer_net_value IS NULL) AND (top_seller IS NULL) = (top_seller_net_value IS NULL) AND (top_buyer_net_value IS NULL OR top_buyer_net_value > 0::numeric) AND (top_seller_net_value IS NULL OR top_seller_net_value < 0::numeric) AND top3_buyer_net_value >= 0::numeric AND positive_net_value_total >= top3_buyer_net_value)` |
| `Feature_03_Stock_Broker_Daily_gross_check` | Check | `CHECK (total_buy_value >= 0::numeric AND total_sell_value >= 0::numeric)` |
| `Feature_03_Stock_Broker_Daily_identity_check` | Check | `CHECK (btrim(ticker) <> ''::text)` |
| `Feature_03_Stock_Broker_Daily_ratio_check` | Check | `CHECK ((net_buy_broker_ratio IS NULL OR net_buy_broker_ratio >= 0::double precision AND net_buy_broker_ratio <= 1::double precision) AND (top3_buyer_share IS NULL OR top3_buyer_share >= 0::double precision AND top3_buyer_share <= 1::double precision) AND (broker_concentration_hhi IS NULL OR broker_concentration_hhi > 0::double precision AND broker_concentration_hhi <= 1::double precision))` |
| `Feature_03_Stock_Broker_Daily_pkey` | Primary key | `PRIMARY KEY (ticker, market_board, date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_03_Stock_Broker_Daily_date_board_ticker_idx` | `CREATE INDEX "Feature_03_Stock_Broker_Daily_date_board_ticker_idx" ON public."Feature_03_Stock_Broker_Daily" USING btree (date, market_board, ticker)` |
| `Feature_03_Stock_Broker_Daily_pkey` | `CREATE UNIQUE INDEX "Feature_03_Stock_Broker_Daily_pkey" ON public."Feature_03_Stock_Broker_Daily" USING btree (ticker, market_board, date)` |

## Feature_03_Stock_Broker_Daily_INDEX

Dedicated index output. Validated stock-level daily broker breadth, source-Investor-Type flows, current broker-profile classified flows, dominant brokers and net-flow concentration; Market Boards remain separate. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `date` | `date` | No | — | Index scope. Source transaction date for this ticker and market board. |
| `ticker` | `text` | No | — | Entity code of Feature_Index_Entity: IHSG, an IDX index or IDX-IC sector index, or a KONGLO group (G + group name); its member symbols are not copied into it, and rows of different tickers overlap and are never added together. |
| `market_board` | `text` | No | — | Index scope. Exact source board: Regular, Nego or Tunai; aggregates never mix boards. |
| `total_buy_value` | `numeric` | No | — | Index scope. Sum of all broker buy_value_1d for the ticker, date and board. |
| `total_sell_value` | `numeric` | No | — | Index scope. Sum of all broker sell_value_1d for the ticker, date and board. |
| `active_broker_count` | `smallint` | No | — | Index scope. Brokers with nonzero gross buy/sell value or lots on the ticker, date and board. |
| `net_buy_broker_count` | `smallint` | No | — | Index scope. Brokers whose aggregated daily net value is positive. |
| `net_sell_broker_count` | `smallint` | No | — | Index scope. Brokers whose aggregated daily net value is negative. |
| `net_buy_broker_ratio` | `double precision` | Yes | — | Index scope. net_buy_broker_count divided by active_broker_count; null when no broker is active. |
| `foreign_net_value` | `numeric` | No | — | Index scope. Sum of daily net value for source Foreign Investor Type across all brokers. Investor Type identifies the source investor, not broker domicile. |
| `domestic_net_value` | `numeric` | No | — | Index scope. Sum of daily net value for source Domestic Investor Type across all brokers. Investor Type identifies the source investor, not broker domicile. |
| `institutional_net_value` | `numeric` | No | — | Index scope. Sum of daily broker net value where current broker_classification is Institutional-heavy. |
| `retail_net_value` | `numeric` | No | — | Index scope. Sum of daily broker net value where current broker_classification is Retail-heavy. |
| `mixed_net_value` | `numeric` | No | — | Index scope. Sum of daily broker net value where current broker_classification is Mixed. |
| `niche_net_value` | `numeric` | No | — | Index scope. Sum of daily broker net value where current broker_classification is Niche. |
| `top_buyer` | `text` | Yes | — | Index scope. Positive-net broker with the greatest daily net value; ties use broker code ascending. |
| `top_buyer_net_value` | `numeric` | Yes | — | Index scope. Positive daily net value of top_buyer. |
| `top_seller` | `text` | Yes | — | Index scope. Negative-net broker with the lowest daily net value; ties use broker code ascending. |
| `top_seller_net_value` | `numeric` | Yes | — | Index scope. Negative daily net value of top_seller. |
| `top3_buyer_net_value` | `numeric` | No | — | Index scope. Sum of the three greatest positive broker net values, with fewer used when fewer exist. |
| `positive_net_value_total` | `numeric` | No | — | Index scope. Sum of every positive broker daily net value. |
| `top3_buyer_share` | `double precision` | Yes | — | Index scope. top3_buyer_net_value divided by positive_net_value_total; null when the denominator is zero. |
| `broker_concentration_hhi` | `double precision` | Yes | — | Index scope. Sum of squared absolute-net-flow weights across brokers; null when total absolute net value is zero. |
| `calculated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Index scope. Database statement timestamp when the row was calculated. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_03_Stock_Broker_Daily_board_check` | Check | `CHECK (market_board = ANY (ARRAY['Regular'::text, 'Nego'::text, 'Tunai'::text]))` |
| `Feature_03_Stock_Broker_Daily_count_check` | Check | `CHECK (active_broker_count >= 0 AND net_buy_broker_count >= 0 AND net_sell_broker_count >= 0 AND (net_buy_broker_count + net_sell_broker_count) <= active_broker_count)` |
| `Feature_03_Stock_Broker_Daily_dominant_check` | Check | `CHECK ((top_buyer IS NULL) = (top_buyer_net_value IS NULL) AND (top_seller IS NULL) = (top_seller_net_value IS NULL) AND (top_buyer_net_value IS NULL OR top_buyer_net_value > 0::numeric) AND (top_seller_net_value IS NULL OR top_seller_net_value < 0::numeric) AND top3_buyer_net_value >= 0::numeric AND positive_net_value_total >= top3_buyer_net_value)` |
| `Feature_03_Stock_Broker_Daily_gross_check` | Check | `CHECK (total_buy_value >= 0::numeric AND total_sell_value >= 0::numeric)` |
| `Feature_03_Stock_Broker_Daily_identity_check` | Check | `CHECK (btrim(ticker) <> ''::text)` |
| `Feature_03_Stock_Broker_Daily_ratio_check` | Check | `CHECK ((net_buy_broker_ratio IS NULL OR net_buy_broker_ratio >= 0::double precision AND net_buy_broker_ratio <= 1::double precision) AND (top3_buyer_share IS NULL OR top3_buyer_share >= 0::double precision AND top3_buyer_share <= 1::double precision) AND (broker_concentration_hhi IS NULL OR broker_concentration_hhi > 0::double precision AND broker_concentration_hhi <= 1::double precision))` |
| `Feature_03_Stock_Broker_Daily_INDEX_pkey` | Primary key | `PRIMARY KEY (ticker, market_board, date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_03_Stock_Broker_Daily_INDEX_pkey` | `CREATE UNIQUE INDEX "Feature_03_Stock_Broker_Daily_INDEX_pkey" ON public."Feature_03_Stock_Broker_Daily_INDEX" USING btree (ticker, market_board, date)` |
| `Feature_03_Stock_Broker_Daily_INDE_date_market_board_ticker_idx` | `CREATE INDEX "Feature_03_Stock_Broker_Daily_INDE_date_market_board_ticker_idx" ON public."Feature_03_Stock_Broker_Daily_INDEX" USING btree (date, market_board, ticker)` |

## Feature_04_Technical_Indicator

Cross-asset Daily close and technical indicators calculated from final source prices with exact checkpointed suffix refresh.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | IDX security code copied from source ticker. |
| `trade_date` | `date` | No | — | Trading observation date copied from source date. |
| `timeframe` | `text` | No | — | Verified daily timeframe copied exactly from source. |
| `sma_20` | `double precision` | Yes | — | Unweighted mean of 20 observed closes. |
| `sma_50` | `double precision` | Yes | — | Unweighted mean of 50 observed closes. |
| `ema_12` | `double precision` | Yes | — | Fast exponentially weighted close; alpha=2/13. |
| `ema_26` | `double precision` | Yes | — | Slow exponentially weighted close; alpha=2/27. |
| `rsi_14` | `double precision` | Yes | — | Wilder gain/loss oscillator on 14 consecutive close changes, scaled 0–100. |
| `macd` | `double precision` | Yes | — | Difference of the stored fast and slow EMA price baselines. |
| `macd_signal` | `double precision` | Yes | — | Nine-period EMA of valid MACD line observations. |
| `macd_histogram` | `double precision` | Yes | — | Difference between MACD line and its nine-period signal. |
| `atr_14` | `double precision` | Yes | — | Wilder average of 14 true ranges using prior observed close. |
| `bb_upper_20` | `double precision` | Yes | — | Upper 20-period Bollinger band, population standard deviation multiplier 2. |
| `bb_middle_20` | `double precision` | Yes | — | Middle 20-period Bollinger band, identical to SMA20. |
| `bb_lower_20` | `double precision` | Yes | — | Lower 20-period Bollinger band, population standard deviation multiplier 2. |
| `cdl_piercing` | `integer` | Yes | — | Native TA-Lib piercing pattern recognition code from historical OHLC. |
| `cdl_morning_star` | `integer` | Yes | — | Native TA-Lib morning star pattern recognition code from historical OHLC. |
| `cdl_morning_doji_star` | `integer` | Yes | — | Native TA-Lib morning doji star pattern recognition code from historical OHLC. |
| `cdl_engulfing` | `integer` | Yes | — | Native TA-Lib engulfing pattern recognition code from historical OHLC. |
| `cdl_3_white_soldiers` | `integer` | Yes | — | Native TA-Lib 3 white soldiers pattern recognition code from historical OHLC. |
| `cdl_hammer` | `integer` | Yes | — | Native TA-Lib hammer pattern recognition code from historical OHLC. |
| `cdl_inverted_hammer` | `integer` | Yes | — | Native TA-Lib inverted hammer pattern recognition code from historical OHLC. |
| `cdl_3_inside` | `integer` | Yes | — | Native TA-Lib 3 inside pattern recognition code from historical OHLC. |
| `cdl_3_outside` | `integer` | Yes | — | Native TA-Lib 3 outside pattern recognition code from historical OHLC. |
| `cdl_harami` | `integer` | Yes | — | Native TA-Lib harami pattern recognition code from historical OHLC. |
| `cdl_harami_cross` | `integer` | Yes | — | Native TA-Lib harami cross pattern recognition code from historical OHLC. |
| `cdl_dark_cloud_cover` | `integer` | Yes | — | Native TA-Lib dark cloud cover pattern recognition code from historical OHLC. |
| `cdl_evening_star` | `integer` | Yes | — | Native TA-Lib evening star pattern recognition code from historical OHLC. |
| `cdl_evening_doji_star` | `integer` | Yes | — | Native TA-Lib evening doji star pattern recognition code from historical OHLC. |
| `cdl_3_black_crows` | `integer` | Yes | — | Native TA-Lib 3 black crows pattern recognition code from historical OHLC. |
| `cdl_shooting_star` | `integer` | Yes | — | Native TA-Lib shooting star pattern recognition code from historical OHLC. |
| `cdl_hanging_man` | `integer` | Yes | — | Native TA-Lib hanging man pattern recognition code from historical OHLC. |
| `cdl_doji` | `integer` | Yes | — | Native TA-Lib doji pattern recognition code from historical OHLC. |
| `cdl_dragonfly_doji` | `integer` | Yes | — | Native TA-Lib dragonfly doji pattern recognition code from historical OHLC. |
| `cdl_gravestone_doji` | `integer` | Yes | — | Native TA-Lib gravestone doji pattern recognition code from historical OHLC. |
| `cdl_marubozu` | `integer` | Yes | — | Native TA-Lib marubozu pattern recognition code from historical OHLC. |
| `cdl_kicking` | `integer` | Yes | — | Native TA-Lib kicking pattern recognition code from historical OHLC. |
| `cdl_rise_fall_3_methods` | `integer` | Yes | — | Native TA-Lib rise fall 3 methods pattern recognition code from historical OHLC. |
| `cdl_mat_hold` | `integer` | Yes | — | Native TA-Lib mat hold pattern recognition code from historical OHLC. |
| `cdl_hikkake` | `integer` | Yes | — | Native TA-Lib hikkake pattern recognition code from historical OHLC. |
| `calculation_version` | `text` | No | — | Version binds formulas, seeds and pinned TA-Lib versions. |
| `calculated_at` | `timestamp with time zone` | No | — | Timezone-aware execution time of the last changed output row. |
| `adx_14` | `double precision` | Yes | — | Wilder average directional index measuring trend strength on a 0–100 scale. |
| `ema_50` | `double precision` | Yes | — | Fifty-observation exponentially weighted close; alpha=2/51. |
| `ema_200` | `double precision` | Yes | — | Two-hundred-observation exponentially weighted close; alpha=2/201. |
| `inside_bar` | `integer` | Yes | — | Strict current-candle range containment within the previous valid observed candle. |
| `smi` | `double precision` | Yes | — | Stochastic Momentum Index: double-smoothed close displacement from the midpoint of a rolling 14-bar high/low range. |
| `tracking_high` | `integer` | Yes | — | High-search state after all current-bar Pine blocks execute. |
| `tracking_low` | `integer` | Yes | — | Low-search state after all current-bar Pine blocks execute. |
| `temp_high` | `double precision` | Yes | — | Provisional highest high in the current active SMI-above-40 tracking interval. |
| `temp_high_bar` | `integer` | Yes | — | Zero-based source observation index of the currently tracked temporary high. |
| `temp_low` | `double precision` | Yes | — | Provisional lowest low in the current active SMI-below-minus-40 tracking interval. |
| `temp_low_bar` | `integer` | Yes | — | Zero-based source observation index of the currently tracked temporary low. |
| `last_swing_high` | `double precision` | Yes | — | Latest swing-high price available after its SMI-downcross confirmation, carried forward. |
| `break_swing_high` | `integer` | Yes | — | Integer event flag for the supplied Pine close/last-swing-high crossover. |
| `asset_type` | `text` | No | — | Universe-derived asset class: equity from IDX_Stock_Universe; bonds from Universe_Fixed_income. |
| `close` | `double precision` | No | — | Daily closing price copied from the exact classified source row on ticker and trade_date. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_04_Technical_Indicator_asset_type_check` | Check | `CHECK (asset_type = ANY (ARRAY['equity'::text, 'bonds'::text]))` |
| `Feature_04_Technical_Indicator_atr_14_check` | Check | `CHECK (atr_14 IS NULL OR atr_14 > '-Infinity'::double precision AND atr_14 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_atr_14_check1` | Check | `CHECK (atr_14 IS NULL OR atr_14 >= 0::double precision)` |
| `Feature_04_Technical_Indicator_bb_lower_20_check` | Check | `CHECK (bb_lower_20 IS NULL OR bb_lower_20 > '-Infinity'::double precision AND bb_lower_20 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_bb_middle_20_check` | Check | `CHECK (bb_middle_20 IS NULL OR bb_middle_20 > '-Infinity'::double precision AND bb_middle_20 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_bb_upper_20_check` | Check | `CHECK (bb_upper_20 IS NULL OR bb_upper_20 > '-Infinity'::double precision AND bb_upper_20 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_calculation_version_check` | Check | `CHECK (btrim(calculation_version) <> ''::text)` |
| `Feature_04_Technical_Indicator_close_finite_check` | Check | `CHECK (close > '-Infinity'::double precision AND close < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_close_nonnegative_check` | Check | `CHECK (close >= 0::double precision)` |
| `Feature_04_Technical_Indicator_ema_12_check` | Check | `CHECK (ema_12 IS NULL OR ema_12 > '-Infinity'::double precision AND ema_12 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_ema_26_check` | Check | `CHECK (ema_26 IS NULL OR ema_26 > '-Infinity'::double precision AND ema_26 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_macd_check` | Check | `CHECK (macd IS NULL OR macd > '-Infinity'::double precision AND macd < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_macd_histogram_check` | Check | `CHECK (macd_histogram IS NULL OR macd_histogram > '-Infinity'::double precision AND macd_histogram < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_macd_signal_check` | Check | `CHECK (macd_signal IS NULL OR macd_signal > '-Infinity'::double precision AND macd_signal < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_rsi_14_check` | Check | `CHECK (rsi_14 IS NULL OR rsi_14 > '-Infinity'::double precision AND rsi_14 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_rsi_14_check1` | Check | `CHECK (rsi_14 IS NULL OR rsi_14 >= 0::double precision AND rsi_14 <= 100::double precision)` |
| `Feature_04_Technical_Indicator_sma_20_check` | Check | `CHECK (sma_20 IS NULL OR sma_20 > '-Infinity'::double precision AND sma_20 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_sma_50_check` | Check | `CHECK (sma_50 IS NULL OR sma_50 > '-Infinity'::double precision AND sma_50 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_ticker_check` | Check | `CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''::text)` |
| `Feature_04_Technical_Indicator_timeframe_check` | Check | `CHECK (timeframe = 'Daily'::text)` |
| `feature04_adx_14_valid` | Check | `CHECK (adx_14 IS NULL OR adx_14 >= 0::double precision AND adx_14 <= 100::double precision)` |
| `feature04_break_swing_high_valid` | Check | `CHECK (break_swing_high IS NULL OR (break_swing_high = ANY (ARRAY[0, 1])))` |
| `feature04_ema_200_finite` | Check | `CHECK (ema_200 IS NULL OR ema_200 > '-Infinity'::double precision AND ema_200 < 'Infinity'::double precision)` |
| `feature04_ema_50_finite` | Check | `CHECK (ema_50 IS NULL OR ema_50 > '-Infinity'::double precision AND ema_50 < 'Infinity'::double precision)` |
| `feature04_inside_bar_binary` | Check | `CHECK (inside_bar IS NULL OR (inside_bar = ANY (ARRAY[0, 1])))` |
| `feature04_last_swing_high_valid` | Check | `CHECK (last_swing_high IS NULL OR last_swing_high > '-Infinity'::double precision AND last_swing_high < 'Infinity'::double precision)` |
| `feature04_smi_valid` | Check | `CHECK (smi IS NULL OR smi > '-Infinity'::double precision AND smi < 'Infinity'::double precision)` |
| `feature04_temp_high_bar_valid` | Check | `CHECK (temp_high_bar IS NULL OR temp_high_bar >= 0)` |
| `feature04_temp_high_valid` | Check | `CHECK (temp_high IS NULL OR temp_high > '-Infinity'::double precision AND temp_high < 'Infinity'::double precision)` |
| `feature04_temp_low_bar_valid` | Check | `CHECK (temp_low_bar IS NULL OR temp_low_bar >= 0)` |
| `feature04_temp_low_valid` | Check | `CHECK (temp_low IS NULL OR temp_low > '-Infinity'::double precision AND temp_low < 'Infinity'::double precision)` |
| `feature04_tracking_high_valid` | Check | `CHECK (tracking_high IS NULL OR (tracking_high = ANY (ARRAY[0, 1])))` |
| `feature04_tracking_low_valid` | Check | `CHECK (tracking_low IS NULL OR (tracking_low = ANY (ARRAY[0, 1])))` |
| `Feature_04_Technical_Indicator_pkey` | Primary key | `PRIMARY KEY (ticker, trade_date, timeframe, asset_type)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_04_Technical_Indicator_pkey` | `CREATE UNIQUE INDEX "Feature_04_Technical_Indicator_pkey" ON public."Feature_04_Technical_Indicator" USING btree (ticker, trade_date, timeframe, asset_type)` |
| `Feature_04_Technical_Indicator_trade_date_idx` | `CREATE INDEX "Feature_04_Technical_Indicator_trade_date_idx" ON public."Feature_04_Technical_Indicator" USING btree (trade_date)` |

## Feature_04_Technical_Indicator_INDEX

Dedicated index output. Cross-asset Daily close and technical indicators calculated from final source prices with exact checkpointed suffix refresh. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Universe index code; eligibility from IDX_Stock_Universe Security Type=index. |
| `trade_date` | `date` | No | — | Index scope. Trading observation date copied from source date. |
| `timeframe` | `text` | No | — | Index scope. Verified daily timeframe copied exactly from source. |
| `sma_20` | `double precision` | Yes | — | Index scope. Unweighted mean of 20 observed closes. |
| `sma_50` | `double precision` | Yes | — | Index scope. Unweighted mean of 50 observed closes. |
| `ema_12` | `double precision` | Yes | — | Index scope. Fast exponentially weighted close; alpha=2/13. |
| `ema_26` | `double precision` | Yes | — | Index scope. Slow exponentially weighted close; alpha=2/27. |
| `rsi_14` | `double precision` | Yes | — | Index scope. Wilder gain/loss oscillator on 14 consecutive close changes, scaled 0–100. |
| `macd` | `double precision` | Yes | — | Index scope. Difference of the stored fast and slow EMA price baselines. |
| `macd_signal` | `double precision` | Yes | — | Index scope. Nine-period EMA of valid MACD line observations. |
| `macd_histogram` | `double precision` | Yes | — | Index scope. Difference between MACD line and its nine-period signal. |
| `atr_14` | `double precision` | Yes | — | Index scope. Wilder average of 14 true ranges using prior observed close. |
| `bb_upper_20` | `double precision` | Yes | — | Index scope. Upper 20-period Bollinger band, population standard deviation multiplier 2. |
| `bb_middle_20` | `double precision` | Yes | — | Index scope. Middle 20-period Bollinger band, identical to SMA20. |
| `bb_lower_20` | `double precision` | Yes | — | Index scope. Lower 20-period Bollinger band, population standard deviation multiplier 2. |
| `cdl_piercing` | `integer` | Yes | — | Index scope. Native TA-Lib piercing pattern recognition code from historical OHLC. |
| `cdl_morning_star` | `integer` | Yes | — | Index scope. Native TA-Lib morning star pattern recognition code from historical OHLC. |
| `cdl_morning_doji_star` | `integer` | Yes | — | Index scope. Native TA-Lib morning doji star pattern recognition code from historical OHLC. |
| `cdl_engulfing` | `integer` | Yes | — | Index scope. Native TA-Lib engulfing pattern recognition code from historical OHLC. |
| `cdl_3_white_soldiers` | `integer` | Yes | — | Index scope. Native TA-Lib 3 white soldiers pattern recognition code from historical OHLC. |
| `cdl_hammer` | `integer` | Yes | — | Index scope. Native TA-Lib hammer pattern recognition code from historical OHLC. |
| `cdl_inverted_hammer` | `integer` | Yes | — | Index scope. Native TA-Lib inverted hammer pattern recognition code from historical OHLC. |
| `cdl_3_inside` | `integer` | Yes | — | Index scope. Native TA-Lib 3 inside pattern recognition code from historical OHLC. |
| `cdl_3_outside` | `integer` | Yes | — | Index scope. Native TA-Lib 3 outside pattern recognition code from historical OHLC. |
| `cdl_harami` | `integer` | Yes | — | Index scope. Native TA-Lib harami pattern recognition code from historical OHLC. |
| `cdl_harami_cross` | `integer` | Yes | — | Index scope. Native TA-Lib harami cross pattern recognition code from historical OHLC. |
| `cdl_dark_cloud_cover` | `integer` | Yes | — | Index scope. Native TA-Lib dark cloud cover pattern recognition code from historical OHLC. |
| `cdl_evening_star` | `integer` | Yes | — | Index scope. Native TA-Lib evening star pattern recognition code from historical OHLC. |
| `cdl_evening_doji_star` | `integer` | Yes | — | Index scope. Native TA-Lib evening doji star pattern recognition code from historical OHLC. |
| `cdl_3_black_crows` | `integer` | Yes | — | Index scope. Native TA-Lib 3 black crows pattern recognition code from historical OHLC. |
| `cdl_shooting_star` | `integer` | Yes | — | Index scope. Native TA-Lib shooting star pattern recognition code from historical OHLC. |
| `cdl_hanging_man` | `integer` | Yes | — | Index scope. Native TA-Lib hanging man pattern recognition code from historical OHLC. |
| `cdl_doji` | `integer` | Yes | — | Index scope. Native TA-Lib doji pattern recognition code from historical OHLC. |
| `cdl_dragonfly_doji` | `integer` | Yes | — | Index scope. Native TA-Lib dragonfly doji pattern recognition code from historical OHLC. |
| `cdl_gravestone_doji` | `integer` | Yes | — | Index scope. Native TA-Lib gravestone doji pattern recognition code from historical OHLC. |
| `cdl_marubozu` | `integer` | Yes | — | Index scope. Native TA-Lib marubozu pattern recognition code from historical OHLC. |
| `cdl_kicking` | `integer` | Yes | — | Index scope. Native TA-Lib kicking pattern recognition code from historical OHLC. |
| `cdl_rise_fall_3_methods` | `integer` | Yes | — | Index scope. Native TA-Lib rise fall 3 methods pattern recognition code from historical OHLC. |
| `cdl_mat_hold` | `integer` | Yes | — | Index scope. Native TA-Lib mat hold pattern recognition code from historical OHLC. |
| `cdl_hikkake` | `integer` | Yes | — | Index scope. Native TA-Lib hikkake pattern recognition code from historical OHLC. |
| `calculation_version` | `text` | No | — | Index scope. Version binds formulas, seeds and pinned TA-Lib versions. |
| `calculated_at` | `timestamp with time zone` | No | — | Index scope. Timezone-aware execution time of the last changed output row. |
| `adx_14` | `double precision` | Yes | — | Index scope. Wilder average directional index measuring trend strength on a 0–100 scale. |
| `ema_50` | `double precision` | Yes | — | Index scope. Fifty-observation exponentially weighted close; alpha=2/51. |
| `ema_200` | `double precision` | Yes | — | Index scope. Two-hundred-observation exponentially weighted close; alpha=2/201. |
| `inside_bar` | `integer` | Yes | — | Index scope. Strict current-candle range containment within the previous valid observed candle. |
| `smi` | `double precision` | Yes | — | Index scope. Stochastic Momentum Index: double-smoothed close displacement from the midpoint of a rolling 14-bar high/low range. |
| `tracking_high` | `integer` | Yes | — | Index scope. High-search state after all current-bar Pine blocks execute. |
| `tracking_low` | `integer` | Yes | — | Index scope. Low-search state after all current-bar Pine blocks execute. |
| `temp_high` | `double precision` | Yes | — | Index scope. Provisional highest high in the current active SMI-above-40 tracking interval. |
| `temp_high_bar` | `integer` | Yes | — | Index scope. Zero-based source observation index of the currently tracked temporary high. |
| `temp_low` | `double precision` | Yes | — | Index scope. Provisional lowest low in the current active SMI-below-minus-40 tracking interval. |
| `temp_low_bar` | `integer` | Yes | — | Index scope. Zero-based source observation index of the currently tracked temporary low. |
| `last_swing_high` | `double precision` | Yes | — | Index scope. Latest swing-high price available after its SMI-downcross confirmation, carried forward. |
| `break_swing_high` | `integer` | Yes | — | Index scope. Integer event flag for the supplied Pine close/last-swing-high crossover. |
| `asset_type` | `text` | No | — | Index asset class, resolved from approved universe metadata. |
| `close` | `double precision` | No | — | Index scope. Daily closing price copied from the matching universe-classified price source row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_04_Technical_Indicator_atr_14_check` | Check | `CHECK (atr_14 IS NULL OR atr_14 > '-Infinity'::double precision AND atr_14 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_atr_14_check1` | Check | `CHECK (atr_14 IS NULL OR atr_14 >= 0::double precision)` |
| `Feature_04_Technical_Indicator_bb_lower_20_check` | Check | `CHECK (bb_lower_20 IS NULL OR bb_lower_20 > '-Infinity'::double precision AND bb_lower_20 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_bb_middle_20_check` | Check | `CHECK (bb_middle_20 IS NULL OR bb_middle_20 > '-Infinity'::double precision AND bb_middle_20 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_bb_upper_20_check` | Check | `CHECK (bb_upper_20 IS NULL OR bb_upper_20 > '-Infinity'::double precision AND bb_upper_20 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_calculation_version_check` | Check | `CHECK (btrim(calculation_version) <> ''::text)` |
| `Feature_04_Technical_Indicator_close_finite_check` | Check | `CHECK (close > '-Infinity'::double precision AND close < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_close_nonnegative_check` | Check | `CHECK (close >= 0::double precision)` |
| `Feature_04_Technical_Indicator_ema_12_check` | Check | `CHECK (ema_12 IS NULL OR ema_12 > '-Infinity'::double precision AND ema_12 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_ema_26_check` | Check | `CHECK (ema_26 IS NULL OR ema_26 > '-Infinity'::double precision AND ema_26 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_macd_check` | Check | `CHECK (macd IS NULL OR macd > '-Infinity'::double precision AND macd < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_macd_histogram_check` | Check | `CHECK (macd_histogram IS NULL OR macd_histogram > '-Infinity'::double precision AND macd_histogram < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_macd_signal_check` | Check | `CHECK (macd_signal IS NULL OR macd_signal > '-Infinity'::double precision AND macd_signal < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_rsi_14_check` | Check | `CHECK (rsi_14 IS NULL OR rsi_14 > '-Infinity'::double precision AND rsi_14 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_rsi_14_check1` | Check | `CHECK (rsi_14 IS NULL OR rsi_14 >= 0::double precision AND rsi_14 <= 100::double precision)` |
| `Feature_04_Technical_Indicator_sma_20_check` | Check | `CHECK (sma_20 IS NULL OR sma_20 > '-Infinity'::double precision AND sma_20 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_sma_50_check` | Check | `CHECK (sma_50 IS NULL OR sma_50 > '-Infinity'::double precision AND sma_50 < 'Infinity'::double precision)` |
| `Feature_04_Technical_Indicator_ticker_check` | Check | `CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''::text)` |
| `Feature_04_Technical_Indicator_timeframe_check` | Check | `CHECK (timeframe = 'Daily'::text)` |
| `feature04_adx_14_valid` | Check | `CHECK (adx_14 IS NULL OR adx_14 >= 0::double precision AND adx_14 <= 100::double precision)` |
| `feature04_break_swing_high_valid` | Check | `CHECK (break_swing_high IS NULL OR (break_swing_high = ANY (ARRAY[0, 1])))` |
| `feature04_ema_200_finite` | Check | `CHECK (ema_200 IS NULL OR ema_200 > '-Infinity'::double precision AND ema_200 < 'Infinity'::double precision)` |
| `feature04_ema_50_finite` | Check | `CHECK (ema_50 IS NULL OR ema_50 > '-Infinity'::double precision AND ema_50 < 'Infinity'::double precision)` |
| `feature04_inside_bar_binary` | Check | `CHECK (inside_bar IS NULL OR (inside_bar = ANY (ARRAY[0, 1])))` |
| `feature04_last_swing_high_valid` | Check | `CHECK (last_swing_high IS NULL OR last_swing_high > '-Infinity'::double precision AND last_swing_high < 'Infinity'::double precision)` |
| `feature04_smi_valid` | Check | `CHECK (smi IS NULL OR smi > '-Infinity'::double precision AND smi < 'Infinity'::double precision)` |
| `feature04_temp_high_bar_valid` | Check | `CHECK (temp_high_bar IS NULL OR temp_high_bar >= 0)` |
| `feature04_temp_high_valid` | Check | `CHECK (temp_high IS NULL OR temp_high > '-Infinity'::double precision AND temp_high < 'Infinity'::double precision)` |
| `feature04_temp_low_bar_valid` | Check | `CHECK (temp_low_bar IS NULL OR temp_low_bar >= 0)` |
| `feature04_temp_low_valid` | Check | `CHECK (temp_low IS NULL OR temp_low > '-Infinity'::double precision AND temp_low < 'Infinity'::double precision)` |
| `feature04_tracking_high_valid` | Check | `CHECK (tracking_high IS NULL OR (tracking_high = ANY (ARRAY[0, 1])))` |
| `feature04_tracking_low_valid` | Check | `CHECK (tracking_low IS NULL OR (tracking_low = ANY (ARRAY[0, 1])))` |
| `index_asset_type_only` | Check | `CHECK (asset_type = 'index'::text)` |
| `Feature_04_Technical_Indicator_INDEX_pkey` | Primary key | `PRIMARY KEY (ticker, trade_date, timeframe, asset_type)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_04_Technical_Indicator_INDEX_pkey` | `CREATE UNIQUE INDEX "Feature_04_Technical_Indicator_INDEX_pkey" ON public."Feature_04_Technical_Indicator_INDEX" USING btree (ticker, trade_date, timeframe, asset_type)` |
| `Feature_04_Technical_Indicator_INDEX_trade_date_idx` | `CREATE INDEX "Feature_04_Technical_Indicator_INDEX_trade_date_idx" ON public."Feature_04_Technical_Indicator_INDEX" USING btree (trade_date)` |

## Feature_04_Technical_Indicator_Intraday

Feature 04 per intraday bar of the IDX stocks: the technical indicators, TA-Lib candlestick codes and SMI swing state of Feature_04_Technical_Indicator computed by the same engine (features/feature04/engine.py, incremental.py) with one period = one bar of the row timeframe (5m, 15m, 1h, 4h). No IHSG. calculation_version per series in feature04_intraday_state.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Exact IDX stock ticker of the bar (never the universe index). |
| `timeframe` | `text` | No | — | Bar length of the row: 5m, 15m, 1h or 4h. |
| `bar_time` | `timestamp with time zone` | No | — | Open time of the bar (timestamptz) as TradingView gives it. |
| `session_date` | `date` | No | — | IDX trading date of the bar in Asia/Jakarta. |
| `close` | `double precision` | No | — | Per bar of the row's timeframe (one period = one bar). intraday closing price copied from the matching universe-classified price source row. |
| `sma_20` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Unweighted mean of 20 observed closes. |
| `sma_50` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Unweighted mean of 50 observed closes. |
| `ema_12` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Fast exponentially weighted close; alpha=2/13. |
| `ema_26` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Slow exponentially weighted close; alpha=2/27. |
| `rsi_14` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Wilder gain/loss oscillator on 14 consecutive close changes, scaled 0–100. |
| `macd` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Difference of the stored fast and slow EMA price baselines. |
| `macd_signal` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Nine-period EMA of valid MACD line observations. |
| `macd_histogram` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Difference between MACD line and its nine-period signal. |
| `atr_14` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Wilder average of 14 true ranges using prior observed close. |
| `bb_upper_20` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Upper 20-period Bollinger band, population standard deviation multiplier 2. |
| `bb_middle_20` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Middle 20-period Bollinger band, identical to SMA20. |
| `bb_lower_20` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Lower 20-period Bollinger band, population standard deviation multiplier 2. |
| `cdl_piercing` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib piercing pattern recognition code from historical OHLC. |
| `cdl_morning_star` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib morning star pattern recognition code from historical OHLC. |
| `cdl_morning_doji_star` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib morning doji star pattern recognition code from historical OHLC. |
| `cdl_engulfing` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib engulfing pattern recognition code from historical OHLC. |
| `cdl_3_white_soldiers` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib 3 white soldiers pattern recognition code from historical OHLC. |
| `cdl_hammer` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib hammer pattern recognition code from historical OHLC. |
| `cdl_inverted_hammer` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib inverted hammer pattern recognition code from historical OHLC. |
| `cdl_3_inside` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib 3 inside pattern recognition code from historical OHLC. |
| `cdl_3_outside` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib 3 outside pattern recognition code from historical OHLC. |
| `cdl_harami` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib harami pattern recognition code from historical OHLC. |
| `cdl_harami_cross` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib harami cross pattern recognition code from historical OHLC. |
| `cdl_dark_cloud_cover` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib dark cloud cover pattern recognition code from historical OHLC. |
| `cdl_evening_star` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib evening star pattern recognition code from historical OHLC. |
| `cdl_evening_doji_star` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib evening doji star pattern recognition code from historical OHLC. |
| `cdl_3_black_crows` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib 3 black crows pattern recognition code from historical OHLC. |
| `cdl_shooting_star` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib shooting star pattern recognition code from historical OHLC. |
| `cdl_hanging_man` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib hanging man pattern recognition code from historical OHLC. |
| `cdl_doji` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib doji pattern recognition code from historical OHLC. |
| `cdl_dragonfly_doji` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib dragonfly doji pattern recognition code from historical OHLC. |
| `cdl_gravestone_doji` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib gravestone doji pattern recognition code from historical OHLC. |
| `cdl_marubozu` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib marubozu pattern recognition code from historical OHLC. |
| `cdl_kicking` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib kicking pattern recognition code from historical OHLC. |
| `cdl_rise_fall_3_methods` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib rise fall 3 methods pattern recognition code from historical OHLC. |
| `cdl_mat_hold` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib mat hold pattern recognition code from historical OHLC. |
| `cdl_hikkake` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Native TA-Lib hikkake pattern recognition code from historical OHLC. |
| `adx_14` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Wilder average directional index measuring trend strength on a 0–100 scale. |
| `ema_50` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Fifty-observation exponentially weighted close; alpha=2/51. |
| `ema_200` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Two-hundred-observation exponentially weighted close; alpha=2/201. |
| `inside_bar` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Strict current-candle range containment within the previous valid observed candle. |
| `smi` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Stochastic Momentum Index: double-smoothed close displacement from the midpoint of a rolling 14-bar high/low range. |
| `tracking_high` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). High-search state after all current-bar Pine blocks execute. |
| `tracking_low` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Low-search state after all current-bar Pine blocks execute. |
| `temp_high` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Provisional highest high in the current active SMI-above-40 tracking interval. |
| `temp_high_bar` | `integer` | Yes | — | Per bar of the row's timeframe (one period = one bar). Zero-based source observation index of the currently tracked temporary high. |
| `temp_low` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Provisional lowest low in the current active SMI-below-minus-40 tracking interval. |
| `temp_low_bar` | `integer` | Yes | — | Per bar of the row's timeframe (one period = one bar). Zero-based source observation index of the currently tracked temporary low. |
| `last_swing_high` | `double precision` | Yes | — | Per bar of the row's timeframe (one period = one bar). Latest swing-high price available after its SMI-downcross confirmation, carried forward. |
| `break_swing_high` | `smallint` | Yes | — | Per bar of the row's timeframe (one period = one bar). Integer event flag for the supplied Pine close/last-swing-high crossover. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Time of the calculation that wrote the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_04_Technical_Indicator_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_04_Technical_Indicator_Intraday_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_04_Technical_Indicator_Intraday_pkey` | `CREATE UNIQUE INDEX "Feature_04_Technical_Indicator_Intraday_pkey" ON ONLY public."Feature_04_Technical_Indicator_Intraday" USING btree (ticker, timeframe, bar_time)` |

## Feature_04_Technical_Indicator_Intraday_15m

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `close` | `double precision` | No | — | No column description has been recorded. |
| `sma_20` | `double precision` | Yes | — | No column description has been recorded. |
| `sma_50` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_12` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_26` | `double precision` | Yes | — | No column description has been recorded. |
| `rsi_14` | `double precision` | Yes | — | No column description has been recorded. |
| `macd` | `double precision` | Yes | — | No column description has been recorded. |
| `macd_signal` | `double precision` | Yes | — | No column description has been recorded. |
| `macd_histogram` | `double precision` | Yes | — | No column description has been recorded. |
| `atr_14` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_upper_20` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_middle_20` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_lower_20` | `double precision` | Yes | — | No column description has been recorded. |
| `cdl_piercing` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_morning_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_morning_doji_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_engulfing` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_white_soldiers` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hammer` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_inverted_hammer` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_inside` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_outside` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_harami` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_harami_cross` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_dark_cloud_cover` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_evening_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_evening_doji_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_black_crows` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_shooting_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hanging_man` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_dragonfly_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_gravestone_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_marubozu` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_kicking` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_rise_fall_3_methods` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_mat_hold` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hikkake` | `smallint` | Yes | — | No column description has been recorded. |
| `adx_14` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_50` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_200` | `double precision` | Yes | — | No column description has been recorded. |
| `inside_bar` | `smallint` | Yes | — | No column description has been recorded. |
| `smi` | `double precision` | Yes | — | No column description has been recorded. |
| `tracking_high` | `smallint` | Yes | — | No column description has been recorded. |
| `tracking_low` | `smallint` | Yes | — | No column description has been recorded. |
| `temp_high` | `double precision` | Yes | — | No column description has been recorded. |
| `temp_high_bar` | `integer` | Yes | — | No column description has been recorded. |
| `temp_low` | `double precision` | Yes | — | No column description has been recorded. |
| `temp_low_bar` | `integer` | Yes | — | No column description has been recorded. |
| `last_swing_high` | `double precision` | Yes | — | No column description has been recorded. |
| `break_swing_high` | `smallint` | Yes | — | No column description has been recorded. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_04_Technical_Indicator_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_04_Technical_Indicator_Intraday_15m_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_04_Technical_Indicator_Intraday_15m_pkey` | `CREATE UNIQUE INDEX "Feature_04_Technical_Indicator_Intraday_15m_pkey" ON public."Feature_04_Technical_Indicator_Intraday_15m" USING btree (ticker, timeframe, bar_time)` |

## Feature_04_Technical_Indicator_Intraday_1h

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `close` | `double precision` | No | — | No column description has been recorded. |
| `sma_20` | `double precision` | Yes | — | No column description has been recorded. |
| `sma_50` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_12` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_26` | `double precision` | Yes | — | No column description has been recorded. |
| `rsi_14` | `double precision` | Yes | — | No column description has been recorded. |
| `macd` | `double precision` | Yes | — | No column description has been recorded. |
| `macd_signal` | `double precision` | Yes | — | No column description has been recorded. |
| `macd_histogram` | `double precision` | Yes | — | No column description has been recorded. |
| `atr_14` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_upper_20` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_middle_20` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_lower_20` | `double precision` | Yes | — | No column description has been recorded. |
| `cdl_piercing` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_morning_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_morning_doji_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_engulfing` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_white_soldiers` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hammer` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_inverted_hammer` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_inside` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_outside` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_harami` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_harami_cross` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_dark_cloud_cover` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_evening_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_evening_doji_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_black_crows` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_shooting_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hanging_man` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_dragonfly_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_gravestone_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_marubozu` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_kicking` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_rise_fall_3_methods` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_mat_hold` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hikkake` | `smallint` | Yes | — | No column description has been recorded. |
| `adx_14` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_50` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_200` | `double precision` | Yes | — | No column description has been recorded. |
| `inside_bar` | `smallint` | Yes | — | No column description has been recorded. |
| `smi` | `double precision` | Yes | — | No column description has been recorded. |
| `tracking_high` | `smallint` | Yes | — | No column description has been recorded. |
| `tracking_low` | `smallint` | Yes | — | No column description has been recorded. |
| `temp_high` | `double precision` | Yes | — | No column description has been recorded. |
| `temp_high_bar` | `integer` | Yes | — | No column description has been recorded. |
| `temp_low` | `double precision` | Yes | — | No column description has been recorded. |
| `temp_low_bar` | `integer` | Yes | — | No column description has been recorded. |
| `last_swing_high` | `double precision` | Yes | — | No column description has been recorded. |
| `break_swing_high` | `smallint` | Yes | — | No column description has been recorded. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_04_Technical_Indicator_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_04_Technical_Indicator_Intraday_1h_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_04_Technical_Indicator_Intraday_1h_pkey` | `CREATE UNIQUE INDEX "Feature_04_Technical_Indicator_Intraday_1h_pkey" ON public."Feature_04_Technical_Indicator_Intraday_1h" USING btree (ticker, timeframe, bar_time)` |

## Feature_04_Technical_Indicator_Intraday_4h

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `close` | `double precision` | No | — | No column description has been recorded. |
| `sma_20` | `double precision` | Yes | — | No column description has been recorded. |
| `sma_50` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_12` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_26` | `double precision` | Yes | — | No column description has been recorded. |
| `rsi_14` | `double precision` | Yes | — | No column description has been recorded. |
| `macd` | `double precision` | Yes | — | No column description has been recorded. |
| `macd_signal` | `double precision` | Yes | — | No column description has been recorded. |
| `macd_histogram` | `double precision` | Yes | — | No column description has been recorded. |
| `atr_14` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_upper_20` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_middle_20` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_lower_20` | `double precision` | Yes | — | No column description has been recorded. |
| `cdl_piercing` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_morning_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_morning_doji_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_engulfing` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_white_soldiers` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hammer` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_inverted_hammer` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_inside` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_outside` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_harami` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_harami_cross` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_dark_cloud_cover` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_evening_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_evening_doji_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_black_crows` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_shooting_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hanging_man` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_dragonfly_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_gravestone_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_marubozu` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_kicking` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_rise_fall_3_methods` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_mat_hold` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hikkake` | `smallint` | Yes | — | No column description has been recorded. |
| `adx_14` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_50` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_200` | `double precision` | Yes | — | No column description has been recorded. |
| `inside_bar` | `smallint` | Yes | — | No column description has been recorded. |
| `smi` | `double precision` | Yes | — | No column description has been recorded. |
| `tracking_high` | `smallint` | Yes | — | No column description has been recorded. |
| `tracking_low` | `smallint` | Yes | — | No column description has been recorded. |
| `temp_high` | `double precision` | Yes | — | No column description has been recorded. |
| `temp_high_bar` | `integer` | Yes | — | No column description has been recorded. |
| `temp_low` | `double precision` | Yes | — | No column description has been recorded. |
| `temp_low_bar` | `integer` | Yes | — | No column description has been recorded. |
| `last_swing_high` | `double precision` | Yes | — | No column description has been recorded. |
| `break_swing_high` | `smallint` | Yes | — | No column description has been recorded. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_04_Technical_Indicator_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_04_Technical_Indicator_Intraday_4h_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_04_Technical_Indicator_Intraday_4h_pkey` | `CREATE UNIQUE INDEX "Feature_04_Technical_Indicator_Intraday_4h_pkey" ON public."Feature_04_Technical_Indicator_Intraday_4h" USING btree (ticker, timeframe, bar_time)` |

## Feature_04_Technical_Indicator_Intraday_5m

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `close` | `double precision` | No | — | No column description has been recorded. |
| `sma_20` | `double precision` | Yes | — | No column description has been recorded. |
| `sma_50` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_12` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_26` | `double precision` | Yes | — | No column description has been recorded. |
| `rsi_14` | `double precision` | Yes | — | No column description has been recorded. |
| `macd` | `double precision` | Yes | — | No column description has been recorded. |
| `macd_signal` | `double precision` | Yes | — | No column description has been recorded. |
| `macd_histogram` | `double precision` | Yes | — | No column description has been recorded. |
| `atr_14` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_upper_20` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_middle_20` | `double precision` | Yes | — | No column description has been recorded. |
| `bb_lower_20` | `double precision` | Yes | — | No column description has been recorded. |
| `cdl_piercing` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_morning_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_morning_doji_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_engulfing` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_white_soldiers` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hammer` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_inverted_hammer` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_inside` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_outside` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_harami` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_harami_cross` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_dark_cloud_cover` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_evening_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_evening_doji_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_3_black_crows` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_shooting_star` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hanging_man` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_dragonfly_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_gravestone_doji` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_marubozu` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_kicking` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_rise_fall_3_methods` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_mat_hold` | `smallint` | Yes | — | No column description has been recorded. |
| `cdl_hikkake` | `smallint` | Yes | — | No column description has been recorded. |
| `adx_14` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_50` | `double precision` | Yes | — | No column description has been recorded. |
| `ema_200` | `double precision` | Yes | — | No column description has been recorded. |
| `inside_bar` | `smallint` | Yes | — | No column description has been recorded. |
| `smi` | `double precision` | Yes | — | No column description has been recorded. |
| `tracking_high` | `smallint` | Yes | — | No column description has been recorded. |
| `tracking_low` | `smallint` | Yes | — | No column description has been recorded. |
| `temp_high` | `double precision` | Yes | — | No column description has been recorded. |
| `temp_high_bar` | `integer` | Yes | — | No column description has been recorded. |
| `temp_low` | `double precision` | Yes | — | No column description has been recorded. |
| `temp_low_bar` | `integer` | Yes | — | No column description has been recorded. |
| `last_swing_high` | `double precision` | Yes | — | No column description has been recorded. |
| `break_swing_high` | `smallint` | Yes | — | No column description has been recorded. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_04_Technical_Indicator_Intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `Feature_04_Technical_Indicator_Intraday_5m_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_04_Technical_Indicator_Intraday_5m_pkey` | `CREATE UNIQUE INDEX "Feature_04_Technical_Indicator_Intraday_5m_pkey" ON public."Feature_04_Technical_Indicator_Intraday_5m" USING btree (ticker, timeframe, bar_time)` |

## Feature_05_Foreign_Domestic_Broker_Detail

Broker-level daily buy/sell value, lots and frequency by investor type and board; the only source of Feature 06.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Exchange trading date of the source row. |
| `ticker` | `text` | No | — | Source Symbol, including warrants and rights. |
| `broker` | `text` | No | — | Two-character broker code. |
| `market_board` | `text` | No | — | Source board: Regular, Nego or Tunai. |
| `investor_type` | `text` | No | — | Source investor identity: Foreign or Domestic, not broker domicile. |
| `buy_value` | `numeric` | No | — | Gross buy value. |
| `sell_value` | `numeric` | No | — | Gross sell value. |
| `net_value` | `numeric` | No | — | Net buy value; positive is net buying, negative net selling. |
| `buy_lots` | `numeric` | No | — | Lots bought (1 lot = 100 shares; odd lots as fractions). |
| `sell_lots` | `numeric` | No | — | Lots sold (1 lot = 100 shares; odd lots as fractions). |
| `net_lots` | `numeric` | No | — | Net lots; positive is net buying. |
| `buy_freq` | `bigint` | Yes | — | Number of buy transactions. |
| `sell_freq` | `bigint` | Yes | — | Number of sell transactions. |
| `source_balance_gap` | `boolean` | No | — | Internal: total buy value over all brokers differs from total sell value for this date, ticker and board in the source (ERRORS M157). |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Statement timestamp when the row was written. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `feature_05_foreign_domestic_broker_detail_buy_freq_check` | Check | `CHECK (buy_freq IS NULL OR buy_freq >= 0)` |
| `feature_05_foreign_domestic_broker_detail_buy_lots_check` | Check | `CHECK (buy_lots >= 0::numeric)` |
| `feature_05_foreign_domestic_broker_detail_buy_value_check` | Check | `CHECK (buy_value >= 0::numeric)` |
| `feature_05_foreign_domestic_broker_detail_investor_type_check` | Check | `CHECK (investor_type = ANY (ARRAY['Foreign'::text, 'Domestic'::text]))` |
| `feature_05_foreign_domestic_broker_detail_market_board_check` | Check | `CHECK (market_board = ANY (ARRAY['Regular'::text, 'Nego'::text, 'Tunai'::text]))` |
| `feature_05_foreign_domestic_broker_detail_sell_freq_check` | Check | `CHECK (sell_freq IS NULL OR sell_freq >= 0)` |
| `feature_05_foreign_domestic_broker_detail_sell_lots_check` | Check | `CHECK (sell_lots >= 0::numeric)` |
| `feature_05_foreign_domestic_broker_detail_sell_value_check` | Check | `CHECK (sell_value >= 0::numeric)` |
| `feature_05_net_lots_check` | Check | `CHECK (net_lots = (buy_lots - sell_lots))` |
| `feature_05_net_value_check` | Check | `CHECK (net_value = (buy_value - sell_value))` |
| `feature_05_foreign_domestic_broker_detail_pkey` | Primary key | `PRIMARY KEY (ticker, trade_date, broker, investor_type, market_board)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx` | `CREATE INDEX "Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx" ON public."Feature_05_Foreign_Domestic_Broker_Detail" USING btree (trade_date, ticker) INCLUDE (broker, investor_type, market_board, buy_value, sell_value, buy_lots, sell_lots, buy_freq, sell_freq) WHERE (market_board <> 'Regular'::text)` |
| `Feature_05_Foreign_Domestic_Broker_Detail_trade_date_idx` | `CREATE INDEX "Feature_05_Foreign_Domestic_Broker_Detail_trade_date_idx" ON public."Feature_05_Foreign_Domestic_Broker_Detail" USING btree (trade_date)` |
| `feature_05_foreign_domestic_broker_detail_pkey` | `CREATE UNIQUE INDEX feature_05_foreign_domestic_broker_detail_pkey ON public."Feature_05_Foreign_Domestic_Broker_Detail" USING btree (ticker, trade_date, broker, investor_type, market_board)` |

## Feature_05_Foreign_Domestic_Broker_Detail_INDEX

Dedicated index output. Broker-level daily buy/sell value, lots and frequency by investor type and board; the only source of Feature 06. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Index scope. Exchange trading date of the source row. |
| `ticker` | `text` | No | — | Entity code of Feature_Index_Entity: IHSG, an IDX index or IDX-IC sector index, or a KONGLO group (G + group name); its member symbols are not copied into it, and rows of different tickers overlap and are never added together. |
| `broker` | `text` | No | — | Index scope. Two-character broker code. |
| `market_board` | `text` | No | — | Index scope. Source board: Regular, Nego or Tunai. |
| `investor_type` | `text` | No | — | Index scope. Source investor identity: Foreign or Domestic, not broker domicile. |
| `buy_value` | `numeric` | No | — | Index scope. Gross buy value. |
| `sell_value` | `numeric` | No | — | Index scope. Gross sell value. |
| `net_value` | `numeric` | No | — | Index scope. Net buy value; positive is net buying, negative net selling. |
| `buy_lots` | `numeric` | No | — | Index scope. Lots bought (1 lot = 100 shares; odd lots as fractions). |
| `sell_lots` | `numeric` | No | — | Index scope. Lots sold (1 lot = 100 shares; odd lots as fractions). |
| `net_lots` | `numeric` | No | — | Index scope. Net lots; positive is net buying. |
| `buy_freq` | `bigint` | Yes | — | Index scope. Number of buy transactions. |
| `sell_freq` | `bigint` | Yes | — | Index scope. Number of sell transactions. |
| `source_balance_gap` | `boolean` | No | — | True when any contributing source symbol has a buy/sell value imbalance; opposite symbol gaps cannot cancel this flag. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Index scope. Statement timestamp when the row was written. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `feature_05_foreign_domestic_broker_detail_buy_freq_check` | Check | `CHECK (buy_freq IS NULL OR buy_freq >= 0)` |
| `feature_05_foreign_domestic_broker_detail_buy_lots_check` | Check | `CHECK (buy_lots >= 0::numeric)` |
| `feature_05_foreign_domestic_broker_detail_buy_value_check` | Check | `CHECK (buy_value >= 0::numeric)` |
| `feature_05_foreign_domestic_broker_detail_investor_type_check` | Check | `CHECK (investor_type = ANY (ARRAY['Foreign'::text, 'Domestic'::text]))` |
| `feature_05_foreign_domestic_broker_detail_market_board_check` | Check | `CHECK (market_board = ANY (ARRAY['Regular'::text, 'Nego'::text, 'Tunai'::text]))` |
| `feature_05_foreign_domestic_broker_detail_sell_freq_check` | Check | `CHECK (sell_freq IS NULL OR sell_freq >= 0)` |
| `feature_05_foreign_domestic_broker_detail_sell_lots_check` | Check | `CHECK (sell_lots >= 0::numeric)` |
| `feature_05_foreign_domestic_broker_detail_sell_value_check` | Check | `CHECK (sell_value >= 0::numeric)` |
| `feature_05_net_lots_check` | Check | `CHECK (net_lots = (buy_lots - sell_lots))` |
| `feature_05_net_value_check` | Check | `CHECK (net_value = (buy_value - sell_value))` |
| `Feature_05_Foreign_Domestic_Broker_Detail_INDEX_pkey` | Primary key | `PRIMARY KEY (ticker, trade_date, broker, investor_type, market_board)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_05_Foreign_Domestic_Broker_Detail_INDEX_pkey` | `CREATE UNIQUE INDEX "Feature_05_Foreign_Domestic_Broker_Detail_INDEX_pkey" ON public."Feature_05_Foreign_Domestic_Broker_Detail_INDEX" USING btree (ticker, trade_date, broker, investor_type, market_board)` |
| `Feature_05_Foreign_Domestic_Broker_Detail_INDEX_trade_date_idx` | `CREATE INDEX "Feature_05_Foreign_Domestic_Broker_Detail_INDEX_trade_date_idx" ON public."Feature_05_Foreign_Domestic_Broker_Detail_INDEX" USING btree (trade_date)` |

## Feature_06_Foreign_Domestic

Stock-level foreign/domestic flow, persistence, z-scores and percentiles, strength and frequency analytics per ticker, board and date.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Trading date on which this board of the ticker traded. |
| `ticker` | `text` | No | — | Source symbol (Feature 05 ticker). |
| `market_board` | `text` | No | — | Source board: Regular, Nego or Tunai; no ALL board (user decision). |
| `foreign_buy_1d` | `numeric` | No | — | Foreign buy value for the ticker, date and board. |
| `foreign_sell_1d` | `numeric` | No | — | Foreign sell value for the ticker, date and board. |
| `foreign_net_1d` | `numeric` | No | — | Foreign net value; positive is net buying for the ticker, date and board. |
| `domestic_buy_1d` | `numeric` | No | — | Domestic buy value for the ticker, date and board. |
| `domestic_sell_1d` | `numeric` | No | — | Domestic sell value for the ticker, date and board. |
| `domestic_net_1d` | `numeric` | No | — | Domestic net value; positive is net buying for the ticker, date and board. |
| `foreign_cumulative_net` | `numeric` | No | — | Running total of foreign net value since the ticker's first session on this board's history. |
| `domestic_cumulative_net` | `numeric` | No | — | Running total of domestic net value since the ticker's first session on this board's history. |
| `foreign_net_5d` | `numeric` | Yes | — | Foreign net value over the last 5 sessions. |
| `foreign_net_10d` | `numeric` | Yes | — | Foreign net value over the last 10 sessions. |
| `foreign_net_20d` | `numeric` | Yes | — | Foreign net value over the last 20 sessions. |
| `foreign_net_40d` | `numeric` | Yes | — | Foreign net value over the last 40 sessions. |
| `foreign_net_60d` | `numeric` | Yes | — | Foreign net value over the last 60 sessions. |
| `domestic_net_5d` | `numeric` | Yes | — | Domestic net value over the last 5 sessions. |
| `domestic_net_10d` | `numeric` | Yes | — | Domestic net value over the last 10 sessions. |
| `domestic_net_20d` | `numeric` | Yes | — | Domestic net value over the last 20 sessions. |
| `domestic_net_60d` | `numeric` | Yes | — | Domestic net value over the last 60 sessions. |
| `foreign_net_turnover_ratio_1d` | `double precision` | Yes | — | Foreign net value as a share of total traded value (buy side). |
| `foreign_net_turnover_ratio_5d` | `double precision` | Yes | — | Foreign net value over 5 sessions as a share of 5-session traded value. |
| `foreign_net_turnover_ratio_20d` | `double precision` | Yes | — | Foreign net value over 20 sessions as a share of 20-session traded value. |
| `foreign_buy_share_1d` | `double precision` | Yes | — | Foreign buying as a share of traded value. |
| `foreign_sell_share_1d` | `double precision` | Yes | — | Foreign selling as a share of traded value. |
| `foreign_buy_days_5d` | `smallint` | Yes | — | Sessions with foreign net buying in the last 5 sessions. |
| `foreign_buy_days_10d` | `smallint` | Yes | — | Sessions with foreign net buying in the last 10 sessions. |
| `foreign_buy_days_20d` | `smallint` | Yes | — | Sessions with foreign net buying in the last 20 sessions. |
| `foreign_buy_days_40d` | `smallint` | Yes | — | Sessions with foreign net buying in the last 40 sessions. |
| `foreign_sell_days_5d` | `smallint` | Yes | — | Sessions with foreign net selling in the last 5 sessions. |
| `foreign_sell_days_10d` | `smallint` | Yes | — | Sessions with foreign net selling in the last 10 sessions. |
| `foreign_sell_days_20d` | `smallint` | Yes | — | Sessions with foreign net selling in the last 20 sessions. |
| `foreign_sell_days_40d` | `smallint` | Yes | — | Sessions with foreign net selling in the last 40 sessions. |
| `foreign_net_zscore_5d_base252d` | `double precision` | Yes | — | Z-score of today's 5-session foreign net against its previous 252 values. |
| `foreign_net_zscore_10d_base252d` | `double precision` | Yes | — | Z-score of today's 10-session foreign net against its previous 252 values. |
| `foreign_net_zscore_20d_base252d` | `double precision` | Yes | — | Z-score of today's 20-session foreign net against its previous 252 values. |
| `foreign_net_zscore_40d_base252d` | `double precision` | Yes | — | Z-score of today's 40-session foreign net against its previous 252 values. |
| `foreign_net_zscore_60d_base252d` | `double precision` | Yes | — | Z-score of today's 60-session foreign net against its previous 252 values. |
| `foreign_net_percentile_5d_base252d` | `double precision` | Yes | — | Midrank percentile of today's 5-session foreign net among its previous 252 values. |
| `foreign_net_percentile_10d_base252d` | `double precision` | Yes | — | Midrank percentile of today's 10-session foreign net among its previous 252 values. |
| `foreign_net_percentile_20d_base252d` | `double precision` | Yes | — | Midrank percentile of today's 20-session foreign net among its previous 252 values. |
| `foreign_net_percentile_40d_base252d` | `double precision` | Yes | — | Midrank percentile of today's 40-session foreign net among its previous 252 values. |
| `foreign_net_percentile_60d_base252d` | `double precision` | Yes | — | Midrank percentile of today's 60-session foreign net among its previous 252 values. |
| `foreign_net_zscore_5d_base60d` | `double precision` | Yes | — | Z-score of today's 5-session foreign net against its previous 60 values. |
| `foreign_net_zscore_10d_base60d` | `double precision` | Yes | — | Z-score of today's 10-session foreign net against its previous 60 values. |
| `foreign_net_zscore_20d_base60d` | `double precision` | Yes | — | Z-score of today's 20-session foreign net against its previous 60 values. |
| `foreign_net_percentile_5d_base60d` | `double precision` | Yes | — | Midrank percentile of today's 5-session foreign net among its previous 60 values. |
| `foreign_net_percentile_10d_base60d` | `double precision` | Yes | — | Midrank percentile of today's 10-session foreign net among its previous 60 values. |
| `foreign_net_percentile_20d_base60d` | `double precision` | Yes | — | Midrank percentile of today's 20-session foreign net among its previous 60 values. |
| `foreign_flow_vs_prev_20d` | `numeric` | Yes | — | Foreign net of the last 20 sessions minus the 20 sessions before them. |
| `foreign_flow_vs_prev_40d` | `numeric` | Yes | — | Foreign net of the last 40 sessions minus the 40 sessions before them. |
| `foreign_strength_20d` | `double precision` | Yes | — | Direction consistency of daily foreign net ratios over 20 sessions. |
| `foreign_strength_50d` | `double precision` | Yes | — | Direction consistency of daily foreign net ratios over 50 sessions. |
| `foreign_strength_momentum_5d` | `double precision` | Yes | — | Change of foreign_strength_20d over 5 sessions. |
| `foreign_buy_freq_1d` | `bigint` | Yes | — | Foreign buy transactions. |
| `foreign_sell_freq_1d` | `bigint` | Yes | — | Foreign sell transactions. |
| `domestic_buy_freq_1d` | `bigint` | Yes | — | Domestic buy transactions. |
| `domestic_sell_freq_1d` | `bigint` | Yes | — | Domestic sell transactions. |
| `foreign_freq_imbalance_1d` | `double precision` | Yes | — | Foreign buy versus sell transaction imbalance. |
| `foreign_freq_imbalance_20d` | `double precision` | Yes | — | Foreign transaction imbalance over 20 sessions. |
| `foreign_buy_freq_share_1d` | `double precision` | Yes | — | Foreign share of buy transactions. |
| `foreign_sell_freq_share_1d` | `double precision` | Yes | — | Foreign share of sell transactions. |
| `foreign_avg_buy_value_per_freq_1d` | `double precision` | Yes | — | Average foreign buy value per transaction (ticket size). |
| `foreign_avg_sell_value_per_freq_1d` | `double precision` | Yes | — | Average foreign sell value per transaction. |
| `foreign_buy_sell_ticket_ratio_1d` | `double precision` | Yes | — | Foreign average buy ticket divided by average sell ticket. |
| `foreign_avg_buy_lots_per_freq_1d` | `double precision` | Yes | — | Average foreign lots per buy transaction. |
| `foreign_avg_sell_lots_per_freq_1d` | `double precision` | Yes | — | Average foreign lots per sell transaction. |
| `domestic_freq_imbalance_1d` | `double precision` | Yes | — | Domestic buy versus sell transaction imbalance. |
| `domestic_freq_imbalance_20d` | `double precision` | Yes | — | Domestic transaction imbalance over 20 sessions. |
| `domestic_buy_freq_share_1d` | `double precision` | Yes | — | Domestic share of buy transactions. |
| `domestic_sell_freq_share_1d` | `double precision` | Yes | — | Domestic share of sell transactions. |
| `domestic_avg_buy_value_per_freq_1d` | `double precision` | Yes | — | Average domestic buy value per transaction (ticket size). |
| `domestic_avg_sell_value_per_freq_1d` | `double precision` | Yes | — | Average domestic sell value per transaction. |
| `domestic_buy_sell_ticket_ratio_1d` | `double precision` | Yes | — | Domestic average buy ticket divided by average sell ticket. |
| `domestic_avg_buy_lots_per_freq_1d` | `double precision` | Yes | — | Average domestic lots per buy transaction. |
| `domestic_avg_sell_lots_per_freq_1d` | `double precision` | Yes | — | Average domestic lots per sell transaction. |
| `domestic_buy_freq_share_change_5d_vs_prev20d` | `double precision` | Yes | — | Change of the domestic share of buy transactions: last 5 sessions versus the 20 before. |
| `foreign_buy_freq_share_change_5d_vs_prev20d` | `double precision` | Yes | — | Change of the foreign share of buy transactions: last 5 sessions versus the 20 before. |
| `domestic_buy_value_per_freq_change_5d_vs_prev20d` | `double precision` | Yes | — | Percent change of the domestic average buy value per transaction: last 5 sessions versus the 20 before. |
| `foreign_buy_value_per_freq_change_5d_vs_prev20d` | `double precision` | Yes | — | Percent change of the foreign average buy value per transaction: last 5 sessions versus the 20 before. |
| `domestic_sell_freq_share_change_5d_vs_prev20d` | `double precision` | Yes | — | Change of the domestic share of sell transactions: last 5 sessions versus the 20 before. |
| `foreign_sell_freq_share_change_5d_vs_prev20d` | `double precision` | Yes | — | Change of the foreign share of sell transactions: last 5 sessions versus the 20 before. |
| `domestic_sell_value_per_freq_change_5d_vs_prev20d` | `double precision` | Yes | — | Percent change of the domestic average sell value per transaction: last 5 sessions versus the 20 before. |
| `foreign_sell_value_per_freq_change_5d_vs_prev20d` | `double precision` | Yes | — | Percent change of the foreign average sell value per transaction: last 5 sessions versus the 20 before. |
| `foreign_value_freq_sign_mismatch_1d` | `boolean` | Yes | — | Foreign net value and foreign net transaction count point in different directions. |
| `source_balance_gap` | `boolean` | No | — | Internal: Feature 05 marks this date, ticker and board as a source gap (ERRORS M157). |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Statement timestamp when the row was written. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `feature_06_foreign_domestic_market_board_check` | Check | `CHECK (market_board = ANY (ARRAY['Regular'::text, 'Nego'::text, 'Tunai'::text]))` |
| `feature_06_foreign_domestic_pkey` | Primary key | `PRIMARY KEY (ticker, market_board, trade_date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_06_Foreign_Domestic_date_board_idx` | `CREATE INDEX "Feature_06_Foreign_Domestic_date_board_idx" ON public."Feature_06_Foreign_Domestic" USING btree (trade_date, market_board)` |
| `feature_06_foreign_domestic_pkey` | `CREATE UNIQUE INDEX feature_06_foreign_domestic_pkey ON public."Feature_06_Foreign_Domestic" USING btree (ticker, market_board, trade_date)` |

## Feature_06_Foreign_Domestic_INDEX

Dedicated index output. Stock-level foreign/domestic flow, persistence, z-scores and percentiles, strength and frequency analytics per ticker, board and date. One ticker per entity of Feature_Index_Entity: IHSG sums every declared source symbol (including warrants/rights); an index, sector or group sums its member stocks by date. Not an official historical constituent basket; rows of different tickers overlap.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Index scope. Trading date on which this board of the ticker traded. |
| `ticker` | `text` | No | — | Entity code of Feature_Index_Entity: IHSG, an IDX index or IDX-IC sector index, or a KONGLO group (G + group name); its member symbols are not copied into it, and rows of different tickers overlap and are never added together. |
| `market_board` | `text` | No | — | Index scope. Source board: Regular, Nego or Tunai; no ALL board (user decision). |
| `foreign_buy_1d` | `numeric` | No | — | Index scope. Foreign buy value for the ticker, date and board. |
| `foreign_sell_1d` | `numeric` | No | — | Index scope. Foreign sell value for the ticker, date and board. |
| `foreign_net_1d` | `numeric` | No | — | Index scope. Foreign net value; positive is net buying for the ticker, date and board. |
| `domestic_buy_1d` | `numeric` | No | — | Index scope. Domestic buy value for the ticker, date and board. |
| `domestic_sell_1d` | `numeric` | No | — | Index scope. Domestic sell value for the ticker, date and board. |
| `domestic_net_1d` | `numeric` | No | — | Index scope. Domestic net value; positive is net buying for the ticker, date and board. |
| `foreign_cumulative_net` | `numeric` | No | — | Running total of aggregate foreign net value from the first available broker-source session, including historical symbols absent on the output date. |
| `domestic_cumulative_net` | `numeric` | No | — | Running total of aggregate domestic net value from the first available broker-source session, including historical symbols absent on the output date. |
| `foreign_net_5d` | `numeric` | Yes | — | Index scope. Foreign net value over the last 5 sessions. |
| `foreign_net_10d` | `numeric` | Yes | — | Index scope. Foreign net value over the last 10 sessions. |
| `foreign_net_20d` | `numeric` | Yes | — | Index scope. Foreign net value over the last 20 sessions. |
| `foreign_net_40d` | `numeric` | Yes | — | Index scope. Foreign net value over the last 40 sessions. |
| `foreign_net_60d` | `numeric` | Yes | — | Index scope. Foreign net value over the last 60 sessions. |
| `domestic_net_5d` | `numeric` | Yes | — | Index scope. Domestic net value over the last 5 sessions. |
| `domestic_net_10d` | `numeric` | Yes | — | Index scope. Domestic net value over the last 10 sessions. |
| `domestic_net_20d` | `numeric` | Yes | — | Index scope. Domestic net value over the last 20 sessions. |
| `domestic_net_60d` | `numeric` | Yes | — | Index scope. Domestic net value over the last 60 sessions. |
| `foreign_net_turnover_ratio_1d` | `double precision` | Yes | — | Index scope. Foreign net value as a share of total traded value (buy side). |
| `foreign_net_turnover_ratio_5d` | `double precision` | Yes | — | Index scope. Foreign net value over 5 sessions as a share of 5-session traded value. |
| `foreign_net_turnover_ratio_20d` | `double precision` | Yes | — | Index scope. Foreign net value over 20 sessions as a share of 20-session traded value. |
| `foreign_buy_share_1d` | `double precision` | Yes | — | Index scope. Foreign buying as a share of traded value. |
| `foreign_sell_share_1d` | `double precision` | Yes | — | Index scope. Foreign selling as a share of traded value. |
| `foreign_buy_days_5d` | `smallint` | Yes | — | Index scope. Sessions with foreign net buying in the last 5 sessions. |
| `foreign_buy_days_10d` | `smallint` | Yes | — | Index scope. Sessions with foreign net buying in the last 10 sessions. |
| `foreign_buy_days_20d` | `smallint` | Yes | — | Index scope. Sessions with foreign net buying in the last 20 sessions. |
| `foreign_buy_days_40d` | `smallint` | Yes | — | Index scope. Sessions with foreign net buying in the last 40 sessions. |
| `foreign_sell_days_5d` | `smallint` | Yes | — | Index scope. Sessions with foreign net selling in the last 5 sessions. |
| `foreign_sell_days_10d` | `smallint` | Yes | — | Index scope. Sessions with foreign net selling in the last 10 sessions. |
| `foreign_sell_days_20d` | `smallint` | Yes | — | Index scope. Sessions with foreign net selling in the last 20 sessions. |
| `foreign_sell_days_40d` | `smallint` | Yes | — | Index scope. Sessions with foreign net selling in the last 40 sessions. |
| `foreign_net_zscore_5d_base252d` | `double precision` | Yes | — | Index scope. Z-score of today's 5-session foreign net against its previous 252 values. |
| `foreign_net_zscore_10d_base252d` | `double precision` | Yes | — | Index scope. Z-score of today's 10-session foreign net against its previous 252 values. |
| `foreign_net_zscore_20d_base252d` | `double precision` | Yes | — | Index scope. Z-score of today's 20-session foreign net against its previous 252 values. |
| `foreign_net_zscore_40d_base252d` | `double precision` | Yes | — | Index scope. Z-score of today's 40-session foreign net against its previous 252 values. |
| `foreign_net_zscore_60d_base252d` | `double precision` | Yes | — | Index scope. Z-score of today's 60-session foreign net against its previous 252 values. |
| `foreign_net_percentile_5d_base252d` | `double precision` | Yes | — | Index scope. Midrank percentile of today's 5-session foreign net among its previous 252 values. |
| `foreign_net_percentile_10d_base252d` | `double precision` | Yes | — | Index scope. Midrank percentile of today's 10-session foreign net among its previous 252 values. |
| `foreign_net_percentile_20d_base252d` | `double precision` | Yes | — | Index scope. Midrank percentile of today's 20-session foreign net among its previous 252 values. |
| `foreign_net_percentile_40d_base252d` | `double precision` | Yes | — | Index scope. Midrank percentile of today's 40-session foreign net among its previous 252 values. |
| `foreign_net_percentile_60d_base252d` | `double precision` | Yes | — | Index scope. Midrank percentile of today's 60-session foreign net among its previous 252 values. |
| `foreign_net_zscore_5d_base60d` | `double precision` | Yes | — | Index scope. Z-score of today's 5-session foreign net against its previous 60 values. |
| `foreign_net_zscore_10d_base60d` | `double precision` | Yes | — | Index scope. Z-score of today's 10-session foreign net against its previous 60 values. |
| `foreign_net_zscore_20d_base60d` | `double precision` | Yes | — | Index scope. Z-score of today's 20-session foreign net against its previous 60 values. |
| `foreign_net_percentile_5d_base60d` | `double precision` | Yes | — | Index scope. Midrank percentile of today's 5-session foreign net among its previous 60 values. |
| `foreign_net_percentile_10d_base60d` | `double precision` | Yes | — | Index scope. Midrank percentile of today's 10-session foreign net among its previous 60 values. |
| `foreign_net_percentile_20d_base60d` | `double precision` | Yes | — | Index scope. Midrank percentile of today's 20-session foreign net among its previous 60 values. |
| `foreign_flow_vs_prev_20d` | `numeric` | Yes | — | Index scope. Foreign net of the last 20 sessions minus the 20 sessions before them. |
| `foreign_flow_vs_prev_40d` | `numeric` | Yes | — | Index scope. Foreign net of the last 40 sessions minus the 40 sessions before them. |
| `foreign_strength_20d` | `double precision` | Yes | — | Index scope. Direction consistency of daily foreign net ratios over 20 sessions. |
| `foreign_strength_50d` | `double precision` | Yes | — | Index scope. Direction consistency of daily foreign net ratios over 50 sessions. |
| `foreign_strength_momentum_5d` | `double precision` | Yes | — | Index scope. Change of foreign_strength_20d over 5 sessions. |
| `foreign_buy_freq_1d` | `bigint` | Yes | — | Index scope. Foreign buy transactions. |
| `foreign_sell_freq_1d` | `bigint` | Yes | — | Index scope. Foreign sell transactions. |
| `domestic_buy_freq_1d` | `bigint` | Yes | — | Index scope. Domestic buy transactions. |
| `domestic_sell_freq_1d` | `bigint` | Yes | — | Index scope. Domestic sell transactions. |
| `foreign_freq_imbalance_1d` | `double precision` | Yes | — | Index scope. Foreign buy versus sell transaction imbalance. |
| `foreign_freq_imbalance_20d` | `double precision` | Yes | — | Index scope. Foreign transaction imbalance over 20 sessions. |
| `foreign_buy_freq_share_1d` | `double precision` | Yes | — | Index scope. Foreign share of buy transactions. |
| `foreign_sell_freq_share_1d` | `double precision` | Yes | — | Index scope. Foreign share of sell transactions. |
| `foreign_avg_buy_value_per_freq_1d` | `double precision` | Yes | — | Index scope. Average foreign buy value per transaction (ticket size). |
| `foreign_avg_sell_value_per_freq_1d` | `double precision` | Yes | — | Index scope. Average foreign sell value per transaction. |
| `foreign_buy_sell_ticket_ratio_1d` | `double precision` | Yes | — | Index scope. Foreign average buy ticket divided by average sell ticket. |
| `foreign_avg_buy_lots_per_freq_1d` | `double precision` | Yes | — | Index scope. Average foreign lots per buy transaction. |
| `foreign_avg_sell_lots_per_freq_1d` | `double precision` | Yes | — | Index scope. Average foreign lots per sell transaction. |
| `domestic_freq_imbalance_1d` | `double precision` | Yes | — | Index scope. Domestic buy versus sell transaction imbalance. |
| `domestic_freq_imbalance_20d` | `double precision` | Yes | — | Index scope. Domestic transaction imbalance over 20 sessions. |
| `domestic_buy_freq_share_1d` | `double precision` | Yes | — | Index scope. Domestic share of buy transactions. |
| `domestic_sell_freq_share_1d` | `double precision` | Yes | — | Index scope. Domestic share of sell transactions. |
| `domestic_avg_buy_value_per_freq_1d` | `double precision` | Yes | — | Index scope. Average domestic buy value per transaction (ticket size). |
| `domestic_avg_sell_value_per_freq_1d` | `double precision` | Yes | — | Index scope. Average domestic sell value per transaction. |
| `domestic_buy_sell_ticket_ratio_1d` | `double precision` | Yes | — | Index scope. Domestic average buy ticket divided by average sell ticket. |
| `domestic_avg_buy_lots_per_freq_1d` | `double precision` | Yes | — | Index scope. Average domestic lots per buy transaction. |
| `domestic_avg_sell_lots_per_freq_1d` | `double precision` | Yes | — | Index scope. Average domestic lots per sell transaction. |
| `domestic_buy_freq_share_change_5d_vs_prev20d` | `double precision` | Yes | — | Index scope. Change of the domestic share of buy transactions: last 5 sessions versus the 20 before. |
| `foreign_buy_freq_share_change_5d_vs_prev20d` | `double precision` | Yes | — | Index scope. Change of the foreign share of buy transactions: last 5 sessions versus the 20 before. |
| `domestic_buy_value_per_freq_change_5d_vs_prev20d` | `double precision` | Yes | — | Index scope. Percent change of the domestic average buy value per transaction: last 5 sessions versus the 20 before. |
| `foreign_buy_value_per_freq_change_5d_vs_prev20d` | `double precision` | Yes | — | Index scope. Percent change of the foreign average buy value per transaction: last 5 sessions versus the 20 before. |
| `domestic_sell_freq_share_change_5d_vs_prev20d` | `double precision` | Yes | — | Index scope. Change of the domestic share of sell transactions: last 5 sessions versus the 20 before. |
| `foreign_sell_freq_share_change_5d_vs_prev20d` | `double precision` | Yes | — | Index scope. Change of the foreign share of sell transactions: last 5 sessions versus the 20 before. |
| `domestic_sell_value_per_freq_change_5d_vs_prev20d` | `double precision` | Yes | — | Index scope. Percent change of the domestic average sell value per transaction: last 5 sessions versus the 20 before. |
| `foreign_sell_value_per_freq_change_5d_vs_prev20d` | `double precision` | Yes | — | Index scope. Percent change of the foreign average sell value per transaction: last 5 sessions versus the 20 before. |
| `foreign_value_freq_sign_mismatch_1d` | `boolean` | Yes | — | Index scope. Foreign net value and foreign net transaction count point in different directions. |
| `source_balance_gap` | `boolean` | No | — | Index scope. Internal: Feature 05 marks this date, ticker and board as a source gap (ERRORS M157). |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Index scope. Statement timestamp when the row was written. |
| `frequency_source_rows` | `bigint` | No | `0` | Count of contributing raw broker source rows. |
| `buy_freq_known_rows` | `bigint` | No | `0` | Contributing source rows with known buy frequency; not the number of buy trades. |
| `sell_freq_known_rows` | `bigint` | No | `0` | Contributing source rows with known sell frequency; not the number of sell trades. |
| `buy_freq_missing_rows` | `bigint` | No | `0` | Contributing source rows whose buy frequency is unknown. |
| `sell_freq_missing_rows` | `bigint` | No | `0` | Contributing source rows whose sell frequency is unknown. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `feature_06_foreign_domestic_market_board_check` | Check | `CHECK (market_board = ANY (ARRAY['Regular'::text, 'Nego'::text, 'Tunai'::text]))` |
| `index_frequency_coverage_check` | Check | `CHECK (frequency_source_rows >= 0 AND buy_freq_known_rows >= 0 AND sell_freq_known_rows >= 0 AND buy_freq_missing_rows >= 0 AND sell_freq_missing_rows >= 0 AND (buy_freq_known_rows + buy_freq_missing_rows) = frequency_source_rows AND (sell_freq_known_rows + sell_freq_missing_rows) = frequency_source_rows)` |
| `Feature_06_Foreign_Domestic_INDEX_pkey` | Primary key | `PRIMARY KEY (ticker, market_board, trade_date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_06_Foreign_Domestic_INDEX_pkey` | `CREATE UNIQUE INDEX "Feature_06_Foreign_Domestic_INDEX_pkey" ON public."Feature_06_Foreign_Domestic_INDEX" USING btree (ticker, market_board, trade_date)` |
| `Feature_06_Foreign_Domestic_INDEX_trade_date_market_board_idx` | `CREATE INDEX "Feature_06_Foreign_Domestic_INDEX_trade_date_market_board_idx" ON public."Feature_06_Foreign_Domestic_INDEX" USING btree (trade_date, market_board)` |

## Feature_07_Radar_Filter

The Radar's filters: board column, English name, question, reading warning and sort key, per rule version.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `rule_version` | `text` | No | — | Rule version. |
| `filter_id` | `text` | No | — | Filter id (S6-delta is stored as three: S6D_RATIO, S6D_RANK, S6D_BOTH). |
| `position` | `smallint` | No | — | Order on the board. |
| `column_id` | `text` | No | — | Board column the filter belongs to (S6D_* share S6D). |
| `column_label` | `text` | No | — | Column heading. |
| `variant_label` | `text` | Yes | — | S6-delta variant: Ratio, Rank, Both. |
| `is_default_variant` | `boolean` | No | `true` | The variant a column shows first. |
| `name` | `text` | No | — | Filter name (English, the page's wording). |
| `question` | `text` | No | — | What the filter asks (shown on the page). |
| `warning` | `text` | No | — | How to read it: the filter's reading warning. |
| `sort_label` | `text` | No | — | Name of the sort key. |
| `own_levels` | `boolean` | No | `false` | true for S8 (Strong/Watch instead of Loose/Standard/Strict). |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_07_Radar_Filter_pkey` | Primary key | `PRIMARY KEY (rule_version, filter_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_07_Radar_Filter_pkey` | `CREATE UNIQUE INDEX "Feature_07_Radar_Filter_pkey" ON public."Feature_07_Radar_Filter" USING btree (rule_version, filter_id)` |

## Feature_07_Radar_Gate

Per result date, the G2 universe size and the Broad/Liquid cut-offs of 5-session Regular buying.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Result date. |
| `universe_n` | `integer` | No | — | G2 universe size of the date. |
| `broad_cut` | `numeric` | Yes | — | G3 Broad cut-off: median of total_buy_5d over the G2 universe. |
| `liquid_cut` | `numeric` | Yes | — | G3 Liquid cut-off: P80 of total_buy_5d over the G2 universe. |
| `broad_n` | `integer` | No | — | Stocks in Broad. |
| `liquid_n` | `integer` | No | — | Stocks in Liquid. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | When refresh_feature_07_day wrote the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_07_Radar_Gate_pkey` | Primary key | `PRIMARY KEY (trade_date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_07_Radar_Gate_pkey` | `CREATE UNIQUE INDEX "Feature_07_Radar_Gate_pkey" ON public."Feature_07_Radar_Gate" USING btree (trade_date)` |

## Feature_07_Radar_Measure

Radar measures per universe ticker and Regular session: the 5-session foreign flow, its changes and own-year ranks, broker-class flow, broker concentration, the one-day spike, and the date's universe, gates and cross-stock ranks (SCREENER_LIBRARY.md filters S1, S2, S3, S6, S6-delta, S7, S8).

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Exchange trading date of a Regular session of the ticker. |
| `ticker` | `text` | No | — | Stock code (IDX_Stock_Universe tickers are the Radar's universe). |
| `s5_from` | `date` | Yes | — | First date of the ticker's own 5-session window ending on trade_date. |
| `foreign_net_1d` | `numeric` | No | — | Regular foreign net buy value of the day (N); positive is net buying. |
| `total_buy_1d` | `numeric` | No | — | Regular buy value of all investors on the day (TBV). |
| `total_buy_5d` | `numeric` | Yes | — | G3 liquidity measure: Regular buy value of all investors over the ticker's 5 sessions. |
| `foreign_net_5d` | `numeric` | Yes | — | Regular foreign net buy value over 5 sessions; positive is net buying. |
| `foreign_ratio_5d` | `double precision` | Yes | — | S6 V1: foreign net as a percent of all Regular buying over 5 sessions (equals Feature 06 foreign_net_turnover_ratio_5d of the Regular row). |
| `buy_days_5d` | `smallint` | Yes | — | S1 persistence: sessions with a positive foreign net among the 5. |
| `foreign_net_5d_pct252` | `double precision` | Yes | — | S1: rank of foreign_net_5d in the ticker's own year. |
| `foreign_net_5d_z252` | `double precision` | Yes | — | S1 Strict: z-score of foreign_net_5d against the 252 previous values (sample standard deviation, as Feature 06). |
| `foreign_ratio_5d_pct252` | `double precision` | Yes | — | S6 V2: rank of foreign_ratio_5d in the ticker's own year; sessions without a ratio are skipped (A1). |
| `foreign_ratio_5d_prev` | `double precision` | Yes | — | The 5-session ratio five sessions before: the previous, non-overlapping block. |
| `foreign_ratio_5d_change` | `double precision` | Yes | — | S2 and S6-delta V1: change of the 5-session ratio against the previous block, in percentage points. |
| `foreign_ratio_5d_pct252_prev` | `double precision` | Yes | — | foreign_ratio_5d_pct252 five sessions before. |
| `foreign_ratio_5d_pct252_change` | `double precision` | Yes | — | S6-delta V2: change of the own-year rank against five sessions before, in points. |
| `foreign_net_5d_max_day` | `numeric` | Yes | — | Largest one-day foreign net in the 5 sessions (one-day block note, D6). |
| `foreign_net_5d_max_date` | `date` | Yes | — | Date of foreign_net_5d_max_day (the latest one on a tie). |
| `inst_net_5d` | `numeric` | Yes | — | S7: net buy value of institution-class brokers over 5 sessions. |
| `retail_net_5d` | `numeric` | Yes | — | S7: net buy value of retail-class brokers over 5 sessions. |
| `fl34_5d` | `double precision` | Yes | — | S7 FL34 over 5 sessions: institution net minus retail net as a percent of all broker buying. |
| `fl34_5d_prev` | `double precision` | Yes | — | fl34_5d five sessions before (previous block). |
| `inst_share_5d` | `double precision` | Yes | — | S7 D: institution net as a percent of all broker buying over 5 sessions. |
| `inst_buy_days_5d` | `smallint` | Yes | — | Sessions with a positive institution net among the 5. |
| `adv20_prev` | `numeric` | Yes | — | S8 ADV20: mean total_buy_1d of the 20 sessions before the day (the day excluded). |
| `foreign_ratio_1d` | `double precision` | Yes | — | S8 U1: foreign net of the day as a percent of the day's buying. |
| `net_vs_adv20` | `double precision` | Yes | — | S8 U3 (x): foreign net of the day as a percent of ADV20. |
| `rz_foreign_ratio_1d` | `double precision` | Yes | — | S8 trigger: robust z of foreign_ratio_1d against the ticker's 252 previous sessions. |
| `rz_net_vs_adv20` | `double precision` | Yes | — | S8 trigger: robust z of net_vs_adv20 against the ticker's 252 previous sessions. |
| `net_1d_pct252` | `double precision` | Yes | — | S8 guard 2: rank of foreign_net_1d in the ticker's own 252 previous sessions. |
| `g2_eligible` | `boolean` | Yes | — | G2: universe stock with at least 5 Regular sessions in the last 16 market dates and a full 5-session window. |
| `gate_broad` | `boolean` | Yes | — | G3 Broad: in G2 and total_buy_5d at or above the date's median (top 50%). |
| `gate_liquid` | `boolean` | Yes | — | G3 Liquid: in G2 and total_buy_5d at or above the date's P80 (top 20%). |
| `s2_rank_broad` | `double precision` | Yes | — | S2: rank of foreign_ratio_5d_change among Broad stocks with a positive foreign_net_5d. |
| `s2_rank_liquid` | `double precision` | Yes | — | S2: the same rank among Liquid stocks. |
| `s3_net_buyers` | `smallint` | Yes | — | S3 k: brokers with a positive net over the ticker's 5 sessions (Regular, investor types summed). |
| `s3_cr3` | `double precision` | Yes | — | S3 CR3: share of the three largest net buyers in all net buying. |
| `s3_cr3_excess` | `double precision` | Yes | — | S3 concentration: CR3 above an even split. |
| `s3_intensity` | `double precision` | Yes | — | S3 intensity: net buying of the net buyers as a share of all broker gross buying. |
| `s3_group_broad` | `smallint` | Yes | — | S3 group of k among Broad stocks with k >= 10 (0 to 4; quintile edges of k, a value of k never split). |
| `s3_group_rank_broad` | `double precision` | Yes | — | S3 B: rank of s3_cr3_excess inside its k group (Broad). |
| `s3_intensity_rank_broad` | `double precision` | Yes | — | S3 C: rank of s3_intensity among Broad stocks with k >= 10. |
| `s3_group_liquid` | `smallint` | Yes | — | S3 group of k among Liquid stocks with k >= 10. |
| `s3_group_rank_liquid` | `double precision` | Yes | — | S3 B: rank of s3_cr3_excess inside its k group (Liquid). |
| `s3_intensity_rank_liquid` | `double precision` | Yes | — | S3 C: rank of s3_intensity among Liquid stocks with k >= 10. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | When refresh_feature_07 wrote the row (the date's cross-section columns are written later by refresh_feature_07_day). |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `feature_07_radar_measure_pkey` | Primary key | `PRIMARY KEY (ticker, trade_date)` |

### Indexes

| Name | Definition |
|---|---|
| `feature_07_radar_measure_date_idx` | `CREATE INDEX feature_07_radar_measure_date_idx ON public."Feature_07_Radar_Measure" USING btree (trade_date)` |
| `feature_07_radar_measure_pkey` | `CREATE UNIQUE INDEX feature_07_radar_measure_pkey ON public."Feature_07_Radar_Measure" USING btree (ticker, trade_date)` |

## Feature_07_Radar_Result

Per result date, filter, level and gate: the stocks that pass (hit), miss one condition (near) or no longer pass (left), with the met conditions, run of days, sort value and outlier note.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Result date. |
| `filter_id` | `text` | No | — | Filter: S1, S2, S3, S6, S6D_RATIO, S6D_RANK, S6D_BOTH, S7, S8. |
| `level` | `text` | No | — | Threshold level: loose, standard, strict (S8: standard only, its own levels). |
| `gate` | `text` | No | — | Liquidity gate: broad or liquid. |
| `ticker` | `text` | No | — | Stock code. |
| `status` | `text` | No | — | hit: every condition met (S8: A and B); near: every condition but one met and not a hit the date before; left: a hit on the previous result date that is not one now. |
| `met` | `smallint` | Yes | — | Conditions met as a bitmask: 1 = A, 2 = B, 4 = C, 8 = D. |
| `cond_n` | `smallint` | No | — | Number of conditions of the filter. |
| `run_day` | `integer` | Yes | — | Hits: consecutive result dates the stock has been a hit in this filter, level and gate. |
| `left_reason` | `text` | Yes | — | Left: the first condition no longer met (A-D), 'gate' (outside the gate) or 'no_data' (no Regular session). |
| `strong` | `boolean` | Yes | — | S8 hits: true = Strong (all three checks), false = Watch. |
| `sort_value` | `double precision` | Yes | — | The filter's sort key (RADAR_PAGE_SPEC.md section 5, D3): S1 z, S2 and S6D_RATIO and S6D_BOTH ratio change, S3 mean of the two ranks, S6 ratio, S6D_RANK rank change, S7 FL34, S8 the larger robust z. |
| `flag` | `text` | Yes | — | Outlier note (D6): a one-day block (one day >= 80% of a positive 5-session foreign net, on S1, S2, S6 and S6-delta) and a corporate action inside the stock's 5 sessions. |
| `rule_version` | `text` | No | — | Version of the rules that produced the row. |
| `calculated_at` | `timestamp with time zone` | No | `statement_timestamp()` | When refresh_feature_07_day wrote the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_07_Radar_Result_gate_check` | Check | `CHECK (gate = ANY (ARRAY['broad'::text, 'liquid'::text]))` |
| `Feature_07_Radar_Result_status_check` | Check | `CHECK (status = ANY (ARRAY['hit'::text, 'near'::text, 'left'::text]))` |
| `Feature_07_Radar_Result_pkey` | Primary key | `PRIMARY KEY (trade_date, filter_id, level, gate, ticker)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_07_Radar_Result_pkey` | `CREATE UNIQUE INDEX "Feature_07_Radar_Result_pkey" ON public."Feature_07_Radar_Result" USING btree (trade_date, filter_id, level, gate, ticker)` |

## Feature_07_Radar_Rule

Every condition of every Radar filter with its threshold per level and its English label; the only place a threshold lives.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `rule_version` | `text` | No | — | Rule version. |
| `filter_id` | `text` | No | — | Filter id. |
| `cond_key` | `text` | No | — | Condition A, B, C or D. |
| `level` | `text` | No | — | loose, standard or strict (S8: standard only). |
| `label` | `text` | No | — | Condition text shown on the page, with the level's threshold. |
| `threshold` | `double precision` | Yes | — | The condition's threshold at the level. |
| `threshold2` | `double precision` | Yes | — | Second threshold (S1 Strict z; S6D_BOTH rank change). |
| `status` | `text` | No | `'decided'::text` | decided, or provisional (S6-delta D thresholds until R4 of EXEC-RADAR, option C). |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_07_Radar_Rule_cond_key_check` | Check | `CHECK (cond_key = ANY (ARRAY['A'::text, 'B'::text, 'C'::text, 'D'::text]))` |
| `Feature_07_Radar_Rule_level_check` | Check | `CHECK (level = ANY (ARRAY['loose'::text, 'standard'::text, 'strict'::text]))` |
| `Feature_07_Radar_Rule_status_check` | Check | `CHECK (status = ANY (ARRAY['decided'::text, 'provisional'::text]))` |
| `Feature_07_Radar_Rule_rule_version_filter_id_fkey` | Foreign key | `FOREIGN KEY (rule_version, filter_id) REFERENCES "Feature_07_Radar_Filter"(rule_version, filter_id)` |
| `Feature_07_Radar_Rule_pkey` | Primary key | `PRIMARY KEY (rule_version, filter_id, cond_key, level)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_07_Radar_Rule_pkey` | `CREATE UNIQUE INDEX "Feature_07_Radar_Rule_pkey" ON public."Feature_07_Radar_Rule" USING btree (rule_version, filter_id, cond_key, level)` |

## Feature_08_Group_Daily

Sector Analysis group aggregates per market date: for the market (IHSG, every common stock), the 11 IDX sectors and the IDX-IC industries, the members with a final daily close, the stocks above their EMA50 and EMA200 (Feature 04), advancers, unchanged and decliners, the sum of the members' weights (market capitalisation since 2026-12-15: feature_08_weight = stock_market_cap, every date recomputed), the weighted daily return and a chain-linked index level (first date 100). Sector breadth, industry index, EMA50 EMA200 breadth history.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `date` | `date` | No | — | Market date: a date with a final daily close of the MARKET entity (IHSG). |
| `group_kind` | `text` | No | — | MARKET (every common stock), SECTOR (an IDX sector) or INDUSTRY (an IDX-IC industry). |
| `group_name` | `text` | No | — | The group: the market ticker (IHSG) for MARKET, the IDX_Stock_Universe Sector value for SECTOR, the Industry value for INDUSTRY. |
| `sector` | `text` | Yes | — | The sector of the group: the sector itself for SECTOR, the industry's sector for INDUSTRY. |
| `members` | `integer` | No | — | Common stocks of the group (current classification) with a final daily close on the date. |
| `n_ema50` | `integer` | No | — | Members with a Feature 04 Daily row whose ema_50 is not NULL on the date (the breadth denominator). |
| `above_ema50` | `integer` | No | — | Of n_ema50, the stocks whose Feature 04 close is above ema_50. |
| `n_ema200` | `integer` | No | — | Members with a Feature 04 Daily row whose ema_200 is not NULL on the date. |
| `above_ema200` | `integer` | No | — | Of n_ema200, the stocks whose Feature 04 close is above ema_200. |
| `adv_1d` | `integer` | No | — | Members whose close is above their own previous final close. |
| `unch_1d` | `integer` | No | — | Members whose close equals their own previous final close. |
| `dec_1d` | `integer` | No | — | Members whose close is below their own previous final close. |
| `weight_basis` | `text` | Yes | — | The weight basis of feature_08_weight on the date: market_cap (market capitalisation, stock_market_cap) on every date (every date from 2021-01-25 was recomputed on it on 2026-12-15). |
| `weight_sum` | `double precision` | Yes | — | Sum of the members' weights on the date (feature_08_weight; for market_cap the members' market capitalisation in IDR). |
| `ret_1d_w` | `double precision` | Yes | — | Weighted daily return in percent: sum of previous-date weight x (close / previous close - 1) over the members with both closes and a weight, divided by the sum of those weights, x 100. |
| `index_level` | `double precision` | Yes | — | Chain-linked group index: 100 on the group's first date, then the last level x (1 + ret_1d_w / 100). |
| `calculation_version` | `text` | No | — | Version of the refresh formula (v1). |
| `calculated_at` | `timestamp with time zone` | No | `clock_timestamp()` | When refresh_feature_08_day wrote the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_08_Group_Daily_counts_check` | Check | `CHECK (members >= 0 AND n_ema50 >= 0 AND n_ema200 >= 0 AND above_ema50 >= 0 AND above_ema50 <= n_ema50 AND above_ema200 >= 0 AND above_ema200 <= n_ema200 AND adv_1d >= 0 AND unch_1d >= 0 AND dec_1d >= 0 AND (adv_1d + unch_1d + dec_1d) <= members)` |
| `Feature_08_Group_Daily_kind_check` | Check | `CHECK (group_kind = ANY (ARRAY['MARKET'::text, 'SECTOR'::text, 'INDUSTRY'::text]))` |
| `Feature_08_Group_Daily_name_check` | Check | `CHECK (btrim(group_name) <> ''::text)` |
| `Feature_08_Group_Daily_sector_check` | Check | `CHECK (group_kind = 'MARKET'::text AND sector IS NULL OR group_kind = 'SECTOR'::text AND sector = group_name OR group_kind = 'INDUSTRY'::text AND sector IS NOT NULL)` |
| `Feature_08_Group_Daily_values_check` | Check | `CHECK ((ret_1d_w IS NULL OR ret_1d_w >= '-100'::integer::double precision) AND (index_level IS NULL OR index_level >= 0::double precision))` |
| `Feature_08_Group_Daily_version_check` | Check | `CHECK (btrim(calculation_version) <> ''::text)` |
| `Feature_08_Group_Daily_weight_check` | Check | `CHECK (weight_sum IS NULL OR weight_sum >= 0::double precision AND weight_basis IS NOT NULL)` |
| `Feature_08_Group_Daily_pkey` | Primary key | `PRIMARY KEY (date, group_kind, group_name)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_08_Group_Daily_pkey` | `CREATE UNIQUE INDEX "Feature_08_Group_Daily_pkey" ON public."Feature_08_Group_Daily" USING btree (date, group_kind, group_name)` |

## Feature_09_Broker_Basis

Broker P&L broker basis: per corporate action of a stock (split, reverse split, bonus share, rights issue, stock dividend) from 2025-01-02 to the broker date, the decision of terminal-publisher's broker_basis whether the published prices carry the action while the broker lots do not (terms, with the lot factor), or both are on one basis (same), or it is not decided yet (pending) or cannot be (unresolved). When the broker lots of a split, reverse split or bonus share change basis on a session before its ex date (a broker range downloaded again after the action), that session has a terms row of its own with the action's factor (a broker step row) and the action's row reads same.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Stock code of the corporate action. |
| `ex_date` | `date` | No | — | Ex date of the action (its annotation date when the source has no ex date: unresolved); on a broker step row, the session on which the stock's broker lots change basis (the first on the new basis), before the action's ex date. |
| `event_type` | `text` | No | — | Action type: STOCK_SPLIT, REVERSE_SPLIT, BONUS_SHARE, RIGHT_ISSUE or STOCK_DIVIDEND. |
| `factor` | `double precision` | No | — | Lot factor of a terms action: broker lots of every session before ex_date are multiplied by it and broker prices divided by it (value unchanged); 1 for every other status. |
| `status` | `text` | No | — | terms (the prices carry the action, the broker lots do not), same (one basis), pending (its 21-day window after ex is not complete), unresolved (neither can be told). |
| `decided` | `date` | Yes | — | Date the decision holds from: the action's ex date + 21 days (a broker step row: its action's, not its own ex_date + 21). |
| `written_at` | `timestamp with time zone` | No | `clock_timestamp()` | When refresh_feature_09 wrote the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_09_Broker_Basis_decided_check` | Check | `CHECK ((status = 'pending'::text) = (decided IS NULL) AND (decided IS NULL OR decided >= ex_date))` |
| `Feature_09_Broker_Basis_factor_check` | Check | `CHECK (factor > 0::double precision AND factor < 'Infinity'::double precision AND (status = 'terms'::text OR factor = 1::double precision))` |
| `Feature_09_Broker_Basis_status_check` | Check | `CHECK (status = ANY (ARRAY['terms'::text, 'same'::text, 'pending'::text, 'unresolved'::text]))` |
| `Feature_09_Broker_Basis_text_check` | Check | `CHECK (ticker ~ '^[A-Z0-9]{1,12}$'::text AND btrim(event_type) <> ''::text)` |
| `Feature_09_Broker_Basis_pkey` | Primary key | `PRIMARY KEY (ticker, ex_date, event_type)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_09_Broker_Basis_pkey` | `CREATE UNIQUE INDEX "Feature_09_Broker_Basis_pkey" ON public."Feature_09_Broker_Basis" USING btree (ticker, ex_date, event_type)` |

## Feature_09_Broker_Position

Broker P&L per broker-side: for every common stock, broker and investor type (domestic or foreign client) and each preset period (20D, 1M, 3M, 6M, YTD) ending on the newest broker date, the inventory walk from 0 lots on the period's first session over the Regular board: lots held, average cost, buys, sells, potential realized and unrealized P&L at the close, rupiah traded on down and up days, status underwater or in profit, dominant behaviour (add or sell on dip or rally) and the net value per traded session. Broker holdings, broker average cost, broker profit and loss, trapped brokers.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `as_of` | `date` | No | — | Newest broker date: the last session of every period of the row. |
| `period_key` | `text` | No | — | Preset period: 20D (20 sessions), 1M (21), 3M (63), 6M (126) or YTD (the sessions of the as-of year). |
| `period_start` | `date` | No | — | First session of the period, where every broker-side starts from 0 lots (UD116). |
| `ticker` | `text` | No | — | Common stock code (IDX_Stock_Universe Security Type stock). |
| `broker` | `text` | No | — | Broker code. |
| `investor_type` | `text` | No | — | D for domestic clients, F for foreign clients of the broker. |
| `inv_lots` | `double precision` | No | — | Lots held at the end of the period: net buys add, net sells take away down to 0 (a sell beyond the lots held moves nothing past them). |
| `avg_cost` | `double precision` | No | — | Average cost of the lots held, Rp per share; 0 when inv_lots is 0. |
| `buy_lots` | `double precision` | No | — | Lots bought on net over the net-buy sessions of the period. |
| `buy_value` | `double precision` | No | — | Rupiah of the net buys: sum of n x px x 100 over the net-buy sessions. |
| `sell_lots` | `double precision` | No | — | Lots sold on net over the net-sell sessions of the period (also beyond the lots held). |
| `sell_value` | `double precision` | No | — | Rupiah of the net sells: sum of -n x px x 100 over the net-sell sessions. |
| `realized_value` | `double precision` | No | — | Potential realized P&L: over the net sells, min(lots sold, lots held) x (px - avg_cost) x 100. |
| `dip_buy` | `double precision` | No | — | Rupiah bought on net on down days (close below the previous close). |
| `dip_sell` | `double precision` | No | — | Rupiah sold on net on down days. |
| `rally_buy` | `double precision` | No | — | Rupiah bought on net on up days (close at or above the previous close). |
| `rally_sell` | `double precision` | No | — | Rupiah sold on net on up days. |
| `net_value` | `double precision` | No | — | Net rupiah over the period: sum of n x px x 100 (buy_value - sell_value); positive is net buying. |
| `last_close` | `double precision` | No | — | The stock's latest final daily close on or before as_of. |
| `status` | `text` | No | — | uw (holds lots, last close below its average cost), pf (holds lots, close at or above cost) or flat (holds nothing). |
| `behaviour` | `text` | No | — | dipadd, dipsell, rallyadd or rallysell: the largest of dip_buy, dip_sell, rally_buy, rally_sell (ties in that order). |
| `unrealized_value` | `double precision` | No | — | Potential unrealized P&L at the close: inv_lots x 100 x (last_close - avg_cost); 0 when flat. |
| `day_index` | `ARRAY` | No | — | Positions in the period (0 = period_start) of the sessions the side traded on net, ascending. |
| `day_net_value` | `ARRAY` | No | — | n x px x 100 of each session of day_index (same order). |
| `calculated_at` | `timestamp with time zone` | No | — | When refresh_feature_09 wrote the row (one value per refresh). |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_09_Broker_Position_behaviour_check` | Check | `CHECK (behaviour = ANY (ARRAY['dipadd'::text, 'dipsell'::text, 'rallyadd'::text, 'rallysell'::text]))` |
| `Feature_09_Broker_Position_days_check` | Check | `CHECK (cardinality(day_index) = cardinality(day_net_value) AND cardinality(day_index) > 0)` |
| `Feature_09_Broker_Position_lots_check` | Check | `CHECK (inv_lots >= 0::double precision AND avg_cost >= 0::double precision AND buy_lots >= 0::double precision AND sell_lots >= 0::double precision AND buy_value >= 0::double precision AND sell_value >= 0::double precision AND (buy_lots > 0::double precision OR sell_lots > 0::double precision) AND (inv_lots > 0::double precision OR avg_cost = 0::double precision) AND last_close >= 0::double precision)` |
| `Feature_09_Broker_Position_period_check` | Check | `CHECK ((period_key = ANY (ARRAY['20D'::text, '1M'::text, '3M'::text, '6M'::text, 'YTD'::text])) AND period_start <= as_of)` |
| `Feature_09_Broker_Position_side_check` | Check | `CHECK ((investor_type = ANY (ARRAY['D'::text, 'F'::text])) AND btrim(broker) <> ''::text)` |
| `Feature_09_Broker_Position_status_check` | Check | `CHECK ((status = ANY (ARRAY['uw'::text, 'pf'::text, 'flat'::text])) AND (status = 'flat'::text) = (inv_lots = 0::double precision))` |
| `Feature_09_Broker_Position_pkey` | Primary key | `PRIMARY KEY (as_of, period_key, ticker, broker, investor_type)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_09_Broker_Position_pkey` | `CREATE UNIQUE INDEX "Feature_09_Broker_Position_pkey" ON public."Feature_09_Broker_Position" USING btree (as_of, period_key, ticker, broker, investor_type)` |

## Feature_09_Broker_Series

Broker P&L per stock and preset period ending on the newest broker date: the last close, the price change over the period, the traded value (Regular board broker buy value) and per session the daily return and traded value, the stock-level inputs of the Broker P&L figures.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `as_of` | `date` | No | — | Newest broker date (the last session of the period). |
| `period_key` | `text` | No | — | Preset period: 20D, 1M, 3M, 6M or YTD. |
| `period_start` | `date` | No | — | First session of the period (index 0 of the arrays). |
| `ticker` | `text` | No | — | Common stock code with Position rows in the period. |
| `sessions` | `integer` | No | — | Number of sessions of the period (the length of both arrays). |
| `last_close` | `double precision` | No | — | The stock's latest final daily close on or before as_of. |
| `price_change` | `double precision` | Yes | — | last_close / the latest final close on or before the broker date before the period - 1. |
| `traded_value` | `double precision` | No | — | Rupiah traded in the period on the Regular board: the sum of every broker row's buy value. |
| `daily_return` | `ARRAY` | No | — | Per session of the period: close / the stock's previous final close - 1. |
| `daily_traded_value` | `ARRAY` | No | — | Per session of the period: the Regular board broker buy value of the stock (0 without trades). |
| `calculated_at` | `timestamp with time zone` | No | — | When refresh_feature_09 wrote the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_09_Broker_Series_days_check` | Check | `CHECK (sessions > 0 AND cardinality(daily_return) = sessions AND cardinality(daily_traded_value) = sessions AND traded_value >= 0::double precision AND last_close >= 0::double precision)` |
| `Feature_09_Broker_Series_period_check` | Check | `CHECK ((period_key = ANY (ARRAY['20D'::text, '1M'::text, '3M'::text, '6M'::text, 'YTD'::text])) AND period_start <= as_of)` |
| `Feature_09_Broker_Series_pkey` | Primary key | `PRIMARY KEY (as_of, period_key, ticker)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_09_Broker_Series_pkey` | `CREATE UNIQUE INDEX "Feature_09_Broker_Series_pkey" ON public."Feature_09_Broker_Series" USING btree (as_of, period_key, ticker)` |

## Feature_09_Broker_Stock

Broker P&L per stock, preset period and default filter (investor all, domestic or foreign; show all, underwater or in profit) on the newest broker date: the brokers underwater and in profit, their loss, gain and cost, potential realized and unrealized P&L, nearest underwater cost, domestic and foreign split, lots held and their cost, group net lots and value, traded value, up share, Corr. (daily return against net value over traded value) and the price change.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `as_of` | `date` | No | — | Newest broker date. |
| `period_key` | `text` | No | — | Preset period: 20D, 1M, 3M, 6M or YTD. |
| `period_start` | `date` | No | — | First session of the period. |
| `ticker` | `text` | No | — | Common stock code. |
| `investor_key` | `text` | No | — | Investor filter: all, D (domestic clients) or F (foreign clients). |
| `show_key` | `text` | No | — | Show filter: all, uw (underwater sides) or pf (in-profit sides). |
| `sides` | `integer` | No | — | Broker-sides of the stock under the investor key (any status). |
| `n_uw` | `integer` | No | — | Broker-sides underwater (holding, close below their cost). |
| `n_pf` | `integer` | No | — | Broker-sides in profit (holding, close at or above their cost). |
| `uw_loss` | `double precision` | No | — | Underwater loss: the sum of unrealized_value of the underwater sides (zero or negative). |
| `uw_cost` | `double precision` | No | — | Cost of the underwater lots: the sum of inv_lots x 100 x avg_cost of the underwater sides. |
| `pf_gain` | `double precision` | No | — | Paper gain: the sum of unrealized_value of the in-profit sides (zero or positive). |
| `pf_cost` | `double precision` | No | — | Cost of the in-profit lots: the sum of inv_lots x 100 x avg_cost of the in-profit sides. |
| `realized` | `double precision` | No | — | Potential realized P&L of the sides of the show key. |
| `nearest_cost` | `double precision` | Yes | — | The lowest average cost among the underwater sides. |
| `loss_d` | `double precision` | No | — | Underwater loss of the domestic sides. |
| `loss_f` | `double precision` | No | — | Underwater loss of the foreign sides. |
| `gain_d` | `double precision` | No | — | Paper gain of the domestic sides. |
| `gain_f` | `double precision` | No | — | Paper gain of the foreign sides. |
| `held_lots` | `double precision` | No | — | Lots held by the holding sides of the show key. |
| `held_cost` | `double precision` | No | — | Cost basis of those lots in lots x Rp per share (the prototype's hCost): the sum of inv_lots x avg_cost. |
| `unrealized` | `double precision` | No | — | Potential unrealized P&L of the holding sides of the show key. |
| `group_net_lots` | `double precision` | No | — | Net lots of the sides of the show key: the sum of buy_lots - sell_lots. |
| `net_value` | `double precision` | No | — | Net rupiah of the sides of the show key: the sum of their net_value. |
| `traded_value` | `double precision` | No | — | The stock's traded value over the period (Feature_09_Broker_Series.traded_value). |
| `up_share` | `double precision` | Yes | — | Share of the period's sessions on which the group (sides of the show key) bought on net, by at least 1 rupiah. |
| `corr` | `double precision` | Yes | — | Pearson correlation of the daily return with the group's daily net value / traded value, over the sessions with traded value and a return. |
| `price_change` | `double precision` | Yes | — | The stock's price change over the period (Series.price_change). |
| `last_close` | `double precision` | No | — | The stock's latest final close on or before as_of (Series.last_close). |
| `calculated_at` | `timestamp with time zone` | No | — | When refresh_feature_09 wrote the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_09_Broker_Stock_counts_check` | Check | `CHECK (sides > 0 AND n_uw >= 0 AND n_pf >= 0 AND (n_uw + n_pf) <= sides AND uw_loss <= 0::double precision AND pf_gain >= 0::double precision AND uw_cost >= 0::double precision AND pf_cost >= 0::double precision AND held_lots >= 0::double precision AND held_cost >= 0::double precision AND traded_value >= 0::double precision AND (nearest_cost IS NULL) = (n_uw = 0) AND (up_share IS NULL OR up_share >= 0::double precision AND up_share <= 1::double precision) AND (corr IS NULL OR corr >= '-1.000001'::numeric::double precision AND corr <= 1.000001::double precision))` |
| `Feature_09_Broker_Stock_keys_check` | Check | `CHECK ((period_key = ANY (ARRAY['20D'::text, '1M'::text, '3M'::text, '6M'::text, 'YTD'::text])) AND (investor_key = ANY (ARRAY['all'::text, 'D'::text, 'F'::text])) AND (show_key = ANY (ARRAY['all'::text, 'uw'::text, 'pf'::text])) AND period_start <= as_of)` |
| `Feature_09_Broker_Stock_pkey` | Primary key | `PRIMARY KEY (as_of, period_key, ticker, investor_key, show_key)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_09_Broker_Stock_pkey` | `CREATE UNIQUE INDEX "Feature_09_Broker_Stock_pkey" ON public."Feature_09_Broker_Stock" USING btree (as_of, period_key, ticker, investor_key, show_key)` |

## Feature_Calculation_Log

Completed attempt and retry history for Feature 01 calculation work.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `id` | `bigint` | No | — | Unique completed-attempt record identifier. |
| `feature_table` | `text` | No | — | Target Feature table of the attempted work item. |
| `ticker` | `text` | No | — | Ticker of the attempted work item. |
| `price_date` | `date` | No | — | Source trading date of the attempted work item. |
| `source_ingestion_time` | `timestamp with time zone` | No | — | Source version captured by this worker attempt. |
| `attempt_no` | `integer` | No | — | Monotonic attempt number for this queue key. |
| `result` | `text` | No | — | Attempt outcome: SUCCESS, FAILED, or SUPERSEDED by newer source data. |
| `started_at` | `timestamp with time zone` | No | — | Time the worker attempt began. |
| `finished_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Time the worker attempt finished. |
| `rows_refreshed` | `integer` | Yes | — | Number of Feature rows refreshed, if measured by the worker. |
| `detail` | `text` | Yes | — | Concise outcome or error detail without credentials. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_Calculation_Log_attempt_check` | Check | `CHECK (attempt_no > 0)` |
| `Feature_Calculation_Log_result_check` | Check | `CHECK (result = ANY (ARRAY['SUCCESS'::text, 'FAILED'::text, 'SUPERSEDED'::text]))` |
| `Feature_Calculation_Log_rows_check` | Check | `CHECK (rows_refreshed IS NULL OR rows_refreshed >= 0)` |
| `Feature_Calculation_Log_time_check` | Check | `CHECK (finished_at >= started_at)` |
| `Feature_Calculation_Log_queue_fkey` | Foreign key | `FOREIGN KEY (feature_table, ticker, price_date) REFERENCES "Feature_Calculation_Queue"(feature_table, ticker, price_date)` |
| `Feature_Calculation_Log_pkey` | Primary key | `PRIMARY KEY (id)` |
| `Feature_Calculation_Log_attempt_key` | Unique | `UNIQUE (feature_table, ticker, price_date, attempt_no)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_Calculation_Log_attempt_key` | `CREATE UNIQUE INDEX "Feature_Calculation_Log_attempt_key" ON public."Feature_Calculation_Log" USING btree (feature_table, ticker, price_date, attempt_no)` |
| `Feature_Calculation_Log_pkey` | `CREATE UNIQUE INDEX "Feature_Calculation_Log_pkey" ON public."Feature_Calculation_Log" USING btree (id)` |
| `Feature_Calculation_Log_ticker_time_idx` | `CREATE INDEX "Feature_Calculation_Log_ticker_time_idx" ON public."Feature_Calculation_Log" USING btree (feature_table, ticker, started_at DESC)` |

## Feature_Calculation_Queue

Durable pending and completed Feature 01 calculation work per changed source candle.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `feature_table` | `text` | No | `'Feature_01_Stock_Daily'::text` | Target Feature table; currently restricted to Feature_01_Stock_Daily. |
| `ticker` | `text` | No | — | Ticker of the changed source candle. |
| `price_date` | `date` | No | — | Trading date of the changed source candle. |
| `source_ingestion_time` | `timestamp with time zone` | No | — | Source candle ingestion timestamp captured when the work item is enqueued. |
| `source_execution_id` | `text` | Yes | — | Optional source price-run execution identifier. |
| `status` | `text` | No | `'PENDING'::text` | Work state: PENDING, PROCESSING, DONE, or FAILED. |
| `attempt_count` | `integer` | No | `0` | Number of worker claims made for this queue key. |
| `next_attempt_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Earliest time when a pending or failed item may be claimed. |
| `claimed_at` | `timestamp with time zone` | Yes | — | Time the active worker claim began. |
| `claim_token` | `uuid` | Yes | — | Unique token of the active worker claim. |
| `claim_expires_at` | `timestamp with time zone` | Yes | — | Lease expiry of the active worker claim. |
| `last_error` | `text` | Yes | — | Concise error from the most recent failed attempt. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Time this queue key was first created. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Time the queue row was last changed by the writer or worker. |
| `completed_at` | `timestamp with time zone` | Yes | — | Time the current source version completed Feature calculation. |
| `source_attempt_count` | `integer` | No | `0` | Worker claims for the current price ingestion version; resets on source re-ingestion while attempt_count remains lifetime-monotonic. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_Calculation_Queue_attempt_check` | Check | `CHECK (attempt_count >= 0)` |
| `Feature_Calculation_Queue_claim_check` | Check | `CHECK ((status = 'PROCESSING'::text) = (claimed_at IS NOT NULL AND claim_token IS NOT NULL AND claim_expires_at IS NOT NULL))` |
| `Feature_Calculation_Queue_completion_check` | Check | `CHECK ((status = 'DONE'::text) = (completed_at IS NOT NULL))` |
| `Feature_Calculation_Queue_feature_check` | Check | `CHECK (feature_table = 'Feature_01_Stock_Daily'::text)` |
| `Feature_Calculation_Queue_source_attempt_check` | Check | `CHECK (source_attempt_count >= 0 AND source_attempt_count <= attempt_count)` |
| `Feature_Calculation_Queue_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'DONE'::text, 'FAILED'::text]))` |
| `Feature_Calculation_Queue_timestamps_check` | Check | `CHECK (updated_at >= created_at)` |
| `Feature_Calculation_Queue_price_fkey` | Foreign key | `FOREIGN KEY (ticker, price_date) REFERENCES "Price_Stock_Indonesia_IDX"(ticker, date)` |
| `Feature_Calculation_Queue_pkey` | Primary key | `PRIMARY KEY (feature_table, ticker, price_date)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_Calculation_Queue_lease_idx` | `CREATE INDEX "Feature_Calculation_Queue_lease_idx" ON public."Feature_Calculation_Queue" USING btree (claim_expires_at) WHERE (status = 'PROCESSING'::text)` |
| `Feature_Calculation_Queue_pkey` | `CREATE UNIQUE INDEX "Feature_Calculation_Queue_pkey" ON public."Feature_Calculation_Queue" USING btree (feature_table, ticker, price_date)` |
| `Feature_Calculation_Queue_ready_idx` | `CREATE INDEX "Feature_Calculation_Queue_ready_idx" ON public."Feature_Calculation_Queue" USING btree (next_attempt_at, created_at) WHERE (status = ANY (ARRAY['PENDING'::text, 'FAILED'::text]))` |
| `Feature_Calculation_Queue_ticker_state_idx` | `CREATE INDEX "Feature_Calculation_Queue_ticker_state_idx" ON public."Feature_Calculation_Queue" USING btree (feature_table, ticker, status, price_date)` |

## Feature_Catalog

Versioned, machine-readable formula, interpretation, recommended-use, misuse, availability, point-in-time safety and validation-evidence contract for every validated Feature column.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `feature_table` | `text` | No | — | Exact physical name of one of the four locked Feature tables. |
| `feature_column` | `text` | No | — | Exact physical PostgreSQL column name. |
| `grain` | `text` | No | — | Business grain represented by one row in the Feature table. |
| `feature_category` | `text` | No | — | Controlled semantic category for the feature. |
| `definition` | `text` | No | — | Human-readable meaning of the feature value. |
| `calculation` | `text` | No | — | Exact formula or ordered calculation logic used by the implementation. |
| `source_tables` | `text` | No | — | Pipe-delimited exact source-table names required by the calculation. |
| `source_columns` | `text` | No | — | Pipe-delimited exact source-column references used by the calculation. |
| `lookback_window` | `text` | No | — | Effective observation-based historical window. |
| `minimum_history` | `text` | No | — | Minimum valid observation history required for a usable value. |
| `unit` | `text` | No | — | Semantic unit of the feature value. |
| `null_rule` | `text` | No | — | Conditions under which the feature is NULL. |
| `refresh_trigger` | `text` | No | — | Upstream event that requires the feature to be recalculated. |
| `dependency_rule` | `text` | No | — | Upstream availability conditions required before the feature is valid. |
| `version` | `text` | No | `'v1'::text` | Semantic-definition version; material formula changes require a new version. |
| `is_active` | `boolean` | No | `true` | Whether AI analytics may use this catalog definition. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Timestamp when this semantic version was created. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Timestamp of the latest metadata change, maintained by trigger. |
| `semantic_role` | `text` | No | `'MEASURE'::text` | IDENTITY, DIMENSION, or MEASURE role used by generic query tools. |
| `allowed_aggregations` | `ARRAY` | No | `'{}'::text[]` | Allow-list of generic aggregations valid for this column. |
| `ranking_interpretation` | `text` | No | `'CONTEXTUAL'::text` | Default analytical direction; CONTEXTUAL requires the request to state direction. |
| `is_filterable` | `boolean` | No | `true` | Physical is_filterable field for Feature_Catalog. |
| `is_groupable` | `boolean` | No | `false` | Physical is_groupable field for Feature_Catalog. |
| `availability_rule` | `text` | No | `'Use no earlier than the next valid trading observation after observation date unless earlier source availability is documented.'::text` | Decision-time rule used by historical validation and no-look-ahead checks. |
| `point_in_time_safe` | `boolean` | No | `false` | True only when the value itself is time-indexed and usable under its documented availability rule; analysis-level universe limitations still apply. |
| `historical_metadata_warning` | `text` | Yes | — | Required warning when a definition uses current state or otherwise incomplete historical metadata. |
| `analytical_interpretation` | `text` | No | — | Plain-language interpretation of sign, magnitude, category and analytical context; not a formula substitute. |
| `recommended_use` | `text` | No | — | Approved analyst use cases for this exact Feature column and grain. |
| `misuse_warning` | `text` | No | — | Column-specific analytical traps, null/board/window caveats and claims that must not be inferred. |
| `semantic_review_status` | `text` | No | — | Evidence grade for semantic guidance: NEEDS_REVIEW, SOURCE_VERIFIED, or CALCULATION_VERIFIED. |
| `validation_evidence` | `ARRAY` | No | — | Repository evidence paths supporting the formula and semantic review status. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_Catalog_aggregations_check` | Check | `CHECK (allowed_aggregations <@ ARRAY['SUM'::text, 'AVG'::text, 'MEDIAN'::text, 'MIN'::text, 'MAX'::text, 'COUNT'::text, 'COUNT_DISTINCT'::text, 'PERCENTILE'::text, 'WEIGHTED_AVG'::text])` |
| `Feature_Catalog_availability_rule_check` | Check | `CHECK (btrim(availability_rule) <> ''::text)` |
| `Feature_Catalog_feature_category_check` | Check | `CHECK (feature_category = ANY (ARRAY['Identity'::text, 'Metadata'::text, 'Price'::text, 'Return'::text, 'Volatility'::text, 'Volume'::text, 'Price Positioning'::text, 'Broker Flow'::text, 'Broker Persistence'::text, 'Broker Abnormality'::text, 'Broker Concentration'::text, 'Broker Classification'::text, 'Historical Outcome'::text, 'Smart Money'::text, 'Data Quality'::text]))` |
| `Feature_Catalog_ranking_interpretation_check` | Check | `CHECK (ranking_interpretation = ANY (ARRAY['HIGHER'::text, 'LOWER'::text, 'CONTEXTUAL'::text, 'NOT_APPLICABLE'::text]))` |
| `Feature_Catalog_required_text_check` | Check | `CHECK (btrim(feature_table) <> ''::text AND btrim(feature_column) <> ''::text AND btrim(grain) <> ''::text AND btrim(feature_category) <> ''::text AND btrim(definition) <> ''::text AND btrim(calculation) <> ''::text AND btrim(source_tables) <> ''::text AND btrim(source_columns) <> ''::text AND btrim(lookback_window) <> ''::text AND btrim(minimum_history) <> ''::text AND btrim(unit) <> ''::text AND btrim(null_rule) <> ''::text AND btrim(refresh_trigger) <> ''::text AND btrim(dependency_rule) <> ''::text AND btrim(version) <> ''::text)` |
| `Feature_Catalog_semantic_guidance_check` | Check | `CHECK (btrim(analytical_interpretation) <> ''::text AND btrim(recommended_use) <> ''::text AND btrim(misuse_warning) <> ''::text)` |
| `Feature_Catalog_semantic_review_status_check` | Check | `CHECK (semantic_review_status = ANY (ARRAY['NEEDS_REVIEW'::text, 'SOURCE_VERIFIED'::text, 'CALCULATION_VERIFIED'::text]))` |
| `Feature_Catalog_semantic_role_check` | Check | `CHECK (semantic_role = ANY (ARRAY['IDENTITY'::text, 'DIMENSION'::text, 'MEASURE'::text]))` |
| `Feature_Catalog_timestamps_check` | Check | `CHECK (updated_at >= created_at)` |
| `Feature_Catalog_validation_evidence_check` | Check | `CHECK (cardinality(validation_evidence) > 0 AND array_position(validation_evidence, ''::text) IS NULL)` |
| `Feature_Catalog_version_check` | Check | `CHECK (version ~ '^v[1-9][0-9]*$'::text)` |
| `Feature_Catalog_pkey` | Primary key | `PRIMARY KEY (feature_table, feature_column, version)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_Catalog_one_active_definition_idx` | `CREATE UNIQUE INDEX "Feature_Catalog_one_active_definition_idx" ON public."Feature_Catalog" USING btree (feature_table, feature_column) WHERE is_active` |
| `Feature_Catalog_pkey` | `CREATE UNIQUE INDEX "Feature_Catalog_pkey" ON public."Feature_Catalog" USING btree (feature_table, feature_column, version)` |

## Feature_Index_Entity

The entities whose rows the *_INDEX Feature tables may hold, one row per INDEX ticker, and how their members are found: IHSG (MARKET) every source symbol of IDX_Broker_Summary; an INDEX the stocks of its Stockbit list (Stock_List_Member_History, point in time); a SECTOR the stocks of that IDX_Stock_Universe Sector (IDX_Stock_Universe_History, point in time); a GROUP (KONGLO) the stocks of its Stockbit list, without a price. has_price says whether Feature 01 and 04 exist; rows_from is the first date of its feature rows (earlier sessions are staging only).

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | The INDEX ticker in every *_INDEX table: letters and digits, at most 12 (the terminal-api ticker rule); IHSG, an index code without its dash (BISNIS27), an IDX sector index (IDXENERGY) or G plus the group name (GSALIM). |
| `entity_kind` | `text` | No | — | MARKET (IHSG), INDEX (a Stockbit index list), SECTOR (an IDX sector index) or GROUP (a Stockbit KONGLO group). |
| `name` | `text` | No | — | Display name: the index name of the user's list or TradingView, or the Stockbit group name. |
| `member_source` | `text` | No | — | How the members are found on a date: ALL_SOURCE_SYMBOLS (every IDX_Broker_Summary symbol, IHSG), STOCK_LIST (Stock_List_Member_History of list_key, point in time) or UNIVERSE_SECTOR (IDX_Stock_Universe stocks of that Sector, point in time). |
| `list_key` | `text` | Yes | — | Stock_List.list_key (INDEX:<id> or KONGLO:<id>) whose members define an INDEX or GROUP entity. |
| `sector` | `text` | Yes | — | IDX_Stock_Universe."Sector" value whose stocks define a SECTOR entity. |
| `has_price` | `boolean` | No | — | True when the entity has a daily price (a universe index, Price_Stock_Indonesia_IDX) and so Feature 01 and 04 rows; false for a GROUP. |
| `rows_from` | `date` | Yes | — | First date of the entity's rows in the *_INDEX tables; sessions before it are computed only as warm-up (window and recursive starts) and never written. |
| `created_at` | `timestamp with time zone` | No | `now()` | When the row was created. |
| `updated_at` | `timestamp with time zone` | No | `now()` | When the row last changed. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_Index_Entity_kind_check` | Check | `CHECK (entity_kind = ANY (ARRAY['MARKET'::text, 'INDEX'::text, 'SECTOR'::text, 'GROUP'::text]))` |
| `Feature_Index_Entity_price_check` | Check | `CHECK (has_price = (entity_kind <> 'GROUP'::text))` |
| `Feature_Index_Entity_rows_from_check` | Check | `CHECK ((rows_from IS NULL) = (entity_kind = 'MARKET'::text))` |
| `Feature_Index_Entity_source_check` | Check | `CHECK (member_source = 'ALL_SOURCE_SYMBOLS'::text AND entity_kind = 'MARKET'::text AND sector IS NULL OR member_source = 'STOCK_LIST'::text AND sector IS NULL AND (entity_kind = 'INDEX'::text AND list_key ~~ 'INDEX:%'::text OR entity_kind = 'GROUP'::text AND list_key ~~ 'KONGLO:%'::text) OR member_source = 'UNIVERSE_SECTOR'::text AND entity_kind = 'SECTOR'::text AND sector IS NOT NULL AND list_key IS NULL)` |
| `Feature_Index_Entity_ticker_check` | Check | `CHECK (ticker ~ '^[A-Z0-9]{1,12}$'::text)` |
| `Feature_Index_Entity_list_fkey` | Foreign key | `FOREIGN KEY (list_key) REFERENCES "Stock_List"(list_key)` |
| `Feature_Index_Entity_pkey` | Primary key | `PRIMARY KEY (ticker)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_Index_Entity_pkey` | `CREATE UNIQUE INDEX "Feature_Index_Entity_pkey" ON public."Feature_Index_Entity" USING btree (ticker)` |

## Feature_Relationship_Catalog

Versioned safe-join and grain contracts between verified Feature tables.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `left_feature_table` | `text` | No | — | Physical left_feature_table field for Feature_Relationship_Catalog. |
| `right_feature_table` | `text` | No | — | Physical right_feature_table field for Feature_Relationship_Catalog. |
| `left_join_columns` | `ARRAY` | No | — | Physical left_join_columns field for Feature_Relationship_Catalog. |
| `right_join_columns` | `ARRAY` | No | — | Physical right_join_columns field for Feature_Relationship_Catalog. |
| `relationship_type` | `text` | No | — | Physical relationship_type field for Feature_Relationship_Catalog. |
| `safe_output_grain` | `text` | No | — | Physical safe_output_grain field for Feature_Relationship_Catalog. |
| `requires_preaggregation` | `boolean` | No | — | Physical requires_preaggregation field for Feature_Relationship_Catalog. |
| `definition` | `text` | No | — | Physical definition field for Feature_Relationship_Catalog. |
| `version` | `text` | No | `'v1'::text` | Physical version field for Feature_Relationship_Catalog. |
| `is_active` | `boolean` | No | `true` | Physical is_active field for Feature_Relationship_Catalog. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Physical created_at field for Feature_Relationship_Catalog. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Physical updated_at field for Feature_Relationship_Catalog. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_Relationship_Catalog_columns_check` | Check | `CHECK (cardinality(left_join_columns) > 0 AND cardinality(left_join_columns) = cardinality(right_join_columns))` |
| `Feature_Relationship_Catalog_type_check` | Check | `CHECK (relationship_type = ANY (ARRAY['ONE_TO_ONE'::text, 'ONE_TO_MANY'::text, 'MANY_TO_ONE'::text, 'MANY_TO_MANY'::text]))` |
| `Feature_Relationship_Catalog_version_check` | Check | `CHECK (version ~ '^v[1-9][0-9]*$'::text)` |
| `Feature_Relationship_Catalog_pkey` | Primary key | `PRIMARY KEY (left_feature_table, right_feature_table, version)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_Relationship_Catalog_pkey` | `CREATE UNIQUE INDEX "Feature_Relationship_Catalog_pkey" ON public."Feature_Relationship_Catalog" USING btree (left_feature_table, right_feature_table, version)` |

## Feature_Status

Current Feature 01 calculation freshness and outstanding-work summary per ticker.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `feature_table` | `text` | No | `'Feature_01_Stock_Daily'::text` | Target Feature table; currently restricted to Feature_01_Stock_Daily. |
| `ticker` | `text` | No | — | Ticker summarized by this status row. |
| `latest_price_date` | `date` | No | — | Latest trading date observed for this ticker by the enqueue flow. |
| `latest_source_ingestion_time` | `timestamp with time zone` | No | — | Latest source ingestion timestamp observed by the enqueue flow. |
| `last_successful_source_ingestion_time` | `timestamp with time zone` | Yes | — | Latest source version covered by a validated Feature calculation. |
| `last_successful_price_date` | `date` | Yes | — | Latest trading date covered by a validated Feature calculation. |
| `last_calculated_at` | `timestamp with time zone` | Yes | — | Time of the latest validated Feature calculation. |
| `pending_count` | `integer` | No | `0` | Number of PENDING queue rows for this ticker. |
| `processing_count` | `integer` | No | `0` | Number of PROCESSING queue rows for this ticker. |
| `failed_count` | `integer` | No | `0` | Number of FAILED queue rows for this ticker. |
| `status` | `text` | No | `'PENDING'::text` | Current ticker state: PENDING, PROCESSING, SUCCESS, or FAILED. |
| `last_error` | `text` | Yes | — | Concise most recent calculation error for this ticker. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Time this status summary was last changed. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_Status_counts_check` | Check | `CHECK (pending_count >= 0 AND processing_count >= 0 AND failed_count >= 0)` |
| `Feature_Status_feature_check` | Check | `CHECK (feature_table = 'Feature_01_Stock_Daily'::text)` |
| `Feature_Status_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'SUCCESS'::text, 'FAILED'::text]))` |
| `Feature_Status_success_check` | Check | `CHECK (status <> 'SUCCESS'::text OR pending_count = 0 AND processing_count = 0 AND failed_count = 0 AND last_successful_source_ingestion_time IS NOT NULL AND last_successful_source_ingestion_time >= latest_source_ingestion_time)` |
| `Feature_Status_pkey` | Primary key | `PRIMARY KEY (feature_table, ticker)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_Status_pkey` | `CREATE UNIQUE INDEX "Feature_Status_pkey" ON public."Feature_Status" USING btree (feature_table, ticker)` |
| `Feature_Status_state_idx` | `CREATE INDEX "Feature_Status_state_idx" ON public."Feature_Status" USING btree (feature_table, status, updated_at)` |

## Feature_Vocabulary

Reviewed frontend names, formulas, units, definitions and interpretations for physical stock and INDEX Feature01/02/03/05/06 columns; Feature04 excluded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `source_schema` | `text` | No | `'public'::text` | Exact schema of the described physical Feature column. |
| `source_table` | `text` | No | — | Exact physical Feature source table; stock and INDEX definitions stay separate. |
| `column_name` | `text` | No | — | Exact physical source column name. |
| `language_code` | `text` | No | `'id-ID'::text` | Language of the presentation text, initially id-ID. |
| `feature_number` | `smallint` | No | — | Feature identifier 1,2,3,5 or6; Feature04 excluded. |
| `scope` | `text` | No | — | stock (legacy non-INDEX tables) or index, derived from the exact source table identity; not an instrument-membership filter. |
| `column_name_proper` | `text` | No | — | Reviewed readable English field label; acronyms and horizons preserved. |
| `formula` | `text` | No | — | Display formula or identity rule, never executed as SQL. |
| `unit` | `text` | No | — | Human-readable unit, distinguishing fraction, percent, percentage points and index points. |
| `definition` | `text` | No | — | Indonesian explanation of what the source field measures. |
| `what_it_tells_us` | `text` | No | — | Indonesian analytical interpretation without invented thresholds or prediction. |
| `grain` | `text` | No | — | Business identity of one source Feature row. |
| `null_rule` | `text` | No | — | Exact conditions for a legitimate NULL source value. |
| `lookback_window` | `text` | No | — | Source calculation window in actual observed sessions. |
| `minimum_history` | `text` | No | — | Minimum valid source history before the metric is available. |
| `caveat` | `text` | No | — | Scope, source-quality and interpretation limitations. |
| `column_kind` | `text` | No | — | dimension, metric, quality or metadata. |
| `display_order` | `integer` | No | — | Physical source column ordinal for consistent presentation. |
| `source_feature_version` | `text` | No | — | Active source Feature_Catalog version at review. |
| `source_semantic_hash` | `text` | No | — | SHA256 of relevant source semantic fields; detects silent metadata drift. |
| `review_status` | `text` | No | — | DRAFT or VERIFIED after code-backed review and semantic-hash matching. |
| `validation_evidence` | `ARRAY` | No | — | Nonempty repository evidence paths supporting the reviewed definition. |
| `created_at` | `timestamp with time zone` | No | `statement_timestamp()` | Initial dictionary entry timestamp. |
| `updated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Latest actual entry change timestamp; idempotent sync leaves it unchanged. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Feature_Vocabulary_check` | Check | `CHECK (scope =
CASE
    WHEN "right"(source_table, 6) = '_INDEX'::text THEN 'index'::text
    ELSE 'stock'::text
END)` |
| `Feature_Vocabulary_check1` | Check | `CHECK (feature_number = "substring"(source_table, '^Feature_([0-9]{2})_'::text)::smallint)` |
| `Feature_Vocabulary_column_kind_check` | Check | `CHECK (column_kind = ANY (ARRAY['dimension'::text, 'metric'::text, 'quality'::text, 'metadata'::text]))` |
| `Feature_Vocabulary_column_name_check` | Check | `CHECK (btrim(column_name) <> ''::text)` |
| `Feature_Vocabulary_column_name_proper_check` | Check | `CHECK (btrim(column_name_proper) <> ''::text)` |
| `Feature_Vocabulary_definition_check` | Check | `CHECK (btrim(definition) <> ''::text)` |
| `Feature_Vocabulary_display_order_check` | Check | `CHECK (display_order > 0)` |
| `Feature_Vocabulary_feature_number_check` | Check | `CHECK (feature_number = ANY (ARRAY[1, 2, 3, 5, 6]))` |
| `Feature_Vocabulary_formula_check` | Check | `CHECK (btrim(formula) <> ''::text)` |
| `Feature_Vocabulary_grain_check` | Check | `CHECK (btrim(grain) <> ''::text)` |
| `Feature_Vocabulary_language_code_check` | Check | `CHECK (language_code = 'id-ID'::text)` |
| `Feature_Vocabulary_null_rule_check` | Check | `CHECK (btrim(null_rule) <> ''::text)` |
| `Feature_Vocabulary_review_status_check` | Check | `CHECK (review_status = ANY (ARRAY['DRAFT'::text, 'VERIFIED'::text]))` |
| `Feature_Vocabulary_scope_check` | Check | `CHECK (scope = ANY (ARRAY['stock'::text, 'index'::text]))` |
| `Feature_Vocabulary_source_feature_version_check` | Check | `CHECK (source_feature_version ~ '^v[1-9][0-9]*$'::text)` |
| `Feature_Vocabulary_source_schema_check` | Check | `CHECK (source_schema = 'public'::text)` |
| `Feature_Vocabulary_source_semantic_hash_check` | Check | `CHECK (source_semantic_hash ~ '^[0-9a-f]{64}$'::text)` |
| `Feature_Vocabulary_source_table_check` | Check | `CHECK (btrim(source_table) <> ''::text)` |
| `Feature_Vocabulary_unit_check` | Check | `CHECK (btrim(unit) <> ''::text)` |
| `Feature_Vocabulary_validation_evidence_check` | Check | `CHECK (cardinality(validation_evidence) > 0)` |
| `Feature_Vocabulary_what_it_tells_us_check` | Check | `CHECK (btrim(what_it_tells_us) <> ''::text)` |
| `Feature_Vocabulary_pkey` | Primary key | `PRIMARY KEY (source_schema, source_table, column_name, language_code)` |

### Indexes

| Name | Definition |
|---|---|
| `Feature_Vocabulary_pkey` | `CREATE UNIQUE INDEX "Feature_Vocabulary_pkey" ON public."Feature_Vocabulary" USING btree (source_schema, source_table, column_name, language_code)` |

## Fixed_Income_Market_Schedule

Fixed-income market close/finality policy and verified provider timezone, session and observation-date mapping.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `market_code` | `text` | No | — | Fixed-income market schedule configuration. |
| `country` | `text` | No | — | Fixed-income market schedule configuration. |
| `timezone_name` | `text` | No | — | Fixed-income market schedule configuration. |
| `session_close_local` | `time without time zone` | No | — | Fixed-income market schedule configuration. |
| `finality_delay_minutes` | `integer` | No | — | Fixed-income market schedule configuration. |
| `enabled` | `boolean` | No | `true` | Fixed-income market schedule configuration. |
| `updated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Fixed-income market schedule configuration. |
| `source_date_mapping` | `text` | No | — | Rule mapping a TradingView daily-bar label to the market observation date: PROVIDER_SESSION_START (in use) reads the label in provider_timezone_name against the provider_session start, so daylight saving cannot shift it; CURRENT_OR_PREVIOUS_BUSINESS_DAY and NEXT_BUSINESS_DAY (UTC calendar date) are kept for rollback only. |
| `correction_lookback_sessions` | `integer` | No | `5` | Operational checkpoint or market-policy field. |
| `provider_timezone_name` | `text` | No | — | Verified TradingView symbol timezone; reject a source metadata mismatch. |
| `provider_session` | `text` | No | — | Verified TradingView session string; not the local economic-market closing clock. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Fixed_Income_Market_Schedule_code_check` | Check | `CHECK (market_code = upper(btrim(market_code)) AND market_code <> ''::text)` |
| `Fixed_Income_Market_Schedule_correction_window_check` | Check | `CHECK (correction_lookback_sessions >= 1 AND correction_lookback_sessions <= 20)` |
| `Fixed_Income_Market_Schedule_delay_check` | Check | `CHECK (finality_delay_minutes >= 0 AND finality_delay_minutes <= 360)` |
| `Fixed_Income_Market_Schedule_provider_session_check` | Check | `CHECK (provider_session ~ '^[0-9]{4}-[0-9]{4}$'::text)` |
| `Fixed_Income_Market_Schedule_provider_timezone_check` | Check | `CHECK (provider_timezone_name = btrim(provider_timezone_name) AND provider_timezone_name <> ''::text)` |
| `Fixed_Income_Market_Schedule_source_date_mapping_check` | Check | `CHECK (source_date_mapping = ANY (ARRAY['CURRENT_OR_PREVIOUS_BUSINESS_DAY'::text, 'NEXT_BUSINESS_DAY'::text, 'PROVIDER_SESSION_START'::text]))` |
| `Fixed_Income_Market_Schedule_timezone_check` | Check | `CHECK (timezone_name = btrim(timezone_name) AND timezone_name <> ''::text)` |
| `Fixed_Income_Market_Schedule_pkey` | Primary key | `PRIMARY KEY (market_code)` |
| `Fixed_Income_Market_Schedule_country_key` | Unique | `UNIQUE (country)` |

### Indexes

| Name | Definition |
|---|---|
| `Fixed_Income_Market_Schedule_country_key` | `CREATE UNIQUE INDEX "Fixed_Income_Market_Schedule_country_key" ON public."Fixed_Income_Market_Schedule" USING btree (country)` |
| `Fixed_Income_Market_Schedule_pkey` | `CREATE UNIQUE INDEX "Fixed_Income_Market_Schedule_pkey" ON public."Fixed_Income_Market_Schedule" USING btree (market_code)` |

## Golden_Analysis_Test

Versioned analytical regression-test definitions with reproducible conditions and tolerances.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `test_id` | `text` | No | — | Versioned golden-test definition field: test_id. |
| `version` | `text` | No | `'v1'::text` | Versioned golden-test definition field: version. |
| `category` | `text` | No | — | Versioned golden-test definition field: category. |
| `question` | `text` | No | — | Versioned golden-test definition field: question. |
| `required_capabilities` | `ARRAY` | No | `'{}'::text[]` | Versioned golden-test definition field: required_capabilities. |
| `fixed_start_date` | `date` | Yes | — | Versioned golden-test definition field: fixed_start_date. |
| `fixed_end_date` | `date` | Yes | — | Versioned golden-test definition field: fixed_end_date. |
| `expected_features` | `ARRAY` | No | `'{}'::text[]` | Versioned golden-test definition field: expected_features. |
| `expected_tools` | `ARRAY` | No | `'{}'::text[]` | Versioned golden-test definition field: expected_tools. |
| `expected_conditions` | `jsonb` | No | `'{}'::jsonb` | Versioned golden-test definition field: expected_conditions. |
| `tolerance` | `jsonb` | No | `'{}'::jsonb` | Versioned golden-test definition field: tolerance. |
| `expected_warnings` | `ARRAY` | No | `'{}'::text[]` | Versioned golden-test definition field: expected_warnings. |
| `expected_status` | `text` | No | — | Versioned golden-test definition field: expected_status. |
| `is_active` | `boolean` | No | `true` | Versioned golden-test definition field: is_active. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Versioned golden-test definition field: created_at. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Versioned golden-test definition field: updated_at. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Golden_Analysis_Test_category_check` | Check | `CHECK (category = ANY (ARRAY['RETRIEVAL'::text, 'BROKER_ACCUMULATION'::text, 'CROSS_FEATURE'::text, 'PERIOD_COMPARISON'::text, 'READINESS'::text, 'EVENT_STUDY'::text, 'SIGNAL_VALIDATION'::text, 'BACKTEST'::text, 'SAFETY'::text, 'DATA_QUALITY'::text, 'POINT_IN_TIME'::text, 'NO_LOOKAHEAD'::text, 'REPRODUCIBILITY'::text, 'TOKEN_CONTEXT'::text]))` |
| `Golden_Analysis_Test_dates_check` | Check | `CHECK (fixed_start_date IS NULL OR fixed_end_date IS NULL OR fixed_end_date >= fixed_start_date)` |
| `Golden_Analysis_Test_json_check` | Check | `CHECK (jsonb_typeof(expected_conditions) = 'object'::text AND jsonb_typeof(tolerance) = 'object'::text)` |
| `Golden_Analysis_Test_required_text_check` | Check | `CHECK (btrim(test_id) <> ''::text AND btrim(category) <> ''::text AND btrim(question) <> ''::text)` |
| `Golden_Analysis_Test_status_check` | Check | `CHECK (expected_status = ANY (ARRAY['SUCCESS'::text, 'WARNING'::text, 'REJECTED'::text]))` |
| `Golden_Analysis_Test_version_check` | Check | `CHECK (version ~ '^v[1-9][0-9]*$'::text)` |
| `Golden_Analysis_Test_pkey` | Primary key | `PRIMARY KEY (test_id, version)` |

### Indexes

| Name | Definition |
|---|---|
| `Golden_Analysis_Test_one_active_version_idx` | `CREATE UNIQUE INDEX "Golden_Analysis_Test_one_active_version_idx" ON public."Golden_Analysis_Test" USING btree (test_id) WHERE is_active` |
| `Golden_Analysis_Test_pkey` | `CREATE UNIQUE INDEX "Golden_Analysis_Test_pkey" ON public."Golden_Analysis_Test" USING btree (test_id, version)` |

## Golden_Analysis_Test_Result

Per-test correctness, methodology, evidence, warning, latency and token outcome.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `run_id` | `uuid` | No | — | Per-golden-test result field: run_id. |
| `test_id` | `text` | No | — | Per-golden-test result field: test_id. |
| `test_version` | `text` | No | — | Per-golden-test result field: test_version. |
| `request_id` | `uuid` | Yes | — | Per-golden-test result field: request_id. |
| `status` | `text` | No | — | Per-golden-test result field: status. |
| `observed_metrics` | `jsonb` | No | `'{}'::jsonb` | Per-golden-test result field: observed_metrics. |
| `deviation` | `jsonb` | No | `'{}'::jsonb` | Per-golden-test result field: deviation. |
| `observed_warnings` | `ARRAY` | No | `'{}'::text[]` | Per-golden-test result field: observed_warnings. |
| `evidence_ids` | `ARRAY` | No | `'{}'::uuid[]` | Per-golden-test result field: evidence_ids. |
| `methodology_checks` | `jsonb` | No | `'{}'::jsonb` | Per-golden-test result field: methodology_checks. |
| `input_tokens` | `integer` | No | `0` | Per-golden-test result field: input_tokens. |
| `output_tokens` | `integer` | No | `0` | Per-golden-test result field: output_tokens. |
| `total_tokens` | `integer` | No | `0` | Per-golden-test result field: total_tokens. |
| `duration_ms` | `integer` | Yes | — | Per-golden-test result field: duration_ms. |
| `failure_reason` | `text` | Yes | — | Per-golden-test result field: failure_reason. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Per-golden-test result field: created_at. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Golden_Analysis_Test_Result_metrics_check` | Check | `CHECK (jsonb_typeof(observed_metrics) = 'object'::text AND jsonb_typeof(deviation) = 'object'::text AND jsonb_typeof(methodology_checks) = 'object'::text)` |
| `Golden_Analysis_Test_Result_status_check` | Check | `CHECK (status = ANY (ARRAY['PASS'::text, 'FAIL'::text, 'ERROR'::text, 'SKIPPED'::text]))` |
| `Golden_Analysis_Test_Result_usage_check` | Check | `CHECK (input_tokens >= 0 AND output_tokens >= 0 AND total_tokens >= 0 AND (duration_ms IS NULL OR duration_ms >= 0))` |
| `Golden_Analysis_Test_Result_request_id_fkey` | Foreign key | `FOREIGN KEY (request_id) REFERENCES "Analysis_Request"(request_id) ON DELETE SET NULL` |
| `Golden_Analysis_Test_Result_run_id_fkey` | Foreign key | `FOREIGN KEY (run_id) REFERENCES "Golden_Analysis_Test_Run"(run_id) ON DELETE CASCADE` |
| `Golden_Analysis_Test_Result_test_fkey` | Foreign key | `FOREIGN KEY (test_id, test_version) REFERENCES "Golden_Analysis_Test"(test_id, version)` |
| `Golden_Analysis_Test_Result_pkey` | Primary key | `PRIMARY KEY (run_id, test_id, test_version)` |

### Indexes

| Name | Definition |
|---|---|
| `Golden_Analysis_Test_Result_pkey` | `CREATE UNIQUE INDEX "Golden_Analysis_Test_Result_pkey" ON public."Golden_Analysis_Test_Result" USING btree (run_id, test_id, test_version)` |
| `Golden_Analysis_Test_Result_test_idx` | `CREATE INDEX "Golden_Analysis_Test_Result_test_idx" ON public."Golden_Analysis_Test_Result" USING btree (test_id, test_version, created_at DESC)` |

## Golden_Analysis_Test_Run

Historical execution record for one complete golden analytical regression suite.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `run_id` | `uuid` | No | `gen_random_uuid()` | Golden-suite execution field: run_id. |
| `release_version` | `text` | No | — | Golden-suite execution field: release_version. |
| `model_provider` | `text` | No | — | Golden-suite execution field: model_provider. |
| `model_id` | `text` | No | — | Golden-suite execution field: model_id. |
| `reasoning_effort` | `text` | Yes | — | Golden-suite execution field: reasoning_effort. |
| `orchestrator_version` | `text` | No | — | Golden-suite execution field: orchestrator_version. |
| `orchestrator_prompt_version` | `text` | No | — | Golden-suite execution field: orchestrator_prompt_version. |
| `version_snapshot` | `jsonb` | No | — | Golden-suite execution field: version_snapshot. |
| `status` | `text` | No | `'PENDING'::text` | Golden-suite execution field: status. |
| `tests_total` | `integer` | No | `0` | Golden-suite execution field: tests_total. |
| `tests_passed` | `integer` | No | `0` | Golden-suite execution field: tests_passed. |
| `tests_failed` | `integer` | No | `0` | Golden-suite execution field: tests_failed. |
| `cumulative_input_tokens` | `integer` | No | `0` | Golden-suite execution field: cumulative_input_tokens. |
| `cumulative_output_tokens` | `integer` | No | `0` | Golden-suite execution field: cumulative_output_tokens. |
| `cumulative_total_tokens` | `integer` | No | `0` | Golden-suite execution field: cumulative_total_tokens. |
| `started_at` | `timestamp with time zone` | Yes | — | Golden-suite execution field: started_at. |
| `completed_at` | `timestamp with time zone` | Yes | — | Golden-suite execution field: completed_at. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Golden-suite execution field: created_at. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Golden_Analysis_Test_Run_counts_check` | Check | `CHECK (tests_total >= 0 AND tests_passed >= 0 AND tests_failed >= 0 AND (tests_passed + tests_failed) <= tests_total AND cumulative_input_tokens >= 0 AND cumulative_output_tokens >= 0 AND cumulative_total_tokens >= 0)` |
| `Golden_Analysis_Test_Run_snapshot_check` | Check | `CHECK (jsonb_typeof(version_snapshot) = 'object'::text)` |
| `Golden_Analysis_Test_Run_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'RUNNING'::text, 'PASS'::text, 'FAIL'::text, 'ERROR'::text]))` |
| `Golden_Analysis_Test_Run_times_check` | Check | `CHECK (completed_at IS NULL OR started_at IS NULL OR completed_at >= started_at)` |
| `Golden_Analysis_Test_Run_pkey` | Primary key | `PRIMARY KEY (run_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Golden_Analysis_Test_Run_pkey` | `CREATE UNIQUE INDEX "Golden_Analysis_Test_Run_pkey" ON public."Golden_Analysis_Test_Run" USING btree (run_id)` |
| `Golden_Analysis_Test_Run_status_created_idx` | `CREATE INDEX "Golden_Analysis_Test_Run_status_created_idx" ON public."Golden_Analysis_Test_Run" USING btree (status, created_at DESC)` |

## IDX_Broker_Profile

Broker code and name, domestic/foreign type, and usage profile such as Institutional-heavy, Retail-heavy, Mixed, or Niche.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `broker_code` | `character varying` | No | — | Two-character IDX broker code. |
| `broker_name` | `text` | No | — | Registered broker or securities-company name. |
| `broker_type` | `text` | No | — | Broker classification: Domestic or Foreign. |
| `broker_classification` | `text` | Yes | — | Observed broker usage profile: Institutional-heavy, Retail-heavy, Mixed, or Niche; this is distinct from domestic/foreign broker_type. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `idx_broker_profile_code_format` | Check | `CHECK (broker_code::text ~ '^[A-Z0-9]{2}$'::text)` |
| `idx_broker_profile_name_not_blank` | Check | `CHECK (length(btrim(broker_name)) > 0)` |
| `idx_broker_profile_type_valid` | Check | `CHECK (broker_type = ANY (ARRAY['Domestic'::text, 'Foreign'::text]))` |
| `IDX_Broker_Profile_pkey` | Primary key | `PRIMARY KEY (broker_code)` |

### Indexes

| Name | Definition |
|---|---|
| `IDX_Broker_Profile_pkey` | `CREATE UNIQUE INDEX "IDX_Broker_Profile_pkey" ON public."IDX_Broker_Profile" USING btree (broker_code)` |

## IDX_Broker_Profile_History

Point-in-time (bitemporal) history of the tracked IDX_Broker_Profile attributes (broker_name, broker_type, broker_classification), captured by Saniti from the first capture onward. Current knowledge is recorded_to IS NULL; superseded knowledge is kept.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `history_id` | `bigint` | No | — | Row id of one version (identity only). |
| `broker_code` | `text` | No | — | Two-character IDX broker code: the entity key (several rows per broker, one per version; history_id identifies a row). |
| `broker_name` | `text` | Yes | — | IDX_Broker_Profile.broker_name of this version. |
| `broker_type` | `text` | Yes | — | IDX_Broker_Profile.broker_type of this version. |
| `broker_classification` | `text` | Yes | — | IDX_Broker_Profile.broker_classification of this version. |
| `valid_from` | `date` | No | — | Effective start of this version (inclusive). FIRST_CAPTURE and CHANGE_CAPTURED rows use the Asia/Jakarta date Saniti recorded it; the true date is on or before it and unknown (valid_basis). |
| `valid_to` | `date` | Yes | — | Effective end of this version (exclusive); NULL = still in effect in this knowledge version. |
| `valid_basis` | `text` | No | — | FIRST_CAPTURE (valid_from is the first recording date; the true start is earlier and unknown), CHANGE_CAPTURED (valid_from is the date the change was recorded; the true change date is on or before it) or DOCUMENTED (a documented effective date given by a correction). |
| `available_at` | `timestamp with time zone` | No | — | When the information was available to decisions: the recording time (available_basis RECORDED) or a documented publication time (DOCUMENTED_PUBLICATION, corrections only). Point-in-time selection uses recorded time, its conservative bound. |
| `available_basis` | `text` | No | — | RECORDED or DOCUMENTED_PUBLICATION: where available_at comes from. |
| `recorded_from` | `timestamp with time zone` | No | — | When Saniti recorded this row (start of the knowledge period). |
| `recorded_to` | `timestamp with time zone` | Yes | — | When Saniti superseded this row (end of the knowledge period, exclusive); NULL = current knowledge. Superseded rows are kept. |
| `superseded_reason` | `text` | Yes | — | Why the row was superseded: CHANGE_CAPTURED, SAME_DAY_REVISION or CORRECTION; NULL for current knowledge. |
| `pit_valid_from` | `date` | Yes | — | First observation date this row applies to point in time: the later of valid_from and the Asia/Jakarta date after recorded_from (a value recorded on a date is used from the next date). EFFECTIVE_DATED joins use pit_valid_from <= date < pit_valid_to. |
| `pit_valid_to` | `date` | Yes | — | Observation date from which this row no longer applies point in time (exclusive): the earlier of valid_to and the Asia/Jakarta date after recorded_to; NULL = open. A row with pit_valid_to <= pit_valid_from applies to no date. |
| `capture_id` | `bigint` | No | — | The Reference_History_Capture_Log row of the capture or correction that wrote this row. |
| `source_provenance` | `jsonb` | No | — | How the row was written: source table, operation and capture id, the version it closes or replaces, or a correction's reason, source and superseded ids. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `IDX_Broker_Profile_History_available_basis_check` | Check | `CHECK (available_basis = ANY (ARRAY['RECORDED'::text, 'DOCUMENTED_PUBLICATION'::text]))` |
| `IDX_Broker_Profile_History_available_check` | Check | `CHECK (available_at <= recorded_from)` |
| `IDX_Broker_Profile_History_key_check` | Check | `CHECK (btrim(broker_code) <> ''::text)` |
| `IDX_Broker_Profile_History_provenance_check` | Check | `CHECK (jsonb_typeof(source_provenance) = 'object'::text)` |
| `IDX_Broker_Profile_History_recorded_check` | Check | `CHECK (recorded_to IS NULL OR recorded_to >= recorded_from)` |
| `IDX_Broker_Profile_History_superseded_check` | Check | `CHECK (recorded_to IS NULL AND superseded_reason IS NULL OR recorded_to IS NOT NULL AND (superseded_reason = ANY (ARRAY['CHANGE_CAPTURED'::text, 'SAME_DAY_REVISION'::text, 'CORRECTION'::text])))` |
| `IDX_Broker_Profile_History_valid_basis_check` | Check | `CHECK (valid_basis = ANY (ARRAY['FIRST_CAPTURE'::text, 'CHANGE_CAPTURED'::text, 'DOCUMENTED'::text]))` |
| `IDX_Broker_Profile_History_valid_check` | Check | `CHECK (valid_to IS NULL OR valid_to > valid_from)` |
| `IDX_Broker_Profile_History_capture_fkey` | Foreign key | `FOREIGN KEY (capture_id) REFERENCES "Reference_History_Capture_Log"(capture_id)` |
| `IDX_Broker_Profile_History_pkey` | Primary key | `PRIMARY KEY (history_id)` |

### Indexes

| Name | Definition |
|---|---|
| `IDX_Broker_Profile_History_no_overlap` | `CREATE INDEX "IDX_Broker_Profile_History_no_overlap" ON public."IDX_Broker_Profile_History" USING gist (broker_code, daterange(valid_from, valid_to, '[)'::text), tstzrange(recorded_from, recorded_to, '[)'::text))` |
| `IDX_Broker_Profile_History_pkey` | `CREATE UNIQUE INDEX "IDX_Broker_Profile_History_pkey" ON public."IDX_Broker_Profile_History" USING btree (history_id)` |

## IDX_Broker_Summary

Daily broker buy/sell values and lots by symbol, broker, investor type, and market board.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `Date` | `date` | No | — | Exchange trading date. |
| `Symbol` | `character varying` | No | — | IDX security ticker. |
| `Broker` | `character varying` | No | — | Two-character broker code. |
| `Investor Type` | `character varying` | No | — | Investor classification: Domestic or Foreign. |
| `Market Board` | `character varying` | No | — | IDX market board: Regular, Nego, or Tunai. |
| `Buy Value` | `numeric` | No | — | Gross purchase value for the key combination. |
| `Sell Value` | `numeric` | No | — | Gross sale value for the key combination. |
| `Net Value` | `numeric` | No | — | Buy Value minus Sell Value. |
| `Buy Lots` | `numeric` | No | — | Number of lots purchased. |
| `Sell Lots` | `numeric` | No | — | Number of lots sold. |
| `Net Lots` | `numeric` | No | — | Buy Lots minus Sell Lots. |
| `Avg Buy` | `numeric` | Yes | — | Average purchase price when supplied by Stockbit. |
| `Avg Sell` | `numeric` | Yes | — | Average sale price when supplied by Stockbit. |
| `buy_freq` | `bigint` | Yes | — | Number of buy transactions for the key (Date, Symbol, Broker, Investor Type, Market Board), loaded with the Broker Summary row; up to 2026-08-31 copied from the former staging table IDX_Broker_Summary_Freq (dropped 2026-10-25). NULL when the source has no frequency. |
| `sell_freq` | `bigint` | Yes | — | Number of sell transactions for the key, loaded with the Broker Summary row; up to 2026-08-31 copied from the former staging table IDX_Broker_Summary_Freq (dropped 2026-10-25). NULL when the source has no frequency. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `IDX_Broker_Summary_avg_buy_check` | Check | `CHECK ("Avg Buy" IS NULL OR "Avg Buy" >= 0::numeric)` |
| `IDX_Broker_Summary_avg_sell_check` | Check | `CHECK ("Avg Sell" IS NULL OR "Avg Sell" >= 0::numeric)` |
| `IDX_Broker_Summary_broker_check` | Check | `CHECK ("Broker"::text ~ '^[A-Z0-9]{2}$'::text)` |
| `IDX_Broker_Summary_buy_lots_check` | Check | `CHECK ("Buy Lots" >= 0::numeric)` |
| `IDX_Broker_Summary_buy_value_check` | Check | `CHECK ("Buy Value" >= 0::numeric)` |
| `IDX_Broker_Summary_freq_nonnegative_check` | Check | `CHECK ((buy_freq IS NULL OR buy_freq >= 0) AND (sell_freq IS NULL OR sell_freq >= 0))` |
| `IDX_Broker_Summary_investor_type_check` | Check | `CHECK ("Investor Type"::text = ANY (ARRAY['Foreign'::character varying, 'Domestic'::character varying]::text[]))` |
| `IDX_Broker_Summary_market_board_check` | Check | `CHECK ("Market Board"::text = ANY (ARRAY['Regular'::character varying, 'Nego'::character varying, 'Tunai'::character varying]::text[]))` |
| `IDX_Broker_Summary_net_lots_check` | Check | `CHECK ("Net Lots" = ("Buy Lots" - "Sell Lots"))` |
| `IDX_Broker_Summary_net_value_check` | Check | `CHECK ("Net Value" = ("Buy Value" - "Sell Value"))` |
| `IDX_Broker_Summary_sell_lots_check` | Check | `CHECK ("Sell Lots" >= 0::numeric)` |
| `IDX_Broker_Summary_sell_value_check` | Check | `CHECK ("Sell Value" >= 0::numeric)` |
| `IDX_Broker_Summary_symbol_check` | Check | `CHECK (btrim("Symbol"::text) <> ''::text AND "Symbol"::text = upper("Symbol"::text))` |
| `IDX_Broker_Summary_pkey` | Primary key | `PRIMARY KEY ("Date", "Symbol", "Broker", "Investor Type", "Market Board")` |

### Indexes

| Name | Definition |
|---|---|
| `IDX_Broker_Summary_pkey` | `CREATE UNIQUE INDEX "IDX_Broker_Summary_pkey" ON public."IDX_Broker_Summary" USING btree ("Date", "Symbol", "Broker", "Investor Type", "Market Board")` |

## IDX_Shares_History

Share counts and float shares of IDX tickers as TradingView gives them: the daily snapshot of the market cap ingest (DAILY), quarter ends (FQ) and year ends (FY). One version per fetch that changed a period, so TradingView's re-basing after a split stays visible. The market_cap and free_float_pct of Price_Stock_Indonesia_IDX are derived from it.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | IDX ticker (IDX_Stock_Universe."Ticker"). |
| `period_type` | `text` | No | — | DAILY: the snapshot of one market day; FQ: a fiscal quarter end; FY: a fiscal year end. |
| `period_end` | `date` | No | — | DAILY: the session date of TradingView's regular close; FQ/FY: the fiscal period end (TradingView fiscal_period_end_fq_h / _fy_h). |
| `fetched_on` | `date` | No | — | Asia/Jakarta date of the fetch that wrote this version. |
| `shares_outstanding` | `numeric` | Yes | — | Shares outstanding on the basis of the fetch day (TradingView re-bases its history after a split). DAILY: total_shares_outstanding_calculated, else total_shares_outstanding (shares_field says which); FQ/FY: total_shares_outstanding_fq_h / _fy_h. |
| `float_shares` | `numeric` | Yes | — | Float shares on the basis of the fetch day. DAILY: float_shares_outstanding; FY: float_shares_outstanding_fy_h; TradingView has no quarterly float. |
| `shares_field` | `text` | Yes | — | The TradingView field shares_outstanding came from. |
| `close_price` | `numeric` | Yes | — | DAILY only: TradingView regular_close the snapshot was taken with. |
| `market_cap` | `numeric` | Yes | — | DAILY only: TradingView market_cap_calc of the snapshot. |
| `source` | `text` | No | — | The data source (TradingView). |
| `execution_id` | `text` | Yes | — | The idx-price-cron execution or history job run that wrote the row. |
| `written_at` | `timestamp with time zone` | No | `now()` | Time the row was written. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `IDX_Shares_History_check` | Check | `CHECK (shares_outstanding IS NOT NULL OR float_shares IS NOT NULL)` |
| `IDX_Shares_History_check1` | Check | `CHECK (period_type = 'DAILY'::text OR close_price IS NULL AND market_cap IS NULL)` |
| `IDX_Shares_History_close_price_check` | Check | `CHECK (close_price > 0::numeric)` |
| `IDX_Shares_History_float_shares_check` | Check | `CHECK (float_shares >= 0::numeric)` |
| `IDX_Shares_History_market_cap_check` | Check | `CHECK (market_cap > 0::numeric)` |
| `IDX_Shares_History_period_type_check` | Check | `CHECK (period_type = ANY (ARRAY['DAILY'::text, 'FQ'::text, 'FY'::text]))` |
| `IDX_Shares_History_shares_outstanding_check` | Check | `CHECK (shares_outstanding > 0::numeric)` |
| `IDX_Shares_History_pkey` | Primary key | `PRIMARY KEY (ticker, period_type, period_end, fetched_on)` |

### Indexes

| Name | Definition |
|---|---|
| `IDX_Shares_History_pkey` | `CREATE UNIQUE INDEX "IDX_Shares_History_pkey" ON public."IDX_Shares_History" USING btree (ticker, period_type, period_end, fetched_on)` |

## IDX_Stock_Flow_Daily

Daily trade flow per IDX code on the Regular board: the day's trades split by the side whose order came last. buy_* are the aggressive buys (the buy order came last: the buyer took the offer), sell_* the aggressive sells. The whole day, the opening and closing auctions included. Lots are as traded (not restated after a split).

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Trading date (IDX calendar). |
| `ticker` | `text` | No | — | IDX code as the source gives it, upper case: stocks, and the other traded codes (warrants, rights). |
| `market_board` | `text` | No | `'Regular'::text` | Market board of the trades. Only Regular is loaded. |
| `buy_value` | `numeric` | No | — | Value of the trades whose buy order came last (aggressive buys), the whole day. |
| `sell_value` | `numeric` | No | — | Value of the trades whose sell order came last (aggressive sells), the whole day. |
| `buy_lots` | `numeric` | No | — | Lots of the aggressive buys, as traded on that day (not restated after a split or bonus share). |
| `sell_lots` | `numeric` | No | — | Lots of the aggressive sells, as traded on that day (not restated after a split or bonus share). |
| `buy_freq` | `bigint` | Yes | — | Number of aggressive buy trades. |
| `sell_freq` | `bigint` | Yes | — | Number of aggressive sell trades. |
| `source_fetched_at` | `timestamp with time zone` | Yes | — | When the row was read from the source. |
| `ingestion_time` | `timestamp with time zone` | No | `statement_timestamp()` | Database time of the insert or the last update. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `IDX_Stock_Flow_Daily_buy_freq_check` | Check | `CHECK (buy_freq >= 0)` |
| `IDX_Stock_Flow_Daily_buy_lots_check` | Check | `CHECK (buy_lots >= 0::numeric)` |
| `IDX_Stock_Flow_Daily_buy_value_check` | Check | `CHECK (buy_value >= 0::numeric)` |
| `IDX_Stock_Flow_Daily_market_board_check` | Check | `CHECK (market_board = ANY (ARRAY['Regular'::text]))` |
| `IDX_Stock_Flow_Daily_sell_freq_check` | Check | `CHECK (sell_freq >= 0)` |
| `IDX_Stock_Flow_Daily_sell_lots_check` | Check | `CHECK (sell_lots >= 0::numeric)` |
| `IDX_Stock_Flow_Daily_sell_value_check` | Check | `CHECK (sell_value >= 0::numeric)` |
| `IDX_Stock_Flow_Daily_ticker_check` | Check | `CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''::text)` |
| `IDX_Stock_Flow_Daily_pkey` | Primary key | `PRIMARY KEY (ticker, trade_date, market_board)` |

### Indexes

| Name | Definition |
|---|---|
| `IDX_Stock_Flow_Daily_pkey` | `CREATE UNIQUE INDEX "IDX_Stock_Flow_Daily_pkey" ON public."IDX_Stock_Flow_Daily" USING btree (ticker, trade_date, market_board)` |
| `IDX_Stock_Flow_Daily_trade_date_idx` | `CREATE INDEX "IDX_Stock_Flow_Daily_trade_date_idx" ON public."IDX_Stock_Flow_Daily" USING btree (trade_date)` |

## IDX_Stock_Universe

Current Indonesian listed-security universe, ticker identity, and classifications.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `Region` | `text` | No | — | Geographic market region. |
| `Country` | `text` | No | — | Country represented by the listing. |
| `Company Name` | `text` | No | — | Issuer or company name. |
| `Ticker` | `text` | No | — | IDX ticker and primary identifier for this table. |
| `Exchange` | `text` | No | — | Exchange on which the security is listed. |
| `TradingView Symbol` | `text` | No | — | Symbol used by TradingView. |
| `TradingView URL` | `text` | No | — | TradingView instrument page URL. |
| `Security Type` | `text` | No | — | Broad security classification, TradingView's type: stock, fund (an exchange-traded fund; Type Specs etf, from 2026-11-05, EXEC-UNIVERSE-BROKER S1) or index (IHSG). |
| `Type Specs` | `text` | No | — | More specific security-type detail. |
| `Is Common Stock` | `text` | No | — | Source flag indicating whether the security is common stock. |
| `TradingView Country` | `text` | No | — | Country value used by TradingView. |
| `Currency` | `text` | No | — | Trading currency. |
| `Fundamental Currency` | `text` | No | — | Currency used for fundamental figures. |
| `ISIN` | `text` | No | — | International Securities Identification Number. |
| `Sector` | `text` | No | — | Source sector classification. 'Undefined' means the source gives no classification for the security (D02, migration 20261003_001; it replaced the placeholder '0'). It is not a real sector or industry: count it apart, never as a category of its own. |
| `Industry` | `text` | No | — | Source industry classification. 'Undefined' means the source gives no classification for the security (D02, migration 20261003_001; it replaced the placeholder '0'). It is not a real sector or industry: count it apart, never as a category of its own. |
| `price_feed_daily` | `numeric` | Yes | — | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `IDX_Stock_Universe_pkey` | Primary key | `PRIMARY KEY ("Ticker")` |

### Indexes

| Name | Definition |
|---|---|
| `IDX_Stock_Universe_pkey` | `CREATE UNIQUE INDEX "IDX_Stock_Universe_pkey" ON public."IDX_Stock_Universe" USING btree ("Ticker")` |

## IDX_Stock_Universe_History

Point-in-time (bitemporal) history of the tracked IDX_Stock_Universe attributes (Company Name, Exchange, Security Type, Type Specs, Is Common Stock, ISIN, Sector, Industry), captured by Saniti from the first capture onward. Current knowledge is recorded_to IS NULL; superseded knowledge is kept.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `history_id` | `bigint` | No | — | Row id of one version (identity only). |
| `Ticker` | `text` | No | — | IDX ticker: the entity key (several rows per ticker, one per version; history_id identifies a row). |
| `Company Name` | `text` | Yes | — | IDX_Stock_Universe.Company Name of this version. |
| `Exchange` | `text` | Yes | — | IDX_Stock_Universe.Exchange of this version. |
| `Security Type` | `text` | Yes | — | IDX_Stock_Universe.Security Type of this version. |
| `Type Specs` | `text` | Yes | — | IDX_Stock_Universe.Type Specs of this version. |
| `Is Common Stock` | `text` | Yes | — | IDX_Stock_Universe.Is Common Stock of this version. |
| `ISIN` | `text` | Yes | — | IDX_Stock_Universe.ISIN of this version. |
| `Sector` | `text` | Yes | — | IDX_Stock_Universe.Sector of this version. |
| `Industry` | `text` | Yes | — | IDX_Stock_Universe.Industry of this version. |
| `valid_from` | `date` | No | — | Effective start of this version (inclusive). FIRST_CAPTURE and CHANGE_CAPTURED rows use the Asia/Jakarta date Saniti recorded it; the true date is on or before it and unknown (valid_basis). |
| `valid_to` | `date` | Yes | — | Effective end of this version (exclusive); NULL = still in effect in this knowledge version. |
| `valid_basis` | `text` | No | — | FIRST_CAPTURE (valid_from is the first recording date; the true start is earlier and unknown), CHANGE_CAPTURED (valid_from is the date the change was recorded; the true change date is on or before it) or DOCUMENTED (a documented effective date given by a correction). |
| `available_at` | `timestamp with time zone` | No | — | When the information was available to decisions: the recording time (available_basis RECORDED) or a documented publication time (DOCUMENTED_PUBLICATION, corrections only). Point-in-time selection uses recorded time, its conservative bound. |
| `available_basis` | `text` | No | — | RECORDED or DOCUMENTED_PUBLICATION: where available_at comes from. |
| `recorded_from` | `timestamp with time zone` | No | — | When Saniti recorded this row (start of the knowledge period). |
| `recorded_to` | `timestamp with time zone` | Yes | — | When Saniti superseded this row (end of the knowledge period, exclusive); NULL = current knowledge. Superseded rows are kept. |
| `superseded_reason` | `text` | Yes | — | Why the row was superseded: CHANGE_CAPTURED, SAME_DAY_REVISION or CORRECTION; NULL for current knowledge. |
| `pit_valid_from` | `date` | Yes | — | First observation date this row applies to point in time: the later of valid_from and the Asia/Jakarta date after recorded_from (a value recorded on a date is used from the next date). EFFECTIVE_DATED joins use pit_valid_from <= date < pit_valid_to. |
| `pit_valid_to` | `date` | Yes | — | Observation date from which this row no longer applies point in time (exclusive): the earlier of valid_to and the Asia/Jakarta date after recorded_to; NULL = open. A row with pit_valid_to <= pit_valid_from applies to no date. |
| `capture_id` | `bigint` | No | — | The Reference_History_Capture_Log row of the capture or correction that wrote this row. |
| `source_provenance` | `jsonb` | No | — | How the row was written: source table, operation and capture id, the version it closes or replaces, or a correction's reason, source and superseded ids. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `IDX_Stock_Universe_History_available_basis_check` | Check | `CHECK (available_basis = ANY (ARRAY['RECORDED'::text, 'DOCUMENTED_PUBLICATION'::text]))` |
| `IDX_Stock_Universe_History_available_check` | Check | `CHECK (available_at <= recorded_from)` |
| `IDX_Stock_Universe_History_key_check` | Check | `CHECK (btrim("Ticker") <> ''::text)` |
| `IDX_Stock_Universe_History_provenance_check` | Check | `CHECK (jsonb_typeof(source_provenance) = 'object'::text)` |
| `IDX_Stock_Universe_History_recorded_check` | Check | `CHECK (recorded_to IS NULL OR recorded_to >= recorded_from)` |
| `IDX_Stock_Universe_History_superseded_check` | Check | `CHECK (recorded_to IS NULL AND superseded_reason IS NULL OR recorded_to IS NOT NULL AND (superseded_reason = ANY (ARRAY['CHANGE_CAPTURED'::text, 'SAME_DAY_REVISION'::text, 'CORRECTION'::text])))` |
| `IDX_Stock_Universe_History_valid_basis_check` | Check | `CHECK (valid_basis = ANY (ARRAY['FIRST_CAPTURE'::text, 'CHANGE_CAPTURED'::text, 'DOCUMENTED'::text]))` |
| `IDX_Stock_Universe_History_valid_check` | Check | `CHECK (valid_to IS NULL OR valid_to > valid_from)` |
| `IDX_Stock_Universe_History_capture_fkey` | Foreign key | `FOREIGN KEY (capture_id) REFERENCES "Reference_History_Capture_Log"(capture_id)` |
| `IDX_Stock_Universe_History_pkey` | Primary key | `PRIMARY KEY (history_id)` |

### Indexes

| Name | Definition |
|---|---|
| `IDX_Stock_Universe_History_no_overlap` | `CREATE INDEX "IDX_Stock_Universe_History_no_overlap" ON public."IDX_Stock_Universe_History" USING gist ("Ticker", daterange(valid_from, valid_to, '[)'::text), tstzrange(recorded_from, recorded_to, '[)'::text))` |
| `IDX_Stock_Universe_History_pkey` | `CREATE UNIQUE INDEX "IDX_Stock_Universe_History_pkey" ON public."IDX_Stock_Universe_History" USING btree (history_id)` |

## Monitoring_Feature04

Feature04 automatic/retry batch summary and notification ordering gate.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `execution_id` | `text` | No | — | Operational execution id field for Monitoring_Feature04. |
| `source_execution_id` | `text` | Yes | — | Operational source execution id field for Monitoring_Feature04. |
| `run_type` | `text` | No | — | Operational run type field for Monitoring_Feature04. |
| `trigger_source` | `text` | No | — | Operational trigger source field for Monitoring_Feature04. |
| `update_for_date` | `date` | Yes | — | Operational update for date field for Monitoring_Feature04. |
| `price_notification_required` | `boolean` | No | `true` | Operational price notification required field for Monitoring_Feature04. |
| `price_notification_sent_at` | `timestamp with time zone` | Yes | — | Operational price notification sent at field for Monitoring_Feature04. |
| `eligible_tickers` | `integer` | No | `0` | Operational eligible tickers field for Monitoring_Feature04. |
| `completed_tickers` | `integer` | No | `0` | Operational completed tickers field for Monitoring_Feature04. |
| `failed_tickers` | `integer` | No | `0` | Operational failed tickers field for Monitoring_Feature04. |
| `blocked_tickers` | `integer` | No | `0` | Operational blocked tickers field for Monitoring_Feature04. |
| `status` | `text` | No | `'OPEN'::text` | Operational status field for Monitoring_Feature04. |
| `started_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational started at field for Monitoring_Feature04. |
| `sealed_at` | `timestamp with time zone` | Yes | — | Operational sealed at field for Monitoring_Feature04. |
| `finished_at` | `timestamp with time zone` | Yes | — | Operational finished at field for Monitoring_Feature04. |
| `last_error` | `text` | Yes | — | Operational last error field for Monitoring_Feature04. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational updated at field for Monitoring_Feature04. |
| `source_monitor_table` | `text` | No | `'Monitoring_Price_ALL'::text` | Monitoring table whose Telegram delivery must precede this Feature04 result. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Monitoring_Feature04_check` | Check | `CHECK (eligible_tickers >= 0 AND completed_tickers >= 0 AND failed_tickers >= 0 AND blocked_tickers >= 0)` |
| `Monitoring_Feature04_execution_id_check` | Check | `CHECK (btrim(execution_id) <> ''::text)` |
| `Monitoring_Feature04_run_type_check` | Check | `CHECK (run_type = ANY (ARRAY['DAILY'::text, 'RECOVERY'::text, 'RETRY_TICKER'::text, 'RETRY_COLUMN'::text, 'ADHOC'::text, 'RECONCILIATION'::text]))` |
| `Monitoring_Feature04_source_monitor_table_check` | Check | `CHECK (source_monitor_table = ANY (ARRAY['Monitoring_Price_ALL'::text, 'Monitoring_Fixed_Income'::text]))` |
| `Monitoring_Feature04_status_check` | Check | `CHECK (status = ANY (ARRAY['OPEN'::text, 'READY'::text, 'PROCESSING'::text, 'SUCCESS'::text, 'PARTIAL'::text, 'NEEDS_REVIEW'::text, 'FAILED'::text, 'SKIPPED'::text]))` |
| `Monitoring_Feature04_trigger_source_check` | Check | `CHECK (trigger_source = ANY (ARRAY['SCHEDULED'::text, 'MANUAL'::text, 'TELEGRAM'::text, 'DATABASE'::text, 'RECONCILIATION'::text]))` |
| `Monitoring_Feature04_pkey` | Primary key | `PRIMARY KEY (execution_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Monitoring_Feature04_pkey` | `CREATE UNIQUE INDEX "Monitoring_Feature04_pkey" ON public."Monitoring_Feature04" USING btree (execution_id)` |
| `Monitoring_Feature04_status_idx` | `CREATE INDEX "Monitoring_Feature04_status_idx" ON public."Monitoring_Feature04" USING btree (status, updated_at)` |

## Monitoring_Feature04_Ticker

Per-ticker membership and outcome of a Feature04 execution.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `execution_id` | `text` | No | — | Operational execution id field for Monitoring_Feature04_Ticker. |
| `ticker` | `text` | No | — | Operational ticker field for Monitoring_Feature04_Ticker. |
| `timeframe` | `text` | No | `'Daily'::text` | Operational timeframe field for Monitoring_Feature04_Ticker. |
| `required_generation` | `bigint` | No | — | Operational required generation field for Monitoring_Feature04_Ticker. |
| `requested_columns` | `ARRAY` | Yes | — | Operational requested columns field for Monitoring_Feature04_Ticker. |
| `status` | `text` | No | `'PENDING'::text` | Operational status field for Monitoring_Feature04_Ticker. |
| `completed_generation` | `bigint` | Yes | — | Operational completed generation field for Monitoring_Feature04_Ticker. |
| `retry_request_id` | `uuid` | Yes | — | Operational retry request id field for Monitoring_Feature04_Ticker. |
| `last_error_code` | `text` | Yes | — | Operational last error code field for Monitoring_Feature04_Ticker. |
| `last_error` | `text` | Yes | — | Operational last error field for Monitoring_Feature04_Ticker. |
| `started_at` | `timestamp with time zone` | Yes | — | Operational started at field for Monitoring_Feature04_Ticker. |
| `finished_at` | `timestamp with time zone` | Yes | — | Operational finished at field for Monitoring_Feature04_Ticker. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Operational updated at field for Monitoring_Feature04_Ticker. |
| `asset_type` | `text` | No | — | Universe-derived asset class: equity from IDX_Stock_Universe; bonds from Universe_Fixed_income. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Monitoring_Feature04_Ticker_asset_type_check` | Check | `CHECK (asset_type = ANY (ARRAY['equity'::text, 'bonds'::text]))` |
| `Monitoring_Feature04_Ticker_required_generation_check` | Check | `CHECK (required_generation >= 0)` |
| `Monitoring_Feature04_Ticker_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'SUCCESS'::text, 'FAILED'::text, 'BLOCKED'::text, 'SUPERSEDED'::text]))` |
| `Monitoring_Feature04_Ticker_timeframe_check` | Check | `CHECK (timeframe = 'Daily'::text)` |
| `Monitoring_Feature04_Ticker_execution_id_fkey` | Foreign key | `FOREIGN KEY (execution_id) REFERENCES "Monitoring_Feature04"(execution_id) ON DELETE CASCADE` |
| `Monitoring_Feature04_Ticker_retry_fkey` | Foreign key | `FOREIGN KEY (retry_request_id) REFERENCES "Feature04_Retry_Request"(request_id)` |
| `Monitoring_Feature04_Ticker_pkey` | Primary key | `PRIMARY KEY (execution_id, asset_type, ticker, timeframe)` |

### Indexes

| Name | Definition |
|---|---|
| `Monitoring_Feature04_Ticker_pending_idx` | `CREATE INDEX "Monitoring_Feature04_Ticker_pending_idx" ON public."Monitoring_Feature04_Ticker" USING btree (asset_type, ticker, timeframe, required_generation) WHERE (status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text]))` |
| `Monitoring_Feature04_Ticker_pkey` | `CREATE UNIQUE INDEX "Monitoring_Feature04_Ticker_pkey" ON public."Monitoring_Feature04_Ticker" USING btree (execution_id, asset_type, ticker, timeframe)` |

## Monitoring_Fixed_Income

One market-specific fixed-income daily or recovery execution summary.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `execution_id` | `uuid` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `run_type` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `trigger_source` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `target_date` | `date` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `timeframe` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `started_at` | `timestamp with time zone` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `finished_at` | `timestamp with time zone` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `expected_series` | `integer` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `queried_series` | `integer` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `updated_series` | `integer` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `missing_series` | `integer` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `missing_series_list` | `jsonb` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `status` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `last_error` | `text` | Yes | — | Physical source or operational column; source-specific semantic review remains open. |
| `service_name` | `text` | Yes | — | Physical source or operational column; source-specific semantic review remains open. |
| `created_at` | `timestamp with time zone` | No | `statement_timestamp()` | Physical source or operational column; source-specific semantic review remains open. |
| `market_code` | `text` | Yes | — | Market processed by the execution. |
| `final_series` | `integer` | No | `0` | Number of exact-date final series verified. |
| `changed_series` | `integer` | No | `0` | Number of material source payload changes. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Monitoring_Fixed_Income_final_counts_check` | Check | `CHECK (final_series >= 0 AND changed_series >= 0 AND final_series <= queried_series AND changed_series <= final_series)` |
| `Monitoring_Fixed_Income_market_fkey` | Foreign key | `FOREIGN KEY (market_code) REFERENCES "Fixed_Income_Market_Schedule"(market_code)` |
| `Monitoring_Fixed_Income_pkey` | Primary key | `PRIMARY KEY (execution_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Monitoring_Fixed_Income_market_target_idx` | `CREATE INDEX "Monitoring_Fixed_Income_market_target_idx" ON public."Monitoring_Fixed_Income" USING btree (market_code, target_date DESC, started_at DESC)` |
| `Monitoring_Fixed_Income_pkey` | `CREATE UNIQUE INDEX "Monitoring_Fixed_Income_pkey" ON public."Monitoring_Fixed_Income" USING btree (execution_id)` |
| `monitoring_fixed_income_target_idx` | `CREATE INDEX monitoring_fixed_income_target_idx ON public."Monitoring_Fixed_Income" USING btree (target_date, run_type, started_at DESC)` |

## Monitoring_Price_ALL

Per-execution grouped outcomes and completeness of DAILY and RECOVERY price runs.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `id` | `bigint` | No | — | Generated monitoring-row identifier. |
| `exchange` | `text` | No | — | Exchange copied from IDX_Stock_Universe for the monitored group. |
| `asset_type` | `text` | No | — | Security Type copied from IDX_Stock_Universe for the monitored group. |
| `timeframe` | `text` | No | `'1d'::text` | TradingView interval; fixed to 1d. |
| `run_type` | `text` | No | — | Scheduled phase: DAILY at 17:00 WIB or RECOVERY at 06:00 WIB. |
| `expected_symbols` | `integer` | No | — | Distinct universe tickers in the exchange and asset-type group at run time. |
| `queried_symbols` | `integer` | No | — | Symbols sent to TradingView during this run. |
| `updated_symbols` | `integer` | No | — | Symbols verified in the price table after bulk upsert. |
| `missing_symbols` | `integer` | No | — | Queried symbols still missing after this run. |
| `missing_symbol_list` | `jsonb` | No | `'[]'::jsonb` | JSON array of tickers still missing after this run. |
| `update_for_date` | `date` | No | — | Trading date targeted by the run. |
| `run_time` | `timestamp with time zone` | No | — | UTC timestamp when the run started; display in Asia/Jakarta when needed. |
| `finished_at` | `timestamp with time zone` | No | — | UTC timestamp when the run completed. |
| `attempt_count` | `smallint` | No | — | Automation attempt number: 1 for DAILY and 2 for RECOVERY. |
| `status` | `text` | No | — | Run result: SUCCESS, PARTIAL, FAILED, SKIPPED, or NEEDS_REVIEW. |
| `last_error` | `text` | Yes | — | Condensed failure detail when a run did not fully succeed. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | UTC timestamp when the monitoring row was first created. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | UTC timestamp when the monitoring row was last refreshed. |
| `execution_id` | `text` | No | — | Unique identifier shared by all asset-type rows written by one service execution. |
| `trigger_source` | `text` | No | — | Execution origin inferred by the service: SCHEDULED or MANUAL. |
| `query_time` | `timestamp with time zone` | No | — | UTC time immediately before the TradingView request begins. |
| `no_trade_symbols` | `integer` | No | `0` | Symbols TradingView answered without a bar on the target date while other symbols of the exchange got that date's bar: no trade that day, not a fetch failure; not counted in missing_symbols. |
| `no_trade_symbol_list` | `jsonb` | No | `'[]'::jsonb` | The tickers counted in no_trade_symbols. |
| `no_trade_contradicted` | `jsonb` | No | `'[]'::jsonb` | Earlier no-trade (date, ticker) pairs that IDX_Broker_Summary later shows traded on the Regular board while no price row exists for that date: a real price gap, reported once by the run that found it. |
| `market_cap_symbols` | `integer` | Yes | — | Symbols of the group whose price row of update_for_date holds a market_cap after the run. |
| `free_float_symbols` | `integer` | Yes | — | Symbols of the group whose price row of update_for_date holds a free_float_pct after the run. |
| `market_cap_lost_list` | `jsonb` | Yes | — | Tickers of the group with a market_cap on their previous stored session but none on update_for_date (a change at TradingView or a session mismatch); the tickers that never had one are not listed. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Monitoring_Price_ALL_attempt_check` | Check | `CHECK (run_type = 'DAILY'::text AND attempt_count = 1 OR run_type = 'RECOVERY'::text AND attempt_count = 2)` |
| `Monitoring_Price_ALL_counts_check` | Check | `CHECK (expected_symbols >= 0 AND queried_symbols >= 0 AND updated_symbols >= 0 AND missing_symbols >= 0 AND queried_symbols <= expected_symbols AND updated_symbols <= queried_symbols AND (missing_symbols + no_trade_symbols) = (queried_symbols - updated_symbols))` |
| `Monitoring_Price_ALL_finished_check` | Check | `CHECK (finished_at >= run_time)` |
| `Monitoring_Price_ALL_free_float_symbols_check` | Check | `CHECK (free_float_symbols >= 0)` |
| `Monitoring_Price_ALL_market_cap_symbols_check` | Check | `CHECK (market_cap_symbols >= 0)` |
| `Monitoring_Price_ALL_missing_list_check` | Check | `CHECK (jsonb_typeof(missing_symbol_list) = 'array'::text)` |
| `Monitoring_Price_ALL_no_trade_contradicted_check` | Check | `CHECK (jsonb_typeof(no_trade_contradicted) = 'array'::text)` |
| `Monitoring_Price_ALL_no_trade_list_check` | Check | `CHECK (jsonb_array_length(no_trade_symbol_list) = no_trade_symbols)` |
| `Monitoring_Price_ALL_no_trade_symbol_list_check` | Check | `CHECK (jsonb_typeof(no_trade_symbol_list) = 'array'::text)` |
| `Monitoring_Price_ALL_no_trade_symbols_check` | Check | `CHECK (no_trade_symbols >= 0)` |
| `Monitoring_Price_ALL_run_type_check` | Check | `CHECK (run_type = ANY (ARRAY['DAILY'::text, 'RECOVERY'::text]))` |
| `Monitoring_Price_ALL_status_check` | Check | `CHECK (status = ANY (ARRAY['SUCCESS'::text, 'PARTIAL'::text, 'FAILED'::text, 'SKIPPED'::text, 'NEEDS_REVIEW'::text]))` |
| `Monitoring_Price_ALL_timeframe_check` | Check | `CHECK (timeframe = '1d'::text)` |
| `Monitoring_Price_ALL_trigger_source_check` | Check | `CHECK (trigger_source = ANY (ARRAY['SCHEDULED'::text, 'MANUAL'::text]))` |
| `Monitoring_Price_ALL_pkey` | Primary key | `PRIMARY KEY (id)` |
| `Monitoring_Price_ALL_execution_key` | Unique | `UNIQUE (execution_id, exchange, asset_type, timeframe)` |

### Indexes

| Name | Definition |
|---|---|
| `Monitoring_Price_ALL_date_status_idx` | `CREATE INDEX "Monitoring_Price_ALL_date_status_idx" ON public."Monitoring_Price_ALL" USING btree (update_for_date DESC, status)` |
| `Monitoring_Price_ALL_execution_idx` | `CREATE INDEX "Monitoring_Price_ALL_execution_idx" ON public."Monitoring_Price_ALL" USING btree (update_for_date DESC, query_time DESC)` |
| `Monitoring_Price_ALL_execution_key` | `CREATE UNIQUE INDEX "Monitoring_Price_ALL_execution_key" ON public."Monitoring_Price_ALL" USING btree (execution_id, exchange, asset_type, timeframe)` |
| `Monitoring_Price_ALL_pkey` | `CREATE UNIQUE INDEX "Monitoring_Price_ALL_pkey" ON public."Monitoring_Price_ALL" USING btree (id)` |

## Monitoring_Stockbit_Update

One row per round of the stockbit-updater service: mode, status, token expiry, Broker Summary dates and rows loaded, Feature 02/03/05/06 and INDEX refresh results, Stockbit corporate action and insider reload, error.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `execution_id` | `uuid` | No | — | Round id, also the Telegram delivery key. |
| `mode` | `text` | No | — | APPLY (load and refresh) or VERIFY (fetch one stored date and compare, no write). |
| `status` | `text` | No | — | RUNNING, SUCCESS or FAILED. |
| `started_at` | `timestamp with time zone` | No | — | Start of the round. |
| `finished_at` | `timestamp with time zone` | Yes | — | End of the round. |
| `deployment_id` | `text` | Yes | — | Railway deployment that ran the round. |
| `token_expires_at` | `timestamp with time zone` | Yes | — | Expiry (JWT exp) of the Stockbit token the round used; the token itself is never stored. |
| `broker` | `jsonb` | Yes | — | Broker Summary step result: symbols, dates, per-date rows (VERIFY: comparison counts). |
| `broker_dates` | `jsonb` | Yes | — | Trade dates the round loaded into IDX_Broker_Summary. |
| `broker_rows` | `bigint` | Yes | — | Rows loaded into IDX_Broker_Summary. |
| `features` | `jsonb` | Yes | — | Feature 05/02/03/06 refresh: changed dates and counts. |
| `index_result` | `jsonb` | Yes | — | INDEX tables refresh result or why it was skipped. |
| `events` | `jsonb` | Yes | — | Stockbit corporate action and insider reconcile counts. |
| `last_error` | `text` | Yes | — | Error that ended the round. |
| `updated_at` | `timestamp with time zone` | No | `now()` | Last change of the row; while status is RUNNING also the round's heartbeat, stamped every 60 seconds by the live updater process (a RUNNING row not stamped for 10 minutes is a round whose process died). |
| `stock_lists` | `jsonb` | Yes | — | Stock list step result (EXEC-STOCK-CATALOG): the round summary of apply_stock_list_snapshot, or the warning when the step was refused or failed (the round stays SUCCESS). |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Monitoring_Stockbit_Update_broker_rows_check` | Check | `CHECK (broker_rows >= 0)` |
| `Monitoring_Stockbit_Update_check` | Check | `CHECK (finished_at IS NULL OR finished_at >= started_at)` |
| `Monitoring_Stockbit_Update_check1` | Check | `CHECK ((status = 'RUNNING'::text) = (finished_at IS NULL))` |
| `Monitoring_Stockbit_Update_mode_check` | Check | `CHECK (mode = ANY (ARRAY['APPLY'::text, 'VERIFY'::text]))` |
| `Monitoring_Stockbit_Update_status_check` | Check | `CHECK (status = ANY (ARRAY['RUNNING'::text, 'SUCCESS'::text, 'FAILED'::text]))` |
| `Monitoring_Stockbit_Update_pkey` | Primary key | `PRIMARY KEY (execution_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Monitoring_Stockbit_Update_pkey` | `CREATE UNIQUE INDEX "Monitoring_Stockbit_Update_pkey" ON public."Monitoring_Stockbit_Update" USING btree (execution_id)` |
| `Monitoring_Stockbit_Update_started_idx` | `CREATE INDEX "Monitoring_Stockbit_Update_started_idx" ON public."Monitoring_Stockbit_Update" USING btree (started_at DESC)` |

## Price_Fixed_Income

Final daily fixed-income OHLC observations with source-bar and market-close finality evidence.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `Country` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `instrument_name` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `ticker` | `character varying` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `tradingview_symbol` | `character varying` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `date` | `date` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `open` | `numeric` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `high` | `numeric` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `low` | `numeric` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `close` | `numeric` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `volume` | `numeric` | Yes | — | Physical source or operational column; source-specific semantic review remains open. |
| `source` | `character varying` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `query_date` | `date` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `ingestion_time` | `timestamp with time zone` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `metric_type` | `character varying` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `value_unit` | `character varying` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `Timeframe` | `character varying` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `source_bar_time` | `timestamp with time zone` | Yes | — | Original TradingView daily bar timestamp. |
| `market_close_at` | `timestamp with time zone` | No | — | Configured market close instant for the observation date. |
| `is_final` | `boolean` | No | `false` | Whether the exact daily candle was accepted after market close. |
| `finalized_at` | `timestamp with time zone` | No | — | Time this exact final candle was verified. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Price_Fixed_Income_finality_check` | Check | `CHECK (NOT is_final OR finalized_at >= market_close_at)` |
| `Price_Fixed_Income_metric_type_check` | Check | `CHECK (metric_type::text = ANY (ARRAY['price'::character varying, 'yield_to_maturity'::character varying]::text[]))` |
| `Price_Fixed_Income_universe_fkey` | Foreign key | `FOREIGN KEY (ticker, metric_type) REFERENCES "Universe_Fixed_income"(ticker, metric_type)` |
| `Price_Fixed_Income_pkey` | Primary key | `PRIMARY KEY (tradingview_symbol, date, metric_type, "Timeframe")` |

### Indexes

| Name | Definition |
|---|---|
| `Price_Fixed_Income_date_idx` | `CREATE INDEX "Price_Fixed_Income_date_idx" ON public."Price_Fixed_Income" USING btree (date)` |
| `Price_Fixed_Income_final_market_idx` | `CREATE INDEX "Price_Fixed_Income_final_market_idx" ON public."Price_Fixed_Income" USING btree ("Country", date DESC, ticker, metric_type) WHERE (is_final AND (("Timeframe")::text = '1D'::text))` |
| `Price_Fixed_Income_pkey` | `CREATE UNIQUE INDEX "Price_Fixed_Income_pkey" ON public."Price_Fixed_Income" USING btree (tradingview_symbol, date, metric_type, "Timeframe")` |
| `Price_Fixed_Income_ticker_metric_idx` | `CREATE INDEX "Price_Fixed_Income_ticker_metric_idx" ON public."Price_Fixed_Income" USING btree (ticker, metric_type)` |

## Price_Stock_Indonesia_IDX

Final daily Indonesian equity OHLCV observations with market-close finality evidence. Includes universe-classified benchmark indices: missing index volume is NULL, and index price levels are in points.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `company_name` | `text` | No | — | Listed company name. |
| `ticker` | `character varying` | No | — | Four-character IDX ticker. |
| `tradingview_symbol` | `character varying` | No | — | TradingView exchange-qualified symbol. |
| `date` | `date` | No | — | Trading date represented by the price row. |
| `open` | `numeric` | No | — | Opening price. |
| `high` | `numeric` | No | — | Highest price. |
| `low` | `numeric` | No | — | Lowest price. |
| `close` | `numeric` | No | — | Closing price. |
| `volume` | `numeric` | Yes | — | Trading volume reported by the source. |
| `source` | `character varying` | No | — | Price data source. |
| `query_date` | `date` | No | — | Date the source data was queried. |
| `timeframe` | `character varying` | No | — | Price-series interval. |
| `ingestion_time` | `timestamp with time zone` | Yes | `statement_timestamp()` | Timezone-aware database statement time of the latest successful insert or upsert; null for historical rows whose exact ingestion time is unknown. |
| `market_code` | `text` | No | — | Configured equity market partition. |
| `source_bar_time` | `timestamp with time zone` | Yes | — | Original TradingView daily bar timestamp. |
| `market_close_at` | `timestamp with time zone` | No | — | Configured close instant for the observation date. |
| `is_final` | `boolean` | No | `false` | Whether the exact Daily candle was accepted after finality delay. |
| `finalized_at` | `timestamp with time zone` | No | — | Time this completed candle was verified. |
| `market_cap` | `numeric` | Yes | — | Market capitalisation on this date. TV_DAILY: TradingView regular_close x total_shares_outstanding_calculated (else total_shares_outstanding), kept only when regular_close_time is this date and regular_close equals this row's close (equal to TradingView market_cap_calc after the close). TV_FQ_HISTORY / TV_FY_HISTORY: TradingView split-adjusted close x the share count of the quarter (or, when no quarter applies, the year) in force since its period end, both from one TradingView basis, so the value is right even where the stored close is on an older scale. Unchanged by splits. |
| `market_cap_source` | `text` | Yes | — | Where market_cap comes from: TV_DAILY (the day's TradingView value), TV_FQ_HISTORY (quarter-end share count) or TV_FY_HISTORY (year-end share count, used where no quarter applies). |
| `free_float_pct` | `numeric` | Yes | — | Free float on this date as TradingView defines it: float shares / shares outstanding x 100 (it may differ from the IDX definition, for example where large holders below control are left out). TV_DAILY: the day's values; TV_FY_HISTORY: the year-end values in force since the year end. |
| `free_float_source` | `text` | Yes | — | Where free_float_pct comes from: TV_DAILY or TV_FY_HISTORY. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Price_Stock_Indonesia_IDX_finality_check` | Check | `CHECK (NOT is_final OR finalized_at >= market_close_at)` |
| `Price_Stock_Indonesia_IDX_free_float_check` | Check | `CHECK ((free_float_pct IS NULL) = (free_float_source IS NULL) AND (free_float_pct IS NULL OR free_float_pct > 0::numeric AND free_float_pct <= 100::numeric AND (free_float_source = ANY (ARRAY['TV_DAILY'::text, 'TV_FY_HISTORY'::text]))))` |
| `Price_Stock_Indonesia_IDX_market_cap_check` | Check | `CHECK ((market_cap IS NULL) = (market_cap_source IS NULL) AND (market_cap IS NULL OR market_cap > 0::numeric AND (market_cap_source = ANY (ARRAY['TV_DAILY'::text, 'TV_FQ_HISTORY'::text, 'TV_FY_HISTORY'::text]))))` |
| `price_stock_indonesia_IDX_check` | Check | `CHECK (low <= open AND open <= high)` |
| `price_stock_indonesia_IDX_check1` | Check | `CHECK (low <= close AND close <= high)` |
| `price_stock_indonesia_IDX_close_check` | Check | `CHECK (close >= 0::numeric)` |
| `price_stock_indonesia_IDX_high_check` | Check | `CHECK (high >= 0::numeric)` |
| `price_stock_indonesia_IDX_low_check` | Check | `CHECK (low >= 0::numeric)` |
| `price_stock_indonesia_IDX_open_check` | Check | `CHECK (open >= 0::numeric)` |
| `price_stock_indonesia_IDX_volume_check` | Check | `CHECK (volume >= 0::numeric)` |
| `Price_Stock_Indonesia_IDX_market_fkey` | Foreign key | `FOREIGN KEY (market_code) REFERENCES "Equity_Market_Schedule"(market_code)` |
| `Price_Stock_Indonesia_IDX_pkey` | Primary key | `PRIMARY KEY (ticker, date)` |

### Indexes

| Name | Definition |
|---|---|
| `Price_Stock_Indonesia_IDX_date_idx` | `CREATE INDEX "Price_Stock_Indonesia_IDX_date_idx" ON public."Price_Stock_Indonesia_IDX" USING btree (date)` |
| `Price_Stock_Indonesia_IDX_final_idx` | `CREATE INDEX "Price_Stock_Indonesia_IDX_final_idx" ON public."Price_Stock_Indonesia_IDX" USING btree (ticker, date DESC) WHERE (is_final AND ((timeframe)::text = 'Daily'::text))` |
| `Price_Stock_Indonesia_IDX_pkey` | `CREATE UNIQUE INDEX "Price_Stock_Indonesia_IDX_pkey" ON public."Price_Stock_Indonesia_IDX" USING btree (ticker, date)` |

## Reference_History_Capture_Log

One row per capture of IDX_Stock_Universe or IDX_Broker_Profile into its history (trigger, initial, manual or correction): changed and new versions, keys absent from the load, and the error of a failed capture.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `capture_id` | `bigint` | No | — | Identity of one capture or correction. |
| `source_table` | `text` | No | — | IDX_Stock_Universe or IDX_Broker_Profile. |
| `trigger_operation` | `text` | No | — | INSERT, UPDATE, DELETE or TRUNCATE (trigger), INITIAL (migration), MANUAL, or CORRECTION. |
| `captured_at` | `timestamp with time zone` | No | `now()` | Transaction time of the capture; the recorded_from of the rows it wrote. |
| `status` | `text` | No | — | CAPTURED (versions written), NO_CHANGE, or FAILED (error set; the reference load itself succeeded). |
| `source_rows` | `integer` | Yes | — | Rows in the source table at capture time. |
| `versions_changed` | `integer` | Yes | — | Versions superseded (changed attributes, or overlapped by a correction). |
| `versions_opened` | `integer` | Yes | — | Versions written for new keys, reappearing keys or correction remainders. |
| `absent_entities` | `integer` | Yes | — | Keys with an open version but no source row: counted only, never closed. |
| `absent_examples` | `ARRAY` | No | `'{}'::text[]` | Up to 20 of the absent keys. |
| `error` | `text` | Yes | — | SQLSTATE and message of a failed capture; NULL otherwise. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Reference_History_Capture_Log_operation_check` | Check | `CHECK (trigger_operation = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text, 'TRUNCATE'::text, 'INITIAL'::text, 'MANUAL'::text, 'CORRECTION'::text]))` |
| `Reference_History_Capture_Log_source_check` | Check | `CHECK (source_table = ANY (ARRAY['IDX_Stock_Universe'::text, 'IDX_Broker_Profile'::text]))` |
| `Reference_History_Capture_Log_status_check` | Check | `CHECK ((status = ANY (ARRAY['CAPTURED'::text, 'NO_CHANGE'::text])) AND error IS NULL OR status = 'FAILED'::text AND error IS NOT NULL)` |
| `Reference_History_Capture_Log_pkey` | Primary key | `PRIMARY KEY (capture_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Reference_History_Capture_Log_pkey` | `CREATE UNIQUE INDEX "Reference_History_Capture_Log_pkey" ON public."Reference_History_Capture_Log" USING btree (capture_id)` |

## Stock_List

The Stockbit stock groups (KONGLO: companies Stockbit links to one owner or controller) and Indeks lists (indices) the user chose, one row per list with its plain Indonesian definition, review status and, for indices that carry it in their name, the expected member count.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `list_key` | `text` | No | — | List key: list_kind, a colon and the Stockbit id (INDEX:554 = BISNIS-27, KONGLO:13 = Danantara). |
| `list_kind` | `text` | No | — | INDEX (Stockbit Indeks list that is a stock index) or KONGLO (Stockbit stock group). |
| `source_id` | `text` | No | — | Stockbit id: the Indeks subsector id or the KONGLO catalog id. |
| `code` | `text` | No | — | Stockbit code of the list (symbol of an index, catalog_code of a group). |
| `name` | `text` | No | — | Display name as on Stockbit. |
| `definition` | `text` | No | — | Plain Indonesian definition of the list for people and the AI. |
| `semantic_review_status` | `text` | No | — | SOURCE_CHECKED (checked against a public source 2026-11-02), INFERRED (not checked) or VERIFIED (reviewed by the user). |
| `expected_count` | `integer` | Yes | — | Member count the index carries in its name (LQ45 = 45); a round with another count is refused. |
| `sort_order` | `integer` | No | — | Display order: Stockbit's order of the Indeks lists and of the groups. |
| `is_enabled` | `boolean` | No | `true` | The round loads the list; a disabled list is neither fetched nor changed. |
| `member_count` | `integer` | Yes | — | Members in the last complete round. |
| `first_seen_at` | `timestamp with time zone` | Yes | — | Time of the first complete round that loaded the list. |
| `last_seen_at` | `timestamp with time zone` | Yes | — | Time of the last complete round that loaded the list. |
| `created_at` | `timestamp with time zone` | No | `now()` | Row creation time. |
| `updated_at` | `timestamp with time zone` | No | `now()` | Last change of the row. |
| `definition_en` | `text` | No | — | Plain English definition of the list, the translation of definition; shown by the Screener as the list's tooltip. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Stock_List_definition_en_check` | Check | `CHECK (btrim(definition_en) <> ''::text)` |
| `Stock_List_expected_check` | Check | `CHECK (expected_count IS NULL OR list_kind = 'INDEX'::text AND expected_count > 0)` |
| `Stock_List_key_check` | Check | `CHECK (source_id ~ '^[0-9]{1,20}$'::text AND list_key = ((list_kind || ':'::text) || source_id))` |
| `Stock_List_kind_check` | Check | `CHECK (list_kind = ANY (ARRAY['INDEX'::text, 'KONGLO'::text]))` |
| `Stock_List_member_count_check` | Check | `CHECK (member_count IS NULL OR member_count > 0)` |
| `Stock_List_review_check` | Check | `CHECK (semantic_review_status = ANY (ARRAY['INFERRED'::text, 'SOURCE_CHECKED'::text, 'VERIFIED'::text]))` |
| `Stock_List_seen_check` | Check | `CHECK ((first_seen_at IS NULL) = (last_seen_at IS NULL) AND (last_seen_at IS NULL OR last_seen_at >= first_seen_at))` |
| `Stock_List_text_check` | Check | `CHECK (btrim(code) <> ''::text AND btrim(name) <> ''::text AND btrim(definition) <> ''::text)` |
| `Stock_List_pkey` | Primary key | `PRIMARY KEY (list_key)` |

### Indexes

| Name | Definition |
|---|---|
| `Stock_List_pkey` | `CREATE UNIQUE INDEX "Stock_List_pkey" ON public."Stock_List" USING btree (list_key)` |

## Stock_List_Load_Log

One row per stock list round of stockbit-updater: SUCCESS (members changed), NO_CHANGE or FAILED (nothing written, error says why), counts, the changes per list and the lists Stockbit shows outside the 66 chosen.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `run_id` | `bigint` | No | — | Identity of one round. |
| `execution_id` | `uuid` | Yes | — | Monitoring_Stockbit_Update round that ran it. |
| `started_at` | `timestamp with time zone` | No | `statement_timestamp()` | Start of the round. |
| `finished_at` | `timestamp with time zone` | Yes | — | End of the round. |
| `status` | `text` | No | — | SUCCESS (members changed or a first capture), NO_CHANGE, or FAILED (nothing written). |
| `lists_applied` | `integer` | Yes | — | Lists written by the round. |
| `members` | `integer` | Yes | — | Members over all lists after the round. |
| `added` | `integer` | Yes | — | List and ticker pairs that entered (a first capture counts all its members). |
| `removed` | `integer` | Yes | — | List and ticker pairs that left. |
| `changes` | `jsonb` | No | `'{}'::jsonb` | JSON per changed list: name and added/removed tickers, or first_capture with the member count. |
| `unlisted` | `jsonb` | No | `'[]'::jsonb` | JSON array of lists Stockbit showed outside the 66 chosen (reported, never loaded). |
| `error` | `text` | Yes | — | Why a FAILED round wrote nothing (the token is never stored). |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Stock_List_Load_Log_error_check` | Check | `CHECK ((status = 'FAILED'::text) = (error IS NOT NULL AND btrim(error) <> ''::text))` |
| `Stock_List_Load_Log_finished_check` | Check | `CHECK (finished_at IS NULL OR finished_at >= started_at)` |
| `Stock_List_Load_Log_json_check` | Check | `CHECK (jsonb_typeof(changes) = 'object'::text AND jsonb_typeof(unlisted) = 'array'::text)` |
| `Stock_List_Load_Log_status_check` | Check | `CHECK (status = ANY (ARRAY['SUCCESS'::text, 'NO_CHANGE'::text, 'FAILED'::text]))` |
| `Stock_List_Load_Log_pkey` | Primary key | `PRIMARY KEY (run_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Stock_List_Load_Log_pkey` | `CREATE UNIQUE INDEX "Stock_List_Load_Log_pkey" ON public."Stock_List_Load_Log" USING btree (run_id)` |

## Stock_List_Member

Current members of each Stock_List as Stockbit showed them in the last complete stockbit-updater round: one row per list and ticker, with Stockbit's order and name. A ticker may be in several lists and need not be in IDX_Stock_Universe (suspended stocks stay listed).

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `list_key` | `text` | No | — | The list (Stock_List.list_key). |
| `Ticker` | `text` | No | — | Ticker as Stockbit gives it; not necessarily in IDX_Stock_Universe. |
| `source_order` | `integer` | No | — | Position of the ticker in Stockbit's answer for the list. |
| `source_name` | `text` | Yes | — | Company name as Stockbit gives it. |
| `first_seen_date` | `date` | No | — | Asia/Jakarta date of the round that first saw the ticker in the list in its current membership. |
| `last_seen_date` | `date` | No | — | Asia/Jakarta date of the last complete round that saw it. |
| `run_id` | `bigint` | No | — | Stock_List_Load_Log round that last wrote the row. |
| `updated_at` | `timestamp with time zone` | No | — | Time of that round. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Stock_List_Member_dates_check` | Check | `CHECK (last_seen_date >= first_seen_date)` |
| `Stock_List_Member_order_check` | Check | `CHECK (source_order > 0)` |
| `Stock_List_Member_ticker_check` | Check | `CHECK ("Ticker" ~ '^[A-Z0-9][A-Z0-9-]{0,15}$'::text)` |
| `Stock_List_Member_list_fkey` | Foreign key | `FOREIGN KEY (list_key) REFERENCES "Stock_List"(list_key)` |
| `Stock_List_Member_run_fkey` | Foreign key | `FOREIGN KEY (run_id) REFERENCES "Stock_List_Load_Log"(run_id)` |
| `Stock_List_Member_pkey` | Primary key | `PRIMARY KEY (list_key, "Ticker")` |

### Indexes

| Name | Definition |
|---|---|
| `Stock_List_Member_pkey` | `CREATE UNIQUE INDEX "Stock_List_Member_pkey" ON public."Stock_List_Member" USING btree (list_key, "Ticker")` |

## Stock_List_Member_History

Point-in-time membership of each Stockbit list and ticker recorded by Saniti from its first capture onward: valid_from/valid_to effective interval, recorded_from/recorded_to knowledge interval, pit_valid_from/pit_valid_to the validity a dated join uses. Holds nothing before the first capture.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `history_id` | `bigint` | No | — | Row id of one version (identity only). |
| `list_key` | `text` | No | — | The list (Stock_List.list_key). |
| `Ticker` | `text` | No | — | Ticker as Stockbit gives it. |
| `valid_from` | `date` | No | — | Effective start of the membership (inclusive): the Asia/Jakarta date the round recorded it; the true date is on or before it (valid_basis). |
| `valid_to` | `date` | Yes | — | Effective end (exclusive): the date the round recorded the ticker gone; NULL = still a member in this knowledge version. |
| `valid_basis` | `text` | No | — | FIRST_CAPTURE (the list's first round; the true start is earlier and unknown), CHANGE_CAPTURED (the date the change was recorded) or DOCUMENTED (a documented effective date given by a correction). |
| `available_at` | `timestamp with time zone` | No | — | When the information was available to decisions: the recording time (RECORDED) or a documented publication time. |
| `available_basis` | `text` | No | — | RECORDED or DOCUMENTED_PUBLICATION. |
| `recorded_from` | `timestamp with time zone` | No | — | When Saniti recorded this row. |
| `recorded_to` | `timestamp with time zone` | Yes | — | When Saniti superseded this row; NULL = current knowledge. Superseded rows are kept. |
| `superseded_reason` | `text` | Yes | — | CHANGE_CAPTURED, SAME_DAY_REVISION or CORRECTION. |
| `pit_valid_from` | `date` | Yes | — | First observation date the row applies to point in time: the later of valid_from and the Asia/Jakarta date after recorded_from. Dated joins use pit_valid_from <= date < pit_valid_to. |
| `pit_valid_to` | `date` | Yes | — | Observation date from which the row no longer applies (exclusive): the earlier of valid_to and the Asia/Jakarta date after recorded_to; NULL = open. |
| `run_id` | `bigint` | No | — | Stock_List_Load_Log round that wrote the row. |
| `source_provenance` | `jsonb` | No | — | How the row was written: source, round and the version it closes. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Stock_List_Member_History_available_basis_check` | Check | `CHECK (available_basis = ANY (ARRAY['RECORDED'::text, 'DOCUMENTED_PUBLICATION'::text]))` |
| `Stock_List_Member_History_available_check` | Check | `CHECK (available_at <= recorded_from)` |
| `Stock_List_Member_History_provenance_check` | Check | `CHECK (jsonb_typeof(source_provenance) = 'object'::text)` |
| `Stock_List_Member_History_recorded_check` | Check | `CHECK (recorded_to IS NULL OR recorded_to >= recorded_from)` |
| `Stock_List_Member_History_superseded_check` | Check | `CHECK (recorded_to IS NULL AND superseded_reason IS NULL OR recorded_to IS NOT NULL AND (superseded_reason = ANY (ARRAY['CHANGE_CAPTURED'::text, 'SAME_DAY_REVISION'::text, 'CORRECTION'::text])))` |
| `Stock_List_Member_History_ticker_check` | Check | `CHECK ("Ticker" ~ '^[A-Z0-9][A-Z0-9-]{0,15}$'::text)` |
| `Stock_List_Member_History_valid_basis_check` | Check | `CHECK (valid_basis = ANY (ARRAY['FIRST_CAPTURE'::text, 'CHANGE_CAPTURED'::text, 'DOCUMENTED'::text]))` |
| `Stock_List_Member_History_valid_check` | Check | `CHECK (valid_to IS NULL OR valid_to > valid_from)` |
| `Stock_List_Member_History_list_fkey` | Foreign key | `FOREIGN KEY (list_key) REFERENCES "Stock_List"(list_key)` |
| `Stock_List_Member_History_run_fkey` | Foreign key | `FOREIGN KEY (run_id) REFERENCES "Stock_List_Load_Log"(run_id)` |
| `Stock_List_Member_History_pkey` | Primary key | `PRIMARY KEY (history_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Stock_List_Member_History_no_overlap` | `CREATE INDEX "Stock_List_Member_History_no_overlap" ON public."Stock_List_Member_History" USING gist (list_key, "Ticker", daterange(valid_from, valid_to, '[)'::text), tstzrange(recorded_from, recorded_to, '[)'::text))` |
| `Stock_List_Member_History_pkey` | `CREATE UNIQUE INDEX "Stock_List_Member_History_pkey" ON public."Stock_List_Member_History" USING btree (history_id)` |

## Table_Catalog

Curated meanings, grain, provenance, and update contracts for approved public data tables; not a freshness monitor.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `table_schema` | `text` | No | `'public'::text` | Physical PostgreSQL schema containing the cataloged table. |
| `table_name` | `text` | No | — | Exact case-sensitive physical table name. |
| `category` | `text` | No | — | Operational role: Reference, Transactional, Feature, or System. |
| `definition` | `text` | Yes | — | Human-readable purpose and meaning of the table. |
| `grain` | `text` | Yes | — | Business entity represented by one table row. |
| `primary_key_columns` | `ARRAY` | No | `'{}'::text[]` | Ordered physical columns in the table primary key. |
| `source_system` | `text` | Yes | — | External system or internal process supplying the data, when known. |
| `source_tables` | `ARRAY` | No | `'{}'::text[]` | Physical upstream tables used to populate or derive the table. |
| `source_code_paths` | `ARRAY` | No | `'{}'::text[]` | Repository paths of relevant scripts and migrations. |
| `update_rule` | `text` | Yes | — | Event or process that changes table data. |
| `related_functions` | `ARRAY` | No | `'{}'::text[]` | PostgreSQL routines directly related to this table. |
| `documentation_status` | `text` | No | `'NEEDS_REVIEW'::text` | VERIFIED means checked against implementation and live schema; PARTIAL means supported but not fully verified; NEEDS_REVIEW means meaning is not established. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Timestamp when the catalog row was created. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Timestamp when the catalog row was last changed. |
| `readiness_mode` | `text` | No | `'NOT_APPLICABLE'::text` | DATA_DATE uses a registered date column; REFERENCE_STATE reports state without reducing the common analysis date; NOT_APPLICABLE has no readiness contribution. |
| `readiness_date_column` | `text` | Yes | — | Exact physical date column used for live readiness when readiness_mode is DATA_DATE. |
| `observation_date_column` | `text` | Yes | — | Exact physical column representing the market or source observation date. |
| `data_available_at_column` | `text` | Yes | — | Exact physical timestamp column representing proven decision-time availability; NULL when unavailable or not applicable. |
| `availability_rule` | `text` | No | `'Not applicable.'::text` | Conservative rule for when observations may be used by historical decisions. |
| `point_in_time_status` | `text` | No | `'NOT_APPLICABLE'::text` | AVAILABLE, PARTIAL, UNAVAILABLE, or NOT_APPLICABLE status for historical universe and metadata. |
| `historical_metadata_method` | `text` | Yes | — | Method used to select historical universe/classification metadata, including explicit current-state fallback. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Table_Catalog_availability_rule_check` | Check | `CHECK (btrim(availability_rule) <> ''::text)` |
| `Table_Catalog_definition_check` | Check | `CHECK (definition IS NULL AND documentation_status = 'NEEDS_REVIEW'::text OR definition IS NOT NULL AND btrim(definition) <> ''::text)` |
| `Table_Catalog_documentation_status_check` | Check | `CHECK (documentation_status = ANY (ARRAY['VERIFIED'::text, 'PARTIAL'::text, 'NEEDS_REVIEW'::text]))` |
| `Table_Catalog_name_check` | Check | `CHECK (btrim(table_name) <> ''::text)` |
| `Table_Catalog_point_in_time_status_check` | Check | `CHECK (point_in_time_status = ANY (ARRAY['AVAILABLE'::text, 'PARTIAL'::text, 'UNAVAILABLE'::text, 'NOT_APPLICABLE'::text]))` |
| `Table_Catalog_readiness_column_check` | Check | `CHECK (readiness_mode = 'DATA_DATE'::text AND readiness_date_column IS NOT NULL AND btrim(readiness_date_column) <> ''::text OR readiness_mode <> 'DATA_DATE'::text AND readiness_date_column IS NULL)` |
| `Table_Catalog_readiness_mode_check` | Check | `CHECK (readiness_mode = ANY (ARRAY['DATA_DATE'::text, 'REFERENCE_STATE'::text, 'NOT_APPLICABLE'::text]))` |
| `Table_Catalog_target_schema_check` | Check | `CHECK (table_schema = 'public'::text)` |
| `Table_Catalog_timestamps_check` | Check | `CHECK (updated_at >= created_at)` |
| `Table_Catalog_pkey` | Primary key | `PRIMARY KEY (table_schema, table_name)` |

### Indexes

| Name | Definition |
|---|---|
| `Table_Catalog_pkey` | `CREATE UNIQUE INDEX "Table_Catalog_pkey" ON public."Table_Catalog" USING btree (table_schema, table_name)` |

## Telegram_Command_Log

Inbound Telegram command audit and duplicate-prevention ledger.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `id` | `bigint` | No | — | Generated inbound-command identifier. |
| `telegram_update_id` | `bigint` | No | — | Unique Telegram update identifier; repeated webhook deliveries reuse the existing command row. |
| `chat_id` | `bigint` | No | — | Telegram chat that requested the action; only the configured owner is accepted. |
| `command` | `text` | No | — | Allowlisted action requested from the bot. |
| `target_service` | `text` | No | — | Fixed Railway service selected by the allowlisted command. |
| `requested_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | UTC timestamp when telegram-trigger accepted the update. |
| `triggered_at` | `timestamp with time zone` | Yes | — | UTC timestamp when Railway accepted the Run Now request. |
| `finished_at` | `timestamp with time zone` | Yes | — | UTC timestamp when a trigger request failed before Railway accepted it. |
| `status` | `text` | No | `'RECEIVED'::text` | Trigger state: RECEIVED, TRIGGERED, BLOCKED, or FAILED. |
| `railway_reference` | `text` | Yes | — | Allowlisted Railway service-instance identifier used for the Run Now request. |
| `last_error` | `text` | Yes | — | Cooldown reason or condensed trigger failure detail. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | UTC timestamp when the command row was created. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | UTC timestamp when the command row was last changed. |
| `feature04_request_id` | `uuid` | Yes | — | Optional Feature04 retry request created by this Telegram command. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Telegram_Command_Log_command_not_blank` | Check | `CHECK (btrim(command) <> ''::text)` |
| `Telegram_Command_Log_status_check` | Check | `CHECK (status = ANY (ARRAY['RECEIVED'::text, 'TRIGGERED'::text, 'BLOCKED'::text, 'FAILED'::text]))` |
| `Telegram_Command_Log_target_not_blank` | Check | `CHECK (btrim(target_service) <> ''::text)` |
| `Telegram_Command_Log_feature04_request_fkey` | Foreign key | `FOREIGN KEY (feature04_request_id) REFERENCES "Feature04_Retry_Request"(request_id)` |
| `Telegram_Command_Log_pkey` | Primary key | `PRIMARY KEY (id)` |
| `Telegram_Command_Log_update_key` | Unique | `UNIQUE (telegram_update_id)` |

### Indexes

| Name | Definition |
|---|---|
| `Telegram_Command_Log_pkey` | `CREATE UNIQUE INDEX "Telegram_Command_Log_pkey" ON public."Telegram_Command_Log" USING btree (id)` |
| `Telegram_Command_Log_service_time_idx` | `CREATE INDEX "Telegram_Command_Log_service_time_idx" ON public."Telegram_Command_Log" USING btree (target_service, requested_at DESC)` |
| `Telegram_Command_Log_status_idx` | `CREATE INDEX "Telegram_Command_Log_status_idx" ON public."Telegram_Command_Log" USING btree (status, requested_at DESC)` |
| `Telegram_Command_Log_update_key` | `CREATE UNIQUE INDEX "Telegram_Command_Log_update_key" ON public."Telegram_Command_Log" USING btree (telegram_update_id)` |

## Telegram_Notification_Log

Outbound Telegram delivery and edit ledger for execution-level price results and logical Feature04 market/date or retry results.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `id` | `bigint` | No | — | Generated Telegram delivery-log identifier. |
| `source_table` | `text` | No | — | Monitoring table from which notification details are read. |
| `source_execution_id` | `text` | No | — | Delivery identity: source execution ID for price/manual results, or logical market/date/retry key for Feature04. |
| `notification_type` | `text` | No | `'COMPLETED'::text` | Notification event type; currently COMPLETED. |
| `send_status` | `text` | No | `'PENDING'::text` | Delivery state: PENDING, SENDING, SENT, or FAILED. |
| `attempt_count` | `integer` | No | `0` | Number of claimed Telegram delivery attempts. |
| `telegram_message_ids` | `jsonb` | No | `'[]'::jsonb` | JSON array of Telegram message IDs returned after delivery. |
| `sent_at` | `timestamp with time zone` | Yes | — | UTC timestamp when all Telegram message parts were sent. |
| `last_error` | `text` | Yes | — | Most recent Telegram delivery error; cleared after success. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | UTC timestamp when the delivery record was created. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | UTC timestamp when the delivery record last changed. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Telegram_Notification_Log_attempt_count_check` | Check | `CHECK (attempt_count >= 0)` |
| `Telegram_Notification_Log_status_check` | Check | `CHECK (send_status = ANY (ARRAY['PENDING'::text, 'SENDING'::text, 'SENT'::text, 'FAILED'::text]))` |
| `Telegram_Notification_Log_pkey` | Primary key | `PRIMARY KEY (id)` |
| `Telegram_Notification_Log_delivery_key` | Unique | `UNIQUE (source_table, source_execution_id, notification_type)` |

### Indexes

| Name | Definition |
|---|---|
| `Telegram_Notification_Log_delivery_key` | `CREATE UNIQUE INDEX "Telegram_Notification_Log_delivery_key" ON public."Telegram_Notification_Log" USING btree (source_table, source_execution_id, notification_type)` |
| `Telegram_Notification_Log_pkey` | `CREATE UNIQUE INDEX "Telegram_Notification_Log_pkey" ON public."Telegram_Notification_Log" USING btree (id)` |
| `Telegram_Notification_Log_status_idx` | `CREATE INDEX "Telegram_Notification_Log_status_idx" ON public."Telegram_Notification_Log" USING btree (send_status, updated_at DESC)` |

## Tool_Catalog

Versioned generic AI tool metadata, activation state, schemas, and advertised operational ceilings.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `tool_name` | `text` | No | — | Physical tool_name field for Tool_Catalog. |
| `tool_family` | `text` | No | — | Physical tool_family field for Tool_Catalog. |
| `tool_type` | `text` | No | — | Physical tool_type field for Tool_Catalog. |
| `purpose` | `text` | No | — | Physical purpose field for Tool_Catalog. |
| `input_schema` | `jsonb` | No | — | Physical input_schema field for Tool_Catalog. |
| `output_schema` | `jsonb` | No | — | Physical output_schema field for Tool_Catalog. |
| `execution_type` | `text` | No | — | Physical execution_type field for Tool_Catalog. |
| `handler_name` | `text` | Yes | — | Physical handler_name field for Tool_Catalog. |
| `default_output_rows` | `integer` | Yes | — | Physical default_output_rows field for Tool_Catalog. |
| `max_output_rows` | `integer` | Yes | — | Backend result ceiling; this is independent of the smaller LLM-facing result limits. |
| `max_input_rows` | `integer` | Yes | — | Physical max_input_rows field for Tool_Catalog. |
| `max_tickers` | `integer` | Yes | — | Physical max_tickers field for Tool_Catalog. |
| `max_date_range_days` | `integer` | Yes | — | Physical max_date_range_days field for Tool_Catalog. |
| `max_estimated_rows` | `bigint` | Yes | — | Physical max_estimated_rows field for Tool_Catalog. |
| `timeout_seconds` | `integer` | Yes | — | Physical timeout_seconds field for Tool_Catalog. |
| `max_output_bytes` | `bigint` | Yes | — | Physical max_output_bytes field for Tool_Catalog. |
| `max_llm_result_rows` | `integer` | Yes | — | Physical max_llm_result_rows field for Tool_Catalog. |
| `max_llm_result_bytes` | `bigint` | Yes | — | Physical max_llm_result_bytes field for Tool_Catalog. |
| `max_llm_result_tokens` | `integer` | Yes | — | Maximum compact tool-result tokens exposed to the model for one call. |
| `requires_analytics_worker` | `boolean` | No | `false` | Physical requires_analytics_worker field for Tool_Catalog. |
| `requires_feature_catalog` | `boolean` | No | `true` | Physical requires_feature_catalog field for Tool_Catalog. |
| `requires_data_readiness` | `boolean` | No | `true` | Physical requires_data_readiness field for Tool_Catalog. |
| `tool_specific_limits` | `jsonb` | No | `'{}'::jsonb` | Physical tool_specific_limits field for Tool_Catalog. |
| `version` | `text` | No | `'v1'::text` | Physical version field for Tool_Catalog. |
| `is_active` | `boolean` | No | `false` | Physical is_active field for Tool_Catalog. |
| `created_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Physical created_at field for Tool_Catalog. |
| `updated_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | Physical updated_at field for Tool_Catalog. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Tool_Catalog_execution_check` | Check | `CHECK (execution_type = ANY (ARRAY['BACKEND'::text, 'ANALYTICS_WORKER'::text, 'QUERY_SANDBOX'::text, 'STATISTICAL_WORKER'::text, 'ORCHESTRATOR'::text]))` |
| `Tool_Catalog_family_check` | Check | `CHECK (tool_family = ANY (ARRAY['META'::text, 'DISCOVERY'::text, 'QUALITY'::text, 'QUERY'::text, 'SCREENING'::text, 'HISTORICAL_VALIDATION'::text, 'ADVANCED'::text, 'AUDIT'::text]))` |
| `Tool_Catalog_positive_limits_check` | Check | `CHECK ((default_output_rows IS NULL OR default_output_rows > 0) AND (max_output_rows IS NULL OR max_output_rows > 0) AND (max_input_rows IS NULL OR max_input_rows > 0) AND (max_tickers IS NULL OR max_tickers > 0) AND (max_date_range_days IS NULL OR max_date_range_days > 0) AND (max_estimated_rows IS NULL OR max_estimated_rows > 0) AND (timeout_seconds IS NULL OR timeout_seconds > 0) AND (max_output_bytes IS NULL OR max_output_bytes > 0) AND (max_llm_result_rows IS NULL OR max_llm_result_rows > 0) AND (max_llm_result_bytes IS NULL OR max_llm_result_bytes > 0) AND (max_llm_result_tokens IS NULL OR max_llm_result_tokens > 0))` |
| `Tool_Catalog_pkey` | Primary key | `PRIMARY KEY (tool_name, version)` |

### Indexes

| Name | Definition |
|---|---|
| `Tool_Catalog_one_active_version_idx` | `CREATE UNIQUE INDEX "Tool_Catalog_one_active_version_idx" ON public."Tool_Catalog" USING btree (tool_name) WHERE is_active` |
| `Tool_Catalog_pkey` | `CREATE UNIQUE INDEX "Tool_Catalog_pkey" ON public."Tool_Catalog" USING btree (tool_name, version)` |

## Universe_Equity_Description

Issuer descriptions and TradingView/curated sector and industry classifications.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `Region` | `text` | No | — | Geographic market region. |
| `Market` | `text` | No | — | Market-development classification. |
| `Country` | `text` | No | — | Country represented by the listing. |
| `Exchange` | `text` | No | — | Exchange on which the security is listed. |
| `Ticker` | `text` | No | — | Four-character IDX ticker and primary identifier for this table. |
| `Company_Name` | `text` | No | — | Issuer or security name. |
| `TV_Sector` | `text` | No | — | TradingView sector classification. |
| `TV_Industry` | `text` | No | — | TradingView industry classification. |
| `ISIN` | `text` | No | — | Unique International Securities Identification Number. |
| `Sector` | `text` | No | — | IDX or curated sector classification. 'Undefined' means the source gives no classification for the security (D02, migration 20261003_001; it replaced the placeholder '0'). It is not a real sector or industry: count it apart, never as a category of its own. |
| `Industry` | `text` | No | — | IDX or curated industry classification. 'Undefined' means the source gives no classification for the security (D02, migration 20261003_001; it replaced the placeholder '0'). It is not a real sector or industry: count it apart, never as a category of its own. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Universe_Equity_Description_pkey` | Primary key | `PRIMARY KEY ("Ticker")` |
| `Universe_Equity_Description_isin_key` | Unique | `UNIQUE ("ISIN")` |

### Indexes

| Name | Definition |
|---|---|
| `Universe_Equity_Description_isin_key` | `CREATE UNIQUE INDEX "Universe_Equity_Description_isin_key" ON public."Universe_Equity_Description" USING btree ("ISIN")` |
| `Universe_Equity_Description_pkey` | `CREATE UNIQUE INDEX "Universe_Equity_Description_pkey" ON public."Universe_Equity_Description" USING btree ("Ticker")` |

## Universe_Fixed_income

Approved fixed-income series with explicit source symbol, unit and market-country membership.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `region` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `country` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `instrument_name` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `ticker` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `exchange` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `security_type` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `type_specs` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `is_common_stock` | `boolean` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `tradingview_country` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `metric_type` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `tenor` | `text` | No | — | Physical source or operational column; source-specific semantic review remains open. |
| `updated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Physical source or operational column; source-specific semantic review remains open. |
| `tradingview_symbol` | `text` | No | — | Exact TradingView symbol for the universe series. |
| `value_unit` | `text` | No | — | Source unit for the universe series. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `Universe_Fixed_income_metric_type_check` | Check | `CHECK (metric_type = ANY (ARRAY['price'::text, 'yield_to_maturity'::text]))` |
| `Universe_Fixed_income_country_schedule_fkey` | Foreign key | `FOREIGN KEY (country) REFERENCES "Fixed_Income_Market_Schedule"(country)` |
| `Universe_Fixed_income_pkey` | Primary key | `PRIMARY KEY (ticker, metric_type)` |
| `Universe_Fixed_income_symbol_metric_key` | Unique | `UNIQUE (tradingview_symbol, metric_type)` |

### Indexes

| Name | Definition |
|---|---|
| `Universe_Fixed_income_pkey` | `CREATE UNIQUE INDEX "Universe_Fixed_income_pkey" ON public."Universe_Fixed_income" USING btree (ticker, metric_type)` |
| `Universe_Fixed_income_symbol_metric_key` | `CREATE UNIQUE INDEX "Universe_Fixed_income_symbol_metric_key" ON public."Universe_Fixed_income" USING btree (tradingview_symbol, metric_type)` |

## broker_summary_date_quality

Completeness of each IDX_Broker_Summary trade date after every write: brokers, stocks and frequency share of the stock rows against the 20 earlier dates whose check passed, and whether the non-stock symbols vanished; status COMPLETE, INCOMPLETE or UNCHECKED with a plain Indonesian remark. Row counts are recorded, not checked (they move with activity). Loads are never refused.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | IDX_Broker_Summary trade date the row describes. |
| `stock_rows` | `integer` | No | — | Rows of four-letter symbols (stocks) on the date; recorded, not checked (it moves with activity). |
| `stock_brokers` | `integer` | No | — | Distinct brokers in the stock rows. |
| `stock_symbols` | `integer` | No | — | Distinct four-letter symbols. |
| `stock_freq_share` | `numeric` | No | — | Share of stock rows with buy_freq and sell_freq filled, 0 to 1. |
| `other_symbols` | `integer` | No | — | Distinct symbols that are not four letters (warrants, rights); the source gives them no frequency. |
| `other_rows` | `integer` | No | — | Rows of the other symbols. |
| `stock_complete` | `boolean` | No | — | No stock check failed (an UNCHECKED date counts); such dates form the baseline of later stock checks. |
| `other_complete` | `boolean` | No | — | The non-stock check passed; such dates form the baseline of that check. |
| `status` | `text` | No | — | COMPLETE, INCOMPLETE (a check failed) or UNCHECKED (fewer than 5 earlier complete dates). |
| `findings` | `jsonb` | No | `'[]'::jsonb` | JSON array of the failed checks: check, value, usual (the baseline median). |
| `baseline` | `jsonb` | Yes | — | JSON: the baseline medians and the number of earlier dates used. |
| `remark` | `text` | Yes | — | Plain Indonesian remark: what is missing and how to fix it; for UNCHECKED, why it is not compared. |
| `checked_at` | `timestamp with time zone` | No | `statement_timestamp()` | Time of the last recomputation. |
| `checked_by` | `text` | Yes | — | application_name of the session that wrote IDX_Broker_Summary (the loader). |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `broker_summary_date_quality_status_check` | Check | `CHECK (status = ANY (ARRAY['COMPLETE'::text, 'INCOMPLETE'::text, 'UNCHECKED'::text]))` |
| `broker_summary_date_quality_stock_freq_share_check` | Check | `CHECK (stock_freq_share >= 0::numeric AND stock_freq_share <= 1::numeric)` |
| `broker_summary_date_quality_pkey` | Primary key | `PRIMARY KEY (trade_date)` |

### Indexes

| Name | Definition |
|---|---|
| `broker_summary_date_quality_pkey` | `CREATE UNIQUE INDEX broker_summary_date_quality_pkey ON public.broker_summary_date_quality USING btree (trade_date)` |

## edge_algo_day

EDGE algo per session (FUTURE_PLAN EDGE-ALGO-FLOW): the adjusted return, the traded value, the net value of the followers and absorbers of the pick in force, the value the price explains, the 10-session gap, the style switch, the correlation break, the members below their own cost and the valley divergence with their marks. Descriptive lines of the Terminal's Flow Timeline, not signals.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Stock code. |
| `rule_version` | `smallint` | No | — | Rule version of the row. |
| `trade_date` | `date` | No | — | Session date (Regular broker rows and a final Daily close). |
| `ret` | `double precision` | Yes | — | Return from the previous final close, adjusted for a cash dividend and a share-count action the stored history does not carry (edge_algo_return_basis). |
| `ret_note` | `text` | Yes | — | basis (the corporate-action basis of the span is uncertain), move (the adjusted move is beyond the widest daily auto-rejection band, 35 %: a wrong close or wrong action terms), limit (a limit-like session, left out of Corr. and fits), none (no earlier close). |
| `ret_from` | `date` | Yes | — | Date of the previous final close the return is measured from. |
| `ret_basis` | `text` | Yes | — | The corporate-action adjustment the return carries (edge_algo_tag: uncertain, or m<factor> a<amount>); the daily refresh rewrites the stock from a session whose adjustment changed. |
| `traded_value` | `double precision` | No | — | Sum of the Regular board buy value of every member. |
| `pick_from` | `date` | Yes | — | The pick in force (edge_algo_pick.valid_from). |
| `followers_value` | `double precision` | Yes | — | Net value (buy - sell) of the followers of the pick in force. |
| `absorbers_value` | `double precision` | Yes | — | Net value of the absorbers of the pick in force. |
| `expected_value` | `double precision` | Yes | — | A3: the followers' net value the session's return explains, (fit_a + fit_b x ret) x traded_value. |
| `resid` | `double precision` | Yes | — | A3: (followers' net / traded value - fit_a - fit_b x ret) / fit_sd. |
| `gap_z` | `double precision` | Yes | — | A3: sum of the last 10 resid / sqrt(10). |
| `gap_mark` | `boolean` | No | — | A3 mark: gap_z >= 1.5, the 10-session log price move <= ln 0.95 and the followers net buyers over the 10 sessions. Description, not a signal. |
| `price_z20` | `double precision` | Yes | — | A5: the 20-session log price move over (the population SD of the last 120 daily log returns x sqrt 20). |
| `switch_share` | `double precision` | Yes | — | A5: sum of the switched candidates' net / traded value over the 20 sessions (0 when none switched). |
| `switch_mark` | `boolean` | No | — | A5 mark: price_z20 <= -1 and switch_share >= 0.02. Description, not a signal (UD275: lab until the large test). |
| `switch_members` | `jsonb` | Yes | — | A5: [broker, investor type, long Corr., 20-session Corr., net / traded value] of each switched member on a marked session. |
| `price_z10` | `double precision` | Yes | — | A4, A6: the 10-session log price move over (the population SD of the last 120 daily log returns x sqrt 10); a fall is -1 or less. |
| `break_pick` | `date` | Yes | — | A4: the pick whose followers the correlation break reads (the pick in force 79 sessions before, chosen before both windows). |
| `break_r20` | `double precision` | Yes | — | A4: Corr. of those followers' summed flow (net / traded value) with the daily return over the last 20 sessions. |
| `break_r60` | `double precision` | Yes | — | A4: the same Corr. over the 60 sessions before those 20. |
| `break_z` | `double precision` | Yes | — | A4: Fisher z of the change, (atanh break_r20 - atanh break_r60) / sqrt(1 / (n20 - 3) + 1 / (n60 - 3)). |
| `break_mark` | `boolean` | No | — | A4 mark: break_z <= -2, break_r20 < 0, the followers net buyers over the last 10 sessions and price_z10 <= -1. Description, not a signal (lab, unproven). |
| `under_share` | `double precision` | Yes | — | A6: the net value over the last 10 sessions of the members below their own cost, over the traded value of those sessions. |
| `under_cost` | `double precision` | Yes | — | A6: those members' combined average buy price over the 60 sessions (buy value over bought shares, less the cash dividends that went ex after each buy), on the stored closes' scale. |
| `under_mark` | `boolean` | No | — | A6 mark: on a fall (price_z10 <= -1), members of the 40 most active over 60 sessions with a net position bought, still net buyers over 10 sessions and the close below their own average buy price, together under_share >= 0.22. Description, not a signal (lab, unproven). |
| `under_members` | `jsonb` | Yes | — | A6: [broker, investor type, own average buy price, net over the last 10 sessions / traded value] of each member below its cost on a marked session. |
| `valley_mark` | `boolean` | No | — | A7 mark: the swing low of 3 sessions before is at least 0.03 lower in log price than the previous swing low 10 to 60 sessions earlier, and the followers were net buyers between them. Description, not a signal (lab, unproven). |
| `valley_low1` | `date` | Yes | — | A7: the earlier swing low. |
| `valley_low2` | `date` | Yes | — | A7: the later, lower swing low (3 sessions before the session). |
| `valley_move` | `double precision` | Yes | — | A7: the adjusted price move from the first low to the second. |
| `valley_net` | `double precision` | Yes | — | A7: the followers' net value (each session's own pick) from the session after the first low to the second low. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `edge_algo_day_break_check` | Check | `CHECK (break_mark = (break_pick IS NOT NULL) AND break_mark = (break_r20 IS NOT NULL) AND break_mark = (break_r60 IS NOT NULL) AND (NOT break_mark OR break_z <= '-2'::integer::double precision AND break_r20 < 0::double precision AND price_z10 <= '-1'::integer::double precision AND break_pick < trade_date))` |
| `edge_algo_day_marks_check` | Check | `CHECK ((NOT gap_mark OR gap_z >= 1.5::double precision) AND (NOT switch_mark OR price_z20 <= '-1'::integer::double precision AND switch_share >= 0.02::double precision) AND switch_mark = (switch_members IS NOT NULL))` |
| `edge_algo_day_note_check` | Check | `CHECK (ret_note IS NULL OR (ret_note = ANY (ARRAY['basis'::text, 'move'::text, 'limit'::text, 'none'::text])))` |
| `edge_algo_day_under_check` | Check | `CHECK (under_mark = (under_members IS NOT NULL) AND under_mark = (under_share IS NOT NULL) AND under_mark = (under_cost IS NOT NULL) AND (NOT under_mark OR price_z10 <= '-1'::integer::double precision AND under_share >= 0.22::double precision AND under_cost > 0::double precision))` |
| `edge_algo_day_valley_check` | Check | `CHECK (valley_mark = (valley_low1 IS NOT NULL) AND valley_mark = (valley_low2 IS NOT NULL) AND valley_mark = (valley_move IS NOT NULL) AND valley_mark = (valley_net IS NOT NULL) AND (NOT valley_mark OR valley_low1 < valley_low2 AND valley_low2 < trade_date AND valley_move < 0::double precision AND valley_net > 0::double precision))` |
| `edge_algo_day_pkey` | Primary key | `PRIMARY KEY (ticker, rule_version, trade_date)` |

### Indexes

| Name | Definition |
|---|---|
| `edge_algo_day_basis_idx` | `CREATE INDEX edge_algo_day_basis_idx ON public.edge_algo_day USING btree (ticker, trade_date) WHERE (ret_basis IS NOT NULL)` |
| `edge_algo_day_pkey` | `CREATE UNIQUE INDEX edge_algo_day_pkey ON public.edge_algo_day USING btree (ticker, rule_version, trade_date)` |

## edge_algo_member

EDGE algo members (FUTURE_PLAN EDGE-ALGO-FLOW): the brokers on one investor side chosen by each pick: followers (their net buying moves with the price), absorbers (against it) and style-switch candidates, each with its rank, Corr. and share of activity.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Stock code. |
| `rule_version` | `smallint` | No | — | Rule version of the pick. |
| `valid_from` | `date` | No | — | The pick session (edge_algo_pick). |
| `role` | `text` | No | — | F follower (A1), A absorber (A2), S style-switch candidate (A5). |
| `broker` | `text` | No | — | Two-character broker code. |
| `investor_type` | `text` | No | — | Foreign or Domestic: the clients' identity of the member's trades (Feature 05), not the broker's domicile. |
| `rank` | `smallint` | No | — | Position in its role by Corr. (1 = the highest for F and S, the lowest for A). |
| `corr` | `double precision` | No | — | Pearson correlation of the member's daily net / traded value with the daily return over the pick's window (S: the 120 sessions before the pick). |
| `gross_share` | `double precision` | No | — | The member's buy plus sell value over the window as a share of every member's. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `edge_algo_member_role_check` | Check | `CHECK ((role = ANY (ARRAY['F'::text, 'A'::text, 'S'::text])) AND (investor_type = ANY (ARRAY['Foreign'::text, 'Domestic'::text])) AND btrim(broker) <> ''::text)` |
| `edge_algo_member_value_check` | Check | `CHECK (rank >= 1 AND corr >= '-1'::integer::double precision AND corr <= 1::double precision AND gross_share >= 0::double precision AND gross_share <= 1::double precision AND (role <> 'F'::text OR corr >= 0.05::double precision) AND (role <> 'A'::text OR corr <= '-0.05'::numeric::double precision) AND (role <> 'S'::text OR corr >= 0.15::double precision))` |
| `edge_algo_member_pick_fkey` | Foreign key | `FOREIGN KEY (ticker, rule_version, valid_from) REFERENCES edge_algo_pick(ticker, rule_version, valid_from) ON DELETE CASCADE` |
| `edge_algo_member_pkey` | Primary key | `PRIMARY KEY (ticker, rule_version, valid_from, role, broker, investor_type)` |

### Indexes

| Name | Definition |
|---|---|
| `edge_algo_member_pkey` | `CREATE UNIQUE INDEX edge_algo_member_pkey ON public.edge_algo_member USING btree (ticker, rule_version, valid_from, role, broker, investor_type)` |

## edge_algo_pick

EDGE algo picks (FUTURE_PLAN EDGE-ALGO-FLOW): per common stock, on the first session of each calendar month, the members chosen from the 250 sessions before it (Regular board) to follow the price, with the gate status (ok, short_history under 120 sessions, few_members under 3 followers) and the followers' fit against the return (a, b, residual SD).

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Stock code (a common stock of IDX_Stock_Universe). |
| `rule_version` | `smallint` | No | — | Version of the EDGE algo rule that made the row (1: FUTURE_PLAN EDGE-ALGO-FLOW, 2026-12-15). |
| `valid_from` | `date` | No | — | The pick session: the first session of a calendar month of the stock; the members hold from it to the next pick. |
| `window_from` | `date` | Yes | — | First session of the window read (at most 250 sessions before valid_from). |
| `window_to` | `date` | Yes | — | Last session of the window read (the session before valid_from). |
| `sessions` | `integer` | No | — | Sessions in the window. |
| `pool` | `integer` | No | — | Members in the pool (the 40 largest by gross among those active on half the sessions). |
| `followers` | `smallint` | No | — | Followers chosen (A1). |
| `absorbers` | `smallint` | No | — | Absorbers chosen (A2). |
| `candidates` | `smallint` | No | — | Style-switch candidates (A5). |
| `status` | `text` | No | — | ok, short_history (under 120 sessions before the pick) or few_members (under 3 followers): no line without ok. |
| `fit_a` | `double precision` | Yes | — | A3: intercept of the followers' summed flow (net / traded value) against the return over the window. |
| `fit_b` | `double precision` | Yes | — | A3: slope of the followers' summed flow against the return. |
| `fit_sd` | `double precision` | Yes | — | A3: population SD of the fit's residual. |
| `fit_n` | `integer` | Yes | — | A3: sessions of the fit (the window's sessions without a return note). |
| `calculated_at` | `timestamp with time zone` | No | `clock_timestamp()` | When the row was written. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `edge_algo_pick_status_check` | Check | `CHECK ((status = ANY (ARRAY['ok'::text, 'short_history'::text, 'few_members'::text])) AND (status = 'ok'::text) = (followers >= 3 AND sessions >= 120))` |
| `edge_algo_pick_text_check` | Check | `CHECK (ticker ~ '^[A-Z0-9-]{1,12}$'::text AND rule_version >= 1)` |
| `edge_algo_pick_window_check` | Check | `CHECK (sessions >= 0 AND pool >= 0 AND followers >= 0 AND absorbers >= 0 AND candidates >= 0 AND (sessions = 0) = (window_from IS NULL) AND (window_from IS NULL) = (window_to IS NULL) AND (window_to IS NULL OR window_from <= window_to AND window_to < valid_from))` |
| `edge_algo_pick_pkey` | Primary key | `PRIMARY KEY (ticker, rule_version, valid_from)` |

### Indexes

| Name | Definition |
|---|---|
| `edge_algo_pick_pkey` | `CREATE UNIQUE INDEX edge_algo_pick_pkey ON public.edge_algo_pick USING btree (ticker, rule_version, valid_from)` |

## feature04_backfill_log

Atomic Feature04 per-run/ticker historical calculation audit and resumable extraction/output fingerprints.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `run_id` | `uuid` | No | — | Caller-supplied UUID identifying an authorized resumable load run. |
| `ticker` | `text` | No | — | Actual source ticker processed in this atomic transaction. |
| `source_start` | `date` | Yes | — | Earliest observation in this ticker source snapshot. |
| `source_end` | `date` | Yes | — | Latest observation in this ticker source snapshot. |
| `source_rows` | `integer` | Yes | — | Number of source observations processed for this ticker. |
| `source_sha256` | `text` | Yes | — | SHA256 of canonical source serialization, including known source metadata. |
| `output_sha256` | `text` | Yes | — | SHA256 of all stored feature payloads, excluding calculated_at. |
| `calculation_version` | `text` | No | — | Version of the engine that produced the stored payload. |
| `status` | `text` | No | — | COMPLETED means verified target and log committed atomically; FAILED means no partial ticker write was committed. |
| `changed_rows` | `integer` | Yes | — | Inserted or materially changed rows in this ticker UPSERT. |
| `started_at` | `timestamp with time zone` | No | — | UTC time this ticker attempt began. |
| `finished_at` | `timestamp with time zone` | No | — | UTC time verification finished, before atomic commit. |
| `detail` | `text` | Yes | — | Bounded execution or failure explanation without credentials. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `feature04_backfill_log_changed_rows_check` | Check | `CHECK (changed_rows >= 0)` |
| `feature04_backfill_log_check` | Check | `CHECK (source_start IS NULL OR source_end >= source_start)` |
| `feature04_backfill_log_check1` | Check | `CHECK (finished_at >= started_at)` |
| `feature04_backfill_log_check2` | Check | `CHECK (status <> 'COMPLETED'::text OR source_start IS NOT NULL AND source_end IS NOT NULL AND source_rows > 0 AND source_sha256 IS NOT NULL AND output_sha256 IS NOT NULL AND changed_rows IS NOT NULL)` |
| `feature04_backfill_log_output_sha256_check` | Check | `CHECK (output_sha256 ~ '^[0-9a-f]{64}$'::text)` |
| `feature04_backfill_log_source_rows_check` | Check | `CHECK (source_rows >= 0)` |
| `feature04_backfill_log_source_sha256_check` | Check | `CHECK (source_sha256 ~ '^[0-9a-f]{64}$'::text)` |
| `feature04_backfill_log_status_check` | Check | `CHECK (status = ANY (ARRAY['COMPLETED'::text, 'FAILED'::text]))` |
| `feature04_backfill_log_ticker_check` | Check | `CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''::text)` |
| `feature04_backfill_log_pkey` | Primary key | `PRIMARY KEY (run_id, ticker)` |

### Indexes

| Name | Definition |
|---|---|
| `feature04_backfill_log_pkey` | `CREATE UNIQUE INDEX feature04_backfill_log_pkey ON public.feature04_backfill_log USING btree (run_id, ticker)` |

## feature04_intraday_state

Incremental Feature 04 state after the last calculated bar of each intraday series (ticker, timeframe): bars counted, last bar_time, engine state and calculation_version.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | IDX stock ticker of the series. |
| `timeframe` | `text` | No | — | Bar length of the series. |
| `last_bar_time` | `timestamp with time zone` | No | — | bar_time of the last bar the state includes. |
| `bars` | `integer` | No | — | Bars of the series the state includes (the next bar has this zero-based index). |
| `state` | `jsonb` | No | — | features/feature04/incremental.py state after the last bar (JSON). |
| `calculation_version` | `text` | No | — | engine.VERSION the state and the rows of the series were calculated with. |
| `updated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Time the state was written. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `feature04_intraday_state_bars_check` | Check | `CHECK (bars > 0)` |
| `feature04_intraday_state_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `feature04_intraday_state_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe)` |

### Indexes

| Name | Definition |
|---|---|
| `feature04_intraday_state_pkey` | `CREATE UNIQUE INDEX feature04_intraday_state_pkey ON public.feature04_intraday_state USING btree (ticker, timeframe)` |

## idx_event_annotation

Corporate actions (type, dates and terms: cum, ex, record and pay dates, period start and end, amount per share, currency, old:new ratio, meeting or expose time and venue, warrant exercise period, tender share of capital and shares sought) and insider transactions (action, holder, broker, current percent, change percent, quality flag, origin IDX/KSEI) of IDX stocks; the annotation source of EDGE price charts and the event table the AI reads.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `event_key` | `text` | No | — | CA:<corporate_action_key> or the insider_key. |
| `event_family` | `text` | No | — | CORPORATE_ACTION or INSIDER. |
| `event_type` | `text` | No | — | Corporate action type or INSIDER_TRANSACTION. |
| `ticker` | `text` | No | — | Chart ticker. |
| `instrument_code` | `text` | Yes | — | Structured-warrant code shown on its underlying's chart. |
| `annotation_date` | `date` | No | — | Chart marker date. |
| `annotation_date_role` | `text` | No | — | Meaning of annotation_date: EX_DATE, TRADING_START, OFFER_START, MEETING_DATE, EXPOSE_DATE, TRANSACTION_DATE. |
| `action` | `text` | Yes | — | Insider movement type (BUY, SELL, ...). |
| `holder_name` | `text` | Yes | — | Insider holder name. |
| `holder_role` | `text` | Yes | — | Insider roles joined by comma: DIREKTUR, KOMISARIS, PENGENDALI. |
| `holder_nationality` | `text` | Yes | — | LOCAL or FOREIGN. |
| `broker_code` | `text` | Yes | — | Broker code of the insider movement. |
| `shares_before` | `numeric` | Yes | — | Shares before the insider movement. |
| `shares_after` | `numeric` | Yes | — | Shares after the insider movement. |
| `shares_change` | `numeric` | Yes | — | Change in shares (+ added, - reduced). |
| `pct_after` | `numeric` | Yes | — | Current % ownership after the movement (Stockbit). |
| `pct_change` | `numeric` | Yes | — | Change % = shares_change / current shares outstanding (Stockbit). |
| `pct_quality_flag` | `text` | Yes | — | In-row percent check: OK, ROUNDING, INCONSISTENT, NOT_CHECKABLE, INVALID_SENTINEL. |
| `price` | `numeric` | Yes | — | Insider movement price. |
| `is_estimated_price` | `boolean` | Yes | — | TRUE when the insider price is Stockbit's estimate. |
| `value_idr` | `numeric` | Yes | — | Insider movement value. |
| `data_origin` | `text` | Yes | — | IDX or KSEI. |
| `source_payload` | `jsonb` | No | — | Verbatim Stockbit row (corporate action details live here). |
| `source_endpoint` | `text` | No | — | Stockbit endpoint of the row. |
| `source_fetched_at` | `timestamp with time zone` | No | — | Latest pull that saw the source row. |
| `ingestion_time` | `timestamp with time zone` | No | `statement_timestamp()` | Database time of the latest rebuild. |
| `cum_date` | `date` | Yes | — | Cum date: last trading date to hold the share and receive the action (dividend, split, bonus, rights). |
| `ex_date` | `date` | Yes | — | Ex date: first trading date without the entitlement (dividend, split, bonus, rights). |
| `record_date` | `date` | Yes | — | Recording date of the shareholder register (RUPS: eligible date). |
| `pay_date` | `date` | Yes | — | Payment or distribution date (dividend, bonus share, tender offer). |
| `start_date` | `date` | Yes | — | Start of the period: rights trading, warrant trading, tender offer; RUPS or public expose date. |
| `end_date` | `date` | Yes | — | End of the period: rights trading, warrant trading, tender offer. |
| `amount_per_share` | `numeric` | Yes | — | Amount per share: cash dividend (in currency), rights exercise price, warrant exercise price or tender offer price (IDR). |
| `currency` | `text` | Yes | — | Currency of a dividend as Stockbit gives it (IDR for every row on 2026-10-26). |
| `ratio_old` | `numeric` | Yes | — | Old side of the ratio: shares held before a split or reverse split, or shares held that entitle to ratio_new (bonus, rights). |
| `ratio_new` | `numeric` | Yes | — | New side of the ratio: shares after a split or reverse split for ratio_old before, or bonus or new rights shares received for ratio_old held. |
| `event_time` | `text` | Yes | — | Local time (WIB) of a shareholder meeting (RUPS) or public expose, HH:MM. |
| `venue` | `text` | Yes | — | Venue or channel of a shareholder meeting (RUPS) or public expose, as Stockbit gives it. |
| `exercise_start` | `date` | Yes | — | First date a warrant can be exercised (structured warrants on their underlying ticker included). |
| `exercise_end` | `date` | Yes | — | Last date a warrant can be exercised. |
| `offer_pct` | `numeric` | Yes | — | Shares sought by a tender offer as a percent of the issued capital. |
| `offer_shares` | `numeric` | Yes | — | Number of shares sought by a tender offer. |
| `first_seen_at` | `timestamp with time zone` | Yes | — | When EDGE's Stockbit pull first saw this corporate action (stockbit_corporate_action.first_seen_at); not an announcement date, which the source does not give. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `idx_event_annotation_annotation_date_role_check` | Check | `CHECK (annotation_date_role = ANY (ARRAY['EX_DATE'::text, 'TRADING_START'::text, 'OFFER_START'::text, 'MEETING_DATE'::text, 'EXPOSE_DATE'::text, 'TRANSACTION_DATE'::text]))` |
| `idx_event_annotation_check` | Check | `CHECK ((event_family = 'INSIDER'::text) = (event_type = 'INSIDER_TRANSACTION'::text))` |
| `idx_event_annotation_check1` | Check | `CHECK (event_family <> 'INSIDER'::text OR action IS NOT NULL AND data_origin IS NOT NULL AND shares_change IS NOT NULL AND pct_quality_flag IS NOT NULL)` |
| `idx_event_annotation_event_family_check` | Check | `CHECK (event_family = ANY (ARRAY['CORPORATE_ACTION'::text, 'INSIDER'::text]))` |
| `idx_event_annotation_event_type_check` | Check | `CHECK (event_type = ANY (ARRAY['DIVIDEND'::text, 'STOCK_DIVIDEND'::text, 'STOCK_SPLIT'::text, 'REVERSE_SPLIT'::text, 'BONUS_SHARE'::text, 'RIGHT_ISSUE'::text, 'WARRANT'::text, 'TENDER_OFFER'::text, 'RUPS'::text, 'PUBLIC_EXPOSE'::text, 'INSIDER_TRANSACTION'::text]))` |
| `idx_event_annotation_pkey` | Primary key | `PRIMARY KEY (event_key)` |

### Indexes

| Name | Definition |
|---|---|
| `idx_event_annotation_family_date_idx` | `CREATE INDEX idx_event_annotation_family_date_idx ON public.idx_event_annotation USING btree (event_family, annotation_date)` |
| `idx_event_annotation_pkey` | `CREATE UNIQUE INDEX idx_event_annotation_pkey ON public.idx_event_annotation USING btree (event_key)` |
| `idx_event_annotation_ticker_date_idx` | `CREATE INDEX idx_event_annotation_ticker_date_idx ON public.idx_event_annotation USING btree (ticker, annotation_date)` |

## idx_event_annotation_terms_map

Which Stockbit corporate action payload key fills which term column of idx_event_annotation (amount_per_share, currency, ratio_old, ratio_new, event_time, venue, exercise_start, exercise_end, offer_pct, offer_shares), per action type.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `action_type` | `text` | No | — | Corporate action type of stockbit_corporate_action. |
| `target_column` | `text` | No | — | Term column of idx_event_annotation: amount_per_share, currency, ratio_old, ratio_new, event_time, venue, exercise_start, exercise_end, offer_pct, offer_shares. |
| `payload_key` | `text` | No | — | Key of stockbit_corporate_action.source_payload that holds the value. |
| `meaning` | `text` | No | — | What the value means for this action type. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `idx_event_annotation_terms_map_payload_key_check` | Check | `CHECK (btrim(payload_key) <> ''::text)` |
| `idx_event_annotation_terms_map_target_column_check` | Check | `CHECK (target_column = ANY (ARRAY['amount_per_share'::text, 'currency'::text, 'ratio_old'::text, 'ratio_new'::text, 'event_time'::text, 'venue'::text, 'exercise_start'::text, 'exercise_end'::text, 'offer_pct'::text, 'offer_shares'::text]))` |
| `idx_event_annotation_terms_map_pkey` | Primary key | `PRIMARY KEY (action_type, target_column)` |

### Indexes

| Name | Definition |
|---|---|
| `idx_event_annotation_terms_map_pkey` | `CREATE UNIQUE INDEX idx_event_annotation_terms_map_pkey ON public.idx_event_annotation_terms_map USING btree (action_type, target_column)` |

## idx_stockbit_backfill_status

Per-date control of the date-first Stockbit Broker Summary backfill of 2016-2026 (the user's importer, before the ticker-first import of stockbit_full_broker_import_status): state, filter and request counts, rows written, attempts, error.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Broker Summary trade date the row controls. |
| `backfill_year` | `integer` | No | — | Calendar year of trade_date the backfill batch belongs to (CHECK 2016-2100). |
| `state` | `text` | No | — | queued, fetching, uploading, completed, failed_fetch, failed_reconciliation, failed_database, blocked_auth or blocked_storage (CHECK); every stored row is completed. |
| `expected_filters` | `integer` | No | `0` | No column description has been recorded. |
| `completed_filters` | `integer` | No | `0` | No column description has been recorded. |
| `detail_rows` | `bigint` | No | `0` | No column description has been recorded. |
| `summary_rows` | `bigint` | No | `0` | No column description has been recorded. |
| `request_count` | `bigint` | No | `0` | No column description has been recorded. |
| `attempt_count` | `integer` | No | `0` | Attempts the backfill made for the date. |
| `error_class` | `text` | Yes | — | Exception class of the last error; may remain on a completed row. |
| `error_message` | `text` | Yes | — | Message of the last error. |
| `started_at` | `timestamp with time zone` | Yes | — | Start of the last attempt. |
| `heartbeat_at` | `timestamp with time zone` | No | `now()` | Last progress time. |
| `completed_at` | `timestamp with time zone` | Yes | — | Time the date completed. |
| `updated_at` | `timestamp with time zone` | No | `now()` | Last change of the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `idx_stockbit_backfill_status_attempt_count_check` | Check | `CHECK (attempt_count >= 0)` |
| `idx_stockbit_backfill_status_backfill_year_check` | Check | `CHECK (backfill_year >= 2016 AND backfill_year <= 2100)` |
| `idx_stockbit_backfill_status_completed_filters_check` | Check | `CHECK (completed_filters >= 0)` |
| `idx_stockbit_backfill_status_detail_rows_check` | Check | `CHECK (detail_rows >= 0)` |
| `idx_stockbit_backfill_status_expected_filters_check` | Check | `CHECK (expected_filters >= 0)` |
| `idx_stockbit_backfill_status_request_count_check` | Check | `CHECK (request_count >= 0)` |
| `idx_stockbit_backfill_status_state_check` | Check | `CHECK (state = ANY (ARRAY['queued'::text, 'fetching'::text, 'uploading'::text, 'completed'::text, 'failed_fetch'::text, 'failed_reconciliation'::text, 'failed_database'::text, 'blocked_auth'::text, 'blocked_storage'::text]))` |
| `idx_stockbit_backfill_status_summary_rows_check` | Check | `CHECK (summary_rows >= 0)` |
| `idx_stockbit_backfill_status_pkey` | Primary key | `PRIMARY KEY (trade_date)` |

### Indexes

| Name | Definition |
|---|---|
| `idx_stockbit_backfill_state_date` | `CREATE INDEX idx_stockbit_backfill_state_date ON public.idx_stockbit_backfill_status USING btree (state, trade_date)` |
| `idx_stockbit_backfill_status_pkey` | `CREATE UNIQUE INDEX idx_stockbit_backfill_status_pkey ON public.idx_stockbit_backfill_status USING btree (trade_date)` |

## idx_stockbit_value_corrections

Audit of user-approved corrections to Stockbit Broker Summary values: per trade date, ticker and investor type the summary row before and after, the per-broker patches, the raw source rows and the reason. Holds the BHIT negative-value correction (USER_APPROVED_ABS_BHIT_20261016: negative raw trade values made positive per user instruction; not independently source-verified).

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Trade date of the corrected Broker Summary rows. |
| `ticker` | `text` | No | — | Ticker of the corrected rows. |
| `investor_type` | `text` | No | — | Foreign or Domestic, as in IDX_Broker_Summary. |
| `before_summary` | `jsonb` | No | — | JSON array: the summary row before the correction (date, ticker, investor type, buy value, sell value, two counts, a flag and the source note). |
| `after_summary` | `jsonb` | No | — | JSON array: the same summary row after the correction, its note extended with the reason. |
| `detail_patches` | `jsonb` | No | — | JSON array of per-broker changes: board, broker, investor and the buy and sell values and counts before and after. |
| `raw_source_rows` | `jsonb` | No | — | JSON array: the per-broker rows as the source returned them, kept as the original values. |
| `reason` | `text` | No | — | Approval code and reason of the correction. |
| `created_at` | `timestamp with time zone` | No | `now()` | Time the correction was recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `idx_stockbit_value_corrections_pkey` | Primary key | `PRIMARY KEY (trade_date, ticker, investor_type)` |

### Indexes

| Name | Definition |
|---|---|
| `idx_stockbit_value_corrections_pkey` | `CREATE UNIQUE INDEX idx_stockbit_value_corrections_pkey ON public.idx_stockbit_value_corrections USING btree (trade_date, ticker, investor_type)` |

## intraday_feature_queue

Intraday feature work: per (ticker, timeframe) the first bar the loader changed since the last calculation, with status PENDING, DONE or FAILED, attempts and the last error.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | IDX stock ticker of the series to calculate. |
| `timeframe` | `text` | No | — | Bar length of the series to calculate. |
| `dirty_from` | `timestamp with time zone` | No | — | Earliest bar_time the loader wrote or changed since the last calculation. |
| `status` | `text` | No | `'PENDING'::text` | PENDING, DONE or FAILED. |
| `attempts` | `integer` | No | `0` | Calculations tried since the item was last enqueued. |
| `last_error` | `text` | Yes | — | Class and message of the last failure. |
| `enqueued_at` | `timestamp with time zone` | No | `statement_timestamp()` | Time of the last enqueue. |
| `done_at` | `timestamp with time zone` | Yes | — | Time the last calculation finished. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `intraday_feature_queue_status_check` | Check | `CHECK (status = ANY (ARRAY['PENDING'::text, 'DONE'::text, 'FAILED'::text]))` |
| `intraday_feature_queue_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `intraday_feature_queue_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe)` |

### Indexes

| Name | Definition |
|---|---|
| `intraday_feature_queue_open` | `CREATE INDEX intraday_feature_queue_open ON public.intraday_feature_queue USING btree (timeframe, ticker) WHERE (status <> 'DONE'::text)` |
| `intraday_feature_queue_pkey` | `CREATE UNIQUE INDEX intraday_feature_queue_pkey ON public.intraday_feature_queue USING btree (ticker, timeframe)` |

## intraday_publish_change

Per ticker and timeframe the first intraday bar the loader wrote (inserted or changed) since the last publication, and when: the change record terminal-publisher reads to republish only the intraday files that changed. IHSG included.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Ticker of the series (stock or IHSG). |
| `timeframe` | `text` | No | — | Bar length of the series: 5m, 15m, 1h or 4h. |
| `changed_from` | `timestamp with time zone` | No | — | Open time of the first bar written since the last publication (the earliest within the last 14 days). |
| `changed_at` | `timestamp with time zone` | No | `statement_timestamp()` | Time of the last write of the series. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `intraday_publish_change_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `intraday_publish_change_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe)` |

### Indexes

| Name | Definition |
|---|---|
| `intraday_publish_change_pkey` | `CREATE UNIQUE INDEX intraday_publish_change_pkey ON public.intraday_publish_change USING btree (ticker, timeframe)` |

## price_scale_break

Per ticker and timeframe the price breaks the daily price job found: the stored closes up to old_through are on another scale than TradingView's history (a split, bonus share or rights issue TradingView applied after the bars were stored), with the ratio stored / TradingView. Open while resolved_on is NULL.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `text` | No | — | Ticker of the series. |
| `timeframe` | `text` | No | — | Bar length of the series: D (the daily price table) today; 5m, 15m, 1h and 4h are reserved. |
| `ratio` | `double precision` | No | — | Stored close divided by TradingView's close on the bars on the old scale (their median), rounded to 6 decimals. |
| `old_through` | `date` | No | — | Date of the newest stored bar on the old scale in the last check. |
| `old_bars` | `integer` | No | — | Stored bars at the ratio in the last check. |
| `new_bars` | `integer` | No | — | Stored bars after old_through equal to TradingView in the last check (0: the whole window is on the old scale). |
| `first_seen` | `date` | No | — | Session date of the run that first found the break. |
| `last_seen` | `date` | No | — | Session date of the newest run that found it (or that resolved it). |
| `resolved_on` | `date` | Yes | — | Session date of the run that found the stored bars equal to TradingView again (after the history was pulled again). |
| `source` | `text` | No | — | The job that wrote the row (idx-price-cron). |
| `updated_at` | `timestamp with time zone` | No | `now()` | Time of the last write of the row. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `price_scale_break_check` | Check | `CHECK (last_seen >= first_seen)` |
| `price_scale_break_check1` | Check | `CHECK (resolved_on IS NULL OR resolved_on >= first_seen)` |
| `price_scale_break_new_bars_check` | Check | `CHECK (new_bars >= 0)` |
| `price_scale_break_old_bars_check` | Check | `CHECK (old_bars >= 0)` |
| `price_scale_break_ratio_check` | Check | `CHECK (ratio > 0::double precision AND ratio <> 1::double precision)` |
| `price_scale_break_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['D'::text, '5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `price_scale_break_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, first_seen)` |

### Indexes

| Name | Definition |
|---|---|
| `price_scale_break_open` | `CREATE UNIQUE INDEX price_scale_break_open ON public.price_scale_break USING btree (ticker, timeframe) WHERE (resolved_on IS NULL)` |
| `price_scale_break_pkey` | `CREATE UNIQUE INDEX price_scale_break_pkey ON public.price_scale_break USING btree (ticker, timeframe, first_seen)` |

## price_stock_idx_intraday

Intraday OHLCV bars of the IDX stocks and IHSG at 5m, 15m, 1h and 4h (TradingView). Stocks split-adjusted as TradingView gives them at load time, IHSG unadjusted (column adjustment). Since 2024-12-09 the bars leave out the pre-opening auction, so the first open, the high or low and the session volume can differ from the daily candle (volume median 99.8 %, as low as 68 % on extreme days; before that date equal in 96 % of sessions); the last close equals the daily close apart from closing-auction ticks: never derive the daily candle from these bars or the reverse. Depth from the source: 5m from 2026-07-13, 15m from 2025-11-03, 1h from 2023-01-02, 4h from 2020-01-01, then collected every day. Partitioned by timeframe.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `character varying` | No | — | IDX_Stock_Universe ticker (upper case), the same code as Price_Stock_Indonesia_IDX; IHSG for the index. |
| `timeframe` | `text` | No | — | Bar length: 5m, 15m, 1h or 4h. |
| `bar_time` | `timestamp with time zone` | No | — | Open time of the bar as TradingView gives it (timestamptz; the exchange time zone is Asia/Jakarta). 4h bars open at 09:00 and 13:00; 5m bars include the post-trading minutes 16:00-16:10. |
| `session_date` | `date` | No | — | IDX trading date of the bar in Asia/Jakarta. |
| `open` | `numeric` | No | — | First price of the bar. |
| `high` | `numeric` | No | — | Highest price of the bar. |
| `low` | `numeric` | No | — | Lowest price of the bar. |
| `close` | `numeric` | No | — | Last price of the bar; the last bar of a session closes at the daily close. |
| `volume` | `numeric` | Yes | — | Shares traded in the bar (split-adjusted with the price for stocks). Since 2024-12-09 a session leaves out the pre-opening auction: median 99.8 % of the daily volume, as low as 68 % on extreme days; before that date it equals the daily volume in 96 % of sessions. |
| `adjustment` | `text` | No | — | Price adjustment TradingView applied: splits for stocks, none for the index. |
| `tradingview_symbol` | `character varying` | No | — | TradingView symbol used (IDX_Stock_Universe mapping, e.g. IDX:COMPOSITE for IHSG). |
| `source` | `character varying` | No | `'TradingView'::character varying` | Source system: TradingView. |
| `query_date` | `date` | No | — | Asia/Jakarta date of the request that wrote the bar. |
| `ingestion_time` | `timestamp with time zone` | No | `statement_timestamp()` | Database statement time of the write that created or last changed the bar. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `price_stock_idx_intraday_adjustment_check` | Check | `CHECK (adjustment = ANY (ARRAY['splits'::text, 'none'::text]))` |
| `price_stock_idx_intraday_ohlc` | Check | `CHECK (low <= open AND open <= high AND low <= close AND close <= high AND low >= 0::numeric AND (volume IS NULL OR volume >= 0::numeric))` |
| `price_stock_idx_intraday_ticker_upper` | Check | `CHECK (ticker::text = upper(btrim(ticker::text)))` |
| `price_stock_idx_intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `price_stock_idx_intraday_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `price_stock_idx_intraday_pkey` | `CREATE UNIQUE INDEX price_stock_idx_intraday_pkey ON ONLY public.price_stock_idx_intraday USING btree (ticker, timeframe, bar_time)` |

## price_stock_idx_intraday_15m

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `character varying` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `open` | `numeric` | No | — | No column description has been recorded. |
| `high` | `numeric` | No | — | No column description has been recorded. |
| `low` | `numeric` | No | — | No column description has been recorded. |
| `close` | `numeric` | No | — | No column description has been recorded. |
| `volume` | `numeric` | Yes | — | No column description has been recorded. |
| `adjustment` | `text` | No | — | No column description has been recorded. |
| `tradingview_symbol` | `character varying` | No | — | No column description has been recorded. |
| `source` | `character varying` | No | `'TradingView'::character varying` | No column description has been recorded. |
| `query_date` | `date` | No | — | No column description has been recorded. |
| `ingestion_time` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `price_stock_idx_intraday_adjustment_check` | Check | `CHECK (adjustment = ANY (ARRAY['splits'::text, 'none'::text]))` |
| `price_stock_idx_intraday_ohlc` | Check | `CHECK (low <= open AND open <= high AND low <= close AND close <= high AND low >= 0::numeric AND (volume IS NULL OR volume >= 0::numeric))` |
| `price_stock_idx_intraday_ticker_upper` | Check | `CHECK (ticker::text = upper(btrim(ticker::text)))` |
| `price_stock_idx_intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `price_stock_idx_intraday_15m_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `price_stock_idx_intraday_15m_pkey` | `CREATE UNIQUE INDEX price_stock_idx_intraday_15m_pkey ON public.price_stock_idx_intraday_15m USING btree (ticker, timeframe, bar_time)` |

## price_stock_idx_intraday_1h

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `character varying` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `open` | `numeric` | No | — | No column description has been recorded. |
| `high` | `numeric` | No | — | No column description has been recorded. |
| `low` | `numeric` | No | — | No column description has been recorded. |
| `close` | `numeric` | No | — | No column description has been recorded. |
| `volume` | `numeric` | Yes | — | No column description has been recorded. |
| `adjustment` | `text` | No | — | No column description has been recorded. |
| `tradingview_symbol` | `character varying` | No | — | No column description has been recorded. |
| `source` | `character varying` | No | `'TradingView'::character varying` | No column description has been recorded. |
| `query_date` | `date` | No | — | No column description has been recorded. |
| `ingestion_time` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `price_stock_idx_intraday_adjustment_check` | Check | `CHECK (adjustment = ANY (ARRAY['splits'::text, 'none'::text]))` |
| `price_stock_idx_intraday_ohlc` | Check | `CHECK (low <= open AND open <= high AND low <= close AND close <= high AND low >= 0::numeric AND (volume IS NULL OR volume >= 0::numeric))` |
| `price_stock_idx_intraday_ticker_upper` | Check | `CHECK (ticker::text = upper(btrim(ticker::text)))` |
| `price_stock_idx_intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `price_stock_idx_intraday_1h_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `price_stock_idx_intraday_1h_pkey` | `CREATE UNIQUE INDEX price_stock_idx_intraday_1h_pkey ON public.price_stock_idx_intraday_1h USING btree (ticker, timeframe, bar_time)` |

## price_stock_idx_intraday_4h

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `character varying` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `open` | `numeric` | No | — | No column description has been recorded. |
| `high` | `numeric` | No | — | No column description has been recorded. |
| `low` | `numeric` | No | — | No column description has been recorded. |
| `close` | `numeric` | No | — | No column description has been recorded. |
| `volume` | `numeric` | Yes | — | No column description has been recorded. |
| `adjustment` | `text` | No | — | No column description has been recorded. |
| `tradingview_symbol` | `character varying` | No | — | No column description has been recorded. |
| `source` | `character varying` | No | `'TradingView'::character varying` | No column description has been recorded. |
| `query_date` | `date` | No | — | No column description has been recorded. |
| `ingestion_time` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `price_stock_idx_intraday_adjustment_check` | Check | `CHECK (adjustment = ANY (ARRAY['splits'::text, 'none'::text]))` |
| `price_stock_idx_intraday_ohlc` | Check | `CHECK (low <= open AND open <= high AND low <= close AND close <= high AND low >= 0::numeric AND (volume IS NULL OR volume >= 0::numeric))` |
| `price_stock_idx_intraday_ticker_upper` | Check | `CHECK (ticker::text = upper(btrim(ticker::text)))` |
| `price_stock_idx_intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `price_stock_idx_intraday_4h_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `price_stock_idx_intraday_4h_pkey` | `CREATE UNIQUE INDEX price_stock_idx_intraday_4h_pkey ON public.price_stock_idx_intraday_4h USING btree (ticker, timeframe, bar_time)` |

## price_stock_idx_intraday_5m

No description has been recorded.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `ticker` | `character varying` | No | — | No column description has been recorded. |
| `timeframe` | `text` | No | — | No column description has been recorded. |
| `bar_time` | `timestamp with time zone` | No | — | No column description has been recorded. |
| `session_date` | `date` | No | — | No column description has been recorded. |
| `open` | `numeric` | No | — | No column description has been recorded. |
| `high` | `numeric` | No | — | No column description has been recorded. |
| `low` | `numeric` | No | — | No column description has been recorded. |
| `close` | `numeric` | No | — | No column description has been recorded. |
| `volume` | `numeric` | Yes | — | No column description has been recorded. |
| `adjustment` | `text` | No | — | No column description has been recorded. |
| `tradingview_symbol` | `character varying` | No | — | No column description has been recorded. |
| `source` | `character varying` | No | `'TradingView'::character varying` | No column description has been recorded. |
| `query_date` | `date` | No | — | No column description has been recorded. |
| `ingestion_time` | `timestamp with time zone` | No | `statement_timestamp()` | No column description has been recorded. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `price_stock_idx_intraday_adjustment_check` | Check | `CHECK (adjustment = ANY (ARRAY['splits'::text, 'none'::text]))` |
| `price_stock_idx_intraday_ohlc` | Check | `CHECK (low <= open AND open <= high AND low <= close AND close <= high AND low >= 0::numeric AND (volume IS NULL OR volume >= 0::numeric))` |
| `price_stock_idx_intraday_ticker_upper` | Check | `CHECK (ticker::text = upper(btrim(ticker::text)))` |
| `price_stock_idx_intraday_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `price_stock_idx_intraday_5m_pkey` | Primary key | `PRIMARY KEY (ticker, timeframe, bar_time)` |

### Indexes

| Name | Definition |
|---|---|
| `price_stock_idx_intraday_5m_pkey` | `CREATE UNIQUE INDEX price_stock_idx_intraday_5m_pkey ON public.price_stock_idx_intraday_5m USING btree (ticker, timeframe, bar_time)` |

## price_stock_idx_intraday_quality

Completeness of each timeframe and session of price_stock_idx_intraday after every write. Stocks with bars against the daily table's stocks with a final candle and volume > 0 that date (short by more than max(5, 2 %) fails); median bars per stock and IHSG bars against the 20 earlier sessions of the same day class (Friday or not) whose check did not fail. Sessions before the timeframe's depth start (derived: the latest first session among stocks whose intraday history is cut by the source) are BEFORE_DEPTH. Status COMPLETE, INCOMPLETE, UNCHECKED or BEFORE_DEPTH with a plain Indonesian remark. Loads are never refused.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `timeframe` | `text` | No | — | Bar length of the checked session. |
| `session_date` | `date` | No | — | Checked IDX trading date. |
| `stocks` | `integer` | No | — | Stocks (not the index) with at least one bar in the session. |
| `stock_bars` | `integer` | No | — | Bars of those stocks in the session. |
| `median_bars_per_stock` | `numeric` | No | — | Median bars per stock with bars (illiquid stocks have fewer). |
| `index_bars` | `integer` | No | — | Bars of the universe index (IHSG) in the session. |
| `status` | `text` | No | — | COMPLETE, INCOMPLETE (a check failed), UNCHECKED (no daily candles on the date, or fewer than 5 earlier sessions of the same day class) or BEFORE_DEPTH (before the source depth of the timeframe: only part of the stocks can have bars). |
| `findings` | `jsonb` | No | `'[]'::jsonb` | JSON array of the failed checks: check, value, usual (the baseline median). |
| `baseline` | `jsonb` | Yes | — | JSON: number of earlier sessions used and their medians. |
| `remark` | `text` | Yes | — | Plain Indonesian remark: what is missing and how to fix it; for UNCHECKED, why it is not compared. |
| `checked_at` | `timestamp with time zone` | No | `statement_timestamp()` | Time of the last recomputation. |
| `checked_by` | `text` | Yes | — | application_name of the session that wrote the bars (the loader). |
| `expected_stocks` | `integer` | Yes | — | Stocks with a final daily candle and volume > 0 in Price_Stock_Indonesia_IDX on the session date: the stocks expected to have bars. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `price_stock_idx_intraday_quality_status_check` | Check | `CHECK (status = ANY (ARRAY['COMPLETE'::text, 'INCOMPLETE'::text, 'UNCHECKED'::text, 'BEFORE_DEPTH'::text]))` |
| `price_stock_idx_intraday_quality_timeframe_check` | Check | `CHECK (timeframe = ANY (ARRAY['5m'::text, '15m'::text, '1h'::text, '4h'::text]))` |
| `price_stock_idx_intraday_quality_pkey` | Primary key | `PRIMARY KEY (timeframe, session_date)` |

### Indexes

| Name | Definition |
|---|---|
| `price_stock_idx_intraday_quality_pkey` | `CREATE UNIQUE INDEX price_stock_idx_intraday_quality_pkey ON public.price_stock_idx_intraday_quality USING btree (timeframe, session_date)` |

## stockbit_broker_summary_load_log

Per-trading-date Stockbit broker-summary load progress, retries, and review state.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `target_table` | `text` | No | — | Schema-qualified table populated by the load. |
| `trade_date` | `date` | No | — | Trading date covered by this load record. |
| `status` | `text` | No | — | Per-date state: COMPLETED or NEEDS_REVIEW. |
| `filter_count` | `integer` | No | — | Number of broker/investor/board combinations processed. |
| `request_count` | `integer` | No | — | Number of Stockbit API requests made. |
| `row_count` | `bigint` | No | — | Number of summary rows stored for the trading date. |
| `response_bytes` | `bigint` | No | — | Total Stockbit response payload size in bytes. |
| `fetch_elapsed_ms` | `bigint` | No | — | Cumulative API request duration in milliseconds. |
| `completed_at` | `timestamp with time zone` | Yes | — | UTC timestamp when the date completed successfully; null while NEEDS_REVIEW. |
| `attempt_count` | `integer` | No | `0` | Cumulative number of date-level attempts across supervisor restarts. |
| `last_error` | `text` | Yes | — | Most recent error for a date; cleared after a successful load. |
| `last_attempt_at` | `timestamp with time zone` | Yes | — | UTC timestamp of the latest attempt. |
| `status_changed_at` | `timestamp with time zone` | No | `CURRENT_TIMESTAMP` | UTC timestamp when this date's status was last changed. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `stockbit_broker_summary_load_log_pkey` | Primary key | `PRIMARY KEY (target_table, trade_date)` |

### Indexes

| Name | Definition |
|---|---|
| `stockbit_broker_summary_load_log_pkey` | `CREATE UNIQUE INDEX stockbit_broker_summary_load_log_pkey ON public.stockbit_broker_summary_load_log USING btree (target_table, trade_date)` |

## stockbit_corporate_action

Stockbit corporate actions of IDX listed securities: dividend, stock split, reverse split, bonus share, rights issue, warrant (structured warrants on their underlying ticker), tender offer, RUPS and public expose. Typed key dates plus the verbatim Stockbit row.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `corporate_action_key` | `text` | No | — | Stable key: Stockbit type slug, colon, Stockbit event id (e.g. dividend:12345). |
| `action_type` | `text` | No | — | Corporate action type: DIVIDEND, STOCK_DIVIDEND, STOCK_SPLIT, REVERSE_SPLIT, BONUS_SHARE, RIGHT_ISSUE, WARRANT, TENDER_OFFER, RUPS, PUBLIC_EXPOSE. |
| `source_slug` | `text` | No | — | Stockbit endpoint slug of /corpaction/{slug}. |
| `source_record_id` | `text` | No | — | Stockbit event id from the type's id field (dividend_id, stocksplit_id, ...). |
| `symbol` | `text` | No | — | Security code as Stockbit gives it (company_symbol), including structured-warrant codes. |
| `ticker` | `text` | No | — | Chart ticker: the 4-letter underlying of a structured warrant (IDX code pattern AAAA + 6 characters, underlying a known stock), else symbol. |
| `instrument_code` | `text` | Yes | — | Original structured-warrant code when ticker is its underlying. |
| `annotation_date` | `date` | No | — | Chart marker date: ex date (dividend, split, bonus, rights), trading start (warrant), offer start (tender), meeting date (RUPS), expose date. |
| `annotation_date_role` | `text` | No | — | Meaning of annotation_date: EX_DATE, TRADING_START, OFFER_START, MEETING_DATE, EXPOSE_DATE. |
| `cum_date` | `date` | Yes | — | Cum date from Stockbit. |
| `ex_date` | `date` | Yes | — | Ex date from Stockbit. |
| `record_date` | `date` | Yes | — | Recording date (RUPS: eligible date). |
| `pay_date` | `date` | Yes | — | Payment date (dividend, bonus, tender). |
| `start_date` | `date` | Yes | — | Start of the period: rights trading, warrant trading, tender offer, RUPS or expose date. |
| `end_date` | `date` | Yes | — | End of the period: rights trading, warrant trading, tender offer. |
| `source_payload` | `jsonb` | No | — | Verbatim Stockbit row; every detail (ratios, prices, venues) is kept here. |
| `first_seen_at` | `timestamp with time zone` | No | — | First pull that saw the row. |
| `last_seen_at` | `timestamp with time zone` | No | — | Latest pull that saw the row. |
| `source_removed_at` | `timestamp with time zone` | Yes | — | First pull that no longer returned the row; the row is kept, not deleted. |
| `load_run_id` | `text` | No | — | Run id of the latest load that wrote the row. |
| `ingestion_time` | `timestamp with time zone` | No | `statement_timestamp()` | Database time of the first insert. |
| `updated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Database time of the latest change of the row's content or removal state. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `stockbit_corporate_action_action_type_check` | Check | `CHECK (action_type = ANY (ARRAY['DIVIDEND'::text, 'STOCK_DIVIDEND'::text, 'STOCK_SPLIT'::text, 'REVERSE_SPLIT'::text, 'BONUS_SHARE'::text, 'RIGHT_ISSUE'::text, 'WARRANT'::text, 'TENDER_OFFER'::text, 'RUPS'::text, 'PUBLIC_EXPOSE'::text]))` |
| `stockbit_corporate_action_annotation_date_role_check` | Check | `CHECK (annotation_date_role = ANY (ARRAY['EX_DATE'::text, 'TRADING_START'::text, 'OFFER_START'::text, 'MEETING_DATE'::text, 'EXPOSE_DATE'::text]))` |
| `stockbit_corporate_action_check` | Check | `CHECK (corporate_action_key = ((source_slug || ':'::text) || source_record_id))` |
| `stockbit_corporate_action_check1` | Check | `CHECK (last_seen_at >= first_seen_at)` |
| `stockbit_corporate_action_corporate_action_key_check` | Check | `CHECK (corporate_action_key ~ '^[a-z_]+:[^:]+$'::text)` |
| `stockbit_corporate_action_symbol_check` | Check | `CHECK (symbol = upper(btrim(symbol)) AND symbol <> ''::text)` |
| `stockbit_corporate_action_ticker_check` | Check | `CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''::text)` |
| `stockbit_corporate_action_pkey` | Primary key | `PRIMARY KEY (corporate_action_key)` |
| `stockbit_corporate_action_source_slug_source_record_id_key` | Unique | `UNIQUE (source_slug, source_record_id)` |

### Indexes

| Name | Definition |
|---|---|
| `stockbit_corporate_action_pkey` | `CREATE UNIQUE INDEX stockbit_corporate_action_pkey ON public.stockbit_corporate_action USING btree (corporate_action_key)` |
| `stockbit_corporate_action_source_slug_source_record_id_key` | `CREATE UNIQUE INDEX stockbit_corporate_action_source_slug_source_record_id_key ON public.stockbit_corporate_action USING btree (source_slug, source_record_id)` |
| `stockbit_corporate_action_ticker_date_idx` | `CREATE INDEX stockbit_corporate_action_ticker_date_idx ON public.stockbit_corporate_action USING btree (ticker, annotation_date)` |

## stockbit_full_broker_import_status

Per-date control of the ticker-first Broker Summary import (the user's importer, then stockbit-updater): manifest hash of the symbol list, state, expected and completed symbols, rows, anomaly symbols, heartbeat, error.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `trade_date` | `date` | No | — | Broker Summary trade date. |
| `manifest_hash` | `text` | No | — | SHA-256 of the symbol list fetched for the date. |
| `state` | `text` | No | — | fetching, completed or failed. |
| `expected_symbols` | `integer` | No | — | Symbols in the list for the date. |
| `completed_symbols` | `integer` | No | `0` | Symbols whose six filters finished. |
| `row_count` | `bigint` | No | `0` | IDX_Broker_Summary rows written for the date. |
| `anomaly_symbols` | `integer` | No | `0` | Symbols with a retained source anomaly (missing average, buy/sell imbalance). |
| `heartbeat_at` | `timestamp with time zone` | No | `now()` | Last progress time. |
| `completed_at` | `timestamp with time zone` | Yes | — | Commit time of the date. |
| `error_message` | `text` | Yes | — | Error that stopped the date. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `stockbit_full_broker_import_status_pkey` | Primary key | `PRIMARY KEY (trade_date)` |

### Indexes

| Name | Definition |
|---|---|
| `stockbit_full_broker_import_status_pkey` | `CREATE UNIQUE INDEX stockbit_full_broker_import_status_pkey ON public.stockbit_full_broker_import_status USING btree (trade_date)` |

## stockbit_insider_transaction

Stockbit insider and major holder share movements of IDX stocks (IDX insider reports and KSEI 5% holder changes): holder, role, nationality, broker, shares before/after/change, ownership percent, price, value, origin.

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `insider_key` | `text` | No | — | Stable key: INS, hash of ticker, holder id, date, action, shares before/after/change, price and origin, and the payload variant number. |
| `ticker` | `text` | No | — | IDX stock code. |
| `transaction_date` | `date` | No | — | Movement date from Stockbit (KSEI: report date of the position). |
| `action_type` | `text` | No | — | Movement type from Stockbit without the ACTION_TYPE_ prefix: BUY, SELL, CROSS, TRANSFER, RIGHT_ISSUE, WARRANT_EXERCISE, ... |
| `holder_id` | `text` | Yes | — | Stockbit holder id (the API field id identifies the holder, not the movement). |
| `holder_name` | `text` | Yes | — | Holder name. |
| `holder_roles` | `ARRAY` | No | `'{}'::text[]` | Insider roles: DIREKTUR, KOMISARIS, PENGENDALI. |
| `holder_nationality` | `text` | Yes | — | LOCAL or FOREIGN. |
| `broker_code` | `text` | Yes | — | Broker code of the movement. |
| `shares_before` | `numeric` | No | — | Shares held before the movement. |
| `shares_after` | `numeric` | No | — | Shares held after the movement. |
| `shares_change` | `numeric` | No | — | shares_after minus shares_before (positive buy/added, negative sell/reduced). |
| `pct_before` | `numeric` | Yes | — | Stockbit ownership percent before, on the previous report's share base (kept for completeness; not shown in the annotation). |
| `pct_after` | `numeric` | Yes | — | Current %: Stockbit ownership percent after the movement = shares_after / current shares outstanding. |
| `pct_change` | `numeric` | Yes | — | Change %: Stockbit shares_change / current shares outstanding; not pct_after minus pct_before. |
| `pct_quality_flag` | `text` | No | — | In-row check: pct_change vs pct_after x shares_change / shares_after: OK, ROUNDING, INCONSISTENT, NOT_CHECKABLE (shares_change or shares_after 0), INVALID_SENTINEL. |
| `price` | `numeric` | Yes | — | Movement price per share. |
| `is_estimated_price` | `boolean` | No | — | TRUE when the price is Stockbit's estimate (most KSEI rows). |
| `value_idr` | `numeric` | Yes | — | Movement value (shares x price). |
| `data_origin` | `text` | No | — | IDX (insider report) or KSEI (5% holder position change). |
| `source_copies` | `integer` | No | — | How many identical copies of this movement Stockbit listed in the pull (exact duplicates are one row). |
| `source_payload` | `jsonb` | No | — | Verbatim Stockbit movement. |
| `first_seen_at` | `timestamp with time zone` | No | — | First pull that saw the row. |
| `last_seen_at` | `timestamp with time zone` | No | — | Latest pull that saw the row. |
| `source_removed_at` | `timestamp with time zone` | Yes | — | First pull that no longer returned the row; the row is kept, not deleted. |
| `load_run_id` | `text` | No | — | Run id of the latest load that wrote the row. |
| `ingestion_time` | `timestamp with time zone` | No | `statement_timestamp()` | Database time of the first insert. |
| `updated_at` | `timestamp with time zone` | No | `statement_timestamp()` | Database time of the latest change of the row's content or removal state. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `stockbit_insider_transaction_check` | Check | `CHECK ((shares_after - shares_before) = shares_change)` |
| `stockbit_insider_transaction_check1` | Check | `CHECK (last_seen_at >= first_seen_at)` |
| `stockbit_insider_transaction_insider_key_check` | Check | `CHECK (insider_key ~ '^INS:[0-9a-f]{24}:[1-9][0-9]*$'::text)` |
| `stockbit_insider_transaction_pct_quality_flag_check` | Check | `CHECK (pct_quality_flag = ANY (ARRAY['OK'::text, 'ROUNDING'::text, 'INCONSISTENT'::text, 'NOT_CHECKABLE'::text, 'INVALID_SENTINEL'::text]))` |
| `stockbit_insider_transaction_source_copies_check` | Check | `CHECK (source_copies >= 1)` |
| `stockbit_insider_transaction_ticker_check` | Check | `CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''::text)` |
| `stockbit_insider_transaction_pkey` | Primary key | `PRIMARY KEY (insider_key)` |

### Indexes

| Name | Definition |
|---|---|
| `stockbit_insider_transaction_pkey` | `CREATE UNIQUE INDEX stockbit_insider_transaction_pkey ON public.stockbit_insider_transaction USING btree (insider_key)` |
| `stockbit_insider_transaction_ticker_date_idx` | `CREATE INDEX stockbit_insider_transaction_ticker_date_idx ON public.stockbit_insider_transaction USING btree (ticker, transaction_date)` |

## terminal_publish_signal

One row per finished loader run that changed data (price, fixed income, intraday, broker round): the signal that its tables are full, after which terminal-publisher runs (Run Now by telegram-monitor).

### Columns

| Column | Type | Nullable | Default | Definition |
|---|---|---|---|---|
| `signal_id` | `bigint` | No | — | Row identity, in insertion order. |
| `source` | `text` | No | — | Who finished: the monitoring table of the loader (Monitoring_Price_ALL, Monitoring_Fixed_Income, Monitoring_Stockbit_Update) or Terminal_Publish_Request for a loader without one (idx-intraday-cron). |
| `execution_id` | `text` | No | — | The loader run's execution id, as in its monitoring row. |
| `run_type` | `text` | Yes | — | DAILY or RECOVERY when the loader has one. |
| `changed` | `integer` | No | — | How much the run changed: updated symbols or series, broker rows, or bars written. |
| `created_at` | `timestamp with time zone` | No | `statement_timestamp()` | When telegram-monitor recorded the signal. |
| `trigger_status` | `text` | No | `'PENDING'::text` | PENDING, TRIGGERED (Run Now accepted), NOT_CONFIGURED (no token or instance id) or FAILED. |
| `trigger_error` | `text` | Yes | — | The class of the Run Now failure. |
| `triggered_at` | `timestamp with time zone` | Yes | — | When Run Now was accepted. |

### Constraints

| Name | Type | Definition |
|---|---|---|
| `terminal_publish_signal_changed_check` | Check | `CHECK (changed >= 0)` |
| `terminal_publish_signal_execution_id_check` | Check | `CHECK (execution_id ~ '^[A-Za-z0-9._:-]{1,200}$'::text)` |
| `terminal_publish_signal_run_type_check` | Check | `CHECK (run_type IS NULL OR run_type ~ '^[A-Z_]{1,32}$'::text)` |
| `terminal_publish_signal_source_check` | Check | `CHECK (source ~ '^[A-Za-z][A-Za-z0-9_]{0,63}$'::text)` |
| `terminal_publish_signal_trigger_error_check` | Check | `CHECK (trigger_error IS NULL OR length(trigger_error) <= 300)` |
| `terminal_publish_signal_trigger_status_check` | Check | `CHECK (trigger_status = ANY (ARRAY['PENDING'::text, 'TRIGGERED'::text, 'NOT_CONFIGURED'::text, 'FAILED'::text]))` |
| `terminal_publish_signal_pkey` | Primary key | `PRIMARY KEY (signal_id)` |
| `terminal_publish_signal_once` | Unique | `UNIQUE (source, execution_id)` |

### Indexes

| Name | Definition |
|---|---|
| `terminal_publish_signal_created` | `CREATE INDEX terminal_publish_signal_created ON public.terminal_publish_signal USING btree (created_at)` |
| `terminal_publish_signal_once` | `CREATE UNIQUE INDEX terminal_publish_signal_once ON public.terminal_publish_signal USING btree (source, execution_id)` |
| `terminal_publish_signal_pkey` | `CREATE UNIQUE INDEX terminal_publish_signal_pkey ON public.terminal_publish_signal USING btree (signal_id)` |

## Views

| View Name | Definition |
|---|---|
| `Feature_05_Foreign_Domestic_Broker_Detail_Stock` | View of Feature_05_Foreign_Domestic_Broker_Detail limited to the current IDX stock universe (IDX_Stock_Universe "Security Type" = stock), without calculated_at. The object exposed to the AI. Broker-level daily buy/sell value, lots and frequency by investor type and board; the only source of Feature 06. |
| `Feature_06_Foreign_Domestic_Stock` | View of Feature_06_Foreign_Domestic limited to the current IDX stock universe (IDX_Stock_Universe "Security Type" = stock), without calculated_at. The object exposed to the AI. Stock-level foreign/domestic flow, persistence, z-scores and percentiles, strength and frequency analytics per ticker, board and date. |
| `Price_Fixed_Income_Final` | View of the final daily (Timeframe 1D, is_final) bars of Price_Fixed_Income with the analytical columns only: country, instrument_name, ticker, metric_type, date, open, high, low, close, value_unit. The object exposed to the AI. |
| `Stock_List_By_Ticker` | View: per ticker, the KONGLO groups and indices that hold it now (enabled lists), whether it is in IDX_Stock_Universe and its universe Security Type. |

## Feature_05_Foreign_Domestic_Broker_Detail_Stock

View of Feature_05_Foreign_Domestic_Broker_Detail limited to the current IDX stock universe (IDX_Stock_Universe "Security Type" = stock), without calculated_at. The object exposed to the AI. Broker-level daily buy/sell value, lots and frequency by investor type and board; the only source of Feature 06.

### Columns

| Column | Type | Definition |
|---|---|---|
| `trade_date` | `date` | Exchange trading date of the source row. |
| `ticker` | `text` | Source Symbol, including warrants and rights. |
| `broker` | `text` | Two-character broker code. |
| `market_board` | `text` | Source board: Regular, Nego or Tunai. |
| `investor_type` | `text` | Source investor identity: Foreign or Domestic, not broker domicile. |
| `buy_value` | `numeric` | Gross buy value. |
| `sell_value` | `numeric` | Gross sell value. |
| `net_value` | `numeric` | Net buy value; positive is net buying, negative net selling. |
| `buy_lots` | `numeric` | Lots bought (1 lot = 100 shares; odd lots as fractions). |
| `sell_lots` | `numeric` | Lots sold (1 lot = 100 shares; odd lots as fractions). |
| `net_lots` | `numeric` | Net lots; positive is net buying. |
| `buy_freq` | `bigint` | Number of buy transactions. |
| `sell_freq` | `bigint` | Number of sell transactions. |
| `source_balance_gap` | `boolean` | Internal: total buy value over all brokers differs from total sell value for this date, ticker and board in the source (ERRORS M157). |

### View definition

```sql
SELECT trade_date,
    ticker,
    broker,
    market_board,
    investor_type,
    buy_value,
    sell_value,
    net_value,
    buy_lots,
    sell_lots,
    net_lots,
    buy_freq,
    sell_freq,
    source_balance_gap
   FROM "Feature_05_Foreign_Domestic_Broker_Detail" f
  WHERE (ticker IN ( SELECT u."Ticker"
           FROM "IDX_Stock_Universe" u
          WHERE u."Security Type" = 'stock'::text));
```

## Feature_06_Foreign_Domestic_Stock

View of Feature_06_Foreign_Domestic limited to the current IDX stock universe (IDX_Stock_Universe "Security Type" = stock), without calculated_at. The object exposed to the AI. Stock-level foreign/domestic flow, persistence, z-scores and percentiles, strength and frequency analytics per ticker, board and date.

### Columns

| Column | Type | Definition |
|---|---|---|
| `trade_date` | `date` | Trading date on which this board of the ticker traded. |
| `ticker` | `text` | Source symbol (Feature 05 ticker). |
| `market_board` | `text` | Source board: Regular, Nego or Tunai; no ALL board (user decision). |
| `foreign_buy_1d` | `numeric` | Foreign buy value for the ticker, date and board. |
| `foreign_sell_1d` | `numeric` | Foreign sell value for the ticker, date and board. |
| `foreign_net_1d` | `numeric` | Foreign net value; positive is net buying for the ticker, date and board. |
| `domestic_buy_1d` | `numeric` | Domestic buy value for the ticker, date and board. |
| `domestic_sell_1d` | `numeric` | Domestic sell value for the ticker, date and board. |
| `domestic_net_1d` | `numeric` | Domestic net value; positive is net buying for the ticker, date and board. |
| `foreign_cumulative_net` | `numeric` | Running total of foreign net value since the ticker's first session on this board's history. |
| `domestic_cumulative_net` | `numeric` | Running total of domestic net value since the ticker's first session on this board's history. |
| `foreign_net_5d` | `numeric` | Foreign net value over the last 5 sessions. |
| `foreign_net_10d` | `numeric` | Foreign net value over the last 10 sessions. |
| `foreign_net_20d` | `numeric` | Foreign net value over the last 20 sessions. |
| `foreign_net_40d` | `numeric` | Foreign net value over the last 40 sessions. |
| `foreign_net_60d` | `numeric` | Foreign net value over the last 60 sessions. |
| `domestic_net_5d` | `numeric` | Domestic net value over the last 5 sessions. |
| `domestic_net_10d` | `numeric` | Domestic net value over the last 10 sessions. |
| `domestic_net_20d` | `numeric` | Domestic net value over the last 20 sessions. |
| `domestic_net_60d` | `numeric` | Domestic net value over the last 60 sessions. |
| `foreign_net_turnover_ratio_1d` | `double precision` | Foreign net value as a share of total traded value (buy side). |
| `foreign_net_turnover_ratio_5d` | `double precision` | Foreign net value over 5 sessions as a share of 5-session traded value. |
| `foreign_net_turnover_ratio_20d` | `double precision` | Foreign net value over 20 sessions as a share of 20-session traded value. |
| `foreign_buy_share_1d` | `double precision` | Foreign buying as a share of traded value. |
| `foreign_sell_share_1d` | `double precision` | Foreign selling as a share of traded value. |
| `foreign_buy_days_5d` | `smallint` | Sessions with foreign net buying in the last 5 sessions. |
| `foreign_buy_days_10d` | `smallint` | Sessions with foreign net buying in the last 10 sessions. |
| `foreign_buy_days_20d` | `smallint` | Sessions with foreign net buying in the last 20 sessions. |
| `foreign_buy_days_40d` | `smallint` | Sessions with foreign net buying in the last 40 sessions. |
| `foreign_sell_days_5d` | `smallint` | Sessions with foreign net selling in the last 5 sessions. |
| `foreign_sell_days_10d` | `smallint` | Sessions with foreign net selling in the last 10 sessions. |
| `foreign_sell_days_20d` | `smallint` | Sessions with foreign net selling in the last 20 sessions. |
| `foreign_sell_days_40d` | `smallint` | Sessions with foreign net selling in the last 40 sessions. |
| `foreign_net_zscore_5d_base252d` | `double precision` | Z-score of today's 5-session foreign net against its previous 252 values. |
| `foreign_net_zscore_10d_base252d` | `double precision` | Z-score of today's 10-session foreign net against its previous 252 values. |
| `foreign_net_zscore_20d_base252d` | `double precision` | Z-score of today's 20-session foreign net against its previous 252 values. |
| `foreign_net_zscore_40d_base252d` | `double precision` | Z-score of today's 40-session foreign net against its previous 252 values. |
| `foreign_net_zscore_60d_base252d` | `double precision` | Z-score of today's 60-session foreign net against its previous 252 values. |
| `foreign_net_percentile_5d_base252d` | `double precision` | Midrank percentile of today's 5-session foreign net among its previous 252 values. |
| `foreign_net_percentile_10d_base252d` | `double precision` | Midrank percentile of today's 10-session foreign net among its previous 252 values. |
| `foreign_net_percentile_20d_base252d` | `double precision` | Midrank percentile of today's 20-session foreign net among its previous 252 values. |
| `foreign_net_percentile_40d_base252d` | `double precision` | Midrank percentile of today's 40-session foreign net among its previous 252 values. |
| `foreign_net_percentile_60d_base252d` | `double precision` | Midrank percentile of today's 60-session foreign net among its previous 252 values. |
| `foreign_net_zscore_5d_base60d` | `double precision` | Z-score of today's 5-session foreign net against its previous 60 values. |
| `foreign_net_zscore_10d_base60d` | `double precision` | Z-score of today's 10-session foreign net against its previous 60 values. |
| `foreign_net_zscore_20d_base60d` | `double precision` | Z-score of today's 20-session foreign net against its previous 60 values. |
| `foreign_net_percentile_5d_base60d` | `double precision` | Midrank percentile of today's 5-session foreign net among its previous 60 values. |
| `foreign_net_percentile_10d_base60d` | `double precision` | Midrank percentile of today's 10-session foreign net among its previous 60 values. |
| `foreign_net_percentile_20d_base60d` | `double precision` | Midrank percentile of today's 20-session foreign net among its previous 60 values. |
| `foreign_flow_vs_prev_20d` | `numeric` | Foreign net of the last 20 sessions minus the 20 sessions before them. |
| `foreign_flow_vs_prev_40d` | `numeric` | Foreign net of the last 40 sessions minus the 40 sessions before them. |
| `foreign_strength_20d` | `double precision` | Direction consistency of daily foreign net ratios over 20 sessions. |
| `foreign_strength_50d` | `double precision` | Direction consistency of daily foreign net ratios over 50 sessions. |
| `foreign_strength_momentum_5d` | `double precision` | Change of foreign_strength_20d over 5 sessions. |
| `foreign_buy_freq_1d` | `bigint` | Foreign buy transactions. |
| `foreign_sell_freq_1d` | `bigint` | Foreign sell transactions. |
| `domestic_buy_freq_1d` | `bigint` | Domestic buy transactions. |
| `domestic_sell_freq_1d` | `bigint` | Domestic sell transactions. |
| `foreign_freq_imbalance_1d` | `double precision` | Foreign buy versus sell transaction imbalance. |
| `foreign_freq_imbalance_20d` | `double precision` | Foreign transaction imbalance over 20 sessions. |
| `foreign_buy_freq_share_1d` | `double precision` | Foreign share of buy transactions. |
| `foreign_sell_freq_share_1d` | `double precision` | Foreign share of sell transactions. |
| `foreign_avg_buy_value_per_freq_1d` | `double precision` | Average foreign buy value per transaction (ticket size). |
| `foreign_avg_sell_value_per_freq_1d` | `double precision` | Average foreign sell value per transaction. |
| `foreign_buy_sell_ticket_ratio_1d` | `double precision` | Foreign average buy ticket divided by average sell ticket. |
| `foreign_avg_buy_lots_per_freq_1d` | `double precision` | Average foreign lots per buy transaction. |
| `foreign_avg_sell_lots_per_freq_1d` | `double precision` | Average foreign lots per sell transaction. |
| `domestic_freq_imbalance_1d` | `double precision` | Domestic buy versus sell transaction imbalance. |
| `domestic_freq_imbalance_20d` | `double precision` | Domestic transaction imbalance over 20 sessions. |
| `domestic_buy_freq_share_1d` | `double precision` | Domestic share of buy transactions. |
| `domestic_sell_freq_share_1d` | `double precision` | Domestic share of sell transactions. |
| `domestic_avg_buy_value_per_freq_1d` | `double precision` | Average domestic buy value per transaction (ticket size). |
| `domestic_avg_sell_value_per_freq_1d` | `double precision` | Average domestic sell value per transaction. |
| `domestic_buy_sell_ticket_ratio_1d` | `double precision` | Domestic average buy ticket divided by average sell ticket. |
| `domestic_avg_buy_lots_per_freq_1d` | `double precision` | Average domestic lots per buy transaction. |
| `domestic_avg_sell_lots_per_freq_1d` | `double precision` | Average domestic lots per sell transaction. |
| `domestic_buy_freq_share_change_5d_vs_prev20d` | `double precision` | Change of the domestic share of buy transactions: last 5 sessions versus the 20 before. |
| `foreign_buy_freq_share_change_5d_vs_prev20d` | `double precision` | Change of the foreign share of buy transactions: last 5 sessions versus the 20 before. |
| `domestic_buy_value_per_freq_change_5d_vs_prev20d` | `double precision` | Percent change of the domestic average buy value per transaction: last 5 sessions versus the 20 before. |
| `foreign_buy_value_per_freq_change_5d_vs_prev20d` | `double precision` | Percent change of the foreign average buy value per transaction: last 5 sessions versus the 20 before. |
| `domestic_sell_freq_share_change_5d_vs_prev20d` | `double precision` | Change of the domestic share of sell transactions: last 5 sessions versus the 20 before. |
| `foreign_sell_freq_share_change_5d_vs_prev20d` | `double precision` | Change of the foreign share of sell transactions: last 5 sessions versus the 20 before. |
| `domestic_sell_value_per_freq_change_5d_vs_prev20d` | `double precision` | Percent change of the domestic average sell value per transaction: last 5 sessions versus the 20 before. |
| `foreign_sell_value_per_freq_change_5d_vs_prev20d` | `double precision` | Percent change of the foreign average sell value per transaction: last 5 sessions versus the 20 before. |
| `foreign_value_freq_sign_mismatch_1d` | `boolean` | Foreign net value and foreign net transaction count point in different directions. |
| `source_balance_gap` | `boolean` | Internal: Feature 05 marks this date, ticker and board as a source gap (ERRORS M157). |

### View definition

```sql
SELECT trade_date,
    ticker,
    market_board,
    foreign_buy_1d,
    foreign_sell_1d,
    foreign_net_1d,
    domestic_buy_1d,
    domestic_sell_1d,
    domestic_net_1d,
    foreign_cumulative_net,
    domestic_cumulative_net,
    foreign_net_5d,
    foreign_net_10d,
    foreign_net_20d,
    foreign_net_40d,
    foreign_net_60d,
    domestic_net_5d,
    domestic_net_10d,
    domestic_net_20d,
    domestic_net_60d,
    foreign_net_turnover_ratio_1d,
    foreign_net_turnover_ratio_5d,
    foreign_net_turnover_ratio_20d,
    foreign_buy_share_1d,
    foreign_sell_share_1d,
    foreign_buy_days_5d,
    foreign_buy_days_10d,
    foreign_buy_days_20d,
    foreign_buy_days_40d,
    foreign_sell_days_5d,
    foreign_sell_days_10d,
    foreign_sell_days_20d,
    foreign_sell_days_40d,
    foreign_net_zscore_5d_base252d,
    foreign_net_zscore_10d_base252d,
    foreign_net_zscore_20d_base252d,
    foreign_net_zscore_40d_base252d,
    foreign_net_zscore_60d_base252d,
    foreign_net_percentile_5d_base252d,
    foreign_net_percentile_10d_base252d,
    foreign_net_percentile_20d_base252d,
    foreign_net_percentile_40d_base252d,
    foreign_net_percentile_60d_base252d,
    foreign_net_zscore_5d_base60d,
    foreign_net_zscore_10d_base60d,
    foreign_net_zscore_20d_base60d,
    foreign_net_percentile_5d_base60d,
    foreign_net_percentile_10d_base60d,
    foreign_net_percentile_20d_base60d,
    foreign_flow_vs_prev_20d,
    foreign_flow_vs_prev_40d,
    foreign_strength_20d,
    foreign_strength_50d,
    foreign_strength_momentum_5d,
    foreign_buy_freq_1d,
    foreign_sell_freq_1d,
    domestic_buy_freq_1d,
    domestic_sell_freq_1d,
    foreign_freq_imbalance_1d,
    foreign_freq_imbalance_20d,
    foreign_buy_freq_share_1d,
    foreign_sell_freq_share_1d,
    foreign_avg_buy_value_per_freq_1d,
    foreign_avg_sell_value_per_freq_1d,
    foreign_buy_sell_ticket_ratio_1d,
    foreign_avg_buy_lots_per_freq_1d,
    foreign_avg_sell_lots_per_freq_1d,
    domestic_freq_imbalance_1d,
    domestic_freq_imbalance_20d,
    domestic_buy_freq_share_1d,
    domestic_sell_freq_share_1d,
    domestic_avg_buy_value_per_freq_1d,
    domestic_avg_sell_value_per_freq_1d,
    domestic_buy_sell_ticket_ratio_1d,
    domestic_avg_buy_lots_per_freq_1d,
    domestic_avg_sell_lots_per_freq_1d,
    domestic_buy_freq_share_change_5d_vs_prev20d,
    foreign_buy_freq_share_change_5d_vs_prev20d,
    domestic_buy_value_per_freq_change_5d_vs_prev20d,
    foreign_buy_value_per_freq_change_5d_vs_prev20d,
    domestic_sell_freq_share_change_5d_vs_prev20d,
    foreign_sell_freq_share_change_5d_vs_prev20d,
    domestic_sell_value_per_freq_change_5d_vs_prev20d,
    foreign_sell_value_per_freq_change_5d_vs_prev20d,
    foreign_value_freq_sign_mismatch_1d,
    source_balance_gap
   FROM "Feature_06_Foreign_Domestic" f
  WHERE (ticker IN ( SELECT u."Ticker"
           FROM "IDX_Stock_Universe" u
          WHERE u."Security Type" = 'stock'::text));
```

## Price_Fixed_Income_Final

View of the final daily (Timeframe 1D, is_final) bars of Price_Fixed_Income with the analytical columns only: country, instrument_name, ticker, metric_type, date, open, high, low, close, value_unit. The object exposed to the AI.

### Columns

| Column | Type | Definition |
|---|---|---|
| `country` | `text` | Country of the bond market: Indonesia or United States. |
| `instrument_name` | `text` | Source name of the series, for example Indonesia 10 Year Government Bonds Yield (the yield series) or Indonesia 10 Year Government Bonds (the price series). |
| `ticker` | `text` | Benchmark code: country prefix ID or US, tenor and Y, for example ID10Y (Indonesia 10 year), ID01MY (1 month), US02Y. The price and the yield series share the ticker; metric_type tells them apart. |
| `metric_type` | `text` | Which series the row holds: price (bond price quote) or yield_to_maturity (yield in percent). Filter it in every query. |
| `date` | `date` | Market-local trading date of the final daily bar (Indonesia Asia/Jakarta, United States America/New_York). Market holidays have no row. |
| `open` | `numeric` | Opening value of the day in the unit of value_unit (yield in percent, or the price quote). |
| `high` | `numeric` | Highest value of the day in the unit of value_unit. |
| `low` | `numeric` | Lowest value of the day in the unit of value_unit. |
| `close` | `numeric` | Closing value of the day: the yield in percent (metric_type yield_to_maturity) or the price quote (metric_type price) in the unit of value_unit. A yield change is in percentage points. |
| `value_unit` | `text` | Unit label of open/high/low/close as recorded from the source: percent (yields), PCTPAR (price as percent of par) or PCTDY (the source's quote unit of US Treasury bill price series). The PCTPAR and PCTDY meanings are inferred from the source labels. |

### View definition

```sql
SELECT "Country" AS country,
    instrument_name,
    ticker::text AS ticker,
    metric_type::text AS metric_type,
    date,
    open,
    high,
    low,
    close,
    value_unit::text AS value_unit
   FROM "Price_Fixed_Income" p
  WHERE is_final AND "Timeframe"::text = '1D'::text;
```

## Stock_List_By_Ticker

View: per ticker, the KONGLO groups and indices that hold it now (enabled lists), whether it is in IDX_Stock_Universe and its universe Security Type.

### Columns

| Column | Type | Definition |
|---|---|---|
| `Ticker` | `text` | Ticker that is a member of at least one enabled list. |
| `in_universe` | `boolean` | The ticker is in IDX_Stock_Universe. |
| `universe_security_type` | `text` | IDX_Stock_Universe Security Type of the ticker. |
| `konglo_groups` | `ARRAY` | Names of the KONGLO groups that hold the ticker, in Stockbit order. |
| `indices` | `ARRAY` | Names of the indices that hold the ticker, in Stockbit order. |
| `list_count` | `integer` | Number of enabled lists that hold the ticker. |
| `last_seen_date` | `date` | Latest last_seen_date of its memberships. |

### View definition

```sql
SELECT m."Ticker",
    u."Ticker" IS NOT NULL AS in_universe,
    u."Security Type" AS universe_security_type,
    array_agg(l.name ORDER BY l.sort_order) FILTER (WHERE l.list_kind = 'KONGLO'::text) AS konglo_groups,
    array_agg(l.name ORDER BY l.sort_order) FILTER (WHERE l.list_kind = 'INDEX'::text) AS indices,
    count(*)::integer AS list_count,
    max(m.last_seen_date) AS last_seen_date
   FROM "Stock_List_Member" m
     JOIN "Stock_List" l ON l.list_key = m.list_key AND l.is_enabled
     LEFT JOIN "IDX_Stock_Universe" u ON u."Ticker" = m."Ticker"
  GROUP BY m."Ticker", u."Ticker", u."Security Type";
```
