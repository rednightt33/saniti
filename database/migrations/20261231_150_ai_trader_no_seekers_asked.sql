-- Three Seekers in every call are asked of nobody any more (the user 2026-12-31: "kita kembalikan ke sebelumnya perubahan hari ini dari sisi how to assign sub agents", then "Ok pasang"): a handover is taken without what they brought (app/tools.py hand_over).
-- The column, the reports there are and the refusal itself stay, so that it can be asked for again. Rollback: must_seek true for claude-2, 3, 4 and 6 to 10, and as the default.
BEGIN;
ALTER TABLE ai_trader.account ALTER COLUMN must_seek SET DEFAULT false;
UPDATE ai_trader.account SET must_seek = false WHERE must_seek;
COMMIT;
