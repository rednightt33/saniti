"""what followed: V2 breakouts of HYPE and BTC as the mock-up counts them, 1h (24 candles) and 4h (6), after a fee of 0.10 %"""
import json,numpy as np,collections
X=json.load(open('/tmp/claude-0/s/880491391793/scratchpad/bq/hype/rt_app.json')); G=collections.defaultdict(list); N=collections.Counter()
for K,x in X.items():
    tf=K.split()[1]; h=24 if tf=='1h' else 6; R=x['rows']; O=[r[1] for r in R]; C=[r[4] for r in R]; at={r[0]:i for i,r in enumerate(R)}
    for t,s,lev,r,k,hot,rate in x['ev']:
        i=at[t]; f=lambda j:s*(C[j+h]/O[j+1]-1)-.001 if j+h<len(C) else None
        if f(i) is not None:
            G[tf,'Masuk saat breakout'].append(f(i))
            if rate is not None: G[tf,'Funding ramai' if hot else 'Funding biasa'].append(f(i))
        N[tf,r]+=1; N[tf,'hot']+=hot
        if r>0 and f(i+k) is not None: G[tf,'Masuk sesudah retest bertahan'].append(f(i+k))
out={}
for (tf,n),v in sorted(G.items()):
    v=100*np.array(v); w,l=v[v>0],v[v<=0]; out[tf+'|'+n]=d=dict(n=len(v),win=100*len(w)/len(v),aw=w.mean(),al=l.mean(),exp=v.mean(),ci=1.96*v.std(ddof=1)/len(v)**.5,pf=w.sum()/-l.sum()); print(tf,n,{k:round(float(q),2) for k,q in d.items()})
print(N); json.dump(dict(rows=out,count={f'{a}|{b}':c for (a,b),c in N.items()}),open('/tmp/claude-0/s/880491391793/scratchpad/bq/hype/rt_final.json','w'),default=float)
