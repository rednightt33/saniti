-- Three Seekers in every call of claude-2, 3, 4 and 6 to 10 (the user 2026-12-31: "Untuk Claude 2 sampai 4. Diwajibkan juga deh. Enam 10 juga. Ya, coba."); claude-1 and claude-5 stay free.
-- account.must_seek: its handover says what each of its Seekers brought, or why the research was left this once (app/tools.py hand_over).
-- handoff.research: [{seeker 1 to 3, idea, tried, rounds, best, why, next}]; research_skipped: that reason.
-- Rollback: ALTER TABLE ai_trader.handoff DROP COLUMN research, DROP COLUMN research_skipped; ALTER TABLE ai_trader.account DROP COLUMN must_seek;
BEGIN;
ALTER TABLE ai_trader.account ADD COLUMN must_seek boolean NOT NULL DEFAULT true;
UPDATE ai_trader.account SET must_seek = false WHERE trader::text IN ('claude-1', 'claude-5', 'claude-5-old');
COMMENT ON COLUMN ai_trader.account.must_seek IS 'Its handover says what each of its three Seekers brought, or why the research was left this once.';
ALTER TABLE ai_trader.handoff ADD COLUMN research jsonb CONSTRAINT handoff_research_size CHECK (jsonb_typeof(research) = 'array' AND octet_length(research::text) <= 16000),
    ADD COLUMN research_skipped text CHECK (length(research_skipped) BETWEEN 20 AND 500);
COMMIT;
