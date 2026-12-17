-- EDGE alerts as a right of the plan (EXEC-TERMINAL-ALERTS A3; the user's decisions 2026-12-17, register UD324 and UD336,
-- ACCESS_MATRIX.md section 1): "Alert maksimal paid 25, di LIVE maks 25, unlimited di MAIN karna hanya nutuk admin";
-- "1A" (every alert counted, paused and stopped included); "3A" (a visitor and a Free account see the tab with the Sign in
-- or upgrade box); "Ok limit 20 per hari / orang - ensure ini sifatnya variable jadi bisa kita adjust. - ini berlaku di
-- LIVE - di MAIN which untuk saya, tidak usah ada limit."
--
--   terminal.alerts            flag    makes alerts in the Terminal (the dialog, the Alerts panel, the firings)
--   terminal.alerts_max        limit   the alerts an account may hold, every status counted (code ceiling
--                                      app/alerts.py ALERTS_HARD)
--   terminal.alert_emails_day  limit   the alert emails a person receives in a day (WIB); a number of the plan, so it
--                                      changes with a plan row and no code change
--
-- The Alerts page's own tab rights (alerts.view, and alerts.teaser for the lock page of a visitor and a Free account,
-- UD336 3A) come with the page (A8, the second beta deploy, decision 2A), in their own migration: a tab capability needs
-- its tab in catalog/releases.json (tests/test_live_switch.py).
--
-- The plan rows: every sold plan (not the visitors' plan, not the default plan, not a plan that holds '*') gets the flag
-- and the two numbers 25 and 20. The admin's '*' holds the flag and no number: the code's ceiling for the alerts, no
-- email limit (the beta, where only the admin works, has none).
--
-- What it changes where: the beta and the live site on older code read none of these keys. The live site on the code of
-- the commit that releases the Alerts tab (UD328 A, with the user's go) opens it by these rows.
--
-- Expand only: three capabilities and their plan rows. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.capabilities') IS NULL OR to_regclass('edge_bff.plan_capabilities') IS NULL THEN
        RAISE EXCEPTION 'the EDGE plan catalog is missing: apply 20261117_003 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key IN ('terminal.alerts', 'terminal.alerts_max', 'terminal.alert_emails_day')) THEN
        RAISE EXCEPTION 'an alerts capability exists: this migration ran already';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plans WHERE for_guests) <> 1 OR (SELECT count(*) FROM edge_bff.plans WHERE is_default) <> 1 THEN
        RAISE EXCEPTION 'one guest plan and one default plan are expected (20261119_070)';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('terminal.alerts', 'flag', NULL, 'Lets the account make alerts in the Terminal (price, indicators, Flow, drawings) and be notified when they fire.', 'Alerts'),
    ('terminal.alerts_max', 'limit', 'alerts', 'The alerts the account may hold, active, paused and stopped counted.', 'Alerts held'),
    ('terminal.alert_emails_day', 'limit', 'emails', 'The alert emails the account receives in a day (Jakarta time); past it a firing shows in the site and the browser only.', 'Alert emails a day');

-- every sold plan: not the visitors' plan, not the default plan, not a plan that holds everything
INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT p.plan_key, c.capability_key, c.value::jsonb
FROM edge_bff.plans p CROSS JOIN (VALUES ('terminal.alerts', 'true'), ('terminal.alerts_max', '25'), ('terminal.alert_emails_day', '20')) AS c(capability_key, value)
WHERE NOT p.for_guests AND NOT p.is_default
  AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = '*');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key IN ('terminal.alerts', 'terminal.alerts_max', 'terminal.alert_emails_day')) <> 3 THEN
        RAISE EXCEPTION 'verify: the three alerts capabilities exist';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities t JOIN edge_bff.plans p USING (plan_key)
               WHERE t.capability_key IN ('terminal.alerts', 'terminal.alerts_max', 'terminal.alert_emails_day') AND (p.for_guests OR p.is_default)) THEN
        RAISE EXCEPTION 'verify: neither the visitors'' plan nor the default plan holds the alerts';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities v WHERE v.capability_key = 'terminal.alerts'
               AND (NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities m WHERE m.plan_key = v.plan_key AND m.capability_key = 'terminal.alerts_max' AND m.value = '25'::jsonb)
                    OR NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities e WHERE e.plan_key = v.plan_key AND e.capability_key = 'terminal.alert_emails_day' AND e.value = '20'::jsonb))) THEN
        RAISE EXCEPTION 'verify: a plan with the alerts holds 25 alerts and 20 emails a day';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body, after edge-bff runs code without the Alerts tab):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key IN ('terminal.alerts', 'terminal.alerts_max', 'terminal.alert_emails_day');
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key IN ('terminal.alerts', 'terminal.alerts_max', 'terminal.alert_emails_day');
-- DELETE FROM edge_bff.capabilities WHERE capability_key IN ('terminal.alerts', 'terminal.alerts_max', 'terminal.alert_emails_day');
-- COMMIT;
