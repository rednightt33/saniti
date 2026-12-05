-- EDGE, EXEC-CORP-ACTION / the live promotion of 2026-12-05 (the user, UD115 and UD106: "1. A — Promosikan semua 181
-- commit: Sector Analysis dan CORPORTE ACTIONS terbuka untuk berbayar"): the paid plan holds the Corporate Actions tab,
-- as it holds sector.view (20261126_050).
--
--   corp_actions.view   opens the real tab (edge-bff /api/v1/corp_actions, app/corp_actions.py): the paid plan; the
--                       admin through '*'. The free and the guest plan hold nothing of it: there is no example mode for
--                       this tab, so they see it locked (a visitor "Sign in to open it, or create an account", a free
--                       account the upgrade box).
--
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*';
-- - the live site: nothing while `live` runs a commit whose catalog/releases.json does not list the tab `corp_actions`
--   (53b4fafb); once it does, paid accounts open the tab.
--
-- Expand only: one plan row; an older edge-bff reads nothing of it. Refuses a second run. Forward-only; rollback block at
-- the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'corp_actions.view') THEN
        RAISE EXCEPTION 'corp_actions.view is missing: apply 20261130_050 first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM edge_bff.plans WHERE plan_key = 'paid') THEN
        RAISE EXCEPTION 'the plan paid is missing: apply 20261117_003 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'corp_actions.%') THEN
        RAISE EXCEPTION 'a plan holds a Corporate Actions capability already: this migration ran already';
    END IF;
END $preflight$;
INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value) VALUES ('paid', 'corp_actions.view', 'true');
DO $verify$
BEGIN
    IF (SELECT array_agg(plan_key || ' ' || capability_key || ' ' || value::text ORDER BY plan_key)
        FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'corp_actions.%')
       IS DISTINCT FROM ARRAY['paid corp_actions.view true'] THEN
        RAISE EXCEPTION 'verify: the paid plan alone holds corp_actions.view';
    END IF;
    IF to_regprocedure('edge_bff.data_scope_conflicts(text, bigint)') IS NOT NULL
       AND EXISTS (SELECT 1 FROM edge_bff.data_scope_conflicts('paid', NULL)) THEN
        RAISE EXCEPTION 'verify: the paid plan clashes with the restricted-plan rule (20261119_030)';
    END IF;
END $verify$;
COMMIT;
-- Rollback (a new forward migration with this body; paid accounts then see the tab "not in your plan" again, the admin
-- keeps it through '*'):
-- BEGIN;
-- DELETE FROM edge_bff.plan_capabilities WHERE plan_key = 'paid' AND capability_key = 'corp_actions.view';
-- COMMIT;
