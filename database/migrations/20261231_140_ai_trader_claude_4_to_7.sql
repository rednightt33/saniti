-- The strategies of claude-4 go to claude-7, whose mandate now holds both ("Trapped Extremes & Long/Short Give Up"), and claude-4 rests (the user 2026-12-31: "Ok pasang, pindahkan semua 11 strategi, lalu nonaktifkan Claude 4 (biarkan claude 4 tetap di EDGE)").
--   strategy, alarm   each strategy in use of claude-4 is version 1 (or the next) of that name at claude-7: the same rule, coins, risk, tests and launch. New is one_at_a_time coin, which its mandate asks of every strategy; that is no part of what was
--                     tested (alarms.py BESIDE_THE_TEST). Its alarm goes with it, with what it knows of each coin (alarm_state): what is true already is no new signal.
--                     At claude-4 they are retired and their alarms removed, as new versions, so that nothing goes in twice. Its earlier versions, tests, signals and trades stay where they are.
--   theme             of claude-7: the words of its mandate, short (apps/ai-gateway/task/briefing_7.md)
--   account           claude-4 is paused: it is called no more and opens nothing. Its own alarms (no strategy) stay, silent.
-- Refuses where claude-4 still has a position, and where it is paused already (a second run).
-- Rollback: Continue on the page (paused false), its strategies active again as a next version, those at claude-7 retired.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$ BEGIN
    IF EXISTS (SELECT 1 FROM ai_trader.trade WHERE trader::text = 'claude-4' AND status IN ('entering', 'open')) THEN RAISE EXCEPTION 'claude-4 has a position: it ends first'; END IF;
    IF EXISTS (SELECT 1 FROM ai_trader.account WHERE trader::text = 'claude-4' AND paused) THEN RAISE EXCEPTION 'claude-4 is paused already'; END IF;
END $preflight$;

CREATE TEMP TABLE going ON COMMIT DROP AS SELECT * FROM (SELECT DISTINCT ON (name) * FROM ai_trader.strategy WHERE trader::text = 'claude-4' ORDER BY name, version DESC) s WHERE status = 'active';
CREATE TEMP TABLE ringing ON COMMIT DROP AS SELECT a.* FROM (SELECT DISTINCT ON (name) * FROM ai_trader.alarm WHERE trader::text = 'claude-4' ORDER BY name, version DESC) a JOIN going g ON g.strategy_id = a.strategy_id WHERE a.status = 'active';

INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, experiments, experiment_rules, trades, hold_hours, entry, launched, launched_on, weighed)
SELECT 'claude-7', g.name, 1 + coalesce((SELECT max(version) FROM ai_trader.strategy h WHERE h.trader::text = 'claude-7' AND h.name = g.name), 0), 'active', g.rules,
       left('Dipindahkan pemilik dari Claude 4 (v' || g.version || ') pada 31 Des 2026. Syarat masuk, stop, target, koin, dan risikonya tidak berubah; satu posisi per koin menurut mandat Claude 7. Uji, sinyal, dan trade sebelumnya tercatat di Claude 4. Alasan versi terakhirnya di sana: ' || g.reason, 2000),
       g.experiments, g.experiment_rules, g.trades, g.hold_hours, g.entry || '{"one_at_a_time": "coin"}', g.launched, g.launched_on, g.weighed FROM going g;
INSERT INTO ai_trader.alarm (trader, name, version, status, tickers, timeframe, match, conditions, setup, strategy_id, quiet_minutes, once, reason, past)
SELECT s.trader, s.name, 1 + coalesce((SELECT max(version) FROM ai_trader.alarm h WHERE h.trader = s.trader AND h.name = s.name), 0), 'active', r.tickers, r.timeframe, r.match, r.conditions, r.setup, s.strategy_id, r.quiet_minutes, r.once, r.reason, r.past
FROM ringing r JOIN LATERAL (SELECT * FROM ai_trader.strategy n WHERE n.trader::text = 'claude-7' AND n.name = r.name ORDER BY n.version DESC LIMIT 1) s ON true;
INSERT INTO ai_trader.alarm_state (alarm_id, ticker, met, at, rang_at)
SELECT n.alarm_id, q.ticker, q.met, q.at, q.rang_at FROM ringing r JOIN ai_trader.alarm_state q ON q.alarm_id = r.alarm_id JOIN LATERAL (SELECT alarm_id FROM ai_trader.alarm a WHERE a.trader::text = 'claude-7' AND a.name = r.name ORDER BY a.version DESC LIMIT 1) n ON true;

-- what claude-7 itself has launched holds back in the same way: today t1_short_pantulan_gagal alone did so only for its own trades. Its next version is watched on from where the last one stood (desk.py `followed`)
WITH own AS (SELECT * FROM (SELECT DISTINCT ON (name) * FROM ai_trader.strategy WHERE trader::text = 'claude-7' ORDER BY name, version DESC) x WHERE status = 'active' AND launched AND entry ->> 'one_at_a_time' IS DISTINCT FROM 'coin'),
s AS (INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, experiments, experiment_rules, trades, hold_hours, entry, launched, launched_on, weighed)
      SELECT trader, name, version + 1, status, rules, left('Satu posisi per koin untuk semua strategi, menurut mandat baru dari pemilik (31 Des 2026). Selain itu tidak ada yang berubah. Alasan versi sebelumnya: ' || reason, 2000), experiments, experiment_rules, trades, hold_hours,
             entry || '{"one_at_a_time": "coin"}', launched, launched_on, weighed FROM own RETURNING strategy_id, trader, name)
INSERT INTO ai_trader.alarm (trader, name, version, status, tickers, timeframe, match, conditions, setup, strategy_id, quiet_minutes, once, reason, past)
SELECT DISTINCT ON (a.name) a.trader, a.name, a.version + 1, a.status, a.tickers, a.timeframe, a.match, a.conditions, a.setup, s.strategy_id, a.quiet_minutes, a.once, a.reason, a.past FROM s JOIN ai_trader.alarm a ON a.trader = s.trader AND a.name = s.name ORDER BY a.name, a.version DESC;

INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, experiments, experiment_rules, trades, hold_hours, entry)
SELECT trader, name, version + 1, 'retired', rules, 'Dipindahkan pemilik ke Claude 7 pada 31 Des 2026; Claude 4 dinonaktifkan.', experiments, experiment_rules, trades, hold_hours, entry FROM going;
INSERT INTO ai_trader.alarm (trader, name, version, status, tickers, timeframe, match, conditions, setup, strategy_id, quiet_minutes, once, reason, past)
SELECT trader, name, version + 1, 'removed', tickers, timeframe, match, conditions, setup, strategy_id, quiet_minutes, once, 'Its strategy went to claude-7.', past FROM ringing;

INSERT INTO ai_trader.theme (trader, name, words, retired) VALUES ('claude-7', 'Trapped Extremes & Long/Short Give Up',
    'Titik awal: long atau short yang terjebak ekstrem, dalam dua tahap. Tahap 1, tekanannya masih menggerakkan harga: sesudah long terjebak ekstrem cari short, sesudah short terjebak ekstrem cari long. Tahap 2, tekanannya habis dan harga berbalik: sesudah long menyerah cari long, sesudah short menyerah cari short, hanya sesudah harga mengonfirmasinya. Satu arah per koin pada satu waktu. Rinciannya ada di briefing pemilik.', false);
UPDATE ai_trader.account SET paused = true, updated_at = now() WHERE trader::text = 'claude-4';

DO $verify$
DECLARE n integer := (SELECT count(*) FROM going);
BEGIN
    IF n <> (SELECT count(*) FROM ringing) THEN RAISE EXCEPTION '% strategies in use, % alarms of theirs', n, (SELECT count(*) FROM ringing); END IF;
    -- at claude-7: the same rule but for one_at_a_time, launched on the same coins, watched by an alarm of its own
    IF n <> (SELECT count(*) FROM going g JOIN LATERAL (SELECT * FROM ai_trader.strategy h WHERE h.trader::text = 'claude-7' AND h.name = g.name ORDER BY version DESC LIMIT 1) s ON true
             JOIN LATERAL (SELECT * FROM ai_trader.alarm h WHERE h.trader::text = 'claude-7' AND h.name = g.name ORDER BY version DESC LIMIT 1) a ON a.strategy_id = s.strategy_id
             WHERE s.status = 'active' AND a.status = 'active' AND s.entry - 'one_at_a_time' = g.entry - 'one_at_a_time' AND s.entry ->> 'one_at_a_time' = 'coin' AND a.conditions = g.entry -> 'conditions' AND s.launched = g.launched
             AND s.launched_on IS NOT DISTINCT FROM g.launched_on AND s.hold_hours IS NOT DISTINCT FROM g.hold_hours) THEN RAISE EXCEPTION 'one of them did not come over as it was'; END IF;
    IF EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (name) * FROM ai_trader.strategy WHERE trader::text = 'claude-7' ORDER BY name, version DESC) s WHERE launched AND (entry ->> 'one_at_a_time' IS DISTINCT FROM 'coin'
               OR strategy_id IS DISTINCT FROM (SELECT a.strategy_id FROM ai_trader.alarm a WHERE a.trader = s.trader AND a.name = s.name ORDER BY a.version DESC LIMIT 1))) THEN RAISE EXCEPTION 'one of claude-7 is launched without one position a coin, or its alarm is another version''s'; END IF;
    IF EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (name) status FROM ai_trader.strategy WHERE trader::text = 'claude-4' ORDER BY name, version DESC) s WHERE status = 'active')
       OR EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (name) status, strategy_id FROM ai_trader.alarm WHERE trader::text = 'claude-4' ORDER BY name, version DESC) a WHERE status = 'active' AND strategy_id IS NOT NULL) THEN RAISE EXCEPTION 'claude-4 still has one in use'; END IF;
END $verify$;
COMMIT;
