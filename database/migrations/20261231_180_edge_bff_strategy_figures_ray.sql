-- EXEC-STRATEGY-ENGINE, the findings the user handed in on 2026-12-31 (ERRORS M1919): what EDGE counted of "Long terjebak" on RAY was stored without the sums its average in R comes from, so the strategy stood without an expectancy beside
-- what paper made. Counted again (POST /v1/replay on the published files, 2026-12-31 15:50 UTC, verification/strategy_monitor/check_20261231/entry_open.py `SUMS`): the same 20 trades, 35% won, 3.31% a trade as stored; only the sums are added.
-- The same job counted the other fourteen rows again: their stored sums are the same to the fourth decimal.
-- Rollback: UPDATE edge_bff.strategy_added SET figures = figures #- '{CRYPTO:RAY,sums}' WHERE setup = 'ai_457'.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
UPDATE edge_bff.strategy_added SET figures = jsonb_set(figures, '{CRYPTO:RAY,sums}', '[20, 13.718, 129.2258, 120.4284, 54.1805]'::jsonb)
 WHERE setup = 'ai_457' AND figures #>> '{CRYPTO:RAY,all,0}' = '20' AND jsonb_typeof(figures #> '{CRYPTO:RAY,sums}') IS DISTINCT FROM 'array';
DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM edge_bff.strategy_added s, unnest(s.coins) c WHERE s.removed_at IS NULL AND jsonb_typeof(s.figures #> ARRAY[c, 'sums']) IS DISTINCT FROM 'array') THEN
        RAISE EXCEPTION 'verify: a coin on the table still has no sums';
    END IF;
END $verify$;
COMMIT;
