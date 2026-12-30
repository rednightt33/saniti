-- EXEC-AI-TRADER, the owner talks with an AI on the page (the user 2026-12-30: "E2 ok", then "Ok" to the mock-up and its four points: it waits 60 minutes for the next word, 4,000 characters a message, a button on the
-- board, and in a talk an AI may do all it may do otherwise). A talk is worked on by the session that is the AI's one session at a time (20261229_170).
--
--   ai_trader.talk     one talk
--   ai_trader.said     what was said in it, by the owner or the AI. The engine writes the owner's words, the gateway those of the AI; read_at: when a session was given the owner's
--   run.waits_at       when a session that has answered was last heard waiting for the owner's next word; none while it works
--
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Refuses a second run, forward-only; rollback block at the end.
--   Adds what the services of before do not read, so they run on it.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.added') IS NULL THEN RAISE EXCEPTION 'a call cannot be added to yet: apply 20261229_170 first'; END IF;
    IF to_regclass('ai_trader.talk') IS NOT NULL THEN RAISE EXCEPTION 'talks are there already: this migration ran'; END IF;
END $preflight$;

CREATE TABLE ai_trader.talk (
    talk_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader text NOT NULL REFERENCES ai_trader.account,
    began_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120)
);
CREATE INDEX talk_trader ON ai_trader.talk (trader, talk_id DESC);
CREATE TABLE ai_trader.said (
    said_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    talk_id bigint NOT NULL REFERENCES ai_trader.talk,
    at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    by text NOT NULL CHECK (by IN ('owner', 'ai')),
    words text NOT NULL CHECK (length(words) BETWEEN 1 AND 8000),
    run_id bigint REFERENCES ai_trader.run,
    read_at timestamptz,
    did jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(did) = 'array'),
    about jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(about) = 'array'),
    CHECK (by = 'owner' OR run_id IS NOT NULL)
);
CREATE INDEX said_talk ON ai_trader.said (talk_id, said_id);
CREATE INDEX said_unread ON ai_trader.said (talk_id) WHERE by = 'owner' AND read_at IS NULL;
ALTER TABLE ai_trader.run ADD COLUMN waits_at timestamptz;
COMMENT ON TABLE ai_trader.talk IS 'A talk of the owner with one AI trader, on the page.';
COMMENT ON TABLE ai_trader.said IS 'What was said in a talk.';
COMMENT ON COLUMN ai_trader.said.run_id IS 'The call whose session was given the owner''s words, or said these.';
COMMENT ON COLUMN ai_trader.said.read_at IS 'When a session was given the owner''s words; none: not yet.';
COMMENT ON COLUMN ai_trader.said.did IS 'Of an answer: the tools used since the words before it, [name, what it was asked for].';
COMMENT ON COLUMN ai_trader.said.about IS 'Of an answer: the strategies, tests and trades it speaks of or made, {kind, id}.';
COMMENT ON COLUMN ai_trader.run.waits_at IS 'When its session was last heard waiting for the owner''s next word; none while it works.';
GRANT SELECT, INSERT ON ai_trader.talk TO ai_trader_engine;
GRANT SELECT, INSERT, UPDATE (run_id, read_at) ON ai_trader.said TO ai_trader_engine;
GRANT SELECT ON ai_trader.talk TO ai_trader_runtime;
GRANT SELECT, INSERT, UPDATE (run_id, read_at) ON ai_trader.said TO ai_trader_runtime;
GRANT UPDATE (waits_at) ON ai_trader.run TO ai_trader_runtime;

DO $verify$
BEGIN
    IF has_table_privilege('ai_trader_runtime', 'ai_trader.talk', 'INSERT') OR has_column_privilege('ai_trader_runtime', 'ai_trader.said', 'words', 'UPDATE') OR has_table_privilege('ai_trader_runtime', 'ai_trader.said', 'DELETE')
       OR has_column_privilege('ai_trader_runtime', 'ai_trader.run', 'state', 'UPDATE') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.run', 'waits_at', 'UPDATE') OR has_column_privilege('ai_trader_engine', 'ai_trader.said', 'words', 'UPDATE') THEN
        RAISE EXCEPTION 'wrong rights on the talks';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before run again:
-- BEGIN;
-- ALTER TABLE ai_trader.run DROP COLUMN waits_at;
-- DROP TABLE ai_trader.said, ai_trader.talk;
-- COMMIT;
