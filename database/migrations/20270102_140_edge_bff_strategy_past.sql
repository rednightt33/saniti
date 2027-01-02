-- EXEC-STRATEGY-ENGINE UD1177 (the user 2027-01-02: "statistik mengenai strategi (both historical and running)", "ini semua historical dan diupdate setiap kali trade executed", then "buat opsi A"): what each strategy of the Setups
-- table made on past candles, trade by trade, so that the page's Stats can draw its line, its spread and its streaks and go on with Paper's own trades. One row per strategy, version and coin, counted once by
-- scripts/strategy/ai_strategy.sh (mode PAST, and after each ADD) and read by edge-bff; a rule that changes is another version and another row.
-- Expand only: no older service reads it. No row of another table changes. Refuses a second run.
-- Rollback (a new forward migration): DROP TABLE edge_bff.strategy_past;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.strategy_trades') IS NULL OR to_regclass('edge_bff.strategy_added') IS NULL THEN RAISE EXCEPTION 'apply 20261227_100 and 20261231_150 first'; END IF;
    IF to_regclass('edge_bff.strategy_past') IS NOT NULL THEN RAISE EXCEPTION 'edge_bff.strategy_past exists: this migration ran already'; END IF;
END $preflight$;
CREATE TABLE edge_bff.strategy_past (
    setup text NOT NULL CHECK (setup ~ '^[a-z][a-z0-9_]{0,39}$'),
    version integer NOT NULL CHECK (version >= 1),
    ticker text NOT NULL CHECK (ticker ~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$'),
    since timestamptz,
    until timestamptz NOT NULL,
    trades jsonb NOT NULL CHECK (jsonb_typeof(trades) = 'array') CONSTRAINT strategy_past_trades_size CHECK (octet_length(trades::text) <= 400000),
    source text NOT NULL CHECK (length(source) BETWEEN 1 AND 120),
    counted_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (setup, version, ticker),
    CONSTRAINT strategy_past_span CHECK (since IS NULL OR since <= until)
);
COMMENT ON TABLE edge_bff.strategy_past IS 'What a strategy of the Setups table made on past candles of a coin, trade by trade (EXEC-STRATEGY-ENGINE UD1177). Counted by scripts/strategy/ai_strategy.sh, read by edge-bff; Paper''s own trades stand in strategy_trades.';
COMMENT ON COLUMN edge_bff.strategy_past.since IS 'The first close the rule could be judged at; null: it never could be.';
COMMENT ON COLUMN edge_bff.strategy_past.until IS 'The close the count went up to. A trade that was not over by then is not in it.';
COMMENT ON COLUMN edge_bff.strategy_past.trades IS 'In the order they went in: [went in (seconds), over (seconds), what it made after costs in percent of the entry, target | stop | time].';
COMMENT ON COLUMN edge_bff.strategy_past.source IS 'Whose candles it was counted on.';
REVOKE ALL ON edge_bff.strategy_past FROM PUBLIC;
GRANT SELECT ON edge_bff.strategy_past TO edge_bff_runtime;
DO $verify$
BEGIN
    IF NOT has_table_privilege('edge_bff_runtime', 'edge_bff.strategy_past', 'SELECT') OR has_table_privilege('edge_bff_runtime', 'edge_bff.strategy_past', 'INSERT, UPDATE, DELETE, TRUNCATE') THEN RAISE EXCEPTION 'verify: edge_bff_runtime reads the table and does no more'; END IF;
END $verify$;
COMMIT;
