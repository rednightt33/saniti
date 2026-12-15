-- EXEC-STOCKBIT-DAILY-SPEED P1 (the user 2026-12-15: "2. Matikan JIT untuk panggilan kecil yang berulang. - Bentuknya:
-- pengaturan fungsi SET jit = off. Rumusnya tidak berubah sama sekali."; "Jalankan dulu langkah 2 dan 3."):
-- the stockbit-updater round calls refresh_feature_02 and refresh_feature_06 once per ticker (894 a round) and
-- refresh_feature_03_stock_broker_daily once per date. PostgreSQL's JIT compiles each call's query again; on large
-- tickers the compile costs more than it saves. Measured 2026-12-15 on dev (EXPLAIN ANALYZE of each function's query,
-- JIT on then off, 2026-12-11, 12 tickers; EXEC.md EXEC-STOCKBIT-DAILY-SPEED "Hasil P0"):
--   refresh_feature_02  28.7 s -> 21.1 s (1.5-1.8 s of JIT on large tickers)
--   refresh_feature_06   2.87 s -> 1.44 s (0.26-0.37 s of JIT on large tickers)
--   refresh_feature_03    165 ms -> 126 ms per date
-- refresh_feature_05 and the Radar functions never trigger the JIT and keep the default. A full-history rebuild of one
-- ticker (p_from NULL, a backfill) is about 7% slower for Feature 02 without JIT (SKLT 19.8 -> 21.2 s) and 25% faster
-- for Feature 06; kept, as a rebuild is rare.
-- The setting changes how the query is executed, not what it computes: the formulas and the rows are unchanged. It
-- applies to every caller of these functions (the round, the publisher, a backfill) and is restored when the function
-- returns. Forward-only; the way back is ALTER FUNCTION ... RESET jit.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
    IF to_regprocedure('public.refresh_feature_02(text,date)') IS NULL
       OR to_regprocedure('public.refresh_feature_06(text,date)') IS NULL
       OR to_regprocedure('public.refresh_feature_03_stock_broker_daily(date,text[])') IS NULL THEN
        RAISE EXCEPTION 'a round function is missing';
    END IF;
END
$preflight$;

ALTER FUNCTION public.refresh_feature_02(text, date) SET jit = off;
ALTER FUNCTION public.refresh_feature_06(text, date) SET jit = off;
ALTER FUNCTION public.refresh_feature_03_stock_broker_daily(date, text[]) SET jit = off;

DO $check$
DECLARE
    v_missing text;
BEGIN
    SELECT string_agg(p.oid::regprocedure::text, ', ') INTO v_missing
    FROM pg_proc AS p
    WHERE p.oid IN ('public.refresh_feature_02(text,date)'::regprocedure,
                    'public.refresh_feature_06(text,date)'::regprocedure,
                    'public.refresh_feature_03_stock_broker_daily(date,text[])'::regprocedure)
      AND NOT coalesce('jit=off' = ANY (p.proconfig), false);
    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'jit=off not set on %', v_missing;
    END IF;
END
$check$;

COMMIT;
