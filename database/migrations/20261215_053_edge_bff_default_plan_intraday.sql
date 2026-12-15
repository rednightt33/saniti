-- EDGE, EXEC-SYNC-15DES step 3 (the user 2026-12-15, the access table: a Free account "boleh pilih timeframe ...",
-- "INtraday juga."): the default plan's Terminal data sets gain `intraday`, so a Free account opens the intraday
-- timeframes of the tickers its plan already holds (today BBCA), inside the history window its plan already has
-- (terminal.history_days: terminal-api cuts the bars to it, cut.py make_intraday_cut, the same commit).
--
-- The plan is found by data (edge_bff.plans.is_default), not by name. Only a plan whose terminal.dataset is a list of
-- ids is changed (a plan with {"all": true} holds intraday already). The visitor's plan (for_guests) is not changed:
-- the user's table gives a visitor one daily chart ("Ok A saja.").
--
-- THIS IS A RIGHTS CHANGE, NOT A SCHEMA CHANGE: it takes effect on the next request of whichever edge-bff reads the
-- shared database. Apply it with the live promotion of EXEC-SYNC-15DES step 7, on the user's go, after terminal-api
-- runs the commit that cuts intraday bars:
-- - terminal-api on its older code: the bars stay locked for a plan with a history limit (terminal.history_days), so
--   the page shows the lock box as before; nothing breaks;
-- - terminal-api on this commit: the default plan's intraday timeframes open, cut to its window.
--
-- Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF (SELECT count(*) FROM edge_bff.plans WHERE is_default) <> 1 THEN
        RAISE EXCEPTION 'expected exactly one default plan';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
                   WHERE p.is_default AND c.capability_key = 'terminal.dataset' AND jsonb_typeof(c.value -> 'ids') = 'array') THEN
        RAISE EXCEPTION 'the default plan has no list of Terminal data sets to add intraday to';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
               WHERE p.is_default AND c.capability_key = 'terminal.dataset' AND c.value -> 'ids' ? 'intraday') THEN
        RAISE EXCEPTION 'the default plan holds the intraday data set: this migration ran already';
    END IF;
END $preflight$;

UPDATE edge_bff.plan_capabilities c SET value = jsonb_set(c.value, '{ids}', (c.value -> 'ids') || '["intraday"]'::jsonb)
FROM edge_bff.plans p
WHERE p.plan_key = c.plan_key AND p.is_default AND c.capability_key = 'terminal.dataset';

DO $verify$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
                   WHERE p.is_default AND c.capability_key = 'terminal.dataset' AND c.value -> 'ids' ? 'intraday'
                     AND c.value -> 'ids' ? 'price') THEN
        RAISE EXCEPTION 'verify: the default plan holds price and intraday';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
               WHERE p.for_guests AND NOT p.is_default AND c.capability_key = 'terminal.dataset' AND c.value -> 'ids' ? 'intraday') THEN
        RAISE EXCEPTION 'verify: the visitor''s plan stays without intraday';
    END IF;
    IF to_regprocedure('edge_bff.data_scope_conflicts(text, bigint)') IS NOT NULL
       AND EXISTS (SELECT 1 FROM edge_bff.plans p, LATERAL edge_bff.data_scope_conflicts(p.plan_key, NULL) c) THEN
        RAISE EXCEPTION 'verify: a plan clashes with the restricted-plan rule (20261119_030)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration):
-- BEGIN;
-- UPDATE edge_bff.plan_capabilities c SET value = jsonb_set(c.value, '{ids}', (c.value -> 'ids') - 'intraday')
-- FROM edge_bff.plans p WHERE p.plan_key = c.plan_key AND p.is_default AND c.capability_key = 'terminal.dataset';
-- COMMIT;
