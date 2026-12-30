-- EXEC-AI-TRADER stage 3 (the user 2026-12-28: "AI lah yang menentukan tapi maksimal 1 jam = 5 panggilan - resiko 1% per trade, leverage allowed, tidak wajib. Both saja"): the paper account of
-- each AI trader and what the ai-trader-engine (apps/ai-gateway, app/engine) does with its decisions. Paper only: no order leaves EDGE and no key of an exchange is kept.
--
--   ai_trader.account   one row per trader: its paper balance and its limits, and the pause
--   ai_trader.run       every call of the AI: why it was called, and whether it answered with a decision
--   ai_trader.trade     the paper trades, sized and followed by the engine alone
--   ai_trader.handled   what the engine made of each decision, in words the AI reads at its next call
--   ai_trader.engine    where the engine stands per trader: the last decision it handled, the conditions the AI waits for with their newest values, the reasons not told yet
--   ai_trader.equity    the account's value by the hour, with the price of BTC beside it
--
-- - ai_trader_engine (the engine's role) adds and moves these rows on; it reads the journal and changes nothing in it. ai_trader_runtime (the gateway's) reads them, so that the AI sees its
--   account; it writes none of them: an AI cannot set its own limits, fill its own trade or lift the pause.
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Expand only, refuses a second run, forward-only; rollback block at the end. The login: scripts/provision_ai_gateway_login.py.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.decision') IS NULL THEN
        RAISE EXCEPTION 'the journal is missing: apply 20261228_100 first';
    END IF;
    IF to_regclass('ai_trader.trade') IS NOT NULL OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_trader_engine') THEN
        RAISE EXCEPTION 'the engine''s tables or its role exist: this migration ran already';
    END IF;
END $preflight$;

CREATE ROLE ai_trader_engine NOLOGIN;

CREATE TABLE ai_trader.account (
    trader ai_trader.trader_name PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    paused boolean NOT NULL DEFAULT false,
    start_balance double precision NOT NULL DEFAULT 10000 CHECK (start_balance BETWEEN 10 AND 10000000),
    risk_pct double precision NOT NULL DEFAULT 1 CHECK (risk_pct > 0 AND risk_pct <= 5),
    max_open integer NOT NULL DEFAULT 3 CHECK (max_open BETWEEN 1 AND 20),
    day_loss_pct double precision NOT NULL DEFAULT 5 CHECK (day_loss_pct BETWEEN 0.5 AND 50),
    max_leverage double precision NOT NULL DEFAULT 5 CHECK (max_leverage BETWEEN 1 AND 20),
    calls_per_hour integer NOT NULL DEFAULT 5 CHECK (calls_per_hour BETWEEN 1 AND 20),
    -- an AI that says nothing about its next call is called again after this long
    rest_minutes integer NOT NULL DEFAULT 240 CHECK (rest_minutes BETWEEN 5 AND 10080),
    must_be_tested boolean NOT NULL DEFAULT false
);
COMMENT ON COLUMN ai_trader.account.must_be_tested IS 'true: only a strategy that stands on a supported experiment may open a trade. false (the user, 2026-12-28): any saved strategy may, and the trade says which it was.';
COMMENT ON COLUMN ai_trader.account.max_leverage IS 'All open positions together, times the balance. Leverage is allowed, not asked for: it follows from the risk and the distance of the stop.';

CREATE TABLE ai_trader.run (
    run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    called_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reasons jsonb NOT NULL CHECK (jsonb_typeof(reasons) = 'array') CONSTRAINT run_reasons_size CHECK (octet_length(reasons::text) <= 10000),
    -- called: on its way or thinking; answered: a decision came; silent: none came in time; refused: Claude did not take the call
    state text NOT NULL DEFAULT 'called' CHECK (state IN ('called', 'answered', 'silent', 'refused')),
    ended_at timestamptz,
    session_url text CHECK (length(session_url) <= 300),
    error text CHECK (length(error) <= 300)
);
CREATE INDEX run_newest ON ai_trader.run (trader, called_at DESC);

CREATE TABLE ai_trader.trade (
    trade_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    decision_id bigint NOT NULL UNIQUE REFERENCES ai_trader.decision,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ticker ai_trader.ticker NOT NULL,
    side text NOT NULL CHECK (side IN ('long', 'short')),
    strategy_id bigint NOT NULL,
    tested boolean NOT NULL,
    status text NOT NULL CHECK (status IN ('entering', 'open', 'closed', 'not_entered')),
    risk_pct double precision NOT NULL CHECK (risk_pct > 0),
    stop double precision NOT NULL CHECK (stop > 0),
    target double precision CHECK (target > 0),
    first_stop double precision NOT NULL CHECK (first_stop > 0),
    -- the entry: the open of the first 5-minute candle after the decision
    entry_at timestamptz,
    entry double precision CHECK (entry > 0),
    quantity double precision CHECK (quantity > 0),
    risk_usd double precision CHECK (risk_usd > 0),
    leverage double precision CHECK (leverage > 0),
    funding_usd double precision NOT NULL DEFAULT 0,
    price double precision CHECK (price > 0),
    -- the close of the newest candle the trade was followed over
    read_to timestamptz,
    -- the AI asked to close: at the open of the first candle from this moment on
    close_from timestamptz,
    ended_at timestamptz,
    exit double precision CHECK (exit > 0),
    ended_by text CHECK (ended_by IN ('stop', 'target', 'ai', 'gap')),
    fees_usd double precision,
    result_usd double precision,
    result_r double precision,
    FOREIGN KEY (trader, strategy_id) REFERENCES ai_trader.strategy (trader, strategy_id),
    CONSTRAINT trade_open_is_whole CHECK (status NOT IN ('open', 'closed') OR entry_at IS NOT NULL AND entry IS NOT NULL AND quantity IS NOT NULL AND risk_usd IS NOT NULL AND read_to IS NOT NULL),
    CONSTRAINT trade_closed_is_whole CHECK ((status = 'closed') = (ended_at IS NOT NULL AND exit IS NOT NULL AND ended_by IS NOT NULL AND result_usd IS NOT NULL AND result_r IS NOT NULL))
);
-- one position a coin
CREATE UNIQUE INDEX trade_one_a_coin ON ai_trader.trade (trader, ticker) WHERE status IN ('entering', 'open');
CREATE INDEX trade_newest ON ai_trader.trade (trader, trade_id DESC);

CREATE TABLE ai_trader.handled (
    decision_id bigint PRIMARY KEY REFERENCES ai_trader.decision,
    trader ai_trader.trader_name NOT NULL,
    at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    done boolean NOT NULL,
    words text NOT NULL CHECK (length(words) BETWEEN 1 AND 500)
);
COMMENT ON TABLE ai_trader.handled IS 'What the engine made of a decision: done, or not and why.';

CREATE TABLE ai_trader.engine (
    trader ai_trader.trader_name PRIMARY KEY,
    ticked_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    decision_id bigint NOT NULL DEFAULT 0,
    -- [{of the decision's wake condition n: at (the candle its newest value is of), value}]
    waiting jsonb NOT NULL DEFAULT '{}' CONSTRAINT engine_waiting_size CHECK (octet_length(waiting::text) <= 20000),
    pending jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(pending) = 'array') CONSTRAINT engine_pending_size CHECK (octet_length(pending::text) <= 20000),
    hold_until timestamptz,
    trouble text CHECK (length(trouble) <= 300)
);

CREATE TABLE ai_trader.equity (
    trader ai_trader.trader_name NOT NULL,
    at timestamptz NOT NULL,
    value double precision NOT NULL,
    btc double precision CHECK (btc > 0),
    PRIMARY KEY (trader, at)
);

GRANT USAGE ON SCHEMA ai_trader TO ai_trader_engine;
GRANT SELECT ON ALL TABLES IN SCHEMA ai_trader TO ai_trader_engine;
GRANT INSERT, UPDATE ON ai_trader.account, ai_trader.run, ai_trader.trade, ai_trader.engine TO ai_trader_engine;
GRANT INSERT ON ai_trader.handled, ai_trader.equity TO ai_trader_engine;
GRANT SELECT ON ai_trader.account, ai_trader.run, ai_trader.trade, ai_trader.handled, ai_trader.engine TO ai_trader_runtime;

DO $verify$
DECLARE wrong text;
BEGIN
    SELECT string_agg(r || ' ' || t || ' ' || p, ', ') INTO wrong
      FROM unnest(ARRAY['ai_trader_engine', 'ai_trader_runtime']) r, unnest(ARRAY['account', 'run', 'trade', 'handled', 'engine', 'equity', 'decision', 'strategy', 'experiment', 'experiment_result', 'note', 'call']) t,
           unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
     WHERE has_table_privilege(r, 'ai_trader.' || t, p) <> CASE
           WHEN p IN ('DELETE', 'TRUNCATE') THEN false
           WHEN r = 'ai_trader_engine' THEN t IN ('account', 'run', 'trade', 'engine') OR p = 'INSERT' AND t IN ('handled', 'equity')
           ELSE p = 'INSERT' AND t IN ('decision', 'strategy', 'experiment', 'experiment_result', 'note', 'call') END;
    IF wrong IS NOT NULL THEN RAISE EXCEPTION 'wrong rights: %', wrong; END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-trader-engine is off; the paper trades are lost, the journal stays:
-- BEGIN;
-- DROP TABLE ai_trader.equity, ai_trader.engine, ai_trader.handled, ai_trader.trade, ai_trader.run, ai_trader.account;
-- DROP OWNED BY ai_trader_engine; DROP ROLE ai_trader_engine;   -- its login ai_trader_engine_login is dropped before it
-- COMMIT;
