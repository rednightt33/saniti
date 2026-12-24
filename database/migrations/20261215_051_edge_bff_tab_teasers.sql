-- EDGE, EXEC-SYNC-15DES step 3 (the user 2026-12-15, the access table per kind of user; "Fully gone" for the Backtest;
-- Leaderboard "follow my table": a card for a visitor and a Free account, hidden for Paid and the admin): what a plan
-- that cannot open a tab sees of it becomes a right of the plan, not one rule of the page for everyone.
--
-- Until now a tab at the released stage kept its place in the rail for every principal: one that held neither
-- <tab>.view nor <tab>.example got the lock page (sign in for a visitor, upgrade for an account). So a tab could not be
-- absent for one plan and advertised to another. From this migration on, with the edge-bff of the same commit:
--
--   <tab>.view      the tab opens
--   <tab>.example   the tab shows its stored example
--   <tab>.teaser    the tab keeps its place in the rail and opens the lock page (the card "Sign in" for a visitor, the
--                   upgrade box for an account)
--   none of them    the tab is absent for that principal: no rail entry, no page, its address goes to the landing page
--
-- One capability per tab that has a page (every '<tab>.view' of the catalog), so a later tab gets its teaser by the same
-- statement in its own migration (apps/edge-bff/tests/test_tab_states.py fails for a tab with a view and no teaser).
-- '*' (the admin) is not read as a teaser: it opens every tab its site has and is shown no advertisement for the rest
-- (principal.live_view). A teaser of a tab at the released stage is held on the live site even when the page itself is
-- beta only (principal.beta_only): that is the Leaderboard's card.
--
-- The plan rows keep what every plan sees today (a released tab it cannot open: the lock page), and add the
-- Leaderboard's card for visitors and the default plan:
--   guest   corp_actions, broker_pnl, leaderboard
--   free    corp_actions, broker_pnl, leaderboard
--   paid    broker_pnl                       (no plan sells the Broker P&L yet; the Leaderboard stays absent for it)
-- The Backtest's rows are removed by 20261215_052, applied with the live promotion.
--
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*';
-- - the live site on its older code: nothing (it does not read the new keys; every released tab keeps its lock page);
-- - the live site on the code of this commit: as above; the Leaderboard's card appears for visitors and Free.
--
-- Expand only: new capabilities and plan rows, and the description of two example capabilities. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.capabilities') IS NULL OR to_regclass('edge_bff.plan_capabilities') IS NULL THEN
        RAISE EXCEPTION 'the EDGE plan catalog is missing: apply 20261117_003 first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'leaderboard.view') THEN
        RAISE EXCEPTION 'leaderboard.view is missing: apply 20261207_050 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key LIKE '%.teaser') THEN
        RAISE EXCEPTION 'a teaser capability exists: this migration ran already';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plans WHERE for_guests) <> 1 OR (SELECT count(*) FROM edge_bff.plans WHERE is_default) <> 1 THEN
        RAISE EXCEPTION 'one guest plan and one default plan are expected (20261119_070)';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name)
SELECT split_part(capability_key, '.', 1) || '.teaser', 'flag', NULL,
       'Keeps the ' || display_name || ' tab in the menu and shows its lock page (sign in or upgrade) to a plan that cannot open it. Without it, and without the view and the example, the tab is absent.',
       display_name || ' locked card'
FROM edge_bff.capabilities WHERE capability_key ~ '^[a-z][a-z0-9_]*\.view$' ORDER BY capability_key;

-- today's lock pages, kept: every plan that neither opens nor shows the example of these released tabs
INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT p.plan_key, t.tab || '.teaser', 'true'
FROM edge_bff.plans p CROSS JOIN (VALUES ('corp_actions'), ('broker_pnl')) AS t(tab)
WHERE NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key
                  AND h.capability_key IN ('*', t.tab || '.view', t.tab || '.example'));
-- the Leaderboard's card: a visitor and an account without a subscription (the user's table, 2026-12-15)
INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT plan_key, 'leaderboard.teaser', 'true' FROM edge_bff.plans WHERE for_guests OR is_default;

-- the Overview's and the Sector Analysis' examples are covers from the edge-bff of this commit (the user 2026-12-15:
-- "Hanya cover depan, klik apapun ... paywall/login page - hover state tetap aktif"): the text the admin page shows
UPDATE edge_bff.capabilities SET means = CASE capability_key
    WHEN 'overview.example' THEN 'Shows the Market Overview as it opens, on the latest market date, as a cover: hover works, every click asks to sign in or upgrade.'
    WHEN 'sector.example' THEN 'Shows the Sector Analysis as it opens, on the latest market date, as a cover: hover works, every click asks to sign in or upgrade.'
    END
WHERE capability_key IN ('overview.example', 'sector.example');

DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities v WHERE v.capability_key ~ '^[a-z][a-z0-9_]*\.view$'
               AND NOT EXISTS (SELECT 1 FROM edge_bff.capabilities t
                               WHERE t.capability_key = split_part(v.capability_key, '.', 1) || '.teaser'
                               AND t.kind = 'flag' AND t.data_scope IS NULL)) THEN
        RAISE EXCEPTION 'verify: every tab with a view has a teaser flag';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities t WHERE t.capability_key LIKE '%.teaser'
               AND (t.value <> 'true'::jsonb OR EXISTS (
                    SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = t.plan_key AND h.capability_key IN
                    ('*', split_part(t.capability_key, '.', 1) || '.view', split_part(t.capability_key, '.', 1) || '.example')))) THEN
        RAISE EXCEPTION 'verify: a teaser is held only by a plan that neither opens the tab nor shows its example';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plan_capabilities WHERE capability_key = 'leaderboard.teaser') <> 2 THEN
        RAISE EXCEPTION 'verify: the guest plan and the default plan hold the Leaderboard card';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body, after edge-bff runs code that shows the lock page of every released
-- tab again, as before this file):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key LIKE '%.teaser';
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key LIKE '%.teaser';
-- DELETE FROM edge_bff.capabilities WHERE capability_key LIKE '%.teaser';
-- COMMIT;
