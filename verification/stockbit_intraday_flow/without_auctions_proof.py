import json,time; from sb import get; from full_day import full_day; from concurrent.futures import ThreadPoolExecutor as T
E=['TRADE_BOOK_DATA_MODE_EXCLUDE_PRE','TRADE_BOOK_DATA_MODE_EXCLUDE_POST']; d='2026-12-21'
with T(3) as ex: F=full_day(d,ex)
P,Q=(json.load(open(f'mk_{d}_{w}.json')) for w in('pre','post')); z=lambda o,t,i:o.get(t,[0,0])[i]
X={t:[F[i].get(t,0)-z(P,t,i)-z(Q,t,i) for i in(0,1)] for t in set(F[0])|set(F[1]) if len(t)==4}
print('stocks',len(X),'below zero (must be 0):',sum(min(v)<-1 for v in X.values()),'| in the auctions but not in the full list:',len({t for o in(P,Q) for t in o if len(t)==4}-set(X)))
s=lambda i:sum(F[i].get(t,0) for t in X)/1e9; print('market bn full',round(s(0)),round(s(1)),'without',round(sum(v[0] for v in X.values())/1e9),round(sum(v[1] for v in X.values())/1e9)); json.dump(X,open(f'X_{d}.json','w'))
got={}; t0=time.time(); W=['BBRI','GOTO','BREN','ANTM','CDIA','ZATA','AADI'];
while W and time.time()-t0<150:
    t=W[0]; c,j,b,_=get('/order-trade/trade-book/chart',{'symbol':t,'from':'2026-07-01','to':'2026-12-23','time_interval':'1d','data_mode':E}); x=j.get('data') or {}
    if c==200 and x.get('buy'):
        g=lambda L:[float(q['value']['raw'] or 0) for q in L]; i=[q['date'] for q in x['buy']].index(d) if d in [q['date'] for q in x['buy']] else None
        if i is None: print(t,'no trade that date in the widget; here',X.get(t)); W.pop(0); continue
        a,b2=g(x['buy']),g(x['sell']); v=(a[i]-a[i-1],b2[i]-b2[i-1]); print(t,'widget',v,'computed',X.get(t),'EQUAL' if t in X and max(abs(v[0]-X[t][0]),abs(v[1]-X[t][1]))<1 else 'DIFFERENT',flush=True); W.pop(0); time.sleep(1)
    else: time.sleep(12)
print('not reached',W)
