-- EDGE, EXEC-VISITOR-LIVE (the user 2027-01-02: "pakai yang ini", "ini langsung di pasang ke live"; of the scope: "Popup & sensor saja", "Semua sekaligus"): the visitor's plan and the default plan (Free) see five more tabs as
-- the page itself with its closed names (apps/edge-bff/app/visitor.py), and the Terminal's broker panels of their tickers without a broker's name.
--
--   alerts.example, broker_pnl.example, corp_actions.example, leaderboard.example, pattern_scan.example   flag   the tab's page for a plan that cannot open it
--   terminal.dataset  + broker_closed                                                                      item   a ticker's broker data and events with no broker named, from 2025-09-01 on (apps/terminal-api/app/closed.py)
--
-- Which plan: one that is the visitors' or the default one (edge_bff.plans.for_guests, is_default) and holds the tab's lock card (<tab>.teaser) and not the tab. The lock cards stay: with EDGE_VISITOR_VIEW=old the live site shows them again and gives no
-- plan these examples (apps/edge-bff/app/principal.py set_visitor_view), and a code from before this leaves broker_closed out.
--
-- APPLY ONLY AFTER THE CODE RUNS on the live site: an older one opens `<tab>.example` as a page that has no example.
--
-- A rights change, expand only. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF (SELECT count(*) FROM edge_bff.plans WHERE is_default) <> 1 OR (SELECT count(*) FROM edge_bff.plans WHERE for_guests) <> 1 THEN
        RAISE EXCEPTION 'expected exactly one default plan and one plan for visitors';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key IN ('alerts.example', 'broker_pnl.example', 'corp_actions.example', 'leaderboard.example', 'pattern_scan.example')) THEN
        RAISE EXCEPTION 'the five examples exist: this migration ran already';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
        WHERE (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.dataset' AND jsonb_typeof(c.value -> 'ids') = 'array' AND NOT c.value -> 'ids' ? 'broker_closed') <> 2 THEN
        RAISE EXCEPTION 'the default plan and the visitor''s plan must each hold a list of Terminal data sets without broker_closed';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
        WHERE (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.history_days') <> 2 THEN
        RAISE EXCEPTION 'the closed broker data is a cut: both plans need terminal.history_days';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('alerts.example', 'flag', NULL, 'Shows the Alerts page with a few made-up alerts to an account that cannot open it.', 'Alerts example'),
    ('broker_pnl.example', 'flag', NULL, 'Shows the Broker P&L page with the names of its stocks closed to an account that cannot open it.', 'Broker P&L example'),
    ('corp_actions.example', 'flag', NULL, 'Shows the Corporate Actions page with the names of its stocks closed to an account that cannot open it.', 'Corporate Actions example'),
    ('leaderboard.example', 'flag', NULL, 'Shows the Leaderboard page with the names of its tables closed to an account that cannot open it.', 'Leaderboard example'),
    ('pattern_scan.example', 'flag', NULL, 'Shows the Pattern Scan page with the names of its stocks closed to an account that cannot open it.', 'Pattern Scan example');

INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT p.plan_key, t.tab || '.example', 'true'
FROM edge_bff.plans p CROSS JOIN (VALUES ('alerts'), ('broker_pnl'), ('corp_actions'), ('leaderboard'), ('pattern_scan')) AS t(tab)
WHERE (p.is_default OR p.for_guests)
  AND EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c WHERE c.plan_key = p.plan_key AND c.capability_key = t.tab || '.teaser' AND c.value = 'true'::jsonb)
  AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c WHERE c.plan_key = p.plan_key AND c.capability_key IN ('*', t.tab || '.view'));

UPDATE edge_bff.plan_capabilities c SET value = jsonb_set(c.value, '{ids}', (c.value -> 'ids') || '["broker_closed"]'::jsonb)
FROM edge_bff.plans p
WHERE p.plan_key = c.plan_key AND (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.dataset' AND jsonb_typeof(c.value -> 'ids') = 'array';

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
        WHERE (p.is_default OR p.for_guests) AND c.value = 'true'::jsonb
          AND c.capability_key IN ('alerts.example', 'broker_pnl.example', 'corp_actions.example', 'leaderboard.example', 'pattern_scan.example')) <> 10 THEN
        RAISE EXCEPTION 'verify: both plans hold the five examples';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
               WHERE NOT (p.is_default OR p.for_guests)
                 AND (c.capability_key IN ('alerts.example', 'broker_pnl.example', 'corp_actions.example', 'leaderboard.example', 'pattern_scan.example')
                      OR c.capability_key = 'terminal.dataset' AND c.value -> 'ids' ? 'broker_closed')) THEN
        RAISE EXCEPTION 'verify: no other plan changed';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plan_capabilities c JOIN edge_bff.plans p USING (plan_key)
        WHERE (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.dataset'
          AND c.value -> 'ids' ? 'broker_closed' AND NOT c.value -> 'ids' ? 'broker') <> 2 THEN
        RAISE EXCEPTION 'verify: both plans hold the closed broker data and not the broker data itself';
    END IF;
    IF to_regprocedure('edge_bff.data_scope_conflicts(text, bigint)') IS NOT NULL
       AND EXISTS (SELECT 1 FROM edge_bff.plans p, LATERAL edge_bff.data_scope_conflicts(p.plan_key, NULL) c) THEN
        RAISE EXCEPTION 'verify: a plan clashes with the restricted-plan rule (20261119_030)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key IN ('alerts.example', 'broker_pnl.example', 'corp_actions.example', 'leaderboard.example', 'pattern_scan.example');
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key IN ('alerts.example', 'broker_pnl.example', 'corp_actions.example', 'leaderboard.example', 'pattern_scan.example');
-- DELETE FROM edge_bff.capabilities WHERE capability_key IN ('alerts.example', 'broker_pnl.example', 'corp_actions.example', 'leaderboard.example', 'pattern_scan.example');
-- UPDATE edge_bff.plan_capabilities c SET value = jsonb_set(c.value, '{ids}', (c.value -> 'ids') - 'broker_closed')
-- FROM edge_bff.plans p WHERE p.plan_key = c.plan_key AND (p.is_default OR p.for_guests) AND c.capability_key = 'terminal.dataset';
-- COMMIT;
