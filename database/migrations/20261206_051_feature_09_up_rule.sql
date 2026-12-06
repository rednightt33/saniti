-- EDGE, EXEC-BROKER-PNL, ERRORS M593 (the user's decision UD131, 2026-12-06: "A (saran saya): hari baru dihitung naik
-- kalau beli bersihnya minimal Rp1. Aturan ini dipakai sama di Postgres, halaman, dan service baru."): the up share
-- (Feature_09_Broker_Stock.up_share) counts a session as up when the group's net value is at least 1 rupiah, not above 0.
-- On a session where every trade was at one price the group's true net is exactly 0 rupiah; its float sum is about
-- +-1e-7 with a sign that depends on the order of the terms (PostgreSQL hashes, the broker-pnl-worker sums in broker
-- order), so the two disagreed on 9 of 1,976,577 values (dev job e404d718). The same constant is UP_MIN_NET in the page's
-- model (apps/edge-bff/broker_pnl/src/model.ts), which the broker-pnl-worker imports; a test compares the two.
--
-- Only feature_09_stock_figures changes (one comparison) and the catalog text of up_share. The stored figures change at
-- the next refresh_feature_09: the publisher's stamp holds the md5 of the Feature 09 functions, so its next run refreshes.
-- Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '1min';

DO $preflight$
DECLARE
    src text;
BEGIN
    IF to_regprocedure('public.feature_09_stock_figures(date, text, text[], text[], text[], text)') IS NULL THEN
        RAISE EXCEPTION 'feature_09_stock_figures is missing: apply 20261206_001 first';
    END IF;
    src := (SELECT prosrc FROM pg_proc WHERE oid = 'public.feature_09_stock_figures(date, text, text[], text[], text[], text)'::regprocedure);
    IF position('FILTER (WHERE g.v > 0) AS up' in src) = 0 THEN
        RAISE EXCEPTION 'feature_09_stock_figures is not the version of 20261206_001 (its up count changed already?)';
    END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.feature_09_stock_figures(p_as_of date, p_period text, p_investors text[], p_shows text[],
                                                p_brokers text[] DEFAULT NULL, p_behaviour text DEFAULT 'all')
RETURNS TABLE (ticker text, investor_key text, show_key text, period_start date, sides integer, n_uw integer, n_pf integer,
               uw_loss double precision, uw_cost double precision, pf_gain double precision, pf_cost double precision,
               realized double precision, nearest_cost double precision, loss_d double precision, loss_f double precision,
               gain_d double precision, gain_f double precision, held_lots double precision, held_cost double precision,
               unrealized double precision, group_net_lots double precision, net_value double precision,
               traded_value double precision, up_share double precision, corr double precision,
               price_change double precision, last_close double precision)
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, public
SET jit = off
SET enable_nestloop = off
AS $function$
#variable_conflict use_column
BEGIN
    -- the prototype's compute() per stock (AUDIT.md F-12..F-23) over the Position rows of one period: the broker-sides
    -- of the brokers asked (a code: both sides; CODE-D or CODE-F: one side) and the behaviour asked, per investor key
    -- (all, D, F) and show key (all, uw, pf). The status counts, losses, gains and costs read every side of the investor
    -- key; realized, lots held, cost held, unrealized, group net lots, net value and the daily group net only the sides
    -- of the show key (all: every side). Every step is materialized once and joined on equal keys only (a side's keys
    -- come from LATERAL VALUES, not from a join on OR): on dev a plan that ran a step again per stock took 88 s. The
    -- per-side sums run in (broker, investor type) order; the daily sums are hashed (their order moves only the last bits
    -- of Corr.; an up day is a group net of at least 1 rupiah, UD131, so the order of a sum whose true value is 0 cannot
    -- flip it, ERRORS M593); no JIT (its compilation cost more than the query on the local rehearsal); no nested loop
    -- but the LATERAL ones (every join here is of whole steps: a nested loop is only chosen on a wrong row estimate).
    RETURN QUERY
    WITH p AS MATERIALIZED (
        SELECT x.ticker, x.broker, x.investor_type, x.status, x.inv_lots, x.avg_cost, x.buy_lots, x.sell_lots,
               x.realized_value, x.net_value, x.unrealized_value, x.day_index, x.day_net_value
        FROM public."Feature_09_Broker_Position" AS x
        WHERE x.as_of = p_as_of AND x.period_key = p_period
          AND (p_brokers IS NULL OR cardinality(p_brokers) = 0 OR x.broker = ANY (p_brokers)
               OR x.broker || '-' || x.investor_type = ANY (p_brokers))
          AND (p_behaviour IS NULL OR p_behaviour = 'all' OR x.behaviour = p_behaviour)
    ), pk AS MATERIALIZED (       -- each side under every key pair it belongs to; `ins`: the show key reads it
        SELECT p.ticker, p.broker, p.investor_type, p.status, p.inv_lots, p.avg_cost, p.buy_lots, p.sell_lots,
               p.realized_value, p.net_value, p.unrealized_value, a.ik, b.sk, (b.sk = 'all' OR b.sk = p.status) AS ins
        FROM p CROSS JOIN LATERAL (VALUES ('all'), (p.investor_type)) AS a(ik)
        CROSS JOIN LATERAL (SELECT DISTINCT k AS sk FROM unnest(p_shows) AS k) AS b
        WHERE a.ik = ANY (p_investors)
    ), base AS MATERIALIZED (
        SELECT q.ticker, q.ik, q.sk,
               count(*)::integer AS sides,
               (count(*) FILTER (WHERE q.status = 'uw'))::integer AS n_uw,
               (count(*) FILTER (WHERE q.status = 'pf'))::integer AS n_pf,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'uw'), 0) AS uw_loss,
               coalesce(sum(q.inv_lots * 100 * q.avg_cost ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'uw'), 0) AS uw_cost,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'pf'), 0) AS pf_gain,
               coalesce(sum(q.inv_lots * 100 * q.avg_cost ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'pf'), 0) AS pf_cost,
               coalesce(sum(q.realized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins), 0) AS realized,
               min(q.avg_cost) FILTER (WHERE q.status = 'uw') AS nearest_cost,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'uw' AND q.investor_type = 'D'), 0) AS loss_d,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'uw' AND q.investor_type = 'F'), 0) AS loss_f,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'pf' AND q.investor_type = 'D'), 0) AS gain_d,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'pf' AND q.investor_type = 'F'), 0) AS gain_f,
               coalesce(sum(q.inv_lots ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins AND q.inv_lots > 0), 0) AS held_lots,
               coalesce(sum(q.inv_lots * q.avg_cost ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins AND q.inv_lots > 0), 0) AS held_cost,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins AND q.inv_lots > 0), 0) AS unrealized,
               coalesce(sum(q.buy_lots - q.sell_lots ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins), 0) AS group_net_lots,
               coalesce(sum(q.net_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins), 0) AS net_value
        FROM pk AS q
        GROUP BY q.ticker, q.ik, q.sk
    ), cells AS MATERIALIZED (    -- per stock, investor type, status and session: the sides' net value of that session
        SELECT p.ticker, p.investor_type, p.status, d.i::integer AS i, sum(d.v) AS v
        FROM p CROSS JOIN LATERAL unnest(p.day_index, p.day_net_value) AS d(i, v)
        GROUP BY p.ticker, p.investor_type, p.status, d.i
    ), gd AS MATERIALIZED (       -- per stock, key pair and session: the group's net value (the sides the show key reads)
        SELECT c.ticker, a.ik, b.sk, c.i, sum(c.v) AS v
        FROM cells AS c CROSS JOIN LATERAL (VALUES ('all'), (c.investor_type)) AS a(ik)
        CROSS JOIN LATERAL (VALUES ('all'), (c.status)) AS b(sk)
        WHERE a.ik = ANY (p_investors) AND b.sk = ANY (p_shows)
        GROUP BY c.ticker, a.ik, b.sk, c.i
    ), ser AS MATERIALIZED (      -- the stock's series of the period
        SELECT s.ticker, s.period_start, s.sessions, s.traded_value, s.price_change, s.last_close, s.daily_return,
               s.daily_traded_value
        FROM public."Feature_09_Broker_Series" AS s
        WHERE s.as_of = p_as_of AND s.period_key = p_period
    ), sd AS MATERIALIZED (       -- one row per stock and session: its return and traded value
        SELECT ser.ticker, (d.o - 1)::integer AS i, d.r, d.tv
        FROM ser CROSS JOIN LATERAL unnest(ser.daily_return, ser.daily_traded_value) WITH ORDINALITY AS d(r, tv, o)
    ), sx AS MATERIALIZED (       -- Corr.'s sessions (a traded value and a return) and the sums of x, per stock
        SELECT sd.ticker, count(*) AS n, sum(sd.r) AS sx, sum(sd.r * sd.r) AS sxx
        FROM sd WHERE sd.tv > 0 AND sd.r IS NOT NULL
        GROUP BY sd.ticker
    ), sy AS MATERIALIZED (       -- the sums of y = group net / traded value over those sessions, and the up days; a
        SELECT g.ticker, g.ik, g.sk,  -- session without the group's net adds 0 to every sum (the prototype's sums)
               count(*) FILTER (WHERE g.v >= 1) AS up,      -- UD131: a net of at least 1 rupiah (M593)
               sum(g.v / sd.tv) FILTER (WHERE sd.tv > 0 AND sd.r IS NOT NULL) AS sy,
               sum((g.v / sd.tv) * (g.v / sd.tv)) FILTER (WHERE sd.tv > 0 AND sd.r IS NOT NULL) AS syy,
               sum(sd.r * (g.v / sd.tv)) FILTER (WHERE sd.tv > 0 AND sd.r IS NOT NULL) AS sxy
        FROM gd AS g JOIN sd ON sd.ticker = g.ticker AND sd.i = g.i
        GROUP BY g.ticker, g.ik, g.sk
    ), st AS MATERIALIZED (       -- up share and Corr. (Pearson of the daily return and y), per stock and key pair
        SELECT b.ticker, b.ik, b.sk, coalesce(y.up, 0)::double precision / ser.sessions AS up_share, x.n, x.sx, x.sxx,
               coalesce(y.sy, 0) AS sy, coalesce(y.syy, 0) AS syy, coalesce(y.sxy, 0) AS sxy
        FROM base AS b JOIN ser ON ser.ticker = b.ticker
        LEFT JOIN sx AS x ON x.ticker = b.ticker
        LEFT JOIN sy AS y ON y.ticker = b.ticker AND y.ik = b.ik AND y.sk = b.sk
    )
    SELECT b.ticker, b.ik, b.sk, ser.period_start, b.sides, b.n_uw, b.n_pf, b.uw_loss, b.uw_cost, b.pf_gain, b.pf_cost,
           b.realized, b.nearest_cost, b.loss_d, b.loss_f, b.gain_d, b.gain_f, b.held_lots, b.held_cost, b.unrealized,
           b.group_net_lots, b.net_value, ser.traded_value, st.up_share,
           CASE WHEN st.n >= 20 AND st.sxx - st.sx * st.sx / st.n > 0 AND st.syy - st.sy * st.sy / st.n > 0
                THEN (st.sxy - st.sx * st.sy / st.n) / sqrt((st.sxx - st.sx * st.sx / st.n) * (st.syy - st.sy * st.sy / st.n)) END,
           ser.price_change, ser.last_close
    FROM base AS b JOIN ser ON ser.ticker = b.ticker
    LEFT JOIN st ON st.ticker = b.ticker AND st.ik = b.ik AND st.sk = b.sk
    ORDER BY b.ticker, b.ik, b.sk;
END
$function$;

UPDATE public."Feature_Catalog"
SET calculation = 'count(daily group net >= 1 rupiah) / sessions',
    definition = 'Share of the period''s sessions on which the group (sides of the show key) bought on net, by at least 1 rupiah.',
    validation_evidence = validation_evidence || ARRAY['database/migrations/20261206_051_feature_09_up_rule.sql']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE is_active AND feature_table = 'Feature_09_Broker_Stock' AND feature_column = 'up_share'
  AND calculation = 'count(daily group net > 0) / sessions';

UPDATE public."Column_Catalog"
SET source_column_or_expression = 'count(daily group net >= 1 rupiah) / sessions',
    definition = 'Share of the period''s sessions on which the group (sides of the show key) bought on net, by at least 1 rupiah.',
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261206_051_feature_09_up_rule.sql']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'Feature_09_Broker_Stock' AND column_name = 'up_share'
  AND source_column_or_expression = 'count(daily group net > 0) / sessions';

DO $verify$
DECLARE
    src text := (SELECT prosrc FROM pg_proc WHERE oid = 'public.feature_09_stock_figures(date, text, text[], text[], text[], text)'::regprocedure);
BEGIN
    IF position('FILTER (WHERE g.v >= 1) AS up' in src) = 0 OR position('g.v > 0' in src) > 0 THEN
        RAISE EXCEPTION 'feature_09_stock_figures does not count an up day at a net of at least 1 rupiah';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public."Feature_Catalog" WHERE is_active AND feature_table = 'Feature_09_Broker_Stock'
                   AND feature_column = 'up_share' AND calculation = 'count(daily group net >= 1 rupiah) / sessions')
       OR NOT EXISTS (SELECT 1 FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'Feature_09_Broker_Stock'
                   AND column_name = 'up_share' AND source_column_or_expression = 'count(daily group net >= 1 rupiah) / sessions') THEN
        RAISE EXCEPTION 'the catalog rows of up_share were not updated';
    END IF;
END
$verify$;

COMMIT;

-- Rollback (manual, only with the user's approval): re-create feature_09_stock_figures from 20261206_001 (its up count
-- `count(*) FILTER (WHERE g.v > 0) AS up`) and set the two catalog texts back to 'count(daily group net > 0) / sessions'
-- and the definition without "by at least 1 rupiah"; the next publisher run refreshes the stored figures.
