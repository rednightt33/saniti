-- EDGE, EXEC-SCREENER-SIMPLE UD929 (the user 2026-12-27: "Mulai bangun"): the AI Screener tab's capability.
--
--   ai_screener.view opens the AI Screener (a lab tab: catalog/lab_tabs.json; its page /ai_screener-app/ and its routes
--                    /api/ai-screener/v1/*, app/ai_screener.py). NO plan holds it: the admin through '*' only, and an account the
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
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'ai_screener.view') THEN
        RAISE EXCEPTION 'the AI Screener capability exists: this migration ran already';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('ai_screener.view', 'flag', NULL, 'Opens the AI Screener (a question in your own words becomes a screen).', 'AI Screener');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key = 'ai_screener.view' AND kind = 'flag'
        AND data_scope IS NULL) <> 1 THEN
        RAISE EXCEPTION 'verify: ai_screener.view is a flag without a data scope';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key = 'ai_screener.view') THEN
        RAISE EXCEPTION 'verify: no plan holds ai_screener.view (the admin and the accounts given it only)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the tab then opens for '*' only):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'ai_screener.view';
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key = 'ai_screener.view';
-- DELETE FROM edge_bff.capabilities WHERE capability_key = 'ai_screener.view';
-- COMMIT;
