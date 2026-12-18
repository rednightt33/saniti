import json
U = 'public."IDX_Stock_Universe"'
probes = [["c6_property_shares_1211", None, f"""WITH w AS (SELECT f.ticker, f.weight FROM public.feature_08_weight(DATE '2026-12-11') f JOIN {U} u ON u."Ticker" = f.ticker AND u."Security Type"='stock' AND u."Sector" = 'Properties & Real Estate'),
t AS (SELECT sum(weight) AS tot, count(*) AS n FROM w)
SELECT w.ticker, round((100 * w.weight / t.tot)::numeric, 1) AS share_pct, round((w.weight / 1e12)::numeric, 1) AS cap_t, t.n, round((t.tot / 1e12)::numeric, 1) AS total_t, (SELECT "Industry" FROM {U} WHERE "Ticker" = w.ticker) AS industry FROM w, t ORDER BY w.weight DESC LIMIT 4"""],
["c6_industry_share_1211", None, f"""WITH w AS (SELECT f.ticker, f.weight, u."Industry" AS ind FROM public.feature_08_weight(DATE '2026-12-11') f JOIN {U} u ON u."Ticker" = f.ticker AND u."Security Type"='stock' WHERE u."Industry" = 'Real Estate Management & Development')
SELECT count(*) AS n, round((max(weight) / sum(weight) * 100)::numeric, 1) AS top_share_pct, (SELECT ticker FROM w ORDER BY weight DESC LIMIT 1) AS top FROM w"""]]
json.dump({"mode": "APPLY", "migrations": [], "probes": probes}, open('p8_params.json', 'w'), indent=1)
