-- A strategy is launched on the coins that meet the least figures of their owner each by itself, no more on all of its coins at once by what they made together (the user 2026-12-31: "hanya coin2 yg lolos empat syarat dr strategi yg di tes,
-- itulah yg eligible untuk di launch, for that coin"). NULL: on every coin of its rule. On the others its signals are written down and followed as those of a strategy that is not launched. Those that run already are filled by
-- verification/ai_trader/launched_on/fill.py, from what EDGE counted of them (Student's t stands in Python).
-- Rollback: ALTER TABLE ai_trader.strategy DROP COLUMN launched_on;
BEGIN;
ALTER TABLE ai_trader.strategy ADD COLUMN launched_on text[], ADD CONSTRAINT strategy_launched_on CHECK (cardinality(launched_on) > 0);
COMMENT ON COLUMN ai_trader.strategy.launched_on IS 'Of a launched strategy: the coins EDGE goes in on; NULL: every coin of its rule. On the others its signals are only written down.';
COMMIT;
