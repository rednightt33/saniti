-- EDGE, EXEC-CHART-PATTERNS CP58 A (the user 2026-12-17: "Setuju CP58 sampai CP61"): the Pattern Scan tab's capability.
--
--   pattern_scan.view   opens the Pattern Scan tab (a lab tab: catalog/lab_tabs.json; its page /pattern_scan-app/ and its
--                       routes /api/pattern-scan/v1/*, app/pattern_scan.py). NO plan holds it: the admin through '*' only,
--                       and, now that the right exists, an account the admin gives it one by one (a tester), as Corporate
--                       Actions and Broker P&L began; a later migration adds plan rows when the user releases the tab
--
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*';
-- - the live site: nothing; a lab tab is held by no one there, '*' included (auth.holds_lab_tab).
-- No data_scope: the tab reads the pattern worker's results of the whole market and one stock's bars.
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
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'pattern_scan.view') THEN
        RAISE EXCEPTION 'the Pattern Scan capability exists: this migration ran already';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('pattern_scan.view', 'flag', NULL, 'Opens the Pattern Scan tab (the chart patterns of every stock).', 'Pattern Scan');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key = 'pattern_scan.view' AND kind = 'flag'
        AND data_scope IS NULL) <> 1 THEN
        RAISE EXCEPTION 'verify: pattern_scan.view is a flag without a data scope';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key = 'pattern_scan.view') THEN
        RAISE EXCEPTION 'verify: no plan holds pattern_scan.view (the admin and the accounts given it only, CP58 A)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the tab then opens for '*' only):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'pattern_scan.view';
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key = 'pattern_scan.view';
-- DELETE FROM edge_bff.capabilities WHERE capability_key = 'pattern_scan.view';
-- COMMIT;
