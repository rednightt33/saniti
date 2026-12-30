-- Every entry of an AI trader brings the statistics of its very point, counted by EDGE (the user 2026-12-31: "historical kalau entry pada kondisi yang konstelasi demikian akan menghasilkan statistik yang demikian pula", "Wajib meskipun owner yang minta",
-- "dari sisi kita tidak ada minimum kriteria, tapi AI yang decide", "Oke, tampilannya cocok, kerjakan dan pasang semuanya").
--   point                    one way of going in, as the conditions EDGE judges, the way in (at the next candle, or by an order), the stop, the target and the longest time; and what it made on every candle EDGE has of every coin.
--   decision.point_id        the point an entry of the AI's own stands on; decision.hold_hours: the longest time of that point.
--   decision.weighed, strategy.weighed   how many cases its AI asked for and why, how many points it had tried, and what it decided: {by, cases_needed, why, tried, verdict}. No figure of it is a condition of EDGE's.
--   account.must_statistician   what its AI launches and goes in by itself was weighed by its Statistician, a sub-agent ("Oke, wajib lah untuk statistician"); Claude 1 works without sub-agents and weighs by itself.
--   experiment_coin.verdict  the number 30 is no part of it any more: what its AI reported since 2026-12-30 16:40 UTC with fewer trades and the other three figures is told as held.
-- Applied before ai-gateway and ai-trader-engine of this change; those of before run on it.
-- Rollback: at the end.
BEGIN;
CREATE TABLE ai_trader.point (
    point_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ticker ai_trader.ticker NOT NULL,
    entry jsonb NOT NULL CHECK (jsonb_typeof(entry) = 'object' AND octet_length(entry::text) <= 20000),
    hold_hours smallint NOT NULL CHECK (hold_hours BETWEEN 1 AND 720),
    tried_at timestamptz,
    counted_at timestamptz,
    figures jsonb CHECK (jsonb_typeof(figures) = 'object' AND octet_length(figures::text) <= 2000000),
    wrong text CHECK (length(wrong) <= 1000)
);
CREATE INDEX point_of_trader ON ai_trader.point (trader, point_id DESC);
CREATE INDEX point_to_count ON ai_trader.point (point_id) WHERE counted_at IS NULL;
COMMENT ON TABLE ai_trader.point IS 'One way of going in that an AI trader had counted (apps/ai-gateway app/tools.py count_entry): its rule, and what EDGE counted of it on every coin (app/engine/replay.py points). Never changed but for the count.';
GRANT SELECT, INSERT ON ai_trader.point TO ai_trader_runtime;
GRANT SELECT, UPDATE (tried_at, counted_at, figures, wrong) ON ai_trader.point TO ai_trader_engine;
ALTER TABLE ai_trader.decision ADD COLUMN point_id bigint REFERENCES ai_trader.point, ADD COLUMN hold_hours smallint CHECK (hold_hours BETWEEN 1 AND 720), ADD COLUMN weighed jsonb CHECK (jsonb_typeof(weighed) = 'object' AND octet_length(weighed::text) <= 5000);
ALTER TABLE ai_trader.strategy ADD COLUMN weighed jsonb CHECK (jsonb_typeof(weighed) = 'object' AND octet_length(weighed::text) <= 5000);
ALTER TABLE ai_trader.account ADD COLUMN must_statistician boolean NOT NULL DEFAULT true;
UPDATE ai_trader.account SET must_statistician = false WHERE trader = 'claude-1';
COMMENT ON COLUMN ai_trader.account.must_statistician IS 'What it launches and goes in by itself was weighed by its Statistician, a sub-agent (apps/ai-gateway app/tools.py judge).';
COMMENT ON COLUMN ai_trader.decision.point_id IS 'The counted point an entry of the AI''s own stands on. None: EDGE went in by an entry rule, whose count is in ai_trader.replay, or an entry from before 2026-12-31.';
UPDATE ai_trader.experiment_coin SET verdict = 'supported' WHERE verdict = 'unclear' AND trades < 30 AND ci_low_pct > 0 AND average_net_pct > 0 AND average_net_pct > without_signal_pct;
DO $$ BEGIN
    IF NOT has_table_privilege('ai_trader_runtime', 'ai_trader.point', 'INSERT') OR has_table_privilege('ai_trader_runtime', 'ai_trader.point', 'UPDATE') OR NOT has_column_privilege('ai_trader_engine', 'ai_trader.point', 'figures', 'UPDATE')
       OR has_column_privilege('ai_trader_engine', 'ai_trader.point', 'entry', 'UPDATE') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.decision', 'point_id', 'INSERT') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.strategy', 'weighed', 'INSERT') THEN
        RAISE EXCEPTION 'the rights are not as meant';
    END IF;
END $$;
COMMIT;
-- Rollback: ALTER TABLE ai_trader.decision DROP COLUMN point_id, DROP COLUMN hold_hours, DROP COLUMN weighed; ALTER TABLE ai_trader.strategy DROP COLUMN weighed; ALTER TABLE ai_trader.account DROP COLUMN must_statistician; DROP TABLE ai_trader.point;
