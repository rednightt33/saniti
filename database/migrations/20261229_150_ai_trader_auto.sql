-- EXEC-AI-TRADER, a signal goes in by itself (the user 2026-12-29: "Ini berarti auto ya", the limits "Hanya syart ini ya", then "go"): the engine opens the trade the moment the entry rule of a strategy comes true, the AI is called after
-- it. What was a limit and is not on the user's list is none any more.
--
--   ai_trader.account          risk at most 3 % a trade, each trade at least 1x and all together at most 25x the balance, 30 calls a day; a trade is closed after 48 hours
--   ai_trader.strategy         + launched: its AI agreed, and the engine goes in by it (the user: "strategi itu harus AI yang menentukan boleh diluncurkan atau tidak. Tapi once strategi AI sudah setuju ... otomatis applied"). None is at first
--   ai_trader.ended            an entry of the engine is no answer of the AI: it ends no call and sets no next check
--   ai_trader.trade            several of a coin; hold_hours, when the engine closes it itself (null: never, those of before);  ended_by 'time'; + near_stop_pct, near_target_pct, how near the price comes before its AI is called, with whether it was
--   ai_trader.decision         + by_edge, an entry the engine made for a signal; + trade_id, which of several positions a close or an adjust means; + near_stop_pct, near_target_pct
--   ai_trader.experiment       any number of indicators in a test, not 12: which of them matter most can only be asked of all
--   ai_trader.experiment_coin  verdict by the user's four conditions, counted from the figures (cases.judged); what the AI had said itself stays in `said`
--   ai_trader.experiment_result the same of the test as a whole
--
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Refuses a second run, forward-only; rollback block at the end.
--   The limits that are none any more (positions, a day's loss, calls an hour, only tested) stay in the table until 20261229_151, so that the engine of before goes on following stops until the new one is there.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.signal') IS NULL THEN RAISE EXCEPTION 'the signals are missing: apply 20261229_140 first'; END IF;
    IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'ai_trader.decision'::regclass AND attname = 'by_edge') THEN RAISE EXCEPTION 'a signal goes in by itself already: this migration ran'; END IF;
END $preflight$;

ALTER TABLE ai_trader.account
    DROP CONSTRAINT account_max_leverage_check, ADD CONSTRAINT account_max_leverage_check CHECK (max_leverage BETWEEN 1 AND 100),
    ALTER COLUMN risk_pct SET DEFAULT 3, ALTER COLUMN max_leverage SET DEFAULT 25, ALTER COLUMN calls_per_day SET DEFAULT 30,
    ADD COLUMN least_leverage double precision NOT NULL DEFAULT 1 CHECK (least_leverage BETWEEN 0 AND 100),
    ADD COLUMN hold_hours integer NOT NULL DEFAULT 48 CHECK (hold_hours BETWEEN 1 AND 720);
COMMENT ON COLUMN ai_trader.account.risk_pct IS 'The most a trade may lose at its stop, percent of the balance. It wins over least_leverage where the stop is far.';
COMMENT ON COLUMN ai_trader.account.least_leverage IS 'The least a position is worth, times the balance: a smaller risk is raised to it.';
COMMENT ON COLUMN ai_trader.account.hold_hours IS 'The engine closes a trade after so long, or sooner where its strategy says less.';
UPDATE ai_trader.account SET risk_pct = 3, max_leverage = 25, calls_per_day = 30, updated_at = now();

DROP INDEX ai_trader.trade_one_a_coin;
CREATE INDEX trade_alive ON ai_trader.trade (trader, ticker) WHERE status IN ('entering', 'open');
ALTER TABLE ai_trader.trade
    ADD COLUMN hold_hours integer CHECK (hold_hours BETWEEN 1 AND 720),
    DROP CONSTRAINT trade_ended_by_check, ADD CONSTRAINT trade_ended_by_check CHECK (ended_by IN ('stop', 'target', 'ai', 'gap', 'time'));
COMMENT ON COLUMN ai_trader.trade.hold_hours IS 'The engine closes it so long after its entry. None: a trade from before 2026-12-29 22:00 WIB, which its AI closes.';

ALTER TABLE ai_trader.trade
    ADD COLUMN near_stop_pct double precision CHECK (near_stop_pct BETWEEN 0 AND 50), ADD COLUMN near_target_pct double precision CHECK (near_target_pct BETWEEN 0 AND 50),
    ADD COLUMN near_stop_told boolean NOT NULL DEFAULT false, ADD COLUMN near_target_told boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN ai_trader.trade.near_stop_pct IS 'Its AI is called when the price comes so near to the stop, percent of the price: the AI''s to choose. None or 0: not called. near_stop_told: it was, and the price has not been farther since.';
ALTER TABLE ai_trader.strategy ADD COLUMN launched boolean NOT NULL DEFAULT false, ADD CONSTRAINT strategy_launched CHECK (NOT launched OR status = 'active' AND entry IS NOT NULL);
COMMENT ON COLUMN ai_trader.strategy.launched IS 'Its AI agreed: the engine goes in whenever the entry rule comes true. False: its signals are written down and followed, nothing is traded.';

ALTER TABLE ai_trader.decision
    ADD COLUMN near_stop_pct double precision CHECK (near_stop_pct BETWEEN 0 AND 50), ADD COLUMN near_target_pct double precision CHECK (near_target_pct BETWEEN 0 AND 50),
    ADD CONSTRAINT decision_near CHECK (near_stop_pct IS NULL AND near_target_pct IS NULL OR action IN ('open', 'adjust')),
    ADD COLUMN by_edge boolean NOT NULL DEFAULT false,
    ADD COLUMN trade_id bigint REFERENCES ai_trader.trade,
    ADD CONSTRAINT decision_by_edge CHECK (NOT by_edge OR action = 'open' AND signal_id IS NOT NULL),
    ADD CONSTRAINT decision_of_a_trade CHECK (trade_id IS NULL OR action IN ('close', 'adjust'));
COMMENT ON COLUMN ai_trader.decision.by_edge IS 'The engine made it, for a signal: the entry rule of the strategy was true. False: the AI did.';
COMMENT ON COLUMN ai_trader.decision.trade_id IS 'The trade a close or an adjust is of. None: from before a coin could have several, the one that was open.';
UPDATE ai_trader.decision d SET trade_id = t.trade_id FROM ai_trader.trade t WHERE d.action IN ('close', 'adjust') AND t.trader = d.trader AND t.ticker = d.ticker AND t.decision_id < d.decision_id
    AND NOT EXISTS (SELECT 1 FROM ai_trader.trade n WHERE n.trader = t.trader AND n.ticker = t.ticker AND n.decision_id < d.decision_id AND n.decision_id > t.decision_id);
CREATE OR REPLACE VIEW ai_trader.ended AS
    SELECT trader, created_at, next_check_minutes FROM ai_trader.decision WHERE action <> 'pass' AND NOT by_edge UNION ALL SELECT trader, created_at, next_check_minutes FROM ai_trader.handoff;
-- the engine writes the entry it makes; what an AI wrote it cannot change
GRANT INSERT ON ai_trader.decision TO ai_trader_engine;

ALTER TABLE ai_trader.experiment DROP CONSTRAINT experiment_indicators_check, ADD CONSTRAINT experiment_indicators_check CHECK (cardinality(indicators) <= 500);

-- the user's four conditions: 30 trades, a gain after costs, more than without the signal, a gain without its best 5 %. As app/cases.py `judged` counts them for every test from now on (tests/test_checks.py holds the two together)
CREATE FUNCTION pg_temp.judged(trades integer, net double precision, other double precision, rest double precision) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN trades >= 30 AND net > 0 AND net > other AND rest > 0 THEN 'supported' WHEN trades > 0 AND (net <= 0 OR net <= other) THEN 'rejected' ELSE 'unclear' END $$;
ALTER TABLE ai_trader.experiment_coin ADD COLUMN said text CHECK (said IN ('supported', 'rejected', 'unclear'));
ALTER TABLE ai_trader.experiment_result ADD COLUMN said text CHECK (said IN ('supported', 'rejected', 'unclear'));
COMMENT ON COLUMN ai_trader.experiment_coin.verdict IS 'By the four conditions of the owner, counted from the figures: supported, all of them hold; rejected, it lost or did no better than without the signal; unclear, anything between.';
COMMENT ON COLUMN ai_trader.experiment_coin.said IS 'What its AI had called it, while that was the AI''s to say (until 2026-12-29).';
UPDATE ai_trader.experiment_coin SET said = verdict, verdict = pg_temp.judged(trades, average_net_pct, without_signal_pct, without_best_pct);
UPDATE ai_trader.experiment_result r SET said = r.verdict, verdict = q.verdict FROM (SELECT experiment_id, CASE WHEN bool_or(verdict = 'supported') THEN 'supported'
    WHEN bool_or(made > 0) THEN 'unclear' ELSE 'rejected' END AS verdict FROM (SELECT experiment_id, verdict, sum(trades * average_net_pct) OVER (PARTITION BY experiment_id, rule) AS made FROM ai_trader.experiment_coin) c GROUP BY 1) q
    WHERE q.experiment_id = r.experiment_id;
DROP FUNCTION pg_temp.judged(integer, double precision, double precision, double precision);
CREATE INDEX experiment_coin_passed ON ai_trader.experiment_coin (trader) WHERE verdict = 'supported';

DO $verify$
BEGIN
    IF NOT has_table_privilege('ai_trader_engine', 'ai_trader.decision', 'INSERT') OR has_table_privilege('ai_trader_engine', 'ai_trader.decision', 'UPDATE') OR has_table_privilege('ai_trader_engine', 'ai_trader.decision', 'DELETE')
       OR NOT has_column_privilege('ai_trader_engine', 'ai_trader.trade', 'hold_hours', 'UPDATE') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.decision', 'trade_id', 'INSERT')
       OR has_table_privilege('ai_trader_runtime', 'ai_trader.experiment_coin', 'UPDATE') THEN
        RAISE EXCEPTION 'wrong rights on the new columns';
    END IF;
    IF EXISTS (SELECT 1 FROM ai_trader.decision WHERE action IN ('close', 'adjust') AND trade_id IS NULL AND EXISTS (SELECT 1 FROM ai_trader.trade t WHERE t.trader = decision.trader AND t.ticker = decision.ticker AND t.decision_id < decision.decision_id)) THEN
        RAISE EXCEPTION 'a close or an adjust found no trade';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before are stopped and while no coin has two positions of one AI; entries the engine made stay as the AI's:
-- BEGIN;
-- UPDATE ai_trader.experiment_coin SET verdict = coalesce(said, verdict); UPDATE ai_trader.experiment_result SET verdict = coalesce(said, verdict);
-- DROP INDEX ai_trader.experiment_coin_passed; ALTER TABLE ai_trader.experiment_coin DROP COLUMN said; ALTER TABLE ai_trader.experiment_result DROP COLUMN said;
-- CREATE OR REPLACE VIEW ai_trader.ended AS SELECT trader, created_at, next_check_minutes FROM ai_trader.decision WHERE action <> 'pass' UNION ALL SELECT trader, created_at, next_check_minutes FROM ai_trader.handoff;
-- REVOKE INSERT ON ai_trader.decision FROM ai_trader_engine; ALTER TABLE ai_trader.decision DROP COLUMN by_edge, DROP COLUMN trade_id, DROP COLUMN near_stop_pct, DROP COLUMN near_target_pct; ALTER TABLE ai_trader.strategy DROP COLUMN launched;
-- UPDATE ai_trader.trade SET ended_by = 'ai' WHERE ended_by = 'time'; ALTER TABLE ai_trader.trade DROP COLUMN near_stop_pct, DROP COLUMN near_target_pct, DROP COLUMN near_stop_told, DROP COLUMN near_target_told, DROP COLUMN hold_hours, DROP CONSTRAINT trade_ended_by_check, ADD CONSTRAINT trade_ended_by_check CHECK (ended_by IN ('stop', 'target', 'ai', 'gap'));
-- DROP INDEX ai_trader.trade_alive; CREATE UNIQUE INDEX trade_one_a_coin ON ai_trader.trade (trader, ticker) WHERE status IN ('entering', 'open');
-- UPDATE ai_trader.account SET risk_pct = 1, max_leverage = 5, calls_per_day = 24;
-- ALTER TABLE ai_trader.account DROP COLUMN least_leverage, DROP COLUMN hold_hours, ALTER COLUMN risk_pct SET DEFAULT 1, ALTER COLUMN max_leverage SET DEFAULT 5, ALTER COLUMN calls_per_day SET DEFAULT 24;
-- ALTER TABLE ai_trader.account DROP CONSTRAINT account_max_leverage_check, ADD CONSTRAINT account_max_leverage_check CHECK (max_leverage BETWEEN 1 AND 20);
-- COMMIT;
