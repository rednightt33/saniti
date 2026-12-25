import time,sys; sys.path.insert(0,'/home/user/saniti/verification/terminal_api'); from sb import get; import pgq
from concurrent.futures import ThreadPoolExecutor as T
B='/order-trade/trade-book/chart'
def ask(p):
    for w in (0,2,5):
        time.sleep(w); r=get(B,p)
        if r[0] in(200,400): return r
    return r
def lastv(t): return (float(t['buy'][-1]['value']['raw']),float(t['sell'][-1]['value']['raw'])) if t.get('buy') and t.get('sell') else None
print('single date, other intervals')
for iv in ('1m','5m','15m','60m','1h','1d'):
    c,j,n,s=ask({'symbol':'BBCA','date':'2026-05-20','time_interval':iv}); t=j.get('data') or {}; print(' ',iv,c,len(t.get('buy') or []),n,f'{s}s',lastv(t),(j.get('message') or '')[:60] if c!=200 else '')
print('range differences vs single days')
c,j,n,s=ask({'symbol':'BBCA','from':'2026-07-01','to':'2026-12-23','time_interval':'1d'}); t=j['data']; b=t['buy']; sl=t['sell']; print('  points',len(b),n,'bytes',s,'s',b[0]['date'],b[-1]['date'])
day={}; pb=ps=0
for x,y in zip(b,sl):
    v,w=float(x['value']['raw']),float(y['value']['raw']); day[x['date']]=(v-pb,w-ps); pb,ps=v,w
for d in ('2026-07-01','2026-09-15','2026-12-22','2026-12-23'):
    c,j,n,s=ask({'symbol':'BBCA','date':d,'time_interval':'1m'}); print('  ',d,'from range',day.get(d),'single day',lastv(j['data']))
r=pgq.q("""SELECT trade_date::text, sum(buy_value)::text FROM public."Feature_05_Foreign_Domestic_Broker_Detail" WHERE ticker='BBCA' AND trade_date>='2026-07-01' AND market_board='Regular' GROUP BY 1""")['rows']; R={d[:10]:float(v) for d,v in r}
print('   days in range',len(day),'in table',len(R),'buy+sell = table value on',sum(abs(sum(day[d])-R[d])<1 for d in day if d in R))
print('first date per stock (single day)')
S=('AADI','BBRI','GOTO','BREN','CDIA','ABDA','ZATA','BUMI')
D=('2024-12-30','2025-01-02','2025-01-03','2025-06-04','2026-06-30','2026-12-22')
def cell(a):
    tk,d=a; c,j,n,s=ask({'symbol':tk,'date':d,'time_interval':'1m'}); v=lastv(j.get('data') or {}); return None if not v else round(sum(v)/1e9,2)
with T(3) as ex: V=list(ex.map(cell,[(a,d) for a in S for d in D]))
q=pgq.q("SELECT ticker, trade_date::text, (sum(buy_value)/1e9)::numeric(18,2)::text FROM public.\"Feature_05_Foreign_Domestic_Broker_Detail\" WHERE ticker = ANY(ARRAY['"+"','".join(S)+"']) AND trade_date = ANY(ARRAY['"+"','".join(D)+"']::date[]) AND market_board='Regular' GROUP BY 1,2")['rows']; Q={(a,b[:10]):float(c) for a,b,c in q}
for i,a in enumerate(S): print('  ',a,[(d[2:],V[i*len(D)+k],Q.get((a,d))) for k,d in enumerate(D)])
