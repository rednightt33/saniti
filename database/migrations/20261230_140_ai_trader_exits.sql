-- The ways out of a trade, and why an AI trader is called (the user 2026-12-30: "Oke, jalankan tahap 1 sekarang", "batas trade maks hold 48 jam tolong dihilangkan juga ya, ganti dengan seminggu").
--   account.hold_hours       168 in place of 48: a trade is closed after a week at the latest.
--   strategy, signal         what stood on the longest time of before (none named, or more) says 48 now: its statistics were counted with 48, and a trade runs as its statistics do. Its AI may give it more in a next version.
--   account.must_extreme     a strategy its AI launches, and an entry of its own, names an extreme of a futures or spot figure ("Claude 2-10 wajib paling tidak mengikutsertakan 1 kondisi ekstrim"); Claude 1 is free of it. What is launched already goes on.
--   experiment_coin          + average_win_pct, average_loss_pct: how a test won and lost; + ci_low_pct: the lower end of the 90% confidence interval of a trade's average, the fourth of the owner's figures in place of without_best_pct, which older tests keep.
--   trade.shift_at           the 15-minute close for whose unusual change its AI was called last: at most once in two hours a position.
-- Applied before ai-gateway and ai-trader-engine of this change; those of before run on it.
-- Rollback: at the end.
BEGIN;
UPDATE ai_trader.strategy SET hold_hours = 48 WHERE hold_hours IS NULL OR hold_hours > 48;
UPDATE ai_trader.signal SET hold_hours = 48 WHERE ended_by IS NULL AND (hold_hours IS NULL OR hold_hours > 48);
ALTER TABLE ai_trader.account ALTER COLUMN hold_hours SET DEFAULT 168, ADD COLUMN must_extreme boolean NOT NULL DEFAULT true;
UPDATE ai_trader.account SET hold_hours = 168 WHERE hold_hours = 48;
UPDATE ai_trader.account SET must_extreme = false WHERE trader = 'claude-1';
COMMENT ON COLUMN ai_trader.account.must_extreme IS 'A strategy it launches and an entry of its own name an extreme of a futures or spot figure (apps/ai-gateway app/alarms.py extremes).';
ALTER TABLE ai_trader.experiment_coin
    ADD COLUMN average_win_pct double precision CHECK (average_win_pct BETWEEN 0 AND 1000),
    ADD COLUMN average_loss_pct double precision CHECK (average_loss_pct BETWEEN -100 AND 0),
    ADD COLUMN ci_low_pct double precision CHECK (ci_low_pct BETWEEN -1000 AND 1000);
COMMENT ON COLUMN ai_trader.experiment_coin.ci_low_pct IS 'The lower end of the 90% confidence interval of the average a trade. None: a test from before 2026-12-31, judged by without_best_pct.';
ALTER TABLE ai_trader.trade ADD COLUMN shift_at timestamptz;
COMMENT ON COLUMN ai_trader.trade.shift_at IS 'The 15-minute close for whose unusual change its AI was called last (apps/ai-gateway app/engine/desk.py shifts).';
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM ai_trader.strategy WHERE hold_hours IS NULL OR hold_hours > 48) OR EXISTS (SELECT 1 FROM ai_trader.account WHERE hold_hours <> 168 OR must_extreme = (trader = 'claude-1'))
       OR NOT has_column_privilege('ai_trader_engine', 'ai_trader.trade', 'shift_at', 'UPDATE') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.experiment_coin', 'ci_low_pct', 'INSERT') THEN
        RAISE EXCEPTION 'the week, the extremes or the rights are not as meant';
    END IF;
END $$;
COMMIT;
-- Rollback: ALTER TABLE ai_trader.trade DROP COLUMN shift_at; ALTER TABLE ai_trader.experiment_coin DROP COLUMN average_win_pct, DROP COLUMN average_loss_pct, DROP COLUMN ci_low_pct;
-- ALTER TABLE ai_trader.account DROP COLUMN must_extreme, ALTER COLUMN hold_hours SET DEFAULT 48; UPDATE ai_trader.account SET hold_hours = 48 WHERE hold_hours = 168;
