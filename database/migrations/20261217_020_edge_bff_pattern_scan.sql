-- EDGE Pattern Scan, the stored results and the port (EXEC-CHART-PATTERNS CP55 B, CP56, CP57; the user 2026-12-17:
-- "Hasil cron diterbitkan sebagai file yang dibaca halaman saat dibuka", "Ok A"; verification/pattern_scan/CONTRACT.md
-- sections 4 and 5): every finished scan of the pattern-worker, per timeframe and profile, kept by edge-bff so the page
-- reads it when it opens and Screen answers from it while it is of the newest data (it survives a restart or a sleep of
-- the worker), the claim of the hourly scan (one per data version, the beta and the live site sharing this database),
-- and the port's event of each finished scan (the patterns new since the previous scan), read by a consumer and sent to it
-- signed when one is configured. Two new tables in the operational schema edge_bff, used by edge_bff_runtime only
-- (apps/edge-bff/app/pattern_scan.py); the results are the publication's, not a person's. No existing table, role or grant
-- changes.
-- Expand only: the edge-bff build before this change never reads them, so the live site runs on it unchanged; the build
-- with this change runs before it too (no stored result, nothing claimed: Screen asks the worker as before). Refuses a
-- second run. Forward-only; rollback block at the end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'edge_bff') OR
       NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edge_bff_runtime') THEN
        RAISE EXCEPTION 'edge_bff schema/role is missing: apply 20261008_002 first';
    END IF;
    IF to_regclass('edge_bff.pattern_scan_results') IS NOT NULL OR to_regclass('edge_bff.pattern_scan_events') IS NOT NULL THEN
        RAISE EXCEPTION 'a pattern scan table exists: this migration ran already';
    END IF;
END $preflight$;

-- One row per (timeframe, profile, data version, engine): a claim of the hourly scan (state running, no result yet,
-- engine '') or a finished scan (state done, the engine version the worker scanned with; CP60 B, the user 2026-12-17:
-- "Setuju CP58 sampai CP61": a result counts as fresh only while its data and its engine are the newest, so a changed
-- engine scans the same data again). data_version: the first 32 hex of sha256("<tf>|<price file sha256>|<intraday-{tf} file
-- sha256, empty for 1D>") over the publication's xsection index (the worker's patterns.ts dataVersion; edge-bff derives
-- it from terminal-api's /state). result: the gzip bytes of the worker's one-timeframe result JSON (CONTRACT.md section 2
-- "Result"). edge-bff keeps the newest two done rows of each timeframe and profile (the "new since" comparison) and
-- deletes claims a day old.
CREATE TABLE edge_bff.pattern_scan_results (
    result_id bigserial PRIMARY KEY,
    timeframe text NOT NULL CHECK (timeframe IN ('1D', '4h', '1h')),
    profile text NOT NULL CHECK (profile IN ('strict', 'loose')),
    data_version text NOT NULL CHECK (data_version ~ '^[0-9a-f]{32}$'),
    state text NOT NULL CHECK (state IN ('running', 'done')),
    source text NOT NULL CHECK (source IN ('hourly', 'screen')),
    site text NOT NULL CHECK (site IN ('beta', 'live')),
    claimed_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at timestamptz,
    engine text NOT NULL DEFAULT '' CHECK (char_length(engine) <= 64),
    published_at timestamptz,
    as_of text CHECK (as_of ~ '^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$'),
    stocks integer CHECK (stocks >= 0),
    scanned integer CHECK (scanned >= 0),
    patterns integer CHECK (patterns >= 0),
    bytes integer CHECK (bytes >= 0),
    result bytea CONSTRAINT pattern_scan_results_size CHECK (octet_length(result) <= 33554432),
    CONSTRAINT pattern_scan_results_done CHECK (state = 'running' OR (finished_at IS NOT NULL AND published_at IS NOT NULL
        AND as_of IS NOT NULL AND stocks IS NOT NULL AND scanned IS NOT NULL AND patterns IS NOT NULL AND bytes IS NOT NULL
        AND result IS NOT NULL AND engine <> ''))
);
-- the claim: one row per data version of a timeframe and profile (engine '': the hourly scan runs once per data version),
-- and one finished row per data version and engine
CREATE UNIQUE INDEX pattern_scan_results_version ON edge_bff.pattern_scan_results (timeframe, profile, data_version, engine);
-- the page's open and Screen read the newest done row of a timeframe and profile
CREATE INDEX pattern_scan_results_newest ON edge_bff.pattern_scan_results (timeframe, profile, published_at DESC, result_id DESC)
    WHERE state = 'done';

COMMENT ON TABLE edge_bff.pattern_scan_results IS 'EDGE Pattern Scan results (EXEC-CHART-PATTERNS CP56; verification/pattern_scan/CONTRACT.md section 4): the pattern-worker''s finished scans per timeframe and profile (the newest two kept) and the hourly scan''s claims; the publication''s, never a person''s.';
COMMENT ON COLUMN edge_bff.pattern_scan_results.data_version IS 'sha256("<tf>|<price file sha256>|<intraday-{tf} file sha256 or empty>") first 32 hex, over the publication''s xsection index; equal to the newest = the result is of the newest data.';
COMMENT ON COLUMN edge_bff.pattern_scan_results.result IS 'gzip of the worker''s one-timeframe result JSON (profile, engine, published_at, timeframes, patterns).';

-- The port (CONTRACT.md section 5): one row per stored scan. event: the event as it is sent (without its id, the row's):
-- the scan's identity and where its result is stored, the previous scan it was compared with, and the patterns new since
-- it. Sent to PATTERN_SCAN_EVENT_URL when configured (delivered_at, attempts, next_attempt_at, last_error); kept 90 days
-- (edge-bff's hourly housekeeping). An event outlives its result row (two are kept), so there is no foreign key.
CREATE TABLE edge_bff.pattern_scan_events (
    event_id bigserial PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    result_id bigint NOT NULL,
    previous_result_id bigint,
    timeframe text NOT NULL CHECK (timeframe IN ('1D', '4h', '1h')),
    profile text NOT NULL CHECK (profile IN ('strict', 'loose')),
    data_version text NOT NULL CHECK (data_version ~ '^[0-9a-f]{32}$'),
    as_of text NOT NULL,
    published_at timestamptz NOT NULL,
    source text NOT NULL CHECK (source IN ('hourly', 'screen')),
    site text NOT NULL CHECK (site IN ('beta', 'live')),
    new_count integer NOT NULL CHECK (new_count >= 0),
    event jsonb NOT NULL CHECK (jsonb_typeof(event) = 'object')
        CONSTRAINT pattern_scan_events_size CHECK (octet_length(event::text) <= 4194304),
    delivered_at timestamptz,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at timestamptz,
    last_error text CHECK (char_length(last_error) <= 200)
);
-- a consumer reads the events in order after the last it read; the sender takes the next one due; the housekeeping by age
CREATE INDEX pattern_scan_events_due ON edge_bff.pattern_scan_events (event_id) WHERE delivered_at IS NULL;
CREATE INDEX pattern_scan_events_age ON edge_bff.pattern_scan_events (created_at);

COMMENT ON TABLE edge_bff.pattern_scan_events IS 'EDGE Pattern Scan port (EXEC-CHART-PATTERNS CP57): one event per stored scan with the patterns new since the previous scan of its timeframe and profile; read by a consumer, sent signed when PATTERN_SCAN_EVENT_URL is set; kept 90 days.';
COMMENT ON COLUMN edge_bff.pattern_scan_events.event IS 'The event as sent (CONTRACT.md section 5): schema_version, kind, scan (identity and where its result is stored), previous, new (newly forming, newly confirmed), new_count, truncated.';

-- What edge-bff (apps/edge-bff/app/pattern_scan.py, app/store.py purge_pattern_scan_events) does to them and no more.
REVOKE ALL ON edge_bff.pattern_scan_results, edge_bff.pattern_scan_events FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON edge_bff.pattern_scan_results, edge_bff.pattern_scan_events TO edge_bff_runtime;
GRANT USAGE ON SEQUENCE edge_bff.pattern_scan_results_result_id_seq, edge_bff.pattern_scan_events_event_id_seq TO edge_bff_runtime;
DO $verify$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['edge_bff.pattern_scan_results', 'edge_bff.pattern_scan_events'] LOOP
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

-- Rollback (a new forward migration with this body; it deletes every stored result and every port event):
-- BEGIN;
-- DROP TABLE edge_bff.pattern_scan_events;
-- DROP TABLE edge_bff.pattern_scan_results;
-- COMMIT;
