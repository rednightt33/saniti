CREATE OR REPLACE FUNCTION public.refresh_feature_03_stock_broker_daily(p_changed_date date DEFAULT NULL::date, p_tickers text[] DEFAULT NULL::text[])
 RETURNS bigint
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_rows bigint;
BEGIN
    IF p_tickers IS NOT NULL AND cardinality(p_tickers) = 0 THEN
        RETURN 0;
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended('refresh_feature_03_stock_broker_daily', 0));

    DELETE FROM public."Feature_03_Stock_Broker_Daily" AS target
    WHERE (p_changed_date IS NULL OR target.date = p_changed_date)
      AND (p_tickers IS NULL OR target.ticker = ANY(p_tickers));

    WITH investor_flow AS (
        SELECT f.date, f.ticker, f.market_board,
               coalesce(sum(f.net_value_1d) FILTER (WHERE f.investor_type='Foreign'), 0) AS foreign_net_value,
               coalesce(sum(f.net_value_1d) FILTER (WHERE f.investor_type='Domestic'), 0) AS domestic_net_value
        FROM public."Feature_02_Broker_Rolling" AS f
        WHERE (p_changed_date IS NULL OR f.date=p_changed_date)
          AND (p_tickers IS NULL OR f.ticker=ANY(p_tickers))
        GROUP BY f.date, f.ticker, f.market_board
    ), broker_daily AS (
        SELECT f.date, f.ticker, f.market_board, f.broker,
               sum(f.buy_value_1d) AS buy_value_1d,
               sum(f.sell_value_1d) AS sell_value_1d,
               sum(f.net_value_1d) AS net_value_1d,
               bool_or(f.buy_value_1d<>0 OR f.sell_value_1d<>0
                       OR f.buy_lots_1d<>0 OR f.sell_lots_1d<>0) AS is_active
        FROM public."Feature_02_Broker_Rolling" AS f
        WHERE (p_changed_date IS NULL OR f.date=p_changed_date)
          AND (p_tickers IS NULL OR f.ticker=ANY(p_tickers))
        GROUP BY f.date, f.ticker, f.market_board, f.broker
    ), ranked_broker_daily AS (
        SELECT b.*, p.broker_classification,
               row_number() OVER (
                   PARTITION BY b.date,b.ticker,b.market_board
                   ORDER BY b.net_value_1d DESC,b.broker ASC
               ) AS buy_rank
        FROM broker_daily AS b
        LEFT JOIN public."IDX_Broker_Profile" AS p ON p.broker_code=b.broker
    ), aggregated AS (
        SELECT b.date,b.ticker,b.market_board,
               sum(b.buy_value_1d) AS total_buy_value,
               sum(b.sell_value_1d) AS total_sell_value,
               count(*) FILTER (WHERE b.is_active)::smallint AS active_broker_count,
               count(*) FILTER (WHERE b.net_value_1d>0)::smallint AS net_buy_broker_count,
               count(*) FILTER (WHERE b.net_value_1d<0)::smallint AS net_sell_broker_count,
               max(i.foreign_net_value) AS foreign_net_value,
               max(i.domestic_net_value) AS domestic_net_value,
               coalesce(sum(b.net_value_1d) FILTER (WHERE b.broker_classification='Institutional-heavy'),0) AS institutional_net_value,
               coalesce(sum(b.net_value_1d) FILTER (WHERE b.broker_classification='Retail-heavy'),0) AS retail_net_value,
               coalesce(sum(b.net_value_1d) FILTER (WHERE b.broker_classification='Mixed'),0) AS mixed_net_value,
               coalesce(sum(b.net_value_1d) FILTER (WHERE b.broker_classification='Niche'),0) AS niche_net_value,
               (array_agg(b.broker ORDER BY b.net_value_1d DESC,b.broker ASC)
                  FILTER (WHERE b.net_value_1d>0))[1] AS top_buyer,
               max(b.net_value_1d) FILTER (WHERE b.net_value_1d>0) AS top_buyer_net_value,
               (array_agg(b.broker ORDER BY b.net_value_1d ASC,b.broker ASC)
                  FILTER (WHERE b.net_value_1d<0))[1] AS top_seller,
               min(b.net_value_1d) FILTER (WHERE b.net_value_1d<0) AS top_seller_net_value,
               coalesce(sum(b.net_value_1d) FILTER (WHERE b.net_value_1d>0 AND b.buy_rank<=3),0) AS top3_buyer_net_value,
               coalesce(sum(b.net_value_1d) FILTER (WHERE b.net_value_1d>0),0) AS positive_net_value_total,
               sum(abs(b.net_value_1d)) AS absolute_net_value_total,
               sum(b.net_value_1d*b.net_value_1d) AS squared_net_value_total
        FROM ranked_broker_daily AS b
        JOIN investor_flow AS i USING (date,ticker,market_board)
        GROUP BY b.date,b.ticker,b.market_board
    )
    INSERT INTO public."Feature_03_Stock_Broker_Daily" (
        date,ticker,market_board,total_buy_value,total_sell_value,
        active_broker_count,net_buy_broker_count,net_sell_broker_count,
        net_buy_broker_ratio,foreign_net_value,domestic_net_value,
        institutional_net_value,retail_net_value,mixed_net_value,niche_net_value,
        top_buyer,top_buyer_net_value,top_seller,top_seller_net_value,
        top3_buyer_net_value,positive_net_value_total,top3_buyer_share,
        broker_concentration_hhi,calculated_at
    )
    SELECT date,ticker,market_board,total_buy_value,total_sell_value,
           active_broker_count,net_buy_broker_count,net_sell_broker_count,
           net_buy_broker_count::double precision/NULLIF(active_broker_count,0),
           foreign_net_value,domestic_net_value,
           institutional_net_value,retail_net_value,mixed_net_value,niche_net_value,
           top_buyer,top_buyer_net_value,top_seller,top_seller_net_value,
           top3_buyer_net_value,positive_net_value_total,
           top3_buyer_net_value::double precision/NULLIF(positive_net_value_total,0),
           squared_net_value_total::double precision/NULLIF(
             absolute_net_value_total::double precision*absolute_net_value_total::double precision,0),
           statement_timestamp()
    FROM aggregated;

    GET DIAGNOSTICS v_rows=ROW_COUNT;
    RETURN v_rows;
END
$function$
