-- EXEC-STOCKBIT-FLOW F4 (UD640, the user 2026-12-27: "Kerjakan ketiganya"): the catalog says how "IDX_Stock_Flow_Daily" is kept
-- current now that the Stockbit round has its step (apps/stockbit-updater/trade_flow_day.py). Catalog text only: no row, column
-- or right of the table changes. Apply with the upload of that step.
-- Rollback (forward-only): put the update_rule and source_code_paths of 20261224_100 back.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '1min';

DO $preflight$
BEGIN
    IF (SELECT count(*) FROM public."Table_Catalog" WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily'
          AND update_rule LIKE '%(EXEC-STOCKBIT-FLOW F4, not built yet)%') <> 1 THEN
        RAISE EXCEPTION 'the update rule is not the one of 20261224_100: read it before writing over it';
    END IF;
END $preflight$;

UPDATE public."Table_Catalog" SET
    update_rule = 'History from the pulled files (load_full_day.py), then a step of every Stockbit round after the broker load (apps/stockbit-updater/trade_flow_day.py): each date the broker table holds and this table lacks is read, set against the broker data (at most 0.1 % of the date''s Regular value apart) and inserted whole in one transaction; a stored date is not read again.',
    source_code_paths = source_code_paths || ARRAY['apps/stockbit-updater/trade_flow_day.py', 'database/migrations/20261227_030_trade_flow_daily_step_catalog.sql']::text[],
    updated_at = now()
WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily';

DO $verify$
BEGIN
    IF (SELECT count(*) FROM public."Table_Catalog" WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily'
          AND update_rule LIKE '%trade_flow_day.py%' AND 'apps/stockbit-updater/trade_flow_day.py' = ANY (source_code_paths)) <> 1 THEN
        RAISE EXCEPTION 'the catalog text was not written as meant';
    END IF;
END $verify$;
COMMIT;
