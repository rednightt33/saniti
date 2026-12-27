-- EDGE AI Screener, each person's own search history (EXEC-SCREENER-SIMPLE UD938; the user 2026-12-27: "minta juga deh untuk
-- setiap user, ini kan si admin, dibuat search history-nya juga", "Bangun riwayatnya", "Opsi 3 oke").
--
--   edge_bff.ai_screener_history   one row per conversation of an owner: its questions in order, each with what it was read as (the
--                                  conditions a screen asks, or the one stock), how many stocks were found and up to three of their
--                                  codes. No list of stocks, no figure and no cost is kept. An old search is shown by screening its
--                                  conditions again on the newest table, without the model.
--
-- Kept 90 days after its last question, 500 conversations an owner at most; a removed one is out of sight at once, can be put back
-- for an hour (removed_at) and is then deleted: both go at the next question anyone asks (app/ai_screener_history.py). Expand-only:
-- one new table in the operational schema edge_bff, used by edge_bff_runtime only; no existing table, role or grant changes, no
-- market data is stored. Refuses a second run. Forward-only; rollback block at the end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'edge_bff') OR
       NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edge_bff_runtime') THEN
        RAISE EXCEPTION 'edge_bff schema/role is missing: apply 20261008_002 first';
    END IF;
    IF to_regclass('edge_bff.ai_screener_history') IS NOT NULL THEN
        RAISE EXCEPTION 'edge_bff.ai_screener_history exists: this migration ran already, reconcile before applying';
    END IF;
END $preflight$;

CREATE TABLE edge_bff.ai_screener_history (
    history_id text PRIMARY KEY CHECK (history_id ~ '^ais_[0-9a-f]{32}$'),
    owner_key text NOT NULL,
    turns jsonb NOT NULL CHECK (jsonb_typeof(turns) = 'array')
        CONSTRAINT ai_screener_history_size CHECK (octet_length(turns::text) <= 200000),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    asked_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    removed_at timestamptz
);
-- The list: one owner's conversations, the last asked first. What is past its time: by its last question, and the removed ones.
CREATE INDEX ai_screener_history_owner_asked ON edge_bff.ai_screener_history (owner_key, asked_at DESC);
CREATE INDEX ai_screener_history_asked ON edge_bff.ai_screener_history (asked_at);
CREATE INDEX ai_screener_history_removed ON edge_bff.ai_screener_history (removed_at) WHERE removed_at IS NOT NULL;

COMMENT ON TABLE edge_bff.ai_screener_history IS 'UD938: the AI Screener''s search history per owner, one row per conversation; questions and the conditions they were read as, never a list of stocks or a figure. Kept 90 days after the last question.';
COMMENT ON COLUMN edge_bff.ai_screener_history.turns IS 'The questions in order: {q, at, kind screen|days|stock, language, ask? (the request screener-table checked), stock?, n? (stocks found then), top? (up to three codes)}.';
COMMENT ON COLUMN edge_bff.ai_screener_history.asked_at IS 'When its last question was asked: the order of the list, and what the 90 days count from.';
COMMENT ON COLUMN edge_bff.ai_screener_history.removed_at IS 'When its owner removed it: no longer listed; put back within an hour, deleted after it.';

-- edge-bff lists, adds, extends, removes and deletes the rows of an owner, and no more.
REVOKE ALL ON edge_bff.ai_screener_history FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON edge_bff.ai_screener_history TO edge_bff_runtime;
DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) p(v)
               WHERE NOT has_table_privilege('edge_bff_runtime', 'edge_bff.ai_screener_history', p.v)) THEN
        RAISE EXCEPTION 'edge_bff_runtime lacks a privilege on edge_bff.ai_screener_history';
    END IF;
END $verify$;
COMMIT;

-- Rollback (deletes every history kept):
--   DROP TABLE edge_bff.ai_screener_history;
