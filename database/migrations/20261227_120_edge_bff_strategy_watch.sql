-- EDGE, EXEC-STRATEGY-ENGINE (the check of 2026-12-27, findings P2, P4, P9): what the Strategy Monitor keeps so that it says the truth later.
--
--   strategy_engine.setups      since when each setup, in its version, is watched on the ticker: {"merah_a:1": UTC seconds}. A signal of a candle that closed
--                               before belongs to no paper trade and is not listed; '{}': the ticker is no longer watched
--   strategy_trades.leverage    the size over the paper balance at the entry: the balance can change later
--   strategy_trades.skipped_for one more reason, `not_watched`: the setup or the ticker was taken off between the signal and its entry
--
-- Expand only: the edge-bff before it reads and writes none of it. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.strategy_engine') IS NULL OR to_regclass('edge_bff.strategy_trades') IS NULL THEN
        RAISE EXCEPTION 'the Strategy Monitor tables are missing: apply 20261227_100 first';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'edge_bff' AND table_name = 'strategy_engine' AND column_name = 'setups') THEN
        RAISE EXCEPTION 'strategy_engine.setups exists: this migration ran already';
    END IF;
END $preflight$;

ALTER TABLE edge_bff.strategy_engine ADD COLUMN setups jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(setups) = 'object');
COMMENT ON COLUMN edge_bff.strategy_engine.setups IS 'Since when each setup:version is watched on this ticker (UTC seconds); empty: the ticker is no longer watched.';
-- the four setups the engine has watched since its first start, all in version 1
UPDATE edge_bff.strategy_engine e SET setups = (SELECT jsonb_object_agg(s || ':1', extract(epoch FROM e.started_at)::bigint) FROM unnest(ARRAY['merah_a', 'merah_c', 'merah_d', 'merah_e']) s);

ALTER TABLE edge_bff.strategy_trades ADD COLUMN leverage double precision CHECK (leverage > 0);
COMMENT ON COLUMN edge_bff.strategy_trades.leverage IS 'The size over the paper balance when the trade was entered.';
ALTER TABLE edge_bff.strategy_trades DROP CONSTRAINT strategy_trades_skipped_for_check;
ALTER TABLE edge_bff.strategy_trades ADD CONSTRAINT strategy_trades_skipped_for_check CHECK (skipped_for IN ('signals_only', 'stop_too_far', 'already_open', 'max_open', 'day_loss', 'paused', 'late', 'not_watched'));

DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM edge_bff.strategy_engine WHERE setups = '{}') THEN
        RAISE EXCEPTION 'verify: a watched ticker has no start for its setups';
    END IF;
    IF NOT (has_column_privilege('edge_bff_runtime', 'edge_bff.strategy_engine', 'setups', 'UPDATE') AND has_column_privilege('edge_bff_runtime', 'edge_bff.strategy_trades', 'leverage', 'UPDATE')) THEN
        RAISE EXCEPTION 'verify: edge_bff_runtime cannot write the new columns';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), after an edge-bff that writes neither runs:
-- BEGIN;
-- UPDATE edge_bff.strategy_trades SET skipped_for = 'late' WHERE skipped_for = 'not_watched';
-- ALTER TABLE edge_bff.strategy_trades DROP CONSTRAINT strategy_trades_skipped_for_check;
-- ALTER TABLE edge_bff.strategy_trades ADD CONSTRAINT strategy_trades_skipped_for_check CHECK (skipped_for IN ('signals_only', 'stop_too_far', 'already_open', 'max_open', 'day_loss', 'paused', 'late'));
-- ALTER TABLE edge_bff.strategy_trades DROP COLUMN leverage;
-- ALTER TABLE edge_bff.strategy_engine DROP COLUMN setups;
-- COMMIT;
