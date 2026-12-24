-- EDGE Pattern Scan, the 15m timeframe (EXEC-CHART-PATTERNS PS-R3, CP63; the user 2026-12-18: "15", and the decision
-- recorded with it: 15m added with the same engine, the worker loads the intraday-15m file, the hourly scan scans 15m too;
-- verification/pattern_scan/CONTRACT.md sections 2 and 4): the stored results and the port's events of a 15m scan.
-- Migration 20261217_020 allowed the timeframes 1D, 4h and 1h only (a CHECK on each table); edge-bff with 15m in
-- app/pattern_scan.py TIMEFRAMES stores a 15m scan and claims it for the hourly scan, which that CHECK refuses.
-- What it changes: the timeframe CHECK of edge_bff.pattern_scan_results and of edge_bff.pattern_scan_events allows '15m'
-- besides '1D', '4h' and '1h'. No row, column, index, role or grant changes.
-- Expand only: the set of timeframes grows; the edge-bff build before this change (the live site's) writes 1D, 4h and 1h
-- only and runs on it unchanged. Apply it before the edge-bff build with 15m deploys (until then that build stores no 15m
-- result: a Screen of 15m is answered from memory, the hourly scan leaves 15m out and logs
-- pattern_scan_timeframe_not_storable). Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
DECLARE t text;
BEGIN
    IF to_regclass('edge_bff.pattern_scan_results') IS NULL OR to_regclass('edge_bff.pattern_scan_events') IS NULL THEN
        RAISE EXCEPTION 'the Pattern Scan tables are missing: apply 20261217_020 first';
    END IF;
    FOREACH t IN ARRAY ARRAY['pattern_scan_results', 'pattern_scan_events'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = ('edge_bff.' || t)::regclass AND conname = t || '_timeframe_check'
                       AND contype = 'c') THEN
            RAISE EXCEPTION 'edge_bff.% has no constraint %_timeframe_check (20261217_020 names it so)', t, t;
        END IF;
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = ('edge_bff.' || t)::regclass AND conname = t || '_timeframe_check'
                   AND pg_get_constraintdef(oid) LIKE '%15m%') THEN
            RAISE EXCEPTION 'edge_bff.% allows 15m already: this migration ran already', t;
        END IF;
    END LOOP;
END $preflight$;

ALTER TABLE edge_bff.pattern_scan_results
    DROP CONSTRAINT pattern_scan_results_timeframe_check,
    ADD CONSTRAINT pattern_scan_results_timeframe_check CHECK (timeframe IN ('1D', '4h', '1h', '15m'));
ALTER TABLE edge_bff.pattern_scan_events
    DROP CONSTRAINT pattern_scan_events_timeframe_check,
    ADD CONSTRAINT pattern_scan_events_timeframe_check CHECK (timeframe IN ('1D', '4h', '1h', '15m'));

DO $verify$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['pattern_scan_results', 'pattern_scan_events'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = ('edge_bff.' || t)::regclass AND conname = t || '_timeframe_check'
                       AND contype = 'c' AND convalidated AND pg_get_constraintdef(oid) LIKE '%''1D''%' AND pg_get_constraintdef(oid) LIKE '%''4h''%'
                       AND pg_get_constraintdef(oid) LIKE '%''1h''%' AND pg_get_constraintdef(oid) LIKE '%''15m''%') THEN
            RAISE EXCEPTION 'verify: edge_bff.% allows 1D, 4h, 1h and 15m', t;
        END IF;
    END LOOP;
    IF NOT has_table_privilege('edge_bff_runtime', 'edge_bff.pattern_scan_results', 'INSERT')
       OR NOT has_table_privilege('edge_bff_runtime', 'edge_bff.pattern_scan_events', 'INSERT') THEN
        RAISE EXCEPTION 'verify: edge_bff_runtime still writes both tables';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; refused while a 15m row is stored: delete those first):
-- BEGIN;
-- ALTER TABLE edge_bff.pattern_scan_events DROP CONSTRAINT pattern_scan_events_timeframe_check,
--     ADD CONSTRAINT pattern_scan_events_timeframe_check CHECK (timeframe IN ('1D', '4h', '1h'));
-- ALTER TABLE edge_bff.pattern_scan_results DROP CONSTRAINT pattern_scan_results_timeframe_check,
--     ADD CONSTRAINT pattern_scan_results_timeframe_check CHECK (timeframe IN ('1D', '4h', '1h'));
-- COMMIT;
