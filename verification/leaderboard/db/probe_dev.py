"""Leaderboard data mapping (verification/leaderboard/DATA_MAPPING.md): the read-only probes of dev behind it.

Every statement runs through pgweb (role pgweb, default_transaction_read_only=on; verification/terminal_api/pgq.py) one at
a time. Each read is bounded: catalogs, the newest dates through an index (ORDER BY ... LIMIT 1), one ticker, one to five
broker dates, or a non-regular slice of Feature 03 (about 30,000 rows). The large reads a publisher would make (20 or 250
broker dates of Feature 05) are EXPLAINed without ANALYZE. Nothing is written; no secret is printed.

  python3 verification/leaderboard/db/probe_dev.py [ID ...]   (no ID: every probe; the log of 2026-12-07 is probe_20261207.log)

The dates are fixed to the newest broker date on dev when this was written (2026-11-09) so the log can be compared later.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'verification/terminal_api'))
from pgq import q  # noqa: E402

STOCKS = """(SELECT "Ticker" FROM public."IDX_Stock_Universe" WHERE "Security Type" = 'stock')"""
D = "DATE '2026-11-09'"                      # the newest broker date on dev, 2026-12-07
W5 = "DATE '2026-11-03' AND DATE '2026-11-09'"    # the 5 newest broker dates
W20 = "DATE '2026-10-13' AND DATE '2026-11-09'"   # the 20 newest broker dates
Y1 = "DATE '2025-11-10' AND DATE '2026-11-09'"    # one year of broker dates

PROBES = [
    ('C1', 'Relevant public tables, estimated rows and size (catalog only)', """
SELECT c.relname, c.relkind, c.reltuples::bigint AS est_rows, pg_size_pretty(pg_total_relation_size(c.oid)) AS total
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r','v','p','m')
  AND (c.relname ILIKE 'feature_0%' OR c.relname ILIKE 'idx_%' OR c.relname ILIKE 'stock_list%'
       OR c.relname = 'Price_Stock_Indonesia_IDX' OR c.relname ILIKE '%nego%' OR c.relname ILIKE '%tunai%'
       OR c.relname ILIKE '%cross%' OR c.relname ILIKE '%block%' OR c.relname ILIKE '%index_entity%' OR c.relname ILIKE '%broker%')
ORDER BY 1"""),
    ('C2', 'Table_Catalog rows of the sources', """
SELECT table_name, category, documentation_status, left(definition, 160) AS definition, left(update_rule, 120) AS update_rule
FROM public."Table_Catalog" WHERE table_name IN ('Feature_03_Stock_Broker_Daily','Feature_05_Foreign_Domestic_Broker_Detail',
  'Feature_06_Foreign_Domestic','Feature_06_Foreign_Domestic_INDEX','IDX_Broker_Profile','IDX_Broker_Summary','Stock_List',
  'Stock_List_Member','Stock_List_Member_History','IDX_Stock_Universe','Price_Stock_Indonesia_IDX','Feature_Index_Entity')
ORDER BY 1"""),
    ('C3', 'Feature_Catalog formulas the ext fields would reuse', """
SELECT feature_table, feature_column, version, unit, minimum_history, left(calculation, 400) AS calculation
FROM public."Feature_Catalog"
WHERE is_active AND ((feature_table = 'Feature_06_Foreign_Domestic' AND feature_column IN ('foreign_net_zscore_5d_base252d',
  'foreign_net_percentile_5d_base252d','foreign_buy_1d','foreign_net_5d','foreign_buy_days_20d'))
  OR (feature_table = 'Feature_03_Stock_Broker_Daily' AND feature_column IN ('top3_buyer_share','net_buy_broker_count',
  'institutional_net_value','retail_net_value','total_buy_value','top_buyer')))
ORDER BY 1, 2"""),
    ('F1', 'Newest and oldest broker dates (Feature 05, 06, 03), newest Feature 01 and IHSG price dates, Feature 09, last broker round', f"""
SELECT 'F05 newest' AS what, (SELECT trade_date::text FROM public."Feature_05_Foreign_Domestic_Broker_Detail" ORDER BY trade_date DESC LIMIT 1) AS value
UNION ALL SELECT 'F05 oldest', (SELECT trade_date::text FROM public."Feature_05_Foreign_Domestic_Broker_Detail" ORDER BY trade_date LIMIT 1)
UNION ALL SELECT 'F06 newest', (SELECT trade_date::text FROM public."Feature_06_Foreign_Domestic" ORDER BY trade_date DESC LIMIT 1)
UNION ALL SELECT 'F03 newest', (SELECT date::text FROM public."Feature_03_Stock_Broker_Daily" ORDER BY date DESC LIMIT 1)
UNION ALL SELECT 'F01 newest', (SELECT date::text FROM public."Feature_01_Stock_Daily" ORDER BY date DESC LIMIT 1)
UNION ALL SELECT 'IHSG final price newest', (SELECT max(date)::text FROM public."Price_Stock_Indonesia_IDX" WHERE ticker = 'IHSG' AND timeframe = 'Daily' AND is_final)
UNION ALL SELECT 'F09 as_of', (SELECT max(as_of)::text FROM public."Feature_09_Broker_Stock")
UNION ALL SELECT 'last APPLY broker round finished', (SELECT max(finished_at)::text FROM public."Monitoring_Stockbit_Update" WHERE mode = 'APPLY' AND status = 'SUCCESS')"""),
    ('F2', 'Broker dates (IHSG Feature 06 INDEX, Regular): count since 2025-01-02 and in all, the 252nd and 300th newest', """
SELECT count(*) FILTER (WHERE trade_date >= DATE '2025-01-02') AS since_2025, count(*) AS all_dates, min(trade_date)::text AS first, max(trade_date)::text AS last,
  (SELECT d::text FROM (SELECT trade_date AS d FROM public."Feature_06_Foreign_Domestic_INDEX" WHERE ticker = 'IHSG' AND market_board = 'Regular' ORDER BY trade_date DESC LIMIT 1 OFFSET 251) z) AS d252,
  (SELECT d::text FROM (SELECT trade_date AS d FROM public."Feature_06_Foreign_Domestic_INDEX" WHERE ticker = 'IHSG' AND market_board = 'Regular' ORDER BY trade_date DESC LIMIT 1 OFFSET 299) z) AS d300
FROM public."Feature_06_Foreign_Domestic_INDEX" WHERE ticker = 'IHSG' AND market_board = 'Regular'"""),
    ('F3', 'overview-stocks today: the 300 newest IHSG price sessions and the broker dates among them', """
WITH p AS (SELECT date FROM public."Price_Stock_Indonesia_IDX" WHERE ticker = 'IHSG' AND timeframe = 'Daily' AND is_final ORDER BY date DESC LIMIT 300)
SELECT (SELECT min(date)::text FROM p) AS first_series_date, (SELECT max(date)::text FROM p) AS last_series_date,
  (SELECT count(*) FROM public."Feature_06_Foreign_Domestic_INDEX" WHERE ticker = 'IHSG' AND market_board = 'Regular' AND trade_date >= (SELECT min(date) FROM p)) AS broker_dates_in_series,
  (SELECT count(*) FROM p WHERE date NOT IN (SELECT trade_date FROM public."Feature_06_Foreign_Domestic_INDEX" WHERE ticker = 'IHSG' AND market_board = 'Regular')) AS price_dates_without_broker"""),
    ('F4', 'broker_summary_date_quality of the 25 newest broker dates', """
SELECT status, count(*), min(trade_date)::text, max(trade_date)::text FROM (SELECT * FROM public.broker_summary_date_quality ORDER BY trade_date DESC LIMIT 25) z GROUP BY 1"""),
    ('B1', 'Broker profile: domicile type x usage classification', """
SELECT broker_type, coalesce(broker_classification, '(null)') AS classification, count(*) FROM public."IDX_Broker_Profile" GROUP BY 1, 2 ORDER BY 1, 2"""),
    ('B2', 'Broker profile history: versions captured', """
SELECT count(*) AS rows, count(DISTINCT broker_code) AS brokers, min(valid_from)::text AS first_valid_from, max(valid_from)::text AS last_valid_from,
  count(*) FILTER (WHERE recorded_to IS NOT NULL) AS superseded FROM public."IDX_Broker_Profile_History\""""),
    ('B3', f'Brokers trading on {D} without a profile', f"""
SELECT count(DISTINCT f.broker) AS brokers, count(DISTINCT f.broker) FILTER (WHERE p.broker_code IS NULL) AS without_profile
FROM public."Feature_05_Foreign_Domestic_Broker_Detail" f LEFT JOIN public."IDX_Broker_Profile" p ON p.broker_code = f.broker
WHERE f.trade_date = {D}"""),
    ('L1', 'Stock lists by kind (Stock_List) and the INDEX lists with their members', """
SELECT l.list_kind, l.code, l.is_enabled, l.last_seen_at::date::text AS as_of, count(m."Ticker") AS members
FROM public."Stock_List" l LEFT JOIN public."Stock_List_Member" m ON m.list_key = l.list_key
WHERE l.list_kind = 'INDEX' GROUP BY l.list_kind, l.code, l.is_enabled, l.last_seen_at, l.sort_order ORDER BY l.sort_order"""),
    ('L2', 'Stock list member history: first capture', """
SELECT count(*) AS rows, min(valid_from)::text AS first_valid_from, max(valid_from)::text AS last_valid_from, count(*) FILTER (WHERE recorded_to IS NOT NULL) AS superseded
FROM public."Stock_List_Member_History\""""),
    ('U1', 'IDX_Stock_Universe by security type, undefined sectors', """
SELECT "Security Type", count(*), count(*) FILTER (WHERE "Sector" = 'Undefined') AS undefined_sector FROM public."IDX_Stock_Universe" GROUP BY 1 ORDER BY 1"""),
    ('R1', f'Feature 05 on {D}: rows by board x investor type (stocks)', f"""
SELECT f.market_board, f.investor_type, count(*) AS rows, count(DISTINCT f.ticker) AS tickers, count(DISTINCT f.broker) AS brokers,
  round(sum(f.buy_value) / 1e9, 2) AS buy_bn
FROM public."Feature_05_Foreign_Domestic_Broker_Detail" f WHERE f.trade_date = {D} AND f.ticker IN {STOCKS}
GROUP BY 1, 2 ORDER BY 1, 2"""),
    ('R2', 'Domestic net = -foreign net? Regular stock rows of the 20 newest broker dates (Feature 06)', f"""
SELECT count(*) AS rows, count(*) FILTER (WHERE foreign_net_1d + domestic_net_1d <> 0) AS not_mirror, count(*) FILTER (WHERE source_balance_gap) AS gap_rows
FROM public."Feature_06_Foreign_Domestic" WHERE trade_date BETWEEN {W20} AND market_board = 'Regular' AND ticker IN {STOCKS}"""),
    ('N1', 'Non-regular stock-days per month, one year (Feature 03, stocks)', f"""
SELECT to_char(date_trunc('month', f.date), 'YYYY-MM') AS month, count(DISTINCT f.date) AS sessions,
  count(*) FILTER (WHERE f.market_board = 'Nego') AS nego_stock_days, round(sum(f.total_buy_value) FILTER (WHERE f.market_board = 'Nego') / 1e12, 2) AS nego_tn,
  count(*) FILTER (WHERE f.market_board = 'Tunai') AS tunai_stock_days, round(sum(f.total_buy_value) FILTER (WHERE f.market_board = 'Tunai') / 1e9, 2) AS tunai_bn
FROM public."Feature_03_Stock_Broker_Daily" f
WHERE f.date BETWEEN DATE '2025-11-01' AND {D} AND f.market_board IN ('Nego', 'Tunai') AND f.ticker IN {STOCKS}
GROUP BY 1 ORDER BY 1"""),
    ('N2', 'Oldest Nego and Tunai rows (Feature 03)', """
SELECT (SELECT date::text FROM public."Feature_03_Stock_Broker_Daily" WHERE market_board = 'Nego' ORDER BY date LIMIT 1) AS nego_first,
  (SELECT date::text FROM public."Feature_03_Stock_Broker_Daily" WHERE market_board = 'Tunai' ORDER BY date LIMIT 1) AS tunai_first"""),
    ('N3', 'Non-regular stock-days of the 5 newest broker dates: one crossing (1 buy and 1 sell transaction), one buyer and one seller broker, or more (Feature 05)', f"""
WITH x AS (
  SELECT f.trade_date, f.ticker, f.market_board,
    count(DISTINCT f.broker) FILTER (WHERE f.buy_value > 0) AS buy_brokers, count(DISTINCT f.broker) FILTER (WHERE f.sell_value > 0) AS sell_brokers,
    sum(f.buy_freq) AS buy_tx, sum(f.sell_freq) AS sell_tx, sum(f.buy_value) AS value, bool_or(f.buy_freq IS NULL OR f.sell_freq IS NULL) AS freq_null
  FROM public."Feature_05_Foreign_Domestic_Broker_Detail" f
  WHERE f.trade_date BETWEEN {W5} AND f.market_board IN ('Nego', 'Tunai') AND f.ticker IN {STOCKS}
  GROUP BY 1, 2, 3)
SELECT market_board, count(DISTINCT trade_date) AS dates, count(*) AS stock_days, count(*) FILTER (WHERE buy_tx = 1 AND sell_tx = 1) AS single_crossing,
  count(*) FILTER (WHERE buy_brokers = 1 AND sell_brokers = 1) AS one_buyer_one_seller, count(*) FILTER (WHERE buy_brokers > 1 OR sell_brokers > 1) AS several_brokers,
  count(*) FILTER (WHERE freq_null) AS freq_null,
  round(100.0 * sum(value) FILTER (WHERE buy_tx = 1 AND sell_tx = 1) / sum(value), 1) AS pct_value_single,
  round(100.0 * sum(value) FILTER (WHERE buy_brokers = 1 AND sell_brokers = 1) / sum(value), 1) AS pct_value_1x1,
  percentile_disc(0.5) WITHIN GROUP (ORDER BY buy_tx) AS median_buy_tx, max(buy_tx) AS max_buy_tx
FROM x GROUP BY 1 ORDER BY 1"""),
    ('N4', f'The one-buyer-one-seller Nego stock-days of {D}: implied price against the Regular close', f"""
WITH s AS (
  SELECT f.ticker, sum(f.buy_value) AS value, sum(f.buy_lots) AS lots,
    count(DISTINCT f.broker) FILTER (WHERE f.buy_value > 0) AS nb, count(DISTINCT f.broker) FILTER (WHERE f.sell_value > 0) AS ns,
    string_agg(DISTINCT f.broker || '-' || left(f.investor_type, 1), ',') FILTER (WHERE f.buy_value > 0) AS buyer,
    string_agg(DISTINCT f.broker || '-' || left(f.investor_type, 1), ',') FILTER (WHERE f.sell_value > 0) AS seller
  FROM public."Feature_05_Foreign_Domestic_Broker_Detail" f
  WHERE f.trade_date = {D} AND f.market_board = 'Nego' AND f.ticker IN {STOCKS} GROUP BY 1)
SELECT s.ticker, round(s.value / 1e9, 2) AS value_bn, round(s.value / (s.lots * 100), 2) AS nego_px, p.close AS regular_close,
  round(100 * ((s.value / (s.lots * 100)) / p.close - 1), 2) AS prem_pct, s.buyer, s.seller
FROM s LEFT JOIN public."Price_Stock_Indonesia_IDX" p ON p.ticker = s.ticker AND p.date = {D} AND p.timeframe = 'Daily' AND p.is_final
WHERE s.nb = 1 AND s.ns = 1 ORDER BY s.value DESC LIMIT 12"""),
    ('N5', f'What Feature 03 keeps of a non-regular stock-day ({D}): net per broker, so a broker crossing itself shows no top buyer', f"""
SELECT ticker, market_board, total_buy_value::bigint, active_broker_count, top_buyer, top_buyer_net_value::bigint, top_seller, top_seller_net_value::bigint
FROM public."Feature_03_Stock_Broker_Daily" WHERE date = {D} AND market_board IN ('Nego', 'Tunai') ORDER BY total_buy_value DESC LIMIT 6"""),
    ('N6', 'Market foreign flow per board, 5 newest broker dates (IHSG, Feature 06 INDEX)', """
SELECT trade_date::text, market_board, round(foreign_buy_1d / 1e9, 1) AS fbuy_bn, round(foreign_sell_1d / 1e9, 1) AS fsell_bn,
  round(foreign_net_1d / 1e9, 1) AS fnet_bn, round((foreign_buy_1d + domestic_buy_1d) / 1e9, 1) AS value_bn
FROM public."Feature_06_Foreign_Domestic_INDEX" WHERE ticker = 'IHSG' AND trade_date >= DATE '2026-11-03' ORDER BY 1, 2"""),
    ('S1', f'BBCA, GOTO, TLKM on {D} (Regular): the Feature 06 and Feature 03 values the ext.stocks fields would read', f"""
SELECT s.ticker, s.foreign_buy_1d::bigint AS fbuy_1d, s.foreign_sell_1d::bigint AS fsell_1d, s.foreign_net_1d::bigint AS fnet_1d, s.foreign_net_5d::bigint AS fnet_5d,
  round(s.foreign_net_zscore_5d_base252d::numeric, 3) AS z5_f06, round(s.foreign_net_percentile_5d_base252d::numeric, 2) AS pctl5_f06_midrank,
  c.net_buy_broker_count AS k_1d, round(c.top3_buyer_share::numeric, 4) AS cr3_1d, c.total_buy_value::bigint AS total_buy,
  c.institutional_net_value::bigint AS inst_net, c.retail_net_value::bigint AS retail_net,
  round(100 * (c.institutional_net_value - c.retail_net_value) / nullif(c.total_buy_value, 0), 2) AS ir_1d
FROM public."Feature_06_Foreign_Domestic" s
JOIN public."Feature_03_Stock_Broker_Daily" c ON c.ticker = s.ticker AND c.date = s.trade_date AND c.market_board = s.market_board
WHERE s.ticker IN ('BBCA', 'TLKM', 'GOTO') AND s.market_board = 'Regular' AND s.trade_date = {D} ORDER BY 1"""),
    ('S2', 'BBCA top-3 score, buyers, sellers, k and CR3 over the 5 newest broker dates (Feature 05, Regular, brokers summed over both investor types)', f"""
WITH b AS (SELECT broker, sum(net_value) AS net FROM public."Feature_05_Foreign_Domestic_Broker_Detail"
           WHERE ticker = 'BBCA' AND market_board = 'Regular' AND trade_date BETWEEN {W5} GROUP BY broker),
t AS (SELECT sum(buy_value) AS total_buy FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE ticker = 'BBCA' AND market_board = 'Regular' AND trade_date BETWEEN {W5}),
top AS (SELECT (SELECT coalesce(sum(net), 0) FROM (SELECT net FROM b WHERE net > 0 ORDER BY net DESC LIMIT 3) x) AS top3_buy,
               (SELECT coalesce(sum(-net), 0) FROM (SELECT net FROM b WHERE net < 0 ORDER BY net LIMIT 3) y) AS top3_sell,
               (SELECT string_agg(broker, ',' ORDER BY net DESC) FROM (SELECT broker, net FROM b WHERE net > 0 ORDER BY net DESC LIMIT 3) x) AS buyers,
               (SELECT string_agg(broker, ',' ORDER BY net) FROM (SELECT broker, net FROM b WHERE net < 0 ORDER BY net LIMIT 3) y) AS sellers,
               (SELECT count(*) FROM b WHERE net > 0) AS k_5d, (SELECT sum(net) FROM b WHERE net > 0) AS pos_total)
SELECT round(top3_buy / 1e9, 2) AS top3_buy_bn, round(top3_sell / 1e9, 2) AS top3_sell_bn, round(t.total_buy / 1e9, 2) AS total_buy_bn,
  round(100 * (top3_buy - top3_sell) / t.total_buy, 2) AS top3_score_5d, buyers, sellers, k_5d,
  round((SELECT sum(net) FROM (SELECT net FROM b WHERE net > 0 ORDER BY net DESC LIMIT 3) z) / pos_total, 4) AS cr3_5d
FROM top, t"""),
    ('S3', 'BBCA: Feature 06 z and percentile against the spec rule recomputed from its stored 5-session sums (previous 252, sample SD)', f"""
WITH h AS (SELECT trade_date, foreign_net_5d AS v FROM public."Feature_06_Foreign_Domestic" WHERE ticker = 'BBCA' AND market_board = 'Regular' AND trade_date <= {D} ORDER BY trade_date DESC LIMIT 253),
cur AS (SELECT v FROM h ORDER BY trade_date DESC LIMIT 1), prev AS (SELECT v FROM h ORDER BY trade_date DESC OFFSET 1)
SELECT (SELECT count(*) FROM prev) AS n_prev, round(((SELECT v FROM cur) - avg(v)) / stddev_samp(v), 4) AS z_recomputed,
  round(100.0 * count(*) FILTER (WHERE v < (SELECT v FROM cur)) / count(*), 2) AS pctl_strictly_below,
  round(100.0 * (count(*) FILTER (WHERE v < (SELECT v FROM cur)) + 0.5 * count(*) FILTER (WHERE v = (SELECT v FROM cur))) / count(*), 2) AS pctl_midrank
FROM prev"""),
    ('S4', f'Regular stocks on {D}: Feature 06 z5 NULL, 5-session foreign net exactly 0 (ties), foreign gross >= Rp 1 bn', f"""
SELECT count(*) AS stocks, count(*) FILTER (WHERE foreign_net_zscore_5d_base252d IS NULL) AS z_null, count(*) FILTER (WHERE foreign_net_5d = 0) AS fnet5_zero,
  count(*) FILTER (WHERE foreign_buy_1d + foreign_sell_1d >= 1e9) AS gross_ge_1bn
FROM public."Feature_06_Foreign_Domestic" WHERE trade_date = {D} AND market_board = 'Regular' AND ticker IN {STOCKS}"""),
    # the publisher's reads, planned only (no ANALYZE: the 20-date and one-year reads of Feature 05 are large)
    ('E1', 'PLAN: Feature 06 foreign buy/sell of the 5 newest broker dates (fbuy/fsell 1d and 5d)', f"""
EXPLAIN SELECT ticker, trade_date, foreign_buy_1d, foreign_sell_1d FROM public."Feature_06_Foreign_Domestic"
WHERE trade_date BETWEEN {W5} AND market_board = 'Regular' AND ticker IN {STOCKS}"""),
    ('E2', 'PLAN: Feature 06 one broker date, z and percentile (foreign_z5, foreign_pctl5)', f"""
EXPLAIN SELECT ticker, foreign_net_zscore_5d_base252d, foreign_net_percentile_5d_base252d FROM public."Feature_06_Foreign_Domestic"
WHERE trade_date = {D} AND market_board = 'Regular'"""),
    ('E3', 'PLAN: Feature 03 20 broker dates (inst_retail 5d/20d, buyers_1d, cr3_1d, daily.ir)', f"""
EXPLAIN SELECT ticker, date, total_buy_value, institutional_net_value, retail_net_value, net_buy_broker_count, top3_buyer_share
FROM public."Feature_03_Stock_Broker_Daily" WHERE date BETWEEN {W20} AND market_board = 'Regular'"""),
    ('E4', 'PLAN: Feature 05 20 broker dates, Regular, net per stock and broker (top-3 10D, CR3 and k 5D/20D, top institution broker)', f"""
EXPLAIN SELECT ticker, broker, sum(net_value), sum(buy_value) FROM public."Feature_05_Foreign_Domestic_Broker_Detail"
WHERE trade_date BETWEEN {W20} AND market_board = 'Regular' GROUP BY 1, 2"""),
    ('E5', 'PLAN: Feature 05 one broker date, every board (the read of one new day)', f"""
EXPLAIN SELECT ticker, broker, investor_type, market_board, buy_value, sell_value FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE trade_date = {D}"""),
    ('E6', 'PLAN: Feature 05 one year of non-regular rows (crossing sides)', f"""
EXPLAIN SELECT trade_date, ticker, market_board, broker, investor_type, buy_value, sell_value, buy_lots, sell_lots, buy_freq, sell_freq
FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE trade_date BETWEEN {Y1} AND market_board IN ('Nego', 'Tunai')"""),
    ('E7', 'PLAN: Feature 03 one year of non-regular stock-days', f"""
EXPLAIN SELECT date, ticker, market_board, total_buy_value, top_buyer, top_seller FROM public."Feature_03_Stock_Broker_Daily"
WHERE date BETWEEN {Y1} AND market_board IN ('Nego', 'Tunai')"""),
]


def main(only):
    first = True
    for pid, title, sql in PROBES:
        if only and pid not in only:
            continue
        r = q(sql.strip())
        if not first:
            print()
        first = False
        print(f'## {pid} {title} ({r["_ms"]} ms)')
        if 'error' in r:
            print('ERROR:', str(r['error'])[:300])
            continue
        print(' | '.join(r.get('columns', [])))
        for row in r.get('rows', []):
            print(' | '.join('' if x is None else str(x)[:200] for x in row).rstrip())


if __name__ == '__main__':
    main(set(sys.argv[1:]))
