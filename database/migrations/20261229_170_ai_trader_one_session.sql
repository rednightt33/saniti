-- EXEC-AI-TRADER, one session of an AI at a time (the user 2026-12-30: "Beresin aja di 1 sesi", then "Kerjakan juga: satu sesi per AI"). On 2026-12-30 01:01 WIB the engine called claude-6 for its owner while the session before, which had
-- handed over, still worked with its sub-agents; the second handoff of that one was booked as the answer to the owner.
--
--   ai_trader.added   what came while a call was worked on: an alarm, a trade that ended, the owner's words. The engine writes it instead of opening a second session; the gateway shows it to the session at work and takes no handoff before
--                     it was seen (told_at). What a session never saw goes with the next call
--
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Refuses a second run, forward-only; rollback block at the end.
--   Adds what the services of before do not read, so they run on it.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'ai_trader.decision'::regclass AND attname = 'enter_at') THEN RAISE EXCEPTION 'orders cannot wait yet: apply 20261229_160 first'; END IF;
    IF to_regclass('ai_trader.added') IS NOT NULL THEN RAISE EXCEPTION 'a call can be added to already: this migration ran'; END IF;
END $preflight$;

CREATE TABLE ai_trader.added (
    added_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id bigint NOT NULL REFERENCES ai_trader.run,
    at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    words text NOT NULL CHECK (length(words) BETWEEN 1 AND 4000),
    owner boolean NOT NULL DEFAULT false,
    told_at timestamptz
);
CREATE INDEX added_run ON ai_trader.added (run_id);
COMMENT ON TABLE ai_trader.added IS 'What came for an AI trader while its call was worked on, for the session at work.';
COMMENT ON COLUMN ai_trader.added.owner IS 'The words of its owner.';
COMMENT ON COLUMN ai_trader.added.told_at IS 'When the session at work, or the next call, was given it.';
GRANT SELECT, INSERT, UPDATE (told_at) ON ai_trader.added TO ai_trader_engine;
GRANT SELECT, UPDATE (told_at) ON ai_trader.added TO ai_trader_runtime;

DO $verify$
BEGIN
    IF NOT has_table_privilege('ai_trader_engine', 'ai_trader.added', 'INSERT') OR has_table_privilege('ai_trader_runtime', 'ai_trader.added', 'INSERT') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.added', 'told_at', 'UPDATE')
       OR has_column_privilege('ai_trader_runtime', 'ai_trader.added', 'words', 'UPDATE') OR has_table_privilege('ai_trader_runtime', 'ai_trader.added', 'DELETE') OR has_table_privilege('ai_trader_engine', 'ai_trader.added', 'DELETE') THEN
        RAISE EXCEPTION 'wrong rights on ai_trader.added';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before run again:
-- BEGIN;
-- DROP TABLE ai_trader.added;
-- COMMIT;
