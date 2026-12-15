-- EDGE, EXEC-SYNC-15DES step 5 (the user, 2026-12-15: a registration should tell the admin; "Kirimkan juga ke email saya
-- juga, kita sudah pakai service resend, utilize itu saja"; each registration and a daily summary: "Both - agree alamat
-- admin"; "Ok mulai notifikasi registrasi dan ACCESS_MATRIX di branch"). Until now nothing told the admin of a new
-- account: only a support ticket reached Telegram and the admins' email (20261122_001).
--
-- edge_bff.admin_notices: one row per thing the admins are told about an account (apps/edge-bff/app/notices.py). A kind
-- is a name the code registers (notices.KINDS), not a list here, so a later account event (a plan change, a payment)
-- needs no migration. Two kinds are written now:
--   registration          one account whose email code was accepted (its row names the account; written in the
--                         transaction that activates it, so a notice exists exactly when the account does)
--   registration_digest   the accounts activated on one calendar day (Asia/Jakarta), written once per day by the
--                         instance that runs the housekeeping; none on a day without a registration
-- The admins' emails are queued in the same transaction (edge_bff.email_outbox, purpose 'notice'); the Telegram summary
-- follows the commit through telegram-monitor (source EDGE_Account) and is tried again while telegram_sent_at is NULL.
--
-- What a row holds: no name, address or phone. A registration's row points to the account (the texts are read from
-- edge_bff.users when they are sent) and goes with it (ON DELETE CASCADE); a digest's payload holds a date and counts.
-- notice_key is the row's identity ('registration:<user_id>', 'registration_digest:<date>'): a second write of the same
-- thing, by either site, is a conflict and changes nothing.
--
-- Expand only: one new table; an older edge-bff (the live site's commit) reads none of it. edge_bff_runtime reads, adds
-- and updates a row (its delivery) and deletes old ones (the housekeeping); table-level grants only (R1-41). Refuses a
-- second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regnamespace('edge_bff') IS NULL OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edge_bff_runtime') THEN
        RAISE EXCEPTION 'the schema edge_bff or the role edge_bff_runtime is missing: apply the edge_bff migrations first';
    END IF;
    IF to_regclass('edge_bff.users') IS NULL OR to_regclass('edge_bff.email_outbox') IS NULL THEN
        RAISE EXCEPTION 'edge_bff.users or edge_bff.email_outbox is missing: apply 20261116_003 first';
    END IF;
    IF to_regclass('edge_bff.admin_notices') IS NOT NULL THEN
        RAISE EXCEPTION 'edge_bff.admin_notices exists: this migration ran already';
    END IF;
END $preflight$;

CREATE TABLE edge_bff.admin_notices (
    notice_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind text NOT NULL CONSTRAINT admin_notices_kind CHECK (kind ~ '^[a-z][a-z_]{1,31}$'),
    notice_key text NOT NULL CONSTRAINT admin_notices_key CHECK (notice_key ~ '^[a-z][a-z_]{1,31}:[0-9a-z-]{1,40}$'),
    site text NOT NULL CONSTRAINT admin_notices_site CHECK (site IN ('beta', 'live')),
    user_id bigint REFERENCES edge_bff.users(user_id) ON DELETE CASCADE,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb
        CONSTRAINT admin_notices_payload CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 1024),
    created_at timestamptz NOT NULL DEFAULT now(),
    emails smallint NOT NULL DEFAULT 0 CONSTRAINT admin_notices_emails CHECK (emails >= 0),
    telegram_sent_at timestamptz,
    telegram_attempts smallint NOT NULL DEFAULT 0 CONSTRAINT admin_notices_telegram_attempts CHECK (telegram_attempts >= 0),
    CONSTRAINT admin_notices_key_unique UNIQUE (notice_key),
    CONSTRAINT admin_notices_key_kind CHECK (split_part(notice_key, ':', 1) = kind)
);
-- the summaries not accepted yet, oldest first (the retry turn)
CREATE INDEX admin_notices_undelivered ON edge_bff.admin_notices(notice_id) WHERE telegram_sent_at IS NULL;
-- a row of an account is removed with it (the foreign key's own lookup)
CREATE INDEX admin_notices_user ON edge_bff.admin_notices(user_id) WHERE user_id IS NOT NULL;
COMMENT ON TABLE edge_bff.admin_notices IS
    'EXEC-SYNC-15DES (the user, 2026-12-15): one thing the admins are told about an account, such as a registration or '
    'the day''s registrations (apps/edge-bff/app/notices.py). Emailed to the admins (email_outbox, purpose notice) and '
    'summarised to Telegram (telegram-monitor, source EDGE_Account). Holds no name, address or phone.';
COMMENT ON COLUMN edge_bff.admin_notices.kind IS
    'the kind the code registers (notices.KINDS): registration, registration_digest; a new kind needs no migration';
COMMENT ON COLUMN edge_bff.admin_notices.notice_key IS
    'the row''s identity, <kind>:<subject> (registration:<user_id>, registration_digest:<YYYY-MM-DD>): a repeated write is a conflict';
COMMENT ON COLUMN edge_bff.admin_notices.user_id IS
    'the account a notice is about (NULL for a summary of several); the row goes with the account';
COMMENT ON COLUMN edge_bff.admin_notices.payload IS
    'what a summary counted (a date and counts), at most 1 KiB; never a name, an address, a phone, a password or a token';
COMMENT ON COLUMN edge_bff.admin_notices.emails IS 'how many admin emails were queued with the row (0: no admin account has an address)';
COMMENT ON COLUMN edge_bff.admin_notices.telegram_sent_at IS
    'when telegram-monitor accepted the summary (source EDGE_Account); NULL while not delivered (tried again, at most 5 times within a day)';

REVOKE ALL ON edge_bff.admin_notices FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON edge_bff.admin_notices TO edge_bff_runtime;

DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) AS needed(privilege)
               WHERE NOT has_table_privilege('edge_bff_runtime', 'edge_bff.admin_notices', needed.privilege))
       OR has_table_privilege('edge_bff_runtime', 'edge_bff.admin_notices', 'TRUNCATE, REFERENCES, TRIGGER')
       OR EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'edge_bff.admin_notices'::regclass AND attacl IS NOT NULL) THEN
        RAISE EXCEPTION 'verify: edge_bff_runtime reads, adds, updates and deletes notices and holds no column grant';
    END IF;
    IF (SELECT count(*) FROM edge_bff.admin_notices) <> 0 THEN
        RAISE EXCEPTION 'verify: the new table is empty';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body, once no edge-bff that reads the table runs):
-- BEGIN;
-- DROP TABLE edge_bff.admin_notices;
-- COMMIT;
