-- EDGE Pattern Scan, the candles of a stored scan (EXEC-CHART-PATTERNS CP241; the user 2026-12-26: "ketika kita klik satu ticker dan kita
-- klik ticker yang lain ... take some time to load data yang di chartnya ... saya mau prosesnya instan kalau bisa", "ok" to the candles
-- kept since the scan; verification/pattern_scan/CONTRACT.md section 4): for each stock with a pattern in the newest stored result of a
-- timeframe and profile, the candles its chart's first view needs, packed by the pattern-worker (apps/edge-bff/shared/candle-pack.ts). A store,
-- not a source of answers: edge-bff reads it beside its requests into memory (after a start, and when another site stored a newer result) and
-- answers the page from memory only (PAGE_PERFORMANCE.md section 7.2: no request of a person reads a price from the database). One new table in the operational schema edge_bff,
-- used by edge_bff_runtime only (apps/edge-bff/app/pattern_scan.py); the publication's prices, not a person's. A stock's row leaves with
-- its result; edge-bff keeps the packs of the newest result only (about 2 KB a stock).
-- Expand only: a build before this change never reads or writes it, so the live site runs on it unchanged; the build with this change runs
-- before it too (no candles kept: the chart reads the stock's published files as before). Refuses a second run. Forward-only; rollback
-- block at the end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.pattern_scan_results') IS NULL OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edge_bff_runtime') THEN
        RAISE EXCEPTION 'the pattern scan tables or role are missing: apply 20261217_020 first';
    END IF;
    IF to_regclass('edge_bff.pattern_scan_candles') IS NOT NULL THEN
        RAISE EXCEPTION 'edge_bff.pattern_scan_candles exists: this migration ran already';
    END IF;
END $preflight$;

CREATE TABLE edge_bff.pattern_scan_candles (
    result_id bigint NOT NULL REFERENCES edge_bff.pattern_scan_results (result_id) ON DELETE CASCADE,
    ticker text NOT NULL CHECK (ticker ~ '^[A-Z0-9][A-Z0-9.-]{0,19}$'),
    pack bytea NOT NULL CONSTRAINT pattern_scan_candles_size CHECK (octet_length(pack) <= 65536),
    PRIMARY KEY (result_id, ticker)
);
COMMENT ON TABLE edge_bff.pattern_scan_candles IS 'EDGE Pattern Scan (EXEC-CHART-PATTERNS CP241; verification/pattern_scan/CONTRACT.md section 4): the packed candles of each stock with a pattern in the newest stored result of a timeframe and profile, for the chart''s first view, read into edge-bff''s memory beside its requests; the publication''s, never a person''s.';
COMMENT ON COLUMN edge_bff.pattern_scan_candles.pack IS 'zlib of the JSON the pattern-worker packs (apps/edge-bff/shared/candle-pack.ts CandlePack): t0 the first bar''s key, d the gaps in days or minutes, k the decimals, c the closes as changes, o, h and l against the close.';

REVOKE ALL ON edge_bff.pattern_scan_candles FROM PUBLIC;
GRANT SELECT, INSERT, DELETE ON edge_bff.pattern_scan_candles TO edge_bff_runtime;
DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM unnest(ARRAY['SELECT', 'INSERT', 'DELETE']) AS needed(privilege)
               WHERE NOT has_table_privilege('edge_bff_runtime', 'edge_bff.pattern_scan_candles', privilege)) THEN
        RAISE EXCEPTION 'edge_bff_runtime cannot use edge_bff.pattern_scan_candles';
    END IF;
    IF has_table_privilege('edge_bff_runtime', 'edge_bff.pattern_scan_candles', 'UPDATE, TRUNCATE, REFERENCES, TRIGGER') THEN
        RAISE EXCEPTION 'edge_bff_runtime has more than edge_bff.pattern_scan_candles needs';
    END IF;
    IF has_table_privilege('public', 'edge_bff.pattern_scan_candles', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
        RAISE EXCEPTION 'PUBLIC can use edge_bff.pattern_scan_candles';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; the chart then reads the published files as before):
-- BEGIN;
-- DROP TABLE edge_bff.pattern_scan_candles;
-- COMMIT;
