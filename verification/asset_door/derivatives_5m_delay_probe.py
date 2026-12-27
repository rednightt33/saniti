# how long after a 5-minute boundary each series first has the candle that opens there (its open = the reading at the close of the one before)
import sys,time; sys.path.insert(0,"/home/user/saniti/apps/asset-price-loader"); import tv
from concurrent.futures import ThreadPoolExecutor
C=["BTCUSDT","1000PEPEUSDT","CVXUSDT","DATAIPUSDT"]; first={}; val={}; seen={}; stop=time.time()+760; began=time.time()
def one(a):
    c,s=a
    while time.time()<stop:
        try:
            b=tv.fetch_bars(f"BINANCE:{c}.P{s}","5m",since=int(time.time())-3600,page=12,timeout=20)[0]; now=time.time()
            for x in b:
                k=(s,c,x[0])
                if k not in first: first[k]=now; val[k]=x[1]
                elif x[1]!=val[k]: seen.setdefault(k,[]).append((round(now-x[0]),val[k],x[1])); val[k]=x[1]
        except Exception as e: print(c,s,type(e).__name__,flush=True)
        time.sleep(6)
with ThreadPoolExecutor(12) as p: list(p.map(one,[(c,s) for c in C for s in("_OI","_LSR","_FR")]))
for k in sorted(first):
    if k[2]>began: print(k[0],k[1],time.strftime("%H:%M",time.gmtime(k[2])),"first seen after",round(first[k]-k[2]),"s","open changed later" if k in seen else "",seen.get(k,""),flush=True)
