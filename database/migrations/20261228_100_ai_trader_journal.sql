-- EXEC-AI-TRADER stage 2 (the user 2026-12-28: "buat ai gateway di branch"): what the AI traders remember. Each call of an AI is a new session that knows nothing: its strategies,
-- the ideas it tested, its decisions and its notes are here, and the ai-gateway (apps/ai-gateway) is the only door to them.
--
--   ai_trader.experiment         an idea, written down before any past data is handed out for it (the gateway gives a file of history only for an experiment that is open)
--   ai_trader.experiment_result  how it ended, once
--   ai_trader.strategy           every version of every strategy; the newest version of a name is the one in force ('active' or 'retired')
--   ai_trader.decision           what the AI decided and why, with the price the gateway read itself, never the AI's. Nothing is traded on it: that is stage 3 (ai-trader-engine)
--   ai_trader.note               its journal
--   ai_trader.call               every use of the door: who, what, how long, how much was read
--
-- - Written once: the runtime role may SELECT and INSERT, never UPDATE or DELETE, so an AI cannot improve its own history. Which trader a row belongs to comes from its key.
-- - Operational schema: no Table/Column_Catalog row (DATABASE_SCHEMA.md unchanged). No market data beyond the price a decision was made at. No key is kept here.
-- - Expand only; refuses a second run; forward-only, rollback block at the end. The login is made by scripts/provision_ai_gateway_login.py.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regnamespace('ai_trader') IS NOT NULL OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_trader_runtime') THEN
        RAISE EXCEPTION 'the schema ai_trader or the role ai_trader_runtime exists: this migration ran already';
    END IF;
END $preflight$;

CREATE ROLE ai_trader_runtime NOLOGIN;
CREATE SCHEMA ai_trader;
REVOKE ALL ON SCHEMA ai_trader FROM PUBLIC;
CREATE DOMAIN ai_trader.trader_name AS text CHECK (VALUE ~ '^[a-z0-9][a-z0-9-]{0,30}$');
CREATE DOMAIN ai_trader.ticker AS text CHECK (VALUE ~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$');

CREATE TABLE ai_trader.experiment (
    experiment_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    hypothesis text NOT NULL CHECK (length(hypothesis) BETWEEN 20 AND 2000),
    rules text NOT NULL CHECK (length(rules) BETWEEN 20 AND 4000),
    tickers ai_trader.ticker[] NOT NULL CHECK (cardinality(tickers) BETWEEN 1 AND 50),
    timeframe text NOT NULL CHECK (length(timeframe) <= 8),
    indicators text[] NOT NULL CHECK (cardinality(indicators) <= 12),
    UNIQUE (trader, experiment_id)
);
COMMENT ON TABLE ai_trader.experiment IS 'An idea of an AI trader, written down before past data was handed out for it. Written once.';

CREATE TABLE ai_trader.experiment_result (
    experiment_id bigint PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verdict text NOT NULL CHECK (verdict IN ('supported', 'rejected', 'unclear')),
    trades integer NOT NULL CHECK (trades >= 0),
    win_rate_pct double precision CHECK (win_rate_pct BETWEEN 0 AND 100),
    average_net_pct double precision CHECK (average_net_pct BETWEEN -100 AND 1000),
    note text NOT NULL CHECK (length(note) BETWEEN 20 AND 4000),
    FOREIGN KEY (trader, experiment_id) REFERENCES ai_trader.experiment (trader, experiment_id)
);
COMMENT ON COLUMN ai_trader.experiment_result.average_net_pct IS 'Percent of the price per trade after fees and slippage, as the AI counted it: its own figure, not checked by EDGE.';

CREATE TABLE ai_trader.strategy (
    strategy_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    name text NOT NULL CHECK (name ~ '^[a-z][a-z0-9_]{2,39}$'),
    version integer NOT NULL CHECK (version >= 1),
    status text NOT NULL CHECK (status IN ('active', 'retired')),
    rules text NOT NULL CHECK (length(rules) BETWEEN 20 AND 6000),
    reason text NOT NULL CHECK (length(reason) BETWEEN 20 AND 2000),
    experiments bigint[] NOT NULL DEFAULT '{}' CHECK (cardinality(experiments) <= 20),
    UNIQUE (trader, name, version),
    UNIQUE (trader, strategy_id)
);
COMMENT ON TABLE ai_trader.strategy IS 'Every version of every strategy of an AI trader. The newest version of a name is in force; a change is a new version with its reason. Written once.';

CREATE TABLE ai_trader.decision (
    decision_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    action text NOT NULL CHECK (action IN ('open', 'close', 'adjust', 'wait')),
    ticker ai_trader.ticker,
    side text CHECK (side IN ('long', 'short')),
    strategy_id bigint,
    -- read by the gateway at the moment of the decision
    price double precision CHECK (price > 0),
    candle_closed_at timestamptz,
    stop double precision CHECK (stop > 0),
    target double precision CHECK (target > 0),
    risk_pct double precision CHECK (risk_pct > 0 AND risk_pct <= 100),
    reasons text NOT NULL CHECK (length(reasons) BETWEEN 20 AND 4000),
    wake jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(wake) = 'array') CONSTRAINT decision_wake_size CHECK (octet_length(wake::text) <= 10000),
    next_check_minutes integer CHECK (next_check_minutes BETWEEN 5 AND 10080),
    FOREIGN KEY (trader, strategy_id) REFERENCES ai_trader.strategy (trader, strategy_id),
    CONSTRAINT decision_names_its_coin CHECK (action = 'wait' OR ticker IS NOT NULL AND price IS NOT NULL AND candle_closed_at IS NOT NULL),
    CONSTRAINT decision_open_is_whole CHECK (action <> 'open' OR side IS NOT NULL AND strategy_id IS NOT NULL AND stop IS NOT NULL AND risk_pct IS NOT NULL),
    CONSTRAINT decision_open_stop_side CHECK (action <> 'open' OR (side = 'long') = (stop < price)),
    CONSTRAINT decision_open_target_side CHECK (action <> 'open' OR target IS NULL OR (side = 'long') = (target > price))
);
CREATE INDEX decision_newest ON ai_trader.decision (trader, decision_id DESC);

CREATE TABLE ai_trader.note (
    note_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    kind text NOT NULL CHECK (kind IN ('lesson', 'observation', 'plan')),
    ticker ai_trader.ticker,
    text text NOT NULL CHECK (length(text) BETWEEN 5 AND 4000)
);
CREATE INDEX note_newest ON ai_trader.note (trader, note_id DESC);

CREATE TABLE ai_trader.call (
    call_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    name text NOT NULL CHECK (length(name) <= 64),
    asked jsonb NOT NULL CHECK (octet_length(asked::text) <= 4000),
    ok boolean NOT NULL,
    refused text CHECK (length(refused) <= 500),
    ms integer NOT NULL CHECK (ms >= 0),
    characters integer NOT NULL CHECK (characters >= 0)
);
CREATE INDEX call_newest ON ai_trader.call (trader, created_at DESC);
COMMENT ON TABLE ai_trader.call IS 'Every use of the ai-gateway: which tool or file, whether it was refused and why, its time and the size of the answer (what an AI reads costs its quota).';

GRANT USAGE ON SCHEMA ai_trader TO ai_trader_runtime;
GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA ai_trader TO ai_trader_runtime;

DO $verify$
DECLARE wrong text;
BEGIN
    SELECT string_agg(c.relname, ', ') INTO wrong FROM pg_class c WHERE c.relnamespace = 'ai_trader'::regnamespace AND c.relkind = 'r'
       AND (NOT has_table_privilege('ai_trader_runtime', c.oid, 'SELECT') OR NOT has_table_privilege('ai_trader_runtime', c.oid, 'INSERT') OR has_table_privilege('ai_trader_runtime', c.oid, 'UPDATE,DELETE,TRUNCATE'));
    IF wrong IS NOT NULL THEN RAISE EXCEPTION 'ai_trader_runtime has the wrong rights on: %', wrong; END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway is off; it drops the AI's whole memory, so it is exported first:
-- BEGIN;
-- DROP SCHEMA ai_trader CASCADE;
-- DROP OWNED BY ai_trader_runtime; DROP ROLE ai_trader_runtime;   -- the login ai_gateway_login is dropped before it
-- COMMIT;
