import re
src=open('live/refresh_feature_06.sql').read()
src=re.sub(r'--[^\n]*','',src)
i=src.index('), daily AS ('); j=src.index('), w3 AS (')
mid=src[i:j]   # "), daily AS (...  ), w2 AS ( ... FROM w1 AS w"
mid=mid.replace('PARTITION BY d.market_board','PARTITION BY d.ticker, d.market_board')
k=src.index('INSERT INTO public."Feature_06_Foreign_Domestic"'); fin=src[k:]
fin=fin[fin.index('SELECT'):fin.index('GET DIAGNOSTICS')]
fin=fin.replace('p_ticker','x.ticker').replace('(p_from IS NULL OR x.trade_date >= p_from)','(x.p_from IS NULL OR x.trade_date >= x.p_from)')
fin=re.sub(r',\s*statement_timestamp\(\)\s*FROM w3 AS x','\n    FROM w3 AS x',fin).rstrip().rstrip(';')
assert 'statement_timestamp' not in fin and 'p_from IS NULL OR x.trade_date' in fin
head='''WITH tick AS MATERIALIZED (
    SELECT t.ticker, t.p_from,
           (SELECT CASE WHEN count(*) = 312 THEN min(d) END
            FROM (SELECT DISTINCT f.trade_date AS d FROM public."Feature_05_Foreign_Domestic_Broker_Detail" f
                  WHERE f.ticker = t.ticker AND f.trade_date < t.p_from ORDER BY d DESC LIMIT 312) AS prior) AS range_start
    FROM (__TICKS__) AS t(ticker, p_from)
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
    FROM tick JOIN public."Feature_05_Foreign_Domestic_Broker_Detail" AS f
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
        FROM public."Feature_06_Foreign_Domestic" AS t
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
'''
tail='''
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
'''
out=(head+mid+tail+fin).replace('public."Feature_05_Foreign_Domestic_Broker_Detail"','__F05__').replace('public."Feature_06_Foreign_Domestic"','__F06__'); assert out.count('__F05__')==2 and out.count('__F06__')==1; open('f06_final.sql','w').write(out)
