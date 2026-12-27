-- EDGE, EXEC-LIVE-PARITY stage 3 (the user 2026-12-27: "Agar sama dengan [beta] tidak ada yang disembunyikan semuanya 1:1", Paid "B. Buka semua,
-- termasuk indikator baru", and the go "Mulai tahap 3"): the paid plan opens the pages it had as a locked card or not at all.
--
--   leaderboard.view       flag   the Leaderboard (a capability since 20261207_050, held by no plan; Paid did not see the tab)
--   broker_pnl.view        flag   Broker P&L (since 20261206_050; Paid saw its locked card, broker_pnl.teaser, which goes)
--   broker_pnl.criterion   items  the released Accumulation criteria of that page
--   pattern_scan.view      flag   Pattern Scan (since 20261217_021, a lab tab until this commit)
--   pattern_scan.teaser    flag   NEW: its locked card, for the visitors' plan and the default plan, as Broker P&L's and the Leaderboard's
--
-- Who gets them is derived, no plan is named: every sold plan (not the visitors' plan, not the default plan, not a plan that holds '*') opens the
-- pages; the visitors' and the default plan hold the card.
--
-- WHEN it is applied: together with the live site's move to the commit of stage 5, not before. The live site's older code already lists Broker P&L
-- as released, so broker_pnl.view opens that page to Paid there at once. The beta (the admin holds '*') sees no change.
--
-- One new capability, plan rows added, one kind of row removed (a card beside the page it stands for). Refuses a second run.
-- Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key IN ('leaderboard.view', 'broker_pnl.view', 'broker_pnl.criterion', 'pattern_scan.view')) <> 4 THEN
        RAISE EXCEPTION 'a page''s capability is missing: apply 20261206_050, 20261207_050 and 20261217_021 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'pattern_scan.teaser') THEN
        RAISE EXCEPTION 'pattern_scan.teaser exists: this migration ran already';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plans WHERE for_guests) <> 1 OR (SELECT count(*) FROM edge_bff.plans WHERE is_default) <> 1 THEN
        RAISE EXCEPTION 'one guest plan and one default plan are expected (20261119_070)';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('pattern_scan.teaser', 'flag', NULL, 'Keeps the Pattern Scan tab in the menu and shows its lock page (sign in or upgrade) to a plan that cannot open it. Without it, and without the view and the example, the tab is absent.', 'Pattern Scan locked card');

CREATE TEMP TABLE sold ON COMMIT DROP AS
SELECT p.plan_key FROM edge_bff.plans p
WHERE NOT p.for_guests AND NOT p.is_default
  AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = '*');

INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT s.plan_key, c.capability_key, c.value::jsonb
FROM sold s CROSS JOIN (VALUES ('leaderboard.view', 'true'), ('broker_pnl.view', 'true'), ('broker_pnl.criterion', '{"stages": ["released"]}'),
    ('pattern_scan.view', 'true')) AS c(capability_key, value)
WHERE NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = s.plan_key AND h.capability_key = c.capability_key);

-- a card beside the page it stands for says nothing
DELETE FROM edge_bff.plan_capabilities t USING sold s
WHERE t.plan_key = s.plan_key AND t.capability_key IN ('leaderboard.teaser', 'broker_pnl.teaser');

INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT p.plan_key, 'pattern_scan.teaser', 'true' FROM edge_bff.plans p
WHERE (p.for_guests OR p.is_default)
  AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key IN ('*', 'pattern_scan.view'));

DO $verify$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM sold) OR EXISTS (SELECT 1 FROM sold s CROSS JOIN (VALUES ('leaderboard.view'), ('broker_pnl.view'), ('broker_pnl.criterion'), ('pattern_scan.view')) AS c(k)
               WHERE NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = s.plan_key AND h.capability_key = c.k)) THEN
        RAISE EXCEPTION 'verify: every sold plan opens the Leaderboard, Broker P&L with its criteria, and Pattern Scan';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities t JOIN edge_bff.plan_capabilities v
               ON v.plan_key = t.plan_key AND v.capability_key = split_part(t.capability_key, '.', 1) || '.view'
               WHERE t.capability_key IN ('leaderboard.teaser', 'broker_pnl.teaser', 'pattern_scan.teaser')) THEN
        RAISE EXCEPTION 'verify: a card is held only by a plan that does not open its page';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plan_capabilities t JOIN edge_bff.plans p USING (plan_key)
        WHERE t.capability_key = 'pattern_scan.teaser' AND (p.for_guests OR p.is_default)) <> 2 THEN
        RAISE EXCEPTION 'verify: the visitors'' plan and the default plan hold the Pattern Scan card';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; Paid is back to the Broker P&L card and no Leaderboard or Pattern Scan):
-- BEGIN;
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key IN ('leaderboard.view', 'broker_pnl.view', 'broker_pnl.criterion', 'pattern_scan.view', 'pattern_scan.teaser');
-- INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
-- SELECT p.plan_key, 'broker_pnl.teaser', 'true' FROM edge_bff.plans p WHERE NOT p.for_guests AND NOT p.is_default
--   AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key IN ('*', 'broker_pnl.teaser'));
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'pattern_scan.teaser';
-- DELETE FROM edge_bff.capabilities WHERE capability_key = 'pattern_scan.teaser';
-- COMMIT;
