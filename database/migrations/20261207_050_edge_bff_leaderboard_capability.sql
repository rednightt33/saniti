-- EDGE, EXEC-LEADERBOARD (the user's go 2026-12-07: "ok, sambil nunggu agen, mulai build Leaderboard"; the user
-- 2026-12-07: "Untuk leaderboard cukup di beta dulu for now"): the Leaderboard tab's capability.
--
--   leaderboard.view   opens the Leaderboard tab (edge-bff /api/v1/leaderboard: its files, a broker group's figures and
--                      the Custom windows of the worker; app/leaderboard.py). NO plan holds it: the admin through '*'
--                      only. The tab is one of principal.BETA_ONLY_PAGES, so on the live site no one holds it, '*'
--                      included, its page and routes answer 404 NOT_FOUND and auth/config names it in hidden_tabs
--
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*';
-- - the live site: nothing (a beta-only page; a later migration and a change of BETA_ONLY_PAGES release it, with the
--   user's go).
-- No example capability and no data_scope: the tab reads the publisher's page files and the worker's answers.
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
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'leaderboard.view') THEN
        RAISE EXCEPTION 'the Leaderboard capability exists: this migration ran already';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('leaderboard.view', 'flag', NULL, 'Opens the Leaderboard tab (the beta site only).', 'Leaderboard');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key = 'leaderboard.view' AND kind = 'flag'
        AND data_scope IS NULL) <> 1 THEN
        RAISE EXCEPTION 'verify: leaderboard.view is a flag without a data scope';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'leaderboard.%') THEN
        RAISE EXCEPTION 'verify: no plan holds a Leaderboard capability (the admin on the beta only)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the tab then answers "not in your plan" to everyone but '*'):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'leaderboard.view';
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key = 'leaderboard.view';
-- DELETE FROM edge_bff.capabilities WHERE capability_key = 'leaderboard.view';
-- COMMIT;
