import time; from sb import get
R='/order-trade/running-trade'; B={'date':'2026-12-21','limit':100,'sort':'ASC','order_by':'RUNNING_TRADE_ORDER_BY_TIME'}
def g(**k):
    for w in (0,3,6):
        time.sleep(.15+w); c,j,n,s=get(R,{**B,**k})
        if c==200: return (j.get('data') or {}).get('running_trade') or []
    return []
C=[]; cur=None
for i in range(48):      # one liquid enough stock through the day gives cursors at every hour
    L=g(symbols=['AADI'],**({'trade_number':cur} if cur else {}))
    if len(L)<2: break
    C.append((int(L[-1]['id']),L[-1]['trade_number'],L[-1]['time'])); cur=L[-1]['trade_number']
lo,hi=int(g()[0]['id']),int(g(sort='DESC')[0]['id']); print('ids of the day',hi-lo,'cursors',len(C),C[0][2],C[-1][2])
tot={}
for side in ('BUY','SELL'):
    pts=[]
    for idn,tn,tm in C[::4]:
        L=g(trade_number=tn,action_type='RUNNING_TRADE_ACTION_TYPE_'+side,investor_type='RUNNING_TRADE_INVESTOR_TYPE_FOREIGN_'+side)
        if len(L)>=50 and int(L[0]['id'])>=idn: pts.append((idn,len(L)/max(1,int(L[-1]['id'])-idn),tm))
    e=0; X=[(lo,pts[0][1])]+[(a,b) for a,b,_ in pts]+[(hi,pts[-1][1])]
    for (a,p),(b,q) in zip(X,X[1:]): e+=(b-a)*(p+q)/2
    tot[side]=e; print(side,'foreign aggressor trades about',round(e),'-> pages',round(e/100),[(t[:5],round(b,2)) for _,b,t in pts])
print('pages a date about',round(sum(tot.values())/100))
