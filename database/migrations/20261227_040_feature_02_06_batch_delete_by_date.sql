-- ERRORS M1467 (EXEC-STOCKBIT-DAILY-SPEED): the batch refresh of Feature 02 and 06 read every stored row of every ticker to
-- delete the few of the changed dates. The delete's bound was "u.p_from IS NULL OR r.date >= u.p_from" in a join: PostgreSQL
-- cannot use such a bound as an index condition, so of four stocks it read 559,576 rows to find 381 (18.1 s; 0.06 s with the
-- bound below, measured 2026-12-27 on dev). Over a round that is the whole 15 GB table once, 16 of the step's 17 minutes.
-- Now: the tickers without a start date (whole history) in a delete of their own, the others by date, with the batch's
-- earliest date as a plain bound. The rows deleted and written are the same; locks, order and the insert are untouched.
-- Rollback (forward-only): the two functions of 20261215_020 again.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '1min';

CREATE OR REPLACE FUNCTION public.refresh_feature_02_batch(p_tickers text[], p_from date[])
RETURNS bigint
LANGUAGE plpgsql
SET jit = off
SET enable_mergejoin = off
SET max_parallel_workers_per_gather = 0
AS $function$
DECLARE
    v_ticker text;
    v_first date := (SELECT min(f) FROM unnest(p_from) AS f);
BEGIN
    PERFORM public.feature_batch_check(p_tickers, p_from);
    FOR v_ticker IN SELECT t FROM unnest(p_tickers) AS t ORDER BY t LOOP
        PERFORM pg_advisory_xact_lock(hashtextextended('Feature_02_Broker_Rolling:' || v_ticker, 0));
    END LOOP;
    IF array_position(p_from, NULL) IS NOT NULL THEN  -- whole history
        DELETE FROM public."Feature_02_Broker_Rolling" AS r
        USING unnest(p_tickers, p_from) AS u(ticker, p_from)
        WHERE r.ticker = u.ticker AND u.p_from IS NULL;
    END IF;
    -- v_first is implied by u.p_from; written out it is a bound the planner knows, and the date index is read
    DELETE FROM public."Feature_02_Broker_Rolling" AS r
    USING unnest(p_tickers, p_from) AS u(ticker, p_from)
    WHERE r.ticker = u.ticker AND r.date >= u.p_from AND r.date >= v_first;
    RETURN public.feature_02_insert(p_tickers, p_from, 'public."Feature_05_Foreign_Domestic_Broker_Detail"'::regclass,
                                    'public."Feature_02_Broker_Rolling"'::regclass);
END
$function$;

CREATE OR REPLACE FUNCTION public.refresh_feature_06_batch(p_tickers text[], p_from date[])
RETURNS bigint
LANGUAGE plpgsql
SET jit = off
SET enable_mergejoin = off
SET max_parallel_workers_per_gather = 0
AS $function$
DECLARE
    v_ticker text;
    v_first date := (SELECT min(f) FROM unnest(p_from) AS f);
BEGIN
    PERFORM public.feature_batch_check(p_tickers, p_from);
    FOR v_ticker IN SELECT t FROM unnest(p_tickers) AS t ORDER BY t LOOP
        PERFORM pg_advisory_xact_lock(hashtextextended('refresh_feature_06:' || v_ticker, 0));
    END LOOP;
    IF array_position(p_from, NULL) IS NOT NULL THEN  -- whole history
        DELETE FROM public."Feature_06_Foreign_Domestic" AS r
        USING unnest(p_tickers, p_from) AS u(ticker, p_from)
        WHERE r.ticker = u.ticker AND u.p_from IS NULL;
    END IF;
    DELETE FROM public."Feature_06_Foreign_Domestic" AS r
    USING unnest(p_tickers, p_from) AS u(ticker, p_from)
    WHERE r.ticker = u.ticker AND r.trade_date >= u.p_from AND r.trade_date >= v_first;
    RETURN public.feature_06_insert(p_tickers, p_from, 'public."Feature_05_Foreign_Domestic_Broker_Detail"'::regclass,
                                    'public."Feature_06_Foreign_Domestic"'::regclass,
                                    'public."Feature_06_Foreign_Domestic"'::regclass);
END
$function$;

UPDATE public."Table_Catalog"
SET source_code_paths = source_code_paths || ARRAY['database/migrations/20261227_040_feature_02_06_batch_delete_by_date.sql']
WHERE table_schema = 'public' AND table_name IN ('Feature_02_Broker_Rolling', 'Feature_06_Foreign_Domestic');

DO $check$
BEGIN
    IF (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace
          AND proname IN ('refresh_feature_02_batch', 'refresh_feature_06_batch') AND prosrc LIKE '%>= v_first;%') <> 2 THEN
        RAISE EXCEPTION 'the two batch functions were not replaced';
    END IF;
END
$check$;
COMMIT;
