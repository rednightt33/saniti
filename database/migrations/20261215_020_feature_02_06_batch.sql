-- EXEC-STOCKBIT-DAILY-SPEED B1, UD269 (the user 2026-12-15: "Setuju UD269 sampai 272"; the condition "kita tidak mau
-- mengorbankan kualitas data karena kecepatan", the 1:1 equality gate): Feature 02 and Feature 06 for many tickers in
-- one statement, computing the long look-back statistics only for the rows that are written.
--
-- Root cause (verification/stockbit_daily_speed/REPORT.md section 2.4): refresh_feature_02 and refresh_feature_06
-- evaluate the 252-session history frame for every session of the warm-up and every broker pair of the window, then keep
-- only the rows from p_from; the round calls them once per ticker (894 calls, about 33 + 3.5 minutes).
-- Fix: the same CTEs and expressions, with
--   1. a list of (ticker, p_from) instead of one ticker; every window is partitioned by ticker as well;
--   2. Feature 02 builds the dense grid only for the broker pairs that have a row to write;
--   3. the history frames (ROWS BETWEEN 252|60 PRECEDING AND 1 PRECEDING) become, for the written rows only, the slice
--      [s-252 .. s-1] of the pair's or board's series fed to the same count/avg/stddev_samp/array_agg in session order;
--   4. Feature 06's anchor (the newest stored row before the window) is one ORDER BY trade_date DESC LIMIT 1 probe per
--      board instead of DISTINCT ON over the ticker's whole history.
-- The insert statements are verification/stockbit_daily_speed/gate/f02_final.sql and f06_final.sql (f06 generated from
-- the live function text by mk06_final.py) with the calculated_at column put back. Equality gate steps 1-2
-- (verification/stockbit_daily_speed/gate/GATE.md, 2026-12-15): 0 differing rows against the stored rows for 861/884/894
-- tickers on 1/5/24 dates and the whole history of 21 young and 12 mature tickers, and against the live functions'
-- queries on 62 cases each (EXCEPT ALL both ways, every column but calculated_at; floats bit for bit).
--
-- feature_02_insert / feature_06_insert take the source, target (and anchor) tables as parameters so one formula text
-- serves the stock tables, the shadow tables of the gate's steps 3-4 and later the INDEX tables (B3). They delete and
-- lock nothing. refresh_feature_02_batch / refresh_feature_06_batch take the same per-ticker advisory locks as the
-- one-ticker functions (in ticker order), delete from p_from and insert into the public tables.
-- refresh_feature_02 and refresh_feature_06 are unchanged (expand-only: the live site and the gate's shadow round still
-- run them). scripts/tests/test_feature_batch_formula.py fails when either changes without this formula following.
--
-- Settings: jit off (EXEC-STOCKBIT-DAILY-SPEED P0), enable_mergejoin off (a merge join on (ticker, date) with the broker
-- keys as a join filter removed 2.8 M rows for 4 tickers; hashing on all five keys took 45 ms), no parallel workers.
--
-- Shadow tables (gate steps 3-4): schema shadow, UNLOGGED copies of the two tables' columns, written only by the round
-- in FEATURE_BATCH_MODE=SHADOW and compared with the public rows; not exposed to the AI or the pages.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
    IF to_regprocedure('public.refresh_feature_02(text,date)') IS NULL
       OR to_regprocedure('public.refresh_feature_06(text,date)') IS NULL THEN
        RAISE EXCEPTION 'refresh_feature_02 or refresh_feature_06 is missing';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'feature_02_empirical_midrank_percentile') THEN
        RAISE EXCEPTION 'feature_02_empirical_midrank_percentile is missing';
    END IF;
    IF to_regprocedure('public.feature_02_insert(text[],date[],regclass,regclass)') IS NOT NULL
       OR to_regprocedure('public.refresh_feature_02_batch(text[],date[])') IS NOT NULL THEN
        RAISE EXCEPTION 'the batch functions already exist';
    END IF;
END
$preflight$;

-- the tickers and dates of one batch: same length, no NULL or repeated ticker (a repeated ticker would write its rows twice)
CREATE FUNCTION public.feature_batch_check(p_tickers text[], p_from date[])
RETURNS void
LANGUAGE plpgsql
IMMUTABLE
AS $function$
BEGIN
    IF p_tickers IS NULL OR cardinality(p_tickers) = 0 THEN
        RAISE EXCEPTION 'a feature batch needs at least one ticker';
    END IF;
    IF cardinality(p_from) IS DISTINCT FROM cardinality(p_tickers) THEN
        RAISE EXCEPTION 'a feature batch needs one start date per ticker (% tickers, % dates)',
            cardinality(p_tickers), cardinality(p_from);
    END IF;
    IF array_position(p_tickers, NULL) IS NOT NULL THEN
        RAISE EXCEPTION 'a feature batch has a NULL ticker';
    END IF;
    IF (SELECT count(DISTINCT t) FROM unnest(p_tickers) AS t) <> cardinality(p_tickers) THEN
        RAISE EXCEPTION 'a feature batch repeats a ticker';
    END IF;
END
$function$;

CREATE FUNCTION public.feature_02_insert(p_tickers text[], p_from date[], p_source regclass, p_target regclass)
RETURNS bigint
LANGUAGE plpgsql
SET jit = off
SET enable_mergejoin = off
SET max_parallel_workers_per_gather = 0
AS $function$
DECLARE
    v_rows bigint;
BEGIN
    PERFORM public.feature_batch_check(p_tickers, p_from);
    EXECUTE format($q$
INSERT INTO %2$s (
    date, ticker, broker, investor_type, market_board, broker_classification,
    buy_value_1d, sell_value_1d, net_value_1d,
    buy_lots_1d, sell_lots_1d, net_lots_1d,
    net_value_5d, net_value_20d, net_value_60d,
    net_lots_5d, net_lots_20d, net_lots_60d,
    buy_days_20d, sell_days_20d, active_days_20d,
    stock_trading_days_20d, buy_day_ratio_20d, buy_share_active_days_20d,
    buy_days_60d, sell_days_60d, active_days_60d,
    stock_trading_days_60d, buy_day_ratio_60d, buy_share_active_days_60d,
    net_value_zscore_20d, net_value_zscore_60d,
    net_value_percentile_20d, net_value_percentile_60d,
    positive_net_value_20d, largest_buy_day_20d,
    largest_buy_day_share_20d, calculated_at
)
WITH tick AS MATERIALIZED (
    SELECT t.ticker, t.p_from,
           (SELECT CASE WHEN count(*) = 311 THEN min(d) END
            FROM (SELECT DISTINCT f.trade_date AS d FROM %1$s f
                  WHERE f.ticker = t.ticker AND f.trade_date < t.p_from ORDER BY d DESC LIMIT 311) AS prior) AS range_start
    FROM (SELECT * FROM unnest($1::text[], $2::date[])) AS t(ticker, p_from)
),
daily AS MATERIALIZED (
    SELECT f.trade_date AS date, f.ticker, f.broker, f.investor_type, f.market_board,
           f.buy_value, f.sell_value, f.buy_lots, f.sell_lots,
           f.buy_value - f.sell_value AS net_value, f.buy_lots - f.sell_lots AS net_lots, tick.p_from
    FROM tick JOIN %1$s AS f
      ON f.ticker = tick.ticker AND f.trade_date >= coalesce(tick.range_start, '-infinity'::date)
),
calendar AS MATERIALIZED (
    SELECT ticker, date, row_number() OVER (PARTITION BY ticker ORDER BY date) AS day_no
    FROM (SELECT DISTINCT ticker, date FROM daily) AS available
),
pairs AS (
    -- only the broker pairs that have a row to write (the function computed every pair of the window)
    SELECT DISTINCT ticker, broker, investor_type, market_board FROM daily WHERE p_from IS NULL OR date >= p_from
),
dense AS (
    SELECT calendar.ticker, calendar.date, calendar.day_no, pairs.broker,
           pairs.investor_type, pairs.market_board,
           coalesce(daily.net_value, 0) AS net_value,
           coalesce(daily.net_lots, 0) AS net_lots,
           CASE WHEN daily.date IS NOT NULL
                     AND (daily.buy_value > 0 OR daily.sell_value > 0
                          OR daily.buy_lots > 0 OR daily.sell_lots > 0)
                THEN 1 ELSE 0 END AS active,
           daily.date IS NOT NULL AND (daily.p_from IS NULL OR daily.date >= daily.p_from) AS written,
           daily.buy_value, daily.sell_value, daily.buy_lots, daily.sell_lots,
           daily.net_value AS d_net_value, daily.net_lots AS d_net_lots
    FROM pairs JOIN calendar USING (ticker)
    LEFT JOIN daily
      ON daily.ticker = pairs.ticker
     AND daily.date = calendar.date
     AND daily.broker = pairs.broker
     AND daily.investor_type = pairs.investor_type
     AND daily.market_board = pairs.market_board
),
rolling AS (
    SELECT dense.*,
           sum(net_value) OVER w5 AS net_value_5_raw,
           sum(net_value) OVER w20 AS net_value_20_raw,
           sum(net_value) OVER w60 AS net_value_60_raw,
           sum(net_lots) OVER w5 AS net_lots_5_raw,
           sum(net_lots) OVER w20 AS net_lots_20_raw,
           sum(net_lots) OVER w60 AS net_lots_60_raw,
           count(*) FILTER (WHERE net_value > 0) OVER w20 AS buy_days_20_raw,
           count(*) FILTER (WHERE net_value < 0) OVER w20 AS sell_days_20_raw,
           sum(active) OVER w20 AS active_days_20_raw,
           count(*) FILTER (WHERE net_value > 0) OVER w60 AS buy_days_60_raw,
           count(*) FILTER (WHERE net_value < 0) OVER w60 AS sell_days_60_raw,
           sum(active) OVER w60 AS active_days_60_raw,
           sum(greatest(net_value, 0)) OVER w20 AS positive_net_20_raw,
           max(net_value) FILTER (WHERE net_value > 0) OVER w20 AS largest_buy_20_raw
    FROM dense
    WINDOW w5 AS (PARTITION BY ticker, broker, investor_type, market_board ORDER BY day_no
                  ROWS BETWEEN 4 PRECEDING AND CURRENT ROW),
           w20 AS (PARTITION BY ticker, broker, investor_type, market_board ORDER BY day_no
                   ROWS BETWEEN 19 PRECEDING AND CURRENT ROW),
           w60 AS (PARTITION BY ticker, broker, investor_type, market_board ORDER BY day_no
                   ROWS BETWEEN 59 PRECEDING AND CURRENT ROW)
),
complete AS MATERIALIZED (
    SELECT rolling.*,
           CASE WHEN day_no >= 5 THEN net_value_5_raw END AS net_value_5d,
           CASE WHEN day_no >= 20 THEN net_value_20_raw END AS net_value_20d,
           CASE WHEN day_no >= 60 THEN net_value_60_raw END AS net_value_60d,
           CASE WHEN day_no >= 5 THEN net_lots_5_raw END AS net_lots_5d,
           CASE WHEN day_no >= 20 THEN net_lots_20_raw END AS net_lots_20d,
           CASE WHEN day_no >= 60 THEN net_lots_60_raw END AS net_lots_60d
    FROM rolling
),
series AS (
    -- one row per written pair: its dense series, element i = session day_no i (the dense grid has every day_no)
    SELECT ticker, broker, investor_type, market_board,
           array_agg(net_value_20d ORDER BY day_no) AS a20,
           array_agg(net_value_60d ORDER BY day_no) AS a60
    FROM complete
    GROUP BY ticker, broker, investor_type, market_board
),
history AS (
    -- the function's window h (ROWS BETWEEN 252 PRECEDING AND 1 PRECEDING) for the written rows only: the frame is the
    -- slice [day_no - 252, day_no - 1] of the pair's series (a slice is cut to the array's bounds, as a frame is cut to
    -- its partition), read in session order by the same aggregates
    SELECT c.*, f.history_20_count, f.history_20_mean, f.history_20_std, f.history_20_values,
           f.history_60_count, f.history_60_mean, f.history_60_std, f.history_60_values
    FROM complete c
    JOIN series s USING (ticker, broker, investor_type, market_board)
    CROSS JOIN LATERAL (
        SELECT count(v20) AS history_20_count,
               avg(v20::double precision) AS history_20_mean,
               stddev_samp(v20::double precision) AS history_20_std,
               array_agg(v20) FILTER (WHERE v20 IS NOT NULL) AS history_20_values,
               count(v60) AS history_60_count,
               avg(v60::double precision) AS history_60_mean,
               stddev_samp(v60::double precision) AS history_60_std,
               array_agg(v60) FILTER (WHERE v60 IS NOT NULL) AS history_60_values
        FROM unnest(s.a20[c.day_no - 252 : c.day_no - 1], s.a60[c.day_no - 252 : c.day_no - 1]) AS u(v20, v60)) f
    WHERE c.written
)
SELECT history.date, history.ticker, history.broker, history.investor_type,
       history.market_board, profile.broker_classification,
       history.buy_value, history.sell_value, history.d_net_value,
       history.buy_lots, history.sell_lots, history.d_net_lots,
       history.net_value_5d, history.net_value_20d, history.net_value_60d,
       history.net_lots_5d, history.net_lots_20d, history.net_lots_60d,
       CASE WHEN day_no >= 20 THEN buy_days_20_raw::smallint END,
       CASE WHEN day_no >= 20 THEN sell_days_20_raw::smallint END,
       CASE WHEN day_no >= 20 THEN active_days_20_raw::smallint END,
       CASE WHEN day_no >= 20 THEN 20::smallint END,
       CASE WHEN day_no >= 20 THEN buy_days_20_raw::double precision / 20 END,
       CASE WHEN day_no >= 20 AND active_days_20_raw > 0
            THEN buy_days_20_raw::double precision / active_days_20_raw END,
       CASE WHEN day_no >= 60 THEN buy_days_60_raw::smallint END,
       CASE WHEN day_no >= 60 THEN sell_days_60_raw::smallint END,
       CASE WHEN day_no >= 60 THEN active_days_60_raw::smallint END,
       CASE WHEN day_no >= 60 THEN 60::smallint END,
       CASE WHEN day_no >= 60 THEN buy_days_60_raw::double precision / 60 END,
       CASE WHEN day_no >= 60 AND active_days_60_raw > 0
            THEN buy_days_60_raw::double precision / active_days_60_raw END,
       CASE WHEN history_20_count = 252 AND history_20_std > 0
            THEN (history.net_value_20d::double precision - history_20_mean)
                 / history_20_std END,
       CASE WHEN history_60_count = 252 AND history_60_std > 0
            THEN (history.net_value_60d::double precision - history_60_mean)
                 / history_60_std END,
       CASE WHEN history_20_count = 252
            THEN public.feature_02_empirical_midrank_percentile(
                history.net_value_20d, history_20_values) END,
       CASE WHEN history_60_count = 252
            THEN public.feature_02_empirical_midrank_percentile(
                history.net_value_60d, history_60_values) END,
       CASE WHEN day_no >= 20 THEN positive_net_20_raw END,
       CASE WHEN day_no >= 20 THEN largest_buy_20_raw END,
       CASE WHEN day_no >= 20 AND positive_net_20_raw > 0
            THEN largest_buy_20_raw::double precision
                 / positive_net_20_raw::double precision END,
       statement_timestamp()
FROM history
LEFT JOIN public."IDX_Broker_Profile" AS profile
  ON profile.broker_code = history.broker
$q$, p_source, p_target) USING p_tickers, p_from;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RETURN v_rows;
END
$function$;

COMMENT ON FUNCTION public.feature_02_insert(p_tickers text[], p_from date[], p_source regclass, p_target regclass) IS
    'EXEC-STOCKBIT-DAILY-SPEED UD269: inserts the Feature 02 rows of each ticker from its p_from (NULL: whole history), read from p_source (Feature 05 rows), into p_target; the formula of refresh_feature_02, history statistics evaluated only for written rows. Locks and deletes nothing.';

CREATE FUNCTION public.feature_06_insert(p_tickers text[], p_from date[], p_source regclass, p_target regclass, p_anchor regclass)
RETURNS bigint
LANGUAGE plpgsql
SET jit = off
SET enable_mergejoin = off
SET max_parallel_workers_per_gather = 0
AS $function$
DECLARE
    v_rows bigint;
BEGIN
    PERFORM public.feature_batch_check(p_tickers, p_from);
    EXECUTE format($q$
INSERT INTO %2$s
WITH tick AS MATERIALIZED (
    SELECT t.ticker, t.p_from,
           (SELECT CASE WHEN count(*) = 312 THEN min(d) END
            FROM (SELECT DISTINCT f.trade_date AS d FROM %1$s f
                  WHERE f.ticker = t.ticker AND f.trade_date < t.p_from ORDER BY d DESC LIMIT 312) AS prior) AS range_start
    FROM (SELECT * FROM unnest($1::text[], $2::date[])) AS t(ticker, p_from)
), base AS MATERIALIZED (
    SELECT f.ticker, f.trade_date, f.market_board,
           sum(f.buy_value) FILTER (WHERE f.investor_type = 'Foreign') AS fb,
           sum(f.sell_value) FILTER (WHERE f.investor_type = 'Foreign') AS fs,
           sum(f.buy_value) FILTER (WHERE f.investor_type = 'Domestic') AS db,
           sum(f.sell_value) FILTER (WHERE f.investor_type = 'Domestic') AS ds,
           sum(f.buy_lots) FILTER (WHERE f.investor_type = 'Foreign') AS fbl,
           sum(f.sell_lots) FILTER (WHERE f.investor_type = 'Foreign') AS fsl,
           sum(f.buy_lots) FILTER (WHERE f.investor_type = 'Domestic') AS dbl,
           sum(f.sell_lots) FILTER (WHERE f.investor_type = 'Domestic') AS dsl,
           sum(f.buy_freq) FILTER (WHERE f.investor_type = 'Foreign') AS bf,
           sum(f.sell_freq) FILTER (WHERE f.investor_type = 'Foreign') AS sf,
           sum(f.buy_freq) FILTER (WHERE f.investor_type = 'Domestic') AS dbf,
           sum(f.sell_freq) FILTER (WHERE f.investor_type = 'Domestic') AS dsf,
           count(f.buy_freq) AS freq_rows,
           bool_or(f.source_balance_gap) AS gap
    FROM tick JOIN %1$s AS f
      ON f.ticker = tick.ticker AND f.trade_date >= coalesce(tick.range_start, '-infinity'::date)
    GROUP BY f.ticker, f.trade_date, f.market_board
), sessions AS (
    SELECT ticker, trade_date, row_number() OVER (PARTITION BY ticker ORDER BY trade_date) AS s
    FROM (SELECT DISTINCT ticker, trade_date FROM base) AS d
), boards AS (
    SELECT DISTINCT ticker, market_board FROM base
), has_freq AS (
    SELECT ticker, coalesce(sum(freq_rows), 0) > 0 AS yes FROM base GROUP BY ticker
), anchor AS (
    SELECT bo.ticker, bo.market_board, a.foreign_anchor, a.domestic_anchor
    FROM boards bo JOIN tick ON tick.ticker = bo.ticker
    CROSS JOIN LATERAL (
        SELECT t.foreign_cumulative_net AS foreign_anchor, t.domestic_cumulative_net AS domestic_anchor
        FROM %3$s AS t
        WHERE t.ticker = bo.ticker AND t.market_board = bo.market_board AND t.trade_date < tick.range_start
        ORDER BY t.trade_date DESC LIMIT 1) a
), dense AS (
    SELECT ss.ticker, tick.p_from, ss.trade_date, ss.s, bo.market_board, b.trade_date IS NOT NULL AS active,
           coalesce(b.gap, false) AS gap,
           coalesce(b.fb, 0) AS fb, coalesce(b.fs, 0) AS fs,
           coalesce(b.db, 0) AS db, coalesce(b.ds, 0) AS ds,
           coalesce(b.fbl, 0) AS fbl, coalesce(b.fsl, 0) AS fsl,
           coalesce(b.dbl, 0) AS dbl, coalesce(b.dsl, 0) AS dsl,
           CASE WHEN b.trade_date IS NULL THEN CASE WHEN hf.yes THEN 0 END WHEN b.freq_rows > 0 THEN coalesce(b.bf, 0) ELSE b.bf END AS bf,
           CASE WHEN b.trade_date IS NULL THEN CASE WHEN hf.yes THEN 0 END WHEN b.freq_rows > 0 THEN coalesce(b.sf, 0) ELSE b.sf END AS sf,
           CASE WHEN b.trade_date IS NULL THEN CASE WHEN hf.yes THEN 0 END WHEN b.freq_rows > 0 THEN coalesce(b.dbf, 0) ELSE b.dbf END AS dbf,
           CASE WHEN b.trade_date IS NULL THEN CASE WHEN hf.yes THEN 0 END WHEN b.freq_rows > 0 THEN coalesce(b.dsf, 0) ELSE b.dsf END AS dsf,
           coalesce(an.foreign_anchor, 0) AS foreign_anchor,
           coalesce(an.domestic_anchor, 0) AS domestic_anchor
    FROM sessions AS ss JOIN tick ON tick.ticker = ss.ticker JOIN boards AS bo ON bo.ticker = ss.ticker
    JOIN has_freq AS hf ON hf.ticker = ss.ticker
    LEFT JOIN base AS b ON b.ticker = ss.ticker AND b.trade_date = ss.trade_date AND b.market_board = bo.market_board
    LEFT JOIN anchor AS an ON an.ticker = ss.ticker AND an.market_board = bo.market_board
), daily AS (
        SELECT d.*, d.fb - d.fs AS f, d.db - d.ds AS dn, d.fb + d.db AS t,
               CASE WHEN d.fb + d.db > 0 THEN (d.fb - d.fs) / (d.fb + d.db) END AS r
        FROM dense AS d
    ), w1 AS (
        SELECT d.*,
               d.foreign_anchor + sum(d.f) OVER (PARTITION BY d.ticker, d.market_board ORDER BY d.s ROWS UNBOUNDED PRECEDING) AS f_cum,
               d.domestic_anchor + sum(d.dn) OVER (PARTITION BY d.ticker, d.market_board ORDER BY d.s ROWS UNBOUNDED PRECEDING) AS d_cum,
               CASE WHEN d.s >= 5 THEN sum(d.f) OVER w5 END AS f5,
               CASE WHEN d.s >= 10 THEN sum(d.f) OVER w10 END AS f10,
               CASE WHEN d.s >= 20 THEN sum(d.f) OVER w20 END AS f20,
               CASE WHEN d.s >= 40 THEN sum(d.f) OVER w40 END AS f40,
               CASE WHEN d.s >= 60 THEN sum(d.f) OVER w60 END AS f60,
               CASE WHEN d.s >= 5 THEN sum(d.dn) OVER w5 END AS d5,
               CASE WHEN d.s >= 10 THEN sum(d.dn) OVER w10 END AS d10,
               CASE WHEN d.s >= 20 THEN sum(d.dn) OVER w20 END AS d20,
               CASE WHEN d.s >= 60 THEN sum(d.dn) OVER w60 END AS d60,
               CASE WHEN d.s >= 5 THEN sum(d.t) OVER w5 END AS t5,
               CASE WHEN d.s >= 20 THEN sum(d.t) OVER w20 END AS t20,
               CASE WHEN d.s >= 5 THEN count(*) FILTER (WHERE d.f > 0) OVER w5 END AS buy5,
               CASE WHEN d.s >= 10 THEN count(*) FILTER (WHERE d.f > 0) OVER w10 END AS buy10,
               CASE WHEN d.s >= 20 THEN count(*) FILTER (WHERE d.f > 0) OVER w20 END AS buy20,
               CASE WHEN d.s >= 40 THEN count(*) FILTER (WHERE d.f > 0) OVER w40 END AS buy40,
               CASE WHEN d.s >= 5 THEN count(*) FILTER (WHERE d.f < 0) OVER w5 END AS sell5,
               CASE WHEN d.s >= 10 THEN count(*) FILTER (WHERE d.f < 0) OVER w10 END AS sell10,
               CASE WHEN d.s >= 20 THEN count(*) FILTER (WHERE d.f < 0) OVER w20 END AS sell20,
               CASE WHEN d.s >= 40 THEN count(*) FILTER (WHERE d.f < 0) OVER w40 END AS sell40,
               CASE WHEN d.s >= 40 THEN sum(d.f) OVER (PARTITION BY d.ticker, d.market_board ORDER BY d.s
                    ROWS BETWEEN 39 PRECEDING AND 20 PRECEDING) END AS f_prev20,
               CASE WHEN d.s >= 80 THEN sum(d.f) OVER (PARTITION BY d.ticker, d.market_board ORDER BY d.s
                    ROWS BETWEEN 79 PRECEDING AND 40 PRECEDING) END AS f_prev40,
               CASE WHEN d.s >= 20 THEN sum(d.r) OVER w20 END AS r20,
               CASE WHEN d.s >= 20 THEN sum(abs(d.r)) OVER w20 END AS ar20,
               CASE WHEN d.s >= 50 THEN sum(d.r) OVER w50 END AS r50,
               CASE WHEN d.s >= 50 THEN sum(abs(d.r)) OVER w50 END AS ar50,
               CASE WHEN d.s >= 20 THEN sum(d.bf) OVER w20 END AS bf20,
               CASE WHEN d.s >= 20 THEN sum(d.sf) OVER w20 END AS sf20,
               CASE WHEN d.s >= 20 THEN sum(d.dbf) OVER w20 END AS dbf20,
               CASE WHEN d.s >= 20 THEN sum(d.dsf) OVER w20 END AS dsf20,
               CASE WHEN d.s >= 25 THEN sum(d.bf) OVER w5 END AS c_bf, CASE WHEN d.s >= 25 THEN sum(d.sf) OVER w5 END AS c_sf,
               CASE WHEN d.s >= 25 THEN sum(d.dbf) OVER w5 END AS c_dbf, CASE WHEN d.s >= 25 THEN sum(d.dsf) OVER w5 END AS c_dsf,
               CASE WHEN d.s >= 25 THEN sum(d.fb) OVER w5 END AS c_fb, CASE WHEN d.s >= 25 THEN sum(d.fs) OVER w5 END AS c_fs,
               CASE WHEN d.s >= 25 THEN sum(d.db) OVER w5 END AS c_db, CASE WHEN d.s >= 25 THEN sum(d.ds) OVER w5 END AS c_ds,
               CASE WHEN d.s >= 25 THEN sum(d.bf) OVER p20 END AS p_bf, CASE WHEN d.s >= 25 THEN sum(d.sf) OVER p20 END AS p_sf,
               CASE WHEN d.s >= 25 THEN sum(d.dbf) OVER p20 END AS p_dbf, CASE WHEN d.s >= 25 THEN sum(d.dsf) OVER p20 END AS p_dsf,
               CASE WHEN d.s >= 25 THEN sum(d.fb) OVER p20 END AS p_fb, CASE WHEN d.s >= 25 THEN sum(d.fs) OVER p20 END AS p_fs,
               CASE WHEN d.s >= 25 THEN sum(d.db) OVER p20 END AS p_db, CASE WHEN d.s >= 25 THEN sum(d.ds) OVER p20 END AS p_ds
        FROM daily AS d
        WINDOW w5 AS (PARTITION BY d.ticker, d.market_board ORDER BY d.s ROWS BETWEEN 4 PRECEDING AND CURRENT ROW),
               w10 AS (PARTITION BY d.ticker, d.market_board ORDER BY d.s ROWS BETWEEN 9 PRECEDING AND CURRENT ROW),
               w20 AS (PARTITION BY d.ticker, d.market_board ORDER BY d.s ROWS BETWEEN 19 PRECEDING AND CURRENT ROW),
               w40 AS (PARTITION BY d.ticker, d.market_board ORDER BY d.s ROWS BETWEEN 39 PRECEDING AND CURRENT ROW),
               w50 AS (PARTITION BY d.ticker, d.market_board ORDER BY d.s ROWS BETWEEN 49 PRECEDING AND CURRENT ROW),
               w60 AS (PARTITION BY d.ticker, d.market_board ORDER BY d.s ROWS BETWEEN 59 PRECEDING AND CURRENT ROW),
               p20 AS (PARTITION BY d.ticker, d.market_board ORDER BY d.s ROWS BETWEEN 24 PRECEDING AND 5 PRECEDING)
    ), w2 AS (
        SELECT w.*,
               CASE WHEN w.s >= 20 AND w.ar20 > 0 THEN 100 * w.r20 / w.ar20 END AS strength20,
               CASE WHEN w.s >= 50 AND w.ar50 > 0 THEN 100 * w.r50 / w.ar50 END AS strength50
        FROM w1 AS w

), w2b AS MATERIALIZED (
    SELECT w.*, lag(w.strength20, 5) OVER (PARTITION BY w.ticker, w.market_board ORDER BY w.s) AS strength20_lag5
    FROM w2 AS w
), series AS (
    SELECT ticker, market_board, array_agg(f5 ORDER BY s) AS a5, array_agg(f10 ORDER BY s) AS a10,
           array_agg(f20 ORDER BY s) AS a20, array_agg(f40 ORDER BY s) AS a40, array_agg(f60 ORDER BY s) AS a60
    FROM w2b GROUP BY ticker, market_board
), w3 AS (
    SELECT w.*, y.*, q.*
    FROM w2b AS w JOIN series sr USING (ticker, market_board)
    CROSS JOIN LATERAL (
        SELECT count(v5) AS n5, avg(v5::double precision) AS m5, stddev_samp(v5::double precision) AS sd5,
               array_agg(v5) FILTER (WHERE v5 IS NOT NULL) AS h5,
               count(v10) AS n10, avg(v10::double precision) AS m10, stddev_samp(v10::double precision) AS sd10,
               array_agg(v10) FILTER (WHERE v10 IS NOT NULL) AS h10,
               count(v20) AS n20, avg(v20::double precision) AS m20, stddev_samp(v20::double precision) AS sd20,
               array_agg(v20) FILTER (WHERE v20 IS NOT NULL) AS h20,
               count(v40) AS n40, avg(v40::double precision) AS m40, stddev_samp(v40::double precision) AS sd40,
               array_agg(v40) FILTER (WHERE v40 IS NOT NULL) AS h40,
               count(v60) AS n60, avg(v60::double precision) AS m60, stddev_samp(v60::double precision) AS sd60,
               array_agg(v60) FILTER (WHERE v60 IS NOT NULL) AS h60
        FROM unnest(sr.a5[w.s - 252 : w.s - 1], sr.a10[w.s - 252 : w.s - 1], sr.a20[w.s - 252 : w.s - 1],
                    sr.a40[w.s - 252 : w.s - 1], sr.a60[w.s - 252 : w.s - 1]) AS u(v5, v10, v20, v40, v60)) y
    CROSS JOIN LATERAL (
        SELECT count(v5) AS q5, avg(v5::double precision) AS qm5, stddev_samp(v5::double precision) AS qsd5,
               array_agg(v5) FILTER (WHERE v5 IS NOT NULL) AS qh5,
               count(v10) AS q10, avg(v10::double precision) AS qm10, stddev_samp(v10::double precision) AS qsd10,
               array_agg(v10) FILTER (WHERE v10 IS NOT NULL) AS qh10,
               count(v20) AS q20, avg(v20::double precision) AS qm20, stddev_samp(v20::double precision) AS qsd20,
               array_agg(v20) FILTER (WHERE v20 IS NOT NULL) AS qh20
        FROM unnest(sr.a5[w.s - 60 : w.s - 1], sr.a10[w.s - 60 : w.s - 1], sr.a20[w.s - 60 : w.s - 1]) AS u(v5, v10, v20)) q
    WHERE w.active AND (w.p_from IS NULL OR w.trade_date >= w.p_from)
)
SELECT x.trade_date, x.ticker, x.market_board,
           x.fb, x.fs, x.f, x.db, x.ds, x.dn, x.f_cum, x.d_cum,
           x.f5, x.f10, x.f20, x.f40, x.f60, x.d5, x.d10, x.d20, x.d60,
           CASE WHEN x.t > 0 THEN (100 * x.f / x.t)::double precision END,
           CASE WHEN x.t5 > 0 THEN (100 * x.f5 / x.t5)::double precision END,
           CASE WHEN x.t20 > 0 THEN (100 * x.f20 / x.t20)::double precision END,
           CASE WHEN x.t > 0 THEN (100 * x.fb / x.t)::double precision END,
           CASE WHEN x.t > 0 THEN (100 * x.fs / x.t)::double precision END,
           x.buy5, x.buy10, x.buy20, x.buy40, x.sell5, x.sell10, x.sell20, x.sell40,
           CASE WHEN x.n5 = 252 AND x.sd5 > 0 THEN (x.f5::double precision - x.m5) / x.sd5 END,
           CASE WHEN x.n10 = 252 AND x.sd10 > 0 THEN (x.f10::double precision - x.m10) / x.sd10 END,
           CASE WHEN x.n20 = 252 AND x.sd20 > 0 THEN (x.f20::double precision - x.m20) / x.sd20 END,
           CASE WHEN x.n40 = 252 AND x.sd40 > 0 THEN (x.f40::double precision - x.m40) / x.sd40 END,
           CASE WHEN x.n60 = 252 AND x.sd60 > 0 THEN (x.f60::double precision - x.m60) / x.sd60 END,
           CASE WHEN x.n5 = 252 THEN public.feature_06_midrank_percentile(x.f5, x.h5, 252) END,
           CASE WHEN x.n10 = 252 THEN public.feature_06_midrank_percentile(x.f10, x.h10, 252) END,
           CASE WHEN x.n20 = 252 THEN public.feature_06_midrank_percentile(x.f20, x.h20, 252) END,
           CASE WHEN x.n40 = 252 THEN public.feature_06_midrank_percentile(x.f40, x.h40, 252) END,
           CASE WHEN x.n60 = 252 THEN public.feature_06_midrank_percentile(x.f60, x.h60, 252) END,
           CASE WHEN x.q5 = 60 AND x.qsd5 > 0 THEN (x.f5::double precision - x.qm5) / x.qsd5 END,
           CASE WHEN x.q10 = 60 AND x.qsd10 > 0 THEN (x.f10::double precision - x.qm10) / x.qsd10 END,
           CASE WHEN x.q20 = 60 AND x.qsd20 > 0 THEN (x.f20::double precision - x.qm20) / x.qsd20 END,
           CASE WHEN x.q5 = 60 THEN public.feature_06_midrank_percentile(x.f5, x.qh5, 60) END,
           CASE WHEN x.q10 = 60 THEN public.feature_06_midrank_percentile(x.f10, x.qh10, 60) END,
           CASE WHEN x.q20 = 60 THEN public.feature_06_midrank_percentile(x.f20, x.qh20, 60) END,
           x.f20 - x.f_prev20,
           x.f40 - x.f_prev40,
           x.strength20, x.strength50, x.strength20 - x.strength20_lag5,
           x.bf, x.sf, x.dbf, x.dsf,
           CASE WHEN x.bf + x.sf > 0 THEN 100.0 * (x.bf - x.sf) / (x.bf + x.sf) END,
           CASE WHEN x.bf20 + x.sf20 > 0 THEN (100 * (x.bf20 - x.sf20) / (x.bf20 + x.sf20))::double precision END,
           CASE WHEN x.bf + x.dbf > 0 THEN 100.0 * x.bf / (x.bf + x.dbf) END,
           CASE WHEN x.sf + x.dsf > 0 THEN 100.0 * x.sf / (x.sf + x.dsf) END,
           CASE WHEN x.bf > 0 THEN (x.fb / x.bf)::double precision END,
           CASE WHEN x.sf > 0 THEN (x.fs / x.sf)::double precision END,
           CASE WHEN x.bf > 0 AND x.sf > 0 AND x.fs > 0 THEN ((x.fb / x.bf) / (x.fs / x.sf))::double precision END,
           CASE WHEN x.bf > 0 THEN (x.fbl / x.bf)::double precision END,
           CASE WHEN x.sf > 0 THEN (x.fsl / x.sf)::double precision END,
           CASE WHEN x.dbf + x.dsf > 0 THEN 100.0 * (x.dbf - x.dsf) / (x.dbf + x.dsf) END,
           CASE WHEN x.dbf20 + x.dsf20 > 0 THEN (100 * (x.dbf20 - x.dsf20) / (x.dbf20 + x.dsf20))::double precision END,
           CASE WHEN x.bf + x.dbf > 0 THEN 100.0 * x.dbf / (x.bf + x.dbf) END,
           CASE WHEN x.sf + x.dsf > 0 THEN 100.0 * x.dsf / (x.sf + x.dsf) END,
           CASE WHEN x.dbf > 0 THEN (x.db / x.dbf)::double precision END,
           CASE WHEN x.dsf > 0 THEN (x.ds / x.dsf)::double precision END,
           CASE WHEN x.dbf > 0 AND x.dsf > 0 AND x.ds > 0 THEN ((x.db / x.dbf) / (x.ds / x.dsf))::double precision END,
           CASE WHEN x.dbf > 0 THEN (x.dbl / x.dbf)::double precision END,
           CASE WHEN x.dsf > 0 THEN (x.dsl / x.dsf)::double precision END,
           CASE WHEN x.c_bf + x.c_dbf > 0 AND x.p_bf + x.p_dbf > 0
                THEN (100 * x.c_dbf / (x.c_bf + x.c_dbf) - 100 * x.p_dbf / (x.p_bf + x.p_dbf))::double precision END,
           CASE WHEN x.c_bf + x.c_dbf > 0 AND x.p_bf + x.p_dbf > 0
                THEN (100 * x.c_bf / (x.c_bf + x.c_dbf) - 100 * x.p_bf / (x.p_bf + x.p_dbf))::double precision END,
           CASE WHEN x.c_dbf > 0 AND x.p_dbf > 0 AND x.p_db > 0
                THEN (100 * ((x.c_db / x.c_dbf) / (x.p_db / x.p_dbf) - 1))::double precision END,
           CASE WHEN x.c_bf > 0 AND x.p_bf > 0 AND x.p_fb > 0
                THEN (100 * ((x.c_fb / x.c_bf) / (x.p_fb / x.p_bf) - 1))::double precision END,
           CASE WHEN x.c_sf + x.c_dsf > 0 AND x.p_sf + x.p_dsf > 0
                THEN (100 * x.c_dsf / (x.c_sf + x.c_dsf) - 100 * x.p_dsf / (x.p_sf + x.p_dsf))::double precision END,
           CASE WHEN x.c_sf + x.c_dsf > 0 AND x.p_sf + x.p_dsf > 0
                THEN (100 * x.c_sf / (x.c_sf + x.c_dsf) - 100 * x.p_sf / (x.p_sf + x.p_dsf))::double precision END,
           CASE WHEN x.c_dsf > 0 AND x.p_dsf > 0 AND x.p_ds > 0
                THEN (100 * ((x.c_ds / x.c_dsf) / (x.p_ds / x.p_dsf) - 1))::double precision END,
           CASE WHEN x.c_sf > 0 AND x.p_sf > 0 AND x.p_fs > 0
                THEN (100 * ((x.c_fs / x.c_sf) / (x.p_fs / x.p_sf) - 1))::double precision END,
           CASE WHEN x.bf IS NULL OR x.sf IS NULL OR x.f = 0 OR x.bf = x.sf THEN NULL
                ELSE sign(x.f) <> sign(x.bf - x.sf) END,
           x.gap, statement_timestamp()
    FROM w3 AS x
    WHERE x.active AND (x.p_from IS NULL OR x.trade_date >= x.p_from)
$q$, p_source, p_target, p_anchor) USING p_tickers, p_from;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RETURN v_rows;
END
$function$;

COMMENT ON FUNCTION public.feature_06_insert(p_tickers text[], p_from date[], p_source regclass, p_target regclass, p_anchor regclass) IS
    'EXEC-STOCKBIT-DAILY-SPEED UD269: inserts the Feature 06 rows of each ticker from its p_from (NULL: whole history), read from p_source (Feature 05 rows), with the cumulative nets anchored on the newest p_anchor row before the window, into p_target; the formula of refresh_feature_06. Locks and deletes nothing.';

CREATE FUNCTION public.refresh_feature_02_batch(p_tickers text[], p_from date[])
RETURNS bigint
LANGUAGE plpgsql
SET jit = off
SET enable_mergejoin = off
SET max_parallel_workers_per_gather = 0
AS $function$
DECLARE
    v_ticker text;
BEGIN
    PERFORM public.feature_batch_check(p_tickers, p_from);
    FOR v_ticker IN SELECT t FROM unnest(p_tickers) AS t ORDER BY t LOOP
        PERFORM pg_advisory_xact_lock(hashtextextended('Feature_02_Broker_Rolling:' || v_ticker, 0));
    END LOOP;
    DELETE FROM public."Feature_02_Broker_Rolling" AS r
    USING unnest(p_tickers, p_from) AS u(ticker, p_from)
    WHERE r.ticker = u.ticker AND (u.p_from IS NULL OR r.date >= u.p_from);
    RETURN public.feature_02_insert(p_tickers, p_from, 'public."Feature_05_Foreign_Domestic_Broker_Detail"'::regclass,
                                    'public."Feature_02_Broker_Rolling"'::regclass);
END
$function$;

COMMENT ON FUNCTION public.refresh_feature_02_batch(text[], date[]) IS
    'EXEC-STOCKBIT-DAILY-SPEED UD269: refresh_feature_02 for many tickers in one statement: the same per-ticker advisory locks (ticker order), rows from each p_from deleted and written by feature_02_insert. Equal to refresh_feature_02 (verification/stockbit_daily_speed/gate/GATE.md).';

CREATE FUNCTION public.refresh_feature_06_batch(p_tickers text[], p_from date[])
RETURNS bigint
LANGUAGE plpgsql
SET jit = off
SET enable_mergejoin = off
SET max_parallel_workers_per_gather = 0
AS $function$
DECLARE
    v_ticker text;
BEGIN
    PERFORM public.feature_batch_check(p_tickers, p_from);
    FOR v_ticker IN SELECT t FROM unnest(p_tickers) AS t ORDER BY t LOOP
        PERFORM pg_advisory_xact_lock(hashtextextended('refresh_feature_06:' || v_ticker, 0));
    END LOOP;
    DELETE FROM public."Feature_06_Foreign_Domestic" AS r
    USING unnest(p_tickers, p_from) AS u(ticker, p_from)
    WHERE r.ticker = u.ticker AND (u.p_from IS NULL OR r.trade_date >= u.p_from);
    RETURN public.feature_06_insert(p_tickers, p_from, 'public."Feature_05_Foreign_Domestic_Broker_Detail"'::regclass,
                                    'public."Feature_06_Foreign_Domestic"'::regclass,
                                    'public."Feature_06_Foreign_Domestic"'::regclass);
END
$function$;

COMMENT ON FUNCTION public.refresh_feature_06_batch(text[], date[]) IS
    'EXEC-STOCKBIT-DAILY-SPEED UD269: refresh_feature_06 for many tickers in one statement: the same per-ticker advisory locks (ticker order), rows from each p_from deleted and written by feature_06_insert. Equal to refresh_feature_06 (verification/stockbit_daily_speed/gate/GATE.md).';

CREATE SCHEMA IF NOT EXISTS shadow;
COMMENT ON SCHEMA shadow IS
    'EXEC-STOCKBIT-DAILY-SPEED equality gate steps 3-4: UNLOGGED copies of feature tables written by a new path beside the public tables and compared with them. Not exposed to the AI or the pages; truncated by every shadow comparison.';
CREATE UNLOGGED TABLE shadow."Feature_02_Broker_Rolling" (LIKE public."Feature_02_Broker_Rolling" INCLUDING DEFAULTS);
CREATE UNLOGGED TABLE shadow."Feature_06_Foreign_Domestic" (LIKE public."Feature_06_Foreign_Domestic" INCLUDING DEFAULTS);
CREATE INDEX ON shadow."Feature_02_Broker_Rolling" (ticker, date);
CREATE INDEX ON shadow."Feature_06_Foreign_Domestic" (ticker, trade_date);

UPDATE public."Table_Catalog"
SET related_functions = related_functions || ARRAY(SELECT f FROM unnest(ARRAY[
        'public.refresh_feature_02_batch(text[], date[])',
        'public.feature_02_insert(text[], date[], regclass, regclass)']) AS f WHERE f <> ALL (related_functions)),
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261215_020_feature_02_06_batch.sql']
WHERE table_schema = 'public' AND table_name = 'Feature_02_Broker_Rolling';
UPDATE public."Table_Catalog"
SET related_functions = related_functions || ARRAY(SELECT f FROM unnest(ARRAY[
        'public.refresh_feature_06_batch(text[], date[])',
        'public.feature_06_insert(text[], date[], regclass, regclass, regclass)']) AS f WHERE f <> ALL (related_functions)),
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261215_020_feature_02_06_batch.sql']
WHERE table_schema = 'public' AND table_name = 'Feature_06_Foreign_Domestic';

DO $check$
BEGIN
    IF (SELECT count(*) FROM public."Table_Catalog"
        WHERE table_schema = 'public' AND table_name IN ('Feature_02_Broker_Rolling', 'Feature_06_Foreign_Domestic')
          AND 'database/migrations/20261215_020_feature_02_06_batch.sql' = ANY (source_code_paths)) <> 2 THEN
        RAISE EXCEPTION 'Table_Catalog rows of Feature 02 and 06 were not updated';
    END IF;
END
$check$;
COMMIT;
