-- EXEC-AI-TRADER (the user 2026-12-29: "audit lagi, ada celah apa saja", then "go"): what the AI traders learn from had gaps.
--
--   ai_trader.note.cause         + 'target_too_far': it went the right way and turned before the target
--   ai_trader.strategy           + hold_hours, the longest a trade of it is held, so that EDGE can say when that is over; + trades, the trades a new version came from
--   ai_trader.ring_after         what the price did in the 72 hours after an alarm rang, coin by coin: the rings no trade came of are learned from as well
--
-- - Written once, as the rest of the journal. The gateway's role reads ring_after, the engine's adds to it: an AI cannot write what was measured.
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Expand only, refuses a second run, forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.theme') IS NULL THEN RAISE EXCEPTION 'the themes are missing: apply 20261229_110 first'; END IF;
    IF to_regclass('ai_trader.ring_after') IS NOT NULL THEN RAISE EXCEPTION 'the rings are measured already: this migration ran'; END IF;
END $preflight$;

ALTER TABLE ai_trader.note
    DROP CONSTRAINT note_cause_check,
    ADD CONSTRAINT note_cause_check CHECK (cause IN ('as_planned', 'luck', 'direction', 'stop_too_near', 'target_too_far', 'market', 'too_late', 'other'));

ALTER TABLE ai_trader.strategy
    ADD COLUMN hold_hours smallint CHECK (hold_hours BETWEEN 1 AND 720),
    ADD COLUMN trades bigint[] NOT NULL DEFAULT '{}' CHECK (cardinality(trades) <= 20);
COMMENT ON COLUMN ai_trader.strategy.hold_hours IS 'The longest a trade of this version is held, as its AI set it. EDGE tells the AI when that is over; it closes nothing.';
COMMENT ON COLUMN ai_trader.strategy.trades IS 'The trades of its AI this version came from; empty: none was named.';

CREATE TABLE ai_trader.ring_after (
    ring_id bigint NOT NULL REFERENCES ai_trader.alarm_ring,
    ticker ai_trader.ticker NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    h24_pct double precision, h48_pct double precision, h72_pct double precision,
    high_pct double precision NOT NULL, low_pct double precision NOT NULL,
    PRIMARY KEY (ring_id, ticker)
);
COMMENT ON TABLE ai_trader.ring_after IS 'What the price did after an alarm rang, in percent of its price at the ring (apps/ai-gateway app/engine/study.py): 24, 48 and 72 hours later, and the highest and the lowest of those 72 hours.';

GRANT SELECT ON ai_trader.ring_after TO ai_trader_runtime;
GRANT SELECT, INSERT ON ai_trader.ring_after TO ai_trader_engine;

DO $verify$
DECLARE wrong text;
BEGIN
    SELECT string_agg(r || ' ' || p, ', ') INTO wrong FROM unnest(ARRAY['ai_trader_engine', 'ai_trader_runtime']) r, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
     WHERE has_table_privilege(r, 'ai_trader.ring_after', p) <> (p = 'SELECT' OR p = 'INSERT' AND r = 'ai_trader_engine');
    IF wrong IS NOT NULL THEN RAISE EXCEPTION 'wrong rights: %', wrong; END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before are back; the measured rings are lost:
-- BEGIN;
-- DROP TABLE ai_trader.ring_after; ALTER TABLE ai_trader.strategy DROP COLUMN hold_hours, DROP COLUMN trades;
-- UPDATE ai_trader.note SET cause = 'other' WHERE cause = 'target_too_far';
-- ALTER TABLE ai_trader.note DROP CONSTRAINT note_cause_check, ADD CONSTRAINT note_cause_check CHECK (cause IN ('as_planned', 'luck', 'direction', 'stop_too_near', 'market', 'too_late', 'other'));
-- COMMIT;
