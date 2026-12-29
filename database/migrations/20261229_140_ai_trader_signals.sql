-- EXEC-AI-TRADER, the pilot (the user 2026-12-29: "Signal ini harus didokumentasikan dengan baik", then "both a"): the entry rule of a strategy is kept as conditions EDGE judges itself, every time it comes true is a
-- signal that is written down, taken or passed over, and followed to its end.
--
--   ai_trader.strategy   + entry: {side, timeframe, coins, conditions, setup, stop_atr, target_atr}, what the rules say as asset-indicator-worker reads it (src/alarm.ts); its alarm is made from it
--   ai_trader.alarm      + setup, what had to be true on an earlier candle; + strategy_id, where the alarm is the entry rule of a strategy; 8 conditions (it was 6)
--   ai_trader.signal     one row for each coin and close a rule came true at, or an AI took or named a chance itself: what was true, every indicator as it stood, what the AI did with it and why, and how it ended by the rule
--   ai_trader.decision   + 'pass', a chance left with its reason; + signal_id, the signal it answers; + the distances of stop and target, which the engine lays from the price it goes in at
--   ai_trader.account    8 positions at once (it was 5): 5 trials (task/common.md) leave room for ideas that passed
--
-- - The signal is the engine's to write; an AI answers with a decision, which it cannot change. No role may delete.
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Expand only, refuses a second run, forward-only; rollback block at the end. The services of before go on writing beside it.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'ai_trader.experiment_coin'::regclass AND attname = 'rule') THEN RAISE EXCEPTION 'the rules of a test have no names: apply 20261229_130 first'; END IF;
    IF to_regclass('ai_trader.signal') IS NOT NULL THEN RAISE EXCEPTION 'the signals are there already: this migration ran'; END IF;
END $preflight$;

ALTER TABLE ai_trader.strategy ADD COLUMN entry jsonb CHECK (jsonb_typeof(entry) = 'object') CONSTRAINT strategy_entry_size CHECK (octet_length(entry::text) <= 12000);
COMMENT ON COLUMN ai_trader.strategy.entry IS 'When it goes in, as EDGE judges it itself: {side, timeframe, coins, conditions, setup, stop_atr, target_atr}. None: only its words say it, and no signal of it is written down.';

ALTER TABLE ai_trader.alarm
    DROP CONSTRAINT alarm_conditions_check,
    ADD CONSTRAINT alarm_conditions_check CHECK (jsonb_typeof(conditions) = 'array' AND jsonb_array_length(conditions) BETWEEN 1 AND 8),
    DROP CONSTRAINT alarm_conditions_size,
    ADD CONSTRAINT alarm_conditions_size CHECK (octet_length(conditions::text) <= 8000),
    -- {conditions, within}: all of them at one candle, on one of the `within` candles before
    ADD COLUMN setup jsonb CHECK (jsonb_typeof(setup) = 'object') CONSTRAINT alarm_setup_size CHECK (octet_length(setup::text) <= 8000),
    ADD COLUMN strategy_id bigint,
    ADD CONSTRAINT alarm_of_its_strategy FOREIGN KEY (trader, strategy_id) REFERENCES ai_trader.strategy (trader, strategy_id);
COMMENT ON COLUMN ai_trader.alarm.strategy_id IS 'The strategy whose entry rule this alarm is: each coin it rings for is a signal. None: what the AI set for itself.';

CREATE TABLE ai_trader.signal (
    signal_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- none: a chance the AI named that belongs to no strategy
    strategy_id bigint,
    -- the ring it was told in; none: the AI saw it itself, or it held the coin already and was not called for it
    ring_id bigint REFERENCES ai_trader.alarm_ring,
    ticker ai_trader.ticker NOT NULL,
    side text NOT NULL CHECK (side IN ('long', 'short')),
    timeframe text NOT NULL CHECK (length(timeframe) <= 8),
    -- the close of the candle it came true at
    at timestamptz NOT NULL,
    -- [{words, met, now, beside}]: every condition of the rule with the figures it was judged on; empty: the AI saw it itself
    checks jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(checks) = 'array') CONSTRAINT signal_checks_size CHECK (octet_length(checks::text) <= 20000),
    -- {frames: {timeframe: {indicator.output: {v, pct}}}, btc: the same of BTC}: read minutes after the close, as an AI saw them then
    figures jsonb CHECK (jsonb_typeof(figures) = 'object') CONSTRAINT signal_figures_size CHECK (octet_length(figures::text) <= 400000),
    figures_at timestamptz,
    -- in the coin's price
    stop_distance double precision CHECK (stop_distance > 0),
    target_distance double precision CHECK (target_distance > 0),
    hold_hours smallint CHECK (hold_hours BETWEEN 1 AND 720),
    -- none: not answered yet
    answer text CHECK (answer IN ('taken', 'passed')),
    why_not text CHECK (length(why_not) <= 20),
    decision_id bigint UNIQUE REFERENCES ai_trader.decision,
    answered_at timestamptz,
    -- by the rule alone, whatever the AI did: in at the open after `at`, out at the stop, the target or when its time is over, costs taken off
    entry double precision,
    exit double precision,
    ended_at timestamptz,
    ended_by text CHECK (ended_by IN ('stop', 'target', 'gap', 'time')),
    result_r double precision,
    best_r double precision,
    worst_r double precision,
    read_to timestamptz,
    FOREIGN KEY (trader, strategy_id) REFERENCES ai_trader.strategy (trader, strategy_id),
    CONSTRAINT signal_passed_says_why CHECK ((why_not IS NOT NULL) = (answer IS NOT DISTINCT FROM 'passed')),
    CONSTRAINT signal_ended_is_whole CHECK (ended_by IS NULL OR entry IS NOT NULL AND exit IS NOT NULL AND ended_at IS NOT NULL AND result_r IS NOT NULL),
    UNIQUE (ring_id, ticker)
);
CREATE INDEX signal_newest ON ai_trader.signal (trader, signal_id DESC);
CREATE INDEX signal_followed ON ai_trader.signal (read_to) WHERE ended_by IS NULL;
COMMENT ON TABLE ai_trader.signal IS 'Every chance of the AI traders, taken or passed over: when it came, what was true, every indicator as it stood, what became of it by the rule. What the pilot learns from.';

ALTER TABLE ai_trader.decision
    DROP CONSTRAINT decision_action_check,
    ADD CONSTRAINT decision_action_check CHECK (action IN ('open', 'close', 'adjust', 'wait', 'pass')),
    ADD COLUMN signal_id bigint REFERENCES ai_trader.signal,
    ADD COLUMN why_not text CHECK (length(why_not) <= 20),
    ADD COLUMN timeframe text CHECK (length(timeframe) <= 8),
    -- stop and target that far from the price it goes in at; none: at the price that is given
    ADD COLUMN stop_distance double precision CHECK (stop_distance > 0),
    ADD COLUMN target_distance double precision CHECK (target_distance > 0),
    ADD CONSTRAINT decision_passed_says_why CHECK ((why_not IS NOT NULL) = (action = 'pass')),
    ADD CONSTRAINT decision_pass_is_whole CHECK (action <> 'pass' OR side IS NOT NULL AND timeframe IS NOT NULL);
CREATE INDEX decision_of_signal ON ai_trader.decision (signal_id) WHERE signal_id IS NOT NULL;
COMMENT ON COLUMN ai_trader.decision.signal_id IS 'The signal this decision answers. None: the AI saw the chance itself; the engine then writes the signal.';

-- a chance passed over does not end a call
CREATE OR REPLACE VIEW ai_trader.ended AS
    SELECT trader, created_at, next_check_minutes FROM ai_trader.decision WHERE action <> 'pass' UNION ALL SELECT trader, created_at, next_check_minutes FROM ai_trader.handoff;

ALTER TABLE ai_trader.account ALTER COLUMN max_open SET DEFAULT 8;
UPDATE ai_trader.account SET max_open = 8 WHERE max_open = 5;

GRANT SELECT ON ai_trader.signal TO ai_trader_runtime;
GRANT SELECT, INSERT, UPDATE ON ai_trader.signal TO ai_trader_engine;

DO $verify$
DECLARE wrong text;
BEGIN
    SELECT string_agg(r || ' ' || p, ', ') INTO wrong FROM unnest(ARRAY['ai_trader_engine', 'ai_trader_runtime']) r, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
     WHERE has_table_privilege(r, 'ai_trader.signal', p) <> (p = 'SELECT' OR p IN ('INSERT', 'UPDATE') AND r = 'ai_trader_engine');
    IF wrong IS NOT NULL THEN RAISE EXCEPTION 'wrong rights: %', wrong; END IF;
    IF NOT has_column_privilege('ai_trader_runtime', 'ai_trader.strategy', 'entry', 'INSERT') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.alarm', 'strategy_id', 'INSERT')
       OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.decision', 'signal_id', 'INSERT') OR has_table_privilege('ai_trader_runtime', 'ai_trader.decision', 'UPDATE')
       OR NOT has_table_privilege('ai_trader_engine', 'ai_trader.ended', 'SELECT') THEN
        RAISE EXCEPTION 'wrong rights on the new columns';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before are back; the signals and the passes go:
-- BEGIN;
-- CREATE OR REPLACE VIEW ai_trader.ended AS SELECT trader, created_at, next_check_minutes FROM ai_trader.decision UNION ALL SELECT trader, created_at, next_check_minutes FROM ai_trader.handoff;
-- ALTER TABLE ai_trader.decision DROP COLUMN signal_id; UPDATE ai_trader.signal SET decision_id = NULL; DELETE FROM ai_trader.handled h USING ai_trader.decision d WHERE d.decision_id = h.decision_id AND d.action = 'pass'; DELETE FROM ai_trader.decision WHERE action = 'pass';
-- DROP TABLE ai_trader.signal; ALTER TABLE ai_trader.decision DROP COLUMN why_not, DROP COLUMN timeframe, DROP COLUMN stop_distance, DROP COLUMN target_distance;
-- ALTER TABLE ai_trader.decision DROP CONSTRAINT decision_action_check, ADD CONSTRAINT decision_action_check CHECK (action IN ('open', 'close', 'adjust', 'wait'));
-- ALTER TABLE ai_trader.alarm DROP COLUMN setup, DROP COLUMN strategy_id; ALTER TABLE ai_trader.strategy DROP COLUMN entry;
-- ALTER TABLE ai_trader.account ALTER COLUMN max_open SET DEFAULT 5; UPDATE ai_trader.account SET max_open = 5 WHERE max_open = 8;
-- COMMIT;
