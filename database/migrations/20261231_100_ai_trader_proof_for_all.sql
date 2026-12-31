-- What Claude 1 and Claude 5 launch anew and go in by themselves must be proven as that of the other eight (the user 2026-12-31: "kita mau terapkan juga"; "tambahkan A saja, tanpa B dan tanpa C"; "ok benar, jalankan prompt A").
-- No extreme, no Statistician and no confirming indicator is asked of them. What is launched already goes on; a trade its owner asks for is told of it and not refused.
-- Rollback: UPDATE ai_trader.account SET must_prove = false WHERE trader IN ('claude-1', 'claude-5');
BEGIN;
UPDATE ai_trader.account SET must_prove = true WHERE trader IN ('claude-1', 'claude-5');
COMMIT;
