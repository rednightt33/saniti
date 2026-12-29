-- EXEC-AI-TRADER, five AI traders (the user 2026-12-28: "tidak perlu setiap pemanggilan AI menghasilkan keputusan [...] informasi apa yang ada yang akan di-hand off ke sesi selanjutnya", "satu AI maksimal
-- mengambil 5 posisi sekaligus", "harus pakai technical indicator sebagai konfirmasi", "mungkin dia bisa gambar atau [...] export Excel", then "go, mulai bangun kelima AI sekarang"): what one call leaves for the next.
--
--   ai_trader.handoff                what an AI writes at the end of a call, whether it traded or not; the next call begins with the newest
--   ai_trader.file                   what it wants to keep beside that: a picture, a table, a script. The engine drops the oldest where an AI holds more than its room
--   ai_trader.ended                  what ends a call: a handoff, or a decision (a session that decided and broke off answered its call as well)
--   ai_trader.decision.confirmed_by  the technical indicators an entry stands on, with the readings the gateway took itself
--   ai_trader.account.must_confirm   whether an entry has to name them: every AI but claude-1, which the user left free ("Claude 1 bebas")
--   ai_trader.account.max_open       5 positions at once (it was 3); rest_minutes 120 (it was 240): the call at the latest where a handoff names no time
--
-- - Written once: the gateway's role adds handoffs and files and changes none. No role may delete; the oldest files go through a function of the engine's (ai_trader.make_room).
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Expand only, refuses a second run, forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.alarm') IS NULL THEN
        RAISE EXCEPTION 'the alarms'' tables are missing: apply 20261228_120 first';
    END IF;
    IF to_regclass('ai_trader.handoff') IS NOT NULL THEN
        RAISE EXCEPTION 'ai_trader.handoff exists: this migration ran already';
    END IF;
END $preflight$;

ALTER TABLE ai_trader.account ALTER COLUMN max_open SET DEFAULT 5, ALTER COLUMN rest_minutes SET DEFAULT 120, ADD COLUMN must_confirm boolean NOT NULL DEFAULT true;
UPDATE ai_trader.account SET max_open = 5, rest_minutes = 120, must_confirm = trader <> 'claude-1';
COMMENT ON COLUMN ai_trader.account.must_confirm IS 'An entry names at least one technical indicator that confirms it (ai_trader.decision.confirmed_by); the gateway refuses it otherwise.';

ALTER TABLE ai_trader.decision ADD COLUMN confirmed_by jsonb CONSTRAINT decision_confirmed_by CHECK (jsonb_typeof(confirmed_by) = 'array' AND jsonb_array_length(confirmed_by) BETWEEN 1 AND 6 AND octet_length(confirmed_by::text) <= 4000);
COMMENT ON COLUMN ai_trader.decision.confirmed_by IS '[{ticker, timeframe, indicator, output, v, pct}]: the technical indicators the entry stands on, read by the gateway at that moment.';

CREATE TABLE ai_trader.handoff (
    handoff_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- why it was called and what it saw, with the figures
    saw text NOT NULL CHECK (length(saw) BETWEEN 20 AND 4000),
    -- of each open position: does its reason still hold, and what would end it
    positions text CHECK (length(positions) BETWEEN 5 AND 2500),
    waiting_for text CHECK (length(waiting_for) BETWEEN 5 AND 2000),
    ruled_out text CHECK (length(ruled_out) BETWEEN 5 AND 2000),
    -- [{ticker, timeframe, indicator, output, v, pct}]: the readings that matter to it, taken by the gateway; the next call sees them beside those of then
    watch jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(watch) = 'array') CONSTRAINT handoff_watch_size CHECK (jsonb_array_length(watch) <= 12 AND octet_length(watch::text) <= 6000),
    next_check_minutes integer CHECK (next_check_minutes BETWEEN 5 AND 10080)
);
CREATE INDEX handoff_newest ON ai_trader.handoff (trader, handoff_id DESC);
COMMENT ON TABLE ai_trader.handoff IS 'What a call of an AI trader leaves for the next one, a session that knows nothing of it. Written once.';

CREATE TABLE ai_trader.file (
    file_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    name text NOT NULL CHECK (name ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$'),
    about text NOT NULL CHECK (length(about) BETWEEN 5 AND 300),
    body bytea NOT NULL CHECK (octet_length(body) BETWEEN 1 AND 2097152),
    size integer GENERATED ALWAYS AS (octet_length(body)) STORED
);
CREATE INDEX file_newest ON ai_trader.file (trader, file_id DESC) INCLUDE (size);
COMMENT ON TABLE ai_trader.file IS 'What an AI trader keeps for its own next calls: a picture, a table, a script. Only its own calls are given it; the engine drops the oldest above its room.';

CREATE VIEW ai_trader.ended AS
    SELECT trader, created_at, next_check_minutes FROM ai_trader.decision UNION ALL SELECT trader, created_at, next_check_minutes FROM ai_trader.handoff;
COMMENT ON VIEW ai_trader.ended IS 'What ends a call of an AI trader, and when it wants the next one at the latest.';

-- no role of the AI traders may delete: this one deed is a function of its own
CREATE FUNCTION ai_trader.make_room(who text, room bigint) RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    WITH gone AS (DELETE FROM ai_trader.file WHERE file_id IN (SELECT file_id FROM (SELECT file_id, sum(size) OVER (ORDER BY file_id DESC) AS held FROM ai_trader.file WHERE trader = who) f WHERE held > room) RETURNING 1)
    SELECT count(*)::integer FROM gone
$$;
COMMENT ON FUNCTION ai_trader.make_room IS 'Drops the oldest files of an AI trader until those left take at most `room` bytes; how many went.';

GRANT SELECT, INSERT ON ai_trader.handoff, ai_trader.file TO ai_trader_runtime;
GRANT SELECT ON ai_trader.handoff, ai_trader.ended TO ai_trader_engine;
REVOKE ALL ON FUNCTION ai_trader.make_room(text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ai_trader.make_room(text, bigint) TO ai_trader_engine;

DO $verify$
DECLARE wrong text;
BEGIN
    SELECT string_agg(r || ' ' || t || ' ' || p, ', ') INTO wrong
      FROM unnest(ARRAY['ai_trader_engine', 'ai_trader_runtime']) r, unnest(ARRAY['handoff', 'file', 'ended']) t, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
     WHERE has_table_privilege(r, 'ai_trader.' || t, p) <> CASE
           WHEN r = 'ai_trader_runtime' THEN t <> 'ended' AND p IN ('SELECT', 'INSERT')
           ELSE t <> 'file' AND p = 'SELECT' END;
    IF wrong IS NOT NULL THEN RAISE EXCEPTION 'wrong rights: %', wrong; END IF;
    IF NOT has_function_privilege('ai_trader_engine', 'ai_trader.make_room(text, bigint)', 'EXECUTE') OR has_function_privilege('ai_trader_runtime', 'ai_trader.make_room(text, bigint)', 'EXECUTE') THEN
        RAISE EXCEPTION 'make_room is the engine''s alone';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before are back; the handoffs and the files are lost:
-- BEGIN;
-- DROP FUNCTION ai_trader.make_room(text, bigint); DROP VIEW ai_trader.ended; DROP TABLE ai_trader.file, ai_trader.handoff;
-- ALTER TABLE ai_trader.decision DROP COLUMN confirmed_by;
-- ALTER TABLE ai_trader.account DROP COLUMN must_confirm, ALTER COLUMN max_open SET DEFAULT 3, ALTER COLUMN rest_minutes SET DEFAULT 240;
-- UPDATE ai_trader.account SET max_open = 3, rest_minutes = 240;
-- COMMIT;
