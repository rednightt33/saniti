"""Pulls the foreign part of the flow of every code, Regular board, one gzip file a date (never in Git: market data).

usage: pull_investor_flow.py OUT_DIR FULL_DAY_DIR FROM TO [SECONDS]   (resumes; newest date first; starts no date after SECONDS)
foreign flow buy = foreign buying (top-stock, FOREIGN) - foreign buying whose seller came later (raw trades); the sell side mirrors it.
domestic flow = the full-day flow (pull_full_day.py) - foreign flow; it is not stored.
A date is kept only when: no row of the wrong side or investor; the foreign totals equal the full-day file's foreign_value; every
result lies between 0 and the stock's flow (value, lots, trades); and three stocks read directly equal the subtraction.
A window of the day already read is kept in OUT_DIR_windows until its date is written, so a stopped date goes on where it was (M1424).
When the source answers no trades by stock, the third check cannot be made: the date is not written, its windows stay, and a later run
checks it from them (M1425). An empty answer is never believed by itself (ended()).
An expired token is read again from Railway every 5 minutes; a Stockbit round that runs goes first; 3 failed dates in a row stop it."""
import csv,gzip,json,os,random,shutil,sys,threading,time
from concurrent.futures import ThreadPoolExecutor
import sb, pull_full_day as full
from pull_full_day import pgq
R='/order-trade/running-trade'; A='RUNNING_TRADE_ACTION_TYPE_'; V='RUNNING_TRADE_INVESTOR_TYPE_FOREIGN_'; SIDE=('BUY','SELL')
hm=lambda m:f'{m//60:02d}:{m%60:02d}'; EDGE=[480,541]+list(range(546,961,6))+[963,969,1020]
stat={'req':0,'429':0,'other':0,'empty':0,'out':0,'kept':0}; lock=threading.Lock(); pause=[0.0]; sick=[0.0]; f=lambda x:float(str(x or 0).replace(',',''))
class Expired(Exception): pass
class Unanswered(Exception): pass
def rupiah(t):
    """a trade's value. The source writes 0 on whole dates (2026-05-06, ERRORS M1423); price x lots x 100 is the same figure
    (3,000 of 3,000 trades of six other dates, 2026-12-26)."""
    v=f(t['value']['raw']) or f(t['price'])*f(t['lot'])*100
    if v<=0: raise RuntimeError(f'a trade without a value and without a price: {t["id"]}')
    return v
def ask(k):
    bad=0
    while True:
        x=pause[0]-time.time()
        if x>0: time.sleep(x)
        c,j,n,s=sb.get(R,k)
        with lock: stat['req']+=1
        if c==200 and isinstance(j.get('data'),dict): return j['data'].get('running_trade') or []
        if c==401: raise Expired()
        if c==429: stat['429']+=1; pause[0]=time.time()+3; continue
        stat['other']+=1; bad+=1
        if c in (400,403) or bad==6: raise RuntimeError(f'raw trades {c} {str(j)[:120]}')
        time.sleep(3*bad)
def ended(q,d,sym):
    """the source can answer 200 with an empty list for trades that exist (M1425). An empty answer counts as the end only when the same
    question stays empty four times (ten when the source failed so in the last 10 minutes), each between questions that must have
    trades and were answered. Returns [] or the rows found."""
    out=0
    def well():   # one or two questions that must have trades, by chance, so no fixed rhythm of answered and unanswered requests passes
        for _ in range(random.randint(1,2)):
            if sym: c={x:q[x] for x in ('date','limit','sort','order_by','symbols')}
            else: a=random.choice(range(546,673,6)); c={**{x:y for x,y in q.items() if x!='trade_number'},'time_range.start':hm(a),'time_range.end':hm(a+6)}
            if not ask(c): sick[0]=time.time()+600; return False
        return True
    while True:
        for _ in range(10 if time.time()<sick[0] else 4):
            if not well(): break
            L=ask(q)
            if L: sick[0]=time.time()+600; return L
            if not well(): break
        else: return []
        out+=1
        with lock: stat['out']+=1; first=stat['out']%50==1
        if first: print(time.strftime('%H:%M'),d,'the source answers empty lists for trades that exist: asking again until it answers',flush=True)
        if sym and out==10: raise Unanswered(sym)
        time.sleep(5 if sym else min(300,20*out))   # the longer it fails, the rarer it is asked
def read(d,buyer,passive,a=None,b=None,sym=None):
    """foreign trades on one side: passive = the other side's order came later. Returns {id: (code, value, lots)}"""
    act=SIDE[(not buyer) if not passive else buyer]; who=0 if buyer else 1
    k={'date':d,'limit':100,'sort':'ASC','order_by':'RUNNING_TRADE_ORDER_BY_TIME','action_type':A+act,'investor_type':V+SIDE[who]}
    if a is not None: k.update({'time_range.start':hm(a),'time_range.end':hm(b)})
    if sym: k['symbols']=[sym]
    o={}; seen=set(); cur=None
    while True:
        q={**k,**({'trade_number':cur} if cur else {})}; L=ask(q)
        if not L: stat['empty']+=1; L=ended(q,d,sym)
        new=0
        for t in L:
            if t['id'] in seen: continue
            seen.add(t['id']); new+=1
            if t['action']!=act.lower() or t['buyer' if buyer else 'seller'][-2:-1]!='F': raise RuntimeError(f'{d}: a row of the wrong side {t["id"]}')
            if t['market_board']=='RG': o[t['id']]=(t['code'],rupiah(t),f(t['lot']))
        if not new or len(L)<100: return o
        cur=L[-1]['trade_number']
def window(d,buyer,a,b,keep):
    """read() of one time window, kept on disk: a date of 40 minutes that is stopped does not start from nothing"""
    g=os.path.join(keep,d,f'{int(buyer)}_{a}_{b}.json.gz')
    if os.path.exists(g):
        with lock: stat['kept']+=1
        with gzip.open(g,'rt') as h: return {i:(c,v,l) for i,c,v,l in json.load(h)}
    o=read(d,buyer,True,a,b); os.makedirs(os.path.dirname(g),exist_ok=True)
    with gzip.open(g+'.part','wt') as h: json.dump([[i,*x] for i,x in o.items()],h)
    os.replace(g+'.part',g); return o
def windows(): return [(i,a,b) for a,b in zip(EDGE,EDGE[1:]) for i in (0,1)]
def all_kept(d,keep): return all(os.path.exists(os.path.join(keep,d,f'{int(i==0)}_{a}_{b}.json.gz')) for i,a,b in windows())
def total(o):
    r={}
    for c,v,l in o.values(): x=r.setdefault(c,[0,0,0]); x[0]+=v; x[1]+=l; x[2]+=1
    return r
def date(d,fulldir,ex,keep):
    T={r['code']:r for r in csv.DictReader(gzip.open(os.path.join(fulldir,d+'.csv.gz'),'rt'))}
    G=lambda t,s:[f(T[t][s+'_'+k]) for k in ('value','lot','frequency')] if t in T else [0,0,0]
    try: F=full.date(d,ex,'FOREIGN')
    except RuntimeError as e:
        if ' 401 ' in str(e): raise Expired()
        raise
    # the totals first (cheap). A stock whose trades all have one side has no row on the other, so no foreign_value to compare
    # there (BRNA 2026-12-23); its flow is 0 and the bounds below then demand exactly 0.
    for s in ('buy','sell'):
        x=[t for t in set(T)|set(F['top_'+s]) if T.get(t,{}).get(s+'_value') and abs(f(F['top_'+s].get(t,[0])[0])-f(T[t][s+'_foreign_value']))>=1]
        if x: raise RuntimeError(f'{d}: foreign {s} total differs from the full-day file on {len(x)} codes, first {x[:3]}')
    W=windows(); P=({},{})
    for (i,_,_),o in zip(W,ex.map(lambda w:window(d,w[0]==0,w[1],w[2],keep),W)): P[i].update(o)
    P=[total(x) for x in P]; out={}; why=[]
    for t in sorted(set(T)|set(F['top_buy'])|set(F['top_sell'])|set(P[0])|set(P[1])):
        z=[]
        for i,s in ((0,'buy'),(1,'sell')):
            g=[f(x) for x in F['top_'+s].get(t,[0]*5)[:3]]; p=P[i].get(t,[0,0,0]); m=G(t,s); w=G(t,('sell','buy')[i])
            v=[g[n]-p[n] for n in range(3)]
            if any(not -1<=v[n]<=m[n]+1 or p[n]>w[n]+1 for n in range(3)): why.append(f'{t} {s} foreign {v} of {m}')
            z+=[v,p]
        out[t]=z
    if why: raise RuntimeError(f'{d}: {len(why)} results refused, first: {why[:3]}')
    C=[t for t in out if len(t)==4 and all(40<=out[t][n][2]<=500 for n in (0,2)) and all(out[t][n][2]>=40 for n in (1,3))]
    S=random.Random(d).sample(C,min(3,len(C)))
    if not S: raise RuntimeError(f'{d}: no stock to check directly')
    J=[(t,i) for t in S for i in (0,1)]
    for (t,i),o in zip(J,ex.map(lambda x:read(d,x[1]==0,False,sym=x[0]),J)):
        same=lambda o:all(abs(x-y)<1 for x,y in zip(total(o).get(t,[0,0,0]),out[t][2*i]))
        if same(o): continue
        o=read(d,i==0,False,sym=t)   # once more, then it counts
        a=total(o).get(t,[0,0,0]); b=out[t][2*i]
        if not same(o): raise RuntimeError(f'{d}: {t} {SIDE[i]} read directly {a}, by subtraction {b}')
    return out,S
def round_runs():
    r=pgq.q("SELECT count(*) FROM public.\"Monitoring_Stockbit_Update\" WHERE status='RUNNING' AND started_at>now()-interval '6 hours' AND updated_at>now()-interval '10 minutes'")
    return bool(r.get('rows')) and int(r['rows'][0][0])>0
def new_token():
    try: t=sb.railway_cli.variables('stockbit-updater')['STOCKBIT_TOKEN']
    except Exception: return False
    if t==sb._T: return False
    sb._T=t; return True
def main():
    out,fulldir,a,b=sys.argv[1:5]; limit=float(sys.argv[5]) if len(sys.argv)>5 else 6400; os.makedirs(out,exist_ok=True)
    D=sorted((n[:10] for n in os.listdir(fulldir) if n.endswith('.csv.gz') and a<=n[:10]<=b),reverse=True); t0=time.time(); bad=done=waiting=0; out_now=False; keep=out.rstrip('/')+'_windows'; left=lambda:limit-(time.time()-t0)
    with ThreadPoolExecutor(3) as ex:
        for n,d in enumerate(D,1):
            g=os.path.join(out,d+'.csv.gz')
            if os.path.exists(g): continue
            if out_now and all_kept(d,keep): waiting+=1; continue
            while left()>0:
                w=0
                while round_runs() and left()>0:
                    if not w: print('a Stockbit round is running: waiting',flush=True)
                    w=1; time.sleep(60)
                t1=time.time(); q=dict(stat)
                try: o,S=date(d,fulldir,ex,keep); bad=0
                except Expired:
                    print('the token was refused (401): waiting for a new one',flush=True)
                    while not new_token() and left()>0: time.sleep(300)
                    continue
                except Unanswered as e:
                    print('NOT CHECKED',d,': the source answers no trades by stock now (',e,'); its windows stay, the date waits',flush=True); bad=0; o=None; out_now=True; waiting+=1
                except RuntimeError as e: print('FAILED',str(e)[:400],flush=True); bad+=1; o=None; shutil.rmtree(os.path.join(keep,d),ignore_errors=True)   # refused: read again in full
                break
            else: print('time is up: start again to go on',flush=True); break
            if o is None:
                if bad==3: print('stopped: 3 dates in a row failed',flush=True); break
                continue
            with gzip.open(g+'.part','wt',newline='') as h:
                w=csv.writer(h); K=('value','lot','frequency'); w.writerow(['date','code']+[x+k for x in ('foreign_flow_buy_','foreign_passive_buy_','foreign_flow_sell_','foreign_passive_sell_') for k in K])
                for t,z in o.items(): w.writerow([d,t]+[round(x,2) for y in z for x in y])
            os.rename(g+'.part',g); done+=1; shutil.rmtree(os.path.join(keep,d),ignore_errors=True)
            print(n,'of',len(D),d,round(time.time()-t1),'s',{k:stat[k]-q[k] for k in stat},'checked directly',S,flush=True)
    print('end: files',sum(x.endswith('.csv.gz') for x in os.listdir(out)),'of',len(D),'written now',done,'read and waiting for the check',waiting,round(time.time()-t0),'s',flush=True)
if __name__=='__main__': main()
