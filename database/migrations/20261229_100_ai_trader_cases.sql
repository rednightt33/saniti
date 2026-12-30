-- EXEC-AI-TRADER (the user 2026-12-29: "backtest on PER coin instead of ALL coin ... Setiap coin ada strateginya masing2" and "Perlu ada pemantauan yang gagal, kenapa gagal ... dijadikan case study, trading ideas"):
-- a test is written down coin by coin, and every trade that ended becomes a case the AI traders learn from.
--
--   ai_trader.experiment_coin   how an experiment ended on each of its coins, once
--   ai_trader.trade_moment      a trade as EDGE measured it: every indicator when it was entered and when it ended, and what the price did in the 72 hours after
--   ai_trader.note              + trade_id and cause: why a trade ended as it did, in the AI's own judgement; + the kinds 'avoid' and 'idea', which every AI trader reads, and `replaces`, the one a later note corrects
--
-- - Written once, as the rest of the journal. The gateway's role adds experiment_coin and note, the engine's adds trade_moment: an AI cannot write what a trade was measured at.
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Expand only, refuses a second run, forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.handoff') IS NULL THEN RAISE EXCEPTION 'the handoffs are missing: apply 20261228_130 first'; END IF;
    IF to_regclass('ai_trader.trade_moment') IS NOT NULL THEN RAISE EXCEPTION 'the cases exist: this migration ran already'; END IF;
END $preflight$;

CREATE TABLE ai_trader.experiment_coin (
    experiment_id bigint NOT NULL REFERENCES ai_trader.experiment_result,
    ticker ai_trader.ticker NOT NULL,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verdict text NOT NULL CHECK (verdict IN ('supported', 'rejected', 'unclear')),
    trades integer NOT NULL CHECK (trades >= 0),
    win_rate_pct double precision CHECK (win_rate_pct BETWEEN 0 AND 100),
    average_net_pct double precision CHECK (average_net_pct BETWEEN -100 AND 1000),
    first_half_pct double precision CHECK (first_half_pct BETWEEN -100 AND 1000),
    second_half_pct double precision CHECK (second_half_pct BETWEEN -100 AND 1000),
    without_signal_pct double precision CHECK (without_signal_pct BETWEEN -100 AND 1000),
    PRIMARY KEY (experiment_id, ticker),
    CONSTRAINT experiment_coin_figures CHECK ((trades = 0) = (average_net_pct IS NULL) AND (trades = 0) = (win_rate_pct IS NULL))
);
COMMENT ON TABLE ai_trader.experiment_coin IS 'How an experiment ended on each of its coins, percent a trade after costs, as the AI counted it: its own figures, not checked by EDGE. Tests from before 2026-12-29 have none.';
COMMENT ON COLUMN ai_trader.experiment_coin.without_signal_pct IS 'What going in without the signal gave on the same coin over the same time.';

CREATE TABLE ai_trader.trade_moment (
    trade_id bigint NOT NULL REFERENCES ai_trader.trade,
    moment text NOT NULL CHECK (moment IN ('entry', 'exit', 'after')),
    at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    figures jsonb NOT NULL CHECK (jsonb_typeof(figures) = 'object' AND octet_length(figures::text) <= 400000),
    PRIMARY KEY (trade_id, moment)
);
COMMENT ON TABLE ai_trader.trade_moment IS 'A trade that ended, as EDGE measured it (apps/ai-gateway app/engine/cases.py). entry, exit: {frames: every indicator per timeframe as asset-indicator-worker read it then}, exit also the way between them; after: the way of the price in the 72 hours that followed.';

ALTER TABLE ai_trader.note
    ADD COLUMN trade_id bigint REFERENCES ai_trader.trade,
    ADD COLUMN cause text CHECK (cause IN ('as_planned', 'luck', 'direction', 'stop_too_near', 'market', 'too_late', 'other')),
    ADD COLUMN replaces bigint REFERENCES ai_trader.note,
    DROP CONSTRAINT note_kind_check,
    ADD CONSTRAINT note_kind_check CHECK (kind IN ('lesson', 'observation', 'plan', 'avoid', 'idea')),
    ADD CONSTRAINT note_case CHECK ((trade_id IS NULL) = (cause IS NULL) AND (trade_id IS NULL OR kind = 'lesson') AND (replaces IS NULL OR kind IN ('avoid', 'idea')));
CREATE INDEX note_of_trade ON ai_trader.note (trade_id) WHERE trade_id IS NOT NULL;
CREATE INDEX note_shared ON ai_trader.note (note_id DESC) WHERE kind IN ('avoid', 'idea');
CREATE INDEX trade_ended ON ai_trader.trade (ended_at DESC) WHERE status = 'closed';

GRANT SELECT, INSERT ON ai_trader.experiment_coin TO ai_trader_runtime;
GRANT SELECT ON ai_trader.trade_moment TO ai_trader_runtime;
GRANT SELECT ON ai_trader.experiment_coin TO ai_trader_engine;
GRANT SELECT, INSERT ON ai_trader.trade_moment TO ai_trader_engine;

DO $verify$
DECLARE wrong text;
BEGIN
    SELECT string_agg(r || ' ' || t || ' ' || p, ', ') INTO wrong
      FROM unnest(ARRAY['ai_trader_engine', 'ai_trader_runtime']) r, unnest(ARRAY['experiment_coin', 'trade_moment']) t, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
     WHERE has_table_privilege(r, 'ai_trader.' || t, p) <> (p = 'SELECT' OR p = 'INSERT' AND (r = 'ai_trader_runtime') = (t = 'experiment_coin'));
    IF wrong IS NOT NULL THEN RAISE EXCEPTION 'wrong rights: %', wrong; END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before are back; the cases are lost:
-- BEGIN;
-- DROP TABLE ai_trader.trade_moment, ai_trader.experiment_coin; DROP INDEX ai_trader.trade_ended;
-- DELETE FROM ai_trader.note WHERE kind IN ('avoid', 'idea');
-- ALTER TABLE ai_trader.note DROP CONSTRAINT note_case, DROP CONSTRAINT note_kind_check, DROP COLUMN trade_id, DROP COLUMN cause, DROP COLUMN replaces,
--     ADD CONSTRAINT note_kind_check CHECK (kind IN ('lesson', 'observation', 'plan'));
-- COMMIT;
