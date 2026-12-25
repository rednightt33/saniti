-- EXEC-STOCKBIT-FLOW F3 and EXEC-TRADE-FLOW-IND T3 (the user 2026-12-24: "kalau tradeflow daily saja gimana, per saham";
-- "versi ini saja deh, kita backfil dulu", "tapi nanti harus di update dengan stockbit runner juga"; on the load: "Jangan
-- ingest dulu deh", UD591; the go to apply it and load the full-day files on dev, 2026-12-25: "Pasang dan muat", to "Boleh
-- saya pasang tabel trade flow dan muat 884.658 barisnya ke database dev?").
--
-- What it holds: one row per code, date and board: the day's trades split by the side whose order came last (the aggressor).
-- buy_* = trades whose buy order came last (the buyer took the offer), sell_* = trades whose sell order came last. Source:
-- Stockbit GET /order-trade/top-stock, one date for every code (verification/stockbit_intraday_flow/README.md), the Regular
-- board, the WHOLE day: the pre-opening and the closing auction are inside (the source cannot leave them out per date).
-- Identity (measured, F2, 855,468 code-dates): buy_value + sell_value equals the Regular traded value of Feature 05 on every
-- code-date after 2024-02-06 but one; from 2023-09-01 to 2024-02-06 the source misses or holds part of a few dozen small
-- codes a date (at most 0.018 % of a date's value). The table starts at the source's first date, 2023-09-01.
--
-- ERRORS_AND_SOLUTIONS.md Part A:
--   A1.1 grain (ticker, trade_date, market_board); the board is in the key (one value today, a CHECK list). A1.2 ticker is
--        the IDX code, upper case, the code system of the other IDX tables; the source's other codes (warrants, rights) are
--        stored as they are. A2.5 trade_date date; A2.6 IDX trading days, no row on a day without a trade of the code (sparse,
--        ACTIVITY_ONLY); A2.9 all the history the source has. A3.10-13 numeric columns in raw units (IDR, lots, trades), no
--        sign: net = buy - sell is not stored. A3.14 lots as traded, not restated after a split or a bonus share (the broker
--        tables hold adjusted lots: do not join lots across the two without that in mind; a ratio of the same day is safe).
--        A3.15 NULL: buy_freq / sell_freq only when the source gave no count; values and lots never NULL (0 for a side
--        without a trade). A3.15a identity: buy_value + sell_value is the day's Regular traded value (each trade has one
--        aggressor), so the two sides are not independent measures of activity.
--   A5.21 upsert on the key; ingestion_time set by the database; the load is recorded in DATABASE_CHANGELOG.md.
--   A5.24 query patterns: the publisher reads one code's years (ticker, date range) and every code's newest sessions
--        (date range): the primary key (ticker first) and one index on trade_date. Size, measured on a local load of the
--        pulled files (2026-12-24): 884,658 rows, 792 dates, 3,175
--        codes, 93 MB of table and 62 MB of indexes; to be read back after the load on dev. A5.25: a source table, not
--        a derived one; where a row came from is this header and DATABASE_CHANGELOG.md, not a column repeated per row.
-- Catalog: Table_Catalog and Column_Catalog below (category Source, PARTIAL). Not a Feature table and not exposed to the AI
-- (no Feature_Catalog or AI_* rows, no grant to market_ai_sql_reader): onboarding is its own request
-- (NEW_TABLE_ONBOARDING_PLAN.md).
-- Grants: SELECT to terminal_market_reader (the publisher) and pgweb_reader. The writers connect as the owner (the load
-- job; the Stockbit runner's step F4).
-- Expand-only: one new table; nothing the live site's code reads changes.
-- Rollback (forward-only): DROP TABLE public."IDX_Stock_Flow_Daily"; DELETE its Table_Catalog and Column_Catalog rows.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '1min';

DO $preflight$
BEGIN
    IF to_regclass('public."IDX_Stock_Flow_Daily"') IS NOT NULL THEN
        RAISE EXCEPTION 'public."IDX_Stock_Flow_Daily" already exists: reconcile before applying';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'terminal_market_reader')
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader') THEN
        RAISE EXCEPTION 'roles terminal_market_reader and pgweb_reader are required';
    END IF;
    IF to_regclass('public."Table_Catalog"') IS NULL OR to_regclass('public."Column_Catalog"') IS NULL THEN
        RAISE EXCEPTION 'Table_Catalog and Column_Catalog are required';
    END IF;
END $preflight$;

CREATE TABLE public."IDX_Stock_Flow_Daily" (
    trade_date date NOT NULL,
    ticker text NOT NULL CHECK (ticker = upper(btrim(ticker)) AND ticker <> ''),
    market_board text NOT NULL DEFAULT 'Regular' CHECK (market_board = ANY (ARRAY['Regular'])),
    buy_value numeric NOT NULL CHECK (buy_value >= 0),
    sell_value numeric NOT NULL CHECK (sell_value >= 0),
    buy_lots numeric NOT NULL CHECK (buy_lots >= 0),
    sell_lots numeric NOT NULL CHECK (sell_lots >= 0),
    buy_freq bigint CHECK (buy_freq >= 0),
    sell_freq bigint CHECK (sell_freq >= 0),
    source_fetched_at timestamptz,
    ingestion_time timestamptz NOT NULL DEFAULT statement_timestamp(),
    PRIMARY KEY (ticker, trade_date, market_board)
);
CREATE INDEX "IDX_Stock_Flow_Daily_trade_date_idx" ON public."IDX_Stock_Flow_Daily" (trade_date);
COMMENT ON TABLE public."IDX_Stock_Flow_Daily" IS
    'Daily trade flow per IDX code: aggressive buy and aggressive sell (trade flow, aggressor side, order flow, taker buy, taker sell) value, lots and trade count of the Regular board, the whole day with the opening and closing auctions. Source Stockbit order-trade top-stock, from 2023-09-01. One row per code, date and board; no row on a day without a trade.';

REVOKE ALL ON public."IDX_Stock_Flow_Daily" FROM PUBLIC;
GRANT SELECT ON public."IDX_Stock_Flow_Daily" TO terminal_market_reader, pgweb_reader;

INSERT INTO public."Table_Catalog" (table_schema, table_name, category, definition, grain, primary_key_columns,
    source_system, source_tables, source_code_paths, update_rule, related_functions, documentation_status,
    readiness_mode, readiness_date_column, observation_date_column, availability_rule, point_in_time_status)
VALUES ('public', 'IDX_Stock_Flow_Daily', 'Source',
    'Daily trade flow per IDX code on the Regular board: the day''s trades split by the side whose order came last. buy_* are the aggressive buys (the buy order came last: the buyer took the offer), sell_* the aggressive sells. The whole day, the opening and closing auctions included. Lots are as traded (not restated after a split).',
    'One row per ticker, trade_date and market_board (Regular only); no row on a day without a trade of the code.',
    ARRAY['ticker', 'trade_date', 'market_board'],
    'Stockbit GET /order-trade/top-stock (one date for every code), from 2023-09-01',
    ARRAY[]::text[],
    ARRAY['database/migrations/20261224_100_idx_stock_flow_daily.sql', 'verification/stockbit_intraday_flow/pull_full_day.py',
          'verification/stockbit_intraday_flow/load_full_day.py', 'apps/terminal-publisher/trade_flow.py'],
    'Backfill from the pulled files (load_full_day.py), then a step of the Stockbit round after the broker load (EXEC-STOCKBIT-FLOW F4, not built yet): idempotent upsert on the key.',
    ARRAY[]::text[], 'PARTIAL', 'NOT_APPLICABLE', NULL, 'trade_date',
    'A row of date d is the whole trading day d and is known after that day''s close.', 'AVAILABLE')
ON CONFLICT (table_schema, table_name) DO NOTHING;

WITH d(column_name, definition, unit, null_rule) AS (VALUES
 ('trade_date', 'Trading date (IDX calendar).', 'date', 'Never NULL.'),
 ('ticker', 'IDX code as the source gives it, upper case: stocks, and the other traded codes (warrants, rights).', 'code', 'Never NULL.'),
 ('market_board', 'Market board of the trades. Only Regular is loaded.', 'category', 'Never NULL.'),
 ('buy_value', 'Value of the trades whose buy order came last (aggressive buys), the whole day.', 'IDR', 'Never NULL; 0 when no such trade.'),
 ('sell_value', 'Value of the trades whose sell order came last (aggressive sells), the whole day.', 'IDR', 'Never NULL; 0 when no such trade.'),
 ('buy_lots', 'Lots of the aggressive buys, as traded on that day (not restated after a split or bonus share).', 'lots', 'Never NULL; 0 when no such trade.'),
 ('sell_lots', 'Lots of the aggressive sells, as traded on that day (not restated after a split or bonus share).', 'lots', 'Never NULL; 0 when no such trade.'),
 ('buy_freq', 'Number of aggressive buy trades.', 'trades', 'NULL only when the source gave no count.'),
 ('sell_freq', 'Number of aggressive sell trades.', 'trades', 'NULL only when the source gave no count.'),
 ('source_fetched_at', 'When the row was read from the source.', 'timestamp', 'NULL when the load did not record it.'),
 ('ingestion_time', 'Database time of the insert or the last update.', 'timestamp', 'Never NULL.'))
INSERT INTO public."Column_Catalog" (table_schema, table_name, column_name, ordinal_position, data_type, is_nullable,
    default_expression, is_primary_key, definition, source_column_or_expression, unit, null_rule, source_code_paths,
    documentation_status)
SELECT 'public', 'IDX_Stock_Flow_Daily', d.column_name, c.ordinal_position, c.data_type, c.is_nullable = 'YES', c.column_default,
       d.column_name = ANY (ARRAY['ticker', 'trade_date', 'market_board']), d.definition, 'Stockbit order-trade/top-stock', d.unit, d.null_rule,
       ARRAY['database/migrations/20261224_100_idx_stock_flow_daily.sql'], 'PARTIAL'
FROM d
JOIN information_schema.columns AS c ON c.table_schema = 'public' AND c.table_name = 'IDX_Stock_Flow_Daily' AND c.column_name = d.column_name
ON CONFLICT (table_schema, table_name, column_name) DO NOTHING;

DO $verify$
DECLARE v_n integer;
BEGIN
    SELECT count(*) INTO v_n FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily';
    IF v_n <> 11 THEN RAISE EXCEPTION 'Column_Catalog holds % of the 11 columns', v_n; END IF;
    IF NOT has_table_privilege('terminal_market_reader', 'public."IDX_Stock_Flow_Daily"', 'SELECT') THEN
        RAISE EXCEPTION 'terminal_market_reader cannot read the table';
    END IF;
    IF has_table_privilege('public', 'public."IDX_Stock_Flow_Daily"', 'SELECT') THEN
        RAISE EXCEPTION 'PUBLIC can read the table';
    END IF;
END $verify$;
COMMIT;
