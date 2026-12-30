-- The alerts of coins (EXEC-COIN-ALERTS, go user 2026-12-30: "A"): edge_bff.alerts and edge_bff.alert_events take the code of an
-- instrument that is not an IDX security too, CLASS:CODE (CRYPTO:BTC), the rule `asset` of
-- apps/edge-bff/catalog/instrument_codes.json, as edge_bff.terminal_drawings does since 20261225_031; and an alert takes the
-- timeframe 30m, which a coin's chart has (edge-bff lets a stock's alert have the seven it had).
-- scripts/tests/test_instrument_codes.py holds the two patterns of this file equal to the JSON.
--
-- Expand only: the live site on older code writes IDX codes and its seven timeframes alone and is unaffected; it lists the
-- owner's alerts of its own site only. Refuses a second run. Forward-only; rollback block at the end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';
DO $preflight$
DECLARE
    t record;
BEGIN
    FOR t IN SELECT * FROM (VALUES ('edge_bff.alerts', 'alerts_ticker_check'), ('edge_bff.alert_events', 'alert_events_ticker_check')) AS v(tbl, con)
    LOOP
        IF to_regclass(t.tbl) IS NULL THEN
            RAISE EXCEPTION '% is missing', t.tbl;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = to_regclass(t.tbl) AND conname = t.con
                       AND pg_get_constraintdef(oid) = 'CHECK ((ticker ~ ''^[A-Z0-9]{1,12}$''::text))') THEN
            RAISE EXCEPTION '%: the check % is not the IDX-only rule (this migration ran already, or the table changed)', t.tbl, t.con;
        END IF;
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'edge_bff.alerts'::regclass AND conname = 'alerts_timeframe_check') THEN
        RAISE EXCEPTION 'edge_bff.alerts: the check alerts_timeframe_check is missing';
    END IF;
END $preflight$;

-- NOT VALID, then VALIDATE: the new check is added without reading the table under its exclusive lock, and the rows are
-- read afterwards under a lock that lets writes go on. Every stored row satisfies the old rule, hence the new one.
ALTER TABLE edge_bff.alerts DROP CONSTRAINT alerts_ticker_check;
ALTER TABLE edge_bff.alerts ADD CONSTRAINT alerts_ticker_check
    CHECK (ticker ~ '^[A-Z0-9]{1,12}$' OR ticker ~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$') NOT VALID;
ALTER TABLE edge_bff.alerts VALIDATE CONSTRAINT alerts_ticker_check;
COMMENT ON CONSTRAINT alerts_ticker_check ON edge_bff.alerts IS
    'An IDX code or an asset code CLASS:CODE (apps/edge-bff/catalog/instrument_codes.json).';
ALTER TABLE edge_bff.alert_events DROP CONSTRAINT alert_events_ticker_check;
ALTER TABLE edge_bff.alert_events ADD CONSTRAINT alert_events_ticker_check
    CHECK (ticker ~ '^[A-Z0-9]{1,12}$' OR ticker ~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$') NOT VALID;
ALTER TABLE edge_bff.alert_events VALIDATE CONSTRAINT alert_events_ticker_check;
COMMENT ON CONSTRAINT alert_events_ticker_check ON edge_bff.alert_events IS
    'An IDX code or an asset code CLASS:CODE (apps/edge-bff/catalog/instrument_codes.json).';
ALTER TABLE edge_bff.alerts DROP CONSTRAINT alerts_timeframe_check;
ALTER TABLE edge_bff.alerts ADD CONSTRAINT alerts_timeframe_check
    CHECK (timeframe IN ('5m', '15m', '30m', '1h', '4h', '1D', '1W', '1M')) NOT VALID;
ALTER TABLE edge_bff.alerts VALIDATE CONSTRAINT alerts_timeframe_check;
COMMIT;

-- Rollback (only while no row holds an asset code or 30m; a row with one must go first):
--   BEGIN;
--   ALTER TABLE edge_bff.alerts DROP CONSTRAINT alerts_ticker_check,
--       ADD CONSTRAINT alerts_ticker_check CHECK (ticker ~ '^[A-Z0-9]{1,12}$'),
--       DROP CONSTRAINT alerts_timeframe_check,
--       ADD CONSTRAINT alerts_timeframe_check CHECK (timeframe IN ('5m', '15m', '1h', '4h', '1D', '1W', '1M'));
--   ALTER TABLE edge_bff.alert_events DROP CONSTRAINT alert_events_ticker_check,
--       ADD CONSTRAINT alert_events_ticker_check CHECK (ticker ~ '^[A-Z0-9]{1,12}$');
--   COMMIT;
