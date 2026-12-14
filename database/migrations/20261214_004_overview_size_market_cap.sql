-- EXEC-MCAP M5-2 (the user 2026-12-14: MC2 "2A", "Kerjakan semua berurutan, mulai fungsi Leaderboard"; decision O1-2 of
-- 2026-11-15: "nanti akan ditambahkan data saham beredar, make sure saja ini bisa di re-direct nanti dari sisi source
-- data"). The Market Overview's tile size becomes market cap: public.overview_stock_size(date) returns each stock's
-- market_cap (Price_Stock_Indonesia_IDX, EXEC-MCAP M1-M3) with size_basis 'market_cap'; the publisher writes the basis
-- into the files and the page names it ("size: market cap"), so neither changes.
--
-- Two readers of overview_stock_size are moved off it first, because they need traded value, not size:
--   - the Leaderboard reads stock_traded_value_20d since the publisher upload of M5-1 (20261214_003); APPLY THIS ONLY
--     AFTER THAT UPLOAD, or the Leaderboard's liquidity gate would read market cap;
--   - feature_08_weight (the Sector Analysis weights) called overview_stock_size; it now calls stock_traded_value_20d,
--     the same values and basis name (adv20_value), so Sector Analysis is unchanged until M5-3 switches it.
--
-- The market cap of a date (stock_market_cap, new here): the stock's newest final daily row at or before p_date that holds
-- a market cap, within the market's 20 newest sessions up to p_date (a stock without a trade that day keeps its size; one
-- without a market cap in that window has none: no tile). Expand-only in shape (the same columns); the live site reads the files.
-- Rollback (a new forward migration): overview_stock_size back to the body of 20261115_020; feature_08_weight back to
-- calling overview_stock_size (20261126_001); DROP FUNCTION public.stock_market_cap(date).
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '2min';

DO $preflight$
BEGIN
    IF to_regprocedure('public.stock_market_cap(date)') IS NOT NULL THEN
        RAISE EXCEPTION 'stock_market_cap(date) already exists';
    END IF;
    IF to_regprocedure('public.stock_traded_value_20d(date)') IS NULL THEN
        RAISE EXCEPTION 'stock_traded_value_20d(date) (20261214_003) is required first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                   AND table_name = 'Price_Stock_Indonesia_IDX' AND column_name = 'market_cap') THEN
        RAISE EXCEPTION 'Price_Stock_Indonesia_IDX.market_cap (20261214_001) is required first';
    END IF;
    IF (SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.overview_stock_size(date)')) NOT LIKE '%adv20_value%' THEN
        RAISE EXCEPTION 'overview_stock_size is not the traded-value body of 20261115_020: reconcile first';
    END IF;
END
$preflight$;

-- 1. Sector Analysis keeps its traded-value weights (M5-3 decides its switch)
CREATE OR REPLACE FUNCTION public.feature_08_weight(p_date date)
RETURNS TABLE (ticker text, weight double precision, weight_basis text)
LANGUAGE sql STABLE
AS $function$
    -- the one weight basis of Feature 08 and the Sector Analysis page (decision D1): the 20-session average traded
    -- value (adv20_value) from stock_traded_value_20d since EXEC-MCAP M5-2 (the Overview's size turned to market cap);
    -- a market-cap basis replaces this body and its basis name (EXEC-MCAP M5-3)
    SELECT t.ticker, t.value_20d, 'adv20_value'::text FROM public.stock_traded_value_20d(p_date) AS t
$function$;
COMMENT ON FUNCTION public.feature_08_weight(date) IS
    'EXEC-SECTOR-ANALYSIS D1: the weight of every ticker on p_date and its basis name, the one source of every weight of the Sector Analysis page (industry index, treemap area, top-N by size, dot size). Today stock_traded_value_20d(p_date): adv20_value, the 20-session average traded value (EXEC-MCAP M5-2). A market-cap basis is a new version of this function, then a recompute of Feature_08_Group_Daily (EXEC-MCAP M5-3).';

-- 2. The one source of a stock's market cap on a date (named for what it measures, as stock_traded_value_20d is for
--    liquidity): the Overview's size now, the Sector Analysis weights in M5-3
CREATE FUNCTION public.stock_market_cap(p_date date)
RETURNS TABLE (ticker text, market_cap double precision)
LANGUAGE sql STABLE
AS $function$
    WITH market AS (
        SELECT e.ticker FROM public."Feature_Index_Entity" AS e WHERE e.entity_kind = 'MARKET'
    ), days AS (   -- the market's 20 newest final sessions up to p_date (index (ticker, date DESC) of final daily rows)
        SELECT p.date FROM public."Price_Stock_Indonesia_IDX" AS p
        WHERE p.ticker = (SELECT m.ticker FROM market AS m) AND p.timeframe = 'Daily' AND p.is_final AND p.date <= p_date
        ORDER BY p.date DESC LIMIT 20
    )
    SELECT DISTINCT ON (p.ticker) p.ticker::text, p.market_cap::double precision
    FROM public."Price_Stock_Indonesia_IDX" AS p
    WHERE p.date BETWEEN (SELECT min(d.date) FROM days AS d) AND p_date
      AND p.timeframe = 'Daily' AND p.is_final AND p.market_cap IS NOT NULL
    ORDER BY p.ticker, p.date DESC
$function$;
COMMENT ON FUNCTION public.stock_market_cap(date) IS
    'EXEC-MCAP M5-2: every ticker''s market cap (Rp) on p_date: the market_cap of its newest final daily row at or before p_date that holds one, within the market''s 20 newest sessions up to p_date (Price_Stock_Indonesia_IDX.market_cap: TradingView daily, or quarter/year share counts for history). A size measure; liquidity is stock_traded_value_20d.';
GRANT EXECUTE ON FUNCTION public.stock_market_cap(date) TO terminal_market_reader;
DO $grant$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader') THEN
        GRANT EXECUTE ON FUNCTION public.stock_market_cap(date) TO pgweb_reader;
    END IF;
END $grant$;

-- 3. The Overview's tile size: market cap
CREATE OR REPLACE FUNCTION public.overview_stock_size(p_date date)
RETURNS TABLE (ticker text, size_value double precision, size_basis text)
LANGUAGE sql STABLE
AS $function$
    SELECT c.ticker, c.market_cap, 'market_cap'::text FROM public.stock_market_cap(p_date) AS c
$function$;
COMMENT ON FUNCTION public.overview_stock_size(date) IS
    'EXEC-OVERVIEW / EXEC-MCAP M5-2: the Market Overview tile size of every ticker on p_date and its basis: market_cap from stock_market_cap(p_date). The files carry the basis. Traded value is stock_traded_value_20d.';

UPDATE public."Table_Catalog"
SET related_functions = array_append(related_functions, 'stock_market_cap(date)'),
    source_code_paths = array_append(source_code_paths, 'database/migrations/20261214_004_overview_size_market_cap.sql'),
    updated_at = now()
WHERE table_schema = 'public' AND table_name = 'Price_Stock_Indonesia_IDX'
  AND NOT ('stock_market_cap(date)' = ANY (related_functions));

DO $verify$
DECLARE
    v_day date;
    v_rows integer;
    v_other integer;
    v_diff bigint;
BEGIN
    SELECT max(p.date) INTO v_day FROM public."Price_Stock_Indonesia_IDX" AS p
    WHERE p.ticker = (SELECT e.ticker FROM public."Feature_Index_Entity" AS e WHERE e.entity_kind = 'MARKET')
      AND p.timeframe = 'Daily' AND p.is_final;
    SELECT count(*), count(*) FILTER (WHERE s.size_basis <> 'market_cap' OR NOT s.size_value > 0)
      INTO v_rows, v_other FROM public.overview_stock_size(v_day) AS s;
    IF v_rows < 500 OR v_other <> 0 THEN
        RAISE EXCEPTION 'overview_stock_size(%) gave % rows, % not a positive market cap', v_day, v_rows, v_other;
    END IF;
    SELECT count(*) INTO v_diff FROM (
        (SELECT w.ticker, w.weight, w.weight_basis FROM public.feature_08_weight(v_day) AS w
         EXCEPT SELECT t.ticker, t.value_20d, 'adv20_value' FROM public.stock_traded_value_20d(v_day) AS t)
        UNION ALL
        (SELECT t.ticker, t.value_20d, 'adv20_value' FROM public.stock_traded_value_20d(v_day) AS t
         EXCEPT SELECT w.ticker, w.weight, w.weight_basis FROM public.feature_08_weight(v_day) AS w)
    ) AS d;
    IF v_diff <> 0 THEN
        RAISE EXCEPTION 'feature_08_weight(%) changed in % rows: Sector Analysis must stay on traded value', v_day, v_diff;
    END IF;
    IF NOT has_function_privilege('terminal_market_reader', 'public.stock_market_cap(date)', 'EXECUTE')
       OR NOT has_function_privilege('terminal_market_reader', 'public.overview_stock_size(date)', 'EXECUTE')
       OR NOT has_function_privilege('terminal_market_reader', 'public.feature_08_weight(date)', 'EXECUTE') THEN
        RAISE EXCEPTION 'terminal_market_reader lost an EXECUTE grant';
    END IF;
END
$verify$;

COMMIT;
