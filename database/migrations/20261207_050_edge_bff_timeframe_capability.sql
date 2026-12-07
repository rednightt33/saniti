-- EDGE, EXEC-MULTI-TIMEFRAME F3/F4 (the user's go 2026-12-07: "A - jalankan"; the intraday features in lab on the beta):
-- the capability families of the intraday timeframes of the Backtest and the Screener.
--
--   backtest.timeframe    which intraday timeframes (5m, 15m, 1h, 4h: the ones the publisher lists from the database,
--                         `<number><m|h>`, never a list in code) the account may run a backtest on (an items family:
--                         release kind `timeframe`, app/releases.py; daily is no item). backtest-worker access.ts FAMILY
--   screener.timeframe    the same for the Screener's definition and condition timeframes (UD147 B).
--                         screener-worker run.ts CAPABILITY_FAMILY
--
-- NO plan holds either: '*' (the admin) holds every timeframe; catalog/releases.json lists no timeframe, so each is lab
-- (on the beta only) until the user releases one; the plan that then holds it takes {"stages": ["released"]}.
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*';
-- - the live site: nothing (no timeframe is released; principal.live_view never holds a lab item, '*' included).
-- An older edge-bff reads neither row (its allow.KINDS has no timeframe kind).
--
-- Expand only: two new capabilities, no plan row. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.capabilities') IS NULL OR to_regclass('edge_bff.plan_capabilities') IS NULL THEN
        RAISE EXCEPTION 'the EDGE plan catalog is missing: apply 20261117_003 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities
               WHERE capability_key IN ('backtest.timeframe', 'screener.timeframe')) THEN
        RAISE EXCEPTION 'a timeframe capability exists: this migration ran already';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('backtest.timeframe', 'items', NULL,
     'Which intraday timeframes (bars shorter than a day) the account may run a backtest on.', 'Backtest timeframes'),
    ('screener.timeframe', 'items', NULL,
     'Which intraday timeframes (bars shorter than a day) the account may screen on.', 'Screener timeframes');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key IN ('backtest.timeframe', 'screener.timeframe')
        AND kind = 'items' AND data_scope IS NULL) <> 2 THEN
        RAISE EXCEPTION 'verify: backtest.timeframe and screener.timeframe are items families without a data scope';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities
               WHERE capability_key IN ('backtest.timeframe', 'screener.timeframe')) THEN
        RAISE EXCEPTION 'verify: no plan holds a timeframe capability (the admin only, lab)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; a timeframe is then held by '*' only, as before this file):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key IN ('backtest.timeframe', 'screener.timeframe');
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key IN ('backtest.timeframe', 'screener.timeframe');
-- DELETE FROM edge_bff.capabilities WHERE capability_key IN ('backtest.timeframe', 'screener.timeframe');
-- COMMIT;
