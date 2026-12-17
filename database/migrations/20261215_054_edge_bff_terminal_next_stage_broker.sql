-- EDGE, EXEC-SYNC-15DES step 3, the Terminal's NEXT STAGE (the user 2026-12-15: "Kita pakai as is (kondisi di live) tapi
-- Ini nextnya, tapi disiapkan sampai port dibuka: Tampil dengan data broker BBCA ... user allowed to click yang saya SS
-- untuk buka statistics dan broker summary"; its trigger: "Sampai saya kasih go nanti").
--
-- HELD: DO NOT APPLY WITH THE PROMOTION OF EXEC-SYNC-15DES. It is applied only on the user's own go for this stage,
-- asked with context. Until then the Flow Timeline and Broker activity stay locked for a visitor and a Free account.
--
-- What it does: the visitor's plan (for_guests) and the default plan (is_default) gain the data set `broker` in their
-- Terminal data sets, so the Flow Timeline and Broker activity open on the tickers those plans already hold (today
-- BBCA), inside the history window they already have (terminal-api cuts the broker files to it, cut.py). Events
-- (corporate actions) stay locked. The plans are found by their flags, not by name; only a list of ids is changed.
--
-- A RIGHTS CHANGE: it takes effect on the next request of whichever edge-bff reads the shared database, on the code the
-- live site already runs (the page draws what the server answers; terminal-api has cut broker files since Phase 3c).
--
-- Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
                   WHERE (p.for_guests OR p.is_default) AND c.capability_key = 'terminal.dataset'
                     AND jsonb_typeof(c.value -> 'ids') = 'array') THEN
        RAISE EXCEPTION 'no visitor or default plan has a list of Terminal data sets to add broker to';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
                   WHERE (p.for_guests OR p.is_default) AND c.capability_key = 'terminal.dataset'
                     AND jsonb_typeof(c.value -> 'ids') = 'array' AND NOT c.value -> 'ids' ? 'broker') THEN
        RAISE EXCEPTION 'the visitor''s and the default plan hold the broker data set: this migration ran already';
    END IF;
END $preflight$;

UPDATE edge_bff.plan_capabilities c SET value = jsonb_set(c.value, '{ids}', (c.value -> 'ids') || '["broker"]'::jsonb)
FROM edge_bff.plans p
WHERE p.plan_key = c.plan_key AND (p.for_guests OR p.is_default) AND c.capability_key = 'terminal.dataset'
  AND jsonb_typeof(c.value -> 'ids') = 'array' AND NOT c.value -> 'ids' ? 'broker';

DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
               WHERE (p.for_guests OR p.is_default) AND c.capability_key = 'terminal.dataset'
                 AND jsonb_typeof(c.value -> 'ids') = 'array' AND NOT c.value -> 'ids' ? 'broker') THEN
        RAISE EXCEPTION 'verify: the visitor''s and the default plan hold broker';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
               WHERE (p.for_guests OR p.is_default) AND c.capability_key = 'terminal.dataset' AND c.value -> 'ids' ? 'events') THEN
        RAISE EXCEPTION 'verify: corporate actions stay locked for the visitor''s and the default plan';
    END IF;
    IF to_regprocedure('edge_bff.data_scope_conflicts(text, bigint)') IS NOT NULL
       AND EXISTS (SELECT 1 FROM edge_bff.plans p, LATERAL edge_bff.data_scope_conflicts(p.plan_key, NULL) c) THEN
        RAISE EXCEPTION 'verify: a plan clashes with the restricted-plan rule (20261119_030)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration):
-- BEGIN;
-- UPDATE edge_bff.plan_capabilities c SET value = jsonb_set(c.value, '{ids}', (c.value -> 'ids') - 'broker')
-- FROM edge_bff.plans p WHERE p.plan_key = c.plan_key AND (p.for_guests OR p.is_default)
--   AND c.capability_key = 'terminal.dataset' AND jsonb_typeof(c.value -> 'ids') = 'array';
-- COMMIT;
