-- EDGE, EXEC-CORP-ACTION F4 (the user's go 2026-11-30, UD94 "Go."; UD97 "B": "admin saja dulu sampai tampilannya benar";
-- UD90 "A": the tab released on main like Sector Analysis, the live site later on the user's request): the Corporate
-- Actions tab's capability.
--
--   corp_actions.view   opens the real tab (edge-bff /api/v1/corp_actions, app/corp_actions.py); NO plan holds it: the
--                       admin through '*' only, until the user decides who sees it (a later migration adds plan rows)
--
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*';
-- - the live site: nothing while `live` runs a commit whose catalog/releases.json does not list the tab `corp_actions`;
--   once it does, the admin sees the tab and every other account sees it locked ("not in your plan"), visitors too.
-- No example capability yet (no example mode, UD97). No data_scope: the tab reads the publisher's page file.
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
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'corp_actions.view') THEN
        RAISE EXCEPTION 'corp_actions.view exists: this migration ran already';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('corp_actions.view', 'flag', NULL, 'Opens the real Corporate Actions tab.', 'Corporate Actions');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key = 'corp_actions.view'
        AND kind = 'flag' AND data_scope IS NULL) <> 1 THEN
        RAISE EXCEPTION 'verify: corp_actions.view is a flag without a data scope';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'corp_actions.%') THEN
        RAISE EXCEPTION 'verify: no plan holds a Corporate Actions capability (the admin only, UD97)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the tab then answers "not in your plan" to everyone but '*'):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'corp_actions.view';
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key = 'corp_actions.view';
-- DELETE FROM edge_bff.capabilities WHERE capability_key = 'corp_actions.view';
-- COMMIT;
