-- EDGE, EXEC-TERMINAL-MULTICHART step 1.6 and EXEC-SYNC-15DES (the user 2026-12-15, the access table per kind of user:
-- a visitor one chart, a Free and a Paid account multi-chart; "free 4, paid 4"): the multi-chart Terminal becomes a
-- right of the plan.
--
-- Until now multi-chart was held to the beta by the site (apps/edge-bff/app/layouts.py refused a layout's grid on the
-- live site, and only the lab build of the Terminal page carried the grid). From this migration on, with the edge-bff
-- of the same commit:
--
--   terminal.multichart   flag    the account may show several charts in the Terminal and keep them in a saved layout
--   terminal.charts_max   limit   the most charts at once; the code's own ceiling is 4 (layouts.CHARTS_MAX, the user
--                                 2026-12-14: "paling banyak 4"), which no plan or override can raise
--
-- The plan rows: every plan an account can be on (not the visitors' plan, not a plan that holds '*') gets the flag and
-- the limit 4. That is the default plan (Free) and every sold plan there is when this runs (Paid); a later plan sets
-- its own rows. The visitors' plan gets neither: a visitor sees one chart. This replaces the values prepared on
-- 2026-12-14 (UD241: "free user 1, guest 1, paid user 4"), which were never applied.
--
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*' and the code's ceiling 4;
-- - the live site on its older code: nothing (it reads neither key; its layouts refuse a grid by the site);
-- - the live site on the code of this commit: an account's saved layout may hold a grid of at most 4 charts. The page
--   shows several charts only from the commit that carries the grid in the public build of the Terminal.
--
-- Expand only: two capabilities and their plan rows. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.capabilities') IS NULL OR to_regclass('edge_bff.plan_capabilities') IS NULL THEN
        RAISE EXCEPTION 'the EDGE plan catalog is missing: apply 20261117_003 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key IN ('terminal.multichart', 'terminal.charts_max')) THEN
        RAISE EXCEPTION 'a multi-chart capability exists: this migration ran already';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plans WHERE for_guests) <> 1 OR (SELECT count(*) FROM edge_bff.plans WHERE is_default) <> 1 THEN
        RAISE EXCEPTION 'one guest plan and one default plan are expected (20261119_070)';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('terminal.multichart', 'flag', NULL, 'Lets the account show several charts side by side in the Terminal and keep them in a saved layout.', 'Multi-chart'),
    ('terminal.charts_max', 'limit', 'charts', 'The most charts the Terminal shows at once (never more than 4).', 'Charts at once');

-- every plan of accounts: not the visitors' plan, not a plan that holds everything
INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT p.plan_key, c.capability_key, c.value::jsonb
FROM edge_bff.plans p CROSS JOIN (VALUES ('terminal.multichart', 'true'), ('terminal.charts_max', '4')) AS c(capability_key, value)
WHERE NOT p.for_guests
  AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = '*');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE (capability_key, kind) IN (('terminal.multichart', 'flag'), ('terminal.charts_max', 'limit'))) <> 2 THEN
        RAISE EXCEPTION 'verify: the flag terminal.multichart and the limit terminal.charts_max exist';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities t JOIN edge_bff.plans p USING (plan_key)
               WHERE t.capability_key IN ('terminal.multichart', 'terminal.charts_max') AND p.for_guests) THEN
        RAISE EXCEPTION 'verify: the visitors'' plan holds no multi-chart right';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM edge_bff.plans p WHERE p.is_default
                   AND (SELECT value FROM edge_bff.plan_capabilities WHERE plan_key = p.plan_key AND capability_key = 'terminal.multichart') = 'true'::jsonb
                   AND (SELECT value FROM edge_bff.plan_capabilities WHERE plan_key = p.plan_key AND capability_key = 'terminal.charts_max') = '4'::jsonb) THEN
        RAISE EXCEPTION 'verify: the default plan holds multi-chart with 4 charts';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities f WHERE f.capability_key = 'terminal.multichart'
               AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities l WHERE l.plan_key = f.plan_key AND l.capability_key = 'terminal.charts_max')) THEN
        RAISE EXCEPTION 'verify: a plan with multi-chart names its number of charts';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body, after edge-bff runs code that holds multi-chart to the beta again):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key IN ('terminal.multichart', 'terminal.charts_max');
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key IN ('terminal.multichart', 'terminal.charts_max');
-- DELETE FROM edge_bff.capabilities WHERE capability_key IN ('terminal.multichart', 'terminal.charts_max');
-- COMMIT;
