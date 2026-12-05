-- EDGE, EXEC-BROKER-PNL P4 (the user's go 2026-12-05: "setuju UD126, go P0 sampai P6"; UD123: built on the beta first,
-- the tab released in the release file and no plan holding it until the user releases it, as Corporate Actions was;
-- UD126 / 1B: Custom periods on the main page are the beta's only): the Broker P&L tab's capabilities.
--
--   broker_pnl.view         opens the real tab (edge-bff /api/v1/broker_pnl: its files, the aggregate of a filter and a
--                           stock's window; app/broker_pnl.py). NO plan holds it: the admin through '*' only, until the
--                           user decides who sees it (a later migration adds plan rows)
--   broker_pnl.criterion    which Accumulation criteria of the page the account may use (an items family: release kind
--                           broker_pnl_criterion, catalog/broker_pnl_criteria.json; the user 2026-12-05: one place to
--                           add a criterion or change its numbers). NO plan holds it: '*' holds every criterion; the
--                           plan that later holds broker_pnl.view holds this with {"stages": ["released"]}, so a lab
--                           criterion stays on the beta
--   broker_pnl_lab.custom   computes the main page for a custom period (edge-bff /api/v1/broker_pnl_lab/custom). NO plan
--                           holds it. Its family broker_pnl_lab is one of principal.BETA_ONLY_TABS: on the live site no
--                           one holds it, '*' included, and its route answers 404 NOT_FOUND
--
-- What it changes where:
-- - the beta (EDGE_MULTIUSER off): nothing; the configured owner holds '*' (both keys);
-- - the live site: nothing while `live` runs a commit whose catalog/releases.json does not list the tab `broker_pnl`;
--   once it does, the admin sees the tab and every other account sees it locked ("not in your plan"), visitors too; the
--   Custom periods of the main page stay off there for everyone.
-- No example capability yet (UD123's one-day example comes with the release). No data_scope: the tab reads the
-- publisher's page files and the Terminal's bundle of one ticker (whose own plan checks apply).
--
-- Expand only: three new capabilities, no plan row; an older edge-bff reads none of it. Refuses a second run.
-- Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.capabilities') IS NULL OR to_regclass('edge_bff.plan_capabilities') IS NULL THEN
        RAISE EXCEPTION 'the EDGE plan catalog is missing: apply 20261117_003 first';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.capabilities
               WHERE capability_key IN ('broker_pnl.view', 'broker_pnl.criterion', 'broker_pnl_lab.custom')) THEN
        RAISE EXCEPTION 'a Broker P&L capability exists: this migration ran already';
    END IF;
END $preflight$;

INSERT INTO edge_bff.capabilities(capability_key, kind, unit, means, display_name) VALUES
    ('broker_pnl.view', 'flag', NULL, 'Opens the real Broker P&L tab.', 'Broker P&L'),
    ('broker_pnl.criterion', 'items', NULL, 'Which Accumulation criteria of the Broker P&L page the account may use.',
     'Broker P&L criteria'),
    ('broker_pnl_lab.custom', 'flag', NULL,
     'Computes the Broker P&L main page for a custom period of dates (the beta site only).', 'Broker P&L custom period');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key IN ('broker_pnl.view', 'broker_pnl_lab.custom')
        AND kind = 'flag' AND data_scope IS NULL) <> 2 THEN
        RAISE EXCEPTION 'verify: broker_pnl.view and broker_pnl_lab.custom are flags without a data scope';
    END IF;
    IF (SELECT count(*) FROM edge_bff.capabilities WHERE capability_key = 'broker_pnl.criterion' AND kind = 'items'
        AND data_scope IS NULL) <> 1 THEN
        RAISE EXCEPTION 'verify: broker_pnl.criterion is an items family without a data scope';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.plan_capabilities
               WHERE capability_key LIKE 'broker\_pnl.%' OR capability_key LIKE 'broker\_pnl\_lab.%') THEN
        RAISE EXCEPTION 'verify: no plan holds a Broker P&L capability (the admin only, UD123)';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the tab then answers "not in your plan" to everyone but '*'):
-- BEGIN;
-- DELETE FROM edge_bff.user_capability_overrides WHERE capability_key IN ('broker_pnl.view', 'broker_pnl.criterion', 'broker_pnl_lab.custom');
-- DELETE FROM edge_bff.plan_capabilities WHERE capability_key IN ('broker_pnl.view', 'broker_pnl.criterion', 'broker_pnl_lab.custom');
-- DELETE FROM edge_bff.capabilities WHERE capability_key IN ('broker_pnl.view', 'broker_pnl.criterion', 'broker_pnl_lab.custom');
-- COMMIT;
