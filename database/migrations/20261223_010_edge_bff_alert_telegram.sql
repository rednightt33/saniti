-- EDGE alerts to Telegram (EXEC-ALERT-TELEGRAM, go user 2026-12-23: "Go, bangun keduanya"; UD514 A, UD515 A;
-- apps/edge-bff/alerts/CONTRACT.md section 9): the Telegram chat an account linked, the one-time codes that link it, and the
-- messages to send. Three new tables in the operational schema edge_bff, used by edge_bff_runtime only
-- (apps/edge-bff/app/telegram_alerts.py). No market data; no existing table, role or grant changes, so the live site on
-- older code is unchanged.
--
--   edge_bff.telegram_links       one chat per account and bot (each site has its own bot), one account per chat and bot.
--                                 status blocked: the person blocked the bot; nothing is sent until they unblock it or link again.
--   edge_bff.telegram_link_codes  the code in the link t.me/<bot>?start=<code>, as its SHA-256; 10 minutes, one use.
--   edge_bff.telegram_outbox      one row per firing (or test) to send, the chat read from the link when it is sent; the rows of
--                                 one account waiting together go as one message (UD515 A). Its own table: the email
--                                 sender claims every row of edge_bff.email_outbox, whatever its purpose.
--
-- Each row goes with its account (ON DELETE CASCADE on edge_bff.users.owner_key).
-- Expand only. Refuses a second run. Forward-only; rollback block at the end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.alert_events') IS NULL OR to_regclass('edge_bff.users') IS NULL THEN
        RAISE EXCEPTION 'edge_bff.alert_events or edge_bff.users is missing: apply 20261116_003 and 20261217_010 first';
    END IF;
    IF to_regclass('edge_bff.telegram_links') IS NOT NULL OR to_regclass('edge_bff.telegram_link_codes') IS NOT NULL
       OR to_regclass('edge_bff.telegram_outbox') IS NOT NULL THEN
        RAISE EXCEPTION 'a telegram table exists: this migration ran already';
    END IF;
END $preflight$;

CREATE TABLE edge_bff.telegram_links (
    owner_key text NOT NULL REFERENCES edge_bff.users(owner_key) ON DELETE CASCADE,
    bot text NOT NULL CHECK (bot ~ '^[0-9]{1,20}$'),
    -- a private chat's id is the person's Telegram id: positive, up to 52 bits
    chat_id bigint NOT NULL CHECK (chat_id > 0),
    name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 130),
    username text CHECK (char_length(username) <= 64),
    status text NOT NULL DEFAULT 'linked' CHECK (status IN ('linked', 'blocked')),
    linked_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (owner_key, bot),
    CONSTRAINT telegram_links_chat UNIQUE (bot, chat_id)
);
COMMENT ON TABLE edge_bff.telegram_links IS 'The Telegram chat an EDGE account linked for its alerts, one per account and bot (EXEC-ALERT-TELEGRAM); deleted when the person disconnects it, sends /stop, or with the account.';
COMMENT ON COLUMN edge_bff.telegram_links.bot IS 'The bot''s Telegram id (the number before ":" in its token), so each site''s bot has its own links.';
COMMENT ON COLUMN edge_bff.telegram_links.name IS 'The person''s first and last name in Telegram, shown beside the link in EDGE.';
COMMENT ON COLUMN edge_bff.telegram_links.status IS 'linked, or blocked (Telegram refused a message because the person blocked the bot, or said so by my_chat_member).';

CREATE TABLE edge_bff.telegram_link_codes (
    code_hash text PRIMARY KEY CHECK (code_hash ~ '^[0-9a-f]{64}$'),
    owner_key text NOT NULL REFERENCES edge_bff.users(owner_key) ON DELETE CASCADE,
    bot text NOT NULL CHECK (bot ~ '^[0-9]{1,20}$'),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    -- one waiting code per account and bot: a new one replaces it
    CONSTRAINT telegram_link_codes_owner UNIQUE (owner_key, bot)
);
COMMENT ON TABLE edge_bff.telegram_link_codes IS 'One-time codes that link a Telegram chat to an EDGE account (SHA-256 of the code; 10 minutes; deleted when used or replaced).';

CREATE TABLE edge_bff.telegram_outbox (
    outbox_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    idempotency_key text NOT NULL UNIQUE CHECK (char_length(idempotency_key) BETWEEN 1 AND 200),
    owner_key text NOT NULL REFERENCES edge_bff.users(owner_key) ON DELETE CASCADE,
    bot text NOT NULL CHECK (bot ~ '^[0-9]{1,20}$'),
    -- the log row it is about (alert_events.firing_id, unique per owner), corrected when the message ends unsent
    firing_id text CHECK (char_length(firing_id) BETWEEN 1 AND 120),
    payload jsonb CHECK (jsonb_typeof(payload) = 'object')
        CONSTRAINT telegram_outbox_payload_size CHECK (octet_length(payload::text) <= 20000),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'expired', 'blocked', 'not_linked')),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lease_token text,
    lease_expires_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    sent_at timestamptz
);
-- the sender's claim every few seconds (the rows still to send), and the account's cascade
CREATE INDEX telegram_outbox_unsent ON edge_bff.telegram_outbox (bot, next_at) WHERE status IN ('pending', 'sending');
CREATE INDEX telegram_outbox_owner ON edge_bff.telegram_outbox (owner_key);
-- the housekeeping deletes by age
CREATE INDEX telegram_outbox_age ON edge_bff.telegram_outbox (created_at);
COMMENT ON TABLE edge_bff.telegram_outbox IS 'EDGE alert messages to Telegram, one row per firing; the rows of one account waiting together go as one message (UD515 A). The payload is emptied once sent; a finished row is deleted after 30 days.';

COMMENT ON COLUMN edge_bff.alert_events.sent IS 'Per channel (toast, browser, email, telegram): sent, no_page, muted_schedule, deferred (held until deliver_at), stopped, email_limit, email_failed, email_suppressed, email_expired, telegram_not_linked, telegram_blocked, telegram_failed, telegram_expired, too_late or plan_ended.';

-- What edge-bff (apps/edge-bff/app/telegram_alerts.py) does to them and no more.
REVOKE ALL ON edge_bff.telegram_links, edge_bff.telegram_link_codes, edge_bff.telegram_outbox FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON edge_bff.telegram_links, edge_bff.telegram_link_codes, edge_bff.telegram_outbox TO edge_bff_runtime;

DO $verify$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['edge_bff.telegram_links', 'edge_bff.telegram_link_codes', 'edge_bff.telegram_outbox'] LOOP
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

-- Rollback (a new forward migration with this body, after edge-bff runs code without the Telegram channel):
-- BEGIN;
-- DROP TABLE edge_bff.telegram_outbox;
-- DROP TABLE edge_bff.telegram_link_codes;
-- DROP TABLE edge_bff.telegram_links;
-- COMMIT;
