-- EXEC-MCAP M1 (EXEC.md EXEC-MCAP, "keputusan 2026-12-14"). The user 2026-12-14: "Go B tapi free float tidak usah aktif
-- dulu di screener. Data freefloat ini good to have saja dulu. Siapkan implementation plan ." and, on the plan, "1A 2A 3A
-- 4A Jalankan." Read before writing: M0 job e4950ac5 (verification/mcap/M0.md).
--
-- 1. Price_Stock_Indonesia_IDX gets the two values a split leaves unchanged: market_cap (IDR) and free_float_pct (%),
--    each with its source. Share counts change basis at every split TradingView applies to its history, while the stored
--    prices may lag (ERRORS D22, price_scale_break), so share counts stay out of the price row: they go to
--    IDX_Shares_History, one version per fetch, so a later split's re-basing is visible and every value can be derived
--    again. The checks are added NOT VALID (no scan under the ACCESS EXCLUSIVE lock of ALTER TABLE) and validated by
--    20261214_002 in its own transaction; every new or updated row is checked from this migration on.
-- 2. The Feature 01 trigger fired on every UPDATE of a price row, whatever the column (M0: AFTER INSERT OR UPDATE ... WHEN
--    (new.ingestion_time IS NOT NULL)), so filling a column Feature 01 never reads would queue every row again (1.46
--    million rows for the history, M3). It now fires on INSERT and on an UPDATE that sets a column Feature 01 reads:
--    ticker, date, close, volume (refresh_feature_01_stock_daily, source_rows) and ingestion_time (the queue's
--    source_ingestion_time). The daily upsert sets all of them, so the daily behaviour is unchanged. The Feature 04
--    trigger already compares OHLCV (enqueue_feature04_equity_price_row, 20261012_003).
-- 3. Monitoring_Price_ALL gets the market cap and free float counts of a run and the tickers that lost their value.
-- Expand-only: the live site's older code reads none of the new columns or the new table.
-- Rollback (a new forward migration): DROP TABLE public."IDX_Shares_History"; ALTER TABLE ... DROP COLUMN of the new
-- columns; recreate the Feature 01 trigger as in 20260913_006; DELETE the catalog rows below.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';

DO $preflight$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
               AND table_name = 'Price_Stock_Indonesia_IDX'
               AND column_name IN ('market_cap', 'market_cap_source', 'free_float_pct', 'free_float_source')) THEN
        RAISE EXCEPTION 'The market cap columns already exist';
    END IF;
    IF to_regclass('public."IDX_Shares_History"') IS NOT NULL THEN
        RAISE EXCEPTION 'IDX_Shares_History already exists';
    END IF;
    IF (SELECT pg_get_triggerdef(oid) FROM pg_trigger
        WHERE tgrelid = 'public."Price_Stock_Indonesia_IDX"'::regclass
          AND tgname = 'Price_Stock_Indonesia_IDX_enqueue_feature_01' AND NOT tgisinternal)
       IS DISTINCT FROM 'CREATE TRIGGER "Price_Stock_Indonesia_IDX_enqueue_feature_01" AFTER INSERT OR UPDATE ON public."Price_Stock_Indonesia_IDX" FOR EACH ROW WHEN ((new.ingestion_time IS NOT NULL)) EXECUTE FUNCTION enqueue_feature_01_price_row()' THEN
        RAISE EXCEPTION 'The Feature 01 trigger differs from 20260913_006: reconcile first';
    END IF;
END
$preflight$;

-- 1. The price row: values that do not change with a split
ALTER TABLE public."Price_Stock_Indonesia_IDX"
    ADD COLUMN market_cap numeric,
    ADD COLUMN market_cap_source text,
    ADD COLUMN free_float_pct numeric,
    ADD COLUMN free_float_source text;
ALTER TABLE public."Price_Stock_Indonesia_IDX"
    -- written so that no part is NULL: a CHECK that evaluates to NULL passes (a value without its source would)
    ADD CONSTRAINT "Price_Stock_Indonesia_IDX_market_cap_check" CHECK (
        (market_cap IS NULL) = (market_cap_source IS NULL)
        AND (market_cap IS NULL
             OR (market_cap > 0 AND market_cap_source = ANY (ARRAY['TV_DAILY', 'TV_FQ_HISTORY', 'TV_FY_HISTORY'])))) NOT VALID,
    ADD CONSTRAINT "Price_Stock_Indonesia_IDX_free_float_check" CHECK (
        (free_float_pct IS NULL) = (free_float_source IS NULL)
        AND (free_float_pct IS NULL
             OR (free_float_pct > 0 AND free_float_pct <= 100
                 AND free_float_source = ANY (ARRAY['TV_DAILY', 'TV_FY_HISTORY'])))) NOT VALID;
COMMENT ON COLUMN public."Price_Stock_Indonesia_IDX".market_cap IS
 'Market capitalisation in IDR on this date (EXEC-MCAP): the day''s TradingView regular close x shares outstanding (TV_DAILY, equal to TradingView market_cap_calc after the close), or TradingView split-adjusted close x the share count of the quarter (TV_FQ_HISTORY) or year (TV_FY_HISTORY) in force since its period end, both from one TradingView basis. Unchanged by splits.';
COMMENT ON COLUMN public."Price_Stock_Indonesia_IDX".free_float_pct IS
 'Free float in percent on this date as TradingView defines it (float shares / shares outstanding; may differ from the IDX definition): daily (TV_DAILY) or the year-end value in force since its period end (TV_FY_HISTORY).';

-- 2. Share counts and float as TradingView gives them, one version per fetch
CREATE TABLE public."IDX_Shares_History" (
    ticker             text        NOT NULL,
    period_type        text        NOT NULL CHECK (period_type = ANY (ARRAY['DAILY', 'FQ', 'FY'])),
    period_end         date        NOT NULL,
    fetched_on         date        NOT NULL,
    shares_outstanding numeric     CHECK (shares_outstanding > 0),
    float_shares       numeric     CHECK (float_shares >= 0),
    shares_field       text,
    close_price        numeric     CHECK (close_price > 0),
    market_cap         numeric     CHECK (market_cap > 0),
    source             text        NOT NULL,
    execution_id       text,
    written_at         timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (ticker, period_type, period_end, fetched_on),
    CHECK (shares_outstanding IS NOT NULL OR float_shares IS NOT NULL),
    CHECK (period_type = 'DAILY' OR (close_price IS NULL AND market_cap IS NULL))
);
COMMENT ON TABLE public."IDX_Shares_History" IS
 'Share counts and float shares per IDX ticker as TradingView gives them (EXEC-MCAP): DAILY (the day''s snapshot of the market cap ingest), FQ (quarter end) and FY (year end). A fetch that changes a stored period adds a version (fetched_on), so a split''s re-basing of the history stays visible. Source of the derived market_cap and free_float_pct of Price_Stock_Indonesia_IDX.';

-- 3. The Feature 01 trigger fires only when a column Feature 01 reads is set
DROP TRIGGER "Price_Stock_Indonesia_IDX_enqueue_feature_01" ON public."Price_Stock_Indonesia_IDX";
CREATE TRIGGER "Price_Stock_Indonesia_IDX_enqueue_feature_01"
AFTER INSERT OR UPDATE OF ticker, date, close, volume, ingestion_time ON public."Price_Stock_Indonesia_IDX"
FOR EACH ROW
WHEN (NEW.ingestion_time IS NOT NULL)
EXECUTE FUNCTION public.enqueue_feature_01_price_row();

-- 4. Monitoring: the counts of a run
ALTER TABLE public."Monitoring_Price_ALL"
    ADD COLUMN market_cap_symbols integer CHECK (market_cap_symbols >= 0),
    ADD COLUMN free_float_symbols integer CHECK (free_float_symbols >= 0),
    ADD COLUMN market_cap_lost_list jsonb;

-- 5. Readers: every role that may read close may read the new price columns (derived, not listed; a role with
-- table-level SELECT reads them already). The share history: the inspection reader only.
DO $grant$
DECLARE r record;
BEGIN
    FOR r IN SELECT DISTINCT grantee FROM information_schema.column_privileges
             WHERE table_schema = 'public' AND table_name = 'Price_Stock_Indonesia_IDX' AND column_name = 'close'
               AND privilege_type = 'SELECT' AND grantee NOT IN ('postgres', 'PUBLIC')
    LOOP
        EXECUTE format('GRANT SELECT (market_cap, market_cap_source, free_float_pct, free_float_source) '
                       'ON public."Price_Stock_Indonesia_IDX" TO %I', r.grantee);
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader') THEN
        GRANT SELECT ON public."IDX_Shares_History" TO pgweb_reader;
    END IF;
END
$grant$;

-- 6. Catalog
INSERT INTO public."Table_Catalog"(table_schema, table_name, category, definition, grain, primary_key_columns,
 source_system, source_tables, source_code_paths, update_rule, related_functions, documentation_status,
 readiness_mode, readiness_date_column, observation_date_column, availability_rule, point_in_time_status)
VALUES
('public', 'IDX_Shares_History', 'Reference', 'Share counts and float shares of IDX tickers as TradingView gives them: the daily snapshot of the market cap ingest (DAILY), quarter ends (FQ) and year ends (FY). One version per fetch that changed a period, so TradingView''s re-basing after a split stays visible. The market_cap and free_float_pct of Price_Stock_Indonesia_IDX are derived from it.', 'One ticker, period type, period end and fetch date', ARRAY['ticker', 'period_type', 'period_end', 'fetched_on']::text[], 'TradingView', ARRAY['IDX_Stock_Universe']::text[], ARRAY['database/migrations/20261214_001_mcap_columns.sql', 'apps/idx-price-cron/price_update.py', 'verification/mcap/m3_history_job.py']::text[], 'DAILY rows by idx-price-cron after each daily or recovery run; FQ and FY rows by the same run when TradingView''s history differs from the newest stored version, and by the history job of EXEC-MCAP M3.', ARRAY[]::text[], 'PARTIAL', 'NOT_APPLICABLE', NULL, 'period_end', 'Share counts of a period are applied from its period end (user 2026-12-14, MC4 "4A"); TradingView publishes them later, so a point-in-time reader needs its own rule.', 'PARTIAL')
ON CONFLICT (table_schema, table_name) DO NOTHING;

UPDATE public."Table_Catalog"
SET source_code_paths = source_code_paths || ARRAY['database/migrations/20261214_001_mcap_columns.sql']::text[],
    source_tables = CASE WHEN 'IDX_Shares_History' = ANY (source_tables) THEN source_tables
                         ELSE source_tables || ARRAY['IDX_Shares_History']::text[] END,
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'Price_Stock_Indonesia_IDX'
  AND NOT ('database/migrations/20261214_001_mcap_columns.sql' = ANY (source_code_paths));

WITH d(table_name, column_name, definition, source_expr, unit, null_rule) AS (VALUES
 ('Price_Stock_Indonesia_IDX', 'market_cap', 'Market capitalisation on this date. TV_DAILY: TradingView regular_close x total_shares_outstanding_calculated (else total_shares_outstanding), kept only when regular_close_time is this date and regular_close equals this row''s close (equal to TradingView market_cap_calc after the close). TV_FQ_HISTORY / TV_FY_HISTORY: TradingView split-adjusted close x the share count of the quarter (or, when no quarter applies, the year) in force since its period end, both from one TradingView basis, so the value is right even where the stored close is on an older scale. Unchanged by splits.', 'TradingView regular_close x shares outstanding (DAILY); or close (TradingView, splits adjusted) x IDX_Shares_History.shares_outstanding (FQ/FY)', 'IDR', 'NULL when TradingView has no share count for the stock (or none in force on the date), when the daily value did not match the row''s session, and for indices and funds without one.'),
 ('Price_Stock_Indonesia_IDX', 'market_cap_source', 'Where market_cap comes from: TV_DAILY (the day''s TradingView value), TV_FQ_HISTORY (quarter-end share count) or TV_FY_HISTORY (year-end share count, used where no quarter applies).', 'idx-price-cron (TV_DAILY) or the EXEC-MCAP M3 history job', 'code', 'NULL exactly when market_cap is NULL.'),
 ('Price_Stock_Indonesia_IDX', 'free_float_pct', 'Free float on this date as TradingView defines it: float shares / shares outstanding x 100 (it may differ from the IDX definition, for example where large holders below control are left out). TV_DAILY: the day''s values; TV_FY_HISTORY: the year-end values in force since the year end.', 'TradingView float_shares_outstanding / total shares; history float_shares_outstanding_fy_h / total_shares_outstanding_fy_h', 'percent', 'NULL when TradingView has no float for the stock or the ratio is outside (0, 100].'),
 ('Price_Stock_Indonesia_IDX', 'free_float_source', 'Where free_float_pct comes from: TV_DAILY or TV_FY_HISTORY.', 'idx-price-cron (TV_DAILY) or the EXEC-MCAP M3 history job', 'code', 'NULL exactly when free_float_pct is NULL.'),
 ('IDX_Shares_History', 'ticker', 'IDX ticker (IDX_Stock_Universe."Ticker").', 'IDX_Stock_Universe."Ticker"', 'code', 'Never NULL.'),
 ('IDX_Shares_History', 'period_type', 'DAILY: the snapshot of one market day; FQ: a fiscal quarter end; FY: a fiscal year end.', 'idx-price-cron / M3 history job', 'code', 'Never NULL.'),
 ('IDX_Shares_History', 'period_end', 'DAILY: the session date of TradingView''s regular close; FQ/FY: the fiscal period end (TradingView fiscal_period_end_fq_h / _fy_h).', 'TradingView regular_close_time, fiscal_period_end_fq_h, fiscal_period_end_fy_h', 'date', 'Never NULL.'),
 ('IDX_Shares_History', 'fetched_on', 'Asia/Jakarta date of the fetch that wrote this version.', 'idx-price-cron / M3 history job', 'date', 'Never NULL.'),
 ('IDX_Shares_History', 'shares_outstanding', 'Shares outstanding on the basis of the fetch day (TradingView re-bases its history after a split). DAILY: total_shares_outstanding_calculated, else total_shares_outstanding (shares_field says which); FQ/FY: total_shares_outstanding_fq_h / _fy_h.', 'TradingView', 'shares', 'NULL when TradingView gives only a float count for the period.'),
 ('IDX_Shares_History', 'float_shares', 'Float shares on the basis of the fetch day. DAILY: float_shares_outstanding; FY: float_shares_outstanding_fy_h; TradingView has no quarterly float.', 'TradingView', 'shares', 'NULL when TradingView has none for the period (always for FQ).'),
 ('IDX_Shares_History', 'shares_field', 'The TradingView field shares_outstanding came from.', 'idx-price-cron / M3 history job', 'code', 'NULL when shares_outstanding is NULL.'),
 ('IDX_Shares_History', 'close_price', 'DAILY only: TradingView regular_close the snapshot was taken with.', 'TradingView regular_close', 'IDR', 'NULL for FQ and FY.'),
 ('IDX_Shares_History', 'market_cap', 'DAILY only: TradingView market_cap_calc of the snapshot.', 'TradingView market_cap_calc', 'IDR', 'NULL for FQ and FY, and when TradingView has none.'),
 ('IDX_Shares_History', 'source', 'The data source (TradingView).', 'idx-price-cron / M3 history job', 'code', 'Never NULL.'),
 ('IDX_Shares_History', 'execution_id', 'The idx-price-cron execution or history job run that wrote the row.', 'idx-price-cron / M3 history job', 'code', 'NULL when the writer has none.'),
 ('IDX_Shares_History', 'written_at', 'Time the row was written.', 'now()', 'timestamp', 'Never NULL.'),
 ('Monitoring_Price_ALL', 'market_cap_symbols', 'Symbols of the group whose price row of update_for_date holds a market_cap after the run.', 'idx-price-cron', 'symbols', 'NULL for runs before EXEC-MCAP M2 and for runs that wrote no price.'),
 ('Monitoring_Price_ALL', 'free_float_symbols', 'Symbols of the group whose price row of update_for_date holds a free_float_pct after the run.', 'idx-price-cron', 'symbols', 'NULL for runs before EXEC-MCAP M2 and for runs that wrote no price.'),
 ('Monitoring_Price_ALL', 'market_cap_lost_list', 'Tickers of the group with a market_cap on their previous stored session but none on update_for_date (a change at TradingView or a session mismatch); the tickers that never had one are not listed.', 'idx-price-cron', 'list', 'NULL for runs before EXEC-MCAP M2; [] when none.'))
INSERT INTO public."Column_Catalog"(table_schema, table_name, column_name, ordinal_position, data_type, is_nullable,
 default_expression, is_primary_key, definition, source_column_or_expression, unit, null_rule, source_code_paths,
 documentation_status)
SELECT 'public', c.table_name, c.column_name, c.ordinal_position, c.data_type, c.is_nullable = 'YES', c.column_default,
 c.table_name = 'IDX_Shares_History' AND c.column_name IN ('ticker', 'period_type', 'period_end', 'fetched_on'),
 d.definition, d.source_expr, d.unit, d.null_rule,
 ARRAY['database/migrations/20261214_001_mcap_columns.sql', 'apps/idx-price-cron/price_update.py'], 'PARTIAL'
FROM information_schema.columns c
JOIN d ON d.table_name = c.table_name AND d.column_name = c.column_name
WHERE c.table_schema = 'public'
ON CONFLICT (table_schema, table_name, column_name) DO NOTHING;

DO $verify$
BEGIN
    IF (SELECT count(*) FROM public."Column_Catalog" WHERE table_schema = 'public'
        AND ((table_name = 'Price_Stock_Indonesia_IDX'
              AND column_name IN ('market_cap', 'market_cap_source', 'free_float_pct', 'free_float_source'))
          OR table_name = 'IDX_Shares_History'
          OR (table_name = 'Monitoring_Price_ALL'
              AND column_name IN ('market_cap_symbols', 'free_float_symbols', 'market_cap_lost_list')))) <> 19 THEN
        RAISE EXCEPTION 'A new column lacks its Column_Catalog row';
    END IF;
    IF EXISTS (SELECT grantee FROM information_schema.column_privileges
               WHERE table_schema = 'public' AND table_name = 'Price_Stock_Indonesia_IDX' AND column_name = 'close'
                 AND privilege_type = 'SELECT' AND grantee NOT IN ('postgres', 'PUBLIC')
               EXCEPT
               SELECT grantee FROM information_schema.column_privileges
               WHERE table_schema = 'public' AND table_name = 'Price_Stock_Indonesia_IDX'
                 AND column_name = 'free_float_source' AND privilege_type = 'SELECT') THEN
        RAISE EXCEPTION 'A reader of close cannot read the new price columns';
    END IF;
    IF (SELECT pg_get_triggerdef(oid) FROM pg_trigger
        WHERE tgrelid = 'public."Price_Stock_Indonesia_IDX"'::regclass
          AND tgname = 'Price_Stock_Indonesia_IDX_enqueue_feature_01' AND NOT tgisinternal)
       <> 'CREATE TRIGGER "Price_Stock_Indonesia_IDX_enqueue_feature_01" AFTER INSERT OR UPDATE OF ticker, date, close, volume, ingestion_time ON public."Price_Stock_Indonesia_IDX" FOR EACH ROW WHEN ((new.ingestion_time IS NOT NULL)) EXECUTE FUNCTION enqueue_feature_01_price_row()' THEN
        RAISE EXCEPTION 'The Feature 01 trigger was not recreated as intended';
    END IF;
END
$verify$;

COMMIT;
