-- EXEC-MCAP M1, second step (user go 2026-12-14: "1A 2A 3A 4A Jalankan."): validate the two checks 20261214_001 added
-- NOT VALID on Price_Stock_Indonesia_IDX. VALIDATE scans the table (1.46 million rows, 543 MB, M0 job e4950ac5) under
-- SHARE UPDATE EXCLUSIVE, which does not block reads or writes; in 20261214_001 the scan would have run under the ACCESS
-- EXCLUSIVE lock of ALTER TABLE ADD COLUMN. Every row is NULL in the new columns when this runs, so both checks hold.
-- Rollback: none needed (ALTER TABLE ... DROP CONSTRAINT removes a check).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';
ALTER TABLE public."Price_Stock_Indonesia_IDX" VALIDATE CONSTRAINT "Price_Stock_Indonesia_IDX_market_cap_check";
ALTER TABLE public."Price_Stock_Indonesia_IDX" VALIDATE CONSTRAINT "Price_Stock_Indonesia_IDX_free_float_check";
DO $verify$
BEGIN
    IF (SELECT count(*) FROM pg_constraint
        WHERE conrelid = 'public."Price_Stock_Indonesia_IDX"'::regclass AND convalidated
          AND conname IN ('Price_Stock_Indonesia_IDX_market_cap_check', 'Price_Stock_Indonesia_IDX_free_float_check')) <> 2 THEN
        RAISE EXCEPTION 'The market cap checks are not validated';
    END IF;
END
$verify$;
COMMIT;
