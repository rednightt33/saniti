import time,sys,random; from sb import get
from concurrent.futures import ThreadPoolExecutor as T
sys.path.insert(0,'/home/user/saniti/verification/terminal_api'); import pgq
R=pgq.q("""SELECT trade_date::text, broker, sum(buy_value-sell_value)::text v FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE ticker='BBCA' AND trade_date>='2023-06-01' AND market_board='Regular' GROUP BY 1,2""")['rows']
N={}
for d,b,v in R: N.setdefault(d[:10],{})[b]=float(v)
D=sorted(N)
def bf(d):
    B=sorted(N[d],key=lambda b:-abs(N[d][b]))[:3]
    for w in (0,2,6):
        time.sleep(w); c,j,n,s=get('/order-trade/running-trade/chart/BBCA',{'from':d,'to':d,'investor_type':'INVESTOR_TYPE_ALL','market_board':'BOARD_TYPE_REGULAR','broker_code':B})
        if c==200: break
    else: return None
    o={ch['broker_code']:float(ch['chart'][-1]['value']['raw']) for ch in j['data']['broker_chart_data'][0]['charts'] if ch['chart']}
    return all(abs(o.get(b,0)-N[d][b])<1 for b in B), any(o.values())
def tf(d):
    c,j,n,s=get('/order-trade/trade-book/chart',{'symbol':'BBCA','time_interval':'1m','date':d}); t=j.get('data') or {}; return bool(t.get('buy'))
lo,hi=0,len(D)-1
while hi-lo>1:
    m=(lo+hi)//2; r=bf(D[m])
    if r and r[1]: hi=m
    else: lo=m
print('broker flow first non-zero',D[hi],'before it',D[lo],bf(D[lo]),bf(D[hi]))
random.seed(3); S=sorted(random.sample(D[hi:],36)+D[hi:hi+4])
with T(3) as ex: r=list(ex.map(bf,S))
print('broker flow sample',len(S),'equal to table',sum(1 for x in r if x and x[0]),'not:',[(d,x) for d,x in zip(S,r) if not(x and x[0])])
S2=sorted(random.sample([d for d in D if d>='2025-01-02'],30))
with T(3) as ex: r2=list(ex.map(tf,S2))
print('trade flow sample',len(S2),'filled',sum(r2),'empty',[d for d,x in zip(S2,r2) if not x]); print('trade dates since',D[hi],len(D)-hi,'since 2025-01-02',sum(d>='2025-01-02' for d in D))
