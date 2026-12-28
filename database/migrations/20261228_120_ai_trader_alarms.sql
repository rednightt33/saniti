-- EXEC-AI-TRADER (the user 2026-12-28: "Alarm itu AI yang set. Bukan kita", "Ok batas 24 per hari", "24 masing2", "Opsi untuk Ad-Hoc call AI tertentu", "Opsi untuk scheduled call AI tertentu", "go semua"):
-- the alarms an AI trader sets for itself, the calls its owner asks for, and how often it may be called in a day.
--
--   ai_trader.alarm         every version of every alarm, written by the AI through the ai-gateway; the newest version of a name is the one in force ('active' or 'removed')
--   ai_trader.alarm_state   whether an alarm was true for a coin when that last changed, and when it last rang there: the engine's memory across a restart
--   ai_trader.alarm_ring    every ring: at the close of which candle, for which coins, with which values, and the call it led to
--   ai_trader.owner_call    a call the owner asks for: now, once at a time, or on days of the week. It counts in no limit of the AI's own calls
--   ai_trader.run.owner     whether the owner asked for a call
--   ai_trader.trade.not_entered   why a trade was never entered, for the page and the AI's journal
--   ai_trader.account.calls_per_day   the most calls in a day (WIB) for the AI's own reasons; the owner sets it on the page
--
-- - An alarm is written once like a strategy: the gateway's role adds versions and changes none. What rang is the engine's to write. An AI can neither lift its limits nor see the owner's calls before they come.
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Expand only, refuses a second run, forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.run') IS NULL THEN
        RAISE EXCEPTION 'the engine''s tables are missing: apply 20261228_110 first';
    END IF;
    IF to_regclass('ai_trader.alarm') IS NOT NULL THEN
        RAISE EXCEPTION 'ai_trader.alarm exists: this migration ran already';
    END IF;
END $preflight$;

ALTER TABLE ai_trader.account ADD COLUMN calls_per_day integer NOT NULL DEFAULT 24 CONSTRAINT account_calls_per_day CHECK (calls_per_day BETWEEN 1 AND 200);
COMMENT ON COLUMN ai_trader.account.calls_per_day IS 'The most calls in a day (WIB) for the AI''s own reasons; a call the owner asked for does not count.';
ALTER TABLE ai_trader.run ADD COLUMN owner boolean NOT NULL DEFAULT false;
ALTER TABLE ai_trader.trade ADD COLUMN not_entered text CHECK (length(not_entered) BETWEEN 1 AND 300);
ALTER TABLE ai_trader.engine ADD COLUMN judged_at timestamptz;
COMMENT ON COLUMN ai_trader.engine.judged_at IS 'When an alarm of this trader was last judged: after a restart the closes since then are judged, also those that passed while asset-indicator-worker was away.';
COMMENT ON COLUMN ai_trader.trade.not_entered IS 'Why it was never entered: what the engine made of the decision stands in ai_trader.handled, written before the candle came.';
COMMENT ON COLUMN ai_trader.run.owner IS 'The owner asked for this call: it counts in no limit.';

CREATE TABLE ai_trader.alarm (
    alarm_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    name text NOT NULL CHECK (length(name) BETWEEN 3 AND 60),
    version integer NOT NULL CHECK (version > 0),
    status text NOT NULL CHECK (status IN ('active', 'removed')),
    -- none: every coin that is read
    tickers ai_trader.ticker[] CHECK (cardinality(tickers) BETWEEN 1 AND 100),
    timeframe text NOT NULL CHECK (length(timeframe) <= 8),
    match text NOT NULL CHECK (match IN ('all', 'any')),
    -- [{indicator, output, compare, op, level}], as asset-indicator-worker judges them (src/alarm.ts)
    conditions jsonb NOT NULL CHECK (jsonb_typeof(conditions) = 'array' AND jsonb_array_length(conditions) BETWEEN 1 AND 6) CONSTRAINT alarm_conditions_size CHECK (octet_length(conditions::text) <= 4000),
    quiet_minutes integer NOT NULL CHECK (quiet_minutes BETWEEN 5 AND 10080),
    once boolean NOT NULL DEFAULT false,
    reason text NOT NULL CHECK (length(reason) BETWEEN 5 AND 1000),
    -- how often it would have rung in the candles held when it was saved: {days, calls, per_day}
    past jsonb NOT NULL DEFAULT '{}' CONSTRAINT alarm_past_size CHECK (octet_length(past::text) <= 2000),
    UNIQUE (trader, name, version)
);
COMMENT ON TABLE ai_trader.alarm IS 'What an AI trader wants to be woken for: every version of every alarm, the newest of a name in force.';

CREATE TABLE ai_trader.alarm_state (
    alarm_id bigint NOT NULL REFERENCES ai_trader.alarm,
    ticker ai_trader.ticker NOT NULL,
    met boolean NOT NULL,
    -- the close of the candle it became so
    at timestamptz NOT NULL,
    rang_at timestamptz,
    PRIMARY KEY (alarm_id, ticker)
);

CREATE TABLE ai_trader.alarm_ring (
    ring_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    alarm_id bigint NOT NULL REFERENCES ai_trader.alarm,
    trader ai_trader.trader_name NOT NULL,
    at timestamptz NOT NULL,
    tickers ai_trader.ticker[] NOT NULL CHECK (cardinality(tickers) BETWEEN 1 AND 100),
    words text NOT NULL CHECK (length(words) BETWEEN 1 AND 2000),
    -- the call it was told in; none: not called yet
    run_id bigint REFERENCES ai_trader.run
);
CREATE INDEX alarm_ring_newest ON ai_trader.alarm_ring (alarm_id, ring_id DESC);
CREATE INDEX alarm_ring_untold ON ai_trader.alarm_ring (trader) WHERE run_id IS NULL;

CREATE TABLE ai_trader.owner_call (
    owner_call_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- when it is due next
    due_at timestamptz NOT NULL,
    -- days of the week it comes back on, 1 Monday to 7 Sunday (WIB), at the time of due_at; none: once
    days smallint[] CHECK (cardinality(days) BETWEEN 1 AND 7 AND days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[]),
    message text CHECK (length(message) BETWEEN 1 AND 1000),
    -- done: a single call was made; missed: its time passed while the AI was paused or the engine off; removed: by the owner
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'done', 'missed', 'removed')),
    last_run_id bigint REFERENCES ai_trader.run
);
CREATE INDEX owner_call_due ON ai_trader.owner_call (trader, due_at) WHERE status = 'active';

GRANT SELECT, INSERT ON ai_trader.alarm TO ai_trader_runtime;
GRANT SELECT ON ai_trader.alarm_state, ai_trader.alarm_ring TO ai_trader_runtime;
GRANT SELECT ON ai_trader.alarm TO ai_trader_engine;
GRANT SELECT, INSERT, UPDATE ON ai_trader.alarm_state, ai_trader.alarm_ring, ai_trader.owner_call TO ai_trader_engine;

DO $verify$
DECLARE wrong text;
BEGIN
    SELECT string_agg(r || ' ' || t || ' ' || p, ', ') INTO wrong
      FROM unnest(ARRAY['ai_trader_engine', 'ai_trader_runtime']) r, unnest(ARRAY['alarm', 'alarm_state', 'alarm_ring', 'owner_call']) t, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
     WHERE has_table_privilege(r, 'ai_trader.' || t, p) <> CASE
           WHEN p IN ('DELETE', 'TRUNCATE') THEN false
           WHEN r = 'ai_trader_engine' THEN p = 'SELECT' OR t <> 'alarm'
           ELSE t = 'alarm' AND p IN ('SELECT', 'INSERT') OR t IN ('alarm_state', 'alarm_ring') AND p = 'SELECT' END;
    IF wrong IS NOT NULL THEN RAISE EXCEPTION 'wrong rights: %', wrong; END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before are back; the alarms and their record are lost:
-- BEGIN;
-- DROP TABLE ai_trader.owner_call, ai_trader.alarm_ring, ai_trader.alarm_state, ai_trader.alarm;
-- ALTER TABLE ai_trader.engine DROP COLUMN judged_at; ALTER TABLE ai_trader.trade DROP COLUMN not_entered; ALTER TABLE ai_trader.run DROP COLUMN owner; ALTER TABLE ai_trader.account DROP COLUMN calls_per_day;
-- COMMIT;
