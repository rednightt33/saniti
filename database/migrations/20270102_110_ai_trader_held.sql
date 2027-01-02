-- A strategy that passes EDGE's figures and is not launched says who holds it and why (the user 2027-01-02: "AI menahan, tapi harus ada 2 hitungan ... harus di-remark bahwa strategi ini di hold oleh AI atau tidak").
--   strategy.held_by       'ai': its AI holds it, and says why; 'owner': the owner stopped it. None: nobody said (a version from before, one that does not pass, or one that is launched).
--   strategy.held_because  the reason in one sentence, for the owner to read beside what it would have made (ai_trader.signal: what was passed as not_launched is followed to its end).
-- The four the owner stopped on 2026-12-31 (migration 20261231_110) are marked where they are still not launched. Where there are none, as in an empty database, nothing is marked.
-- Applied before ai-gateway and ai-trader-engine of this change; those of before run on it. Rollback: at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
ALTER TABLE ai_trader.strategy
    ADD COLUMN held_by text CHECK (held_by IN ('ai', 'owner')),
    ADD COLUMN held_because text CHECK (length(held_because) BETWEEN 1 AND 400),
    ADD CONSTRAINT strategy_held_is_not_launched CHECK (held_by IS NULL OR NOT launched);
COMMENT ON COLUMN ai_trader.strategy.held_by IS 'Who keeps a rule that passes EDGE''s figures from being launched: ai or owner. None: nobody said, or nothing is held.';
COMMENT ON COLUMN ai_trader.strategy.held_because IS 'Why, in one sentence of who holds it.';
UPDATE ai_trader.strategy SET held_by = 'owner', held_because = 'Stopped by you on 31 Dec 2026.'
 WHERE strategy_id IN (SELECT strategy_id FROM (SELECT DISTINCT ON (trader, name) strategy_id, launched, status FROM ai_trader.strategy
    WHERE (trader::text, name) IN (('claude-10', 'short_bayar_tembus'), ('claude-9', 'short_spot_terjebak'), ('claude-9', 'low_palsu_1h_btc'), ('claude-9', 'long_btc_ramai_short')) ORDER BY trader, name, version DESC) s WHERE NOT launched AND status = 'active');
DO $verify$ BEGIN
    IF NOT has_column_privilege('ai_trader_runtime', 'ai_trader.strategy', 'held_by', 'INSERT') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.strategy', 'held_because', 'INSERT')
       OR NOT has_column_privilege('ai_trader_engine', 'ai_trader.strategy', 'held_by', 'SELECT') OR has_column_privilege('ai_trader_runtime', 'ai_trader.strategy', 'held_by', 'UPDATE') THEN RAISE EXCEPTION 'the rights are not as meant'; END IF;
END $verify$;
COMMIT;
-- Rollback: ALTER TABLE ai_trader.strategy DROP CONSTRAINT strategy_held_is_not_launched, DROP COLUMN held_by, DROP COLUMN held_because;
