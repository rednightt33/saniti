-- EDGE, EXEC-STRATEGY-ENGINE F (the user's go 2026-12-27: "Go, pakai usulan Anda"): the Strategy Monitor's tables and its tab's capability.
--
--   edge_bff.strategy_engine     one row per watched ticker: the newest candle the strategy-worker has read, and whether its stop was told
--   edge_bff.strategy_trades     one row per signal, written once and never rewritten from the candles (EXEC-STRATEGY-ENGINE D): what the
--                                signal was, whether paper took it and if not why, the trade's prices and how it ended
--   edge_bff.strategy_settings   one row: the orders mode and risk per setup, the paper balance, the limits, the pause, Telegram's switches
--   strategy_monitor.view        opens the Strategy Monitor (a lab tab: catalog/lab_tabs.json). NO plan holds it: the admin on the beta only
--
-- Paper trades only: no order leaves EDGE, and no key of an exchange is kept here. Written by edge-bff alone (app/strategy.py); the
-- strategy-worker has no database. No market data beyond the prices a trade was made at. Expand only: an older edge-bff reads none of
-- it. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.capabilities') IS NULL OR to_regclass('edge_bff.plan_capabilities') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edge_bff_runtime') THEN
        RAISE EXCEPTION 'the EDGE plan catalog or the role edge_bff_runtime is missing: apply 20261117_003 first';
    END IF;
    IF to_regclass('edge_bff.strategy_trades') IS NOT NULL OR EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'strategy_monitor.view') THEN
        RAISE EXCEPTION 'the Strategy Monitor tables exist: this migration ran already';
    END IF;
END $preflight$;

CREATE TABLE edge_bff.strategy_engine (
    ticker text PRIMARY KEY CHECK (ticker ~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$'),
    -- signals of candles that closed before this moment belong to no paper trade: the engine did not run yet
    started_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    candle_at timestamptz,
    stopped_told_at timestamptz
);
COMMENT ON TABLE edge_bff.strategy_engine IS 'The tickers the strategy engine watches (EXEC-STRATEGY-ENGINE): since when, the open of the newest 5-minute candle it has read, and when its stop was told to Telegram (NULL: it runs).';

CREATE TABLE edge_bff.strategy_trades (
    trade_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticker text NOT NULL CHECK (ticker ~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$'),
    setup text NOT NULL CHECK (setup ~ '^[a-z][a-z0-9_]{0,39}$'),
    version integer NOT NULL CHECK (version >= 1),
    side text NOT NULL CHECK (side IN ('long', 'short')),
    -- the signal: the open of its candle, its close, the extreme price the stop comes from, the ATR a target reads
    signal_at timestamptz NOT NULL,
    seen_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    close double precision NOT NULL CHECK (close > 0),
    extreme double precision NOT NULL CHECK (extreme > 0),
    atr double precision,
    dist_pct double precision NOT NULL,
    facts jsonb NOT NULL CHECK (jsonb_typeof(facts) = 'object') CONSTRAINT strategy_trades_facts_size CHECK (octet_length(facts::text) <= 20000),
    -- a later reading of the candles no longer gives this signal (a corrected candle); the row stands
    gone_at timestamptz,
    status text NOT NULL CHECK (status IN ('entering', 'open', 'closed', 'skipped')),
    skipped_for text CHECK (skipped_for IN ('signals_only', 'stop_too_far', 'already_open', 'max_open', 'day_loss', 'paused', 'late')),
    -- the paper trade: its prices are fixed at the entry
    entry_at timestamptz,
    entry double precision CHECK (entry > 0),
    stop double precision CHECK (stop > 0),
    target double precision CHECK (target > 0),
    emergency double precision CHECK (emergency > 0),
    until_at timestamptz,
    close_tf text,
    size_usd double precision CHECK (size_usd > 0),
    risk_usd double precision CHECK (risk_usd > 0),
    ended_at timestamptz,
    exit double precision CHECK (exit > 0),
    ended_by text CHECK (ended_by IN ('target', 'stop', 'time', 'emergency')),
    result_pct double precision,
    result_r double precision,
    result_usd double precision,
    CONSTRAINT strategy_trades_signal UNIQUE (ticker, setup, version, signal_at),
    CONSTRAINT strategy_trades_skip CHECK ((status = 'skipped') = (skipped_for IS NOT NULL)),
    CONSTRAINT strategy_trades_entry CHECK (status NOT IN ('open', 'closed') OR (entry_at IS NOT NULL AND entry IS NOT NULL AND stop IS NOT NULL AND until_at IS NOT NULL
        AND close_tf IS NOT NULL AND size_usd IS NOT NULL AND risk_usd IS NOT NULL)),
    CONSTRAINT strategy_trades_end CHECK ((status = 'closed') = (ended_at IS NOT NULL AND exit IS NOT NULL AND ended_by IS NOT NULL AND result_pct IS NOT NULL
        AND result_r IS NOT NULL AND result_usd IS NOT NULL))
);
-- one running trade per ticker and setup, whoever writes it
CREATE UNIQUE INDEX strategy_trades_running ON edge_bff.strategy_trades (ticker, setup) WHERE status IN ('entering', 'open');
CREATE INDEX strategy_trades_signal_at ON edge_bff.strategy_trades (signal_at DESC);
COMMENT ON TABLE edge_bff.strategy_trades IS 'The strategy engine''s signals, one row each, and the paper trade each became (EXEC-STRATEGY-ENGINE D, E). A row is written once; only its trade moves on (entering, open, closed).';
COMMENT ON COLUMN edge_bff.strategy_trades.facts IS 'Where each condition was met (times and values), for the chart of the trade.';
COMMENT ON COLUMN edge_bff.strategy_trades.skipped_for IS 'Why paper did not take the signal; NULL when it did.';
COMMENT ON COLUMN edge_bff.strategy_trades.result_r IS 'The return after fees over the distance of the stop (1R).';

CREATE TABLE edge_bff.strategy_settings (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object') CONSTRAINT strategy_settings_size CHECK (octet_length(settings::text) <= 20000),
    paused boolean NOT NULL DEFAULT false,
    revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE edge_bff.strategy_settings IS 'One row: the Strategy Monitor''s trading settings (orders and risk per setup, paper balance, limits, Telegram) and the pause. No secret.';

REVOKE ALL ON edge_bff.strategy_engine, edge_bff.strategy_trades, edge_bff.strategy_settings FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON edge_bff.strategy_engine, edge_bff.strategy_trades, edge_bff.strategy_settings TO edge_bff_runtime;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('strategy_monitor.view', 'flag', NULL, 'Opens the Strategy Monitor (how near each coin is to a trading setup, and its paper trades).', 'Strategy Monitor');

DO $verify$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['edge_bff.strategy_engine', 'edge_bff.strategy_trades', 'edge_bff.strategy_settings'] LOOP
        IF EXISTS (SELECT 1 FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE']) privilege WHERE NOT has_table_privilege('edge_bff_runtime', t, privilege)) THEN
            RAISE EXCEPTION 'verify: edge_bff_runtime cannot use %', t;
        END IF;
        IF has_table_privilege('edge_bff_runtime', t, 'DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
            RAISE EXCEPTION 'verify: edge_bff_runtime has more than % needs', t;
        END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key = 'strategy_monitor.view') THEN
        RAISE EXCEPTION 'verify: no plan holds strategy_monitor.view (the admin only)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the paper trades are lost):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'strategy_monitor.view';
-- DELETE FROM edge_bff.capabilities WHERE capability_key = 'strategy_monitor.view';
-- DROP TABLE edge_bff.strategy_settings, edge_bff.strategy_trades, edge_bff.strategy_engine;
-- COMMIT;
