-- EXEC-AI-TRADER stage 1 (the user 2026-12-28: "Ok", to the four steps that put the indicator sheet in dev): the asset-indicator-worker (apps/asset-indicator-worker)
-- reads terminal-api with a service account of its own, as strategy-worker (20261227_110), alert-worker (20261217_012) and screener-table (20261226_011) do.
-- - One service row, asset-indicator-worker@terminal.local: active, expiring 2100-01-01, with no usable password (the all-zero scrypt verifier, which no
--   password derives; terminal-api also refuses a service account at sign-in). terminal-api maps its variable TERMINAL_SERVICE_KEY_ASSET_INDICATOR_WORKER to
--   this row (apps/terminal-api/app/config.py service_variable, service_email); the worker's TERMINAL_PROXY_KEY references that variable.
-- - What the key reads is terminal-api code, not this row: GET /manifest and /reference and POST /bundle, as any service account (a coin's candles and its
--   contract's files); not /xsection (XSECTION_SERVICES) nor a page family's files (PAGE_FILE_SERVICES).
-- - No terminal.quota_override row: the account is held to the service ceilings of 20261028_100. The worker asks the manifest of each of its coins once per
--   INDICATOR_REFRESH_SECONDS (300 s) and their files only when a new publication is named: about 200 files a day for 11 coins.
-- Operational schema terminal: no Table/Column_Catalog row and no schema change (DATABASE_SCHEMA.md unchanged). Expand-only: one row added; applied
-- again it changes nothing and verifies again. Rollback block at the end (comment).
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
    IF EXISTS (SELECT 1 FROM terminal.subscriber WHERE email = 'asset-indicator-worker@terminal.local' AND kind <> 'service') THEN
        RAISE EXCEPTION 'a subscriber that is not a service uses asset-indicator-worker@terminal.local: reconcile before applying';
    END IF;
END $preflight$;

INSERT INTO terminal.subscriber (email, display_name, password_hash, expires_at, kind) VALUES
    ('asset-indicator-worker@terminal.local', 'Asset indicator worker (service account)',
     'scrypt$' || repeat('0', 32) || '$' || repeat('0', 64), '2100-01-01T00:00:00Z', 'service')
ON CONFLICT (email) DO NOTHING;

DO $verify$
BEGIN
    IF (SELECT count(*) FROM terminal.subscriber WHERE email = 'asset-indicator-worker@terminal.local'
        AND kind = 'service') <> 1 THEN
        RAISE EXCEPTION 'the service account asset-indicator-worker@terminal.local is not present as kind service';
    END IF;
    -- terminal-api reads it (Store.account) and counts its grants (Store.meter) through its existing grants
    IF NOT (has_table_privilege('terminal_runtime', 'terminal.subscriber', 'SELECT')
            AND has_table_privilege('terminal_runtime', 'terminal.usage_hour', 'INSERT')
            AND has_table_privilege('terminal_runtime', 'terminal.usage_hour', 'UPDATE')) THEN
        RAISE EXCEPTION 'terminal_runtime cannot read terminal.subscriber or count in terminal.usage_hour';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the asset-indicator-worker no longer presents its key and
-- TERMINAL_SERVICE_KEY_ASSET_INDICATOR_WORKER is removed from terminal-api:
-- BEGIN;
-- DELETE FROM terminal.subscriber WHERE email = 'asset-indicator-worker@terminal.local' AND kind = 'service';
--     -- cascades its audit rows, hourly counters and overrides
-- COMMIT;
