import json
probes = []
probes.append(["c5_readers_of_size_fn", None, """SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND (p.prosrc ILIKE '%overview_stock_size%') ORDER BY 1"""])
probes.append(["c5_readers_of_size_fn_views", None, """SELECT schemaname, viewname FROM pg_views WHERE definition ILIKE '%overview_stock_size%' OR definition ILIKE '%stock_traded_value_20d%' OR definition ILIKE '%stock_market_cap%' LIMIT 10"""])
probes.append(["c5_weight_fn_fingerprint_inputs", None, """SELECT proname, length(prosrc) AS len, prosrc ILIKE '%stock_market_cap%' AS calls_market_cap, prosrc ILIKE '%interval%' AS has_window, md5(prosrc) FROM pg_proc WHERE oid IN (to_regprocedure('public.feature_08_weight(date)'), to_regprocedure('public.overview_stock_size(date)'), to_regprocedure('public.stock_market_cap(date)')) ORDER BY 1"""])
probes.append(["c5_mcap_rows_by_source_1214", None, """SELECT market_cap_source, count(*) FROM public."Price_Stock_Indonesia_IDX" WHERE date = DATE '2026-12-14' AND timeframe='Daily' AND is_final AND market_cap IS NOT NULL GROUP BY 1 ORDER BY 1"""])
json.dump({"mode": "APPLY", "migrations": [], "probes": probes}, open('p6_params.json', 'w'), indent=1)
