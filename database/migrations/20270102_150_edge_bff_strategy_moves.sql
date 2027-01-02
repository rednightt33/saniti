-- EXEC-STRATEGY-ENGINE UD1179 (the user 2027-01-02: "saya mau dikasih opsi di mana saya bisa adjust baik stop loss dan target", then "ada 2 stats, original dan adjusted" and "Bangun v17"): a person moves the stop and the target of an open
-- paper trade. The trade's own row keeps the levels its rule gave it, for its R and its signal are read from them; what it is moved to stands here, and beside it what the rule alone would have made of the same signals.
--   strategy_moves        each pair of levels, and the 5-minute candle it holds from. Two in one candle are one row.
--   strategy_rule_trades  the signals on which Paper and the rule part: one whose trade was moved, one Paper passed over only because a moved trade still ran, and one Paper took though by the rule its trade before it was not over.
-- A signal without a row here is the same in both.
-- Expand only: no older service reads them, and no row of another table changes. Refuses a second run.
-- Rollback (a new forward migration): DROP TABLE edge_bff.strategy_moves, edge_bff.strategy_rule_trades;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.strategy_past') IS NULL THEN RAISE EXCEPTION 'apply 20270102_140 first'; END IF;
    IF to_regclass('edge_bff.strategy_moves') IS NOT NULL OR to_regclass('edge_bff.strategy_rule_trades') IS NOT NULL THEN RAISE EXCEPTION 'edge_bff.strategy_moves exists: this migration ran already'; END IF;
END $preflight$;
CREATE TABLE edge_bff.strategy_moves (
    trade_id bigint NOT NULL REFERENCES edge_bff.strategy_trades,
    since timestamptz NOT NULL,
    stop double precision NOT NULL CHECK (stop > 0),
    target double precision CHECK (target > 0),
    moved_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (trade_id, since)
);
CREATE TABLE edge_bff.strategy_rule_trades (
    trade_id bigint PRIMARY KEY REFERENCES edge_bff.strategy_trades,
    status text NOT NULL CHECK (status IN ('entering', 'open', 'closed', 'skipped')),
    entry_at timestamptz,
    entry double precision CHECK (entry > 0),
    stop double precision CHECK (stop > 0),
    target double precision CHECK (target > 0),
    emergency double precision CHECK (emergency > 0),
    until_at timestamptz,
    close_tf text,
    size_usd double precision CHECK (size_usd > 0),
    ended_at timestamptz,
    exit double precision CHECK (exit > 0),
    ended_by text CHECK (ended_by IN ('target', 'stop', 'time', 'emergency')),
    result_pct double precision,
    result_r double precision,
    result_usd double precision,
    CONSTRAINT strategy_rule_trades_entry CHECK (status NOT IN ('open', 'closed') OR (entry_at IS NOT NULL AND entry IS NOT NULL AND stop IS NOT NULL AND until_at IS NOT NULL AND close_tf IS NOT NULL AND size_usd IS NOT NULL)),
    CONSTRAINT strategy_rule_trades_end CHECK ((status = 'closed') = (ended_at IS NOT NULL AND exit IS NOT NULL AND ended_by IS NOT NULL AND result_pct IS NOT NULL AND result_r IS NOT NULL AND result_usd IS NOT NULL))
);
COMMENT ON TABLE edge_bff.strategy_moves IS 'Where a person moved the stop and the target of an open paper trade to, and the 5-minute candle each pair holds from (EXEC-STRATEGY-ENGINE UD1179). The levels of the rule stay in strategy_trades.';
COMMENT ON COLUMN edge_bff.strategy_moves.since IS 'The open of the first 5-minute candle after the move: it never holds for prices from before it.';
COMMENT ON TABLE edge_bff.strategy_rule_trades IS 'What the rule alone makes of a signal where Paper parted from it because a person moved a stop or a target (EXEC-STRATEGY-ENGINE UD1179): skipped = by the rule there is no trade. A signal without a row is the same in both.';
REVOKE ALL ON edge_bff.strategy_moves, edge_bff.strategy_rule_trades FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON edge_bff.strategy_moves, edge_bff.strategy_rule_trades TO edge_bff_runtime;
DO $verify$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['edge_bff.strategy_moves', 'edge_bff.strategy_rule_trades'] LOOP
        IF NOT (has_table_privilege('edge_bff_runtime', t, 'SELECT') AND has_table_privilege('edge_bff_runtime', t, 'INSERT') AND has_table_privilege('edge_bff_runtime', t, 'UPDATE')) OR has_table_privilege('edge_bff_runtime', t, 'DELETE, TRUNCATE') THEN
            RAISE EXCEPTION 'verify: edge_bff_runtime reads, adds and moves on rows of % and deletes none', t; END IF;
    END LOOP;
END $verify$;
COMMIT;
