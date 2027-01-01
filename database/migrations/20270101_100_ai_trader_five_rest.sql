-- claude-1, 5, 6, 7 and 10 rest (the user 2027-01-01: "saya berencana untuk menghentikan subagent, kecuali claude 8 2 9 3", then "Ok, jalankan semuanya, strategi di Setups biarkan saja"): called no more, no new trade, and since this change of
-- ai-trader-engine nothing is judged or counted for them. Their positions are closed at the market. Everything they have stays as it is: strategies, launched ones too, tests, signals, notes. The rows of the Setups table are copies and go on.
--   account    paused
--   decision   one close for each position that is open or waits, in the owner's name: the engine carries it out at the open of the next 5-minute candle, as it does its AI's
-- Refuses where one of them rests already (a second run).
-- Rollback: Continue on the page and the scheduled task on again, for each. A closed position stays closed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
CREATE TEMP TABLE going ON COMMIT DROP AS SELECT unnest(ARRAY['claude-1', 'claude-5', 'claude-6', 'claude-7', 'claude-10']) AS name;
DO $preflight$ BEGIN
    IF 5 <> (SELECT count(*) FROM going g JOIN ai_trader.account a ON a.trader::text = g.name WHERE NOT a.paused) THEN RAISE EXCEPTION 'one of the five is not there, or rests already'; END IF;
END $preflight$;

UPDATE ai_trader.account SET paused = true, updated_at = now() WHERE trader::text IN (SELECT name FROM going);
INSERT INTO ai_trader.decision (trader, action, ticker, trade_id, price, candle_closed_at, by_rule, reasons)
SELECT t.trader, 'close', t.ticker, t.trade_id, coalesce(t.price, t.entry, t.enter_at), to_timestamp(floor(extract(epoch FROM now()) / 300) * 300), false,
       'Ditutup pemilik pada 1 Jan 2027: AI ini dimatikan supaya memori server dan pemakaian AI lebih hemat. Bukan karena aturan strateginya.'
  FROM ai_trader.trade t WHERE t.trader::text IN (SELECT name FROM going) AND t.status IN ('entering', 'open') AND t.close_from IS NULL;

DO $verify$ BEGIN
    IF EXISTS (SELECT 1 FROM ai_trader.trade t WHERE t.trader::text IN (SELECT name FROM going) AND t.status IN ('entering', 'open') AND t.close_from IS NULL
               AND NOT EXISTS (SELECT 1 FROM ai_trader.decision d WHERE d.trade_id = t.trade_id AND d.action = 'close')) THEN RAISE EXCEPTION 'a position has no close'; END IF;
    IF EXISTS (SELECT 1 FROM ai_trader.account WHERE paused AND trader::text NOT IN (SELECT name FROM going) AND trader::text <> 'claude-4') THEN RAISE EXCEPTION 'another one rests'; END IF;
END $verify$;
COMMIT;
