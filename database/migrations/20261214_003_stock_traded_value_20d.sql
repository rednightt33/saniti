-- EXEC-MCAP M5-1 (the user 2026-12-14: MC11 "2A", then "Kerjakan semua berurutan, mulai fungsi Leaderboard"). The
-- Leaderboard reads public.overview_stock_size(date) as each stock's daily traded value (its liquidity gate of Rp 500
-- million / Rp 5 billion a day and card B5's "Daily" and "x daily value", terminal-publisher/leaderboard.py SIZE_SQL),
-- while that function is the Overview's tile size, which EXEC-MCAP M5-2 switches to market cap (decision O1-2 of
-- 2026-11-15). Two pages that need different measures shared one function, so a change for one would have changed the
-- other unseen (EXEC.md EXEC-MCAP M5 audit).
--
-- public.stock_traded_value_20d(date) is the one source of a stock's 20-session average traded value: the body of
-- overview_stock_size as it is today (adv20_value: sum(close x volume) of the final daily rows over the market's 20
-- newest sessions up to p_date, / 20; a day without a trade counts zero). The Leaderboard reads it from now on, and the
-- Sector Analysis "Value traded" tile size will (M5-3). overview_stock_size is not changed here.
-- Expand-only: the live site's older code does not read it.
-- Rollback: DROP FUNCTION public.stock_traded_value_20d(date) after the publisher reads overview_stock_size again.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '2min';

DO $preflight$
BEGIN
    IF to_regprocedure('public.stock_traded_value_20d(date)') IS NOT NULL THEN
        RAISE EXCEPTION 'stock_traded_value_20d(date) already exists';
    END IF;
    IF to_regprocedure('public.overview_stock_size(date)') IS NULL THEN
        RAISE EXCEPTION 'overview_stock_size(date) (20261115_020) is required: its traded-value result is the reference';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'terminal_market_reader') THEN
        RAISE EXCEPTION 'role terminal_market_reader is required';
    END IF;
END
$preflight$;

CREATE FUNCTION public.stock_traded_value_20d(p_date date)
RETURNS TABLE (ticker text, value_20d double precision)
LANGUAGE sql STABLE
AS $function$
    WITH market AS (
        SELECT e.ticker FROM public."Feature_Index_Entity" AS e WHERE e.entity_kind = 'MARKET'
    ), days AS (   -- the market's 20 newest final sessions up to p_date (index (ticker, date DESC) of final daily rows)
        SELECT p.date FROM public."Price_Stock_Indonesia_IDX" AS p
        WHERE p.ticker = (SELECT m.ticker FROM market AS m) AND p.timeframe = 'Daily' AND p.is_final AND p.date <= p_date
        ORDER BY p.date DESC LIMIT 20
    )
    SELECT p.ticker::text, (sum(p.close * p.volume) / 20)::double precision
    FROM public."Price_Stock_Indonesia_IDX" AS p
    WHERE p.date IN (SELECT d.date FROM days AS d) AND p.timeframe = 'Daily' AND p.is_final AND p.volume IS NOT NULL
    GROUP BY p.ticker
    HAVING (SELECT count(*) FROM days) = 20 AND sum(p.close * p.volume) > 0
$function$;
COMMENT ON FUNCTION public.stock_traded_value_20d(date) IS
    'EXEC-MCAP M5-1: every ticker''s 20-session average traded value on p_date (Rp): sum(close x volume) of the final daily rows over the market''s 20 newest sessions up to p_date, divided by 20 (a day without a trade counts zero). A liquidity measure: the Leaderboard''s liquidity gate and daily value, the Sector Analysis "Value traded" size. Not a size of the company (that is market_cap).';

GRANT EXECUTE ON FUNCTION public.stock_traded_value_20d(date) TO terminal_market_reader;
DO $grant$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader') THEN
        GRANT EXECUTE ON FUNCTION public.stock_traded_value_20d(date) TO pgweb_reader;
    END IF;
END $grant$;

UPDATE public."Table_Catalog"
SET related_functions = array_append(related_functions, 'stock_traded_value_20d(date)'),
    source_code_paths = array_append(source_code_paths, 'database/migrations/20261214_003_stock_traded_value_20d.sql'),
    updated_at = now()
WHERE table_schema = 'public' AND table_name = 'Price_Stock_Indonesia_IDX'
  AND NOT ('stock_traded_value_20d(date)' = ANY (related_functions));

DO $verify$
DECLARE
    v_day date;
    v_diff bigint;
BEGIN
    -- the newest final market date: the new function must give the Overview function's traded values to the bit
    SELECT max(p.date) INTO v_day FROM public."Price_Stock_Indonesia_IDX" AS p
    WHERE p.ticker = (SELECT e.ticker FROM public."Feature_Index_Entity" AS e WHERE e.entity_kind = 'MARKET')
      AND p.timeframe = 'Daily' AND p.is_final;
    SELECT count(*) INTO v_diff FROM (
        (SELECT t.ticker, t.value_20d FROM public.stock_traded_value_20d(v_day) AS t
         EXCEPT SELECT s.ticker, s.size_value FROM public.overview_stock_size(v_day) AS s WHERE s.size_basis = 'adv20_value')
        UNION ALL
        (SELECT s.ticker, s.size_value FROM public.overview_stock_size(v_day) AS s WHERE s.size_basis = 'adv20_value'
         EXCEPT SELECT t.ticker, t.value_20d FROM public.stock_traded_value_20d(v_day) AS t)
    ) AS d;
    IF v_diff <> 0 THEN
        RAISE EXCEPTION 'stock_traded_value_20d(%) differs from overview_stock_size in % rows', v_day, v_diff;
    END IF;
    IF NOT has_function_privilege('terminal_market_reader', 'public.stock_traded_value_20d(date)', 'EXECUTE') THEN
        RAISE EXCEPTION 'terminal_market_reader cannot execute stock_traded_value_20d';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public."Table_Catalog" WHERE table_name = 'Price_Stock_Indonesia_IDX'
                   AND 'stock_traded_value_20d(date)' = ANY (related_functions)) THEN
        RAISE EXCEPTION 'Table_Catalog does not name stock_traded_value_20d';
    END IF;
END
$verify$;

COMMIT;
