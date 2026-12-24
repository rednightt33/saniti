-- EDGE, EXEC-TERMINAL-ALERTS A8 (the user 2026-12-17: "Sudah OK, we might as well buat ini sekalian 1. alert own page";
-- UD328 "328 A": the Alerts tab enters `main` released with the user's go; UD336 "3A": a visitor and a Free account see
-- the tab with the Sign in / upgrade box): the rights of the Alerts page's tab, as every tab's (20261215_051):
--
--   alerts.view     the Alerts page opens: every alert of the account, its log and the notification settings
--   alerts.teaser   the tab keeps its place in the rail and opens the lock page (sign in for a visitor, upgrade for an
--                   account)
--
-- Who holds them is derived from the rows, never listed by plan: alerts.view for every plan that may make alerts
-- (terminal.alerts, 20261217_011: today the sold plan, Paid); alerts.teaser for the visitors' plan and the default plan
-- when they hold neither (today: guest and free). '*' (the admin) opens the page without a row. A later plan that sells
-- alerts gets the tab by its terminal.alerts row and this migration's rule is not run again: its own migration adds the
-- row, as tests/test_tab_states.py reads every plan's rows.
--
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*';
-- - the live site on its older code: nothing (it does not know the alerts tab; it reads no new key).
-- Expand-only: two capability rows and their plan rows; no existing row changes. Refuses a second run. Rollback at the
-- end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'terminal.alerts') THEN
        RAISE EXCEPTION 'terminal.alerts is missing: apply 20261217_011 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key IN ('alerts.view', 'alerts.teaser')) THEN
        RAISE EXCEPTION 'the Alerts tab rights exist: this migration ran already';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plans WHERE for_guests) <> 1 OR (SELECT count(*) FROM edge_bff.plans WHERE is_default) <> 1 THEN
        RAISE EXCEPTION 'one guest plan and one default plan are expected (20261119_070)';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('alerts.view', 'flag', NULL, 'Opens the Alerts page: every alert of the account (made in the Terminal), its log and the notification settings.', 'Alerts'),
    ('alerts.teaser', 'flag', NULL, 'Keeps the Alerts tab in the menu and shows its lock page (sign in or upgrade) to a plan that cannot open it. Without it, and without the view and the example, the tab is absent.', 'Alerts locked card');

INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT plan_key, 'alerts.view', 'true' FROM edge_bff.plan_capabilities
WHERE capability_key = 'terminal.alerts' AND value = 'true'::jsonb;

INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT p.plan_key, 'alerts.teaser', 'true' FROM edge_bff.plans p
WHERE (p.for_guests OR p.is_default)
  AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key
                  AND h.capability_key IN ('*', 'alerts.view', 'alerts.example'));

DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities a WHERE a.capability_key = 'terminal.alerts' AND a.value = 'true'::jsonb
               AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities v WHERE v.plan_key = a.plan_key AND v.capability_key = 'alerts.view')) THEN
        RAISE EXCEPTION 'verify: every plan that makes alerts opens the Alerts page';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities t WHERE t.capability_key = 'alerts.teaser'
               AND EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = t.plan_key
                           AND h.capability_key IN ('*', 'alerts.view', 'alerts.example'))) THEN
        RAISE EXCEPTION 'verify: the Alerts card is held only by a plan that does not open the page';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the Alerts tab is gone from the code:
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key IN ('alerts.view', 'alerts.teaser');
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key IN ('alerts.view', 'alerts.teaser');
-- DELETE FROM edge_bff.capabilities WHERE capability_key IN ('alerts.view', 'alerts.teaser');
-- COMMIT;
