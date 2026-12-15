WITH tick AS MATERIALIZED (
    SELECT t.ticker, t.p_from,
           (SELECT CASE WHEN count(*) = 311 THEN min(d) END
            FROM (SELECT DISTINCT f.trade_date AS d FROM public."Feature_05_Foreign_Domestic_Broker_Detail" f
                  WHERE f.ticker = t.ticker AND f.trade_date < t.p_from ORDER BY d DESC LIMIT 311) AS prior) AS range_start
    FROM (__TICKS__) AS t(ticker, p_from)
),
daily AS MATERIALIZED (
    SELECT f.trade_date AS date, f.ticker, f.broker, f.investor_type, f.market_board,
           f.buy_value, f.sell_value, f.buy_lots, f.sell_lots,
           f.buy_value - f.sell_value AS net_value, f.buy_lots - f.sell_lots AS net_lots, tick.p_from
    FROM tick JOIN public."Feature_05_Foreign_Domestic_Broker_Detail" AS f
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
    SELECT c.*,
           -- the window h (252 PRECEDING .. 1 PRECEDING) holds 252 non-null values exactly when day_no - 252 >= 20 (60)
           CASE WHEN c.day_no >= 272 THEN 252 ELSE greatest(least(c.day_no - 1, 252) - greatest(20 - greatest(c.day_no - 252, 1), 0), 0) END AS history_20_count,
           CASE WHEN c.day_no >= 312 THEN 252 ELSE greatest(least(c.day_no - 1, 252) - greatest(60 - greatest(c.day_no - 252, 1), 0), 0) END AS history_60_count,
           h20.m AS history_20_mean, h20.s AS history_20_std,
           CASE WHEN c.day_no >= 272 THEN s.a20[c.day_no - 252 : c.day_no - 1] END AS history_20_values,
           h60.m AS history_60_mean, h60.s AS history_60_std,
           CASE WHEN c.day_no >= 312 THEN s.a60[c.day_no - 252 : c.day_no - 1] END AS history_60_values
    FROM complete c
    JOIN series s USING (ticker, broker, investor_type, market_board)
    LEFT JOIN LATERAL (SELECT avg(v::double precision) AS m, stddev_samp(v::double precision) AS s
                       FROM unnest(s.a20[c.day_no - 252 : c.day_no - 1]) AS v) h20 ON c.day_no >= 272
    LEFT JOIN LATERAL (SELECT avg(v::double precision) AS m, stddev_samp(v::double precision) AS s
                       FROM unnest(s.a60[c.day_no - 252 : c.day_no - 1]) AS v) h60 ON c.day_no >= 312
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
                 / positive_net_20_raw::double precision END
FROM history
LEFT JOIN public."IDX_Broker_Profile" AS profile
  ON profile.broker_code = history.broker
