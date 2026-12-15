import json
P = 'public."Price_Stock_Indonesia_IDX"'
MKT = '(SELECT e.ticker FROM public."Feature_Index_Entity" e WHERE e.entity_kind = \'MARKET\')'
U = 'public."IDX_Stock_Universe"'
probes = []
probes.append(["c4_window", None, f"""WITH d AS (SELECT p.date FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final AND p.date <= DATE '2026-12-14' ORDER BY p.date DESC LIMIT 21) SELECT min(date) AS a, max(date) AS b, count(*) AS n FROM d"""])
BASE = f"""WITH d AS (SELECT p.date FROM {P} p WHERE p.ticker = {MKT} AND p.timeframe='Daily' AND p.is_final AND p.date <= DATE '2026-12-14' ORDER BY p.date DESC LIMIT 21),
w AS (SELECT min(date) AS a, max(date) AS b FROM d),
wt AS (SELECT f.ticker, f.weight FROM public.feature_08_weight((SELECT a FROM w)) f),
mem AS (SELECT u."Ticker"::text AS t FROM {U} u WHERE u."Security Type"='stock' AND u."Sector" = 'Financials'),
all_w AS (SELECT sum(wt.weight) AS tot FROM wt JOIN mem ON mem.t = wt.ticker WHERE wt.weight > 0),
x AS (SELECT mem.t, wt.weight, pa.close::float8 AS ca, pb.close::float8 AS cb, round(pa.close::numeric, 2)::float8 AS ca2, round(pb.close::numeric, 2)::float8 AS cb2
      FROM mem JOIN wt ON wt.ticker = mem.t AND wt.weight > 0 JOIN w ON true
      JOIN {P} pa ON pa.ticker = mem.t AND pa.date = w.a AND pa.timeframe='Daily' AND pa.is_final AND pa.close > 0
      JOIN {P} pb ON pb.ticker = mem.t AND pb.date = w.b AND pb.timeframe='Daily' AND pb.is_final),
s AS (SELECT t, weight / sum(weight) OVER () AS share, cb / ca - 1 AS r, cb2 / ca2 - 1 AS r2, weight / (SELECT tot FROM all_w) AS share_of_all, count(*) OVER () AS n FROM x)"""
probes.append(["c4_top", None, BASE + """
SELECT t, round((100 * share)::numeric, 2) AS share_pct, round((100 * share_of_all)::numeric, 2) AS share_of_all_pct, round((100 * r)::numeric, 2) AS ret_pct, round((100 * share * r)::numeric, 3) AS contrib_pp, n
FROM s ORDER BY abs(share * r) DESC LIMIT 8"""])
probes.append(["c4_basket", None, BASE + f""",
off AS (SELECT round((100 * (pb.close / pa.close - 1))::numeric, 2) AS v FROM w JOIN {P} pa ON pa.ticker = 'IDXFINANCE' AND pa.date = w.a AND pa.timeframe='Daily' AND pa.is_final JOIN {P} pb ON pb.ticker = 'IDXFINANCE' AND pb.date = w.b AND pb.timeframe='Daily' AND pb.is_final)
SELECT round((100 * sum(share * r))::numeric, 3) AS basket_raw_closes, round((100 * sum(share * r2))::numeric, 3) AS basket_file_closes_2dp, count(*) AS n, round((100 * sum(share))::numeric, 6) AS sum_share,
 (SELECT v FROM off) AS official_idxfinance, (SELECT count(*) FROM mem) AS n_members, (SELECT count(*) FROM wt JOIN mem ON mem.t = wt.ticker WHERE wt.weight > 0) AS n_weighted
FROM s"""])
probes.append(["c4_named", None, BASE + """
SELECT t, round((100 * share)::numeric, 2) AS share_pct, round((100 * r)::numeric, 2) AS ret_pct, round((100 * share * r)::numeric, 3) AS contrib_pp FROM s WHERE t IN ('BBRI','BBCA','BMRI','BBNI','BSWD','LIFE') ORDER BY abs(share * r) DESC"""])
json.dump({"mode": "APPLY", "migrations": [], "probes": probes}, open('p5_params.json', 'w'), indent=1)
