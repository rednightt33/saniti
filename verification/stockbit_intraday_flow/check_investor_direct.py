"""Reads EVERY trade of sampled stock-dates without a filter, sorts them itself by side and investor, and compares with the total
(public."IDX_Stock_Flow_Daily"), the pulled foreign flow and domestic = total - foreign.
usage: check_investor_direct.py FOREIGN_DIR [SAMPLES] [LARGE]   (read-only; the pull may run beside it)"""
import csv,glob,gzip,os,random,sys,time
from concurrent.futures import ThreadPoolExecutor
import pull_investor_flow as pull
from pull_full_day import pgq
f=pull.f; U=('value','lot','frequency')
def every(d,sym):
    o={}; cur=None; n=0
    while True:
        L=pull.ask({'date':d,'limit':100,'sort':'ASC','order_by':'RUNNING_TRADE_ORDER_BY_TIME','symbols':[sym],**({'trade_number':cur} if cur else {})}); n+=1; new=0
        for t in L:
            if t['id'] not in o: new+=1; o[t['id']]=t
        if not new or len(L)<100: break
        cur=L[-1]['trade_number']
    r={}
    for t in o.values():
        if t['market_board']!='RG': continue
        for k in ((t['action'],t['buyer' if t['action']=='buy' else 'seller'][-2:-1]),):
            x=r.setdefault(k,[0,0,0]); x[0]+=f(t['value']['raw']); x[1]+=f(t['lot']); x[2]+=1
    return r,len(o),n
def one(j):
    d,s,F=j; t=pgq.q(f"""SELECT buy_value::text,buy_lots::text,buy_freq::text,sell_value::text,sell_lots::text,sell_freq::text FROM public."IDX_Stock_Flow_Daily" WHERE trade_date='{d}' AND ticker='{s}'""")['rows'][0]; t=[f(x) for x in t]
    r,n,p=every(d,s); g=lambda a,i:r.get((a,i),[0,0,0]); bad=[]
    for a,T in (('buy',t[:3]),('sell',t[3:])):
        fo=[f(F[f'foreign_flow_{a}_{u}']) for u in U]
        for name,x,y in (('total',[sum(v[i] for k,v in r.items() if k[0]==a) for i in range(3)],T),('foreign',g(a,'F'),fo),('domestic',g(a,'D'),[q-w for q,w in zip(T,fo)])):
            if any(abs(q-w)>=.5 for q,w in zip(x,y)): bad.append((name,a,x,y))
    return d,s,n,p,sorted(set(k[1] for k in r)),bad
if __name__=='__main__':
    P=sorted(glob.glob(sys.argv[1]+'/*.csv.gz')); n=int(sys.argv[2]) if len(sys.argv)>2 else 24; big=int(sys.argv[3]) if len(sys.argv)>3 else 3
    R=random.Random(20261226); J=[]
    for i,(lo,hi) in enumerate([(100,1500)]*n+[(2500,6000)]*big):
        p=P[(i*len(P))//n] if i<n else R.choice(P); C=[]
        for r in csv.DictReader(gzip.open(p,'rt')):
            q=sum(f(r[k]) for k in r if k.endswith('frequency'))
            if len(r['code'])==4 and lo<=q<=hi: C.append(r)
        r=R.choice(C); J.append((r['date'],r['code'],r))
    t0=time.time(); ok=0; tr=0
    with ThreadPoolExecutor(2) as ex:
        for d,s,n_,p,k,bad in ex.map(one,J): ok+=not bad; tr+=n_; print(d,s,'trades',n_,'pages',p,'investors',k,'EQUAL' if not bad else bad,flush=True)
    print('equal',ok,'of',len(J),'trades read',tr,round(time.time()-t0),'s')
