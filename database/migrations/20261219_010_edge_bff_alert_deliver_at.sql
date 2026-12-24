-- EDGE alerts: a firing held until the person's notification schedule opens (EXEC-TERMINAL-ALERTS, check round r2 D-03;
-- the user's decision 2026-12-19, register UD467: "A: dikirim saat bursa buka keesokan harinya", and for a Custom
-- schedule "Pilihan 1, Custom ikut aturan A: notifikasi dikirim saat jendela Custom berikutnya buka").
--
-- A firing that reads broker data (a Flow alert at its data date, a price alert's evening check against a Flow line) comes
-- when the data is published, in the evening; under the Market hours schedule (08:45-17:15 WIB, Monday to Friday) or a
-- Custom window that leaves the evening out it was logged as muted and sent nowhere. It is now held: its log row is
-- written at once with its channels `deferred` and the moment the schedule next opens, and edge-bff's alert loop sends it
-- then (app/alerts.py deliver_due).
--
--   edge_bff.alert_events.deliver_at   when a held firing is to be sent (the schedule's next opening); null for a firing
--                                      sent, muted or logged when it was read. Kept after it is sent (the Log's
--                                      "held until"), and used as its sending time by the shell's delivery window.
--
-- What it changes where: code before this commit names its columns in every INSERT and reads no deliver_at, so the
-- live site on older code is unchanged (it holds no alert yet).
--
-- Expand only: one nullable column and one partial index. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.alert_events') IS NULL THEN
        RAISE EXCEPTION 'edge_bff.alert_events is missing: apply 20261217_010 first';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'edge_bff' AND table_name = 'alert_events'
               AND column_name = 'deliver_at') THEN
        RAISE EXCEPTION 'edge_bff.alert_events.deliver_at exists: this migration ran already';
    END IF;
END $preflight$;

ALTER TABLE edge_bff.alert_events ADD COLUMN deliver_at timestamptz;
COMMENT ON COLUMN edge_bff.alert_events.deliver_at IS 'When a firing held for the owner''s schedule is sent (the schedule''s next opening, UD467); null for a firing sent, muted or logged when it was read.';
-- the loop's reading of the held firings that are due (few rows: only the held ones carry a time)
CREATE INDEX alert_events_deliver ON edge_bff.alert_events (deliver_at) WHERE deliver_at IS NOT NULL;
COMMENT ON COLUMN edge_bff.alert_events.sent IS 'Per channel (toast, browser, email): sent, no_page, muted_schedule, deferred (held until deliver_at), stopped, email_limit, email_failed, email_suppressed, email_expired, too_late or plan_ended.';

DO $verify$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'edge_bff' AND table_name = 'alert_events'
                   AND column_name = 'deliver_at' AND data_type = 'timestamp with time zone' AND is_nullable = 'YES') THEN
        RAISE EXCEPTION 'verify: edge_bff.alert_events.deliver_at is a nullable timestamptz';
    END IF;
    IF to_regclass('edge_bff.alert_events_deliver') IS NULL THEN
        RAISE EXCEPTION 'verify: the index alert_events_deliver exists';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body, after edge-bff runs code without held firings):
-- BEGIN;
-- DROP INDEX edge_bff.alert_events_deliver;
-- ALTER TABLE edge_bff.alert_events DROP COLUMN deliver_at;
-- COMMIT;
