-- The code of an instrument, where the Terminal keeps one (EXEC-CRYPTO-PAGES T2, go user 2026-12-25: "Go langkah 3").
-- An instrument that is not an IDX security is named CLASS:CODE (CRYPTO:BTC), the rule `asset` of
-- apps/edge-bff/catalog/instrument_codes.json; an IDX code keeps the rule `idx`. scripts/tests/test_instrument_codes.py holds
-- the two patterns of this file equal to the JSON.
--
-- edge_bff.terminal_drawings and edge_bff.terminal_layout_drawings hold the drawings of a chart, per ticker; their checks
-- took an IDX code alone. They now take either rule, so a drawing on a coin's chart is kept as a stock's is. Not changed, on
-- purpose: edge_bff.alerts, edge_bff.alert_events and edge_bff.watchlist_items (no alert or watchlist reads an asset yet).
--
-- Expand only: the live site on older code writes IDX codes alone and is unaffected. Refuses a second run. Forward-only;
-- rollback block at the end (comment). terminal-api's audit table: 20261225_030.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';
DO $preflight$
DECLARE
    t record;
BEGIN
    FOR t IN SELECT * FROM (VALUES ('edge_bff.terminal_drawings', 'terminal_drawings_ticker_check'),
                                   ('edge_bff.terminal_layout_drawings', 'terminal_layout_drawings_ticker_check')) AS v(tbl, con)
    LOOP
        IF to_regclass(t.tbl) IS NULL THEN
            RAISE EXCEPTION '% is missing', t.tbl;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = to_regclass(t.tbl) AND conname = t.con
                       AND pg_get_constraintdef(oid) = 'CHECK ((ticker ~ ''^[A-Z0-9]{1,12}$''::text))') THEN
            RAISE EXCEPTION '%: the check % is not the IDX-only rule (this migration ran already, or the table changed)', t.tbl, t.con;
        END IF;
    END LOOP;
END $preflight$;

-- NOT VALID, then VALIDATE: the new check is added without reading the table under its exclusive lock, and the rows are
-- read afterwards under a lock that lets writes go on. Every stored row satisfies the old rule, hence the new one.
ALTER TABLE edge_bff.terminal_drawings DROP CONSTRAINT terminal_drawings_ticker_check;
ALTER TABLE edge_bff.terminal_drawings ADD CONSTRAINT terminal_drawings_ticker_check
    CHECK (ticker ~ '^[A-Z0-9]{1,12}$' OR ticker ~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$') NOT VALID;
ALTER TABLE edge_bff.terminal_drawings VALIDATE CONSTRAINT terminal_drawings_ticker_check;
COMMENT ON CONSTRAINT terminal_drawings_ticker_check ON edge_bff.terminal_drawings IS
    'An IDX code or an asset code CLASS:CODE (apps/edge-bff/catalog/instrument_codes.json).';
ALTER TABLE edge_bff.terminal_layout_drawings DROP CONSTRAINT terminal_layout_drawings_ticker_check;
ALTER TABLE edge_bff.terminal_layout_drawings ADD CONSTRAINT terminal_layout_drawings_ticker_check
    CHECK (ticker ~ '^[A-Z0-9]{1,12}$' OR ticker ~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$') NOT VALID;
ALTER TABLE edge_bff.terminal_layout_drawings VALIDATE CONSTRAINT terminal_layout_drawings_ticker_check;
COMMENT ON CONSTRAINT terminal_layout_drawings_ticker_check ON edge_bff.terminal_layout_drawings IS
    'An IDX code or an asset code CLASS:CODE (apps/edge-bff/catalog/instrument_codes.json).';
COMMIT;

-- Rollback (only while no row holds an asset code; a row with one must go first):
--   BEGIN;
--   ALTER TABLE edge_bff.terminal_drawings DROP CONSTRAINT terminal_drawings_ticker_check,
--       ADD CONSTRAINT terminal_drawings_ticker_check CHECK (ticker ~ '^[A-Z0-9]{1,12}$');
--   ALTER TABLE edge_bff.terminal_layout_drawings DROP CONSTRAINT terminal_layout_drawings_ticker_check,
--       ADD CONSTRAINT terminal_layout_drawings_ticker_check CHECK (ticker ~ '^[A-Z0-9]{1,12}$');
--   COMMIT;
