# TradingView's open interest, long/short, price and volume against Binance's files of 25 Dec, every contract
import sys,json,time; sys.path.insert(0,"/home/user/saniti/apps/asset-price-loader"); import tv, derivatives as d
from concurrent.futures import ThreadPoolExecutor
D=1798156800; H=3600; day="2026-12-25"; assert time.strftime("%Y-%m-%d",time.gmtime(D))==day
cs=json.load(open("/home/user/saniti/apps/asset-price-loader/derivatives.json"))["contracts"]
def one(c):
    n=c["contract"]; t=d.TV_NAME.get(n,n)
    try:
        k=d.candle_rows(f"{d.FILES}/{d.FUTURES}/daily/klines/{n}/1h/{n}-1h-{day}.zip"); r=d.reading_rows(f"{d.FILES}/{d.FUTURES}/daily/metrics/{n}/{n}-metrics-{day}.zip")
        g=lambda s:{b[0]:b[1:] for b in tv.fetch_bars(f"BINANCE:{t}.P{s}","1h",since=D,page=80,timeout=30)[0]}
        p,o,l=g(""),g("_OI"),g("_LSR"); off=lambda v:max(v,default=None)
        ks=[(p.get(x),b) for x,b in k.items() if b[4]>0]
        return dict(c=n,hours=len(ks),miss=sum(a is None for a,_ in ks),price=off([abs(a[3]/b[3]-1)*100 for a,b in ks if a]),vol=off([abs(a[4]/b[4]-1)*100 for a,b in ks if a]),
          oi=sorted(abs(o[x][0]/v[0]-1)*100 for x,v in r.items() if x in o and v[0]),lsr=sorted(abs(l[x][0]/v[2]-1)*100 for x,v in r.items() if x in l and v[2]))
    except Exception as e: return dict(c=n,err=f"{type(e).__name__}: {e}"[:100])
with ThreadPoolExecutor(12) as p: R=list(p.map(one,cs))
json.dump(R,open(sys.argv[1],"w"),ensure_ascii=False)
