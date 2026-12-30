-- The signals of the AI traders are followed as a trade goes in live, one 5-minute candle after the close (the user 2026-12-30, "Ok", to EDGE's statistics going in then). Those followed so far went in at the close itself:
-- what became of them is counted again by ai-trader-engine (app/engine/study.py `follow`) from candles that are all still held (the first signal is of 2026-12-29). Only what is counted from those candles is let go; what was
-- true at the close, the distances and what was answered stay. Applied after the engine that counts the new way runs.
-- Rollback: put the engine of before back and run this again.
BEGIN;
UPDATE ai_trader.signal SET entry = NULL, exit = NULL, ended_at = NULL, ended_by = NULL, result_r = NULL, best_r = NULL, worst_r = NULL, read_to = NULL WHERE entry IS NOT NULL OR ended_by IS NOT NULL OR read_to IS NOT NULL;
COMMIT;
