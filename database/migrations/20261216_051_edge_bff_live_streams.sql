-- EDGE, EXEC-IDX-REDIS-PILOT tahap 2 and EXEC-SYNC-15DES SY15 (the user 2026-12-16: "Opsi A"): the number of live-price
-- streams an account may hold at once becomes a right of the plan, so the load test of 1,000 streams runs on one test
-- account with an audited, temporary override instead of a code change, and a plan may hold another number later.
--
--   terminal.live_streams   limit   the most streams of /api/v1/live/bars the account holds at once (each a held
--                                   connection); the code's ceiling is apps/edge-bff/app/live_prices.STREAMS_CEILING,
--                                   which no plan or override can raise; no row reads the code's default, 6
--
-- The plan rows: every plan an account can be on (not the visitors' plan, not a plan that holds '*') gets 6, the value
-- the code held until now (MAX_STREAMS_PER_OWNER), so nothing changes for anyone. The visitors' plan holds no stream (a
-- visitor reads the hourly candle, a plain request).
--
-- What it changes where: nothing until an edge-bff of this commit reads it; then the same 6 from the plan's row.
-- Expand only: one capability and its plan rows. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.capabilities') IS NULL OR to_regclass('edge_bff.plan_capabilities') IS NULL THEN
        RAISE EXCEPTION 'the EDGE plan catalog is missing: apply 20261117_003 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'terminal.live_streams') THEN
        RAISE EXCEPTION 'terminal.live_streams exists: this migration ran already';
    END IF;
    IF (SELECT count(*) FROM edge_bff.plans WHERE for_guests) <> 1 THEN
        RAISE EXCEPTION 'one guest plan is expected (20261119_070)';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('terminal.live_streams', 'limit', 'streams',
     'The most live-price streams the account holds at once (each a held connection of the Terminal).', 'Live price streams');

-- every plan of accounts: not the visitors' plan, not a plan that holds everything
INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value)
SELECT p.plan_key, 'terminal.live_streams', '6'::jsonb
FROM edge_bff.plans p
WHERE NOT p.for_guests
  AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = '*');

DO $verify$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM edge_bff.capabilities WHERE capability_key = 'terminal.live_streams' AND kind = 'limit') THEN
        RAISE EXCEPTION 'verify: the limit terminal.live_streams exists';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities t JOIN edge_bff.plans p USING (plan_key)
               WHERE t.capability_key = 'terminal.live_streams' AND p.for_guests) THEN
        RAISE EXCEPTION 'verify: the visitors'' plan holds no stream';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key = 'terminal.live_streams' AND value <> '6'::jsonb) THEN
        RAISE EXCEPTION 'verify: every plan row holds 6, the value of the code until now';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the code's default 6 applies again):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'terminal.live_streams';
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key = 'terminal.live_streams';
-- DELETE FROM edge_bff.capabilities WHERE capability_key = 'terminal.live_streams';
-- COMMIT;
