-- EXEC-IDX-REDIS-PILOT, ERRORS M668 (user 2026-12-11: "60 bar, gabung saja dengan pesan telegram Basis harga lawan
-- data broker"). The price breaks idx-price-cron finds: per ticker its stored daily closes against the 60 bars
-- TradingView answers each day (price_update.check_scale_breaks). A split, bonus share or rights issue that TradingView
-- applies to its history leaves the stored bars before it on another scale (ERRORS D22); the check names the ratio and
-- the newest bar on the old scale. terminal-publisher lists the open breaks in the daily "Basis harga lawan data broker"
-- Telegram (publisher.basis_attention), and the stock's history is pulled again with the user's go (UPDATE_TABLE.md
-- part C); idx-intraday-cron is not held (the user's "UD203 ya", notify only: EXEC.md register UD221). Expand-only:
-- older code never reads it.
-- Rollback: DROP TABLE public.price_scale_break; DELETE the catalog rows below.
BEGIN;

CREATE TABLE IF NOT EXISTS public.price_scale_break (
    ticker      text             NOT NULL,
    timeframe   text             NOT NULL CHECK (timeframe = ANY (ARRAY['D', '5m', '15m', '1h', '4h'])),
    ratio       double precision NOT NULL CHECK (ratio > 0 AND ratio <> 1),
    old_through date             NOT NULL,
    old_bars    integer          NOT NULL CHECK (old_bars >= 0),
    new_bars    integer          NOT NULL CHECK (new_bars >= 0),
    first_seen  date             NOT NULL,
    last_seen   date             NOT NULL,
    resolved_on date,
    source      text             NOT NULL,
    updated_at  timestamptz      NOT NULL DEFAULT now(),
    PRIMARY KEY (ticker, timeframe, first_seen),
    CHECK (last_seen >= first_seen),
    CHECK (resolved_on IS NULL OR resolved_on >= first_seen)
);
-- one open break per series: the check updates it until the stored bars equal TradingView again
CREATE UNIQUE INDEX IF NOT EXISTS price_scale_break_open ON public.price_scale_break (ticker, timeframe)
    WHERE resolved_on IS NULL;
COMMENT ON TABLE public.price_scale_break IS
 'Price breaks found by idx-price-cron (ERRORS M668): stored daily closes on another scale than TradingView''s (stored = TradingView x ratio) up to old_through. Open while resolved_on is NULL; reported by terminal-publisher in the daily broker basis Telegram.';

DO $grant$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'terminal_market_reader') THEN
        GRANT SELECT ON public.price_scale_break TO terminal_market_reader;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader') THEN
        GRANT SELECT ON public.price_scale_break TO pgweb_reader;
    END IF;
END $grant$;

INSERT INTO public."Table_Catalog"(table_schema, table_name, category, definition, grain, primary_key_columns,
 source_system, source_tables, source_code_paths, update_rule, related_functions, documentation_status,
 readiness_mode, readiness_date_column, observation_date_column, availability_rule, point_in_time_status)
VALUES
('public', 'price_scale_break', 'System', 'Per ticker and timeframe the price breaks the daily price job found: the stored closes up to old_through are on another scale than TradingView''s history (a split, bonus share or rights issue TradingView applied after the bars were stored), with the ratio stored / TradingView. Open while resolved_on is NULL.', 'One ticker, timeframe and first_seen', ARRAY['ticker', 'timeframe', 'first_seen']::text[], 'apps/idx-price-cron/price_update.py', ARRAY['Price_Stock_Indonesia_IDX']::text[], ARRAY['database/migrations/20261211_100_price_scale_break.sql', 'apps/idx-price-cron/price_update.py', 'apps/idx-price-cron/intraday_update.py', 'apps/terminal-publisher/publisher.py']::text[], 'Written by idx-price-cron after each daily or manual run (check_scale_breaks): a break found opens a row or updates the open one; an open row is resolved when the bars compared reach its old_through and equal TradingView. Read by terminal-publisher and idx-intraday-cron.', ARRAY[]::text[], 'VERIFIED', 'NOT_APPLICABLE', NULL, NULL, 'Operational record, not market data; not exposed to the AI.', 'NOT_APPLICABLE')
ON CONFLICT (table_schema, table_name) DO NOTHING;

WITH d(column_name, definition, unit, null_rule) AS (VALUES
 ('ticker', 'Ticker of the series.', 'code', 'Never NULL.'),
 ('timeframe', 'Bar length of the series: D (the daily price table) today; 5m, 15m, 1h and 4h are reserved.', 'interval', 'Never NULL.'),
 ('ratio', 'Stored close divided by TradingView''s close on the bars on the old scale (their median), rounded to 6 decimals.', 'ratio', 'Never NULL; never 1.'),
 ('old_through', 'Date of the newest stored bar on the old scale in the last check.', 'date', 'Never NULL.'),
 ('old_bars', 'Stored bars at the ratio in the last check.', 'bars', 'Never NULL.'),
 ('new_bars', 'Stored bars after old_through equal to TradingView in the last check (0: the whole window is on the old scale).', 'bars', 'Never NULL.'),
 ('first_seen', 'Session date of the run that first found the break.', 'date', 'Never NULL.'),
 ('last_seen', 'Session date of the newest run that found it (or that resolved it).', 'date', 'Never NULL.'),
 ('resolved_on', 'Session date of the run that found the stored bars equal to TradingView again (after the history was pulled again).', 'date', 'NULL while the break is open.'),
 ('source', 'The job that wrote the row (idx-price-cron).', 'code', 'Never NULL.'),
 ('updated_at', 'Time of the last write of the row.', 'timestamp', 'Never NULL.'))
INSERT INTO public."Column_Catalog"(table_schema, table_name, column_name, ordinal_position, data_type, is_nullable,
 default_expression, is_primary_key, definition, source_column_or_expression, unit, null_rule, source_code_paths,
 documentation_status)
SELECT 'public', c.table_name, c.column_name, c.ordinal_position, c.data_type, c.is_nullable = 'YES', c.column_default,
 c.column_name IN ('ticker', 'timeframe', 'first_seen'), d.definition,
 'apps/idx-price-cron/price_update.py (check_scale_breaks)', d.unit, d.null_rule,
 ARRAY['database/migrations/20261211_100_price_scale_break.sql'], 'VERIFIED'
FROM information_schema.columns c JOIN d USING (column_name)
WHERE c.table_schema = 'public' AND c.table_name = 'price_scale_break'
ON CONFLICT (table_schema, table_name, column_name) DO NOTHING;

COMMIT;
