-- EDGE line alerts within the alerts a plan allows (EXEC-ALERT-LINE-GAP; the user's decisions 2026-12-18, register UD465,
-- ACCESS_MATRIX.md section 1): "buka untuk semua pengguna ketika di live, maks 10 per users", "maksudnya 10 alerts", then,
-- asked whether 10 replaces the 25: "B — Total tetap 25, maksimal 10 di antaranya jenis baru" answered "benar, tetap 25 yang
-- basic, maksimal 5 diantaranya jenis baru".
--
--   edge_bff.alerts.line_alert   whether the alert is a line alert: it reads a price's distance from a line (Above By /
--                                Below By, the shared grammar's transform gap) or both the ticker's bars and broker data
--                                (read on the live bar against the latest Flow line). Written by edge-bff from the alert
--                                worker's reading at every create and every edit of what is read (app/alerts.py
--                                line_alert_of); false for a row written before this column (the admin's on the beta, who
--                                has no limit; the live site holds no alert yet).
--   terminal.line_alerts_max     limit   the line alerts an account may hold, every status counted, within its
--                                        terminal.alerts_max (code ceiling app/alerts.py ALERTS_HARD)
--
-- The plan rows: every plan that holds terminal.alerts_max (the sold plans, 25) gets 5. The admin's '*' holds no number:
-- the code's ceiling. A visitor and a Free account hold no alerts (UD336 3A), so no line alerts either.
--
-- What it changes where: code before this commit names its columns in every INSERT and reads neither the column nor the
-- capability, so the beta and the live site on older code are unchanged.
--
-- Expand only: one column with a default and one capability with its plan rows. Refuses a second run. Forward-only;
-- rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.alerts') IS NULL THEN
        RAISE EXCEPTION 'edge_bff.alerts is missing: apply 20261217_010 first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'terminal.alerts_max') THEN
        RAISE EXCEPTION 'terminal.alerts_max is missing: apply 20261217_011 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'terminal.line_alerts_max')
       OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'edge_bff' AND table_name = 'alerts' AND column_name = 'line_alert') THEN
        RAISE EXCEPTION 'the line alerts exist: this migration ran already';
    END IF;
END $preflight$;

ALTER TABLE edge_bff.alerts ADD COLUMN line_alert boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN edge_bff.alerts.line_alert IS 'A line alert (UD465): it reads a price''s distance from a line (Above By / Below By) or both the ticker''s bars and broker data; written by edge-bff from the alert worker''s reading, counted by the plan''s terminal.line_alerts_max.';

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('terminal.line_alerts_max', 'limit', 'alerts', 'The line alerts the account may hold within its alerts held: an alert on a price''s distance from a line (Above By / Below By) or on a price against a Flow line; active, paused and stopped counted.', 'Line alerts held');

INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT m.plan_key, 'terminal.line_alerts_max', '5'::jsonb
FROM edge_bff.plan_capabilities m
WHERE m.capability_key = 'terminal.alerts_max';

DO $verify$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'edge_bff' AND table_name = 'alerts'
                   AND column_name = 'line_alert' AND data_type = 'boolean' AND is_nullable = 'NO') THEN
        RAISE EXCEPTION 'verify: edge_bff.alerts.line_alert is a boolean, not null';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities m WHERE m.capability_key = 'terminal.alerts_max'
               AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities l WHERE l.plan_key = m.plan_key
                               AND l.capability_key = 'terminal.line_alerts_max' AND l.value = '5'::jsonb))
       OR (SELECT count(*) FROM edge_bff.plan_capabilities WHERE capability_key = 'terminal.line_alerts_max')
          <> (SELECT count(*) FROM edge_bff.plan_capabilities WHERE capability_key = 'terminal.alerts_max') THEN
        RAISE EXCEPTION 'verify: every plan with terminal.alerts_max holds 5 line alerts, and no other plan does';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body, after edge-bff runs code without the line alerts):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'terminal.line_alerts_max';
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key = 'terminal.line_alerts_max';
-- DELETE FROM edge_bff.capabilities WHERE capability_key = 'terminal.line_alerts_max';
-- ALTER TABLE edge_bff.alerts DROP COLUMN line_alert;
-- COMMIT;
