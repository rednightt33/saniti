-- EXEC-STRATEGY-ENGINE, the findings the user handed in on 2026-12-31 (ERRORS M1910, M1911, M1913): three more reasons why paper does not take a signal, each stored and told by its own name.
--   coin_held   its AI trader keeps one trade a coin (`one_at_a_time` 'coin' of the rule), and another strategy of it has one open there
--   taken_back  the candles were corrected before the entry and no longer give the signal
--   no_price    nobody traded the coin for a whole candle of the rule after the signal (ten minutes for Merah)
-- Expand only: the edge-bff before it writes none of them. Refuses a second run.
-- Rollback (a new forward migration), after an edge-bff that writes none of them runs: UPDATE edge_bff.strategy_trades SET skipped_for = 'late' WHERE skipped_for IN ('coin_held', 'taken_back', 'no_price'); then the check as 20261227_120 has it.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.strategy_trades') IS NULL THEN RAISE EXCEPTION 'apply 20261227_120 first'; END IF;
    IF pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conrelid = 'edge_bff.strategy_trades'::regclass AND conname = 'strategy_trades_skipped_for_check')) LIKE '%coin_held%' THEN
        RAISE EXCEPTION 'the reasons are there: this migration ran already';
    END IF;
END $preflight$;
ALTER TABLE edge_bff.strategy_trades DROP CONSTRAINT strategy_trades_skipped_for_check;
ALTER TABLE edge_bff.strategy_trades ADD CONSTRAINT strategy_trades_skipped_for_check
    CHECK (skipped_for IN ('signals_only', 'stop_too_far', 'already_open', 'coin_held', 'max_open', 'day_loss', 'paused', 'late', 'not_watched', 'taken_back', 'no_price'));
COMMIT;
