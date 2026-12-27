-- EDGE, EXEC-LIVE-PARITY stage 2 (the user 2026-12-27: "yang ada di live nanti hanya new screener, old screener tidak ada" and, of the five rights
-- below, "kita jalankan aja dulu yang ini"): the new Screener as a released tab, with what a plan may do there as rows of the plan.
--
--   screener2.example         flag    its example: the ready-made screen Golden Cross on the newest data (a visitor's and a Free account's)
--   screener2.teaser          flag    the locked card, for a plan with neither the tab nor the example (no plan holds it today)
--   screener2.run_presets     flag    opens any ready-made screen; without it only the one the page opens on
--   screener2.change_filters  flag    adds, changes and combines conditions and filters, saves screens and opens them
--   screener2.rows            limit   the stocks shown of a screen's answer; no row: all of them
--   screener2.conditions      limit   the conditions of one screen (the service's own most: 20)
--   screener2.saved_screens   limit   the saved screens
--
-- The plan rows are derived from what each plan holds of the current Screener, no plan is named: a plan that opens it (screener.view: Paid) opens
-- the new one with every ready-made screen, its own filters, 20 conditions and 50 saved screens, and all stocks; a plan that sees its example
-- (screener.example: visitors and Free) sees the new one's. The current Screener's rows stay: the beta and an older live site read them.
-- To change what a plan may do later: change its row (the audited step; the page and the server follow at the next request, no deploy).
--
-- What it changes where: the live site on older code lists no tab screener2, so it refuses every one of these keys to everyone; the beta's admin
-- holds '*'. The code of this commit opens the tab by these rows.
--
-- Expand only: seven capabilities, their plan rows, and the display name of screener2.view (the live site has one Screener). Refuses a second run.
-- Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'screener2.view') THEN
        RAISE EXCEPTION 'screener2.view is missing: apply 20261226_010_edge_bff_screener2_capability first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key LIKE 'screener2.%' AND capability_key <> 'screener2.view') THEN
        RAISE EXCEPTION 'the new Screener rights exist: this migration ran already';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key = 'screener.view')
       OR NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key = 'screener.example') THEN
        RAISE EXCEPTION 'no plan holds the current Screener or its example: the new rows have nothing to follow';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('screener2.example', 'flag', NULL, 'Shows the new Screener''s example: one ready-made screen on the newest data, nothing to press.', 'Screener example'),
    ('screener2.teaser', 'flag', NULL, 'Keeps the new Screener in the menu and shows its lock page (sign in or upgrade) to a plan that cannot open it. Without it, and without the view and the example, the tab is absent.', 'Screener locked card'),
    ('screener2.run_presets', 'flag', NULL, 'Opens any ready-made screen of the new Screener; without it only the one the page opens on.', 'Ready-made screens'),
    ('screener2.change_filters', 'flag', NULL, 'Adds, changes and combines conditions and filters in the new Screener, and saves and opens own screens.', 'Your own conditions and filters'),
    ('screener2.rows', 'limit', 'stocks', 'The stocks shown of a screen''s answer, the largest companies first; without it all of them.', 'Stocks shown per screen'),
    ('screener2.conditions', 'limit', 'conditions', 'The conditions of one screen in the new Screener.', 'Conditions per screen'),
    ('screener2.saved_screens', 'limit', 'saved screens', 'The screens an account keeps in the new Screener.', 'Saved screens');
UPDATE edge_bff.capabilities SET display_name = 'Screener' WHERE capability_key = 'screener2.view';

INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT h.plan_key, c.capability_key, c.value::jsonb
FROM edge_bff.plan_capabilities h CROSS JOIN (VALUES ('screener2.view', 'true'), ('screener2.run_presets', 'true'),
    ('screener2.change_filters', 'true'), ('screener2.conditions', '20'), ('screener2.saved_screens', '50')) AS c(capability_key, value)
WHERE h.capability_key = 'screener.view' AND h.value = 'true'::jsonb;

INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT h.plan_key, 'screener2.example', 'true' FROM edge_bff.plan_capabilities h
WHERE h.capability_key = 'screener.example' AND h.value = 'true'::jsonb
  AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities v WHERE v.plan_key = h.plan_key AND v.capability_key = 'screener2.view');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key LIKE 'screener2.%') <> 8 THEN
        RAISE EXCEPTION 'verify: the new Screener has eight capabilities';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities o WHERE o.capability_key = 'screener.view' AND o.value = 'true'::jsonb
               AND (SELECT count(*) FROM edge_bff.plan_capabilities n WHERE n.plan_key = o.plan_key AND n.capability_key LIKE 'screener2.%') <> 5) THEN
        RAISE EXCEPTION 'verify: a plan that opens the current Screener holds the five rows of the new one';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities e WHERE e.capability_key = 'screener2.example'
               AND EXISTS (SELECT 1 FROM edge_bff.plan_capabilities v WHERE v.plan_key = e.plan_key AND v.capability_key IN ('*', 'screener2.view', 'screener2.change_filters'))) THEN
        RAISE EXCEPTION 'verify: the example is held only by a plan that does not open the tab';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the tab is then absent for every plan):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key LIKE 'screener2.%' AND capability_key <> 'screener2.view';
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'screener2.%';
-- DELETE FROM edge_bff.capabilities WHERE capability_key LIKE 'screener2.%' AND capability_key <> 'screener2.view';
-- UPDATE edge_bff.capabilities SET display_name = 'New Screener' WHERE capability_key = 'screener2.view';
-- COMMIT;
