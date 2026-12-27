import json,time,sys; from sb import get
sys.path.insert(0,'/home/user/saniti/verification/terminal_api'); import pgq
D=[r[0][:10] for r in pgq.q("""SELECT DISTINCT date::text FROM public."Price_Stock_Indonesia_IDX" WHERE ticker='BBCA' AND date>='2015-01-01' ORDER BY 1""")['rows']]; print('trading days',len(D),D[0],D[-1])
N=[0]
def ask(p,q):
    for w in (0,3,8):
        time.sleep(.35+w); N[0]+=1; c,j,n,s=get(p,q)
        if c==200: return j.get('data') or {},n
        print('  status',c,str(j)[:120])
    return {},0
def tf(d): return ask('/order-trade/trade-book/chart',{'symbol':'BBCA','time_interval':'1m','date':d})[0]
def bf(d,**k): return ask('/order-trade/running-trade/chart/BBCA',{'from':d,'to':d,'investor_type':'INVESTOR_TYPE_ALL','market_board':'BOARD_TYPE_REGULAR',**k})[0]
def first(ok):
    lo,hi=0,len(D)-1
    if ok(D[0]): return D[0]
    while hi-lo>1:
        m=(lo+hi)//2
        if ok(D[m]): hi=m
        else: lo=m
    return D[hi]
for d in ('2026-12-22','2025-06-04'):
    x=bf(d); print('BF',d,x.get('from'),x.get('to'),len(x.get('price_chart_data') or []),[(b['type'][11:],b['brokers'],[len(c.get('chart') or c.get('data') or []) for c in b['charts']]) for b in (x.get('broker_chart_data') or [])][:1])
print('trade flow first', first(lambda d: len(tf(d).get('buy') or [])>0))
print('big money first', first(lambda d: len(tf(d).get('big_money_buy') or [])>0))
def okb(d):
    x=bf(d); return x.get('from')==d and any((c.get('chart') or c.get('data') or c.get('values')) for b in (x.get('broker_chart_data') or []) for c in b['charts'])
x=bf('2026-12-22'); c=x['broker_chart_data'][0]['charts'][0]; print('chart keys',{k:(v if not isinstance(v,list) else [len(v),v[0],v[-1]]) for k,v in c.items()})
print('broker flow first', first(okb)); print('requests',N[0])
