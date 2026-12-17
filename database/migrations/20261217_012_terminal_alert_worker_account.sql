-- EXEC-TERMINAL-ALERTS M1, decision UD340 (the user 2026-12-17: "A"): the alert-worker (apps/alert-worker) reads
-- terminal-api with a service account of its own instead of the EDGE gateway key, as backtest-worker, screener-worker
-- (EXEC-MU-RUNTIME T1, 20261028_100) and broker-pnl-worker (UD132, 20261206_100) do.
-- - One service row, alert-worker@terminal.local: active, expiring 2100-01-01, with no usable password (the all-zero
--   scrypt verifier, which no password derives; terminal-api also refuses a service account at sign-in). terminal-api maps
--   its variable TERMINAL_SERVICE_KEY_ALERT_WORKER to this row (apps/terminal-api/app/config.py service_variable,
--   service_email); the worker's TERMINAL_PROXY_KEY references that variable.
-- - What the key reads is terminal-api code, not this row: POST /bundle (a ticker's published files: prices, intraday,
--   broker rows for a Flow condition) and GET /reference (the broker list), as any service account; not /xsection
--   (XSECTION_SERVICES) nor a page family's files (PAGE_FILE_SERVICES), which the alert worker does not read
--   (apps/alert-worker/src/market.ts).
-- - No terminal.quota_override row: the account is held to the service ceilings of 20261028_100 (service_grants_per_hour
--   20000, service_files_per_hour 100000, service_megabytes_per_hour 100000 per clock hour). The worker asks terminal-api
--   for a (ticker, timeframe) at most once per ALERT_REFRESH_SECONDS (300 s by default: 12 grants an hour per pair, so the
--   grant ceiling holds about 1,600 pairs at once), files cached by hash.
-- Operational schema terminal: no Table/Column_Catalog row (as 20261025_100, 20261028_100, 20261118_100 and 20261206_100;
-- the catalogs cover public data tables, DATABASE_CATALOG.md) and no schema change (DATABASE_SCHEMA.md unchanged).
-- Expand-only: one row added, no role, login, grant, column or existing row changes, so the terminal-api build before this
-- change runs on it unchanged (it refuses the key until TERMINAL_SERVICE_KEY_ALERT_WORKER is set). Idempotent: applied
-- again it changes nothing (ON CONFLICT DO NOTHING; a value the administrator changed, such as active, is kept) and
-- verifies again. Rollback block at the end (comment).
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
    IF EXISTS (SELECT 1 FROM terminal.subscriber WHERE email = 'alert-worker@terminal.local' AND kind <> 'service') THEN
        RAISE EXCEPTION 'a subscriber that is not a service uses alert-worker@terminal.local: reconcile before applying';
    END IF;
END $preflight$;

INSERT INTO terminal.subscriber (email, display_name, password_hash, expires_at, kind) VALUES
    ('alert-worker@terminal.local', 'Alert worker (service account)',
     'scrypt$' || repeat('0', 32) || '$' || repeat('0', 64), '2100-01-01T00:00:00Z', 'service')
ON CONFLICT (email) DO NOTHING;

DO $verify$
BEGIN
    IF (SELECT count(*) FROM terminal.subscriber WHERE email = 'alert-worker@terminal.local'
        AND kind = 'service') <> 1 THEN
        RAISE EXCEPTION 'the service account alert-worker@terminal.local is not present as kind service';
    END IF;
    -- terminal-api reads it (Store.account) and counts its grants (Store.meter) through its existing grants
    IF NOT (has_table_privilege('terminal_runtime', 'terminal.subscriber', 'SELECT')
            AND has_table_privilege('terminal_runtime', 'terminal.usage_hour', 'INSERT')
            AND has_table_privilege('terminal_runtime', 'terminal.usage_hour', 'UPDATE')) THEN
        RAISE EXCEPTION 'terminal_runtime cannot read terminal.subscriber or count in terminal.usage_hour';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the alert-worker no longer presents its key and
-- TERMINAL_SERVICE_KEY_ALERT_WORKER is removed from terminal-api:
-- BEGIN;
-- DELETE FROM terminal.subscriber WHERE email = 'alert-worker@terminal.local' AND kind = 'service';
--     -- cascades its audit rows, hourly counters and overrides
-- COMMIT;
