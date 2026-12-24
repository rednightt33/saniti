"""Do sums of closed 5m bars equal TradingView's own 15m..1D bars? Anonymous, read only."""
import sys,json,gzip,collections,random,time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,"apps/asset-price-loader"); import tv
m=json.load(gzip.open("apps/asset-price-loader/manifest.json.gz"))
act=[a for a in m["assets"] if a["skip"] is None]
by=collections.defaultdict(list)
for a in act:
    p=next(p for p in a["pairs"] if p["role"]=="primary"); by[p["symbol"].split(":")[0]].append(p["symbol"])
print({k:len(v) for k,v in by.items()}, sum(map(len,by.values())))
random.seed(7); pick=[s for v in by.values() for s in random.sample(v,min(5,len(v)))]
now=int(time.time())
def one(j):
    s,tf,n=j
    for k in range(3):
        try: return s,tf,tv.fetch_bars(s,tf,since=now-3*86400,timeout=25,max_pages=1,page=n)[0]
        except Exception as e: err=str(e)[:80]; time.sleep(1)
    return s,tf,err
N={"5m":900,"15m":300,"30m":150,"1h":80,"4h":24,"1D":5}
with ThreadPoolExecutor(24) as ex: R=list(ex.map(one,[(s,tf,n) for s in pick for tf,n in N.items()]))
D=collections.defaultdict(dict)
for s,tf,b in R: D[s][tf]=b
res=collections.defaultdict(collections.Counter); bad=[]
for s,d in D.items():
    ex_=s.split(":")[0]
    if any(isinstance(b,str) for b in d.values()): print("ERR",s,{k:v for k,v in d.items() if isinstance(v,str)}); continue
    five=d["5m"]; lo=five[0][0]
    for tf in list(N)[1:]:
        P=tv.SECONDS[tf]
        for b in d[tf]:
            if b[0]<lo or b[0]+P>now-600: continue
            off=b[0]%P; parts=[x for x in five if b[0]<=x[0]<b[0]+P]
            if off: res[(ex_,tf)]["offset"]+=1
            if not parts: res[(ex_,tf)]["noparts"]+=1; continue
            q=(parts[0][1],max(x[2] for x in parts),min(x[3] for x in parts),parts[-1][4],sum(x[5] or 0 for x in parts))
            eq=lambda a,b:abs(a-b)<=1e-6*max(abs(a),abs(b),1e-12)
            o,h,l,c,v=[eq(q[i],b[i+1] or 0) for i in range(5)]
            res[(ex_,tf)]["n"]+=1
            for nme,ok in zip("OHLCV",(o,h,l,c,v)):
                if not ok: res[(ex_,tf)][nme]+=1
            if not(o and h and l and c) and len(bad)<8: bad.append((s,tf,b,q))
for k in sorted(res): print(k,dict(res[k]))
print(*bad,sep="\n")
