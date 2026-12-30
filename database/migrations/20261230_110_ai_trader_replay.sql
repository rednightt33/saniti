-- EXEC-AI-TRADER, the statistics of a strategy counted by EDGE beside those its AI counted (the user 2026-12-30: "Gas" to the recap: the AI's own count is the main one, both run side by side for some days, and a count
-- that fails holds up no trade).
--
--   ai_trader.replay     what the entry rule of one version of a strategy would have made on every candle EDGE has, coin by coin: written by the engine (app/engine/replay.py), read by the page and by its AI.
--                        Nothing that opens, follows or closes a trade reads it.
--
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Refuses a second run, forward-only; rollback block at the end.
--   Adds what the services of before do not read, so they run on it.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.talk') IS NULL THEN RAISE EXCEPTION 'apply 20261230_100 first'; END IF;
    IF to_regclass('ai_trader.replay') IS NOT NULL THEN RAISE EXCEPTION 'the replays are there already: this migration ran'; END IF;
END $preflight$;

CREATE TABLE ai_trader.replay (
    strategy_id bigint PRIMARY KEY REFERENCES ai_trader.strategy,
    tried_at timestamptz NOT NULL,
    counted_at timestamptz,
    figures jsonb CHECK (jsonb_typeof(figures) = 'object'),
    wrong text CHECK (length(wrong) BETWEEN 1 AND 1000),
    CHECK ((counted_at IS NULL) = (figures IS NULL)),
    CHECK (figures IS NOT NULL OR wrong IS NOT NULL)
);
COMMENT ON TABLE ai_trader.replay IS 'What the entry rule of a version of a strategy would have made on every candle EDGE has, as EDGE counts it. For the owner and the AI to read: no trade waits for it.';
COMMENT ON COLUMN ai_trader.replay.tried_at IS 'When EDGE last tried to count it.';
COMMENT ON COLUMN ai_trader.replay.counted_at IS 'When the figures were counted; none: it never could be.';
COMMENT ON COLUMN ai_trader.replay.figures IS 'app/replayed.py: all its coins together and each by itself, over all dates and over those of the test of its AI.';
COMMENT ON COLUMN ai_trader.replay.wrong IS 'Why the last try did not count it, or not every coin of it.';
GRANT SELECT, INSERT, UPDATE ON ai_trader.replay TO ai_trader_engine;
GRANT SELECT ON ai_trader.replay TO ai_trader_runtime;

DO $verify$
BEGIN
    IF has_table_privilege('ai_trader_runtime', 'ai_trader.replay', 'INSERT') OR has_table_privilege('ai_trader_runtime', 'ai_trader.replay', 'UPDATE') OR has_table_privilege('ai_trader_engine', 'ai_trader.replay', 'DELETE') THEN
        RAISE EXCEPTION 'wrong rights on the replays';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before run again:
-- BEGIN;
-- DROP TABLE ai_trader.replay;
-- COMMIT;
