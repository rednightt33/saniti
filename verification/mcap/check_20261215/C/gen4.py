import json
P = 'public."Price_Stock_Indonesia_IDX"'
MKT = '(SELECT e.ticker FROM public."Feature_Index_Entity" e WHERE e.entity_kind = \'MARKET\')'
U = 'public."IDX_Stock_Universe"'
G = 'public."Feature_08_Group_Daily"'
probes = []
probes.append(["c2_big_gap_sector", None, f"""WITH ds(d) AS (VALUES (DATE '2026-12-11'),(DATE '2026-12-14')),
x AS (SELECT ds.d, u."Sector" AS s, sum(w.weight) AS tot_all, sum(w.weight) FILTER (WHERE p.close IS NOT NULL) AS tot_trading, max(w.weight) FILTER (WHERE p.close IS NULL) AS max_nontrading
  FROM ds CROSS JOIN LATERAL public.feature_08_weight(ds.d) w JOIN {U} u ON u."Ticker" = w.ticker AND u."Security Type"='stock'
  LEFT JOIN {P} p ON p.ticker = w.ticker AND p.date = ds.d AND p.timeframe='Daily' AND p.is_final GROUP BY 1, 2)
SELECT d, s, round(tot_all::numeric/1e12, 2) AS all_t, round(tot_trading::numeric/1e12, 2) AS trading_t, round(max_nontrading::numeric/1e12, 2) AS max_nontrading_t FROM x ORDER BY (tot_all / tot_trading) DESC LIMIT 6"""])
probes.append(["c2_mpro", None, f"""SELECT p.date, p.close, p.volume, round(p.market_cap::numeric / 1e9) AS cap_bn, round((p.market_cap / nullif(p.close, 0))::numeric / 1e6) AS implied_shares_m, p.market_cap_source
FROM {P} p WHERE p.ticker = 'MPRO' AND p.timeframe='Daily' AND p.is_final AND p.date >= DATE '2026-11-01' ORDER BY p.date DESC LIMIT 12"""])
probes.append(["c2_mpro_universe", None, f"""SELECT "Ticker", "Sector", "Industry", "Security Type" FROM {U} WHERE "Ticker" IN ('MPRO','MORA','BTPN')"""])
json.dump({"mode": "APPLY", "migrations": [], "probes": probes}, open('p4_params.json', 'w'), indent=1)
