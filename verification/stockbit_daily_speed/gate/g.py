"""Equality gate harness (read-only, through pgweb). Every comparison is EXCEPT ALL both ways over every column but
calculated_at."""
import sys, re, json, time, os, threading
sys.path.insert(0,'/home/user/saniti/verification/terminal_api'); import pgq
D=os.path.dirname(os.path.abspath(__file__))+'/'
PRE="SET statement_timeout='240s';SET max_parallel_workers_per_gather=0;SET jit=off;SET enable_mergejoin=off;SET work_mem='64MB';"
PRE_OLD="SET statement_timeout='240s';SET max_parallel_workers_per_gather=0;SET jit=off;SET work_mem='64MB';"   # the current function has no enable_mergejoin setting
F05='public."Feature_05_Foreign_Domestic_Broker_Detail"'; F06='public."Feature_06_Foreign_Domestic"'
COLS=json.load(open(D+'live/cols.json'))
def cl(t, drop=('calculated_at',)): return [c for c,_ in COLS[t] if c not in drop]
def csv(t, drop=('calculated_at',)): return ','.join('"'+c+'"' for c in cl(t,drop))
def dq(p): return 'NULL::date' if p is None else f"'{p}'::date"
def ticks_sql(pairs): return 'VALUES '+','.join(f"('{t}'::text,{dq(p)})" for t,p in pairs)
def new02(pairs, src=F05): return open(D+'f02_final.sql').read().replace('__TICKS__',ticks_sql(pairs)).replace('__F05__',src)
def new06(pairs, src5=F05, src6=F06): return open(D+'f06_final.sql').read().replace('__TICKS__',ticks_sql(pairs)).replace('__F05__',src5).replace('__F06__',src6)
def stored(table, datecol, pairs):
    return ' UNION ALL '.join(f"""SELECT {csv(table)} FROM public."{table}" WHERE ticker='{t}'"""+('' if p is None else f""" AND "{datecol}">='{p}'""") for t,p in pairs)
def stored02(pairs): return stored('Feature_02_Broker_Rolling','date',pairs)
def stored06(pairs): return stored('Feature_06_Foreign_Domestic','trade_date',pairs)
def cmp(n, s, pre=PRE):
    """rows new, rows reference, rows only in reference (old->new lost), rows only in new"""
    r=pgq.q(pre+f"WITH n AS MATERIALIZED ({n}), s AS MATERIALIZED ({s}) SELECT (SELECT count(*) FROM n),(SELECT count(*) FROM s),(SELECT count(*) FROM (SELECT * FROM s EXCEPT ALL SELECT * FROM n) y),(SELECT count(*) FROM (SELECT * FROM n EXCEPT ALL SELECT * FROM s) x)")
    return (r.get('error') or r['rows'][0]), r['_ms']
# ---- the CURRENT function's own query, from the live definition
def _stmt(body):
    i=body.index('INSERT INTO'); start=body.rfind(';',0,i)+1; end=body.index(';',i)
    return re.sub(r'INSERT INTO\s+[\w."]+\s*(\([^()]*\))?\s*(?=SELECT|WITH)','',body[start:end],count=1)
def _sub(s,params):
    for k,v in sorted(params.items(),key=lambda kv:-len(kv[0])): s=re.sub(r'\b'+k+r'\b',v,s)
    return s
_LIVE={f:re.sub(r'--[^\n]*','',open(D+f'live/refresh_feature_{f}.sql').read()) for f in ('02','06')}
def old(feature, t, p):
    """SELECT of the live function's INSERT for one ticker, without its last column (statement_timestamp())."""
    n={'02':311,'06':312}[feature]
    rs=None
    if p is not None:
        r=pgq.q(f"""SELECT CASE WHEN count(*)={n} THEN min(d) END FROM (SELECT DISTINCT trade_date d FROM {F05} WHERE ticker='{t}' AND trade_date < '{p}' ORDER BY d DESC LIMIT {n}) x""")
        rs=r['rows'][0][0]
    q=_sub(_stmt(_LIVE[feature]),{'p_ticker':f"'{t}'",'p_from':dq(p),'v_range_start':dq(rs[:10] if rs else None)})
    k=len(COLS['Feature_02_Broker_Rolling' if feature=='02' else 'Feature_06_Foreign_Domestic'])
    names=','.join(f'c{i}' for i in range(1,k+1))
    return f"SELECT {','.join(f'c{i}' for i in range(1,k))} FROM ({q}) AS o({names})"
# ---- resumable log
_lock=threading.Lock()
def done(path):
    if not os.path.exists(path): return {}
    return {json.loads(l)['id']:json.loads(l) for l in open(path) if l.strip()}
def log(path, rec):
    with _lock:
        open(path,'a').write(json.dumps(rec)+'\n')
def ok(res): return isinstance(res,list) and res[2]==0 and res[3]==0 and res[0]==res[1]
