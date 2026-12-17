-- EXEC-MCAP M5-3 (the user 2026-12-14: MC2 "2A", "Kerjakan semua berurutan", "Bangun sektor dan screener dulu";
-- UD66 D "d1 but design plugablebuntuk ganti pakai marketcap", SW1 "A --> siapkan port nanti utk updoate ke MCAP").
-- The Sector Analysis weights become market cap: public.feature_08_weight(date) returns stock_market_cap (20261214_004)
-- with weight_basis 'market_cap'. Every weight of the page reads this one function (industry index, treemap area, top-N
-- by size, dot size, the windows' contribution and share of the spread); the publisher names the basis in the files
-- (BASIS_LABELS 'market capitalisation') and reads all 300 weight dates again when the function changes (WEIGHT_FN_SQL),
-- and the page reads the label from the files.
--
-- Feature_08_Group_Daily stores each date's weight_sum, weighted return and chain-linked index level: rows written
-- before this migration hold the traded-value weights. They are computed again for every date with
-- verification/sector_analysis/db/backfill/backfill_job.py (APPLY, "large_write": true) right after this migration, so
-- no series mixes the two bases. The traded value stays available as stock_traded_value_20d (the Market map's "Value
-- traded" tile size, the Leaderboard).
-- Requires 20261214_004. Expand-only in shape.
-- Rollback (a new forward migration): feature_08_weight back to the body of 20261214_004, then the backfill job again.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '2min';

DO $preflight$
BEGIN
    IF to_regprocedure('public.stock_market_cap(date)') IS NULL THEN
        RAISE EXCEPTION 'stock_market_cap(date) (20261214_004) is required first';
    END IF;
    IF (SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.feature_08_weight(date)')) NOT LIKE '%stock_traded_value_20d%' THEN
        RAISE EXCEPTION 'feature_08_weight is not the traded-value body of 20261214_004: reconcile first';
    END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.feature_08_weight(p_date date)
RETURNS TABLE (ticker text, weight double precision, weight_basis text)
LANGUAGE sql STABLE
AS $function$
    -- the one weight basis of Feature 08 and the Sector Analysis page (decision D1): market cap since EXEC-MCAP M5-3
    -- (stock_market_cap); the traded value is stock_traded_value_20d
    SELECT c.ticker, c.market_cap, 'market_cap'::text FROM public.stock_market_cap(p_date) AS c
$function$;
COMMENT ON FUNCTION public.feature_08_weight(date) IS
    'EXEC-SECTOR-ANALYSIS D1 / EXEC-MCAP M5-3: the weight of every ticker on p_date and its basis name, the one source of every weight of the Sector Analysis page (industry index, treemap area, top-N by size, dot size, contribution). Since EXEC-MCAP M5-3: market_cap from stock_market_cap(p_date); Feature_08_Group_Daily is computed again for every date after the switch (backfill job).';

DO $verify$
DECLARE
    v_day date;
    v_rows integer;
    v_bad integer;
BEGIN
    SELECT max(p.date) INTO v_day FROM public."Price_Stock_Indonesia_IDX" AS p
    WHERE p.ticker = (SELECT e.ticker FROM public."Feature_Index_Entity" AS e WHERE e.entity_kind = 'MARKET')
      AND p.timeframe = 'Daily' AND p.is_final;
    SELECT count(*), count(*) FILTER (WHERE w.weight_basis <> 'market_cap' OR NOT w.weight > 0)
      INTO v_rows, v_bad FROM public.feature_08_weight(v_day) AS w;
    IF v_rows < 500 OR v_bad <> 0 THEN
        RAISE EXCEPTION 'feature_08_weight(%) gave % rows, % not a positive market cap', v_day, v_rows, v_bad;
    END IF;
    IF NOT has_function_privilege('terminal_market_reader', 'public.feature_08_weight(date)', 'EXECUTE') THEN
        RAISE EXCEPTION 'terminal_market_reader lost EXECUTE on feature_08_weight';
    END IF;
END
$verify$;

COMMIT;
