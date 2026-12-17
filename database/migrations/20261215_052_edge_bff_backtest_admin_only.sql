-- EDGE, EXEC-SYNC-15DES step 3 (the user 2026-12-15: Backtest "Remove kecuali tuk admin."; for Paid, Free and visitors
-- "Fully gone"): no plan but the admin's '*' holds a Backtest right, so the tab is absent for everyone else (no view, no
-- example, no teaser: 20261215_051).
--
-- Removed from every plan that does not hold '*': every 'backtest.*' row (today: guest and free backtest.example; paid
-- backtest.view, backtest.run, backtest.queued_jobs, backtest.candle_pattern). Kept: the capabilities themselves (the
-- admin holds them through '*'; a later plan may be given them again by a new migration or the admin page), every
-- account's own override (edge_bff.user_capability_overrides: an admin's decision for one account), and every stored
-- backtest, run and queued job (edge_bff backtest tables: they come back with the right).
--
-- THIS IS A RIGHTS CHANGE, NOT EXPAND-ONLY: it takes effect on the next request of whichever edge-bff reads the shared
-- database. Apply it with the live promotion of EXEC-SYNC-15DES step 7, on the user's go:
-- - the live site on its older code: the Backtest shows its lock page to everyone but the admin (not yet absent);
-- - the live site on the code of 20261215_051's commit: the Backtest is absent for everyone but the admin;
-- - the beta (EDGE_MULTIUSER off): nothing.
-- A queued backtest of an account that lost the right is refused at dispatch as for any plan change (app/backtest.py).
--
-- Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'backtest.teaser') THEN
        RAISE EXCEPTION 'backtest.teaser is missing: apply 20261215_051 first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key = '*') THEN
        RAISE EXCEPTION 'no plan holds everything: the Backtest would have no holder at all';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'backtest.%') THEN
        RAISE EXCEPTION 'no plan holds a Backtest right: this migration ran already';
    END IF;
END $preflight$;

DELETE FROM edge_bff.plan_capabilities d WHERE d.capability_key LIKE 'backtest.%'
    AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities a WHERE a.plan_key = d.plan_key AND a.capability_key = '*');

DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'backtest.%') THEN
        RAISE EXCEPTION 'verify: no plan row names a Backtest right';
    END IF;
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key LIKE 'backtest.%') < 4 THEN
        RAISE EXCEPTION 'verify: the Backtest capabilities stay in the catalog';
    END IF;
    IF to_regprocedure('edge_bff.data_scope_conflicts(text, bigint)') IS NOT NULL
       AND EXISTS (SELECT 1 FROM edge_bff.plans p, LATERAL edge_bff.data_scope_conflicts(p.plan_key, NULL) c) THEN
        RAISE EXCEPTION 'verify: a plan clashes with the restricted-plan rule (20261119_030)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration; the rows as 20261117_003, 20261117_004 and 20261121_002 left them):
-- BEGIN;
-- INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value) VALUES
--     ('guest', 'backtest.example', 'true'), ('free', 'backtest.example', 'true'),
--     ('paid', 'backtest.view', 'true'), ('paid', 'backtest.run', 'true'), ('paid', 'backtest.queued_jobs', '3'),
--     ('paid', 'backtest.candle_pattern', '{"stages": ["released"]}');
-- COMMIT;
