-- EDGE, EXEC-SCREENER-SIMPLE stage 3 (the user 2026-12-26: "Mulai sambungkan data"): the new Screener tab's capability.
--
--   screener2.view   opens the new Screener (a lab tab: catalog/lab_tabs.json; its page /screener2-app/ and its routes
--                    /api/screener2/v1/*, app/screener2.py). NO plan holds it: the admin through '*' only, and an account the
--                    admin gives it one by one; a later migration adds plan rows when the user releases the tab
--
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*';
-- - the live site: nothing; a lab tab is held by no one there, '*' included (auth.holds_lab_tab).
-- No data_scope: the tab reads the screener-table service's figures of the whole market.
--
-- Expand only: one new capability, no plan row; an older edge-bff reads none of it. Refuses a second run.
-- Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.capabilities') IS NULL OR to_regclass('edge_bff.plan_capabilities') IS NULL THEN
        RAISE EXCEPTION 'the EDGE plan catalog is missing: apply 20261117_003 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'screener2.view') THEN
        RAISE EXCEPTION 'the new Screener capability exists: this migration ran already';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('screener2.view', 'flag', NULL, 'Opens the new Screener (every indicator as a number, a line or a signal).', 'New Screener');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key = 'screener2.view' AND kind = 'flag'
        AND data_scope IS NULL) <> 1 THEN
        RAISE EXCEPTION 'verify: screener2.view is a flag without a data scope';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key = 'screener2.view') THEN
        RAISE EXCEPTION 'verify: no plan holds screener2.view (the admin and the accounts given it only)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the tab then opens for '*' only):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'screener2.view';
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key = 'screener2.view';
-- DELETE FROM edge_bff.capabilities WHERE capability_key = 'screener2.view';
-- COMMIT;
