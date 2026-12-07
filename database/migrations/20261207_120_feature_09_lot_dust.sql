-- EDGE, EXEC-BROKER-PNL, check C1207-G03 (fix round of 2026-12-07; NOT APPLIED: it needs the user's go, then
-- `refresh_feature_09` through the publisher's next run): a broker-side that sold everything it held is flat.
-- Feature 05 stores some lots with float noise (BRPT broker AD Domestic, Regular, 2026-10-28: 74.99999999999999 bought,
-- 39.99999999999999 sold), so the walk's inventory after a full sell was about 1e-14 lots, not 0: the side kept its
-- average cost and the status uw or pf (inv_lots > 0) while its lots were published as 0.0. It counted in n_uw / n_pf
-- (the "Underwater x of y" cell) and in the meta's holding, and could set nearest_cost (YTD IMPC 748.88 instead of
-- 752.14). 22 (20D) to 104 (YTD) such sides on the beta's publication of 2026-12-07.
--
-- The walk clears a holding a sell leaves below 1e-6 lots (inventory 0, average cost 0): a millionth of a lot, far below
-- the least anyone holds (a share, 0.01 lot; a basis factor makes lots fractional, never below a share) and far above the
-- float dust of a sum of lots. Every test of the lots held downstream (the status, the unrealized value,
-- feature_09_stock_figures' held_lots / held_cost / unrealized, refresh_feature_09's holding) then reads an exact 0. The
-- same number is LOT_DUST in the page's model (apps/edge-bff/broker_pnl/src/model.ts walk), which the broker-pnl-worker
-- imports; tests/model.test.ts compares the two.
--
-- Only feature_09_walk_step changes (the IF after a sell). The stored positions change at the next refresh_feature_09:
-- the publisher's stamp holds the md5 of the Feature 09 functions, so its next run refreshes. Forward-only; rollback block
-- at the end.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '1min';

DO $preflight$
DECLARE
    src text;
BEGIN
    IF to_regprocedure('public.feature_09_walk_step(double precision[], double precision, double precision, boolean)') IS NULL THEN
        RAISE EXCEPTION 'feature_09_walk_step is missing: apply 20261206_001 first';
    END IF;
    src := (SELECT prosrc FROM pg_proc WHERE oid = 'public.feature_09_walk_step(double precision[], double precision, double precision, boolean)'::regprocedure);
    IF position('IF inv = 0 THEN' in src) = 0 THEN
        RAISE EXCEPTION 'feature_09_walk_step is not the version of 20261206_001 (its zero test changed already?)';
    END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.feature_09_walk_step(s double precision[], n double precision, px double precision, up boolean)
RETURNS double precision[]
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE
AS $function$
DECLARE
    inv double precision := s[1];
    avg double precision := s[2];
    q double precision;
    m double precision;
    v double precision;
BEGIN
    -- CONTRACT section 4, the prototype's compute() (edge-broker-pnl-final.html 1370-1374), in this order of operations:
    -- s = {1 inv, 2 avg, 3 buy_lots, 4 buy_value, 5 sell_lots, 6 sell_value, 7 realized, 8 dip_buy, 9 dip_sell,
    --      10 rally_buy, 11 rally_sell, 12 net_value}
    IF n > 0 THEN
        avg := (avg * inv + px * n) / (inv + n);
        inv := inv + n;
        s[3] := s[3] + n;
        s[4] := s[4] + n * px * 100;
    ELSIF n < 0 THEN
        q := -n;
        s[5] := s[5] + q;
        s[6] := s[6] + q * px * 100;
        m := least(q, inv);                  -- a sell beyond the lots held moves nothing past them
        s[7] := s[7] + m * (px - avg) * 100;
        inv := inv - m;
        IF inv < 1e-6 THEN                   -- check C1207-G03: the float dust of a full sell holds nothing (LOT_DUST)
            inv := 0;
            avg := 0;
        END IF;
    END IF;
    v := abs(n) * px * 100;
    IF n > 0 THEN
        IF up THEN s[10] := s[10] + v; ELSE s[8] := s[8] + v; END IF;
    ELSIF n < 0 THEN
        IF up THEN s[11] := s[11] + v; ELSE s[9] := s[9] + v; END IF;
    END IF;
    s[12] := s[12] + n * px * 100;
    s[1] := inv;
    s[2] := avg;
    RETURN s;
END
$function$;
COMMENT ON FUNCTION public.feature_09_walk_step(double precision[], double precision, double precision, boolean) IS
    'EXEC-BROKER-PNL: one session of the broker-side walk (the state transition of feature_09_walk); a sell that leaves less than 1e-6 lots clears the holding (check C1207-G03).';

DO $verify$
DECLARE
    src text := (SELECT prosrc FROM pg_proc WHERE oid = 'public.feature_09_walk_step(double precision[], double precision, double precision, boolean)'::regprocedure);
    s double precision[];
BEGIN
    IF position('IF inv < 1e-6 THEN' in src) = 0 OR position('IF inv = 0 THEN' in src) > 0 THEN
        RAISE EXCEPTION 'feature_09_walk_step does not clear the float dust of a full sell';
    END IF;
    -- 35 lots bought at 960, 34.99999999999999 sold at 900: nothing held, no cost; 0.5 lot bought stays held
    s := public.feature_09_walk_step(public.feature_09_walk_step('{0,0,0,0,0,0,0,0,0,0,0,0}', 35, 960, true), -34.99999999999999, 900, false);
    IF s[1] <> 0 OR s[2] <> 0 THEN
        RAISE EXCEPTION 'feature_09_walk_step left % lots at cost % after a full sell', s[1], s[2];
    END IF;
    s := public.feature_09_walk_step('{0,0,0,0,0,0,0,0,0,0,0,0}', 0.5, 980, true);
    IF s[1] <> 0.5 OR s[2] <> 980 THEN
        RAISE EXCEPTION 'feature_09_walk_step lost a holding of half a lot';
    END IF;
END
$verify$;

COMMIT;

-- Rollback (manual, only with the user's approval): re-create feature_09_walk_step from 20261206_001 (its test after a
-- sell `IF inv = 0 THEN avg := 0; END IF;`) and its comment; the next publisher run refreshes the stored positions.
