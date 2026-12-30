-- EXEC-AI-TRADER, after 20261229_150 and once the engine and the gateway that go in by themselves run: the limits that are none any more leave the table (the user 2026-12-29: "Hanya syart ini ya").
--
--   ai_trader.account   - max_open, day_loss_pct, calls_per_hour, must_be_tested
--   ai_trader.decision  trade_id of a close or an adjust that the gateway of before wrote between the two migrations
--
-- - Operational schema: no catalog row. Refuses a second run, forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'ai_trader.decision'::regclass AND attname = 'by_edge') THEN RAISE EXCEPTION 'a signal does not go in by itself yet: apply 20261229_150 first'; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'ai_trader.account'::regclass AND attname = 'max_open' AND NOT attisdropped) THEN RAISE EXCEPTION 'the old limits are gone already: this migration ran'; END IF;
END $preflight$;
ALTER TABLE ai_trader.account DROP COLUMN max_open, DROP COLUMN day_loss_pct, DROP COLUMN calls_per_hour, DROP COLUMN must_be_tested;
UPDATE ai_trader.decision d SET trade_id = t.trade_id FROM ai_trader.trade t WHERE d.trade_id IS NULL AND d.action IN ('close', 'adjust') AND t.trader = d.trader AND t.ticker = d.ticker AND t.decision_id < d.decision_id
    AND NOT EXISTS (SELECT 1 FROM ai_trader.trade n WHERE n.trader = t.trader AND n.ticker = t.ticker AND n.decision_id < d.decision_id AND n.decision_id > t.decision_id);
COMMIT;

-- Rollback (a new forward migration with this body), before that of 20261229_150:
-- BEGIN;
-- ALTER TABLE ai_trader.account ADD COLUMN max_open integer NOT NULL DEFAULT 8 CHECK (max_open BETWEEN 1 AND 20), ADD COLUMN day_loss_pct double precision NOT NULL DEFAULT 5 CHECK (day_loss_pct BETWEEN 0.5 AND 50),
--     ADD COLUMN calls_per_hour integer NOT NULL DEFAULT 5 CHECK (calls_per_hour BETWEEN 1 AND 20), ADD COLUMN must_be_tested boolean NOT NULL DEFAULT false;
-- COMMIT;
