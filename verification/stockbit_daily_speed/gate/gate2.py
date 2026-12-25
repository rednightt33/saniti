"""Gate step 2: the other tables of the round. Resumable: gate2.jsonl."""
import sys, os, json, re, random
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+'/'); import g, idx
from g import pgq
from concurrent.futures import ThreadPoolExecutor
import gate1 as _g1mod  # noqa (argv[1] must not match its branches)
LOG=g.D+'gate2.jsonl'; what=sys.argv[1]; N=int(sys.argv[2]) if len(sys.argv)>2 else 3
RANGES={'1d':'2026-12-11','24d':'2026-11-10'}
def chunks(xs,b): return [xs[i:i+b] for i in range(0,len(xs),b)]
def run(cases, fn, n=N):
    have=g.done(LOG); todo=[c for c in cases if not (c['id'] in have and isinstance(have[c['id']]['res'],list))]
    print(what,'cases',len(cases),'to run',len(todo),flush=True)
    def one(c):
        r=pgq.q(g.PRE+fn(c)); res=r.get('error') or r['rows'][0]; rec=dict(c,res=res,ms=r['_ms']); g.log(LOG,rec)
        bad=isinstance(res,str) or any(int(res[i+2]) or int(res[i+3]) or res[i]!=res[i+1] for i in range(0,len(res)-len(res)%4,4))
        if bad: print('NOT OK',c['id'],res,r['_ms'],flush=True)
        return not bad
    with ThreadPoolExecutor(n) as ex: out=list(ex.map(one,todo))
    print(what,'done',len(out),'ok',sum(out),flush=True)
F3=re.sub(r'--[^\n]*','',open(g.D+'live/refresh_feature_03.sql').read())
F3COLS=','.join('"'+c+'"' for c,_ in g.COLS['Feature_03_Stock_Broker_Daily'])
def f3_from(src, date='NULL::date'):
    q=g._sub(g._stmt(F3),{'p_changed_date':date,'p_tickers':'NULL::text[]'}).replace('public."Feature_02_Broker_Rolling"',src)
    return f"SELECT {g.csv('Feature_03_Stock_Broker_Daily')} FROM ({q}) AS y({F3COLS})"
if what=='chain03':
    # Feature 03 computed by the unchanged function's query from the NEW Feature 02 rows, vs the stored Feature 03 rows
    def fn(c):
        n2=g.new02(c['pairs']); c2=g.csv('Feature_02_Broker_Rolling')
        st=g.stored('Feature_03_Stock_Broker_Daily','date',c['pairs'])
        return f"""WITH new2 AS MATERIALIZED (SELECT * FROM ({n2}) AS x({c2})), new3 AS MATERIALIZED ({f3_from('new2')}), old3 AS MATERIALIZED ({st})
                   SELECT {idx.diff('new3','old3')}"""
    cases=[dict(id=f'chain03:{k}:{ch[0][0]}',range=k,pairs=ch) for k,s in RANGES.items() for ch in chunks(_g1mod.round_set(s),30 if k=='1d' else 10)]
    run(cases,fn)
elif what=='split':
    # a ticker's rows do not depend on which batch it is in: one batch vs the same tickers one by one
    random.seed(11); allt=dict(_g1mod.round_set('2026-11-10')); one=dict(_g1mod.round_set('2026-12-11'))
    pick=random.sample(sorted(one),12)
    def fn(c):
        new=g.new02 if c['f']=='02' else g.new06
        a=new(c['pairs']); b=' UNION ALL '.join('('+new([p])+')' for p in c['pairs'])
        return f"WITH a AS MATERIALIZED ({a}), b AS MATERIALIZED ({b}) SELECT {idx.diff('a','b')}"
    cases=[dict(id=f'split:{f}:{k}',f=f,range=k,pairs=[(t,(one if k=='1d' else allt)[t]) for t in pick]) for f in ('02','06') for k in RANGES]
    run(cases,fn,2)
elif what=='f05':
    F5=re.sub(r'--[^\n]*','',open(g.D+'live/refresh_feature_05.sql').read())
    dates=[r[0][:10] for r in pgq.q(f"SELECT DISTINCT trade_date::date::text FROM {g.F05} WHERE trade_date >= '2026-11-10' ORDER BY 1")['rows']]
    ins=F5[F5.index('INSERT INTO'):]; cols=re.search(r'\(([^()]*)\)',ins).group(1)
    def fn(c):
        d=c['date']; q=g._sub(g._stmt(F5),{'p_from':f"'{d}'::date",'p_to':f"('{d}'::date + 1)",'p_tickers':'NULL::text[]'})
        q=re.sub(r'ORDER BY b\."Symbol".*$','',q,flags=re.S)
        return f"""WITH n AS MATERIALIZED (SELECT * FROM ({q}) AS x({cols})), s AS MATERIALIZED (SELECT {cols} FROM {g.F05} WHERE trade_date = '{d}' AND ticker IN (SELECT "Ticker" FROM public."IDX_Stock_Universe"))
                   SELECT {idx.diff('n','s')}"""
    run([dict(id=f'f05:{d}',date=d) for d in dates],fn)
elif what=='f03':
    dates=[r[0][:10] for r in pgq.q(f"SELECT DISTINCT trade_date::date::text FROM {g.F05} WHERE trade_date >= '2026-11-10' ORDER BY 1")['rows']]
    def fn(c):
        d=c['date']
        return f"""WITH n AS MATERIALIZED ({f3_from('public."Feature_02_Broker_Rolling"',f"'{d}'::date")}), s AS MATERIALIZED (SELECT {g.csv('Feature_03_Stock_Broker_Daily')} FROM public."Feature_03_Stock_Broker_Daily" WHERE date = '{d}')
                   SELECT {idx.diff('n','s')}"""
    run([dict(id=f'f03:{d}',date=d) for d in dates],fn)
elif what=='f07':
    F7=re.sub(r'--[^\n]*','',open(g.D+'live/refresh_feature_07.sql').read())
    ins=F7[F7.index('INSERT INTO'):]; cols=re.search(r'\(([^()]*)\)',ins).group(1)
    random.seed(5); one=dict(_g1mod.round_set('2026-12-11')); allt=dict(_g1mod.round_set('2026-11-10'))
    pick=[(t,'1d',one[t]) for t in random.sample(sorted(one),60)]+[(t,'24d',allt[t]) for t in random.sample(sorted(allt),12)]
    def fn(c):
        t,p=c['t'],c['p']
        rs=pgq.q(f"""SELECT CASE WHEN count(*)=400 THEN min(d) END FROM (SELECT DISTINCT trade_date d FROM {g.F06} WHERE ticker='{t}' AND trade_date < '{p}' ORDER BY d DESC LIMIT 400) x""")['rows'][0][0]
        q=g._sub(g._stmt(F7),{'p_ticker':f"'{t}'",'p_from':g.dq(p),'v_range_start':g.dq(rs[:10] if rs else None)})
        return f"""WITH n AS MATERIALIZED (SELECT * FROM ({q}) AS x({cols})), s AS MATERIALIZED (SELECT {cols} FROM public."Feature_07_Radar_Measure" WHERE ticker='{t}' AND trade_date >= '{p}')
                   SELECT {idx.diff('n','s')}"""
    run([dict(id=f'f07:{k}:{t}',t=t,p=p,range=k) for t,k,p in pick],fn)
elif what in ('idxa','idxb'):
    ents=[r[0] for r in pgq.q("""select ticker from public."Feature_Index_Entity" order by 1""")['rows']]
    rest=[e for e in ents if e!='IHSG']; b=int(sys.argv[3]) if len(sys.argv)>3 else (8 if what=='idxa' else 5)
    Ws={k:idx.window_first(F) for k,F in RANGES.items()}
    fn=(lambda c: idx.stmt_a(c['ents'],RANGES[c['range']],Ws[c['range']])) if what=='idxa' else (lambda c: idx.stmt_b(c['ents'],RANGES[c['range']],Ws[c['range']]))
    if what=='idxb':
        grp=[e for e in rest if pgq.q(f"select entity_kind from public.\"Feature_Index_Entity\" where ticker='{e}'")['rows'][0][0]=='GROUP']; oth=[e for e in rest if e not in grp]
        have0=g.done(LOG); okents0={(v['range'],e) for v in have0.values() if v['id'].startswith('idxb') and isinstance(v['res'],list) for e in v['ents']}
        cases=[dict(id=f'{what}:{k}:{ch[0]}:{len(ch)}v2',range=k,ents=ch) for k in RANGES for ch in [['IHSG']]+chunks([e for e in rest if (k,e) not in okents0],8)]
        have=g.done(LOG); okents={(v['range'],e) for v in have.values() if v['id'].startswith('idxb') and isinstance(v['res'],list) for e in v['ents']}
        cases=[c for c in cases if not all((c['range'],e) in okents for e in c['ents'])]
    else:
        cases=[dict(id=f'{what}:{k}:{ch[0]}',range=k,ents=ch) for k in RANGES for ch in [['IHSG']]+chunks(rest,b)]
    run(cases,fn,N)
