import sys,time,json; from sb import get; from ts import pgq
from concurrent.futures import ThreadPoolExecutor as T
def page(d,p,i,m,v='VALUE_TYPE_GROSS'):
    for w in (0,3,8,15):
        time.sleep(.25+w); c,j,n,s=get('/order-trade/top-stock',{'start':d,'end':d,'investor_type':i,'market_type':m,'value_type':v,'page':p})
        if c==200: return j.get('data') or {}
        if c==400: return {'err':str(j)[:100]}
    return {'err':c}
def day(d,i,m):
    o=({},{}); p=1
    while True:
        x=page(d,p,i,m)
        if x.get('err'): return x['err']
        for k,s in enumerate(('top_buy','top_sell')):
            for r in x.get(s) or []: o[k][r['code']]=tuple(float(r[q]['raw'] or 0) for q in('value','lot','frequency','foreign_value'))
        if not x.get('top_buy') and not x.get('top_sell'): return o
        p+=1
d='2026-12-21'; K=[('ALL','REGULER'),('DOMESTIC','REGULER'),('FOREIGN','REGULER'),('ALL','NEGO'),('FOREIGN','NEGO'),('ALL','TUNAI'),('ALL','ALL')]
with T(2) as ex: R=dict(zip(K,ex.map(lambda k:day(d,'INVESTOR_TYPE_'+k[0],'MARKET_TYPE_'+k[1]),K)))
for k,o in R.items(): print(k,o if isinstance(o,str) else (len(o[0]),len(o[1]),'BBRI',o[0].get('BBRI'),o[1].get('BBRI')))
q=pgq.q(f"SELECT ticker,investor_type,market_board,sum(buy_value)::text,sum(sell_value)::text FROM public.\"Feature_05_Foreign_Domestic_Broker_Detail\" WHERE trade_date='{d}' AND ticker IN('BBRI','BBCA') GROUP BY 1,2,3 ORDER BY 1,3,2")['rows']; print('table (buyer total / seller total)'); [print('  ',r) for r in q]
A,D,F=(R[(i,'REGULER')] for i in('ALL','DOMESTIC','FOREIGN')); z=lambda o,s,t:o[s].get(t,(0,0,0,0))
S=[t for t in set(A[0])|set(A[1]) if len(t)==4]
for s,n in ((0,'buy'),(1,'sell')): print(n,'D+F = ALL value on',sum(abs(z(D,s,t)[0]+z(F,s,t)[0]-z(A,s,t)[0])<1 for t in S),'of',len(S),'| frequency on',sum(z(D,s,t)[2]+z(F,s,t)[2]==z(A,s,t)[2] for t in S))
json.dump({'|'.join(k):o for k,o in R.items()},open('inv.json','w'))
