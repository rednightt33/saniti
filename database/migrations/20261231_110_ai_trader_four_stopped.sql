-- Four strategies that were launched before the least figures of their owner held are launched no longer: the lower end of their expectancy (90%), all their coins together, is below 0 (the user 2026-12-31: "Ok hentikan empat strategi tsb saja").
-- Each gets a next version as the gateway saves one with launch false (store.add_strategy), and with it the alarm that is its rule: its signals are written down and followed, EDGE goes in no more. What it has open goes on.
-- Launching one again asks for the least figures, as for every new one.
-- Rollback: a next version of each with launched true, and its alarm.
BEGIN;
WITH old AS (SELECT DISTINCT ON (trader, name) * FROM ai_trader.strategy WHERE (trader::text, name) IN (('claude-10', 'short_bayar_tembus'), ('claude-9', 'short_spot_terjebak'), ('claude-9', 'low_palsu_1h_btc'), ('claude-9', 'long_btc_ramai_short')) ORDER BY trader, name, version DESC),
s AS (INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, experiments, experiment_rules, trades, hold_hours, entry, launched, weighed)
      SELECT trader, name, version + 1, status, rules, 'Dihentikan pemilik 31 Des 2026: di hitungan EDGE, batas bawah expectancy (90%) dari semua koinnya digabung ada di bawah nol. Aturannya tidak berubah. Sinyalnya tetap dicatat dan diikuti, tanpa membuka posisi. Meluncurkannya lagi perlu memenuhi SYARAT WAJIB STRATEGI BARU.',
             experiments, experiment_rules, trades, hold_hours, entry, false, weighed FROM old WHERE launched AND status = 'active' RETURNING strategy_id, trader, name)
INSERT INTO ai_trader.alarm (trader, name, version, status, tickers, timeframe, match, conditions, setup, strategy_id, quiet_minutes, once, reason, past)
SELECT DISTINCT ON (a.trader, a.name) a.trader, a.name, a.version + 1, a.status, a.tickers, a.timeframe, a.match, a.conditions, a.setup, s.strategy_id, a.quiet_minutes, a.once, a.reason, a.past
FROM s JOIN ai_trader.alarm a ON a.trader = s.trader AND a.name = s.name ORDER BY a.trader, a.name, a.version DESC;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (trader, name) * FROM ai_trader.strategy WHERE (trader::text, name) IN (('claude-10', 'short_bayar_tembus'), ('claude-9', 'short_spot_terjebak'), ('claude-9', 'low_palsu_1h_btc'), ('claude-9', 'long_btc_ramai_short')) ORDER BY trader, name, version DESC) s
               WHERE s.launched OR s.status = 'active' AND s.strategy_id IS DISTINCT FROM (SELECT a.strategy_id FROM ai_trader.alarm a WHERE a.trader = s.trader AND a.name = s.name ORDER BY a.version DESC LIMIT 1)) THEN RAISE EXCEPTION 'one of the four still runs, or its alarm is another version''s'; END IF;
END $$;
COMMIT;
