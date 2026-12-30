-- What an AI trader launches anew, and what it goes in by itself, must be proven (the user 2026-12-31: "Jadi sifatnya ini penambahan ya ... Ini akan dijadikan gate untuk seekers"; "syarat 1-3 juga berlaku untuk trade yang AI buka sendiri").
--   account.must_prove   its expectancy after costs is above zero with the lower end of its 90% interval too, the strength of the evidence is 3 or more (the average in R over its standard error) and its profit factor 1.3 or more, as EDGE counts
--                        them (apps/ai-gateway app/replayed.py proof). Claude 1 and Claude 5 stay free, to compare with. What is launched already goes on; a trade its owner asks for is told of it and not refused.
-- Applied before ai-gateway of this change; the one of before runs on it.
-- Rollback: ALTER TABLE ai_trader.account DROP COLUMN must_prove;
BEGIN;
ALTER TABLE ai_trader.account ADD COLUMN must_prove boolean NOT NULL DEFAULT true;
UPDATE ai_trader.account SET must_prove = false WHERE trader IN ('claude-1', 'claude-5', 'claude-5-old');
COMMENT ON COLUMN ai_trader.account.must_prove IS 'What it launches anew and goes in by itself meets the least figures of its owner, as EDGE counts them (apps/ai-gateway app/replayed.py proof).';
COMMIT;
