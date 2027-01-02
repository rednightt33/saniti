import sys,time,json; sys.path.insert(0,'/home/user/saniti/apps/asset-price-loader'); import tv
from concurrent.futures import ThreadPoolExecutor
S='/tmp/claude-0/s/880491391793/scratchpad/liq/'; since=1793491200-86400*35
def one(a):
    c,tf,n=a
    try:
        b,why=tv.fetch_bars(f'BINANCE:{c}.P{n}',tf,since=since,page=5000); return a,[(x[0],x[5]) for x in b],why
    except Exception as e: return a,[],repr(e)[:120]
J=[(c,tf,n) for c in('BTCUSDT','HYPEUSDT','1000PEPEUSDT') for tf in('5m','1h') for n in('_LQSELL','_LQBUY')]; out={}
with ThreadPoolExecutor(6) as p:
    for (c,tf,n),b,why in p.map(one,J): out[f'{c}|{tf}|{n}']=b; print(c,tf,n,len(b),b and time.strftime('%F %H:%M',time.gmtime(b[0][0])),b and time.strftime('%F %H:%M',time.gmtime(b[-1][0])),why)
json.dump(out,open(S+'lq.json','w'))
