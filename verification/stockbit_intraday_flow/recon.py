import json,time,sys; from sb import get
sys.path.insert(0,'/home/user/saniti/verification/terminal_api'); import pgq
def db(d,inv=None):
    w=f" AND investor_type='{inv}'" if inv else ''
    r=pgq.q(f"""SELECT broker, sum(buy_value-sell_value)::text, sum(buy_lots-sell_lots)::text, sum(buy_value)::text FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE ticker='BBCA' AND trade_date='{d}' AND market_board='Regular'{w} GROUP BY 1""")
    return {a:(float(b),float(c),float(e)) for a,b,c,e in r['rows']}
def bf(d,brk=None,inv='INVESTOR_TYPE_ALL',to=None):
    time.sleep(.4); p={'from':d,'to':to or d,'investor_type':inv,'market_board':'BOARD_TYPE_REGULAR'}
    if brk: p['broker_code']=brk
    c,j,n,s=get('/order-trade/running-trade/chart/BBCA',p); return c,j.get('data') or {},n,s,(j.get('message') or '')[:80]
def last(x,i):
    o={}
    for ch in x['broker_chart_data'][i]['charts']:
        v=[float(q['value']['raw']) for q in ch['chart']]; o[ch['broker_code']]=(v[-1],len(v),len(set(v)))
    return o
for d in ('2020-01-02','2021-06-09','2022-06-08','2023-06-07','2024-06-05','2025-06-04','2025-12-03','2026-12-22'):
    D=db(d); allb=len(D); B=sorted(D,key=lambda b:-abs(D[b][0]))[:7]
    c,x,n,s,m=bf(d,B)
    if c!=200: print(d,'status',c,m,'brokers asked',len(B)); continue
    V=last(x,0); L=last(x,1); bad=[(b,V[b][0],D[b][0]) for b in V if b in D and abs(V[b][0]-D[b][0])>1]; badl=[b for b in L if b in D and abs(L[b][0]-D[b][1])>1 and abs(L[b][0]/100-D[b][1])>1]
    print(d,'asked',len(B),'got',len(V),'points',{v[1] for v in V.values()},'distinct max',max(v[2] for v in V.values()),'value off',len(bad),bad[:2],'lots off',len(badl),f'{n/1e6:.1f}MB {s}s')

print('brokers a day in 2026-12-22',len(db('2026-12-22')))
c,j,n,s=get('/order-trade/trade-book/chart',{'symbol':'BBCA','time_interval':'1m','date':'2026-12-22'}); print('first_available_date',j['data'].get('first_available_date'))
for d in ('2025-01-02','2025-06-04','2026-06-03'):
    c,j,n,s=get('/order-trade/trade-book/chart',{'symbol':'BBCA','time_interval':'1m','date':d}); t=j['data']; r=pgq.q(f"""SELECT sum(buy_value)::text,sum(buy_lots)::text FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE ticker='BBCA' AND trade_date='{d}' AND market_board='Regular'""")['rows'][0]
    print(d,'points',len(t['buy']),'distinct',len({q['value']['raw'] for q in t['buy']}),'sum',float(t['buy'][-1]['value']['raw'])+float(t['sell'][-1]['value']['raw']),'table',r[0])
t0=time.time(); st=[]
from concurrent.futures import ThreadPoolExecutor as T
with T(3) as ex: st=list(ex.map(lambda d:get('/order-trade/trade-book/chart',{'symbol':'BBCA','time_interval':'1m','date':d})[0:3:2],['2026-11-%02d'%k for k in (2,3,4,5,6,9,10,11,12,13,16,17)]))
print('12 requests, 3 at once',round(time.time()-t0,1),'s',{a for a,_ in st},'bytes',min(b for _,b in st),max(b for _,b in st))
