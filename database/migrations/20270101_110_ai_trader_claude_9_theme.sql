-- The theme of claude-9 without its last sentence, "Tanpa jawaban itu, jangan terburu-buru membuka posisi." (the user 2027-01-01, "ok A": what holds a launch back beside the owner's own figures goes). Its other words stay as they are.
-- A theme is changed by a new row (the newest counts). Where claude-9 has no such theme, as in an empty database, nothing is done.
-- Rollback: the theme before, as a new row (or on the page).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
INSERT INTO ai_trader.theme (trader, name, words, retired)
SELECT t.trader, t.name, replace(t.words, ' Tanpa jawaban itu, jangan terburu-buru membuka posisi.', ''), false
  FROM (SELECT DISTINCT ON (trader) * FROM ai_trader.theme WHERE trader::text = 'claude-9' ORDER BY trader, theme_id DESC) t WHERE position(' Tanpa jawaban itu, jangan terburu-buru membuka posisi.' IN t.words) > 0;
DO $verify$ BEGIN
    IF EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (trader) words FROM ai_trader.theme WHERE trader::text = 'claude-9' ORDER BY trader, theme_id DESC) t WHERE words LIKE '%terburu-buru%') THEN RAISE EXCEPTION 'the sentence is still there'; END IF;
END $verify$;
COMMIT;
