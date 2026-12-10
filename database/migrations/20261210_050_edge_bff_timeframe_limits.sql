-- EDGE, EXEC-MULTI-TIMEFRAME UD154 B (the user 2026-12-09: "UD154 C, lanjut F3": both doors, the second to build before
-- the live promotion; its details UD155 A, the user 2026-12-10: "A"): a plan's limit on how many different timeframes
-- one Screener screen or one Backtest combines, each product its own.
--
--   screener.max_timeframes  the most different timeframes one screen combines, daily counting as one (UD155 A): the
--                            screen's own timeframe and every condition's, a switched-off condition too. edge-bff sends
--                            it to the screener-worker as context.limits.max_timeframes (app/allow.py WORKER_LIMITS);
--                            the worker refuses a definition above it with 422 LIMIT_EXCEEDED naming the timeframes and
--                            the conditions of each (backtest core tflimit.ts)
--   backtest.max_timeframes  the same for one backtest (its own timeframe and every condition's, entry and exit), sent
--                            to the backtest-worker
--
-- Domain: at least 1 (a definition always has its own timeframe; the workers' context minimum, screener-worker run.ts
-- CONTEXT_LIMITS and backtest-worker access.ts LIMIT_KEYS, compared by tests/test_allow.py); no maximum (the workers
-- have no ceiling of their own: a definition cannot combine more than the publication serves).
-- NO plan holds either: a plan without the row has no such limit, and the admin's '*' never has one (allow.limits_of).
-- No plan holds an intraday timeframe today (20261207_050), so nothing changes for anyone; the value of each plan is
-- asked at the live promotion, with the real figures of EXEC-MULTI-TIMEFRAME F5.
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*';
-- - the live site: nothing (no plan row). An older edge-bff reads both rows as limits it does not send.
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
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'edge_bff'
                   AND table_name = 'capabilities' AND column_name = 'value_min') THEN
        RAISE EXCEPTION 'the capability value domains are missing: apply 20261119_050 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities
               WHERE capability_key IN ('screener.max_timeframes', 'backtest.max_timeframes')) THEN
        RAISE EXCEPTION 'a max_timeframes capability exists: this migration ran already';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name, value_min) VALUES
    ('screener.max_timeframes', 'limit', 'timeframes',
     'The most different timeframes one screen may combine, daily counting as one.', 'Timeframes per screen', 1),
    ('backtest.max_timeframes', 'limit', 'timeframes',
     'The most different timeframes one backtest may combine, daily counting as one.', 'Timeframes per backtest', 1);

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities
        WHERE capability_key IN ('screener.max_timeframes', 'backtest.max_timeframes')
        AND kind = 'limit' AND unit = 'timeframes' AND value_min = 1 AND value_max IS NULL AND data_scope IS NULL) <> 2 THEN
        RAISE EXCEPTION 'verify: screener.max_timeframes and backtest.max_timeframes are limits of at least 1 timeframe';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities
               WHERE capability_key IN ('screener.max_timeframes', 'backtest.max_timeframes')) THEN
        RAISE EXCEPTION 'verify: no plan holds a max_timeframes limit yet (the values come with the live promotion)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; no plan then has a timeframe limit, as before this file):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key IN ('screener.max_timeframes', 'backtest.max_timeframes');
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key IN ('screener.max_timeframes', 'backtest.max_timeframes');
-- DELETE FROM edge_bff.capabilities WHERE capability_key IN ('screener.max_timeframes', 'backtest.max_timeframes');
-- COMMIT;
