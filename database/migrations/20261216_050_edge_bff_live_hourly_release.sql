-- EDGE, EXEC-SYNC-15DES SY1b and SY13 (the user 2026-12-15: "Ok A saja."; 2026-12-16: "tapi free OK hanya per jam
-- juga"): the visitor's plan and the default plan (Free) gain the data set `live_hourly`, today's daily candle once an
-- hour, more than 10 minutes behind (apps/edge-bff/app/live_prices.py GET /api/v1/live/hourly). The Paid plan holds
-- every data set by {"all": true} already, so it is not changed (it reads the 10-minute data, `live`, at its release).
--
-- The plans are found by data (edge_bff.plans.is_default, for_guests), not by name. Only a plan whose terminal.dataset is
-- a list of ids is changed.
--
-- APPLY ONLY WITH THE RELEASE of `live_hourly` (apps/edge-bff/catalog/releases.json: lab -> released), on the user's go:
-- an id list holds a preview item too (app/releases.py), so applied while the data set is at preview, visitors and Free
-- would get it before the admin has seen it on the live site. At lab the live site answers 404 whatever a plan holds.
--
-- A rights change, not a schema change. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF (SELECT count(*) FROM edge_bff.plans WHERE is_default) <> 1 THEN
        RAISE EXCEPTION 'expected exactly one default plan';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plans WHERE for_guests) <> 1 THEN
        RAISE EXCEPTION 'expected exactly one plan for visitors';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
               WHERE (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.dataset'
                 AND c.value -> 'ids' ? 'live_hourly') THEN
        RAISE EXCEPTION 'a plan holds live_hourly already: this migration ran already';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
        WHERE (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.dataset'
          AND jsonb_typeof(c.value -> 'ids') = 'array') <> 2 THEN
        RAISE EXCEPTION 'the default plan and the visitor''s plan must each hold a list of Terminal data sets';
    END IF;
END $preflight$;

UPDATE edge_bff.plan_capabilities c SET value = jsonb_set(c.value, '{ids}', (c.value -> 'ids') || '["live_hourly"]'::jsonb)
FROM edge_bff.plans p
WHERE p.plan_key = c.plan_key AND (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.dataset'
  AND jsonb_typeof(c.value -> 'ids') = 'array';

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
        WHERE (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.dataset'
          AND c.value -> 'ids' ? 'live_hourly' AND c.value -> 'ids' ? 'price') <> 2 THEN
        RAISE EXCEPTION 'verify: the default plan and the visitor''s plan hold price and live_hourly';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
               WHERE (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.dataset' AND c.value -> 'ids' ? 'live') THEN
        RAISE EXCEPTION 'verify: neither plan holds the 10-minute data (live): the user, 2026-12-16, SY13 B';
    END IF;
    IF to_regprocedure('edge_bff.data_scope_conflicts(text, bigint)') IS NOT NULL
       AND EXISTS (SELECT 1 FROM edge_bff.plans p, LATERAL edge_bff.data_scope_conflicts(p.plan_key, NULL) c) THEN
        RAISE EXCEPTION 'verify: a plan clashes with the restricted-plan rule (20261119_030)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration):
-- BEGIN;
-- UPDATE edge_bff.plan_capabilities c SET value = jsonb_set(c.value, '{ids}', (c.value -> 'ids') - 'live_hourly')
-- FROM edge_bff.plans p WHERE p.plan_key = c.plan_key AND (p.is_default OR p.for_guests)
--   AND c.capability_key = 'terminal.dataset';
-- COMMIT;
