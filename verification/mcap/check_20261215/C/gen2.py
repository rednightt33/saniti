import json
P = 'public."Price_Stock_Indonesia_IDX"'
MKT = '(SELECT e.ticker FROM public."Feature_Index_Entity" e WHERE e.entity_kind = \'MARKET\')'
U = 'public."IDX_Stock_Universe"'
probes = []
probes.append(["c2_weight_eq", None, """WITH ds(d) AS (VALUES (DATE '2026-12-14'),(DATE '2026-12-11'),(DATE '2025-10-01')),
w AS (SELECT ds.d, w.ticker, w.weight, w.weight_basis FROM ds CROSS JOIN LATERAL public.feature_08_weight(ds.d) w),
c AS (SELECT ds.d, c.ticker, c.market_cap FROM ds CROSS JOIN LATERAL public.stock_market_cap(ds.d) c),
o AS (SELECT ds.d, c.ticker, c.size_value FROM ds CROSS JOIN LATERAL public.overview_stock_size(ds.d) c)
SELECT ds.d,
 (SELECT count(*) FROM w WHERE w.d = ds.d) AS n_w, (SELECT count(*) FROM c WHERE c.d = ds.d) AS n_c, (SELECT count(*) FROM o WHERE o.d = ds.d) AS n_o,
 (SELECT count(*) FROM w FULL JOIN c ON c.d = w.d AND c.ticker = w.ticker WHERE coalesce(w.d, c.d) = ds.d AND (w.ticker IS NULL OR c.ticker IS NULL OR w.weight <> c.market_cap)) AS n_diff_w_c,
 (SELECT count(*) FROM w FULL JOIN o ON o.d = w.d AND o.ticker = w.ticker WHERE coalesce(w.d, o.d) = ds.d AND (w.ticker IS NULL OR o.ticker IS NULL OR w.weight <> o.size_value)) AS n_diff_w_o,
 (SELECT string_agg(DISTINCT w.weight_basis, ',') FROM w WHERE w.d = ds.d) AS bases
FROM ds ORDER BY 1"""])
probes.append(["c1_overview_rows", None, f"""WITH s AS (SELECT * FROM public.overview_stock_size(DATE '2026-12-14')),
f AS (SELECT ticker FROM public."Feature_01_Stock_Daily" WHERE date = DATE '2026-12-14' AND ticker IN (SELECT "Ticker" FROM {U} WHERE "Security Type"='stock')),
cl AS (SELECT ticker FROM {P} WHERE date = DATE '2026-12-14' AND timeframe='Daily' AND is_final AND ticker IN (SELECT "Ticker" FROM {U} WHERE "Security Type"='stock'))
SELECT (SELECT count(*) FROM f) AS n_f01, (SELECT count(*) FROM cl) AS n_close, (SELECT count(*) FROM s) AS n_size,
 (SELECT count(*) FROM f JOIN s USING (ticker)) AS f01_with_size, (SELECT count(*) FROM f WHERE ticker NOT IN (SELECT ticker FROM s)) AS f01_no_size,
 (SELECT count(*) FROM s WHERE ticker NOT IN (SELECT ticker FROM f)) AS size_no_f01,
 (SELECT count(*) FROM cl WHERE ticker NOT IN (SELECT ticker FROM s)) AS close_no_size,
 (SELECT count(*) FROM s WHERE ticker NOT IN (SELECT ticker FROM cl)) AS size_no_close,
 (SELECT string_agg(ticker, ',' ORDER BY ticker) FROM (SELECT ticker FROM f WHERE ticker NOT IN (SELECT ticker FROM s) ORDER BY 1 LIMIT 30) q) AS f01_no_size_list"""])
# mcap xsection with the publisher's own text
MCAP = """SELECT c.ticker, c.market_cap, f.free_float_pct::float8 FROM public.stock_market_cap(DATE '2026-12-14') AS c LEFT JOIN LATERAL (SELECT p.free_float_pct FROM public."Price_Stock_Indonesia_IDX" AS p WHERE p.ticker = c.ticker AND p.timeframe = 'Daily' AND p.is_final AND p.date <= DATE '2026-12-14' AND p.free_float_pct IS NOT NULL ORDER BY p.date DESC LIMIT 1) AS f ON true ORDER BY c.ticker"""
probes.append(["c3_mcap_xsection", None, f"""WITH pub AS ({MCAP}),
kind AS (SELECT "Ticker"::text t FROM {U} WHERE "Security Type"='stock'),
last AS (SELECT pub.ticker, (SELECT max(p.date) FROM {P} p WHERE p.ticker = pub.ticker AND p.timeframe='Daily' AND p.is_final AND p.date <= DATE '2026-12-14' AND p.free_float_pct IS NOT NULL) AS dff FROM pub),
ind AS (SELECT l.ticker, l.dff, (SELECT p.free_float_pct::float8 FROM {P} p WHERE p.ticker = l.ticker AND p.timeframe='Daily' AND p.is_final AND p.date = l.dff) AS v FROM last l),
chk AS (SELECT pub.ticker, pub.market_cap, pub.free_float_pct AS pff, ind.v AS iff, ind.dff FROM pub JOIN ind USING (ticker))
SELECT count(*) AS n_pub, count(*) FILTER (WHERE ticker IN (SELECT t FROM kind)) AS n_stock, count(*) FILTER (WHERE ticker NOT IN (SELECT t FROM kind)) AS n_non_stock,
 count(*) FILTER (WHERE pff IS NOT NULL) AS with_ff, count(*) FILTER (WHERE pff IS DISTINCT FROM iff) AS ff_diff,
 count(*) FILTER (WHERE pff IS NOT NULL AND NOT (pff > 0 AND pff <= 100)) AS ff_out_of_range, min(pff), max(pff),
 count(*) FILTER (WHERE dff IS NOT NULL AND DATE '2026-12-14' - dff > 400) AS ff_older_than_400d, max(DATE '2026-12-14' - dff) AS max_age_days,
 count(*) FILTER (WHERE dff = DATE '2026-12-14') AS ff_on_date,
 count(*) FILTER (WHERE market_cap <= 0) AS cap_nonpos, round(sum(market_cap)::numeric / 1e12, 1) AS total_t
FROM chk"""])
probes.append(["c3_mcap_vs_fn", None, f"""WITH pub AS ({MCAP}), f AS (SELECT ticker, market_cap FROM public.stock_market_cap(DATE '2026-12-14'))
SELECT (SELECT count(*) FROM pub) AS n_pub, (SELECT count(*) FROM f) AS n_fn, (SELECT count(*) FROM pub JOIN f USING (ticker) WHERE pub.market_cap = f.market_cap) AS n_equal,
 (SELECT count(*) FROM pub WHERE ticker IN ('BBCA','BBRI','TLKM')) AS n3, (SELECT string_agg(ticker || '=' || coalesce(round(free_float_pct::numeric, 3)::text, 'null'), ',' ORDER BY ticker) FROM pub WHERE ticker IN ('BBCA','BBRI','TLKM','ASII','GOTO'))  AS ff_sample"""])
# shares
probes.append(["c2_shares_sum", None, f"""WITH md AS (SELECT p.date AS d FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final ORDER BY p.date DESC LIMIT 300),
sec AS (SELECT e.sector FROM public."Feature_Index_Entity" e WHERE e.entity_kind = 'SECTOR'),
mem AS (SELECT u."Ticker"::text AS t, u."Sector" AS s FROM {U} u WHERE u."Security Type"='stock' AND u."Sector" IN (SELECT sector FROM sec)),
w AS (SELECT md.d, f.ticker, f.weight FROM md CROSS JOIN LATERAL public.feature_08_weight(md.d) f),
j AS (SELECT w.d, mem.s, w.ticker, w.weight FROM w JOIN mem ON mem.t = w.ticker WHERE w.weight > 0),
tot AS (SELECT d, s, sum(weight) AS tot, count(*) AS n FROM j GROUP BY d, s),
sh AS (SELECT j.d, j.s, round((j.weight / tot.tot * 100)::numeric, 3) AS sh FROM j JOIN tot USING (d, s)),
agg AS (SELECT d, s, sum(sh) AS ssum FROM sh GROUP BY d, s)
SELECT (SELECT count(*) FROM md) AS n_dates, (SELECT count(*) FROM sec) AS n_sectors, count(*) AS n_pairs, count(DISTINCT d) AS dates_with_pairs, min(ssum), max(ssum),
 count(*) FILTER (WHERE abs(ssum - 100) > 0.05) AS n_off, (SELECT min(n) FROM tot) AS min_weighted_members, (SELECT count(*) FROM w WHERE weight IS NULL OR weight <= 0) AS n_bad_weights,
 (SELECT min(c) FROM (SELECT count(*) AS c FROM w GROUP BY d) q) AS min_weights_per_date, (SELECT max(c) FROM (SELECT count(*) AS c FROM w GROUP BY d) q) AS max_weights_per_date"""])
open('p2_params.json', 'w').write(json.dumps({"mode": "APPLY", "migrations": [], "probes": probes}, indent=1))
