"""Pulls the full-day buy and sell flow of every code, Regular board, one gzip file a date (never in Git: market data).

usage: pull_full_day.py OUT_DIR FROM TO   (resumes: a date whose file exists is skipped; newest date first)
A date is kept only when it is whole: every page read, no code twice in a list, and a list that ended on a full page asked once more.
Stops by itself after 5 dates in a row that fail, so a limit at Stockbit is not hammered."""
import csv,gzip,os,sys,time
from concurrent.futures import ThreadPoolExecutor
from sb import get
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','terminal_api')); import pgq
P='/order-trade/top-stock'; F=('value','lot','frequency','average','foreign_value'); stat={'req':0,'429':0,'other':0}
def page(d,p,who='ALL'):
    for w in (0,3,8,20,45):
        time.sleep(w); stat['req']+=1
        c,j,n,s=get(P,{'start':d,'end':d,'investor_type':'INVESTOR_TYPE_'+who,'market_type':'MARKET_TYPE_REGULER','value_type':'VALUE_TYPE_GROSS','page':p})
        if c==200:
            x=j.get('data') or {}; i=x.get('response_info') or {}
            if (i.get('start_date'),i.get('end_date'),i.get('page'))==(d,d,p): return x
        if c in (400,401,403): raise RuntimeError(f'{d} page {p}: {c} {str(j)[:120]}')
        stat['429' if c==429 else 'other']+=1
    raise RuntimeError(f'{d} page {p}: no valid answer')
def date(d,ex,who='ALL'):
    o={'top_buy':{},'top_sell':{}}; p=1; size={}
    while True:
        end=False
        for q,x in zip(range(p,p+3),ex.map(lambda q:page(d,q,who),range(p,p+3))):
            a,b=x.get('top_buy') or [],x.get('top_sell') or []; size[q]=(len(a),len(b))
            for s,L in (('top_buy',a),('top_sell',b)):
                for r in L:
                    if r['code'] in o[s]: raise RuntimeError(f'{d}: {r["code"]} twice in {s}')
                    o[s][r['code']]=[r[k]['raw'] for k in F]
            end|=not a and not b
        if end: break
        p+=3
    for i in (0,1):  # a list ends on its first short page; only rows after a short page or a full last page are suspect
        z=[size[q][i] for q in sorted(size)]; k=next(n for n,v in enumerate(z) if v<100)
        if any(z[k+1:]): raise RuntimeError(f'{d}: a gap inside the list {z}')
        if z[k]==0:
            x=page(d,k+1,who)
            if x.get(('top_buy','top_sell')[i]): raise RuntimeError(f'{d}: page {k+1} was empty once')
    if not o['top_buy'] or not o['top_sell']: raise RuntimeError(f'{d}: empty')
    return o
def main():
    out,a,b=sys.argv[1:4]; os.makedirs(out,exist_ok=True)
    D=[r[0][:10] for r in pgq.q(f"SELECT DISTINCT date::text FROM public.\"Feature_03_Stock_Broker_Daily\" WHERE ticker='BBCA' AND market_board='Regular' AND date BETWEEN '{a}' AND '{b}' ORDER BY 1 DESC")['rows']]
    t0=time.time(); bad=0; done=0; fails=[]
    with ThreadPoolExecutor(3) as ex:
        for n,d in enumerate(D,1):
            f=os.path.join(out,d+'.csv.gz')
            if os.path.exists(f): continue
            try: o=date(d,ex); bad=0
            except RuntimeError as e:
                print('FAILED',e,flush=True); fails.append(d); bad+=1
                if bad==5: print('stopped: 5 dates in a row failed',flush=True); break
                continue
            with gzip.open(f+'.part','wt',newline='') as h:
                w=csv.writer(h); w.writerow(['date','code']+['buy_'+k for k in F]+['sell_'+k for k in F])
                for t in sorted(set(o['top_buy'])|set(o['top_sell'])): w.writerow([d,t]+o['top_buy'].get(t,['']*5)+o['top_sell'].get(t,['']*5))
            os.rename(f+'.part',f); done+=1
            if done%25==0 or n==len(D): print(n,'of',len(D),d,round((time.time()-t0)/done,2),'s a date',stat,flush=True)
    print('end: dates',len(D),'written now',done,'failed',fails,stat,round(time.time()-t0),'s',flush=True)
if __name__=='__main__': main()
