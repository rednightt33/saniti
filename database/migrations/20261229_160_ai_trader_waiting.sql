-- EXEC-AI-TRADER, an order that waits for its price (the user 2026-12-30: "di ticker yang sama, dia juga buat limit sell di atas", then "Usul kamu sudah oke" and "Oke, ya udah boleh"): an AI names the price it goes in at, and the engine
-- goes in when a 5-minute candle touches it, whether or not the AI is called.
--
--   ai_trader.decision   + enter_at, the price an entry waits for; + enter_until, how long, as its AI said. Neither: it goes in at the next candle, as before. The stop and the target stand on their sides of the price it goes in at, no
--                          longer of the price of the moment: a long that waits below may have its target below the price of now
--   ai_trader.trade      + the same two. Its status stays 'entering' until its price comes; it is no position until then
--
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Refuses a second run, forward-only; rollback block at the end.
--   Adds what the services of before do not read, so they run on it.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'ai_trader.decision'::regclass AND attname = 'by_edge') THEN RAISE EXCEPTION 'a signal does not go in by itself yet: apply 20261229_150 first'; END IF;
    IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'ai_trader.decision'::regclass AND attname = 'enter_at' AND NOT attisdropped) THEN RAISE EXCEPTION 'an order can wait already: this migration ran'; END IF;
END $preflight$;

ALTER TABLE ai_trader.decision
    ADD COLUMN enter_at double precision CHECK (enter_at > 0), ADD COLUMN enter_until timestamptz,
    ADD CONSTRAINT decision_waits CHECK (enter_at IS NULL AND enter_until IS NULL OR enter_at IS NOT NULL AND action = 'open' AND NOT by_edge),
    DROP CONSTRAINT decision_open_stop_side, ADD CONSTRAINT decision_open_stop_side CHECK (action <> 'open' OR (side = 'long') = (stop < coalesce(enter_at, price))),
    DROP CONSTRAINT decision_open_target_side, ADD CONSTRAINT decision_open_target_side CHECK (action <> 'open' OR target IS NULL OR (side = 'long') = (target > coalesce(enter_at, price)));
COMMENT ON COLUMN ai_trader.decision.enter_at IS 'The price an entry waits for. None: it goes in at the open of the next 5-minute candle.';
COMMENT ON COLUMN ai_trader.decision.enter_until IS 'Its AI gave it so long. None: it waits until its AI takes it back.';
ALTER TABLE ai_trader.trade ADD COLUMN enter_at double precision CHECK (enter_at > 0), ADD COLUMN enter_until timestamptz;
COMMENT ON COLUMN ai_trader.trade.enter_at IS 'The price it waits or waited for. While its status is ''entering'' it is an order, no position.';

DO $verify$
BEGIN
    IF NOT has_column_privilege('ai_trader_runtime', 'ai_trader.decision', 'enter_at', 'INSERT') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.decision', 'enter_until', 'INSERT')
       OR NOT has_column_privilege('ai_trader_engine', 'ai_trader.trade', 'enter_at', 'INSERT') OR NOT has_column_privilege('ai_trader_engine', 'ai_trader.decision', 'enter_at', 'SELECT')
       OR has_table_privilege('ai_trader_engine', 'ai_trader.decision', 'UPDATE') OR has_table_privilege('ai_trader_runtime', 'ai_trader.trade', 'INSERT') THEN
        RAISE EXCEPTION 'wrong rights on the new columns';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before run again, and once no order waits:
-- BEGIN;
-- UPDATE ai_trader.trade SET status = 'not_entered', not_entered = 'orders that wait are taken out' WHERE status = 'entering' AND enter_at IS NOT NULL;
-- ALTER TABLE ai_trader.trade DROP COLUMN enter_at, DROP COLUMN enter_until;
-- ALTER TABLE ai_trader.decision DROP CONSTRAINT decision_waits, DROP CONSTRAINT decision_open_stop_side, DROP CONSTRAINT decision_open_target_side;
-- ALTER TABLE ai_trader.decision ADD CONSTRAINT decision_open_stop_side CHECK (action <> 'open' OR (side = 'long') = (stop < price)) NOT VALID,
--     ADD CONSTRAINT decision_open_target_side CHECK (action <> 'open' OR target IS NULL OR (side = 'long') = (target > price)) NOT VALID, DROP COLUMN enter_at, DROP COLUMN enter_until;
-- COMMIT;
