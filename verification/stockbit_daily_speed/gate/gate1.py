"""Gate step 1: the final Feature 02 / Feature 06 batch queries against the stored rows and against the current
function's own query. Resumable: results in gate1.jsonl (one line per statement)."""
import sys, os, json, time, random
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+'/'); import g
from g import pgq
from concurrent.futures import ThreadPoolExecutor
LOG=g.D+'gate1.jsonl'; N=int(sys.argv[2]) if len(sys.argv)>2 else 3; what=sys.argv[1]
RANGES={'1d':'2026-12-11','5d':'2026-12-05','24d':'2026-11-10'}
def round_set(start):
    """as refresh.refresh_broker_features: tickers of Feature 05 on the changed dates, each with its first such date"""
    r=pgq.q(f"SET statement_timeout='240s';SELECT ticker, min(trade_date)::date::text FROM {g.F05} WHERE trade_date >= '{start}' GROUP BY 1 ORDER BY 1")
    return [(t,d[:10]) for t,d in r['rows']]
def sessions():
    p=g.D+'sessions.json'
    import os
    if os.path.exists(p): return json.load(open(p))
    r=pgq.q(f"SET statement_timeout='240s';SELECT ticker, count(DISTINCT trade_date) FROM {g.F06} WHERE ticker IN (SELECT ticker FROM {g.F05} WHERE trade_date >= '2026-11-10') GROUP BY 1")
    d={t:int(n) for t,n in r['rows']}; json.dump(d,open(p,'w')); return d
def run(cases, n=N):
    have=g.done(LOG); todo=[c for c in cases if not (c['id'] in have and isinstance(have[c['id']]['res'],list))]
    print(what,'cases',len(cases),'to run',len(todo),flush=True)
    def one(c):
        if c['kind']=='stored':
            new=(g.new02 if c['f']=='02' else g.new06)(c['pairs']); ref=(g.stored02 if c['f']=='02' else g.stored06)(c['pairs'])
        else:
            (t,p),=c['pairs']; new=(g.new02 if c['f']=='02' else g.new06)(c['pairs']); ref=g.old(c['f'],t,p)
        res,ms=g.cmp(new,ref); rec=dict(c,res=res,ms=ms); g.log(LOG,rec)
        if not g.ok(res): print('NOT OK',c['id'],res,ms,flush=True)
        return rec
    with ThreadPoolExecutor(n) as ex: out=list(ex.map(one,todo))
    print(what,'done',len(out),'ok',sum(g.ok(x['res']) for x in out),flush=True)
def chunks(xs,b): return [xs[i:i+b] for i in range(0,len(xs),b)]
MATURE=['BBRI','BBCA','TLKM','ASII','ANTM','AKRA','SMSM','ASLC','SKLT','WEHA','LPPF','BRMS']
if __name__=="__main__" and what in ("f02","f06"):
    f=what[1:]; cases=[]
    for name,start in RANGES.items():
        b={'02':{'1d':30,'5d':20,'24d':10},'06':{'1d':40,'5d':40,'24d':40}}[f][name]
        for ch in chunks(round_set(start),b): cases.append(dict(id=f'{f}:stored:{name}:{ch[0][0]}',f=f,kind='stored',range=name,pairs=ch))
    run(cases)
elif __name__=="__main__" and what in ('young02','young06','mature02','mature06'):
    f=what[-2:]; s=sessions()
    if what.startswith('young'):
        ts=sorted(t for t,n in s.items() if n<312)
        print('tickers of the 24-date round',len(s),'with <312 sessions',len(ts),'with <60',sum(n<60 for n in s.values()),flush=True)
        cases=[dict(id=f'{f}:stored:whole:{ch[0]}',f=f,kind='stored',range='whole',pairs=[(t,None) for t in ch]) for ch in chunks(ts,2 if f=='02' else 10)]
    else:
        cases=[dict(id=f'{f}:stored:whole:{t}',f=f,kind='stored',range='whole',pairs=[(t,None)]) for t in MATURE]
    run(cases, N)
elif __name__=="__main__" and what in ("old02","old06"):
    f=what[-2:]; s=sessions(); random.seed(7)
    sets={k:dict(round_set(v)) for k,v in RANGES.items()}
    pick=['BBRI','GOTO','TLKM','AKRA','BRMS','SMSM','ASLC','SKLT','WEHA','CDIA','AADI']+random.sample(sorted(sets['1d']),7)
    cases=[dict(id=f'{f}:old:{k}:{t}',f=f,kind='old',range=k,pairs=[(t,sets[k][t])]) for k in RANGES for t in pick if t in sets[k]]
    young=sorted(t for t,n in s.items() if n<312)[:6]
    cases+=[dict(id=f'{f}:old:whole:{t}',f=f,kind='old',range='whole',pairs=[(t,None)]) for t in young+['SKLT','WEHA']]
    run(cases)
