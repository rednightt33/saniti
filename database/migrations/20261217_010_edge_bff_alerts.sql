-- EDGE alerts (EXEC-TERMINAL-ALERTS A3, go user 2026-12-17: "Go 1A 2A"; apps/edge-bff/alerts/CONTRACT.md section 4): the
-- alerts an owner makes in the Terminal or on the Alerts page, the log of their firings, and the owner's notification
-- settings. Three new tables in the operational schema edge_bff, used by edge_bff_runtime only (the alert worker never
-- touches PostgreSQL: it reads the alerts and posts its firings through edge-bff). An alert is the owner's own setting,
-- not market data; no existing table, role or grant changes.
-- Expand only. Refuses a second run. Forward-only; rollback block at the end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'edge_bff') OR
       NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edge_bff_runtime') THEN
        RAISE EXCEPTION 'edge_bff schema/role is missing: apply 20261008_002 first';
    END IF;
    IF to_regclass('edge_bff.alerts') IS NOT NULL OR to_regclass('edge_bff.alert_events') IS NOT NULL
       OR to_regclass('edge_bff.alert_settings') IS NOT NULL THEN
        RAISE EXCEPTION 'an alert table exists: this migration ran already';
    END IF;
END $preflight$;

-- One row per alert (CONTRACT.md section 2). conditions: 1-5 conditions, all on the same bar (the shared grammar's tests,
-- drawing conditions); edge-bff checks their shape and size, the alert worker their meaning when it validates them.
-- state: what the worker keeps between evaluations (the last bar it fired on, the values of a subject read only at the
-- latest date, CONTRACT.md 2.4), written through edge-bff. site: the site the alert was made on (beta or live), so each
-- site's edge-bff serves its own alerts as its jobs (store.claim(seconds, site)).
CREATE TABLE edge_bff.alerts (
    alert_id text PRIMARY KEY CHECK (alert_id ~ '^a_[0-9a-f]{20}$'),
    owner_key text NOT NULL,
    site text NOT NULL CHECK (site IN ('beta', 'live')),
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
    message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 1000),
    ticker text NOT NULL CHECK (ticker ~ '^[A-Z0-9]{1,12}$'),
    timeframe text NOT NULL CHECK (timeframe IN ('5m', '15m', '1h', '4h', '1D', '1W', '1M')),
    conditions jsonb NOT NULL CHECK (jsonb_typeof(conditions) = 'array' AND jsonb_array_length(conditions) BETWEEN 1 AND 5)
        CONSTRAINT alerts_conditions_size CHECK (octet_length(conditions::text) <= 20000),
    trigger text NOT NULL CHECK (trigger IN ('once', 'bar', 'bar_close', 'minute')),
    expires_at timestamptz,
    notify jsonb NOT NULL CHECK (jsonb_typeof(notify) = 'object'),
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'triggered', 'expired')),
    state jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(state) = 'object')
        CONSTRAINT alerts_state_size CHECK (octet_length(state::text) <= 20000),
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_fired_at timestamptz
);
-- the page lists one owner's alerts (and counts them against the plan's number, every status counted, UD336 1A)
CREATE INDEX alerts_owner ON edge_bff.alerts (owner_key, created_at DESC);
-- the worker's feed: the active alerts of a site, grouped by what it computes once (ticker, timeframe)
CREATE INDEX alerts_feed ON edge_bff.alerts (site, ticker, timeframe) WHERE status = 'active';

COMMENT ON TABLE edge_bff.alerts IS 'EDGE alerts per owner (EXEC-TERMINAL-ALERTS; apps/edge-bff/alerts/CONTRACT.md section 2): conditions on a ticker and timeframe, a trigger, an expiry and how to notify; the owner''s own settings, never market data.';
COMMENT ON COLUMN edge_bff.alerts.conditions IS 'The alert''s conditions, all on the same bar: tests of the shared condition grammar and drawing conditions (CONTRACT.md 2.1); shape and size checked by edge-bff, meaning by the alert worker.';
COMMENT ON COLUMN edge_bff.alerts.state IS 'What the alert worker keeps between evaluations (the last bar fired on, the last value of a subject read only at the latest date), written through edge-bff.';
COMMENT ON COLUMN edge_bff.alerts.site IS 'The site the alert was made on (beta or live); each site''s edge-bff serves its own alerts.';

-- The log (CONTRACT.md section 4): one row per firing, or per firing not sent (outside the schedule, past the email
-- limit), kept 90 days (UD335 8A; edge-bff's hourly housekeeping deletes older rows). An alert's rows outlive it (a
-- deleted alert's log stays, the Alerts page's delete dialog: "Their log stays"), so there is no foreign key.
CREATE TABLE edge_bff.alert_events (
    event_id bigserial PRIMARY KEY,
    alert_id text NOT NULL,
    owner_key text NOT NULL,
    site text NOT NULL CHECK (site IN ('beta', 'live')),
    -- the worker's id of the firing: a firing handed again (its acknowledgement lost) is written once
    firing_id text NOT NULL CHECK (char_length(firing_id) BETWEEN 1 AND 120),
    alert_name text NOT NULL CHECK (char_length(alert_name) BETWEEN 1 AND 120),
    ticker text NOT NULL CHECK (ticker ~ '^[A-Z0-9]{1,12}$'),
    timeframe text NOT NULL,
    fired_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    bar_time text,
    data_date date,
    late boolean NOT NULL DEFAULT false,
    message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 2000),
    "values" jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof("values") = 'object'),
    sent jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(sent) = 'object'),
    read_at timestamptz
);
-- the page reads one owner's log, newest first; the shell counts its unread rows; the housekeeping deletes by age
CREATE UNIQUE INDEX alert_events_firing ON edge_bff.alert_events (owner_key, firing_id);
CREATE INDEX alert_events_owner ON edge_bff.alert_events (owner_key, fired_at DESC);
CREATE INDEX alert_events_unread ON edge_bff.alert_events (owner_key) WHERE read_at IS NULL;
CREATE INDEX alert_events_age ON edge_bff.alert_events (fired_at);
-- the email limit counts one owner's alert emails of a WIB day
CREATE INDEX alert_events_email_day ON edge_bff.alert_events (owner_key, fired_at) WHERE (sent ->> 'email') = 'sent';

COMMENT ON TABLE edge_bff.alert_events IS 'The EDGE alert log (EXEC-TERMINAL-ALERTS): one row per firing or not-sent notice, kept 90 days; rows outlive their alert.';
COMMENT ON COLUMN edge_bff.alert_events.sent IS 'Per channel (toast, browser, email): sent, muted_schedule, email_limit or email_failed.';
COMMENT ON COLUMN edge_bff.alert_events.data_date IS 'For a Flow condition: the date of the broker data the firing read (UD329 2A, day by day).';

-- One row per owner: notification defaults, the schedule (24/7, market hours, or custom days and hours) and the last
-- right panel of the Terminal opened (UD335 8A).
CREATE TABLE edge_bff.alert_settings (
    owner_key text PRIMARY KEY,
    settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object')
        CONSTRAINT alert_settings_size CHECK (octet_length(settings::text) <= 4000),
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE edge_bff.alert_settings IS 'EDGE alert settings per owner (EXEC-TERMINAL-ALERTS): notification defaults, schedule, last Terminal right panel.';

-- What edge-bff (apps/edge-bff/app/alerts.py) does to them and no more.
REVOKE ALL ON edge_bff.alerts, edge_bff.alert_events, edge_bff.alert_settings FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON edge_bff.alerts, edge_bff.alert_events, edge_bff.alert_settings TO edge_bff_runtime;
GRANT USAGE ON SEQUENCE edge_bff.alert_events_event_id_seq TO edge_bff_runtime;
DO $verify$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['edge_bff.alerts', 'edge_bff.alert_events', 'edge_bff.alert_settings'] LOOP
        IF EXISTS (SELECT 1 FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS needed(privilege)
                   WHERE NOT has_table_privilege('edge_bff_runtime', t, privilege)) THEN
            RAISE EXCEPTION 'edge_bff_runtime cannot use %', t;
        END IF;
        IF has_table_privilege('edge_bff_runtime', t, 'TRUNCATE, REFERENCES, TRIGGER') THEN
            RAISE EXCEPTION 'edge_bff_runtime has more than % needs', t;
        END IF;
        IF has_table_privilege('public', t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
            RAISE EXCEPTION 'PUBLIC can use %', t;
        END IF;
    END LOOP;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; it deletes every alert, its log and every alert setting):
-- BEGIN;
-- DROP TABLE edge_bff.alert_settings;
-- DROP TABLE edge_bff.alert_events;
-- DROP TABLE edge_bff.alerts;
-- COMMIT;
