"""INDEX gate: the proposed process for the *_INDEX broker tables, as SELECT statements, against the stored rows.
Warm-up broker rows come from the stored Feature_05_..._INDEX; raw IDX_Broker_Summary is read from the first changed
date (Feature 02/03/05) and, as the stand-in of the proposed internal table of collapsed rows, from the window start
(Feature 06). The member rules and the aggregation are copied from scripts/backfill_index_entities.py (stage_members,
READ) and scripts/backfill_index_features.py (stage_raw, stage2, stage6)."""
import sys, os, re, json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+'/'); import g
from g import pgq
F5I='public."Feature_05_Foreign_Domestic_Broker_Detail_INDEX"'; F6I='public."Feature_06_Foreign_Domestic_INDEX"'
def arr(xs): return 'ARRAY['+','.join(f"'{x}'" for x in xs)+']::text[]'
def window_first(F, sessions=330):
    r=pgq.q(f"""WITH RECURSIVE s(d, n) AS (SELECT max("Date"), 1 FROM public."IDX_Broker_Summary" WHERE "Date" < '{F}'
      UNION ALL SELECT (SELECT max("Date") FROM public."IDX_Broker_Summary" WHERE "Date" < s.d), n + 1 FROM s WHERE s.d IS NOT NULL AND n < {sessions})
      SELECT count(d), min(d)::date::text FROM s""")['rows'][0]
    assert int(r[0])==sessions; return r[1][:10]
def members(ents):
    t=arr([e for e in ents if e!='IHSG'] or ['-'])
    return f"""entity_member AS MATERIALIZED (
      WITH lists AS (
        SELECT h.list_key, h."Ticker" AS symbol, h.pit_valid_from AS f, coalesce(h.pit_valid_to, 'infinity'::date) AS t
        FROM public."Stock_List_Member_History" h
        WHERE h.list_key IN (SELECT list_key FROM public."Feature_Index_Entity" WHERE ticker = ANY({t}))
          AND (h.pit_valid_to IS NULL OR h.pit_valid_from < h.pit_valid_to)),
      list_first AS (SELECT list_key, min(f) AS first FROM lists GROUP BY list_key),
      universe AS (
        SELECT h."Ticker" AS symbol, h."Sector" AS sector, h."Security Type" AS kind, h.pit_valid_from AS f,
               coalesce(h.pit_valid_to, 'infinity'::date) AS t
        FROM public."IDX_Stock_Universe_History" h
        WHERE h.pit_valid_to IS NULL OR h.pit_valid_from < h.pit_valid_to),
      stock_first AS (SELECT symbol, min(f) AS first FROM universe GROUP BY symbol)
      SELECT e.ticker, l.symbol, CASE WHEN l.f = lf.first THEN '-infinity'::date ELSE l.f END AS valid_from, l.t AS valid_to
      FROM public."Feature_Index_Entity" e JOIN lists l ON l.list_key = e.list_key JOIN list_first lf ON lf.list_key = e.list_key
      WHERE e.member_source = 'STOCK_LIST' AND e.ticker = ANY({t})
      UNION ALL
      SELECT e.ticker, u.symbol, CASE WHEN u.f = sf.first THEN '-infinity'::date ELSE u.f END, u.t
      FROM public."Feature_Index_Entity" e JOIN universe u ON u.sector = e.sector AND u.kind = 'stock'
      JOIN stock_first sf ON sf.symbol = u.symbol
      WHERE e.member_source = 'UNIVERSE_SECTOR' AND e.ticker = ANY({t}))"""
def raw_d(ents, lo, mat="MATERIALIZED"):
    """r, j, d: the per-broker aggregate (backfill_index_entities READ; IHSG: backfill_index_features.stage_raw)."""
    ih='IHSG' in ents; only_ih=ents==['IHSG']
    sym='' if ih else ('AND "Symbol" IN (SELECT symbol FROM entity_member)' if mat=="MATERIALIZED" else 'AND ("Symbol"::text || \'\') IN (SELECT symbol FROM entity_member)')
    j=[] if only_ih else ["""SELECT r.*, m.ticker FROM r JOIN entity_member m ON m.symbol = r."Symbol" AND r."Date" >= m.valid_from AND r."Date" < m.valid_to"""]
    if ih: j.append("SELECT r.*, 'IHSG'::text AS ticker FROM r")
    return f"""r AS {mat} (
        SELECT "Date", "Symbol", "Broker", "Investor Type", "Market Board", "Buy Value", "Sell Value", "Buy Lots",
               "Sell Lots", buy_freq, sell_freq, SUM("Buy Value") OVER w <> SUM("Sell Value") OVER w AS gap
        FROM public."IDX_Broker_Summary" WHERE "Date" >= '{lo}' {sym}
        WINDOW w AS (PARTITION BY "Date", "Symbol", "Market Board")),
     j AS ({' UNION ALL '.join(j)}),
     d AS {mat} (
        SELECT "Date" AS trade_date, ticker, "Broker"::text AS broker, "Market Board"::text AS market_board,
               "Investor Type"::text AS investor_type, SUM("Buy Value") AS bv, SUM("Sell Value") AS sv,
               SUM("Buy Value" - "Sell Value") AS nv, SUM("Buy Lots") AS bl, SUM("Sell Lots") AS sl,
               SUM("Buy Lots" - "Sell Lots") AS nl, SUM(buy_freq)::bigint AS bf, SUM(sell_freq)::bigint AS sf,
               bool_or(gap) AS gap, COUNT(*) AS n, COUNT(buy_freq) AS nb, COUNT(sell_freq) AS ns
        FROM j GROUP BY 1, 2, 3, 4, 5)"""
def diff(a,b): return f"(SELECT count(*) FROM {a}),(SELECT count(*) FROM {b}),(SELECT count(*) FROM (SELECT * FROM {b} EXCEPT ALL SELECT * FROM {a}) x),(SELECT count(*) FROM (SELECT * FROM {a} EXCEPT ALL SELECT * FROM {b}) y)"
def stmt_a(ents, F, W):
    """Feature 05, 02, 03 _INDEX rows from F: new process vs stored."""
    c5=g.csv('Feature_05_Foreign_Domestic_Broker_Detail_INDEX'); c2=g.csv('Feature_02_Broker_Rolling_INDEX'); c3=g.csv('Feature_03_Stock_Broker_Daily_INDEX')
    n2=g.new02([(e,F) for e in ents], src='src5')
    assert n2.lstrip().startswith('WITH '); n2=n2.lstrip()[5:]              # its CTEs join ours
    k=n2.rindex('SELECT history.date, history.ticker'); n2_ctes, n2_sel=n2[:k].rstrip().rstrip(','), n2[k:]
    f3=re.sub(r'--[^\n]*','',open(g.D+'live/refresh_feature_03.sql').read())
    f3q=g._sub(g._stmt(f3),{'p_changed_date':'NULL::date','p_tickers':'NULL::text[]'}).replace('public."Feature_02_Broker_Rolling"','new2')
    k3=len(g.COLS['Feature_03_Stock_Broker_Daily'])
    f3cols=','.join('"'+c+'"' for c,_ in g.COLS['Feature_03_Stock_Broker_Daily'])
    assert 'new2' in f3q
    e=arr(ents)
    return f"""WITH {members(ents)}, {raw_d(ents,F)},
     new5 AS MATERIALIZED (SELECT trade_date, ticker, broker, market_board, investor_type, bv AS buy_value, sv AS sell_value, nv AS net_value,
              bl AS buy_lots, sl AS sell_lots, nl AS net_lots, bf AS buy_freq, sf AS sell_freq, gap AS source_balance_gap FROM d),
     src5 AS MATERIALIZED (SELECT {c5} FROM {F5I} WHERE ticker = ANY({e}) AND trade_date >= '{W}' AND trade_date < '{F}'
              UNION ALL SELECT {c5} FROM new5),
     {n2_ctes},
     new2 AS MATERIALIZED (SELECT * FROM ({n2_sel}) AS x({c2})),
     new3 AS MATERIALIZED (SELECT {','.join('"'+c+'"' if c!='broker_concentration_hhi' else 'NULL::double precision' for c in g.cl('Feature_03_Stock_Broker_Daily'))}
              FROM ({f3q}) AS y({f3cols})),
     old5 AS MATERIALIZED (SELECT {c5} FROM {F5I} WHERE ticker = ANY({e}) AND trade_date >= '{F}'),
     old2 AS MATERIALIZED (SELECT {c2} FROM public."Feature_02_Broker_Rolling_INDEX" WHERE ticker = ANY({e}) AND date >= '{F}'),
     old3 AS MATERIALIZED (SELECT {c3} FROM public."Feature_03_Stock_Broker_Daily_INDEX" WHERE ticker = ANY({e}) AND date >= '{F}')
    SELECT {diff('new5','old5')}, {diff('new2','old2')}, {diff('new3','old3')}"""
PRIM=('foreign_buy_freq_1d','foreign_sell_freq_1d','domestic_buy_freq_1d','domestic_sell_freq_1d')
COVER=('frequency_source_rows','buy_freq_known_rows','sell_freq_known_rows','buy_freq_missing_rows','sell_freq_missing_rows')
def stmt_b(ents, F, W):
    """Feature 06 _INDEX rows from F: the final Feature 06 query on the collapsed rows (the stand-in of the proposed
    internal table, aggregated from raw from W), anchors as the current scripts seed them, then stage6's frequency
    columns and masks; vs stored."""
    c6=g.cl('Feature_06_Foreign_Domestic')            # 86 columns, as the function writes them
    n6=g.new06([(e,F) for e in ents], src5='strict5', src6='anchor6').lstrip()
    assert n6.startswith('WITH '); n6=n6[5:]
    k=n6.rindex('SELECT x.trade_date, x.ticker'); n6_ctes, n6_sel=n6[:k].rstrip().rstrip(','), n6[k:]
    e=arr(ents); ne=arr([x for x in ents if x!='IHSG'] or ['-'])
    def col(c):
        if c in PRIM: return f'fd.{c}'
        if 'freq' in c or 'ticket' in c:
            m='bad25' if 'vs_prev20d' in c else 'bad20' if '_20d' in c else 'bad'
            return f'CASE WHEN fm.{m} THEN NULL ELSE c6."{c}" END'
        return f'c6."{c}"'
    sel=','.join(col(c) for c in c6)+','+','.join('fd.'+c for c in COVER)
    stored=','.join('"'+c+'"' for c in c6)+','+','.join(COVER)
    return f"""WITH {members(ents)}, {raw_d(ents,W,"NOT MATERIALIZED")},
     collapsed AS MATERIALIZED (
        SELECT trade_date, ticker, market_board, investor_type, SUM(bv) AS buy_value, SUM(sv) AS sell_value, SUM(nv) AS net_value,
               SUM(bl) AS buy_lots, SUM(sl) AS sell_lots, SUM(bf)::bigint AS raw_buy_freq, SUM(sf)::bigint AS raw_sell_freq,
               bool_or(gap) AS source_balance_gap, SUM(n) AS n, SUM(nb) AS nb, SUM(ns) AS ns,
               SUM(CASE WHEN nb = n THEN bf END)::bigint AS buy_freq, SUM(CASE WHEN ns = n THEN sf END)::bigint AS sell_freq
        FROM d GROUP BY trade_date, ticker, market_board, investor_type),
     strict5 AS (SELECT * FROM collapsed),
     s0 AS MATERIALIZED (SELECT t.ticker, (SELECT CASE WHEN count(*) = 312 THEN min(x.d) END FROM (SELECT DISTINCT c.trade_date AS d FROM collapsed c
              WHERE c.ticker = t.ticker AND c.trade_date < '{F}' ORDER BY d DESC LIMIT 312) x) AS s0 FROM unnest({e}) AS t(ticker)),
     last6 AS (SELECT DISTINCT ON (ticker, market_board) ticker, market_board, foreign_cumulative_net AS c_f, domestic_cumulative_net AS c_d
              FROM {F6I} WHERE ticker = ANY({ne}) AND trade_date < '{F}' ORDER BY ticker, market_board, trade_date DESC),
     win6 AS (SELECT c.ticker, c.market_board, SUM(c.net_value) FILTER (WHERE c.investor_type = 'Foreign') AS n_f,
              SUM(c.net_value) FILTER (WHERE c.investor_type = 'Domestic') AS n_d
              FROM collapsed c JOIN s0 USING (ticker) WHERE c.trade_date >= s0.s0 AND c.trade_date < '{F}' GROUP BY 1, 2),
     anchor6 AS MATERIALIZED (
        SELECT l.ticker, l.market_board, s0.s0 - 1 AS trade_date, l.c_f - coalesce(w.n_f, 0) AS foreign_cumulative_net,
               l.c_d - coalesce(w.n_d, 0) AS domestic_cumulative_net
        FROM last6 l JOIN s0 USING (ticker) LEFT JOIN win6 w USING (ticker, market_board)
        UNION ALL
        SELECT ticker, market_board, trade_date, foreign_cumulative_net, domestic_cumulative_net
        FROM {F6I} WHERE ticker = 'IHSG' AND 'IHSG' = ANY({e}) AND trade_date < '{F}'),
     {n6_ctes},
     calc6 AS MATERIALIZED (SELECT * FROM ({n6_sel}) AS z({','.join('"'+c+'"' for c in c6)})),
     fd AS MATERIALIZED (SELECT ticker, trade_date, market_board, SUM(n)::bigint AS frequency_source_rows, SUM(nb)::bigint AS buy_freq_known_rows,
              SUM(ns)::bigint AS sell_freq_known_rows, SUM(n - nb)::bigint AS buy_freq_missing_rows, SUM(n - ns)::bigint AS sell_freq_missing_rows,
              CASE WHEN COUNT(*) FILTER (WHERE investor_type='Foreign')=0 THEN 0 ELSE SUM(raw_buy_freq) FILTER (WHERE investor_type='Foreign') END AS foreign_buy_freq_1d,
              CASE WHEN COUNT(*) FILTER (WHERE investor_type='Foreign')=0 THEN 0 ELSE SUM(raw_sell_freq) FILTER (WHERE investor_type='Foreign') END AS foreign_sell_freq_1d,
              CASE WHEN COUNT(*) FILTER (WHERE investor_type='Domestic')=0 THEN 0 ELSE SUM(raw_buy_freq) FILTER (WHERE investor_type='Domestic') END AS domestic_buy_freq_1d,
              CASE WHEN COUNT(*) FILTER (WHERE investor_type='Domestic')=0 THEN 0 ELSE SUM(raw_sell_freq) FILTER (WHERE investor_type='Domestic') END AS domestic_sell_freq_1d
              FROM collapsed GROUP BY ticker, trade_date, market_board),
     fm AS MATERIALIZED (
        SELECT q.*, bool_or(bad) OVER (PARTITION BY ticker, market_board ORDER BY trade_date ROWS BETWEEN 19 PRECEDING AND CURRENT ROW) AS bad20,
               bool_or(bad) OVER (PARTITION BY ticker, market_board ORDER BY trade_date ROWS BETWEEN 24 PRECEDING AND CURRENT ROW) AS bad25
        FROM (SELECT c.ticker, c.trade_date, b.market_board, coalesce(f.buy_freq_missing_rows + f.sell_freq_missing_rows > 0, false) AS bad
              FROM (SELECT DISTINCT ticker, trade_date FROM collapsed) c JOIN (SELECT DISTINCT ticker, market_board FROM collapsed) b USING (ticker)
              LEFT JOIN fd f ON f.ticker = c.ticker AND f.trade_date = c.trade_date AND f.market_board = b.market_board) q),
     new6 AS MATERIALIZED (SELECT {sel} FROM calc6 c6 JOIN fd USING (ticker, trade_date, market_board) JOIN fm USING (ticker, trade_date, market_board)),
     old6 AS MATERIALIZED (SELECT {stored} FROM {F6I} WHERE ticker = ANY({e}) AND trade_date >= '{F}')
    SELECT {diff('new6','old6')},
      (SELECT count(*) FROM s0 WHERE s0 IS NULL),
      (SELECT count(*) FROM (SELECT DISTINCT c.ticker, c.market_board FROM collapsed c JOIN s0 USING (ticker) WHERE c.trade_date >= s0.s0 AND c.ticker <> 'IHSG'
         EXCEPT SELECT ticker, market_board FROM last6) m)"""
def run(sql):
    r=pgq.q(g.PRE+sql); return (r.get('error') or r['rows'][0]), r['_ms']
if __name__=='__main__':
    F=sys.argv[1]; ents=sys.argv[3].split(','); W=window_first(F); print('W',W)
    if 'a' in sys.argv[2]: print('A [F05 new,stored,lost,extra | F02 | F03]',run(stmt_a(ents,F,W)))
    if 'b' in sys.argv[2]: print('B [F06 new,stored,lost,extra | s0 null | boards without stored row]',run(stmt_b(ents,F,W)))
