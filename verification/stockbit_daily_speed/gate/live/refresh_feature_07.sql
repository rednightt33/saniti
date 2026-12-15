CREATE OR REPLACE FUNCTION public.refresh_feature_07(p_ticker text, p_from date DEFAULT NULL::date)
 RETURNS bigint
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_range_start date;
    v_rows bigint;
BEGIN
    IF p_ticker IS NULL THEN
        RAISE EXCEPTION 'refresh_feature_07 needs a ticker';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('refresh_feature_07:' || p_ticker, 0));
    -- 400 sessions before p_from: the deepest need is 272 (252 baseline of U3, whose oldest value needs the 20 sessions of
    -- its ADV20); the ratio's rank needs 252 + 5 + 4 plus every session without a ratio it skips, so the margin keeps a
    -- daily refresh equal to a full one while fewer than 128 such sessions fall in the year (tested in R4)
    IF p_from IS NOT NULL THEN
        SELECT CASE WHEN count(*) = 400 THEN min(d) END INTO v_range_start
        FROM (SELECT DISTINCT trade_date AS d FROM public."Feature_06_Foreign_Domestic"
              WHERE ticker = p_ticker AND trade_date < p_from ORDER BY d DESC LIMIT 400) AS prior;
    END IF;

    DELETE FROM public."Feature_07_Radar_Measure" WHERE ticker = p_ticker AND (p_from IS NULL OR trade_date >= p_from);

    WITH sess AS (
        SELECT trade_date, row_number() OVER (ORDER BY trade_date) AS s
        FROM (SELECT DISTINCT trade_date FROM public."Feature_06_Foreign_Domestic"
              WHERE ticker = p_ticker AND (v_range_start IS NULL OR trade_date >= v_range_start)) AS d
    ), reg AS (
        SELECT trade_date, foreign_buy_1d AS fb, foreign_sell_1d AS fs, domestic_buy_1d AS db
        FROM public."Feature_06_Foreign_Domestic"
        WHERE ticker = p_ticker AND market_board = 'Regular' AND (v_range_start IS NULL OR trade_date >= v_range_start)
    ), f3 AS (
        SELECT date AS trade_date, total_buy_value AS tb3, institutional_net_value AS inst, retail_net_value AS ret
        FROM public."Feature_03_Stock_Broker_Daily"
        WHERE ticker = p_ticker AND market_board = 'Regular' AND (v_range_start IS NULL OR date >= v_range_start)
    ), daily AS (
        SELECT ss.trade_date, ss.s, r.trade_date IS NOT NULL AS active,
               (r.trade_date IS NOT NULL AND c.trade_date IS NULL) AS no_f3,
               coalesce(r.fb, 0) - coalesce(r.fs, 0) AS f, coalesce(r.fb, 0) + coalesce(r.db, 0) AS t,
               coalesce(c.tb3, 0) AS tb3, coalesce(c.inst, 0) AS inst, coalesce(c.ret, 0) AS ret
        FROM sess AS ss
        LEFT JOIN reg AS r ON r.trade_date = ss.trade_date
        LEFT JOIN f3 AS c ON c.trade_date = ss.trade_date
    ), w1 AS (
        SELECT d.*,
               CASE WHEN d.s >= 5 THEN first_value(d.trade_date) OVER w5 END AS s5_from,
               CASE WHEN d.s >= 5 THEN sum(d.f) OVER w5 END AS f5,
               CASE WHEN d.s >= 5 THEN sum(d.t) OVER w5 END AS t5,
               CASE WHEN d.s >= 5 THEN count(*) FILTER (WHERE d.f > 0) OVER w5 END AS buy5,
               CASE WHEN d.s >= 5 THEN max(d.f) OVER w5 END AS fmax5,
               CASE WHEN d.s >= 5 THEN array_agg(d.f) OVER w5 END AS fw5,
               CASE WHEN d.s >= 5 THEN array_agg(d.trade_date) OVER w5 END AS dw5,
               -- QA 2026-11-14: the broker-class measures only from a window whose every Regular session has its
               -- Feature 03 row (a missing row would make a partial window look whole)
               CASE WHEN d.s >= 5 AND NOT bool_or(d.no_f3) OVER w5 THEN sum(d.inst) OVER w5 END AS inst5,
               CASE WHEN d.s >= 5 AND NOT bool_or(d.no_f3) OVER w5 THEN sum(d.ret) OVER w5 END AS ret5,
               CASE WHEN d.s >= 5 AND NOT bool_or(d.no_f3) OVER w5 THEN sum(d.tb3) OVER w5 END AS tb35,
               CASE WHEN d.s >= 5 AND NOT bool_or(d.no_f3) OVER w5 THEN count(*) FILTER (WHERE d.inst > 0) OVER w5 END AS ibuy5,
               CASE WHEN d.s >= 21 THEN avg(d.t) OVER p20 END AS adv20
        FROM daily AS d
        WINDOW w5 AS (ORDER BY d.s ROWS BETWEEN 4 PRECEDING AND CURRENT ROW),
               p20 AS (ORDER BY d.s ROWS BETWEEN 20 PRECEDING AND 1 PRECEDING)
    ), w2 AS (
        SELECT w.*,
               CASE WHEN w.t5 > 0 THEN (100 * w.f5 / w.t5)::double precision END AS r5,
               CASE WHEN w.t > 0 THEN (100 * w.f / w.t)::double precision END AS u1,
               CASE WHEN w.adv20 > 0 THEN (100 * w.f / w.adv20)::double precision END AS u3,
               CASE WHEN w.tb35 > 0 THEN (100 * (w.inst5 - w.ret5) / w.tb35)::double precision END AS fl34,
               CASE WHEN w.tb35 > 0 THEN (100 * w.inst5 / w.tb35)::double precision END AS ishare
        FROM w1 AS w
    ), w3 AS (
        SELECT w.*,
               lag(w.r5, 5) OVER o AS r5_prev,
               lag(w.fl34, 5) OVER o AS fl34_prev,
               count(w.f5) OVER b AS n5, avg(w.f5::double precision) OVER b AS m5, stddev_samp(w.f5::double precision) OVER b AS sd5,
               array_agg(w.f5::double precision) OVER b AS h5,
               array_agg(w.u1) OVER b AS hu1, array_agg(w.u3) OVER b AS hu3,
               count(w.f) OVER b AS nn, array_agg(w.f::double precision) OVER b AS hn
        FROM w2 AS w
        WINDOW o AS (ORDER BY w.s), b AS (ORDER BY w.s ROWS BETWEEN 252 PRECEDING AND 1 PRECEDING)
    ), rv AS (
        -- the ratio's own history: the 252 most recent previous sessions that have a ratio. A session whose 5-session
        -- window has no Regular buying at all (only Nego or Tunai trades) has no ratio and is skipped, as a suspension is
        -- ("A1 ok"); counted as missing it would void the rank for a whole year (ARKO, BNBR on 2026-11-03).
        SELECT v.s, CASE WHEN count(*) OVER b2 = 252 THEN public.feature_07_below_percentile(v.r5, array_agg(v.r5) OVER b2, 252) END AS pr5
        FROM w2 AS v WHERE v.r5 IS NOT NULL
        WINDOW b2 AS (ORDER BY v.s ROWS BETWEEN 252 PRECEDING AND 1 PRECEDING)
    ), w5 AS (
        SELECT w.*, rv.pr5, lag(rv.pr5, 5) OVER (ORDER BY w.s) AS pr5_prev
        FROM w3 AS w LEFT JOIN rv ON rv.s = w.s
    )
    INSERT INTO public."Feature_07_Radar_Measure" (trade_date, ticker, s5_from, foreign_net_1d, total_buy_1d,
        total_buy_5d, foreign_net_5d, foreign_ratio_5d, buy_days_5d, foreign_net_5d_pct252, foreign_net_5d_z252,
        foreign_ratio_5d_pct252, foreign_ratio_5d_prev, foreign_ratio_5d_change, foreign_ratio_5d_pct252_prev,
        foreign_ratio_5d_pct252_change, foreign_net_5d_max_day, foreign_net_5d_max_date,
        inst_net_5d, retail_net_5d, fl34_5d, fl34_5d_prev, inst_share_5d, inst_buy_days_5d,
        adv20_prev, foreign_ratio_1d, net_vs_adv20, rz_foreign_ratio_1d, rz_net_vs_adv20, net_1d_pct252)
    SELECT x.trade_date, p_ticker, x.s5_from, x.f, x.t,
           x.t5, x.f5, x.r5, x.buy5,
           CASE WHEN x.n5 = 252 THEN public.feature_07_below_percentile(x.f5::double precision, x.h5, 252) END,
           CASE WHEN x.n5 = 252 AND x.sd5 > 0 THEN (x.f5::double precision - x.m5) / x.sd5 END,
           x.pr5, x.r5_prev, x.r5 - x.r5_prev, x.pr5_prev, x.pr5 - x.pr5_prev,
           x.fmax5,
           (SELECT x.dw5[i] FROM generate_subscripts(x.fw5, 1) AS i WHERE x.fw5[i] = x.fmax5 ORDER BY i DESC LIMIT 1),
           x.inst5, x.ret5, x.fl34, x.fl34_prev, x.ishare, x.ibuy5,
           x.adv20, x.u1, x.u3,
           public.feature_07_robust_z(x.u1, x.hu1, 200),
           public.feature_07_robust_z(x.u3, x.hu3, 200),
           CASE WHEN x.nn = 252 THEN public.feature_07_below_percentile(x.f::double precision, x.hn, 252) END
    FROM w5 AS x
    WHERE x.active AND (p_from IS NULL OR x.trade_date >= p_from);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RETURN v_rows;
END
$function$
