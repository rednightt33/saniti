-- EXEC-STRATEGY-ENGINE UD1170 (the user 2027-01-01: "ini akanmenjadi strategi yang akan di tambahkan di bagian setups", "perubahan mesin agar 10nya masuk"): the Setups table holds strategies of the owner's own research beside those of the
-- AI traders. Their id is rp_ and a number, `remark` is what the page writes beside them. The rows themselves come by scripts/strategy/ai_strategy.sh from scripts/strategy/rules, counted by EDGE, once the asset-indicator-worker and the
-- edge-bff that know them run.
-- Expand only: the edge-bff before it writes and reads ai_ rows as it did. Refuses a second run. No row changes.
-- Rollback (a new forward migration), after the rp_ rows are off the table and their trades over: DELETE them (edge_bff_runtime may not), then the check of 20261231_150 again and DROP COLUMN remark.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.strategy_added') IS NULL THEN RAISE EXCEPTION 'apply 20261231_150 first'; END IF;
    IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'edge_bff.strategy_added'::regclass AND attname = 'remark' AND NOT attisdropped) THEN RAISE EXCEPTION 'edge_bff.strategy_added has a remark: this migration ran already'; END IF;
END $preflight$;
ALTER TABLE edge_bff.strategy_added DROP CONSTRAINT strategy_added_setup_check;
ALTER TABLE edge_bff.strategy_added ADD CONSTRAINT strategy_added_setup_check CHECK (setup ~ '^(ai|rp)_[0-9]{1,12}$');
ALTER TABLE edge_bff.strategy_added ADD COLUMN remark text CONSTRAINT strategy_added_remark_check CHECK (length(remark) BETWEEN 1 AND 60);
COMMENT ON TABLE edge_bff.strategy_added IS 'Strategies the owner put on the Setups table (EXEC-STRATEGY-ENGINE UD1120, UD1170): of the AI traders (ai_) and of the owner''s own research (rp_, from scripts/strategy/rules). A row is one version as it was when chosen; what its AI writes later does not change it.';
COMMENT ON COLUMN edge_bff.strategy_added.setup IS 'Its id on the page and in strategy_trades: ai_ and the strategy_id of the version, or rp_ and the number of its file.';
COMMENT ON COLUMN edge_bff.strategy_added.remark IS 'What the page writes beside a strategy of the owner''s own research, such as since when it is judged; null for one of an AI trader.';
COMMIT;
