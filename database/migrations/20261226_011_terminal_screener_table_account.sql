-- EXEC-SCREENER-SIMPLE stage 3 (the user 2026-12-26: "Mulai sambungkan data"): the screener-table service (apps/screener-table) reads
-- terminal-api with a service account of its own, as the other workers do (EXEC-MU-RUNTIME T1, 20261028_100; EXEC-BROKER-PNL UD132, 20261206_100).
-- - One service row, screener-table@terminal.local: active, expiring 2100-01-01, with no usable password (the all-zero scrypt verifier, which no
--   password derives; terminal-api also refuses a service account at sign-in). terminal-api maps its variable TERMINAL_SERVICE_KEY_SCREENER_TABLE to
--   this row (apps/terminal-api/app/config.py service_variable, service_email); the service's TERMINAL_PROXY_KEY references that variable.
-- - What the key reads is terminal-api code, not this row: GET /state, POST /xsection (XSECTION_SERVICES), the reference files and the Radar page
--   family's files (PAGE_FILE_SERVICES 'radar': radar-meta and the newest board); no other page family and no page query (app/main.py).
-- - No terminal.quota_override row: the account is held to the service ceilings of 20261028_100 (20000 grants, 100000 files, 100000 MB per clock
--   hour). A round reads at most price, actions, mcap, tradeflow, three intraday files and 121 broker days once (about 130 files, 72 MB,
--   apps/screener-table/README.md "Measured"), and only the files that changed after that; /state every 60 s is not counted.
-- Operational schema terminal: no Table/Column_Catalog row and no schema change (as 20261206_100). Expand-only: one row added, no role, login, grant,
-- column or existing row changes, so the terminal-api build before this change runs on it unchanged. Idempotent (ON CONFLICT DO NOTHING; a value the
-- administrator changed is kept). Rollback block at the end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('terminal.subscriber') IS NULL OR to_regclass('terminal.usage_hour') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'terminal.subscriber'::regclass
                      AND conname = 'subscriber_kind_check') THEN
        RAISE EXCEPTION 'terminal.subscriber.kind or terminal.usage_hour is missing: apply 20261025_100 and 20261028_100 first';
    END IF;
    IF (SELECT count(*) FROM terminal.quota WHERE value > 0 AND name IN
        ('service_grants_per_hour', 'service_files_per_hour', 'service_megabytes_per_hour')) <> 3 THEN
        RAISE EXCEPTION 'a service ceiling is missing from terminal.quota: apply 20261028_100 first';
    END IF;
    -- a person (or an owner row) already holding the service's address would be booked as that service: reconcile first
    IF EXISTS (SELECT 1 FROM terminal.subscriber WHERE email = 'screener-table@terminal.local' AND kind <> 'service') THEN
        RAISE EXCEPTION 'a subscriber that is not a service uses screener-table@terminal.local: reconcile before applying';
    END IF;
END $preflight$;

INSERT INTO terminal.subscriber (email, display_name, password_hash, expires_at, kind) VALUES
    ('screener-table@terminal.local', 'Screener table (service account)',
     'scrypt$' || repeat('0', 32) || '$' || repeat('0', 64), '2100-01-01T00:00:00Z', 'service')
ON CONFLICT (email) DO NOTHING;

DO $verify$
BEGIN
    IF (SELECT count(*) FROM terminal.subscriber WHERE email = 'screener-table@terminal.local'
        AND kind = 'service') <> 1 THEN
        RAISE EXCEPTION 'the service account screener-table@terminal.local is not present as kind service';
    END IF;
    -- terminal-api reads it (Store.account) and counts its grants (Store.meter) through its existing grants
    IF NOT (has_table_privilege('terminal_runtime', 'terminal.subscriber', 'SELECT')
            AND has_table_privilege('terminal_runtime', 'terminal.usage_hour', 'INSERT')
            AND has_table_privilege('terminal_runtime', 'terminal.usage_hour', 'UPDATE')) THEN
        RAISE EXCEPTION 'terminal_runtime cannot read terminal.subscriber or count in terminal.usage_hour';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the screener-table no longer presents its key and
-- TERMINAL_SERVICE_KEY_SCREENER_TABLE is removed from terminal-api:
-- BEGIN;
-- DELETE FROM terminal.subscriber WHERE email = 'screener-table@terminal.local' AND kind = 'service';
--     -- cascades its audit rows, hourly counters and overrides
-- COMMIT;
