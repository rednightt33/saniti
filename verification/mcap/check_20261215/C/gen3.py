import json
P = 'public."Price_Stock_Indonesia_IDX"'
MKT = '(SELECT e.ticker FROM public."Feature_Index_Entity" e WHERE e.entity_kind = \'MARKET\')'
U = 'public."IDX_Stock_Universe"'
G = 'public."Feature_08_Group_Daily"'
probes = []
probes.append(["c2_shares_sum", None, f"""WITH md AS (SELECT p.date AS d FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final ORDER BY p.date DESC LIMIT 300),
sec AS (SELECT e.sector FROM public."Feature_Index_Entity" e WHERE e.entity_kind = 'SECTOR'),
mem AS (SELECT u."Ticker"::text AS t, u."Sector" AS s FROM {U} u WHERE u."Security Type"='stock' AND u."Sector" IN (SELECT sector FROM sec)),
w AS (SELECT md.d, f.ticker, f.weight FROM md CROSS JOIN LATERAL public.feature_08_weight(md.d) f),
j AS (SELECT w.d, mem.s, w.ticker, w.weight FROM w JOIN mem ON mem.t = w.ticker WHERE w.weight > 0),
tot AS (SELECT d, s, sum(weight) AS tot, count(*) AS n FROM j GROUP BY d, s),
sh AS (SELECT j.d, j.s, round((j.weight / tot.tot * 100)::numeric, 3) AS sh FROM j JOIN tot USING (d, s)),
agg AS (SELECT d, s, sum(sh) AS ssum FROM sh GROUP BY d, s)
SELECT (SELECT count(*) FROM md) AS n_dates, (SELECT count(*) FROM sec) AS n_sectors, count(*) AS n_pairs, count(DISTINCT agg.d) AS dates_with_pairs, min(ssum), max(ssum),
 count(*) FILTER (WHERE abs(ssum - 100) > 0.05) AS n_off, (SELECT min(n) FROM tot) AS min_weighted_members, (SELECT count(*) FROM w WHERE weight IS NULL OR weight <= 0) AS n_bad_weights,
 (SELECT min(c) FROM (SELECT count(*) AS c FROM w GROUP BY d) q) AS min_weights_per_date, (SELECT max(c) FROM (SELECT count(*) AS c FROM w GROUP BY d) q) AS max_weights_per_date,
 (SELECT count(*) FROM {U} u WHERE u."Security Type"='stock' AND u."Sector" NOT IN (SELECT sector FROM sec)) AS stocks_in_no_known_sector
FROM agg"""])
probes.append(["c2_group_vs_fn", None, f"""WITH ds(d) AS (VALUES (DATE '2025-10-01'),(DATE '2026-03-02'),(DATE '2026-06-15'),(DATE '2026-12-11'),(DATE '2026-12-14')),
x AS (SELECT ds.d, u."Sector" AS s, sum(w.weight) AS tot_all, sum(w.weight) FILTER (WHERE p.close IS NOT NULL) AS tot_trading
  FROM ds CROSS JOIN LATERAL public.feature_08_weight(ds.d) w JOIN {U} u ON u."Ticker" = w.ticker AND u."Security Type"='stock'
  LEFT JOIN {P} p ON p.ticker = w.ticker AND p.date = ds.d AND p.timeframe='Daily' AND p.is_final GROUP BY 1, 2)
SELECT g.date, count(*) AS n_sectors, count(*) FILTER (WHERE g.weight_sum IS DISTINCT FROM x.tot_trading) AS n_ne_trading,
 count(*) FILTER (WHERE abs(g.weight_sum - coalesce(x.tot_trading, 0)) > 1e-6 * g.weight_sum) AS n_off_rel, max(abs(1 - x.tot_all / x.tot_trading)) AS max_rel_all_vs_trading, string_agg(DISTINCT g.weight_basis, ',') AS bases
FROM {G} g JOIN x ON x.d = g.date AND x.s = g.group_name WHERE g.group_kind = 'SECTOR' GROUP BY g.date ORDER BY 1"""])
probes.append(["c2_group_bases_window", None, f"""WITH md AS (SELECT p.date AS d FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final ORDER BY p.date DESC LIMIT 300)
SELECT g.group_kind, coalesce(g.weight_basis, '(null)') AS basis, count(*) AS n, min(g.date) AS d0, max(g.date) AS d1, count(*) FILTER (WHERE g.weight_sum IS NULL) AS n_null_weight, count(DISTINCT g.date) AS n_dates
FROM {G} g WHERE g.date IN (SELECT d FROM md) GROUP BY 1, 2 ORDER BY 1, 2"""])
probes.append(["c2_group_null_basis_nature", None, f"""WITH md AS (SELECT p.date AS d FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final ORDER BY p.date DESC LIMIT 300)
SELECT g.group_name, count(*) AS n_null_basis_rows, min(g.date), max(g.date), max(g.members) AS max_members FROM {G} g WHERE g.date IN (SELECT d FROM md) AND g.weight_basis IS NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 12"""])
probes.append(["c2_industry_chain", None, f"""WITH md AS (SELECT p.date AS d FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final ORDER BY p.date DESC LIMIT 300),
r AS (SELECT g.group_kind, g.group_name, g.date, g.index_level, g.ret_1d_w, lag(g.index_level) OVER (PARTITION BY g.group_kind, g.group_name ORDER BY g.date) AS prev_level FROM {G} g WHERE g.date >= (SELECT min(d) FROM md) - 10)
SELECT group_kind, count(*) AS n_checked, max(abs(index_level / (prev_level * (1 + ret_1d_w / 100)) - 1)) AS max_rel_err,
 count(*) FILTER (WHERE abs(index_level / (prev_level * (1 + ret_1d_w / 100)) - 1) > 1e-9) AS n_bad
FROM r WHERE date IN (SELECT d FROM md) AND index_level IS NOT NULL AND prev_level IS NOT NULL AND ret_1d_w IS NOT NULL GROUP BY 1 ORDER BY 1"""])
# independent ret_1d_w for MARKET, Financials, Banks
probes.append(["c2_ret_indep", None, f"""WITH ds(d) AS (VALUES (DATE '2026-12-14'),(DATE '2026-12-11'),(DATE '2026-12-10')),
pv AS (SELECT ds.d, (SELECT max(p.date) FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final AND p.date < ds.d) AS pd FROM ds),
x AS (SELECT pv.d, u."Ticker" AS t, u."Sector" AS sector, u."Industry" AS ind, w.weight AS w1, p.close::float8 AS c,
  (SELECT q.close::float8 FROM {P} q WHERE q.ticker = u."Ticker" AND q.timeframe='Daily' AND q.is_final AND q.date < pv.d ORDER BY q.date DESC LIMIT 1) AS pc
  FROM pv CROSS JOIN LATERAL public.feature_08_weight(pv.pd) w JOIN {U} u ON u."Ticker" = w.ticker AND u."Security Type"='stock'
  JOIN {P} p ON p.ticker = w.ticker AND p.date = pv.d AND p.timeframe='Daily' AND p.is_final),
grp AS (SELECT d, 'MARKET' AS k, 'MARKET' AS n, 100 * sum(w1 * (c / pc - 1)) / sum(w1) AS r FROM x WHERE pc > 0 AND w1 > 0 GROUP BY d
  UNION ALL SELECT d, 'SECTOR', sector, 100 * sum(w1 * (c / pc - 1)) / sum(w1) FROM x WHERE pc > 0 AND w1 > 0 AND sector IN ('Financials') GROUP BY d, sector
  UNION ALL SELECT d, 'INDUSTRY', ind, 100 * sum(w1 * (c / pc - 1)) / sum(w1) FROM x WHERE pc > 0 AND w1 > 0 AND ind IN ('Banks') GROUP BY d, ind)
SELECT grp.d, grp.k, grp.n, round(grp.r::numeric, 6) AS indep_ret, round(g.ret_1d_w::numeric, 6) AS stored_ret, abs(grp.r - g.ret_1d_w) AS abs_diff
FROM grp JOIN {G} g ON g.date = grp.d AND g.group_kind = grp.k AND (g.group_name = grp.n OR (grp.k = 'MARKET' AND g.group_name = {MKT})) ORDER BY 1, 2"""])
probes.append(["c1_12_capped_not_in_f01", None, f"""SELECT s.ticker, round(s.size_value::numeric / 1e9) AS cap_bn, (SELECT max(p.date) FROM {P} p WHERE p.ticker = s.ticker AND p.timeframe='Daily' AND p.is_final AND p.date <= DATE '2026-12-14') AS last_price_date
FROM public.overview_stock_size(DATE '2026-12-14') s WHERE s.ticker NOT IN (SELECT ticker FROM public."Feature_01_Stock_Daily" WHERE date = DATE '2026-12-14') ORDER BY s.size_value DESC"""])
probes.append(["c1_24_no_cap_traded", None, f"""SELECT count(*) AS n, round(sum(t.value_20d)::numeric / 1e9, 1) AS value_20d_bn_total FROM public.stock_traded_value_20d(DATE '2026-12-14') t WHERE t.ticker IN (SELECT "Ticker" FROM {U} WHERE "Security Type"='stock') AND t.ticker NOT IN (SELECT ticker FROM public.stock_market_cap(DATE '2026-12-14'))"""])
json.dump({"mode": "APPLY", "migrations": [], "probes": probes}, open('p3_params.json', 'w'), indent=1)
