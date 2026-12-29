-- EXEC-AI-TRADER (the user 2026-12-29: "Kita pakai semua populasi saja", then "OK B"): a test keeps what each of its rules made, over all of its data, and a close says whether the strategy asked for it.
--
--   ai_trader.experiment_coin     + rule, the name of the rule the figures are of, part of the key: one test may hold several, and a strategy stands on one of them; + without_best_pct
--   ai_trader.strategy            + experiment_rules, the rule it uses in each of its experiments
--   ai_trader.decision, trade     + by_rule: a close the rules of the strategy asked for, or one outside them
--
-- - first_half_pct and second_half_pct stay with what they hold and are asked for no more: a test on one coin has 28 trades in the middle, half of that says nothing.
-- - Results from before have the rule '': they were of one of the rules, and which one stands in words only.
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Expand only, refuses a second run, forward-only; rollback block at the end. The services of before go on writing beside it.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.ring_after') IS NULL THEN RAISE EXCEPTION 'the lessons are missing: apply 20261229_120 first'; END IF;
    IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'ai_trader.experiment_coin'::regclass AND attname = 'rule') THEN RAISE EXCEPTION 'the rules have names already: this migration ran'; END IF;
END $preflight$;

ALTER TABLE ai_trader.experiment_coin
    ADD COLUMN rule text NOT NULL DEFAULT '' CHECK (length(rule) <= 40),
    ADD COLUMN without_best_pct double precision CHECK (without_best_pct BETWEEN -100 AND 1000),
    DROP CONSTRAINT experiment_coin_pkey,
    ADD CONSTRAINT experiment_coin_pkey PRIMARY KEY (experiment_id, rule, ticker);
COMMENT ON COLUMN ai_trader.experiment_coin.rule IS 'The rule of the test these figures are of, by the name its AI gave it. Empty: from before 2026-12-29 17:00 WIB, one of its rules and not said which.';
COMMENT ON COLUMN ai_trader.experiment_coin.without_best_pct IS 'The average a trade without the best 5% of them, at least one left out.';
COMMENT ON COLUMN ai_trader.experiment_coin.first_half_pct IS 'Not asked for since 2026-12-29: a test is judged over all of its data.';
COMMENT ON COLUMN ai_trader.experiment_coin.second_half_pct IS 'Not asked for since 2026-12-29: a test is judged over all of its data.';

ALTER TABLE ai_trader.strategy
    ADD COLUMN experiment_rules text[] NOT NULL DEFAULT '{}' CHECK (cardinality(experiment_rules) IN (0, cardinality(experiments)));
COMMENT ON COLUMN ai_trader.strategy.experiment_rules IS 'The rule this version uses in each of its experiments, in their order (experiment_coin.rule). Empty: saved before rules had names.';

ALTER TABLE ai_trader.decision
    ADD COLUMN by_rule boolean,
    ADD CONSTRAINT decision_by_rule CHECK (by_rule IS NULL OR action = 'close');
COMMENT ON COLUMN ai_trader.decision.by_rule IS 'A close: true, a rule of the strategy said to get out; false, it is outside them. As its AI said.';
ALTER TABLE ai_trader.trade ADD COLUMN by_rule boolean;
COMMENT ON COLUMN ai_trader.trade.by_rule IS 'by_rule of the decision that closed it. A trade its stop or target ended has it only when a close was on its way.';

DO $verify$
BEGIN
    IF NOT has_table_privilege('ai_trader_runtime', 'ai_trader.experiment_coin', 'INSERT') OR has_table_privilege('ai_trader_runtime', 'ai_trader.experiment_coin', 'UPDATE')
       OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.strategy', 'experiment_rules', 'INSERT') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.decision', 'by_rule', 'INSERT')
       OR NOT has_column_privilege('ai_trader_engine', 'ai_trader.trade', 'by_rule', 'UPDATE') OR has_column_privilege('ai_trader_runtime', 'ai_trader.trade', 'by_rule', 'UPDATE') THEN
        RAISE EXCEPTION 'wrong rights';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before are back; of a test with several rules only one is kept:
-- BEGIN;
-- DELETE FROM ai_trader.experiment_coin a USING ai_trader.experiment_coin b WHERE a.experiment_id = b.experiment_id AND a.ticker = b.ticker AND a.rule > b.rule;
-- ALTER TABLE ai_trader.experiment_coin DROP CONSTRAINT experiment_coin_pkey, ADD CONSTRAINT experiment_coin_pkey PRIMARY KEY (experiment_id, ticker), DROP COLUMN rule, DROP COLUMN without_best_pct;
-- ALTER TABLE ai_trader.strategy DROP COLUMN experiment_rules; ALTER TABLE ai_trader.decision DROP COLUMN by_rule; ALTER TABLE ai_trader.trade DROP COLUMN by_rule;
-- COMMIT;
