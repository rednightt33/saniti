import json
P = 'public."Price_Stock_Indonesia_IDX"'
MKT = '(SELECT e.ticker FROM public."Feature_Index_Entity" e WHERE e.entity_kind = \'MARKET\')'
U = 'public."IDX_Stock_Universe"'
probes = []
probes.append(["c1_basic", None, f"""SELECT (SELECT max(p.date) FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final) AS max_mkt_date,
 (SELECT count(*) FROM public.overview_stock_size(DATE '2026-12-14')) AS n_size,
 (SELECT string_agg(DISTINCT size_basis, ',') FROM public.overview_stock_size(DATE '2026-12-14')) AS size_basis,
 (SELECT count(*) FROM public.overview_stock_size(DATE '2026-12-14') WHERE NOT size_value > 0) AS n_nonpos,
 (SELECT count(*) FROM public.overview_stock_size(DATE '2026-12-14') s WHERE s.ticker NOT IN (SELECT "Ticker" FROM {U} WHERE "Security Type"='stock')) AS n_not_stock,
 (SELECT size_value FROM public.overview_stock_size(DATE '2026-12-14') WHERE ticker='BBCA') AS bbca,
 (SELECT count(*) FROM public."Feature_01_Stock_Daily" f WHERE f.date = DATE '2026-12-14' AND f.ticker IN (SELECT "Ticker" FROM {U} WHERE "Security Type"='stock')) AS n_f01_stocks,
 (SELECT count(*) FROM public."Feature_01_Stock_Daily" f WHERE f.date = DATE '2026-12-14' AND f.ticker IN (SELECT "Ticker" FROM {U} WHERE "Security Type"='stock') AND f.ticker NOT IN (SELECT ticker FROM public.overview_stock_size(DATE '2026-12-14'))) AS n_f01_without_size"""])
probes.append(["c1_indep_dates", None, f"""WITH ds(d) AS (VALUES (DATE '2026-12-14'),(DATE '2026-12-11'),(DATE '2026-03-02'),(DATE '2025-10-01')),
win AS (SELECT ds.d, (SELECT min(q.date) FROM (SELECT p.date FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final AND p.date <= ds.d ORDER BY p.date DESC LIMIT 20) q) AS lo FROM ds),
x AS (SELECT w.d, u."Ticker"::text AS t, (SELECT p.market_cap::float8 FROM {P} p WHERE p.ticker = u."Ticker" AND p.timeframe='Daily' AND p.is_final AND p.market_cap IS NOT NULL AND p.date <= w.d AND p.date >= w.lo ORDER BY p.date DESC LIMIT 1) AS v FROM win w CROSS JOIN {U} u WHERE u."Security Type"='stock'),
s AS (SELECT ds.d, s.ticker, s.size_value, s.size_basis FROM ds CROSS JOIN LATERAL public.overview_stock_size(ds.d) s)
SELECT coalesce(x.d, s.d) AS d, count(x.v) AS n_indep, count(s.ticker) AS n_fn,
 count(*) FILTER (WHERE x.v IS NOT NULL AND s.ticker IS NULL) AS only_indep,
 count(*) FILTER (WHERE s.ticker IS NOT NULL AND x.v IS NULL) AS only_fn,
 count(*) FILTER (WHERE x.v IS NOT NULL AND s.ticker IS NOT NULL AND x.v <> s.size_value) AS n_diff,
 string_agg(DISTINCT s.size_basis, ',') AS bases
FROM x FULL JOIN s ON s.d = x.d AND s.ticker = x.t GROUP BY 1 ORDER BY 1"""])
tick = "'BBCA','BBRI','BMRI','TLKM','ASII','AMMN','BREN','DSSA','GOTO','ANTM','UNVR','ICBP','INDF','ADRO','PTBA','MDKA','CPIN','KLBF','SMGR','BUKA'"
probes.append(["c1_tiles20", None, f"""SELECT s.ticker, s.size_value, p.market_cap::float8 AS own_row_12_14, s.size_value = p.market_cap::float8 AS same
FROM public.overview_stock_size(DATE '2026-12-14') s LEFT JOIN {P} p ON p.ticker = s.ticker AND p.date = DATE '2026-12-14' AND p.timeframe='Daily' AND p.is_final
WHERE s.ticker IN ({tick}) ORDER BY s.size_value DESC"""])
# 2. weights
probes.append(["c2_weight_eq", None, """WITH ds(d) AS (VALUES (DATE '2026-12-14'),(DATE '2026-12-11'),(DATE '2025-10-01')),
w AS (SELECT ds.d, w.* FROM ds CROSS JOIN LATERAL public.feature_08_weight(ds.d) w),
c AS (SELECT ds.d, c.* FROM ds CROSS JOIN LATERAL public.stock_market_cap(ds.d) c),
o AS (SELECT ds.d, c.* FROM ds CROSS JOIN LATERAL public.overview_stock_size(ds.d) c)
SELECT coalesce(w.d, c.d) AS d, count(w.ticker) AS n_w, count(c.ticker) AS n_c,
 count(*) FILTER (WHERE w.ticker IS NULL OR c.ticker IS NULL OR w.weight <> c.market_cap) AS n_diff_w_c,
 (SELECT count(*) FROM o WHERE o.d = coalesce(w.d, c.d)) AS n_o,
 (SELECT count(*) FROM o JOIN w w2 ON w2.d = o.d AND w2.ticker = o.ticker WHERE o.d = coalesce(w.d, c.d) AND o.size_value <> w2.weight) AS n_diff_o_w,
 string_agg(DISTINCT w.weight_basis, ',') AS bases
FROM w FULL JOIN c ON c.d = w.d AND c.ticker = w.ticker GROUP BY 1 ORDER BY 1"""])
probes.append(["c2_value20d_indep", None, f"""WITH ds(d) AS (VALUES (DATE '2026-12-14'),(DATE '2026-12-11')),
days AS (SELECT ds.d, q.date FROM ds CROSS JOIN LATERAL (SELECT p.date FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final AND p.date <= ds.d ORDER BY p.date DESC LIMIT 20) q),
x AS (SELECT days.d, p.ticker::text AS t, sum(p.close::numeric * p.volume::numeric) / 20 AS v FROM days JOIN {P} p ON p.date = days.date AND p.timeframe='Daily' AND p.is_final AND p.volume IS NOT NULL GROUP BY 1, 2 HAVING sum(p.close::numeric * p.volume::numeric) > 0),
f AS (SELECT ds.d, t.ticker, t.value_20d FROM ds CROSS JOIN LATERAL public.stock_traded_value_20d(ds.d) t)
SELECT coalesce(x.d, f.d) AS d, count(x.t) AS n_indep, count(f.ticker) AS n_fn,
 count(*) FILTER (WHERE (x.t IS NULL) <> (f.ticker IS NULL)) AS n_unmatched,
 count(*) FILTER (WHERE x.t IS NOT NULL AND f.ticker IS NOT NULL AND abs(x.v::float8 - f.value_20d) > 1e-6 * greatest(1, abs(f.value_20d))) AS n_diff,
 max(abs(x.v::float8 - f.value_20d)) AS max_abs_diff
FROM x FULL JOIN f ON f.d = x.d AND f.ticker = x.t GROUP BY 1 ORDER BY 1"""])
probes.append(["c2_value20d_20stocks", None, f"""SELECT t.ticker, round(t.value_20d::numeric) AS value_20d, round(m.size_value::numeric) AS market_cap FROM public.stock_traded_value_20d(DATE '2026-12-14') t LEFT JOIN public.overview_stock_size(DATE '2026-12-14') m ON m.ticker = t.ticker WHERE t.ticker IN ({tick}) ORDER BY t.value_20d DESC"""])
json.dump({"mode": "APPLY", "migrations": [], "probes": probes}, open('p1_params.json', 'w'), indent=1)
