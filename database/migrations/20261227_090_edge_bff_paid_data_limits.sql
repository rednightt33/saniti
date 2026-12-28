-- EDGE, EXEC-LIVE-PARITY (UD954, the user 2026-12-27: "Naikkan batas Paid", to the question "1.500 berkas per jam dan 2.000 MB per hari"): the data
-- limits of the sold plans. ERRORS M1504: at 300 files an hour (decision D6, 20261118_002) a Paid account was refused after some twenty minutes of
-- pages, stocks and timeframes, since a stock is five files and the pages once are about sixty.
--
--   terminal.files_per_hour      300 -> 1500 files
--   terminal.megabytes_per_day   500 -> 2000 megabytes
--
-- The limits on stocks (terminal.tickers_per_hour 60, terminal.tickers_per_day 200), which are what stops a mass download (UD24), stay. The default
-- plan stays as it is (one stock, examples). Who changes is derived, no plan is named: every sold plan (not the visitors', not the default, not one
-- that holds '*').
--
-- Two values of existing rows; no table, right or index changes. Refuses when the values are not the ones it replaces, so a second run is refused.
-- Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
CREATE TEMP TABLE sold ON COMMIT DROP AS
SELECT p.plan_key FROM edge_bff.plans p
WHERE NOT p.for_guests AND NOT p.is_default
  AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = '*');

DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM sold) OR EXISTS (
        SELECT 1 FROM sold s CROSS JOIN (VALUES ('terminal.files_per_hour', '300'), ('terminal.megabytes_per_day', '500')) AS o(k, v)
        WHERE NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = s.plan_key AND h.capability_key = o.k AND h.value = o.v::jsonb)) THEN
        RAISE EXCEPTION 'a sold plan does not hold 300 files an hour and 500 MB a day: this migration ran already, or the limits were changed';
    END IF;
END $preflight$;

UPDATE edge_bff.plan_capabilities h SET value = n.v::jsonb, version = h.version + 1, updated_at = now()
FROM sold s, (VALUES ('terminal.files_per_hour', '1500'), ('terminal.megabytes_per_day', '2000')) AS n(k, v)
WHERE h.plan_key = s.plan_key AND h.capability_key = n.k;

DO $verify$
BEGIN
    IF EXISTS (
        SELECT 1 FROM sold s CROSS JOIN (VALUES ('terminal.files_per_hour', '1500'), ('terminal.megabytes_per_day', '2000')) AS n(k, v)
        WHERE NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = s.plan_key AND h.capability_key = n.k AND h.value = n.v::jsonb)) THEN
        RAISE EXCEPTION 'verify: every sold plan holds 1500 files an hour and 2000 MB a day';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body):
-- BEGIN;
-- UPDATE edge_bff.plan_capabilities h SET value = o.v::jsonb, version = h.version + 1, updated_at = now()
-- FROM edge_bff.plans p, (VALUES ('terminal.files_per_hour', '300'), ('terminal.megabytes_per_day', '500')) AS o(k, v)
-- WHERE p.plan_key = h.plan_key AND NOT p.for_guests AND NOT p.is_default AND h.capability_key = o.k;
-- COMMIT;
