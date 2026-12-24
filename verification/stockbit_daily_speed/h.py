import sys, re, json, time
sys.path.insert(0,'/home/user/saniti/verification/terminal_api'); import pgq
F02COLS='''date, ticker, broker, investor_type, market_board, broker_classification,
    buy_value_1d, sell_value_1d, net_value_1d, buy_lots_1d, sell_lots_1d, net_lots_1d,
    net_value_5d, net_value_20d, net_value_60d, net_lots_5d, net_lots_20d, net_lots_60d,
    buy_days_20d, sell_days_20d, active_days_20d, stock_trading_days_20d, buy_day_ratio_20d, buy_share_active_days_20d,
    buy_days_60d, sell_days_60d, active_days_60d, stock_trading_days_60d, buy_day_ratio_60d, buy_share_active_days_60d,
    net_value_zscore_20d, net_value_zscore_60d, net_value_percentile_20d, net_value_percentile_60d,
    positive_net_value_20d, largest_buy_day_20d, largest_buy_day_share_20d'''
PRE="SET max_parallel_workers_per_gather=0;SET jit=off;SET work_mem='64MB';SET enable_mergejoin=off;"
def ticks_sql(pairs): return 'VALUES '+','.join(f"('{t}'::text,'{p}'::date)" for t,p in pairs)
def newq(pairs, f='f02_batch.sql'):
    return open('/tmp/claude-0/s/295281322873/scratchpad/fable/'+f).read().replace('__TICKS__',ticks_sql(pairs))
def stored(pairs):
    return ' UNION ALL '.join(f"""SELECT {F02COLS} FROM public."Feature_02_Broker_Rolling" WHERE ticker='{t}' AND date>='{p}'""" for t,p in pairs)
def equal(pairs, f='f02_batch.sql'):
    n=newq(pairs,f); s=stored(pairs)
    r=pgq.q(PRE+f"WITH n AS MATERIALIZED ({n}), s AS MATERIALIZED ({s}) SELECT (SELECT count(*) FROM n),(SELECT count(*) FROM s),(SELECT count(*) FROM (SELECT * FROM n EXCEPT ALL SELECT * FROM s) x),(SELECT count(*) FROM (SELECT * FROM s EXCEPT ALL SELECT * FROM n) y)")
    return r.get('error') or r['rows'][0], r['_ms']
def timing(pairs, f='f02_batch.sql', explain=False):
    n=newq(pairs,f)
    if explain:
        r=pgq.q(PRE+"EXPLAIN (ANALYZE, BUFFERS) SELECT count(*), sum(hashtext(z::text)::bigint) FROM ("+n+") z")
        return r.get('error') or '\n'.join(x[0] for x in r['rows'])
    r=pgq.q(PRE+"SELECT count(*), sum(hashtext(z::text)::bigint) FROM ("+n+") z")
    return r.get('error') or r['rows'][0], r['_ms']
def tickers(P='2026-12-11'):
    return [r[0] for r in pgq.q(f"""SELECT ticker FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE trade_date='{P}' GROUP BY 1 ORDER BY 1""")['rows']]
_c6=None
def cols6():
    global _c6
    if _c6 is None:
        r=pgq.q("select column_name from information_schema.columns where table_schema='public' and table_name='Feature_06_Foreign_Domestic' order by ordinal_position")
        _c6=[x[0] for x in r['rows']]; assert _c6[-1]=='calculated_at', _c6[-3:]
    return ','.join('"'+c+'"' for c in _c6[:-1])
def new6(pairs): return open('/tmp/claude-0/s/295281322873/scratchpad/fable/f06_batch.sql').read().replace('__TICKS__',ticks_sql(pairs))
def equal6(pairs):
    n=new6(pairs); s=' UNION ALL '.join(f"""SELECT {cols6()} FROM public."Feature_06_Foreign_Domestic" WHERE ticker='{t}' AND trade_date>='{p}'""" for t,p in pairs)
    r=pgq.q(PRE+f"WITH n AS MATERIALIZED ({n}), s AS MATERIALIZED ({s}) SELECT (SELECT count(*) FROM n),(SELECT count(*) FROM s),(SELECT count(*) FROM (SELECT * FROM n EXCEPT ALL SELECT * FROM s) x),(SELECT count(*) FROM (SELECT * FROM s EXCEPT ALL SELECT * FROM n) y)")
    return r.get('error') or r['rows'][0], r['_ms']
def timing6(pairs, explain=False):
    n=new6(pairs)
    r=pgq.q(PRE+("EXPLAIN (ANALYZE) " if explain else "")+"SELECT count(*), sum(hashtext(z::text)::bigint) FROM ("+n+") z")
    if explain: return r.get('error') or '\n'.join(x[0] for x in r['rows'])
    return r.get('error') or r['rows'][0], r['_ms']
