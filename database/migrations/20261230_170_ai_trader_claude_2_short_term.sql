-- Claude 2 trades short term (the user 2026-12-31: "Ini short term trading, maksimal 48 jam"; "Oke, pasang ke Claude 2").
--   account.hold_hours   48 in place of 168: no strategy and no entry of its own is held longer. What it runs is held 48 hours at most already.
--   theme                the words of its briefing (apps/ai-gateway task/briefing_2.md) in place of trapped traders. No strategy is put away.
-- Without a claude-2 (a new database) it does nothing.
-- Rollback: a new migration with hold_hours 168 and the theme of before.
BEGIN;
UPDATE ai_trader.account SET hold_hours = 48, updated_at = CURRENT_TIMESTAMP WHERE trader = 'claude-2';
INSERT INTO ai_trader.theme (trader, name, words, retired)
    SELECT trader, 'Momentum', 'Ikuti dorongan harga jangka pendek yang didukung aliran transaksi yang kuat dan bertahan, dengan HAKA/HAKI Strength sebagai petunjuk utama. Cari tembusan, lanjutan sesudah jeda, dan percepatan, long maupun short, paling lama 48 jam. Jangan mengejar dorongan yang sudah habis.', false
      FROM ai_trader.account WHERE trader = 'claude-2';
COMMIT;
